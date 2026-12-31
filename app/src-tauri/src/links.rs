//! Device-only link grants. A workspace record alone never grants filesystem access.
use crate::{fsutil::*, handle_name, Session};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
    process::Command,
    time::UNIX_EPOCH,
};
use tauri::State;
use walkdir::WalkDir;
pub mod studio;
#[derive(Serialize, Deserialize)]
struct Grant {
    workspace: String,
    roots: Vec<PathBuf>,
    #[serde(default)]
    cache: BTreeMap<PathBuf, Value>,
}
fn local_path(root: &Path, id: &str) -> Result<PathBuf> {
    if uuid::Uuid::parse_str(id).is_err() {
        return Err("请重新关联原件".into());
    }
    child(root, format!("link-{}.json", id))
}
fn permit(g: &Grant, path: &Path) -> bool {
    if !path.is_file() || linked(path).unwrap_or(true) {
        return false;
    }
    let Ok(p) = path.canonicalize() else {
        return false;
    };
    p == path
        && g.roots
            .iter()
            .any(|r| p == *r || (r.is_dir() && p.starts_with(r)))
}
fn stamp(p: &Path) -> Result<(u64, String)> {
    let m = p.metadata().report("读取文件信息失败")?;
    Ok((
        m.len(),
        m.modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|s| s.as_nanos().to_string())
            .unwrap_or_default(),
    ))
}
fn info(p: &Path, grant: &str, last: Option<&Value>) -> Result<Value> {
    let (n, t) = stamp(p)?;
    if let Some(prev) = last {
        if !t.is_empty() && prev["mtime"] == t && prev["size"] == n {
            return Ok(prev.clone());
        }
    }
    let hash = digest_file(p)?;
    if stamp(p)? != (n, t.clone()) {
        return Err("文件正在写入，请稍后刷新".into());
    }
    Ok(json!({"name":handle_name(p),"path":p,"size":n,"mtime":t,"hash":hash,"grant":grant}))
}
fn scan(g: &mut Grant, id: &str, app: &Path, ws: &Path) -> Result<Value> {
    let mut cache = BTreeMap::new();
    let mut skipped = 0usize;
    for root in &g.roots {
        if !root.exists() {
            return Err("原位置不可用，请检查磁盘或重新关联".into());
        }
        let iter = WalkDir::new(root)
            .follow_links(false)
            .follow_root_links(false)
            .into_iter()
            .filter_entry(|e| {
                let p = e.path();
                !p.starts_with(app)
                    && !p.starts_with(ws)
                    && (e.depth() == 0
                        || (!linked(p).unwrap_or(true)
                            && !crate::directory::excluded(&handle_name(p))))
            });
        for entry in iter {
            let Ok(e) = entry else {
                skipped += 1;
                continue;
            };
            if !e.file_type().is_file() {
                continue;
            }
            let p = e.path();
            if !permit(g, p) {
                skipped += 1;
                continue;
            }
            match info(p, id, g.cache.get(p)) {
                Ok(mut v) => {
                    v["relative"] = json!(p
                        .strip_prefix(root)
                        .ok()
                        .filter(|r| !r.as_os_str().is_empty())
                        .unwrap_or_else(|| Path::new(p.file_name().unwrap()))
                        .to_string_lossy()
                        .replace('\\', "/"));
                    cache.insert(p.to_owned(), v);
                }
                Err(_) => skipped += 1,
            }
        }
    }
    let missing: Vec<_> = g
        .cache
        .keys()
        .filter(|p| !cache.contains_key(*p) && !p.exists())
        .collect();
    let out = json!({"id":id,"root":handle_name(&g.roots[0]),"files":cache.values().collect::<Vec<_>>(),"skipped":skipped,"missing":missing});
    g.cache = cache;
    Ok(out)
}
#[tauri::command]
pub async fn index_links(
    state: State<'_, Session>,
    workspace_id: String,
    mode: String,
    token: Option<String>,
) -> Result<Option<Value>> {
    let (app, ws) = state
        .run({
            let w = workspace_id.clone();
            move |p| {
                Ok((
                    p.config.canonicalize().report("配置未就绪")?,
                    p.current(Some(&w))?
                        .root
                        .canonicalize()
                        .report("工作区不可用")?,
                ))
            }
        })
        .await?;
    let mut roots = vec![];
    match mode.as_str() {
        "folder" => {
            let Some(f) = rfd::AsyncFileDialog::new()
                .set_title("关联目录，递归索引原件")
                .pick_folder()
                .await
            else {
                return Ok(None);
            };
            roots.push(f.path().to_owned())
        }
        "files" => {
            let Some(files) = rfd::AsyncFileDialog::new()
                .set_title("关联本地原件")
                .pick_files()
                .await
            else {
                return Ok(None);
            };
            roots.extend(files.into_iter().map(|f| f.path().to_owned()))
        }
        "refresh" | "verify" | "forget" => {}
        _ => return Err("未知索引操作".into()),
    }
    tauri::async_runtime::spawn_blocking(move || {
        let (id, mut g) = if matches!(mode.as_str(), "refresh" | "verify" | "forget") {
            let id = token.ok_or("请选择来源")?;
            let path = local_path(&app, &id)?;
            let g: Grant = load(&path)?;
            if g.workspace != workspace_id {
                return Err("请在当前设备重新关联".into());
            }
            if mode == "forget" {
                fs::remove_file(path).report("移除索引失败")?;
                return Ok(None);
            }
            (id, g)
        } else {
            if roots.is_empty() {
                return Ok(None);
            }
            for r in &mut roots {
                *r = r.canonicalize().report("路径无效")?;
                if r.parent().is_none() || r.starts_with(&app) || r.starts_with(&ws) {
                    return Err("请选取工作区以外的资料目录".into());
                }
            }
            (
                uuid::Uuid::new_v4().to_string(),
                Grant {
                    workspace: workspace_id,
                    roots,
                    cache: BTreeMap::new(),
                },
            )
        };
        if mode == "verify" {
            for v in g.cache.values_mut() {
                v["mtime"] = Value::Null;
            }
        }
        let result = scan(&mut g, &id, &app, &ws)?;
        save(&local_path(&app, &id)?, &g)?;
        Ok(Some(result))
    })
    .await
    .report("索引中断")?
}
#[tauri::command]
pub async fn view_link(
    state: State<'_, Session>,
    workspace_id: String,
    token: String,
    path: PathBuf,
    hash: String,
    mode: String,
) -> Result<String> {
    let g = state
        .run(move |p| {
            p.current(Some(&workspace_id))?;
            let g: Grant = load(&local_path(&p.config, &token)?)?;
            if g.workspace != workspace_id {
                return Err("请重新关联".into());
            }
            Ok(g)
        })
        .await?;
    tauri::async_runtime::spawn_blocking(move || {
        if !permit(&g, &path) || g.cache.get(&path).is_none_or(|v| v["hash"] != hash) {
            return Err("原件已移动或更新，请重新关联".into());
        }
        let ext = path
            .extension()
            .unwrap_or_default()
            .to_string_lossy()
            .to_ascii_lowercase();
        if mode == "text" || mode == "preview_text" {
            let bytes = read(&path, 2 * 1024 * 1024)?;
            if digest(&bytes) != hash {
                return Err("文件有变化，请重新验算".into());
            }
            // Preview preserves the verified bytes so the viewer can decode older text files.
            if mode == "preview_text" {
                return Ok(STANDARD.encode(bytes));
            }
            return String::from_utf8(bytes).map_err(|_| "请选择 UTF-8 文本".into());
        }
        if mode == "table" || mode == "pdf" {
            let size = match (mode.as_str(), ext.as_str()) {
                ("table", "csv" | "tsv") => 2 * 1024 * 1024,
                ("pdf", "pdf") => 64 * 1024 * 1024,
                _ => return Err("请检查原件格式".into()),
            };
            let bytes = read(&path, size)?;
            if digest(&bytes) != hash {
                return Err("原件有更新，请刷新后核对版本".into());
            }
            return Ok(STANDARD.encode(bytes));
        }
        if mode == "preview" {
            if !matches!(
                ext.as_str(),
                "png" | "jpg" | "jpeg" | "gif" | "webp" | "bmp"
            ) {
                return Err("暂不支持该格式预览".into());
            }
            let b = read(&path, 16 * 1024 * 1024)?;
            if digest(&b) != hash {
                return Err("原件已更新".into());
            }
            return Ok(STANDARD.encode(b));
        }
        let reveal = mode == "reveal";
        if !reveal {
            if mode != "open"
                || !matches!(
                    ext.as_str(),
                    "txt"
                        | "csv"
                        | "tsv"
                        | "xlsx"
                        | "docx"
                        | "pptx"
                        | "pdf"
                        | "jpg"
                        | "jpeg"
                        | "png"
                        | "gif"
                        | "bmp"
                        | "tiff"
                        | "tif"
                        | "webp"
                        | "md"
                        | "mp4"
                        | "mov"
                        | "json"
                )
            {
                return Err("请在所在目录中打开此格式".into());
            }
            if digest_file(&path)? != hash {
                return Err("原件已更新，请刷新索引".into());
            }
        }
        #[cfg(target_os = "windows")]
        {
            let mut c = Command::new("explorer.exe");
            if reveal {
                c.arg("/select,");
            }
            c.arg(path.to_string_lossy().trim_start_matches(r"\\?\"))
                .spawn()
                .report("打开原件失败")?;
        }
        #[cfg(target_os = "macos")]
        {
            let mut c = Command::new("/usr/bin/open");
            if reveal {
                c.arg("-R");
            }
            c.arg(path).spawn().report("打开原件失败")?;
        }
        #[cfg(not(any(target_os = "windows", target_os = "macos")))]
        {
            Command::new("xdg-open")
                .arg(if reveal {
                    path.parent().ok_or("路径错误")?
                } else {
                    &path
                })
                .spawn()
                .report("打开原件失败")?;
        }
        Ok(String::new())
    })
    .await
    .report("读取原件中断")?
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn moved_and_replaced() {
        let temp = std::env::temp_dir().join(uid());
        fs::create_dir_all(temp.join("a")).unwrap();
        let root = temp.canonicalize().unwrap();
        let first = root.join("a").join("one.csv");
        fs::write(&first, "ABC").unwrap();
        fs::write(root.join("outside"), "X").unwrap();
        let mut g = Grant {
            workspace: "a".into(),
            roots: vec![root.join("a")],
            cache: BTreeMap::new(),
        };
        let run = |g: &mut Grant| scan(g, "id", &root.join("profile"), &root.join("ws")).unwrap();
        assert!(!permit(&g, &root.join("outside")));
        let f = run(&mut g);
        let b = root.join("a").join("two.csv");
        fs::rename(&first, &b).unwrap();
        let s = run(&mut g);
        assert_eq!(s["files"][0]["hash"], f["files"][0]["hash"]);
        assert_eq!(s["missing"].as_array().unwrap().len(), 1);
        fs::write(&b, "DEF1").unwrap();
        assert_ne!(run(&mut g)["files"][0]["hash"], f["files"][0]["hash"]);
        fs::remove_dir_all(&root).unwrap();
    }
}
