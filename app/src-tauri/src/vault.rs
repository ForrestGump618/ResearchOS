//! A profile references a random slot scoped to a single provider endpoint.
//! The secret is resolved only inside the native network adapter.
use crate::fsutil::Result;
use sha2::{Digest, Sha256};
fn name(slot: &str, url: &str) -> Result<String> {
    let id = uuid::Uuid::parse_str(slot).map_err(|_| "连接标识无效")?;
    let base = url.replace(":streamGenerateContent", ":generateContent");
    Ok(format!(
        "ResearchOS/{id}/{:x}",
        Sha256::digest(base.as_bytes())
    ))
}
pub fn resolve(key: &str, url: &str) -> Result<String> {
    if let Some(slot) = key.strip_prefix("@vault/") {
        os::access(&name(slot, url)?, None)
    } else {
        Ok(key.to_owned())
    }
}
#[tauri::command]
pub async fn credential(slot: String, endpoint: String, secret: String) -> Result<()> {
    if secret.len() > 2500 || !secret.bytes().all(|x| x.is_ascii_graphic()) {
        return Err("密钥格式无效".into());
    }
    os::access(&name(&slot, &endpoint)?, Some(&secret)).map(|_| ())
}
#[cfg(windows)]
mod os {
    use super::Result;
    use std::ptr::{addr_of_mut, null_mut};
    #[repr(C)]
    struct Entry {
        flags: u32,
        kind: u32,
        target: *mut u16,
        comment: *mut u16,
        time: [u32; 2],
        size: u32,
        blob: *mut u8,
        persist: u32,
        count: u32,
        attrs: *mut u8,
        alias: *mut u16,
        user: *mut u16,
    }
    #[link(name = "advapi32")]
    unsafe extern "system" {
        fn CredWriteW(c: *const Entry, flags: u32) -> i32;
        fn CredReadW(t: *const u16, kind: u32, flags: u32, v: *mut *mut Entry) -> i32;
        fn CredDeleteW(t: *const u16, kind: u32, flags: u32) -> i32;
        fn CredFree(v: *mut Entry);
    }
    pub fn access(name: &str, value: Option<&str>) -> Result<String> {
        let mut wide: Vec<_> = name.encode_utf16().chain([0]).collect();
        let target = wide.as_mut_ptr();
        // All backing slices remain live until the synchronous API returns.
        unsafe {
            if let Some(s) = value {
                let mut c: Entry = std::mem::zeroed();
                c.kind = 1;
                c.target = target;
                c.persist = 2;
                c.size = s.len() as u32;
                c.blob = s.as_ptr().cast_mut();
                let ok = if s.is_empty() {
                    CredDeleteW(target, 1, 0)
                } else {
                    CredWriteW(&c, 0)
                };
                if ok == 0 {
                    return Err("系统凭据管理器写入失败".into());
                }
                return Ok(String::new());
            }
            let mut p = null_mut();
            if CredReadW(target, 1, 0, addr_of_mut!(p)) == 0 {
                return Err("请为此端点重新保存密钥".into());
            }
            let data = if (*p).size == 0 {
                vec![]
            } else {
                std::slice::from_raw_parts((*p).blob, (*p).size as usize).to_vec()
            };
            CredFree(p);
            String::from_utf8(data).map_err(|_| "密钥读取失败".into())
        }
    }
}
#[cfg(target_os = "macos")]
mod os {
    use super::Result;
    use std::ffi::c_void;
    use std::ptr::null_mut;
    type Ptr = *mut c_void;
    #[link(name = "Security", kind = "framework")]
    unsafe extern "C" {
        fn SecKeychainFindGenericPassword(
            k: Ptr,
            l: u32,
            s: *const u8,
            n: u32,
            a: *const u8,
            len: *mut u32,
            p: *mut Ptr,
            item: *mut Ptr,
        ) -> i32;
        fn SecKeychainAddGenericPassword(
            k: Ptr,
            l: u32,
            s: *const u8,
            n: u32,
            a: *const u8,
            len: u32,
            p: *const u8,
            item: *mut Ptr,
        ) -> i32;
        fn SecKeychainItemFreeContent(attrs: Ptr, p: Ptr) -> i32;
        fn SecKeychainItemModifyAttributesAndData(
            item: Ptr,
            attrs: Ptr,
            len: u32,
            data: *const u8,
        ) -> i32;
        fn SecKeychainItemDelete(item: Ptr) -> i32;
    }
    #[link(name = "CoreFoundation", kind = "framework")]
    unsafe extern "C" {
        fn CFRelease(p: Ptr);
    }
    pub fn access(name: &str, value: Option<&str>) -> Result<String> {
        let service = b"ResearchOS";
        let (mut len, mut data, mut item) = (0, null_mut(), null_mut());
        unsafe {
            let found = SecKeychainFindGenericPassword(
                null_mut(),
                10,
                service.as_ptr(),
                name.len() as u32,
                name.as_ptr(),
                &mut len,
                &mut data,
                &mut item,
            );
            if found != 0 {
                if let Some(s) = value.filter(|s| !s.is_empty()) {
                    if found == -25300
                        && SecKeychainAddGenericPassword(
                            null_mut(),
                            10,
                            service.as_ptr(),
                            name.len() as u32,
                            name.as_ptr(),
                            s.len() as u32,
                            s.as_ptr(),
                            null_mut(),
                        ) == 0
                    {
                        return Ok(String::new());
                    }
                }
                return Err("请检查钥匙串权限或重新保存密钥".into());
            }
            let bytes = if len == 0 {
                vec![]
            } else {
                std::slice::from_raw_parts(data as *const u8, len as usize).to_vec()
            };
            SecKeychainItemFreeContent(null_mut(), data);
            let code = match value {
                None => 0,
                Some("") => SecKeychainItemDelete(item),
                Some(s) => SecKeychainItemModifyAttributesAndData(
                    item,
                    null_mut(),
                    s.len() as u32,
                    s.as_ptr(),
                ),
            };
            CFRelease(item);
            if code != 0 {
                return Err("钥匙串更新失败".into());
            }
            String::from_utf8(bytes).map_err(|_| "密钥读取失败".into())
        }
    }
}
#[cfg(not(any(windows, target_os = "macos")))]
mod os {
    pub fn access(_: &str, _: Option<&str>) -> super::Result<String> {
        Err("系统凭据存储未启用".into())
    }
}
#[test]
fn scoped_slots() {
    let id = uuid::Uuid::new_v4().to_string();
    assert_ne!(
        name(&id, "https://a").unwrap(),
        name(&id, "https://b").unwrap()
    );
    assert!(name("..", "").is_err());
}
