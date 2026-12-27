use super::*;
use std::{
    io::{BufRead, BufReader},
    process::{Command, Stdio},
};
#[test]
fn backup_allowlist() -> R<()> {
    let data = json!([{"name":"demo","host":"localhost","port":22,"user":"demo","folder":"test","note":true,"key":true,"password":true,"secret":true,"remember":true}]);
    let clean: V = serde_json::from_str(&export_sites(&data.to_string())?)?;
    assert_eq!(
        clean,
        json!([{"name":"demo","host":"localhost","port":22,"user":"demo","folder":"test"}])
    );
    assert!(export_sites(r#"[{"name":"test","host":{},"port":0}]"#).is_err());
    Ok(())
}
#[test]
fn loopback() -> R<()> {
    for method in [
        "curve25519-sha256",
        "ecdh-sha2-nistp256",
        "diffie-hellman-group14-sha256",
    ] {
        verify(method, 0)?;
    }
    Ok(())
}
#[test]
#[ignore = "needs up to 30 GiB of temporary disk"]
fn bulk_loopback() -> R<()> {
    for gib in [1, 5, 10] {
        verify("curve25519-sha256", gib)?;
        println!("{gib} GiB round trip SHA-256 verified");
    }
    Ok(())
}
fn verify(method: &str, gib: u64) -> R<()> {
    let temp = tempfile::tempdir()?;
    let dir = temp.path().to_owned();
    let st = State::default();
    let run = |op: &str, a: V| rpc(&st, dir.clone(), dir.clone(), op, a);
    run("init", json!({"mode":"Standard"}))?;
    run("save", json!({"data":"mock workspace"}))?;
    assert_eq!(run("init", json!({}))?["saved"], "mock workspace");
    let mut server = Command::new("node");
    server.arg("../mock.cjs").arg(method);
    if gib > 0 {
        server.arg(dir.join("mock.data"));
    } else {
        server.env("CENTSSH_TEST_KEY_DIR", &dir);
    }
    let mut node = server
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()?;
    let mut line = String::new();
    BufReader::new(node.stdout.take().unwrap()).read_line(&mut line)?;
    let (port, token) = line.trim().split_once(' ').ok_or("mock startup")?;
    let p = json!({"id":"1","host":"127.0.0.1","port":port.parse::<u16>()?});
    let mut quick = p.clone();
    quick["temporary"] = json!(true);
    let once = run("probe", quick.clone())?;
    assert!(run(
        "auth",
        json!({"id":"1","user":"demo","mode":"SSH","fp":"unverified"})
    )
    .unwrap_err()
    .to_string()
    .contains("Unverified host"));
    run(
        "auth",
        json!({"id":"1","user":"demo","mode":"SSH","secret":token,"fp":once["fp"],"useSaved":true}),
    )?;
    run("close", quick.clone())?;
    if gib == 0 {
        for (file, secret) in [("plain.pem", ""), ("locked.pem", token)] {
            let probe = run("probe", quick.clone())?;
            run(
                "auth",
                json!({"id":"1","user":"demo","mode":"SSH","key":dir.join(file),"secret":secret,"fp":probe["fp"]}),
            )?;
            run("close", quick.clone())?;
            fs::remove_file(dir.join(file))?;
        }
    }
    assert_eq!(
        get(
            st.db.lock().unwrap().as_ref().unwrap(),
            &format!("[127.0.0.1]:{port}")
        )?,
        ""
    );
    let check = run("probe", p.clone())?;
    assert_eq!(check["new"], true);
    assert_eq!(check["kex"], method);
    if method.starts_with("curve") {
        assert_eq!(check["hostKey"], "ssh-ed25519");
    }
    let login = |secret: &str| {
        run(
            "auth",
            json!({"id":"1","user":"demo","mode":"Both","secret":secret,"fp":check["fp"]}),
        )
    };
    assert!(login("").is_err());
    assert_eq!(run("probe", p.clone())?["new"], false);
    login(token)?;
    run("size", json!({"id":"1","cols":80,"rows":24}))?;
    run("write", json!({"id":"1","text":"ทดสอบ"}))?;
    let mut out = vec![];
    for _ in 0..100 {
        if let Some(b) = run("read", json!({"id":"1"}))?.as_str() {
            out.extend(B64.decode(b)?);
            break;
        }
        std::thread::sleep(Duration::from_millis(20))
    }
    assert_eq!(out, "ทดสอบ".as_bytes());
    let src = dir.join("ไทย.txt");
    let dst = dir.join("out.txt");
    if gib > 0 {
        use sha2::{Digest, Sha256};
        let mut expected = Sha256::new();
        let mut source = fs::File::create(&src)?;
        let mut chunk = vec![0xa5; 1024 * 1024];
        for i in 0..gib * 1024 {
            chunk[..8].copy_from_slice(&i.to_le_bytes());
            source.write_all(&chunk)?;
            expected.update(&chunk);
        }
        drop(source);
        for (up, local) in [(true, &src), (false, &dst)] {
            run(
                "copy",
                json!({"id":"1","local":local,"remote":"/mock/test","up":up}),
            )?;
            while run("next", p.clone())? != 0 {}
        }
        let mut actual = Sha256::new();
        let mut file = fs::File::open(dst)?;
        loop {
            let n = file.read(&mut chunk)?;
            if n == 0 {
                break;
            }
            actual.update(&chunk[..n]);
        }
        assert_eq!(actual.finalize(), expected.finalize());
        run("close", p)?;
        node.kill()?;
        node.wait()?;
        return Ok(());
    }
    let data = vec![99u8; 1048576];
    fs::write(&src, &data)?;
    let rows = run("list", json!({"id":"1","path":dir}))?;
    assert!(rows
        .as_array()
        .unwrap()
        .iter()
        .any(|row| row[0] == "ไทย.txt"));
    let remote = run("list", json!({"id":"1","remote":true,"path":"/mock"}))?;
    assert_eq!(remote[0][0], "test");
    let request = json!({"id":"1","local":src,"remote":"/mock/test","up":true});
    run("copy", request.clone())?;
    while run("next", p.clone())? != 0 {}
    assert_eq!(run("copy", request.clone())?, "exists");
    let mut browser = request;
    browser["overwrite"] = json!(true);
    browser["browserSize"] = json!(6);
    run("copy", browser)?;
    run("next", json!({"id":"1","chunk":B64.encode(b"demo")}))?;
    run("cancel", p.clone())?;

    run(
        "copy",
        json!({"id":"1","local":dst,"remote":"/mock/test","up":false}),
    )?;
    while run("next", p.clone())? != 0 {}
    assert_eq!(fs::read(&dst)?, data);
    fs::write(&dst, b"original")?;
    let download = json!({"id":"1","local":dst,"remote":"/mock/test","up":false,"overwrite":true});
    run("copy", download.clone())?;
    assert!(run("next", p.clone())?.as_u64().unwrap() > 0);
    run("cancel", p.clone())?;
    assert_eq!(fs::read(&dst)?, b"original");
    run("copy", download)?;
    while run("next", p.clone())? != 0 {}
    assert_eq!(fs::read(&dst)?, data);
    let metrics = run("monitor", p.clone())?;
    assert_eq!(metrics["ram"], 53.2);
    assert_eq!(metrics["disk"], 37.0);
    for (remote, path) in [(true, PathBuf::from("/mock/test")), (false, dst.clone())] {
        let mut req = json!({"id":"1","remote":remote,"path":path});
        let original = run("text", req.clone())?;
        req["original"] = original;
        req["text"] = json!("ทดสอบ\r\n");
        run("edit_text", req.clone())?;
        assert_eq!(run("text", req.clone())?, req["text"]);
        assert!(run("edit_text", req).is_err());
    }
    run("ping", p.clone())?;
    run(
        "record",
        json!({"site":"test","name":"mock","result":"Completed"}),
    )?;
    assert_eq!(run("history", json!({"site":"test"}))?[0]["name"], "mock");
    let second = json!({"id":"2","host":"127.0.0.1","port":port.parse::<u16>()?,"temporary":true});
    let verified = run("probe", second.clone())?;
    run(
        "auth",
        json!({"id":"2","user":"demo","mode":"Both","secret":token,"fp":verified["fp"]}),
    )?;
    run("ping", second.clone())?;
    run("ping", p.clone())?;
    run("close", p.clone())?;
    put(
        st.db.lock().unwrap().as_ref().unwrap(),
        &format!("[127.0.0.1]:{port}"),
        "changed",
    )?;
    assert!(run("probe", quick)
        .unwrap_err()
        .to_string()
        .contains("changed"));
    assert!(run("probe", p).unwrap_err().to_string().contains("changed"));
    let interrupted = dir.join("interrupted.txt");
    fs::write(&interrupted, b"existing")?;
    run(
        "copy",
        json!({"id":"2","local":interrupted,"remote":"/mock/test","up":false,"overwrite":true}),
    )?;
    assert!(run("next", second.clone())?.as_u64().unwrap() > 0);
    node.kill()?;
    node.wait()?;
    assert!(run("ping", second.clone()).is_err());
    run("close", second)?;
    assert_eq!(fs::read(interrupted)?, b"existing");
    Ok(())
}
