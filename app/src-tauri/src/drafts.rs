use crate::{
    fsutil::*,
    store::{Item, Store},
};
use serde::{Deserialize, Serialize};
use std::{
    fs,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

const MAX_DRAFT_BYTES: u64 = 16 * 1024 * 1024;
const MAX_TOTAL_BYTES: u64 = 64 * 1024 * 1024;
const MAX_COUNT: usize = 100;

#[derive(Serialize, Deserialize)]
struct Draft {
    schema: u8,
    workspace_id: String,
    saved_ns: u64,
    item: Item,
}

fn draft_path(directory: &Path, id: &str) -> Result<PathBuf> {
    if !valid_id(id) {
        return Err("草稿编号无效".into());
    }
    child(directory, format!("draft-{}.json", digest(id.as_bytes())))
}
fn check_identity(item: &Item, id: &str) -> Result<()> {
    if item["id"].as_str() != Some(id)
        || !item["kind"].is_string()
        || !item["body"].is_string()
        || !item["title"].is_string()
        || !item["rev"].is_u64()
    {
        return Err("草稿格式或编号不一致".into());
    }
    Ok(())
}

fn entries(directory: &Path) -> Result<(Vec<PathBuf>, u64)> {
    let mut list = Vec::new();
    let mut bytes = 0;
    for entry in directory.read_dir().report("读取草稿目录失败")? {
        let entry = entry.report("检查草稿失败")?;
        let path = entry.path();
        if path.extension().is_none_or(|e| e != "json") {
            continue;
        }
        if linked(&path)? || !entry.file_type().report("读取草稿类型失败")?.is_file() {
            return Err("草稿目录不支持链接".into());
        }
        let size = entry.metadata().report("检查草稿大小失败")?.len();
        if size > MAX_DRAFT_BYTES || bytes + size > MAX_TOTAL_BYTES || list.len() >= MAX_COUNT {
            return Err("草稿目录超出容量，请检查 .researchos/drafts".into());
        }
        list.push(path);
        bytes += size;
    }
    Ok((list, bytes))
}

impl Store {
    pub fn draft(&self, id: &str, item: Option<Item>) -> Result<()> {
        let directory = folder(&self.root, ".researchos/drafts")?;
        let path = draft_path(&directory, id)?;
        let Some(item) = item else {
            match fs::remove_file(path) {
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(()),
                result => return result.report("清除草稿失败"),
            }
        };
        check_identity(&item, id)?;
        let saved_ns = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .report("读取保存时间失败")?
            .as_nanos()
            .try_into()
            .report("时间超出范围")?;
        let data = serde_json::to_vec(&Draft {
            schema: 1,
            workspace_id: self.id.clone(),
            saved_ns,
            item,
        })
        .report("草稿编码失败")?;
        if data.len() as u64 > MAX_DRAFT_BYTES {
            return Err("草稿超过 16 MiB。上次草稿已保留，请拆分记录或另存附件".into());
        }
        let (paths, total) = entries(&directory)?;
        let old_size = if paths.contains(&path) {
            path.metadata().report("检查旧草稿失败")?.len()
        } else {
            if paths.len() >= MAX_COUNT {
                return Err("已有 100 份草稿，请整理后再试".into());
            }
            0
        };
        if total.saturating_sub(old_size) + data.len() as u64 > MAX_TOTAL_BYTES {
            return Err("工作区草稿总量超过 64 MiB，请先整理已有草稿".into());
        }
        write(&path, &data)
    }

    pub fn drafts(&self) -> Result<Vec<Item>> {
        let directory = folder(&self.root, ".researchos/drafts")?;
        let mut drafts = Vec::new();
        for path in entries(&directory)?.0 {
            let data = read(&path, MAX_DRAFT_BYTES)?;
            let draft: Draft = serde_json::from_slice(&data)
                .report(&format!("草稿损坏，原件保留在 {}", path.display()))?;
            if draft.schema != 1 || draft.workspace_id != self.id {
                return Err("草稿版本或工作区不一致，请检查 .researchos/drafts".into());
            }
            let id = draft.item["id"].as_str().ok_or("草稿缺少编号")?;
            check_identity(&draft.item, id)?;
            if draft_path(&directory, id)? != path {
                return Err("草稿文件名与内容不一致".into());
            }
            drafts.push(draft)
        }
        drafts.sort_by_key(|d| std::cmp::Reverse(d.saved_ns));
        Ok(drafts.into_iter().map(|d| d.item).collect())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn note(id: &str) -> Item {
        json!({"id":id,"kind":"note","title":"研究草稿","body":"内容","rev":0,"projectId":"project","updatedAt":"original"})
    }
    #[test]
    fn draft_survives_restart_without_creating_an_item_or_crossing_workspaces() -> Result<()> {
        let root = tempfile::tempdir().unwrap();
        let a = Store::create(&root.path().join("a"))?;
        let b = Store::create(&root.path().join("b"))?;
        assert!(a.drafts()?.is_empty());
        a.draft("doc", Some(note("doc")))?;
        let mut updated = note("doc");
        updated["body"] = json!("再次输入");
        a.draft("doc", Some(updated.clone()))?;
        assert!(b.drafts()?.is_empty());
        assert!(a.contents()?.is_empty());
        assert!(a.history("doc")?.is_empty());
        drop(a);
        let a = Store::open(&root.path().join("a"), None)?;
        assert_eq!(a.drafts()?, vec![updated]);
        let archive = crate::backup::backup(&a, root.path())?;
        assert!(!archive.join(".researchos").exists());
        a.draft("doc", None)?;
        a.draft("doc", None)?;
        assert!(a.drafts()?.is_empty());
        Ok(())
    }

    #[test]
    fn invalid_or_oversized_update_preserves_previous_draft() -> Result<()> {
        let root = tempfile::tempdir().unwrap();
        let a = Store::create(root.path())?;
        a.draft("doc", Some(note("doc")))?;
        assert!(a.draft("doc", Some(note("other"))).is_err());
        assert!(a.draft("../outside", None).is_err());
        let mut huge = note("doc");
        huge["body"] = Item::String("x".repeat(MAX_DRAFT_BYTES as usize));
        assert!(a.draft("doc", Some(huge)).is_err());
        assert_eq!(a.drafts()?, vec![note("doc")]);
        Ok(())
    }

    #[test]
    fn draft_quota_never_evicts_an_older_edit() -> Result<()> {
        let root = tempfile::tempdir().unwrap();
        let a = Store::create(root.path())?;
        let d = folder(&a.root, ".researchos/drafts")?;
        for i in 0..MAX_COUNT {
            let id = i.to_string();
            let file = draft_path(&d, &id)?;
            save(
                &file,
                &Draft {
                    schema: 1,
                    workspace_id: a.id.clone(),
                    item: note(&id),
                    saved_ns: i as u64,
                },
            )?;
        }
        assert!(a.draft("new", Some(note("new"))).is_err());
        a.draft("0", Some(note("0")))?;
        let all = a.drafts()?;
        assert_eq!(all.len(), MAX_COUNT);
        assert_eq!(all[0]["id"], "0");
        Ok(())
    }
}
