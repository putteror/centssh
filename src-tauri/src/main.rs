#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use base64::{engine::general_purpose::STANDARD_NO_PAD as B64, Engine};
use rusqlite::Connection;
use serde_json::{json, Value as V};
use ssh2::{Channel, Session, Sftp};
use std::{
    collections::HashMap,
    fs,
    io::{Read, Write},
    net::{TcpStream, ToSocketAddrs},
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::Duration,
};
use tauri::Manager;
type R<T> = Result<T, Box<dyn std::error::Error>>;
#[cfg(any(target_os = "macos", test))]
mod clipboard;
mod transfer;
mod workspace;
use transfer::Transfer;
struct Link {
    temporary: bool,
    transfer: Option<Transfer>,
    session: Session,
    term: Option<Channel>,
    files: Option<Arc<Sftp>>,
    addr: String,
    fp: String,
}
#[derive(Default)]
struct State {
    db: Mutex<Option<Connection>>,
    links: Mutex<HashMap<String, Arc<Mutex<Link>>>>,
}
fn get(c: &Connection, k: &str) -> R<String> {
    Ok(c.query_row(
        "select coalesce((select v from data where k=?1),'')",
        [k],
        |r| r.get(0),
    )?)
}
fn put(c: &Connection, k: &str, v: &str) -> R<()> {
    c.execute("insert or replace into data values(?1,?2)", [k, v])?;
    Ok(())
}
fn portable() -> R<PathBuf> {
    let exe = std::env::var_os("APPIMAGE")
        .map(PathBuf::from)
        .unwrap_or(std::env::current_exe()?);
    let mut dir = exe.parent().ok_or("Missing application folder")?;
    if cfg!(target_os = "macos") && dir.ends_with("Contents/MacOS") {
        dir = dir.ancestors().nth(3).ok_or("Invalid bundle")?
    }
    Ok(dir.join("Data"))
}
fn export_sites(raw: &str) -> R<String> {
    let mut sites: Vec<V> = serde_json::from_str(raw)?;
    for site in &mut sites {
        let fields = site.as_object_mut().ok_or("Invalid site")?;
        fields.retain(|k, v| match k.as_str() {
            "name" | "host" | "user" | "folder" => v.is_string(),
            "port" => v.as_u64().is_some_and(|n| (1..=65535).contains(&n)),
            _ => false,
        });
        if !["name", "host", "port"]
            .iter()
            .all(|k| fields.contains_key(*k))
        {
            return Err("Invalid site".into());
        }
    }
    Ok(serde_json::to_string_pretty(&sites)?)
}
fn rpc(st: &State, standard: PathBuf, home: PathBuf, op: &str, a: V) -> R<V> {
    let s = |k: &str| a[k].as_str().unwrap_or("");
    let id = s("id");
    let db = || st.db.lock().unwrap();
    match op {
        "init" => {
            let flag = standard.join("standard");
            let portable = portable()?;
            let mode = match s("mode") {
                "" if portable.join("centssh.db").exists() => "Portable",
                "" if flag.exists() => "Standard",
                "" => return Ok(V::Null),
                m => m,
            };
            let dir = if mode == "Portable" {
                portable
            } else {
                standard
            };
            fs::create_dir_all(&dir)?;
            let c = Connection::open(dir.join("centssh.db"))?;
            c.execute_batch("create table if not exists data(k text primary key,v text not null)")?;
            if mode == "Standard" {
                fs::write(flag, [])?
            }
            let saved = get(&c, "workspace")?;
            *db() = Some(c);
            return Ok(json!({"mode":mode,"dir":dir,"saved":saved,"home":home}));
        }
        "save" => {
            put(
                db().as_ref().ok_or("Storage offline")?,
                "workspace",
                s("data"),
            )?;
            return Ok(V::Null);
        }
        "history" | "record" => {
            let guard = db();
            let c = guard.as_ref().ok_or("Storage offline")?;
            let key = format!("transfers:{}", s("site"));
            let mut rows: Vec<V> = serde_json::from_str(&get(c, &key)?).unwrap_or_default();
            if op == "record" {
                rows.insert(
                    0,
                    json!({"time":a["time"],"name":s("name"),"up":a["up"],"result":s("result")}),
                );
                rows.truncate(100);
                put(c, &key, &serde_json::to_string(&rows)?)?;
            }
            return Ok(json!(rows));
        }
        "key" => return Ok(json!(rfd::FileDialog::new().pick_file())),
        "export" => {
            let data = export_sites(s("data"))?;
            if let Some(p) = rfd::FileDialog::new()
                .set_file_name("centssh-sites.json")
                .save_file()
            {
                let mut tmp = tempfile::NamedTempFile::new_in(p.parent().ok_or("No folder")?)?;
                tmp.write_all(data.as_bytes())?;
                tmp.as_file().sync_all()?;
                tmp.persist(p)?;
            }
            return Ok(V::Null);
        }
        "import" => {
            return Ok(match rfd::FileDialog::new().pick_file() {
                Some(p) => {
                    let mut data = String::new();
                    const LIMIT: u64 = 8 * 1024 * 1024;
                    fs::File::open(p)?
                        .take(LIMIT + 1)
                        .read_to_string(&mut data)?;
                    if data.len() as u64 > LIMIT {
                        return Err("Site import exceeds 8 MiB".into());
                    }
                    json!(data)
                }
                None => V::Null,
            })
        }
        "close" => {
            st.links.lock().unwrap().remove(id);
            return Ok(V::Null);
        }
        "probe" => {
            let host = s("host").trim();
            let port = a["port"]
                .as_u64()
                .filter(|p| *p > 0 && *p <= 65535)
                .ok_or("Invalid port")? as u16;
            let addr = format!("[{host}]:{port}");
            let started = std::time::Instant::now();
            let tcp = (host, port)
                .to_socket_addrs()?
                .find_map(|x| TcpStream::connect_timeout(&x, Duration::from_secs(8)).ok())
                .ok_or("Cannot connect")?;
            let tcp_ms = started.elapsed().as_millis();
            let start = std::time::Instant::now();
            let mut session = Session::new()?;
            // Prefer modern curves; retain fixed SHA-2 DH groups for compatibility.
            session.method_pref(
                ssh2::MethodType::Kex,
                concat!(
                    "curve25519-sha256,curve25519-sha256@libssh.org,",
                    "ecdh-sha2-nistp256,ecdh-sha2-nistp384,ecdh-sha2-nistp521,",
                    "diffie-hellman-group16-sha512,diffie-hellman-group18-sha512,",
                    "diffie-hellman-group14-sha256,diffie-hellman-group-exchange-sha256"
                ),
            )?;
            session.set_timeout(15000);
            session.set_tcp_stream(tcp);
            session.handshake().map_err(|e|match e.code(){
 ssh2::ErrorCode::Session(-5 | -8)=>format!("SSH negotiation failed for {addr}. Check the SSH port and compatible key exchange, host key and cipher settings. No credentials sent. ({e})"),
 _=>format!("SSH handshake failed for {addr}. No credentials sent. ({e})")
})?;
            let fp = format!(
                "SHA256:{}",
                B64.encode(
                    session
                        .host_key_hash(ssh2::HashType::Sha256)
                        .ok_or("Missing host key")?
                )
            );
            let known = get(db().as_ref().ok_or("Storage offline")?, &addr)?;
            if !known.is_empty() && known != fp {
                return Err("Host key changed. Connection blocked.".into());
            }
            let res = json!({"tcpMs":tcp_ms,"handshakeMs":start.elapsed().as_millis(),"fp":fp,"new":known.is_empty(),"kex":session.methods(ssh2::MethodType::Kex),"hostKey":session.methods(ssh2::MethodType::HostKey)});
            st.links.lock().unwrap().insert(
                id.into(),
                Arc::new(Mutex::new(Link {
                    session,
                    addr,
                    temporary: a["temporary"] == true,
                    fp,
                    transfer: None,
                    term: None,
                    files: None,
                })),
            );
            return Ok(res);
        }
        _ => (),
    }
    let ptr = st
        .links
        .lock()
        .unwrap()
        .get(id)
        .cloned()
        .ok_or("Disconnected")?;
    #[cfg(target_os = "macos")]
    if matches!(op, "clipboard_read" | "clipboard_write") {
        if ptr.lock().unwrap().term.is_none() {
            return Err("No active terminal".into());
        }
        return clipboard::access(op, s("text"));
    }
    let l = &mut *ptr.lock().unwrap();
    let sess = &l.session;
    match op {
        "auth" => {
            if s("fp") != l.fp {
                return Err("Unverified host".into());
            }
            {
                let guard = db();
                let c = guard.as_ref().ok_or("Storage offline")?;
                let old = get(c, &l.addr)?;
                if old.is_empty() {
                    if !l.temporary {
                        put(c, &l.addr, &l.fp)?
                    }
                } else if old != l.fp {
                    return Err("Host key changed".into());
                }
            }
            if s("key").is_empty() {
                let name = format!("{}:{}:{}", l.addr, l.fp, s("user"));
                let entry = || keyring::Entry::new("CentSSH", &name);
                let stored;
                let password = if !l.temporary && a["useSaved"] == true {
                    stored = entry()?.get_password()?;
                    stored.as_str()
                } else {
                    s("secret")
                };
                sess.userauth_password(s("user"), password)?;
                if !l.temporary && a["remember"] == true && sess.authenticated() {
                    entry()?
                        .set_password(password)
                        .map_err(|_| "Credential store unavailable. Retry without Remember.")?
                }
            } else {
                let key = Path::new(s("key"));
                fs::File::open(key).map_err(|e| format!("Private key unavailable: {e}"))?;
                sess.userauth_pubkey_file(
                    s("user"),
                    None,
                    key,
                    (!s("secret").is_empty()).then_some(s("secret")),
                )?
            }
            if !sess.authenticated() {
                return Err("Authentication failed".into());
            }
            sess.set_keepalive(true, 20);
            if s("mode") != "SFTP" {
                let mut ch = sess
                    .channel_session()
                    .map_err(|e| format!("Channel: {e}"))?;
                ch.request_pty("xterm-256color", None, Some((100, 30, 0, 0)))
                    .map_err(|e| format!("Channel: PTY request failed ({e})"))?;
                ch.shell()
                    .map_err(|e| format!("Channel: shell failed ({e})"))?;
                l.term = Some(ch)
            }
            if s("mode") != "SSH" {
                let f = sess.sftp().map_err(|e| format!("SFTP: {e}"))?;
                let p = f
                    .realpath(Path::new("."))
                    .map_err(|e| format!("SFTP: home path unavailable ({e})"))?;
                l.files = Some(Arc::new(f));
                return Ok(json!(p));
            }
        }
        "read" => {
            let ch = l.term.as_mut().ok_or("No terminal")?;
            let mut b = [0; 65536];
            sess.set_blocking(false);
            let r = ch.read(&mut b);
            sess.set_blocking(true);
            return match r {
                Ok(0) if ch.eof() => Err("Session ended".into()),
                Ok(n) => Ok(json!(B64.encode(&b[..n]))),
                Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => Ok(V::Null),
                Err(e) => Err(e.into()),
            };
        }
        "write" => l
            .term
            .as_mut()
            .ok_or("No terminal")?
            .write_all(s("text").as_bytes())?,
        "size" => l.term.as_mut().ok_or("No terminal")?.request_pty_size(
            a["cols"].as_u64().unwrap_or(80) as u32,
            a["rows"].as_u64().unwrap_or(24) as u32,
            None,
            None,
        )?,
        "monitor" if l.term.is_some() => return workspace::monitor(sess),
        "text" | "edit_text" => {
            return workspace::editor(l.files.clone().ok_or("No SFTP")?, &a, op == "edit_text")
        }
        "ping" => {
            sess.keepalive_send()?;
            if let Some(f) = &l.files {
                let now = std::time::Instant::now();
                f.realpath(Path::new("."))?;
                return Ok(json!(now.elapsed().as_millis()));
            }
        }
        "manage" => transfer::manage(l.files.as_ref().ok_or("No SFTP")?, &a)?,
        "list" => {
            let p = Path::new(s("path"));
            let mut rows = vec![];
            if a["remote"] == true {
                for (n, m) in l.files.as_ref().ok_or("No SFTP")?.readdir(p)? {
                    rows.push(json!([
                        n.file_name()
                            .and_then(|v| v.to_str())
                            .ok_or("Invalid name")?,
                        m.is_dir(),
                        m.size,
                        m.mtime,
                        format!("{:o}", m.perm.unwrap_or(0) & 0o777)
                    ]))
                }
            } else {
                for e in fs::read_dir(p)? {
                    let e = e?;
                    if let Ok(m) = e.metadata() {
                        rows.push(json!([
                            e.file_name().to_string_lossy(),
                            m.is_dir(),
                            m.len(),
                            m.modified()
                                .ok()
                                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                                .map(|d| d.as_secs()),
                            if m.permissions().readonly() {
                                "r--"
                            } else {
                                "rw-"
                            }
                        ]))
                    }
                }
            }
            return Ok(json!(rows));
        }
        "forget" if !l.temporary => {
            keyring::Entry::new("CentSSH", &format!("{}:{}:{}", l.addr, l.fp, s("user")))?
                .delete_credential()?
        }
        "mkdir" => {
            let p = Path::new(s("path"));
            if a["remote"] == true {
                l.files.as_ref().ok_or("No SFTP")?.mkdir(p, 0o755)?
            } else {
                fs::create_dir(p)?
            }
        }
        "cancel" => {
            l.transfer = None;
        }
        "next" => {
            let mut t = l.transfer.take().ok_or("Transfer ended")?;
            let n = t.step(&a)?;
            if n != 0 {
                l.transfer = Some(t)
            }
            return Ok(json!(n));
        }
        "copy" => {
            if l.transfer.is_some() {
                return Err("Transfer in progress".into());
            }
            l.transfer = Transfer::start(l.files.as_ref().ok_or("No SFTP")?.clone(), &a)?;
            if l.transfer.is_none() {
                return Ok(json!("exists"));
            }
        }
        _ => return Err("Unknown operation".into()),
    }
    Ok(V::Null)
}
#[tauri::command]
async fn call(app: tauri::AppHandle, op: String, a: V) -> Result<V, String> {
    tauri::async_runtime::spawn_blocking(move || {
        rpc(
            &app.state::<State>(),
            app.path().app_data_dir().map_err(|e| e.to_string())?,
            app.path().home_dir().map_err(|e| e.to_string())?,
            &op,
            a,
        )
        .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}
fn main() {
    tauri::Builder::default()
        .manage(State::default())
        .invoke_handler(tauri::generate_handler![call])
        .run(tauri::generate_context!())
        .expect("CentSSH startup failed")
}

#[cfg(test)]
mod tests;
