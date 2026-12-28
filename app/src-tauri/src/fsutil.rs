use serde::{de::DeserializeOwned, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fs::{self, OpenOptions},
    io::{Read, Write},
    path::{Component, Path, PathBuf},
};
use uuid::Uuid;
use walkdir::WalkDir;

pub type Result<T> = std::result::Result<T, String>;
pub trait Report<T> {
    fn report(self, what: &str) -> Result<T>;
}
impl<T, E: std::fmt::Display> Report<T> for std::result::Result<T, E> {
    fn report(self, what: &str) -> Result<T> {
        self.map_err(|e| format!("{what}（{e}）"))
    }
}
pub fn uid() -> String {
    Uuid::new_v4().to_string()
}
pub fn digest(data: &[u8]) -> String {
    format!("{:x}", Sha256::digest(data))
}
pub fn digest_file(path: &Path) -> Result<String> {
    let mut f = fs::File::open(path).report("无法读取文件")?;
    let mut h = Sha256::new();
    std::io::copy(&mut f, &mut h).report("文件校验失败")?;
    Ok(format!("{:x}", h.finalize()))
}
pub fn valid_hash(s: &str) -> bool {
    s.len() == 64 && s.bytes().all(|c| c.is_ascii_hexdigit())
}
pub fn valid_id(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 128
        && s.bytes()
            .all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_')
}

pub fn read(path: &Path, limit: u64) -> Result<Vec<u8>> {
    let f = fs::File::open(path).report(&format!("读取 {} 失败", path.display()))?;
    let mut data = Vec::new();
    f.take(limit + 1)
        .read_to_end(&mut data)
        .report("读取失败")?;
    if data.len() as u64 > limit {
        return Err("文件过大，请缩小后重试".into());
    }
    Ok(data)
}
pub fn load<T: DeserializeOwned>(path: &Path) -> Result<T> {
    serde_json::from_slice(&read(path, 128 * 1024 * 1024)?)
        .report(&format!("数据格式错误 {}", path.display()))
}
pub fn save(path: &Path, item: &impl Serialize) -> Result<()> {
    write(path, &serde_json::to_vec(item).report("序列化失败")?)
}
pub fn write(path: &Path, data: &[u8]) -> Result<()> {
    let tmp = path.with_file_name(format!(".{}.tmp", uid()));
    {
        let mut f = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&tmp)
            .report("创建临时文件失败")?;
        f.write_all(data).report("写入失败，检查磁盘空间或权限")?;
        f.sync_all().report("同步失败")?;
    }
    if digest_file(&tmp)? != digest(data) {
        return Err("写入校验失败，已保留旧文件".into());
    }
    fs::rename(&tmp, path).report("原子替换失败，请关闭其他编辑器或检查权限")?;
    #[cfg(unix)]
    fs::File::open(path.parent().ok_or("文件路径错误")?)
        .and_then(|d| d.sync_all())
        .report("目录同步失败")?;
    Ok(())
}

pub fn linked(path: &Path) -> Result<bool> {
    let m = match fs::symlink_metadata(path) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(false),
        other => other.report("无法检查文件权限")?,
    };
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if m.file_attributes() & 0x400 != 0 {
            return Ok(true);
        }
    }
    Ok(m.is_symlink())
}

pub fn child(root: &Path, rel: impl AsRef<Path>) -> Result<PathBuf> {
    let mut path = root.to_owned();
    for c in rel.as_ref().components() {
        match c {
            Component::Normal(part) if !part.to_string_lossy().contains([':', '\\']) => {
                path.push(part)
            }
            _ => return Err("工作区路径越界".into()),
        }
        if linked(&path)? {
            return Err(format!("工作区不支持符号链接或重解析点 {}", path.display()));
        }
    }
    Ok(path)
}

pub fn folder(root: &Path, rel: &str) -> Result<PathBuf> {
    let dir = child(root, rel)?;
    fs::create_dir_all(&dir).report("建立工作区目录失败")?;
    Ok(dir)
}

pub fn files(root: &Path) -> Result<Vec<PathBuf>> {
    let mut list = Vec::new();
    for entry in WalkDir::new(root).follow_links(false).max_open(16) {
        let e = entry.report("目录扫描失败")?;
        if linked(e.path())? {
            return Err(format!("请移除目录链接 {}", e.path().display()));
        }
        if e.file_type().is_file() {
            list.push(e.into_path())
        }
    }
    Ok(list)
}

pub fn ensure_empty(path: &Path) -> Result<()> {
    if path.read_dir().report("检查目录失败")?.next().is_some() {
        return Err("请选择一个空目录，用于保存新工作区".into());
    }
    Ok(())
}
