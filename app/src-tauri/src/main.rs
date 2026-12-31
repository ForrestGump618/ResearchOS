#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod assets;
mod assistant;
mod backup;
mod directory;
mod links;
mod citation_ocr;
mod meeting;
mod drafts;
mod dots;
mod export;
mod fsutil;
mod ports;
mod profile;
mod research;
mod share;
mod store;
mod vault;

#[cfg(test)]
mod tests;

use assets::{safe_name, Attachment};
use base64::{engine::general_purpose::STANDARD, Engine};
use export::ExportSource;
use fsutil::*;
use profile::Profile;
use serde::Serialize;
use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
};
use store::{Item, Store};
use tauri::{Manager, State};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Snapshot {
    root: PathBuf,
    workspace_id: String,
    items: Vec<Item>,
    #[serde(skip_serializing_if = "Option::is_none")]
    warning: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    avatar: Option<String>,
}
fn snapshot(p: &Profile, store: &Store) -> Result<Snapshot> {
    let items = store.contents()?;
    let mut warnings = Vec::new();
    if let Err(e) = store.index(&items) {
        warnings.push(e)
    }
    let avatar = match p.avatar() {
        Ok(value) => value,
        Err(e) => {
            warnings.push(e);
            None
        }
    };
    Ok(Snapshot {
        root: store.root.clone(),
        workspace_id: store.id.clone(),
        items,
        warning: (!warnings.is_empty()).then(|| warnings.join("\n")),
        avatar,
    })
}

// Commands for this profile share one writer. No lease is held during a native dialog.
struct Session(Arc<Mutex<Profile>>);
impl Session {
    async fn run<T, F>(&self, f: F) -> Result<T>
    where
        T: Send + 'static,
        F: FnOnce(&Profile) -> Result<T> + Send + 'static,
    {
        let state = self.0.clone();
        tauri::async_runtime::spawn_blocking(move || {
            let profile = state.lock().report("上次操作中断，请重新启动")?;
            f(&profile)
        })
        .await
        .report("系统任务中断")?
    }
}

#[tauri::command]
async fn workspace(state: State<'_, Session>) -> Result<Snapshot> {
    state.run(|p| snapshot(p, &p.current(None)?)).await
}
#[tauri::command]
async fn commit(
    state: State<'_, Session>,
    workspace_id: String,
    key: String,
    items: Vec<Item>,
    expected: Option<std::collections::BTreeMap<String, u64>>,
) -> Result<Snapshot> {
    state
        .run(move |p| {
            let store = p.current(Some(&workspace_id))?;
            if let Some(checks) = expected {
                store.checked_commit(&key, items, &checks)?;
            } else {
                store.commit(&key, items)?;
            }
            snapshot(p, &store)
        })
        .await
}
#[tauri::command]
async fn history(state: State<'_, Session>, workspace_id: String, id: String) -> Result<Vec<Item>> {
    state
        .run(move |p| p.current(Some(&workspace_id))?.history(&id))
        .await
}
#[tauri::command]
async fn draft(
    state: State<'_, Session>,
    workspace_id: String,
    id: String,
    item: Option<Item>,
) -> Result<()> {
    state
        .run(move |p| p.current(Some(&workspace_id))?.draft(&id, item))
        .await
}
#[tauri::command]
async fn drafts(state: State<'_, Session>, workspace_id: String) -> Result<Vec<Item>> {
    state
        .run(move |p| p.current(Some(&workspace_id))?.drafts())
        .await
}
#[tauri::command]
async fn reindex(state: State<'_, Session>, workspace_id: String) -> Result<Snapshot> {
    state
        .run(move |p| snapshot(p, &p.current(Some(&workspace_id))?))
        .await
}
#[tauri::command]
async fn save_avatar(state: State<'_, Session>, data: Option<String>) -> Result<Option<String>> {
    state.run(move |p| p.save_avatar(data)).await
}
#[tauri::command]
async fn store_file(
    state: State<'_, Session>,
    workspace_id: String,
    name: String,
    data: String,
) -> Result<Attachment> {
    state
        .run(move |p| p.current(Some(&workspace_id))?.store_file(name, data))
        .await
}
#[tauri::command]
async fn read_file(
    state: State<'_, Session>,
    workspace_id: String,
    hash: String,
) -> Result<String> {
    state
        .run(move |p| Ok(STANDARD.encode(p.current(Some(&workspace_id))?.read_file(&hash)?)))
        .await
}

#[tauri::command]
async fn locate_source() -> Result<Option<serde_json::Value>> {
    let Some(handle) = rfd::AsyncFileDialog::new()
        .set_title("关联原始数据文件")
        .pick_file()
        .await
    else {
        return Ok(None);
    };
    let path = handle.path().to_owned();
    tauri::async_runtime::spawn_blocking(move || {
 use sha2::{Digest,Sha256};
 use std::io::Read;
 let mut file=std::fs::File::open(&path).map_err(|_|"文件不可读")?;
 let meta=file.metadata().map_err(|_|"读取文件信息失败")?;
 if !meta.is_file(){return Err("请选择普通文件".into())}
 let mut hash=Sha256::new();
 let mut buf=vec![0u8;1024*1024];
 let mut total=0u64;
 loop{
 let len=file.read(&mut buf).map_err(|_|"读取原件中断")?;
 if len==0{break}
 hash.update(&buf[..len]);total+=len as u64;
 }
 let end=file.metadata().map_err(|_|"请重选原件")?;
 if total!=meta.len() || end.modified().ok()!=meta.modified().ok(){return Err("文件在读取过程中发生变更，请重试".into())}
 Ok(Some(serde_json::json!({"path":path,"name":handle_name(&path),"size":total,"hash":format!("{:x}",hash.finalize())})))
 }).await.map_err(|_|"文件校验意外结束")?
}
fn handle_name(path: &std::path::Path) -> String {
    path.file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned()
}
async fn save_dialog(name: String) -> Option<PathBuf> {
    rfd::AsyncFileDialog::new()
        .set_title("导出到")
        .set_file_name(safe_name(&name))
        .save_file()
        .await
        .map(|p| p.path().to_path_buf())
}
async fn pick_folder(title: &str) -> Option<PathBuf> {
    rfd::AsyncFileDialog::new()
        .set_title(title)
        .pick_folder()
        .await
        .map(|p| p.path().to_path_buf())
}
fn save_export(p: &Profile, store: &Store, path: PathBuf, data: &[u8]) -> Result<Option<PathBuf>> {
    let parent = path
        .parent()
        .ok_or("导出位置无效")?
        .canonicalize()
        .report("检查导出目录失败")?;
    if parent.starts_with(store.root.canonicalize().report("检查工作区失败")?)
        || parent.starts_with(p.config.canonicalize().report("检查配置目录失败")?)
    {
        return Err("请导出到工作区和程序配置以外的位置".into());
    }
    write(&path, data)?;
    Ok(Some(path))
}
async fn preflight_export(
    state: &Session,
    workspace_id: &str,
    source: &ExportSource,
) -> Result<()> {
    let current = workspace_id.to_owned();
    let source = source.clone();
    state
        .run(move |p| source.check(&p.current(Some(&current))?))
        .await
}
#[tauri::command]
async fn export_file(
    state: State<'_, Session>,
    workspace_id: String,
    name: String,
    hash: String,
    source_id: String,
    source_rev: u64,
) -> Result<Option<PathBuf>> {
    let source = ExportSource {
        id: source_id,
        rev: source_rev,
        hash: Some(hash.clone()),
    };
    preflight_export(&state, &workspace_id, &source).await?;
    let Some(path) = save_dialog(name).await else {
        return Ok(None);
    };
    state
        .run(move |p| {
            let store = p.current(Some(&workspace_id))?;
            source.check(&store)?;
            let bytes = store.read_file(&hash)?;
            save_export(p, &store, path, &bytes)
        })
        .await
}
#[tauri::command]
async fn export_text(
    state: State<'_, Session>,
    workspace_id: String,
    name: String,
    text: String,
    source_id: String,
    source_rev: u64,
) -> Result<Option<PathBuf>> {
    let source = ExportSource {
        id: source_id,
        rev: source_rev,
        hash: None,
    };
    preflight_export(&state, &workspace_id, &source).await?;
    let Some(path) = save_dialog(name).await else {
        return Ok(None);
    };
    state
        .run(move |p| {
            let store = p.current(Some(&workspace_id))?;
            source.check(&store)?;
            save_export(p, &store, path, text.as_bytes())
        })
        .await
}
#[tauri::command]
async fn switch_workspace(state: State<'_, Session>, mode: String) -> Result<Option<Snapshot>> {
    let title = match mode.as_str() {
        "new" => "选择空目录作为新工作区",
        "open" => "选择包含 ResearchOS.json 的目录",
        "restore" => "选择包含 Backup.json 的备份目录",
        _ => return Err("未知工作区操作".into()),
    };
    let Some(path) = pick_folder(title).await else {
        return Ok(None);
    };
    let restore_to = if mode == "restore" {
        let Some(target) = pick_folder("选择空目录用于恢复工作区").await else {
            return Ok(None);
        };
        Some(target)
    } else {
        None
    };
    state
        .run(move |p| {
            let store = if let Some(target) = restore_to {
                backup::restore(&path, &target)?
            } else if mode == "new" {
                Store::create(&path)?
            } else {
                if child(&path, "Backup.json")?.exists() {
                    return Err("这是独立备份，请使用恢复功能打开副本".into());
                }
                Store::open(&path, None)?
            };
            let result = snapshot(p, &store)?;
            p.activate(&store)?;
            Ok(Some(result))
        })
        .await
}
#[tauri::command]
async fn backup(state: State<'_, Session>, workspace_id: String) -> Result<Option<PathBuf>> {
    let Some(dest) = pick_folder("选择存放独立备份的位置").await else {
        return Ok(None);
    };
    state
        .run(move |p| backup::backup(&p.current(Some(&workspace_id))?, &dest).map(Some))
        .await
}
#[tauri::command]
async fn show_folder(state: State<'_, Session>, workspace_id: String) -> Result<()> {
    state
        .run(move |p| {
            let store = p.current(Some(&workspace_id))?;
            #[cfg(target_os = "windows")]
            let exe = "explorer.exe";
            #[cfg(target_os = "macos")]
            let exe = "/usr/bin/open";
            #[cfg(not(any(target_os = "macos", target_os = "windows")))]
            let exe = "xdg-open";
            std::process::Command::new(exe)
                .arg(store.root)
                .spawn()
                .report("打开系统文件管理器失败")?;
            Ok(())
        })
        .await
}

#[tauri::command]
async fn open_window(app: tauri::AppHandle, id: String, ai: bool) -> Result<()> {
    if id.len() > 100
        || !id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err("无效记录".into());
    }
    static NEXT: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(1);
    let label = format!(
        "view-{}",
        NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed)
    );
    let data = serde_json::json!({"id":id,"ai":ai});
    tauri::WebviewWindowBuilder::new(&app, label, tauri::WebviewUrl::App("index.html".into()))
        .initialization_script(format!("window.__researchView={data}"))
        .title("Research OS")
        .decorations(false)
        .disable_drag_drop_handler()
        .inner_size(if ai { 820.0 } else { 1180.0 }, 810.0)
        .min_inner_size(720.0, 570.0)
        .build()
        .map(|_| ())
        .map_err(|e| e.to_string())
}
fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let profile = if let Some(home) = std::env::var_os("RESEARCH_OS_HOME")
                .map(PathBuf::from)
                .filter(|p| p.is_absolute())
            {
                Profile {
                    config: home.join("Profile"),
                    default_root: home.join("Workspace"),
                }
            } else {
                Profile {
                    config: app.path().app_config_dir()?,
                    default_root: app
                        .path()
                        .document_dir()?
                        .join("Research OS")
                        .join("Workspace"),
                }
            };
            dots::start(app.handle(),&profile.config);
            app.manage(Session(Arc::new(Mutex::new(profile))));
            Ok(())
        })
        .on_window_event(dots::close)
        .invoke_handler(tauri::generate_handler![
            dots::dots_clock,
            dots::dots_notice,
            open_window,
            locate_source,
            links::index_links,
            links::view_link,
            citation_ocr::read_citation_image,
            links::studio::studio_change,
            links::studio::studio_run,
            links::studio::studio_stop,
            directory::connect_directory,
            directory::directory_file,
            directory::disconnect_directory,
            vault::credential,
            share::start_share,
            share::stop_share,
            share::reply_share,
            ports::mcp_request,
            meeting::meeting11,
            meeting::join_meeting11,
            ports::select_stdio,
            assistant::model_list,
            assistant::ollama_model,
            assistant::ask_model,
            assistant::stream_agent,
            assistant::cancel_agent,
            assistant::find_papers,
            research::analyze_table,
            assistant::explore,
            assistant::radar_search,
            workspace,
            commit,
            history,
            draft,
            drafts,
            reindex,
            save_avatar,
            store_file,
            read_file,
            export_file,
            export_text,
            switch_workspace,
            backup,
            show_folder
        ])
        .run(tauri::generate_context!())
        .expect("Research OS initialization");
}
