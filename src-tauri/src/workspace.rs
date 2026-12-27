use super::*;

// No user input is interpolated into the monitoring command.
const SAMPLE: &str = r#"export LC_ALL=C
test -r /proc/stat && test -r /proc/meminfo || exit 1
awk '/^cpu / {for(i=2;i<=9;i++) t+=$i; printf "%.0f %.0f ",t,$5+$6;exit}' /proc/stat
awk '/^MemTotal:/ {t=$2} /^MemAvailable:/ {a=$2} END{if(t&&a)printf "%.2f ",100*(t-a)/t}' /proc/meminfo
df -Pk / | awk 'NR==2 {gsub(/%/,"",$5);printf "%s ",$5}'
awk 'NR>2 && $1!="lo:" {r+=$2;s+=$10} END{printf "%.0f %.0f ",r,s}' /proc/net/dev
awk '{print $1}' /proc/uptime"#;

pub fn monitor(session: &Session) -> R<V> {
    let mut channel = session.channel_session()?;
    channel.handle_extended_data(ssh2::ExtendedData::Ignore)?;
    channel.exec(SAMPLE)?;
    let mut text = String::new();
    (&mut channel).take(1024).read_to_string(&mut text)?;
    if text.len() == 1024 {
        return Err("Unexpected monitoring response".into());
    }
    channel.wait_close()?;
    let v: Vec<f64> = text
        .split_whitespace()
        .filter_map(|x| x.parse().ok())
        .collect();
    if channel.exit_status()? != 0 || v.len() != 7 || v.iter().any(|x| !x.is_finite() || *x < 0.) {
        return Err("Monitoring requires Linux /proc, awk and df".into());
    }
    Ok(json!({"total":v[0],"idle":v[1],"ram":v[2],"disk":v[3],"rx":v[4],"tx":v[5],"uptime":v[6]}))
}

const LIMIT: u64 = 2 * 1024 * 1024;
fn read_text(f: &Sftp, p: &Path, remote: bool) -> R<String> {
    let mut data = Vec::new();
    let (mut src, len): (Box<dyn Read>, u64) = if remote {
        let m = f.lstat(p)?;
        if !m.is_file() {
            return Err("Select a regular file".into());
        }
        (Box::new(f.open(p)?), m.size.ok_or("Unknown size")?)
    } else {
        let m = p.symlink_metadata()?;
        if !m.is_file() {
            return Err("Select a regular file".into());
        }
        (Box::new(fs::File::open(p)?), m.len())
    };
    if len > LIMIT {
        return Err("Editor supports files up to 2 MiB".into());
    }
    (&mut src).take(LIMIT + 1).read_to_end(&mut data)?;
    if data.len() as u64 != len || data.contains(&0) {
        return Err("Binary or changing file".into());
    }
    String::from_utf8(data).map_err(|_| "Only UTF-8 text is supported".into())
}

pub fn editor(f: Arc<Sftp>, a: &V, write: bool) -> R<V> {
    let path = Path::new(a["path"].as_str().ok_or("Missing path")?);
    let remote = a["remote"] == true;
    let original = read_text(&f, path, remote)?;
    if !write {
        return Ok(V::String(original));
    }
    let content = a["text"].as_str().ok_or("Missing text")?;
    if content.len() > LIMIT as usize || content.contains('\0') {
        return Err("Invalid text or larger than 2 MiB".into());
    }
    let check = |text: &str| -> R<()> {
        if Some(text) != a["original"].as_str() {
            return Err("File changed outside the editor. Save cancelled. Copy your changes before reopening.".into());
        }
        Ok(())
    };
    check(&original)?;
    if remote {
        let mut staged=Transfer::start(f.clone(),&json!({"local":"","remote":path,"up":true,"browserSize":content.len(),"overwrite":true}))?.ok_or("Cannot stage file")?;
        for bytes in content.as_bytes().chunks(65536) {
            staged.step(&json!({"chunk":B64.encode(bytes)}))?;
        }
        check(&read_text(&f, path, true)?)?;
        staged.step(&json!({"chunk":""}))?;
    } else {
        let mut tmp = tempfile::NamedTempFile::new_in(path.parent().ok_or("Missing folder")?)?;
        tmp.write_all(content.as_bytes())?;
        tmp.as_file()
            .set_permissions(path.metadata()?.permissions())?;
        tmp.as_file().sync_all()?;
        check(&read_text(&f, path, false)?)?;
        tmp.persist(path)?;
    }
    Ok(V::Null)
}
