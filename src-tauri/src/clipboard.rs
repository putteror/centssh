use super::*;
use std::process::{Command, Stdio};

// Only exchange UTF-8 text through pipes. Never place clipboard contents in argv.
pub fn access(op: &str, text: &str) -> R<V> {
    const LIMIT: usize = 8 * 1024 * 1024;
    let copy = op == "clipboard_write";
    if copy && text.len() > LIMIT {
        return Err("Clipboard text exceeds 8 MiB".into());
    }
    let mut cmd = Command::new(if copy {
        "/usr/bin/pbcopy"
    } else {
        "/usr/bin/pbpaste"
    });
    if !copy {
        cmd.args(["-Prefer", "txt"]);
    }
    let mut child = cmd
        .env("LC_ALL", "en_US.UTF-8")
        .stdin(if copy { Stdio::piped() } else { Stdio::null() })
        .stdout(if copy { Stdio::null() } else { Stdio::piped() })
        .stderr(Stdio::null())
        .spawn()?;
    let mut bytes = Vec::new();
    let result = if copy {
        child.stdin.take().unwrap().write_all(text.as_bytes())
    } else {
        child
            .stdout
            .take()
            .unwrap()
            .take(LIMIT as u64 + 1)
            .read_to_end(&mut bytes)
            .map(|_| ())
    };
    let status = child.wait()?;
    result?;
    if bytes.len() > LIMIT {
        return Err("Clipboard text exceeds 8 MiB".into());
    }
    if !status.success() {
        return Err("macOS clipboard unavailable".into());
    }
    Ok(V::String(String::from_utf8(bytes)?))
}

#[test]
fn oversized_copy_is_rejected_before_access() {
    let text = "x".repeat(8 * 1024 * 1024 + 1);
    assert_eq!(
        access("clipboard_write", &text).unwrap_err().to_string(),
        "Clipboard text exceeds 8 MiB"
    );
}
