//! Optional stateless, loopback-only JSON transport. The renderer owns the
//! project selection and allowed tools. A session expires when its panel closes.
use crate::fsutil::Result;
use serde_json::{json, Value};
use std::{
    io::{Read, Write},
    net::{TcpListener, TcpStream},
    sync::{
        atomic::{AtomicU64, Ordering},
        mpsc, LazyLock, Mutex,
    },
    time::Duration,
};
use tauri::ipc::Channel;

type Reply = Option<(String, mpsc::SyncSender<Value>)>;
static PENDING: LazyLock<Mutex<Reply>> = LazyLock::new(Default::default);
static CURRENT: AtomicU64 = AtomicU64::new(0);
fn send(io: &mut TcpStream, status: &str, data: &[u8]) {
    let _=write!(io,"HTTP/1.1 {status}\r\nContent-Type: application/json\r\nCache-Control: no-store\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",data.len());
    let _ = io.write_all(data);
}
fn accept(io: &mut TcpStream, addr: &str, key: &str) -> Option<Value> {
    // Winsock sockets accepted on a nonblocking listener can inherit that mode.
    // Wait for the full HTTP header and body within the bounded read timeout.
    io.set_nonblocking(false).ok()?;
    io.set_read_timeout(Some(Duration::from_secs(2))).ok()?;
    io.set_write_timeout(Some(Duration::from_secs(2))).ok()?;
    let start = std::time::Instant::now();
    let mut b = Vec::new();
    let mut block = [0u8; 2048];
    let offset = loop {
        let n = io.read(&mut block).ok()?;
        if n == 0 || b.len() > 16384 || start.elapsed().as_secs() > 2 {
            return None;
        }
        b.extend_from_slice(&block[..n]);
        if let Some(i) = b.windows(4).position(|w| w == b"\r\n\r\n") {
            break i + 4;
        }
    };
    let headers = std::str::from_utf8(&b[..offset]).ok()?;
    let mut lines = headers.lines();
    if lines.next()? != "POST /mcp HTTP/1.1" {
        return None;
    }
    let mut fields = std::collections::HashMap::new();
    for line in lines.filter(|s| !s.is_empty()) {
        let (k, v) = line.split_once(':')?;
        if fields
            .insert(k.trim().to_ascii_lowercase(), v.trim())
            .is_some()
        {
            return None;
        }
    }
    if fields.contains_key("origin")
        || fields.contains_key("transfer-encoding")
        || *fields.get("host")? != addr
        || *fields.get("authorization")? != format!("Bearer {key}")
        || !fields.get("content-type")?.starts_with("application/json")
    {
        return None;
    }
    let length = fields.get("content-length")?.parse::<usize>().ok()?;
    if !(1..=32768).contains(&length) {
        return None;
    }
    while b.len() < offset + length {
        let n = io.read(&mut block).ok()?;
        if n == 0 || start.elapsed().as_secs() > 3 {
            return None;
        }
        b.extend_from_slice(&block[..n]);
    }
    let v: Value = serde_json::from_slice(&b[offset..offset + length]).ok()?;
    (v.is_object() && v["jsonrpc"] == "2.0").then_some(v)
}
#[tauri::command]
pub fn reply_share(id: String, value: Value) {
    if let Ok(mut entry) = PENDING.lock() {
        if entry.as_ref().is_some_and(|(key, _)| key == &id) {
            if let Some((_, tx)) = entry.take() {
                let _ = tx.try_send(value);
            }
        }
    }
}
#[tauri::command]
pub fn stop_share() {
    CURRENT.fetch_add(1, Ordering::SeqCst);
    if let Ok(mut e) = PENDING.lock() {
        *e = None
    }
}
#[tauri::command]
pub fn start_share(channel: Channel<Value>) -> Result<Value> {
    let listener = TcpListener::bind(("127.0.0.1", 0)).map_err(|_| "本机端口不可用")?;
    listener.set_nonblocking(true).map_err(|_| "端口配置失败")?;
    let addr = listener
        .local_addr()
        .map_err(|_| "本机端口不可用")?
        .to_string();
    let key = uuid::Uuid::new_v4().to_string();
    let data = json!({"url":format!("http://{addr}/mcp"),"key":key});
    let epoch = CURRENT.fetch_add(1, Ordering::SeqCst) + 1;
    std::thread::spawn(move || {
        while CURRENT.load(Ordering::SeqCst) == epoch {
            let Ok((mut io, _)) = listener.accept() else {
                std::thread::sleep(Duration::from_millis(55));
                continue;
            };
            let Some(request) = accept(&mut io, &addr, &key) else {
                send(&mut io, "403 Forbidden", b"{}");
                continue;
            };
            if CURRENT.load(Ordering::SeqCst) != epoch {
                break;
            }
            if request["id"].is_null() {
                send(&mut io, "202 Accepted", b"");
                continue;
            }
            let id = uuid::Uuid::new_v4().to_string();
            let (tx, rx) = mpsc::sync_channel(1);
            if let Ok(mut e) = PENDING.lock() {
                *e = Some((id.clone(), tx))
            }
            if channel.send(json!({"id":id,"request":request})).is_err() {
                break;
            }
            if let Ok(value) = rx.recv_timeout(Duration::from_secs(8)) {
                if CURRENT.load(Ordering::SeqCst) != epoch {
                    break;
                }
                send(&mut io, "200 OK", value.to_string().as_bytes())
            } else {
                send(&mut io, "503 Service Unavailable", b"{}")
            }
        }
    });
    Ok(data)
}
