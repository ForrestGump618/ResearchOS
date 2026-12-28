use crate::{fsutil::*, store::Store};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::Serialize;
use std::path::{Path, PathBuf};

pub const FILE_LIMIT: usize = 64 * 1024 * 1024;
#[derive(Serialize)]
pub struct Attachment {
    pub hash: String,
    pub name: String,
    pub size: usize,
    pub duplicate: bool,
}
pub fn safe_name(input: &str) -> String {
    let name: String = Path::new(input)
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .chars()
        .map(|c| {
            if c.is_control() || "<>:\"/\\|?*".contains(c) {
                '_'
            } else {
                c
            }
        })
        .collect();
    let suggestion = name.trim_matches([' ', '.']);
    if suggestion.is_empty() {
        "attachment.bin".into()
    } else {
        suggestion.to_string()
    }
}
impl Store {
    fn asset_path(&self, hash: &str) -> Result<PathBuf> {
        if !valid_hash(hash) {
            return Err("文件标识无效".into());
        }
        child(&self.root, format!("Assets/{hash}"))
    }
    pub fn store_file(&self, name: String, data: String) -> Result<Attachment> {
        if data.len() > FILE_LIMIT * 4 / 3 + 4 {
            return Err("附件超过 64 MiB".into());
        }
        let raw = STANDARD.decode(data).report("文件编码错误")?;
        if raw.len() > FILE_LIMIT {
            return Err("附件超过 64 MiB".into());
        }
        let hash = digest(&raw);
        let path = self.asset_path(&hash)?;
        let duplicate = path.try_exists().report("检查原件状态失败")?;
        if duplicate {
            if digest_file(&path)? != hash {
                return Err("现有原件校验失败，未覆盖。请从备份恢复".into());
            }
        } else {
            write(&path, &raw)?;
        }
        Ok(Attachment {
            hash,
            name: safe_name(&name),
            size: raw.len(),
            duplicate,
        })
    }
    pub fn read_file(&self, hash: &str) -> Result<Vec<u8>> {
        let data = read(&self.asset_path(hash)?, FILE_LIMIT as u64)?;
        if digest(&data) != hash {
            return Err("原件 SHA-256 校验失败，已停止，请检查备份".into());
        }
        Ok(data)
    }
}
