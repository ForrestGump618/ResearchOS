//! Reviewed project operations. Paths always resolve through a device grant.
//! Undo uses the persisted journal even after a restart, never the model's text.
use super::*;
use std::io::{Read, Write};
use std::process::Stdio;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, LazyLock, Mutex,
};
use std::time::{Duration, Instant};
const MAX: u64 = 2 * 1024 * 1024;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Change {
    from: String,
    to: String,
    hash: String,
    text: Option<String>,
}
#[derive(Serialize, Deserialize, Debug)]
struct Step {
    change: Change,
    original: Option<Vec<u8>>,
    after: String,
}
#[derive(Serialize, Deserialize)]
struct Journal {
    changes: Vec<Step>,
    phase: String,
}
fn location(root: &Path, rel: &str) -> Result<PathBuf> {
    if rel.is_empty()
        || rel.len() > 2048
        || rel.split('/').any(|s| {
            s.is_empty()
                || s.ends_with([' ', '.'])
                || s.contains(['\\', ':', '*', '?', '"', '<', '>', '|'])
                || s.chars().any(char::is_control)
                || crate::directory::excluded(s)
                || matches!(
                    s.split('.').next().unwrap_or("").to_uppercase().as_str(),
                    "CON" | "PRN" | "AUX" | "NUL" | "COM1" | "LPT1"
                )
        })
    {
        return Err(format!("路径不可用 {rel}"));
    }
    child(root, rel)
}
fn root(g: &Grant) -> Result<&Path> {
    if g.roots.len() != 1
        || !g.roots[0].is_dir()
        || g.roots[0].canonicalize().ok().as_ref() != Some(&g.roots[0])
        || linked(&g.roots[0])?
    {
        return Err("请重新关联一个可访问的项目目录".into());
    }
    Ok(&g.roots[0])
}
fn checked(g: &Grant, rel: &str, hash: &str) -> Result<PathBuf> {
    let path = location(root(g)?, rel)?;
    if !permit(g, &path)
        || !g.cache.get(&path).is_some_and(|v| v["hash"] == hash)
        || digest_file(&path)? != hash
    {
        return Err(format!("来源已变化，请重新验算 {rel}"));
    }
    Ok(path)
}
fn create(path: &Path, bytes: &[u8]) -> Result<()> {
    let mut f = fs::OpenOptions::new()
        .create_new(true)
        .write(true)
        .open(path)
        .report("目标已存在或被占用")?;
    let result = f.write_all(bytes).and_then(|_| f.sync_all());
    if result.is_err() {
        drop(f);
        let _ = fs::remove_file(path);
    }
    result.report("写入失败")
}
fn prepare(g: &Grant, changes: Vec<Change>, app: &Path, ws: &Path) -> Result<Journal> {
    let base = root(g)?;
    let mut seen = std::collections::HashSet::new();
    let mut steps = vec![];
    let mut budget = 0;
    if changes.is_empty() || changes.len() > 500 {
        return Err("每次请选择 1 至 500 项变更".into());
    }
    for change in changes {
        let Change {
            from,
            to,
            hash,
            text,
        } = &change;
        let dest = location(base, to)?;
        if dest.starts_with(app)
            || dest.starts_with(ws)
            || !seen.insert(to.to_lowercase())
            || (from != to && dest.try_exists().report("检查目标失败")?)
        {
            return Err(format!("目标冲突或受保护 {to}"));
        }
        if from.is_empty() && (!hash.is_empty() || text.is_none()) {
            return Err("请给出新文件内容".into());
        }
        let mut original = None;
        if !from.is_empty() {
            if from != to && !seen.insert(from.to_lowercase()) {
                return Err(format!("重复移动或路径冲突 {from}"));
            }
            let p = checked(g, from, hash)?;
            if text.is_some() {
                let b = read(&p, MAX)?;
                if digest(&b) != *hash || std::str::from_utf8(&b).is_err() {
                    return Err(format!("仅可编辑已核验的 UTF-8 文本 {from}"));
                }
                budget += b.len();
                original = Some(b);
            }
        }
        let after = if let Some(t) = text {
            budget += t.len();
            if t.len() > MAX as usize || budget > 8 * 1024 * 1024 {
                return Err("本次编辑内容过多，请拆分提交".into());
            }
            digest(t.as_bytes())
        } else {
            hash.clone()
        };
        if from == to && &after == hash {
            return Err(format!("没有变化 {to}"));
        }
        steps.push(Step {
            change,
            original,
            after,
        })
    }
    Ok(Journal {
        changes: steps,
        phase: "pending".into(),
    })
}
fn matches_file(p: &Path, h: &str) -> bool {
    p.is_file() && digest_file(p).as_deref() == Ok(h)
}
fn step(base: &Path, item: &Step, reverse: bool, check_only: bool) -> Result<()> {
    let c = &item.change;
    let (src, dst, before, after, body) = if reverse {
        (
            &c.to,
            &c.from,
            &item.after,
            &c.hash,
            item.original.as_deref(),
        )
    } else {
        (
            &c.from,
            &c.to,
            &c.hash,
            &item.after,
            c.text.as_ref().map(|s| s.as_bytes()),
        )
    };
    let source = if src.is_empty() {
        None
    } else {
        Some(location(base, src)?)
    };
    let target = if dst.is_empty() {
        None
    } else {
        Some(location(base, dst)?)
    };
    let valid = |p: &Option<PathBuf>, h: &str| p.as_ref().is_none_or(|f| matches_file(f, h));
    if reverse
        && valid(&target, after)
        && (src == dst || source.as_ref().is_none_or(|f| !f.exists()))
    {
        return Ok(());
    }
    if !valid(&source, before) {
        if reverse
            && src != dst
            && valid(&target, after)
            && source.as_ref().is_some_and(|p| !p.exists())
        {
            return Ok(());
        }
        return Err(format!("内容有变动，保留当前文件 {src}"));
    }
    if src != dst && target.as_ref().is_some_and(|f| f.exists()) {
        return Err(format!("目标已存在 {dst}"));
    }
    if check_only {
        return Ok(());
    }
    if let Some(p) = &target {
        fs::create_dir_all(p.parent().ok_or("目录无效")?).report("创建目录失败")?;
        location(base, dst)?;
        if src == dst {
            if !valid(&source, before) {
                return Err(format!("文件已修改 {src}"));
            }
            write(p, body.ok_or("缺少文本")?)?;
        } else if let Some(data) = body {
            create(p, data)?
        } else {
            let old = source.as_ref().ok_or("缺少来源")?;
            if fs::hard_link(old, p).is_err() {
                let mut input = fs::File::open(old).report("原件不可读")?;
                let mut copy = fs::OpenOptions::new()
                    .create_new(true)
                    .write(true)
                    .open(p)
                    .report("请检查目标冲突或目录权限")?;
                let copied = std::io::copy(&mut input, &mut copy).and_then(|_| copy.sync_all());
                drop(copy);
                if copied.is_err() || !matches_file(p, after) {
                    let _ = fs::remove_file(p);
                    return Err(format!("副本校验失败，原件已保留 {src}"));
                }
            }
        }
        if !valid(&target, after) {
            return Err(format!("目标内容校验失败 {dst}"));
        }
    }
    if src != dst {
        if let Some(old) = &source {
            if !valid(&source, before) || fs::remove_file(old).is_err() {
                if let Some(p) = &target {
                    if valid(&target, after) {
                        let _ = fs::remove_file(p);
                    }
                }
                return Err(format!("原文件变化或占用 {src}"));
            }
        }
    }
    Ok(())
}
fn restore(base: &Path, j: &mut Journal, path: &Path) -> Result<()> {
    for s in j.changes.iter().rev() {
        step(base, s, true, true)?
    }
    for s in j.changes.iter().rev() {
        step(base, s, true, false)?
    }
    j.phase = "undone".into();
    save(path, j)
}
fn apply(base: &Path, j: &mut Journal, path: &Path) -> Result<()> {
    save(path, j)?;
    for s in &j.changes {
        if let Err(e) = step(base, s, false, false) {
            return match restore(base, j, path) {
                Ok(_) => Err(format!("{e}。已撤回本次变更")),
                Err(problem) => Err(format!("{e}。保留恢复日志，请核对 {problem}")),
            };
        }
    }
    j.phase = "applied".into();
    save(path, j)
}
fn grant(config: &Path, workspace: &str, token: &str) -> Result<Grant> {
    let g: Grant = load(&local_path(config, token)?)?;
    if g.workspace != workspace {
        return Err("工作区已变化".into());
    }
    root(&g)?;
    Ok(g)
}
#[tauri::command]
pub async fn studio_change(
    state: State<'_, Session>,
    workspace_id: String,
    token: String,
    mode: String,
    changes: Vec<Change>,
) -> Result<Value> {
    state.run(move|p|{
        let app=p.config.canonicalize().report("配置不可用")?;
        let ws=p.current(Some(&workspace_id))?.root.canonicalize().report("工作区不可用")?;
        let g=grant(&app,&workspace_id,&token)?;
        let log=child(&app,format!("journal-{token}.json"))?;
        let base=root(&g)?;
        let last=if log.exists(){Some(load::<Journal>(&log)?)}else{None};
        match mode.as_str(){
            "status"=>Ok(match last{None=>Value::Null,Some(j)=>json!({"phase":j.phase,"changes":j.changes.iter().map(|s|json!({"from":s.change.from,"to":s.change.to,"hash":s.after})).collect::<Vec<_>>()})}),
            "apply"=>{
                if last.is_some_and(|j|j.phase=="pending"){return Err("请先恢复上次中断的变更".into())}
                let mut j=prepare(&g,changes,&app,&ws)?;
                apply(base,&mut j,&log)?;
                Ok(json!(j.changes.len()))
            }
            "undo"=>{
                let mut j=last.ok_or("没有可撤回的变更")?;
                if j.phase=="undone"{return Err("上次变更已撤回".into())}
                restore(base,&mut j,&log)?;
                Ok(json!(j.changes.len()))
            }
            _=>Err("未知操作".into())
        }
    }).await
}

static JOBS: LazyLock<Mutex<BTreeMap<String, Arc<AtomicBool>>>> = LazyLock::new(Default::default);
#[derive(Serialize, Deserialize, Clone)]
pub struct Input {
    relative: String,
    hash: String,
}
fn drain(mut pipe: impl Read + Send + 'static) -> std::thread::JoinHandle<String> {
    std::thread::spawn(move || {
        let mut bytes = vec![];
        let _ = pipe.by_ref().take(128 * 1024).read_to_end(&mut bytes);
        if std::io::copy(&mut pipe, &mut std::io::sink()).unwrap_or_default() > 0 {
            bytes.extend_from_slice("\n[日志已截断]".as_bytes());
        }
        String::from_utf8_lossy(&bytes).into_owned()
    })
}
fn execute(g: &Grant, files: Vec<Input>, script: String, cancel: Arc<AtomicBool>) -> Result<Value> {
    let dir = tempfile::tempdir().report("创建临时工作目录失败")?;
    let base = dir.path();
    let mut size = 0;
    if files.len() > 200 || script.len() > 512 * 1024 || script.trim().is_empty() {
        return Err("请选择至多 200 个输入，脚本须在 512 KiB 以内".into());
    }
    for file in &files {
        if cancel.load(Ordering::Relaxed) {
            return Err("已停止准备".into());
        }
        let source = checked(g, &file.relative, &file.hash)?;
        size += stamp(&source)?.0;
        if size > 512 * 1024 * 1024 {
            return Err("输入副本合计超过 512 MiB".into());
        }
        let dest = location(base, &file.relative)?;
        fs::create_dir_all(dest.parent().ok_or("目录无效")?).report("准备目录失败")?;
        fs::copy(&source, &dest).report("输入复制失败")?;
        if digest_file(&dest)? != file.hash {
            return Err("准备期间输入发生变化".into());
        }
    }
    let entry = base.join(".research_task.py");
    create(&entry, script.as_bytes())?;
    let mut cmd = Command::new(if cfg!(windows) {
        "python.exe"
    } else {
        "python3"
    });
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    let mut child = cmd
        .args(["-I", "-X", "utf8", "-u"])
        .arg(&entry)
        .current_dir(base)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .report("请在系统 PATH 中配置 Python 3")?;
    let out = drain(child.stdout.take().ok_or("读取输出失败")?);
    let err = drain(child.stderr.take().ok_or("读取日志失败")?);
    let start = Instant::now();
    let mut status = "completed";
    let code = loop {
        if let Some(v) = child.try_wait().report("读取进程失败")? {
            if !v.success() {
                status = "failed"
            }
            break v.code();
        }
        if cancel.load(Ordering::Relaxed) || start.elapsed() > Duration::from_secs(300) {
            status = if cancel.load(Ordering::Relaxed) {
                "cancelled"
            } else {
                "timeout"
            };
            let _ = child.kill();
            let _ = child.wait();
            break None;
        }
        std::thread::sleep(Duration::from_millis(70));
    };
    for _ in 0..20 {
        if out.is_finished() && err.is_finished() {
            break;
        }
        std::thread::sleep(Duration::from_millis(25));
    }
    let collect = |t: std::thread::JoinHandle<String>| {
        if t.is_finished() {
            t.join().unwrap_or_default()
        } else {
            "[子进程仍持有日志管道]".to_string()
        }
    };
    let stdout = collect(out);
    let stderr = collect(err);
    let mut outputs = vec![];
    let mut skipped = 0;
    let mut total = 0;
    for e in WalkDir::new(base)
        .follow_links(false)
        .max_depth(32)
        .into_iter()
        .filter_entry(|e| {
            e.depth() == 0
                || (!linked(e.path()).unwrap_or(true)
                    && !crate::directory::excluded(&handle_name(e.path())))
        })
    {
        let Ok(e) = e else {
            skipped += 1;
            continue;
        };
        if !e.file_type().is_file() {
            continue;
        }
        let rel = e
            .path()
            .strip_prefix(base)
            .map_err(|_| "输出路径不正确")?
            .to_string_lossy()
            .replace('\\', "/");
        if files
            .iter()
            .any(|v| v.relative == rel && matches_file(e.path(), &v.hash))
        {
            continue;
        }
        let size = stamp(e.path())?.0;
        if outputs.len() >= 80 || size > 8 * 1024 * 1024 || total + size > 16 * 1024 * 1024 {
            skipped += 1;
            continue;
        }
        let bytes = read(e.path(), 8 * 1024 * 1024)?;
        total += size;
        outputs.push(
            json!({"name":rel,"hash":digest(&bytes),"size":size,"data":STANDARD.encode(bytes)}),
        );
    }
    Ok(
        json!({"inputs":files,"scriptHash":digest(script.as_bytes()),"status":status,"exit":code,"stdout":stdout,"stderr":stderr,"outputs":outputs,"skipped":skipped,"elapsedMs":start.elapsed().as_millis() as u64}),
    )
}
#[tauri::command]
pub async fn studio_stop(workspace_id: String, id: String) -> Result<()> {
    let jobs = JOBS.lock().map_err(|_| "运行状态不可用")?;
    if let Some(v) = jobs.get(&format!("{workspace_id}/{id}")) {
        v.store(true, Ordering::Relaxed)
    }
    Ok(())
}
#[tauri::command]
pub async fn studio_run(
    state: State<'_, Session>,
    workspace_id: String,
    token: String,
    id: String,
    files: Vec<Input>,
    script: String,
) -> Result<Value> {
    let key = format!("{workspace_id}/{id}");
    let g = state
        .run(move |p| {
            p.current(Some(&workspace_id))?;
            grant(&p.config, &workspace_id, &token)
        })
        .await?;
    let cancel = Arc::new(AtomicBool::new(false));
    {
        let mut jobs = JOBS.lock().map_err(|_| "运行状态不可用")?;
        if jobs.contains_key(&key) {
            return Err("重复的运行编号".into());
        }
        jobs.insert(key.clone(), cancel.clone());
    }
    let result=async{
        let yes=rfd::AsyncMessageDialog::new().set_title("执行已审阅的 Python 代码")
        .set_description(format!("将在临时目录运行 Python，复制 {} 个输入。代码以您的账户权限执行，可访问其他文件及网络。只运行您已审阅并信任的代码。脚本 SHA-256 前 12 位 {}",files.len(),&digest(script.as_bytes())[..12]))
        .set_buttons(rfd::MessageButtons::YesNo).show().await;
        if yes!=rfd::MessageDialogResult::Yes || cancel.load(Ordering::Relaxed){return Err("已取消运行".into())}
        tauri::async_runtime::spawn_blocking(move||execute(&g,files,script,cancel)).await.report("运行任务中断")?
    }.await;
    JOBS.lock().map_err(|_| "运行状态不可用")?.remove(&key);
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    fn fixture() -> (tempfile::TempDir, Grant, PathBuf) {
        let dir = tempfile::tempdir().unwrap();
        let base = dir.path().canonicalize().unwrap();
        let root = base.join("qa");
        fs::create_dir(&root).unwrap();
        fs::write(root.join("a.csv"), "x\n8\n").unwrap();
        fs::write(root.join("doc.md"), "a.csv").unwrap();
        let mut g = Grant {
            workspace: "local".into(),
            roots: vec![root],
            cache: BTreeMap::new(),
        };
        scan(&mut g, "t", &base.join("config"), &base.join("work")).unwrap();
        (dir, g, base.join("log.json"))
    }
    fn changes() -> Vec<Change> {
        vec![
            Change {
                from: "a.csv".into(),
                to: "raw/a.csv".into(),
                hash: digest(b"x\n8\n"),
                text: None,
            },
            Change {
                from: "doc.md".into(),
                to: "doc.md".into(),
                hash: digest(b"a.csv"),
                text: Some("raw/a.csv".into()),
            },
            Change {
                from: "".into(),
                to: "summary.md".into(),
                hash: "".into(),
                text: Some("new".into()),
            },
        ]
    }
    #[test]
    fn edit_move_create_and_persistent_undo() {
        let (_d, g, p) = fixture();
        let base = root(&g).unwrap();
        let mut j = prepare(&g, changes(), &p, &p).unwrap();
        apply(base, &mut j, &p).unwrap();
        assert!(!base.join("a.csv").exists());
        assert!(base.join("summary.md").exists());
        assert_eq!(
            fs::read_to_string(base.join("doc.md")).unwrap(),
            "raw/a.csv"
        );
        let mut again: Journal = load(&p).unwrap();
        restore(base, &mut again, &p).unwrap();
        assert_eq!(fs::read_to_string(base.join("a.csv")).unwrap(), "x\n8\n");
        assert_eq!(fs::read_to_string(base.join("doc.md")).unwrap(), "a.csv");
        assert!(!base.join("summary.md").exists());
    }
    #[test]
    fn stale_conflict_and_traversal_are_blocked() {
        let (_d, g, p) = fixture();
        let base = root(&g).unwrap();
        for invalid in [
            "doc.md",
            "../leak",
            ".config/f",
            "C:/evil",
            r"nested\file",
            "/absolute",
            "credentials/db",
            "name.",
        ] {
            let mut batch = changes();
            batch[0].to = invalid.into();
            assert!(prepare(&g, batch, &p, &p).is_err(), "{invalid}");
        }
        fs::write(base.join("a.csv"), "x\n9\n").unwrap();
        assert!(prepare(&g, changes(), &p, &p).is_err());
        assert!(!p.exists());
    }
    #[test]
    fn interruption_recovery_keeps_unrelated_edits() {
        let (_d, g, p) = fixture();
        let base = root(&g).unwrap();
        let mut j = prepare(&g, changes(), &p, &p).unwrap();
        save(&p, &j).unwrap();
        step(base, &j.changes[0], false, false).unwrap();
        restore(base, &mut j, &p).unwrap();
        assert!(base.join("a.csv").exists());
        apply(base, &mut j, &p).unwrap();
        fs::write(base.join("doc.md"), "human").unwrap();
        assert!(restore(base, &mut j, &p).is_err());
        assert!(base.join("summary.md").exists());
        assert_eq!(fs::read_to_string(base.join("doc.md")).unwrap(), "human");
    }
    #[test]
    fn verify_rehashes_same_mtime() {
        let (_d, mut g, p) = fixture();
        let f = root(&g).unwrap().join("a.csv");
        let m = f.metadata().unwrap().modified().unwrap();
        fs::write(&f, "x\n9\n").unwrap();
        fs::OpenOptions::new()
            .write(true)
            .open(&f)
            .unwrap()
            .set_modified(m)
            .unwrap();
        scan(&mut g, "t", &p, &p).unwrap();
        assert_eq!(g.cache[&f]["hash"], digest(b"x\n8\n"));
        for v in g.cache.values_mut() {
            v["mtime"] = Value::Null
        }
        scan(&mut g, "t", &p, &p).unwrap();
        assert_eq!(g.cache[&f]["hash"], digest(b"x\n9\n"));
    }
    #[test]
    fn python_copies_inputs_captures_outputs_and_failure() {
        let (_d, g, _) = fixture();
        let run = |script: &str| {
            execute(
                &g,
                vec![Input {
                    relative: "a.csv".into(),
                    hash: digest(b"x\n8\n"),
                }],
                script.into(),
                Arc::new(AtomicBool::new(false)),
            )
            .unwrap()
        };
        let r=run("print(open('a.csv').read());open('a.csv','w').write('9');open('result.txt','w').write('done')");
        assert_eq!(r["status"], "completed");
        assert_eq!(r["outputs"].as_array().unwrap().len(), 2);
        assert!(r["stdout"].as_str().unwrap().contains('8'));
        assert_eq!(
            fs::read_to_string(root(&g).unwrap().join("a.csv")).unwrap(),
            "x\n8\n"
        );
        let failed = run("raise ValueError('failure')");
        assert_eq!(failed["status"], "failed");
        assert_ne!(failed["exit"], 0);
    }
    #[test]
    fn python_cancellation() {
        let (_d, g, _) = fixture();
        let cancel = Arc::new(AtomicBool::new(false));
        let stop = cancel.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(300));
            stop.store(true, Ordering::Relaxed);
        });
        assert_eq!(
            execute(&g, vec![], "import time;time.sleep(10)".into(), cancel).unwrap()["status"],
            "cancelled"
        );
    }
}
