use crate::{
    fsutil::*,
    store::{Store, FOLDERS, MARKER},
};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
};

const MANIFEST: &str = "Backup.json";
#[derive(Serialize, Deserialize, PartialEq)]
struct Manifest {
    schema: u8,
    files: BTreeMap<String, String>,
}

fn inventory(root: &Path) -> Result<Manifest> {
    let mut manifest = Manifest {
        schema: 1,
        files: BTreeMap::new(),
    };
    let mut all = vec![child(root, MARKER)?];
    for dir in FOLDERS {
        all.extend(files(&child(root, dir)?)?);
    }
    for file in all {
        let key = file
            .strip_prefix(root)
            .report("无法确认备份路径")?
            .to_str()
            .ok_or("文件名应使用 UTF-8")?
            .replace('\\', "/");
        if file.extension().is_some_and(|ext| ext == "tmp") {
            continue;
        }
        let hash = digest_file(&file)?;
        if key.starts_with("Assets/")
            && file
                .file_name()
                .is_some_and(|n| valid_hash(&n.to_string_lossy()) && n != hash.as_str())
        {
            return Err(format!("原件摘要不符 {key}，请先检查原件"));
        }
        manifest.files.insert(key, hash);
    }
    Ok(manifest)
}
fn detached(source: &Path, dest: &Path) -> Result<()> {
    if dest
        .canonicalize()
        .report("请检查备份位置")?
        .starts_with(source.canonicalize().report("检查源目录失败")?)
    {
        return Err("请在源目录以外选择独立备份或恢复位置".into());
    }
    Ok(())
}

fn transfer(source: &Path, dest: &Path, manifest: &Manifest) -> Result<()> {
    ensure_empty(dest)?;
    for dir in FOLDERS {
        folder(dest, dir)?;
    }
    // Marker last: a failed transfer does not appear to be a working workspace.
    let mut ordered: Vec<_> = manifest.files.iter().collect();
    ordered.sort_by_key(|(key, _)| key.as_str() == MARKER);
    for (key, hash) in ordered {
        let src = child(source, key)?;
        let out = child(dest, key)?;
        fs::create_dir_all(out.parent().ok_or("文件路径有误")?).report("创建备份目录失败")?;
        fs::copy(src, &out).report("复制工作区失败")?;
        if digest_file(&out)? != *hash {
            return Err(format!("文件校验失败 {key}，请重试"));
        }
    }
    Ok(())
}
pub fn backup(store: &Store, parent: &Path) -> Result<PathBuf> {
    detached(&store.root, parent)?;
    store.contents()?;
    let manifest = inventory(&store.root)?;
    let dest = parent.join(format!(
        "ResearchOS-Backup-{}-{}",
        time::OffsetDateTime::now_utc().date(),
        &uid()[..8]
    ));
    fs::create_dir(&dest).report("创建独立备份目录失败")?;
    transfer(&store.root, &dest, &manifest)?;
    if inventory(&store.root)? != manifest {
        return Err("备份过程中原件变动，请刷新后重试".into());
    }
    save(&dest.join(MANIFEST), &manifest)?;
    Ok(dest)
}
pub fn restore(archive: &Path, dest: &Path) -> Result<Store> {
    detached(archive, dest)?;
    ensure_empty(dest)?;
    let expected: Manifest = load(&child(archive, MANIFEST)?)?;
    let actual = inventory(archive)?;
    if actual != expected {
        return Err("备份不完整或摘要错误，未恢复任何数据".into());
    }
    transfer(archive, dest, &actual)?;
    save(&dest.join(MARKER), &json!({"id":uid(),"schema":1}))?;
    Store::open(dest, None)
}
