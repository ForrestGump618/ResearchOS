//! Per-window local directory capabilities. Untrusted model arguments are opaque file IDs.
use crate::{
    fsutil::{digest_file, Result},
    handle_name, Session,
};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
    sync::{Arc, LazyLock, Mutex},
    time::SystemTime,
};
use uuid::Uuid;
use walkdir::WalkDir;

struct FileInfo {
    relative: PathBuf,
    size: u64,
    modified: Option<SystemTime>,
}
struct Directory {
    workspace: String,
    root: PathBuf,
    token: String,
    entries: HashMap<String, FileInfo>,
}
static LINK: LazyLock<Mutex<Option<Arc<Directory>>>> = LazyLock::new(|| Mutex::new(None));
pub(crate) fn excluded(name: &str) -> bool {
    let lower = name.to_lowercase();
    lower.starts_with('.')
        || lower.starts_with("~$")
        || matches!(
            lower.as_str(),
            "node_modules" | "__pycache__" | "__macosx" | "credentials" | "secrets"
        )
        || [
            "api key",
            "api_key",
            "api-key",
            "dsh api",
            "credential",
            "password",
            "id_rsa",
            "secret",
            ".pem",
            ".pfx",
            ".key",
            ".kdbx",
        ]
        .iter()
        .any(|k| lower.contains(k))
}
fn index(root: &Path, workspace: String) -> Result<(Directory, Value)> {
    let root = root.canonicalize().map_err(|_| "目录不可读")?;
    if !root.is_dir() || root.parent().is_none() {
        return Err("请选择项目子目录".into());
    }
    let token = Uuid::new_v4().to_string();
    let mut rows = Vec::new();
    let mut entries = HashMap::new();
    let mut skipped = 0;
    let mut length = 0;
    for e in WalkDir::new(&root)
        .follow_links(false)
        .sort_by_file_name()
        .into_iter()
        .filter_entry(|e| {
            e.depth() == 0
                || (!e.file_type().is_symlink() && !excluded(&e.file_name().to_string_lossy()))
        })
    {
        let Ok(e) = e else {
            skipped += 1;
            continue;
        };
        if !e.file_type().is_file() {
            continue;
        }
        let Ok(m) = e.metadata() else {
            skipped += 1;
            continue;
        };
        let relative = e
            .path()
            .strip_prefix(&root)
            .map_err(|_| "目录已变化")?
            .to_owned();
        let path = relative.to_string_lossy().replace('\\', "/");
        length += path.len();
        if entries.len() >= 50000 || length > 8000000 {
            return Err("目录过大，请选择子目录".into());
        }
        let id = format!("L{}", entries.len() + 1);
        rows.push(json!({"id":id,"path":path,"size":m.len()}));
        entries.insert(
            id,
            FileInfo {
                relative,
                size: m.len(),
                modified: m.modified().ok(),
            },
        );
    }
    let data = json!({"name":handle_name(&root),"token":token,"rows":rows,"skipped":skipped});
    Ok((
        Directory {
            workspace,
            root,
            token,
            entries,
        },
        data,
    ))
}
impl Directory {
    fn lookup(&self, id: &str) -> Result<PathBuf> {
        let x = self.entries.get(id).ok_or("请使用目录返回的文件编号")?;
        let path = self.root.join(&x.relative);
        let real = path.canonicalize().map_err(|_| "原件已移动或不可用")?;
        if real != path || !real.starts_with(&self.root) {
            return Err("原件位置已变更".into());
        }
        let m = fs::symlink_metadata(&real).map_err(|_| "文件不可读")?;
        if !m.is_file() || m.len() != x.size || m.modified().ok() != x.modified {
            return Err("原件已变化，请重新连接目录".into());
        }
        Ok(real)
    }
    fn access(&self, id: &str, mode: &str) -> Result<Value> {
        let real = self.lookup(id)?;
        let size = self.entries[id].size;
        let value = match mode {
            "read" => {
                let ext = real
                    .extension()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .to_lowercase();
                if !matches!(
                    ext.as_str(),
                    "md" | "txt"
                        | "csv"
                        | "tsv"
                        | "json"
                        | "xml"
                        | "html"
                        | "pdf"
                        | "docx"
                        | "pptx"
                        | "xlsx"
                        | "bib"
                        | "ris"
                        | "r"
                        | "py"
                ) || size > 32 * 1024 * 1024
                {
                    return Err("此格式或大小仅可登记原件".into());
                }
                let bytes = crate::fsutil::read(&real, 32 * 1024 * 1024)?;
                json!({"data":STANDARD.encode(&bytes),"hash":crate::fsutil::digest(&bytes)})
            }
            "link" => {
                json!({"path":real.to_string_lossy().trim_start_matches(r"\\?\"),"name":handle_name(&real),"hash":digest_file(&real)?,"size":size})
            }
            _ => return Err("未知文件操作".into()),
        };
        self.lookup(id)?;
        Ok(value)
    }
}
#[tauri::command]
pub async fn connect_directory(
    state: tauri::State<'_, Session>,
    workspace_id: String,
) -> Result<Option<Value>> {
    let Some(dir) = rfd::AsyncFileDialog::new()
        .set_title("连接本地项目目录")
        .pick_folder()
        .await
    else {
        return Ok(None);
    };
    let path = dir.path().to_owned();
    let id = workspace_id.clone();
    let (link, data) = tauri::async_runtime::spawn_blocking(move || index(&path, id))
        .await
        .map_err(|_| "目录索引中断")??;
    state
        .run(move |p| {
            p.current(Some(&workspace_id))?;
            *LINK.lock().map_err(|_| "目录忙")? = Some(Arc::new(link));
            Ok(())
        })
        .await?;
    Ok(Some(data))
}
#[tauri::command]
pub fn disconnect_directory(token: String) {
    if let Ok(mut lock) = LINK.lock() {
        if lock.as_ref().is_some_and(|d| d.token == token) {
            *lock = None
        }
    }
}
#[tauri::command]
pub async fn directory_file(
    state: tauri::State<'_, Session>,
    workspace_id: String,
    token: String,
    id: String,
    mode: String,
) -> Result<Value> {
    let link = LINK
        .lock()
        .map_err(|_| "目录忙")?
        .clone()
        .filter(|d| d.workspace == workspace_id && d.token == token)
        .ok_or("请重新连接目录")?;
    state
        .run(move |p| {
            p.current(Some(&workspace_id))?;
            Ok(())
        })
        .await?;
    tauri::async_runtime::spawn_blocking(move || {
        let data = link.access(&id, &mode)?;
        if !LINK
            .lock()
            .map_err(|_| "目录忙")?
            .as_ref()
            .is_some_and(|d| d.token == token)
        {
            return Err("目录已断开".into());
        }
        Ok(data)
    })
    .await
    .map_err(|_| "读取原件中断")?
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_indexed_stable_files() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::write(root.join("a.csv"), "x\n1").unwrap();
        fs::write(root.join("DSH API.txt"), "fixture").unwrap();
        let (d, info) = index(root, "demo".into()).unwrap();
        assert_eq!(info["rows"].as_array().unwrap().len(), 1);
        assert_eq!(
            d.access("L1", "read").unwrap()["hash"],
            d.access("L1", "link").unwrap()["hash"]
        );
        assert!(d.access("../a.csv", "link").is_err());
        assert!(d.access("L1", "write").is_err());
        fs::write(root.join("a.csv"), "changed").unwrap();
        assert!(d.access("L1", "read").is_err())
    }
}
