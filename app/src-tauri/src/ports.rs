use crate::{
    assistant::{client, endpoint, preflight, Scope},
    fsutil::Result,
    Session,
};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    io::{BufRead, BufReader, Read, Write},
    process::{Command, Stdio},
    sync::{LazyLock, Mutex},
    time::Duration,
};
use tauri::State;

const LIMIT: usize = 2 * 1024 * 1024;
fn requests(tool: &Value) -> Vec<Value> {
    let mut req = vec![
        json!({"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"ResearchOS","version":env!("CARGO_PKG_VERSION")}}}),
        json!({"jsonrpc":"2.0","method":"notifications/initialized"}),
        json!({"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}),
    ];
    if !tool.is_null() {
        req.push(json!({"jsonrpc":"2.0","id":3,"method":"tools/call","params":tool}))
    }
    req
}
fn check(data: Value, id: &Value, tool: &Value) -> Result<Value> {
    if data["id"] != *id
        || data["jsonrpc"] != "2.0"
        || !data["result"].is_object()
        || data["result"]["isError"] == true
    {
        return Err("工具响应无效或服务端报告执行失败".into());
    }
    let v = &data["result"];
    if *id == 2
        && !tool.is_null()
        && !v["tools"]
            .as_array()
            .is_some_and(|a| a.iter().any(|t| t["name"] == tool["name"]))
    {
        return Err("服务的工具清单已变化".into());
    }
    Ok(v.clone())
}
async fn http(url: &str, tool: &Value) -> Result<Value> {
    let url = endpoint(url)?;
    let client = client()?;
    let mut sid = None;
    let mut version = String::new();
    let mut last = Value::Null;
    for req in requests(tool) {
        let mut post = client
            .post(url.clone())
            .header("Accept", "application/json, text/event-stream")
            .json(&req);
        if !version.is_empty() {
            post = post.header("MCP-Protocol-Version", &version)
        }
        if let Some(ref s) = sid {
            post = post.header("Mcp-Session-Id", s)
        }
        let mut res = post.send().await.map_err(|_| "MCP 服务连接失败")?;
        if !res.status().is_success() {
            return Err(format!("MCP 服务返回 {}", res.status()));
        }
        if let Some(id) = res.headers().get("Mcp-Session-Id") {
            sid = Some(id.clone())
        }
        if req["id"].is_null() {
            continue;
        }
        let mut bytes = vec![];
        let mut response = None;
        while let Some(chunk) = res.chunk().await.map_err(|_| "MCP 数据中断")? {
            if bytes.len() + chunk.len() > LIMIT {
                return Err("工具返回超过 2 MiB".into());
            }
            bytes.extend_from_slice(&chunk);
            if let Ok(v) = serde_json::from_slice::<Value>(&bytes) {
                response = Some(v);
                break;
            }
            if let Some(v) = String::from_utf8_lossy(&bytes)
                .lines()
                .filter_map(|s| s.strip_prefix("data:"))
                .filter_map(|s| serde_json::from_str::<Value>(s).ok())
                .find(|v| v["id"] == req["id"])
            {
                response = Some(v);
                break;
            }
        }
        last = check(response.ok_or("未收到 MCP 结果")?, &req["id"], tool)?;
        if req["id"] == 1 {
            version = last["protocolVersion"]
                .as_str()
                .unwrap_or_default()
                .to_owned()
        }
    }
    Ok(last)
}

static LOCAL: LazyLock<Mutex<HashMap<String, std::path::PathBuf>>> =
    LazyLock::new(Default::default);
#[tauri::command]
pub async fn select_stdio() -> Result<Option<Value>> {
    let Some(f) = rfd::AsyncFileDialog::new()
        .set_title("仅选择信任的独立 MCP 服务程序（以当前用户权限运行）")
        .pick_file()
        .await
    else {
        return Ok(None);
    };
    let file = f.path().canonicalize().map_err(|_| "请核对程序路径")?;
    #[cfg(windows)]
    if !file
        .extension()
        .is_some_and(|s| s.eq_ignore_ascii_case("exe"))
    {
        return Err("请选择独立 exe 程序".into());
    }
    if !file.is_file() {
        return Err("请选择独立服务程序".into());
    }
    let key = format!("stdio:{}", uuid::Uuid::new_v4());
    LOCAL
        .lock()
        .map_err(|_| "服务忙")?
        .insert(key.clone(), file.clone());
    Ok(Some(
        json!({"endpoint":key,"file":file.file_name().unwrap_or_default().to_string_lossy()}),
    ))
}
fn stdio(key: String, tool: Value) -> Result<Value> {
    let file = LOCAL
        .lock()
        .map_err(|_| "服务忙")?
        .get(&key)
        .cloned()
        .ok_or("重启后请重新选择本地服务程序")?;
    let mut cmd = Command::new(file);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    let mut child = cmd
        .current_dir(std::env::temp_dir())
        .env_clear()
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| "启动本地服务失败")?;
    let mut stdin = child.stdin.take().ok_or("未取得输入流")?;
    let mut stdout = BufReader::new(
        child
            .stdout
            .take()
            .ok_or("未取得输出流")?
            .take(LIMIT as u64),
    );
    let (tx, rx) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let run = || -> Result<Value> {
            let mut last = Value::Null;
            for req in requests(&tool) {
                writeln!(stdin, "{req}").map_err(|_| "写入服务失败")?;
                if req["id"].is_null() {
                    continue;
                }
                loop {
                    let mut line = String::new();
                    if stdout.read_line(&mut line).map_err(|_| "读取服务失败")? == 0 {
                        return Err("服务中断或返回过长".into());
                    }
                    let data: Value =
                        serde_json::from_str(&line).map_err(|_| "请检查 stdio 格式")?;
                    if !data["id"].is_null() {
                        last = check(data, &req["id"], &tool)?;
                        break;
                    }
                }
            }
            Ok(last)
        };
        let _ = tx.send({
            let mut run = run;
            run()
        });
    });
    let res = rx.recv_timeout(Duration::from_secs(25));
    let _ = child.kill();
    let _ = child.wait();
    res.map_err(|_| "服务超时或中断".to_string())?
}
#[tauri::command]
pub async fn mcp_request(
    state: State<'_, Session>,
    workspace_id: String,
    scope: Scope,
    address: String,
    tool: Value,
) -> Result<Value> {
    if !tool.is_null()
        && (!tool["arguments"].is_object()
            || !tool["name"].is_string()
            || tool.to_string().len() > 32000)
    {
        return Err("请核对工具参数".into());
    }
    preflight(&state, workspace_id.clone(), &scope).await?;
    let value = if address.starts_with("stdio:") {
        tauri::async_runtime::spawn_blocking(move || stdio(address, tool))
            .await
            .map_err(|_| "本地服务中断")??
    } else {
        http(&address, &tool).await?
    };
    preflight(&state, workspace_id, &scope).await?;
    Ok(value)
}
#[test]
fn registry_change_stops_call() {
    let reply = json!({"jsonrpc":"2.0","id":2,"result":{"tools":[{"name":"lookup"}]}});
    assert!(check(reply.clone(), &json!(2), &json!({"name":"lookup"})).is_ok());
    assert!(check(reply, &json!(2), &json!({"name":"other"})).is_err());
}
