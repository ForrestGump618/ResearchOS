use crate::fsutil::Result;
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    io::Read,
    process::{Command, Stdio},
    time::{Duration, Instant},
};

#[derive(Deserialize, Default)]
#[serde(default, deny_unknown_fields)]
pub struct Request {
    op: String,
    id: String,
    code: String,
    subject: String,
    start: String,
    end: String,
    confirmed: bool,
}
fn digits(s: &str) -> bool {
    !s.is_empty() && s.bytes().all(|v| v.is_ascii_digit())
}
fn args(r: &Request) -> Result<Vec<String>> {
    let op = r.op.as_str();
    if matches!(op, "login" | "status") {
        return Ok(vec!["auth".into(), r.op.clone()]);
    }
    if !matches!(op, "get" | "create" | "update" | "cancel") {
        return Err("未知会议操作".into());
    }
    if op != "get" && !r.confirmed {
        return Err("请先确认预约信息".into());
    }
    let mut a = vec!["meeting".into(), r.op.clone()];
    if op == "get" && r.id.is_empty() {
        if !digits(&r.code) || r.code.len() != 9 {
            return Err("请填九位会议号".into());
        }
        a.extend(["--meeting-code".into(), r.code.clone()]);
    } else if op != "create" {
        if !digits(&r.id) || r.id.len() > 32 {
            return Err("会议标识无效".into());
        }
        a.extend(["--meeting-id".into(), r.id.clone()]);
    }
    if matches!(op, "create" | "update") {
        if r.subject.trim().is_empty()
            || r.subject.chars().count() > 100
            || r.subject.chars().any(char::is_control)
        {
            return Err("请检查会议名称".into());
        }
        let when = |v: &str| {
            time::OffsetDateTime::parse(v, &time::format_description::well_known::Rfc3339)
                .map_err(|_| "请检查起止时间")
        };
        let start = when(&r.start)?;
        let end = when(&r.end)?;
        if start >= end || end - start > time::Duration::hours(24) {
            return Err("请检查会议时长".into());
        }
        a.extend([
            format!("--subject={}", r.subject),
            format!("--start={}", r.start),
            format!("--end={}", r.end),
        ]);
    }
    Ok(a)
}
fn parse(op: &str, ok: bool, bytes: &[u8]) -> Result<Value> {
    if op == "status" {
        return Ok(
            json!({"connected":ok&&!bytes.is_empty()&&!String::from_utf8_lossy(bytes).to_lowercase().contains("not logged in")}),
        );
    }
    let data: Value = serde_json::from_slice(bytes).unwrap_or_default();
    if !ok || data["ok"] == false {
        if data["code"] == 1004 {
            return Err("请先登录腾讯会议".into());
        }
        return Err(format!(
            "腾讯会议未确认操作{}，请在客户端核对",
            data["code"]
                .as_i64()
                .map(|v| format!("（{v}）"))
                .unwrap_or_default()
        ));
    }
    if op == "login" {
        return Ok(json!({"connected":true}));
    }
    if data["ok"] != true {
        return Err("未收到腾讯会议回执，请核对后再操作".into());
    }
    if op == "cancel" {
        return Ok(json!({"cancelled":true}));
    }
    // Keep access tokens, passwords, invitees and recording URLs out of the webview.
    fn result(d: &Value) -> Option<Value> {
        if d["meeting_id"].is_string() || d["meeting_id"].is_number() {
            let mut out = json!({});
            for k in [
                "meeting_id",
                "meeting_code",
                "subject",
                "start_time",
                "end_time",
                "join_url",
                "meeting_link",
                "meeting_type",
                "status",
            ] {
                if let Some(v) = d[k].as_str() {
                    out[k] = json!(v)
                } else if d[k].is_number() {
                    out[k] = json!(d[k].to_string())
                }
            }
            return Some(out);
        }
        if let Some(rows) = d.as_array() {
            return rows.iter().find_map(result);
        }
        for k in [
            "data",
            "result",
            "meeting",
            "meeting_info_list",
            "meeting_info",
            "detail",
            "read_back",
            "response",
            "payload",
        ] {
            if let Some(v) = d.get(k).and_then(result) {
                return Some(v);
            }
        }
        None
    }
    result(&data).ok_or("请在腾讯会议核对结果，使用会议号重新关联".into())
}

fn run(r: Request) -> Result<Value> {
    let params = args(&r)?;
    #[cfg(tmeet)]
    let binary: &[u8] = include_bytes!(env!("TMEET_BIN"));
    #[cfg(not(tmeet))]
    let binary: &[u8] = &[];
    if binary.is_empty() {
        return Err("当前构建未包含腾讯会议工具，可粘贴邀请".into());
    }
    let tmp = tempfile::tempdir().map_err(|_| "请检查临时目录权限")?;
    let path = tmp
        .path()
        .join(if cfg!(windows) { "tmeet.exe" } else { "tmeet" });
    std::fs::write(&path, binary).map_err(|_| "准备腾讯会议失败")?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o700))
            .map_err(|_| "启动权限不足")?;
    }
    let mut cmd = Command::new(path);
    if std::env::var("RESEARCH_OS_TEST_MEETING").as_deref() == Ok("isolated") {
        if r.op != "status" {
            return Err("隔离测试仅检查本地登录状态".into());
        }
        cmd.env("USERPROFILE", tmp.path()).env("HOME", tmp.path());
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    let mut child = cmd
        .current_dir(tmp.path())
        .args(params)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| "启动腾讯会议失败")?;
    let out = child.stdout.take().ok_or("读取响应失败")?;
    let reader = std::thread::spawn(move || {
        let mut v = vec![];
        let _ = out.take(1024 * 512).read_to_end(&mut v);
        v
    });
    let start = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(status)) => {
                return parse(&r.op, status.success(), &reader.join().unwrap_or_default())
            }
            Ok(None)
                if start.elapsed()
                    < Duration::from_secs(if r.op == "login" { 180 } else { 35 }) =>
            {
                std::thread::sleep(Duration::from_millis(90))
            }
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return Err("连接超时，请在腾讯会议核对结果".into());
            }
        }
    }
}
#[tauri::command]
pub async fn meeting11(request: Request) -> Result<Value> {
    tauri::async_runtime::spawn_blocking(move || run(request))
        .await
        .map_err(|_| "会议连接中断")?
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn narrow_contract() {
        let mut r = Request {
            op: "create".into(),
            subject: "周会 & review".into(),
            start: "2027-01-01T10:00:00+08:00".into(),
            end: "2027-01-01T11:00:00+08:00".into(),
            ..Default::default()
        };
        assert!(args(&r).is_err());
        r.confirmed = true;
        assert_eq!(args(&r).unwrap().len(), 5);
        r.op = "cancel".into();
        r.id = "12 --all".into();
        assert!(args(&r).is_err());
        r.id = "1234".into();
        assert_eq!(args(&r).unwrap()[3], "1234");
        r.op = "logout".into();
        assert!(args(&r).is_err());
        assert!(parse("cancel", true, b"{}").is_err());
        assert!(parse("get", true, br#"{"ok":false}"#).is_err());
        assert_eq!(parse("get",true,br#"{"ok":true,"data":{"meeting_info_list":[{"meeting_id":999999999999999999,"password":"x","meeting_code":"123456789"}]}}"#).unwrap(),json!({"meeting_id":"999999999999999999","meeting_code":"123456789"}));
    }
}

#[tauri::command]
pub fn join_meeting11(url: String) -> Result<()> {
    let u = reqwest::Url::parse(&url).map_err(|_| "请核对入会链接")?;
    if u.scheme() != "https"
        || u.port().is_some()
        || !u.username().is_empty()
        || u.password().is_some()
        || !matches!(
            u.host_str(),
            Some("meeting.tencent.com" | "meeting.qq.com" | "voovmeeting.com")
        )
        || !["/dm/", "/join/", "/s/", "/p/", "/meeting/", "/user-center/"]
            .iter()
            .any(|k| u.path().starts_with(k))
    {
        return Err("请核对入会链接".into());
    }
    let exe = if cfg!(windows) {
        "explorer.exe"
    } else if cfg!(target_os = "macos") {
        "/usr/bin/open"
    } else {
        "xdg-open"
    };
    Command::new(exe)
        .arg(u.as_str())
        .spawn()
        .map_err(|_| "打开会议失败")?;
    Ok(())
}
