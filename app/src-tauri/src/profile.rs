use crate::{fsutil::*, store::Store};
use base64::{engine::general_purpose::STANDARD, Engine};
use png::{BitDepth, ColorType, Decoder, Encoder};
use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::Cursor,
    path::{Path, PathBuf},
};

#[derive(Serialize, Deserialize)]
struct Selection {
    root: PathBuf,
    id: String,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Avatar {
    version: u8,
    kind: String,
    revision: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    file: Option<String>,
}

#[derive(Clone)]
pub struct Profile {
    pub config: PathBuf,
    pub default_root: PathBuf,
}

const PNG_URL: &str = "data:image/png;base64,";
fn render_png(input: &str) -> Result<Vec<u8>> {
    if input.len() > 4 * 1024 * 1024 {
        return Err("头像大小超出限制".into());
    }
    let original = STANDARD
        .decode(input.strip_prefix(PNG_URL).ok_or("请先生成 PNG 头像")?)
        .report("头像编码错误")?;
    let mut reader = Decoder::new(Cursor::new(original))
        .read_info()
        .report("PNG 格式错误")?;
    let info = reader.info();
    if info.width != 512
        || info.height != 512
        || info.bit_depth != BitDepth::Eight
        || !matches!(info.color_type, ColorType::Rgb | ColorType::Rgba)
        || info.animation_control.is_some()
    {
        return Err("请选择 512 × 512 的静态 PNG 裁剪结果".into());
    }
    let mut pixels = vec![0u8; 512 * 512 * 4];
    let frame = reader.next_frame(&mut pixels).report("头像解码失败")?;
    reader.finish().report("头像损坏")?;
    let mut png = Vec::new();
    {
        let mut encoder = Encoder::new(&mut png, 512, 512);
        encoder.set_color(frame.color_type);
        encoder.set_depth(BitDepth::Eight);
        let mut writer = encoder.write_header().report("新建头像失败")?;
        writer
            .write_image_data(&pixels[..frame.buffer_size()])
            .report("生成头像失败")?;
    }
    Ok(png)
}
impl Profile {
    fn selection(&self) -> Result<PathBuf> {
        fs::create_dir_all(&self.config).report("创建本机配置目录失败")?;
        child(&self.config, "current.json")
    }
    pub fn activate(&self, store: &Store) -> Result<()> {
        save(
            &self.selection()?,
            &Selection {
                root: store.root.clone(),
                id: store.id.clone(),
            },
        )
    }
    pub fn current(&self, expected: Option<&str>) -> Result<Store> {
        let selection = self.selection()?;
        if selection.try_exists().report("无法读取上次工作区配置")? {
            let sel: Selection = load(&selection)?;
            if expected.is_some_and(|id| id != sel.id) {
                return Err("STALE: 工作区已切换".into());
            }
            Store::open(&sel.root, Some(&sel.id))
        } else {
            if expected.is_some() {
                return Err("STALE: 请重新打开工作区".into());
            }
            let store = if self.default_root.join(crate::store::MARKER).exists() {
                Store::open(&self.default_root, None)?
            } else {
                Store::create(&self.default_root)?
            };
            self.activate(&store)?;
            Ok(store)
        }
    }
    fn avatar_meta(&self) -> Result<Avatar> {
        let path = child(&self.config, "avatar.json")?;
        if !path.try_exists().report("检查头像失败")? {
            return Ok(Avatar {
                version: 1,
                revision: 0,
                kind: "default".into(),
                file: None,
            });
        }
        let a: Avatar = load(&path)?;
        if a.version != 1 {
            return Err("未知头像版本".into());
        }
        Ok(a)
    }
    fn avatar_path(&self, file: &str) -> Result<PathBuf> {
        if file.starts_with("avatar-")
            && file.ends_with(".png")
            && Path::new(file).components().count() == 1
        {
            child(&self.config, file)
        } else {
            Err("头像路径无效".into())
        }
    }
    pub fn avatar(&self) -> Result<Option<String>> {
        self.avatar_meta()?
            .file
            .map(|file| {
                let bytes = read(&self.avatar_path(&file)?, 4 * 1024 * 1024)?;
                Ok(format!("{PNG_URL}{}", STANDARD.encode(bytes)))
            })
            .transpose()
    }
    pub fn save_avatar(&self, data: Option<String>) -> Result<Option<String>> {
        fs::create_dir_all(&self.config).report("创建用户配置失败")?;
        let old = self.avatar_meta()?;
        let mut meta = Avatar {
            version: 1,
            kind: "default".into(),
            revision: old.revision.checked_add(1).ok_or("头像版本异常")?,
            file: None,
        };
        if let Some(data) = data {
            let png = render_png(&data)?;
            let file = format!("avatar-{}.png", uid());
            write(&self.avatar_path(&file)?, &png)?;
            meta.kind = "upload".into();
            meta.file = Some(file);
        }
        save(&child(&self.config, "avatar.json")?, &meta)?;
        if let Some(file) = old.file {
            if let Ok(path) = self.avatar_path(&file) {
                if let Err(e) = fs::remove_file(path) {
                    eprintln!("清理旧头像失败 {e}");
                }
            }
        }
        self.avatar()
    }
}
