use super::*;
use ssh2::{FileStat, RenameFlags};
use tempfile::NamedTempFile;

struct RemotePart {
    f: Arc<Sftp>,
    path: PathBuf,
    committed: bool,
}
impl Drop for RemotePart {
    fn drop(&mut self) {
        if !self.committed {
            let _ = self.f.unlink(&self.path);
        }
    }
}
enum Stream {
    Upload(Option<fs::File>, ssh2::File, RemotePart),
    Download(ssh2::File, NamedTempFile),
}
pub struct Transfer {
    stream: Stream,
    target: PathBuf,
    total: u64,
    written: u64,
    overwrite: bool,
}
fn field<'a>(a: &'a V, k: &str) -> R<&'a str> {
    a[k].as_str().ok_or_else(|| "Missing parameter".into())
}
fn mode(perm: u32) -> FileStat {
    FileStat {
        size: None,
        uid: None,
        gid: None,
        perm: Some(perm),
        atime: None,
        mtime: None,
    }
}
impl Transfer {
    pub fn start(f: Arc<Sftp>, a: &V) -> R<Option<Self>> {
        let remote = Path::new(field(a, "remote")?);
        let local = Path::new(field(a, "local")?);
        let overwrite = a["overwrite"] == true;
        let (stream, target, total) = if a["up"] == true {
            let perm = match f.lstat(remote) {
                Ok(m) => {
                    if !m.is_file() {
                        return Err("Unsafe destination".into());
                    }
                    if !overwrite {
                        return Ok(None);
                    }
                    m.perm.map(|m| m & 0o777)
                }
                Err(e) if e.code() == ssh2::ErrorCode::SFTP(2) => None,
                Err(e) => return Err(e.into()),
            };
            let (src, len) = if let Some(n) = a["browserSize"].as_u64() {
                (None, n)
            } else {
                let m = local.symlink_metadata()?;
                if !m.is_file() {
                    return Err("Only regular files supported".into());
                }
                (Some(fs::File::open(local)?), m.len())
            };
            let tmp = remote.with_file_name(format!(".centssh-{}.part", uuid::Uuid::new_v4()));
            let dst = f.open_mode(
                &tmp,
                ssh2::OpenFlags::WRITE | ssh2::OpenFlags::CREATE | ssh2::OpenFlags::EXCLUSIVE,
                0o600,
                ssh2::OpenType::File,
            )?;
            let part = RemotePart {
                path: tmp,
                f,
                committed: false,
            };
            if let Some(bits) = perm {
                part.f.setstat(&part.path, mode(bits))?
            }
            (Stream::Upload(src, dst, part), remote, len)
        } else {
            if let Ok(m) = local.symlink_metadata() {
                if !m.is_file() {
                    return Err("Unsafe destination".into());
                }
                if !overwrite {
                    return Ok(None);
                }
            }
            let meta = f.lstat(remote)?;
            if !meta.is_file() {
                return Err("Only regular files supported".into());
            }
            let tmp = NamedTempFile::new_in(local.parent().ok_or("Missing parent")?)?;
            (
                Stream::Download(f.open(remote)?, tmp),
                local,
                meta.size.ok_or("No source size")?,
            )
        };
        if a["size"].as_u64().is_some_and(|n| n != total) {
            return Err("Source size changed. Refresh first.".into());
        }
        Ok(Some(Self {
            stream,
            target: target.into(),
            total,
            written: 0,
            overwrite,
        }))
    }
    pub fn step(&mut self, a: &V) -> R<usize> {
        let mut buf = vec![0; 262144];
        let n = match &mut self.stream {
            Stream::Upload(src, dst, part) => {
                let n = if let Some(file) = src {
                    file.read(&mut buf)?
                } else {
                    buf = B64.decode(field(a, "chunk")?)?;
                    buf.len()
                };
                if n > 0 {
                    dst.write_all(&buf[..n])?
                } else {
                    if self.written != self.total {
                        return Err("Incomplete upload".into());
                    }
                    dst.close()?;
                    let flags = if self.overwrite {
                        RenameFlags::ATOMIC | RenameFlags::OVERWRITE
                    } else {
                        RenameFlags::empty()
                    };
                    part.f
                        .rename(&part.path, &self.target, Some(flags))
                        .map_err(|e| {
                            format!(
                                "Server could not publish the temporary file. Try a new name. {e}"
                            )
                        })?;
                    part.committed = true;
                }
                n
            }
            Stream::Download(src, dst) => {
                let n = src.read(&mut buf)?;
                if n > 0 {
                    dst.write_all(&buf[..n])?
                } else {
                    if self.written != self.total {
                        return Err("Incomplete download".into());
                    }
                    dst.as_file().sync_all()?;
                    let complete = std::mem::replace(dst, NamedTempFile::new()?);
                    if self.overwrite {
                        complete.persist(&self.target)?;
                    } else {
                        complete.persist_noclobber(&self.target)?;
                    }
                }
                n
            }
        };
        self.written += n as u64;
        if self.written > self.total {
            return Err("Source changed during transfer".into());
        }
        Ok(n)
    }
}
pub fn manage(f: &Sftp, a: &V) -> R<()> {
    let p = Path::new(field(a, "path")?);
    if p.file_name().is_none() {
        return Err("Invalid path".into());
    }
    let remote = a["remote"] == true;
    match field(a, "action")? {
        "rename" => {
            let name = field(a, "name")?;
            if name.is_empty() || name == "." || name == ".." || name.contains(['/', '\\', ':']) {
                return Err("Invalid name".into());
            }
            let target = p.with_file_name(name);
            if remote {
                f.rename(p, &target, Some(RenameFlags::empty()))?
            } else {
                if target.try_exists()? {
                    return Err("Name already exists".into());
                }
                fs::rename(p, target)?
            }
        }
        "delete" => {
            if remote {
                if f.lstat(p)?.is_dir() {
                    f.rmdir(p)?
                } else {
                    f.unlink(p)?
                }
            } else if p.symlink_metadata()?.is_dir() {
                fs::remove_dir(p)?
            } else {
                fs::remove_file(p)?
            }
        }
        "mode" if remote => {
            let bits = u32::from_str_radix(field(a, "name")?, 8)?;
            if bits > 0o777 {
                return Err("Invalid mode".into());
            }
            f.setstat(p, mode(bits))?
        }
        "edit" if !remote => {
            let path = p.canonicalize()?;
            if !path.is_file() {
                return Err("Choose a text file".into());
            }
            #[cfg(windows)]
            let mut cmd = std::process::Command::new(
                PathBuf::from(std::env::var_os("SystemRoot").ok_or("SystemRoot not found")?)
                    .join("System32")
                    .join("notepad.exe"),
            );
            #[cfg(target_os = "macos")]
            let mut cmd = {
                let mut c = std::process::Command::new("open");
                c.arg("-e");
                c
            };
            #[cfg(target_os = "linux")]
            let mut cmd = std::process::Command::new("gedit");
            cmd.arg(path).spawn()?;
        }
        _ => return Err("Unsupported action".into()),
    }
    Ok(())
}
