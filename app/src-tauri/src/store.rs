use crate::fsutil::*;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, BTreeSet},
    fs::{self, File, OpenOptions},
    path::{Path, PathBuf},
};
use time::{format_description::well_known::Rfc3339, OffsetDateTime};

const ITEM_LIMIT: u64 = 16 * 1024 * 1024;
pub const MARKER: &str = "ResearchOS.json";
pub const FOLDERS: [&str; 4] = ["Records", "Assets", "History", "Conflicts"];
pub type Item = Value;

#[derive(Default)]
struct Revision {
    number: u64,
    hash: String,
    created: Value,
    updated: Value,
    immutable: bool,
}

#[derive(Serialize, Deserialize)]
struct Entry {
    item: Item,
    #[serde(serialize_with = "portable_path")]
    path: PathBuf,
    hash: String,
    prior: Option<String>,
}

fn portable_path<S: serde::Serializer>(
    path: &Path,
    serializer: S,
) -> std::result::Result<S::Ok, S::Error> {
    serializer.serialize_str(&path.to_string_lossy().replace('\\', "/"))
}

#[derive(Serialize, Deserialize)]
struct Event {
    schema: u8,
    origin: String,
    request: String,
    key: String,
    changes: Vec<Entry>,
}

pub struct Store {
    pub root: PathBuf,
    pub id: String,
    _lease: File,
}

fn now() -> Result<String> {
    OffsetDateTime::now_utc()
        .format(&Rfc3339)
        .report("读取系统时间失败")
}
fn id(item: &Item) -> Result<&str> {
    item["id"]
        .as_str()
        .filter(|s| valid_id(s))
        .ok_or_else(|| "记录 ID 无效".into())
}
fn revision(item: &Item) -> Result<u64> {
    item["rev"]
        .as_u64()
        .filter(|x| *x < 9_007_199_254_740_990)
        .ok_or_else(|| "记录版本无效".into())
}
fn markdown(item: &Item) -> Result<String> {
    let mut meta = item.clone();
    let body = meta
        .as_object_mut()
        .ok_or("记录结构错误")?
        .remove("body")
        .unwrap_or_default();
    let title = meta["title"]
        .as_str()
        .filter(|s| !s.contains(['\r', '\n']))
        .ok_or("标题只支持单行文字")?;
    let out = format!(
        "---\n{}\n---\n\n# {title}\n\n{}",
        serde_json::to_string(&meta).report("记录编码失败")?,
        body.as_str().ok_or("正文应为 Markdown 字符串")?
    );
    if out.len() as u64 > ITEM_LIMIT {
        return Err("单条记录超过 16 MiB，请将大型数据另存为附件".into());
    }
    Ok(out)
}
fn parse(bytes: &[u8]) -> Result<Item> {
    let s = std::str::from_utf8(bytes)
        .report("记录应为 UTF-8")?
        .trim_start_matches('\u{feff}')
        .replace("\r\n", "\n");
    let (meta, rest) = s
        .strip_prefix("---\n")
        .and_then(|s| s.split_once("\n---\n"))
        .ok_or("缺少记录元数据")?;
    let mut item: Item = serde_json::from_str(meta).report("请检查记录头的 JSON 格式")?;
    id(&item)?;
    if item["schema_version"].as_u64().unwrap_or(1) != 1 {
        return Err("记录格式较新，请升级应用".into());
    }
    let (title, body) = rest
        .trim_start_matches('\n')
        .strip_prefix("# ")
        .ok_or("缺少一级标题")?
        .split_once('\n')
        .unwrap_or_else(|| (rest.trim_start_matches('\n').trim_start_matches("# "), ""));
    item["title"] = json!(title);
    item["body"] = json!(body.strip_prefix('\n').unwrap_or(body));
    Ok(item)
}
fn validate(item: &Item) -> Result<()> {
    id(item)?;
    revision(item)?;
    if !item["kind"].is_string() || !item["title"].is_string() || !item["body"].is_string() {
        return Err("记录缺少类型、标题或正文".into());
    }
    Ok(())
}

impl Store {
    pub fn create(path: &Path) -> Result<Self> {
        fs::create_dir_all(path).report("创建目录失败")?;
        ensure_empty(path)?;
        save(&path.join(MARKER), &json!({"schema":1,"id":uid()}))?;
        Self::open(path, None)
    }
    pub fn open(path: &Path, expected: Option<&str>) -> Result<Self> {
        if !path.is_absolute() {
            return Err("请选择有效工作区".into());
        }
        let marker = child(path, MARKER)?;
        if !marker.is_file() {
            return Err("找不到 ResearchOS.json。请连接磁盘或打开其他工作区".into());
        }
        folder(path, ".researchos")?;
        let lease = OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .open(child(path, ".researchos/session.lock")?)
            .report("工作区打开失败")?;
        lease
            .try_lock()
            .report("工作区正由其他进程写入，请稍候重试")?;
        let info: Value = load(&marker)?;
        let id = id(&info)?.to_string();
        if expected.is_some_and(|s| s != id) {
            return Err("STALE: 工作区已切换，请刷新".into());
        }
        if info["schema"] != 1 {
            return Err("工作区格式不兼容，请检查版本".into());
        }
        for d in FOLDERS.iter().chain([".researchos"].iter()) {
            folder(path, d)?;
        }
        let store = Self {
            root: path.to_owned(),
            id,
            _lease: lease,
        };
        store.recover()?;
        Ok(store)
    }
    fn event_path(&self, key: &str) -> Result<PathBuf> {
        if !valid_id(key) {
            return Err("无效的事务编号".into());
        }
        child(&self.root, format!("History/txn-{key}.json"))
    }
    fn pending(&self) -> Result<PathBuf> {
        child(&self.root, "History/pending.transaction")
    }

    // pending.transaction is the commit decision, outside all disposable caches.
    fn recover(&self) -> Result<()> {
        let pending = self.pending()?;
        if !pending.try_exists().report("检查待恢复记录失败")? {
            return Ok(());
        }
        let event: Event = load(&pending)?;
        let dest = self.event_path(&event.key)?;
        if event.schema != 1 || event.origin != "desktop" {
            return Err("未知事务版本，请保留原目录".into());
        }
        if dest.try_exists().report("读取历史失败")? {
            if digest_file(&dest)? != digest_file(&pending)? {
                return Err("事务冲突，原件已保留".into());
            }
            return fs::remove_file(pending).report("清理恢复记录失败");
        }
        for change in &event.changes {
            validate(&change.item)?;
            if !change.path.starts_with("Records")
                || change.path.extension().and_then(|s| s.to_str()) != Some("md")
            {
                return Err("无效的记录路径".into());
            }
            let path = child(&self.root, &change.path)?;
            let data = markdown(&change.item)?;
            if digest(data.as_bytes()) != change.hash {
                return Err("恢复文件损坏，已停止".into());
            }
            let actual = if path.try_exists().report("文件状态未知")? {
                Some(digest_file(&path)?)
            } else {
                None
            };
            if actual.as_ref() == Some(&change.hash) {
                continue;
            }
            if actual != change.prior {
                let alternative = self.root.join("Conflicts").join(format!(
                    "pending-{}-{}.md",
                    event.key,
                    id(&change.item)?
                ));
                write(&alternative, data.as_bytes())?;
                return Err(format!("CONFLICT: 恢复期间原文发生变化。请将 {} 的外部版本另存后恢复原件，再打开工作区。待保存内容已存于 Conflicts。",path.display()));
            }
            write(&path, data.as_bytes())?;
        }
        fs::rename(pending, dest).report("提交历史失败，重启后将恢复")
    }

    fn events(&self) -> Result<impl Iterator<Item = Result<Event>>> {
        let list = files(&self.root.join("History"))?;
        Ok(list
            .into_iter()
            .filter(|p| p.extension().is_some_and(|s| s == "json"))
            .map(|p| {
                let e: Event = load(&p)?;
                if e.schema != 1 {
                    return Err("不支持的历史格式".into());
                }
                Ok(e)
            }))
    }
    pub fn history(&self, target: &str) -> Result<Vec<Item>> {
        let mut versions = Vec::new();
        for e in self.events()? {
            for entry in e?.changes {
                if id(&entry.item)? == target {
                    versions.push(entry.item)
                }
            }
        }
        versions.sort_by_key(|v| std::cmp::Reverse(v["rev"].as_u64()));
        Ok(versions)
    }

    // Reconcile user edits against immutable receipts, without rewriting the source file.
    fn scan(&self) -> Result<BTreeMap<String, Entry>> {
        let mut latest: BTreeMap<String, Revision> = BTreeMap::new();
        for event in self.events()? {
            for change in event?.changes {
                let v = latest.entry(id(&change.item)?.to_owned()).or_default();
                let rev = revision(&change.item)?;
                if rev > v.number {
                    *v = Revision {
                        number: rev,
                        hash: change.hash,
                        created: change.item["createdAt"].clone(),
                        updated: change.item["updatedAt"].clone(),
                        immutable: matches!(change.item["kind"].as_str(), Some("run" | "snapshot")),
                    }
                }
            }
        }
        let mut map = BTreeMap::new();
        let mut external = Vec::new();
        for path in files(&self.root.join("Records"))? {
            if path.extension().is_none_or(|e| e != "md") {
                continue;
            }
            let bytes = read(&path, ITEM_LIMIT)?;
            let hash = digest(&bytes);
            let mut item = parse(&bytes).map_err(|e| format!("{}\n{e}", path.display()))?;
            let key = id(&item)?.to_owned();
            if map.contains_key(&key) {
                return Err(format!(
                    "重复记录 {key}，请将副本移出 Records 后重试（{}）",
                    path.display()
                ));
            }
            let relative = path
                .strip_prefix(&self.root)
                .report("记录路径越界")?
                .to_owned();
            let old = latest.remove(&key).unwrap_or_default();
            let mut rev = old.number;
            if hash != old.hash {
                if old.immutable {
                    return Err(format!(
                        "冻结记录 {key} 的原文被外部修改。请保留原文并从备份还原工作区。"
                    ));
                }
                rev += 1;
                item["rev"] = json!(rev);
                item["updatedAt"] = json!(now()?);
                item["createdAt"] = if old.created.is_null() {
                    item["updatedAt"].clone()
                } else {
                    old.created
                };
                validate(&item)?;
                external.push(Entry {
                    item: item.clone(),
                    hash: hash.clone(),
                    path: relative.clone(),
                    prior: Some(old.hash),
                });
            } else {
                item["updatedAt"] = old.updated;
                item["createdAt"] = old.created;
            }
            item["rev"] = json!(rev);
            validate(&item)?;
            map.insert(
                key,
                Entry {
                    item,
                    hash,
                    path: relative,
                    prior: None,
                },
            );
        }
        if let Some((key, _)) = latest.first_key_value() {
            return Err(format!(
                "记录 {key} 已移出 Records 或被外部删除。请将原件放回 Records，或从备份还原。"
            ));
        }
        for entry in external {
            let key = uid();
            save(
                &self.event_path(&key)?,
                &Event {
                    schema: 1,
                    key,
                    origin: "external".into(),
                    request: String::new(),
                    changes: vec![entry],
                },
            )?;
        }
        Ok(map)
    }
    pub fn commit(&self, key: &str, items: Vec<Item>) -> Result<()> {
        self.checked_commit(key, items, &BTreeMap::new())
    }
    pub fn checked_commit(
        &self,
        key: &str,
        items: Vec<Item>,
        expected: &BTreeMap<String, u64>,
    ) -> Result<()> {
        let receipt = self.event_path(key)?;
        if items.is_empty() {
            return Err("未选择要保存的记录".into());
        }
        let request = digest(&serde_json::to_vec(&items).report("请求编码失败")?);
        if receipt.try_exists().report("检查回执失败")? {
            let old: Event = load(&receipt)?;
            if old.request == request {
                return Ok(());
            }
            return Err("事务编号已被其他请求使用".into());
        }
        let current = match self.scan() {
            Ok(v) => v,
            Err(e) => {
                save(
                    &self.root.join(format!("Conflicts/draft-{}.json", uid())),
                    &items,
                )?;
                return Err(format!("CONFLICT: {e}。草稿已存于 Conflicts"));
            }
        };
        for (key, wanted) in expected {
            let entry = current.get(key).ok_or("依赖已移除，请重新生成计划")?;
            if entry.item["deleted"] == true || revision(&entry.item)? != *wanted {
                return Err("依赖版本变化，请重新核对计划".into());
            }
        }
        // Even deleted entries reserve their code. Older duplicates remain editable.
        let code_key = |v: &Item| {
            let code = v["number10"].as_str()?.trim().to_uppercase();
            if code.is_empty() || !matches!(v["kind"].as_str(), Some("experiment" | "method")) {
                return None;
            }
            let parent = if v["kind"] == "experiment" {
                v["experimentId"].as_str().unwrap_or_default()
            } else { "" };
            Some((v["projectId"].as_str().unwrap_or_default().to_owned(),parent.to_owned(),code))
        };
        let mut reserved: BTreeSet<_> = current.values().filter_map(|entry| code_key(&entry.item)).collect();
        let mut ids = BTreeSet::new();
        for item in &items {
            validate(item)?;
            let i = id(item)?;
            if let Some(key) = code_key(item) {
                if current.get(i).and_then(|old| code_key(&old.item)).as_ref() != Some(&key)
                    && !reserved.insert(key) {
                    return Err("编号已占用，请刷新后重试".into());
                }
            }
            if !ids.insert(i.to_ascii_lowercase()) {
                return Err("同一事务中记录重复".into());
            }
            if !current.contains_key(i)
                && child(&self.root, format!("Records/doc-{i}.md"))?
                    .try_exists()
                    .report("检查新记录位置失败")?
            {
                return Err("记录文件名与现有文件冲突，请重新创建".into());
            }
            let rev = current
                .get(i)
                .map(|e| revision(&e.item))
                .transpose()?
                .unwrap_or(0);
            if let Some(previous) = current.get(i) {
                if matches!(previous.item["kind"].as_str(), Some("run" | "snapshot")) {
                    let mut next = item.clone();
                    let mut baseline = previous.item.clone();
                    for field in ["deleted", "updatedAt", "createdAt", "rev", "schema_version"] {
                        next.as_object_mut().ok_or("记录无效")?.remove(field);
                        baseline.as_object_mut().ok_or("记录无效")?.remove(field);
                    }
                    if baseline != next {
                        return Err("冻结记录已锁定，请另存新版本".into());
                    }
                }
            }
            if revision(item)? != rev {
                save(
                    &self.root.join(format!("Conflicts/draft-{}.json", uid())),
                    &items,
                )?;
                return Err(format!(
                    "CONFLICT: 记录已更新到第 {rev} 版，未覆盖原文。草稿保存在 Conflicts 目录。"
                ));
            }
        }
        let mut event = Event {
            schema: 1,
            key: key.into(),
            request,
            origin: "desktop".into(),
            changes: Vec::new(),
        };
        let timestamp = now()?;
        for mut item in items {
            let i = id(&item)?;
            let old = current.get(i);
            let path = old
                .map(|e| e.path.clone())
                .unwrap_or_else(|| PathBuf::from(format!("Records/doc-{i}.md")));
            let prior = old.map(|e| e.hash.clone());
            item["schema_version"] = json!(1);
            item["rev"] = json!(revision(&item)? + 1);
            item["createdAt"] = old
                .map(|e| e.item["createdAt"].clone())
                .unwrap_or_else(|| json!(timestamp));
            item["updatedAt"] = json!(timestamp);
            let hash = digest(markdown(&item)?.as_bytes());
            event.changes.push(Entry {
                item,
                path,
                hash,
                prior,
            });
        }
        let decision = serde_json::to_vec(&event).report("提交编码失败")?;
        if decision.len() > 64 * 1024 * 1024 {
            return Err("单次保存超过 64 MiB，请分开提交".into());
        }
        write(&self.pending()?, &decision)?;
        self.recover()
    }
    pub fn contents(&self) -> Result<Vec<Item>> {
        let mut out: Vec<_> = self.scan()?.into_values().map(|e| e.item).collect();
        out.sort_by(|a, b| b["updatedAt"].as_str().cmp(&a["updatedAt"].as_str()));
        Ok(out)
    }
    pub fn index(&self, items: &[Item]) -> Result<()> {
        let index = child(&self.root, ".researchos/index.sqlite")?;
        let tmp = self.root.join(format!(".researchos/{}.tmp", uid()));
        {
            let mut db = rusqlite::Connection::open(&tmp).report("打开索引失败")?;
            db.execute_batch("CREATE TABLE docs(id TEXT PRIMARY KEY, rev INTEGER, kind TEXT, title TEXT, body TEXT, project_id TEXT); CREATE INDEX project ON docs(project_id);").report("索引初始化失败")?;
            let tx = db.transaction().report("建立索引事务失败")?;
            for it in items.iter().filter(|v| v["deleted"] != true) {
                tx.execute(
                    "INSERT INTO docs VALUES (?,?,?,?,?,?)",
                    rusqlite::params![
                        id(it)?,
                        revision(it)?,
                        it["kind"].as_str(),
                        it["title"].as_str(),
                        it["body"].as_str(),
                        it["projectId"].as_str()
                    ],
                )
                .report("重建索引失败")?;
            }
            tx.commit().report("索引提交失败")?;
        }
        fs::rename(tmp, index).report("替换索引失败")
    }
}
