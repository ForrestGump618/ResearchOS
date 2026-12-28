use super::*;
use serde_json::json;
use std::fs;
use tempfile::tempdir;

fn note(id: &str) -> Item {
    json!({"id":id,"kind":"note","title":"中文记录 文档","rev":0,"body":"第一行\n\n---\n\n第二行\n","unknown":{"props":[1.123456789012345,2,3]}})
}
#[test]
fn empty_and_restart() -> Result<()> {
    let root = tempdir().unwrap();
    let store = Store::create(root.path())?;
    assert!(store.contents()?.is_empty());
    store.commit("first", vec![note("a")])?;
    drop(store);
    let store = Store::open(root.path(), None)?;
    let records = store.contents()?;
    assert_eq!(records.len(), 1);
    assert_eq!(records[0]["body"], note("a")["body"]);
    assert_eq!(records[0]["unknown"], note("a")["unknown"]);
    Ok(())
}

#[test]
fn conflict_preserves_both_and_recovery_uses_current_revision() -> Result<()> {
    let root = tempdir().unwrap();
    let store = Store::create(root.path())?;
    store.commit("first", vec![note("a")])?;
    let mut mine = store.contents()?.remove(0);
    mine["body"] = json!("本地编辑");
    let path = root.path().join("Records/doc-a.md");
    let text = fs::read_to_string(&path)
        .unwrap()
        .replace("第一行", "外部编辑")
        .replace("# 中文记录 文档", "# 外部标题");
    fs::write(&path, &text).unwrap();
    let e = store.commit("edit", vec![mine.clone()]).unwrap_err();
    assert!(e.starts_with("CONFLICT:"));
    assert_eq!(fs::read_to_string(&path).unwrap(), text);
    let drafts = files(&root.path().join("Conflicts"))?;
    assert_eq!(drafts.len(), 1);
    let draft: Vec<Item> = load(&drafts[0])?;
    assert_eq!(draft[0]["body"], "本地编辑");
    let disk = store.contents()?.remove(0);
    assert_eq!(disk["title"], "外部标题");
    assert_eq!(disk["rev"], 2);
    mine["rev"] = disk["rev"].clone();
    store.commit("merged", vec![mine])?;
    let history = store.history("a")?;
    assert_eq!(history.len(), 3);
    assert_eq!(history[0]["body"], "本地编辑");
    assert_eq!(history[1]["title"], "外部标题");
    assert_eq!(history[1]["updatedAt"], disk["updatedAt"]);
    assert_eq!(history[2]["rev"], 1);
    Ok(())
}
#[test]
fn repeat_receipt_after_interruption() -> Result<()> {
    let root = tempdir().unwrap();
    let store = Store::create(root.path())?;
    let records = vec![note("one"), note("two")];
    store.commit("pair", records.clone())?;
    drop(store);
    fs::rename(
        root.path().join("History/txn-pair.json"),
        root.path().join("History/pending.transaction"),
    )
    .unwrap();
    fs::remove_file(root.path().join("Records/doc-two.md")).unwrap();
    let store = Store::open(root.path(), None)?;
    store.commit("pair", records)?;
    assert_eq!(store.contents()?.len(), 2);
    assert_eq!(store.history("one")?.len(), 1);
    assert_eq!(store.history("two")?.len(), 1);
    assert!(!root.path().join("History/pending.transaction").exists());
    assert!(store.commit("pair", vec![note("three")]).is_err());
    Ok(())
}
#[test]
fn moved_file_duplicate_id_and_disposable_index() -> Result<()> {
    let root = tempdir().unwrap();
    let store = Store::create(root.path())?;
    store.commit("first", vec![note("a")])?;
    let mut a = store.contents()?.remove(0);
    let new = folder(root.path(), "Records/个人整理")?.join("我的记录.md");
    fs::rename(root.path().join("Records/doc-a.md"), &new).unwrap();
    assert_eq!(store.contents()?[0], a);
    a["body"] = json!("改后");
    store.commit("next", vec![a])?;
    assert!(fs::read_to_string(&new).unwrap().contains("改后"));
    let p = root.path().join(".researchos/index.sqlite");
    store.index(&store.contents()?)?;
    fs::remove_file(&p).unwrap();
    store.index(&store.contents()?)?;
    let count: i64 = rusqlite::Connection::open(&p)
        .unwrap()
        .query_row("SELECT COUNT(*) FROM docs WHERE body = '改后'", [], |r| {
            r.get(0)
        })
        .unwrap();
    assert_eq!(count, 1);
    fs::copy(&new, new.with_file_name("副本.md")).unwrap();
    assert!(store.contents().unwrap_err().contains("重复记录"));
    Ok(())
}
#[test]
fn undo_delete_keeps_history() -> Result<()> {
    let root = tempdir().unwrap();
    let store = Store::create(root.path())?;
    store.commit("new", vec![note("f")])?;
    let mut first = store.contents()?.remove(0);
    let mut deleted = first.clone();
    deleted["deleted"] = json!(true);
    store.commit("trash", vec![deleted])?;
    first["rev"] = store.contents()?[0]["rev"].clone();
    store.commit("undo", vec![first])?;
    assert_eq!(store.history("f")?[1]["deleted"], true);
    assert_ne!(store.contents()?[0]["deleted"], true);
    assert_eq!(store.contents()?[0]["rev"], 3);
    Ok(())
}
#[test]
fn user_profile_and_workspace_fence() -> Result<()> {
    let temp = tempdir().unwrap();
    let profile = Profile {
        config: temp.path().join("config"),
        default_root: temp.path().join("spaceA"),
    };
    let a = profile.current(None)?;
    a.commit("save", vec![note("private")])?;
    let b = Store::create(&temp.path().join("spaceB"))?;
    profile.activate(&b)?;
    drop(b);
    assert!(profile.current(Some(&a.id)).is_err());
    let b = profile.current(None)?;
    assert!(b.contents()?.is_empty());
    assert!(b.history("private")?.is_empty());
    assert!(Store::open(&a.root, None).is_err());
    Ok(())
}
#[test]
fn unsafe_paths_and_versions_rejected() -> Result<()> {
    let root = tempdir().unwrap();
    let store = Store::create(root.path())?;
    assert!(store.commit("key", vec![note("../a")]).is_err());
    assert!(store.commit("../key", vec![note("a")]).is_err());
    assert!(store.read_file("../../../file").is_err());
    assert!(child(root.path(), "Records/../Assets").is_err());
    assert!(child(root.path(), "C:/outside").is_err());
    let mut x = note("bad_version");
    x["rev"] = json!(-1);
    assert!(store.commit("key", vec![x]).is_err());
    assert!(store.contents()?.is_empty());
    drop(store);
    save(
        &root.path().join(crate::store::MARKER),
        &json!({"schema":2,"id":"abc"}),
    )?;
    assert!(Store::open(root.path(), None).is_err());
    Ok(())
}
#[test]
fn attachment_hash_backup_restore_and_tamper_detection() -> Result<()> {
    let root = tempdir().unwrap();
    let store = Store::create(&root.path().join("work"))?;
    let bytes = b"opaque content";
    let asset = store.store_file("素材.txt".into(), STANDARD.encode(bytes))?;
    assert!(!asset.duplicate);
    let again = store.store_file("不同名称.txt".into(), STANDARD.encode(bytes))?;
    assert!(again.duplicate);
    assert_eq!(again.hash, asset.hash);
    let mut doc = note("src");
    doc["files"] = json!([asset]);
    store.commit("include", vec![doc])?;
    let archive = backup::backup(&store, root.path())?;
    let target = folder(root.path(), "restore")?;
    let copy = backup::restore(&archive, &target)?;
    assert_ne!(copy.id, store.id);
    assert!(!archive.join(".researchos").exists());
    assert_eq!(copy.read_file(&asset.hash)?, bytes);
    assert_eq!(copy.contents()?, store.contents()?);
    assert_eq!(copy.history("src")?, store.history("src")?);
    fs::write(archive.join("Assets").join(&asset.hash), b"x").unwrap();
    let bad = folder(root.path(), "bad")?;
    assert!(backup::restore(&archive, &bad).is_err());
    ensure_empty(&bad)?;
    fs::write(copy.root.join("Assets").join(&asset.hash), b"x").unwrap();
    assert!(copy.read_file(&asset.hash).is_err());
    Ok(())
}
#[test]
fn avatar_reject_damage_and_restore() -> Result<()> {
    let temp = tempdir().unwrap();
    let profile = Profile {
        config: temp.path().join("profile"),
        default_root: temp.path().join("work"),
    };
    let mut png = Vec::new();
    {
        let mut enc = png::Encoder::new(&mut png, 512, 512);
        enc.set_color(png::ColorType::Rgba);
        enc.write_header()
            .unwrap()
            .write_image_data(&vec![255; 512 * 512 * 4])
            .unwrap();
    }
    let data = Some(format!("data:image/png;base64,{}", STANDARD.encode(&png)));
    let saved = profile.save_avatar(data)?;
    assert!(saved.is_some());
    assert!(profile
        .save_avatar(Some("data:image/png;base64,eA==".into()))
        .is_err());
    assert_eq!(profile.avatar()?, saved);
    assert!(profile.save_avatar(None)?.is_none());
    assert!(profile.avatar()?.is_none());
    Ok(())
}

#[test]
fn snapshots_require_new_versions() -> Result<()> {
    let root = tempdir().unwrap();
    let store = Store::create(root.path())?;
    let mut draft = note("locked");
    draft["kind"] = json!("snapshot");
    store.commit("first", vec![draft])?;
    let mut locked = store.contents()?.remove(0);
    let mut changed = locked.clone();
    changed["body"] = json!("覆盖正文");
    assert!(store.commit("change", vec![changed]).is_err());
    locked["deleted"] = json!(true);
    store.commit("trash", vec![locked])?;
    assert_eq!(store.history("locked")?.len(), 2);
    Ok(())
}
#[test]
fn record_without_schema_upgrades_on_save() -> Result<()> {
    let root = tempdir().unwrap();
    let store = Store::create(root.path())?;
    let doc = root.path().join("Records/import.md");
    fs::write(
        &doc,
        "---\n{\"id\":\"old\",\"kind\":\"note\",\"extra\":\"保留\"}\n---\n\n# 记录标题\n\n内容",
    )
    .unwrap();
    let old = store.contents()?.remove(0);
    assert_eq!(old["rev"], 1);
    store.commit("upgrade", vec![old])?;
    let new = store.contents()?.remove(0);
    assert_eq!(new["extra"], "保留");
    assert_eq!(new["schema_version"], 1);
    Ok(())
}

#[test]
fn dependency_guard_and_receipt_after_new_source_version() -> Result<()> {
    let root = tempdir().unwrap();
    let store = Store::create(root.path())?;
    store.commit("start", vec![note("src")])?;
    let first = std::collections::BTreeMap::from([("src".to_string(), 1)]);
    let mut old = store.contents()?.remove(0);
    store.checked_commit("ok", vec![note("accepted")], &first)?;
    old["body"] = json!("第二版");
    store.commit("human", vec![old])?;
    assert!(store
        .checked_commit("stale", vec![note("bad")], &first)
        .is_err());
    store.checked_commit("ok", vec![note("accepted")], &first)?;
    assert_eq!(store.contents()?.len(), 2);
    assert_eq!(store.history("accepted")?.len(), 1);
    Ok(())
}
