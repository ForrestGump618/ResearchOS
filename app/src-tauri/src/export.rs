use crate::{
    fsutil::*,
    store::{Item, Store},
};

fn lookup<'a>(items: &'a [Item], id: &str) -> Result<&'a Item> {
    items
        .iter()
        .find(|x| x["id"].as_str() == Some(id) && x["deleted"] != true)
        .ok_or_else(|| "来源已移除或尚未保存，请检查后再导出".into())
}

fn denied(item: &Item) -> bool {
    !item["restricted"].is_null() && item["restricted"] != false
}

fn check_scope(item: &Item, items: &[Item]) -> Result<()> {
    if denied(item) {
        return Err("来源记录受限，已停止导出".into());
    }
    if !item["projectId"].is_null() {
        let project_id = item["projectId"].as_str().ok_or("项目编号有误")?;
        let project = lookup(items, project_id)?;
        if project["kind"] != "project" || denied(project) {
            return Err("所属项目受限或无法核对权限，已停止导出".into());
        }
    }
    Ok(())
}

fn check_sources(item: &Item, items: &[Item]) -> Result<()> {
    check_scope(item, items)?;
    // A frozen run may depend on a dataset whose project changed after the run.
    for source in [
        &item["analysisId"],
        &item["run"]["dataset"]["id"],
        &item["lab"]["dataset"]["id"],
    ] {
        if !source.is_null() {
            let upstream = lookup(items, source.as_str().ok_or("来源编号有误")?)?;
            check_scope(upstream, items)?;
        }
    }
    Ok(())
}

fn attached(item: &Item, hash: &str) -> bool {
    item["files"]
        .as_array()
        .is_some_and(|list| list.iter().any(|x| x["hash"].as_str() == Some(hash)))
}

#[derive(Clone)]
pub struct ExportSource {
    pub id: String,
    pub rev: u64,
    pub hash: Option<String>,
}
impl ExportSource {
    pub fn check(&self, store: &Store) -> Result<()> {
        self.check_items(&store.contents()?)
    }

    fn check_items(&self, items: &[Item]) -> Result<()> {
        let item = lookup(items, &self.id)?;
        if self.rev == 0 || item["rev"].as_u64() != Some(self.rev) {
            return Err("来源版本已变化，请刷新后重新预览导出内容".into());
        }
        check_sources(item, items)?;
        if let Some(hash) = &self.hash {
            if !valid_hash(hash) || !attached(item, hash) {
                return Err("原件尚未关联到此记录，请保存后再试".into());
            }
            // Content deduplication must not let another project downgrade a restricted original.
            for other in items
                .iter()
                .filter(|x| x["deleted"] != true && attached(x, hash))
            {
                check_sources(other, items)
                    .map_err(|_| "同一原件还关联受限或权限待核对的来源，已停止导出")?;
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn require_live_current_source_and_its_project() {
        let req = ExportSource {
            id: "note".into(),
            rev: 1,
            hash: None,
        };
        let mut src = json!({"id":"note","kind":"note","rev":1});
        assert!(req.check_items(&[]).is_err());
        assert!(req.check_items(std::slice::from_ref(&src)).is_ok());
        for (field, value) in [
            ("deleted", json!(true)),
            ("rev", json!(2)),
            ("restricted", json!(true)),
            ("restricted", json!("unknown")),
        ] {
            let mut blocked = src.clone();
            blocked[field] = value;
            assert!(req.check_items(&[blocked]).is_err());
        }
        src["projectId"] = json!("private");
        assert!(req.check_items(std::slice::from_ref(&src)).is_err());
        let project = json!({"id":"private","kind":"project","rev":1,"restricted":false});
        assert!(req.check_items(&[src.clone(), project.clone()]).is_ok());
        for (field, value) in [
            ("deleted", json!(true)),
            ("kind", json!("note")),
            ("restricted", json!(true)),
        ] {
            let mut blocked = project.clone();
            blocked[field] = value;
            assert!(req.check_items(&[src.clone(), blocked]).is_err());
        }
    }

    #[test]
    fn original_must_be_attached_and_not_shared_with_restricted_sources() {
        let hash = digest(b"original");
        let req = ExportSource {
            id: "a".into(),
            rev: 3,
            hash: Some(hash.clone()),
        };
        let mut source = json!({"id":"a","rev":3,"files":[{"hash":hash}]});
        let locked = json!({"id":"b","rev":1,"files":[{"hash":hash}],"restricted":true});
        assert!(req.check_items(std::slice::from_ref(&source)).is_ok());
        assert!(req.check_items(&[source.clone(), locked]).is_err());
        source["files"] = json!([{"hash":digest(b"unrelated")}]);
        assert!(req.check_items(&[source]).is_err());
    }
    #[test]
    fn recheck_during_export_detects_access_change() -> Result<()> {
        let temp = tempfile::tempdir().unwrap();
        let store = Store::create(temp.path())?;
        let req = ExportSource {
            id: "run".into(),
            rev: 1,
            hash: None,
        };
        store.commit("new",vec![json!({"id":"dataset","rev":0,"kind":"dataset","title":"原件","body":""}),json!({"id":"run","kind":"run","rev":0,"title":"版本","body":"","run":{"dataset":{"id":"dataset"}}})])?;
        req.check(&store)?;
        let mut dataset = store.history("dataset")?.remove(0);
        dataset["restricted"] = json!(true);
        store.commit("restrict", vec![dataset])?;
        assert!(req.check(&store).is_err());
        Ok(())
    }
}
