//! Explicit, single-use requests. No implicit project context, cookies or tools.
use crate::{fsutil::Result, Session};
use reqwest::{redirect, Client, RequestBuilder, Url};
use serde::Deserialize;
use serde_json::{json, Value};
use std::time::Duration;
use tauri::State;

const RESPONSE_LIMIT: usize = 2 * 1024 * 1024;
const SEARCH: &str = "https://www.ebi.ac.uk/europepmc/webservices/rest/search";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Scope {
    project: Option<String>,
    revision: Option<u64>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Question {
    #[serde(default)]
    effort: String,
    #[serde(default)]
    max_tokens: Option<u32>,
    #[serde(default)]
    protocol: String,
    endpoint: String,
    model: String,
    key: String,
    text: String,
}

fn authorize(scope: &Scope, items: &[Value]) -> Result<()> {
    if let Some(id) = &scope.project {
        let Some(project) = items.iter().find(|i| {
            i["id"].as_str() == Some(id.as_str()) && i["kind"] == "project" && i["deleted"] != true
        }) else {
            return Err("项目已变更，请重新打开助手。".into());
        };
        if !project["restricted"].is_null() && project["restricted"] != false {
            return Err("此项目已限制外发，只能使用本地检查。".into());
        }
        if scope.revision.is_none() || project["rev"].as_u64() != scope.revision {
            return Err("项目版本已变化，请重新检查本次请求。".into());
        }
    }
    Ok(())
}

// No workspace lock is held while awaiting the provider.
pub(crate) async fn preflight(session: &Session, workspace: String, scope: &Scope) -> Result<()> {
    let project = scope.project.clone();
    let revision = scope.revision;
    session
        .run(move |p| {
            let store = p.current(Some(&workspace))?;
            if project.is_some() {
                authorize(&Scope { project, revision }, &store.contents()?)?;
            }
            Ok(())
        })
        .await
}

pub(crate) fn client() -> Result<Client> {
    http_client(Duration::from_secs(45), Duration::from_secs(45))
}

fn http_client(total: Duration, idle: Duration) -> Result<Client> {
    Client::builder()
        .redirect(redirect::Policy::none())
        .connect_timeout(Duration::from_secs(10))
        .timeout(total)
        .read_timeout(idle)
        .build()
        .map_err(|_| "网络组件未能启动。".into())
}

pub(crate) fn endpoint(value: &str) -> Result<Url> {
    checked_address(value, None)
}
fn checked_address(value: &str, protocol: Option<&str>) -> Result<Url> {
    if value.len() > 2048 || value.contains(['\\', '\r', '\n', '\t']) {
        return Err("请检查完整接口地址。".into());
    }
    let url = Url::parse(value).map_err(|_| "请填写完整的对话接口地址。")?;
    let local = matches!(url.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"));
    if !(url.scheme() == "https" || (local && url.scheme() == "http"))
        || url.host_str().is_none()
        || (url.query().is_some()
            && !(protocol == Some("Gemini") && url.query() == Some("alt=sse")))
        || url.fragment().is_some()
        || !url.username().is_empty()
        || url.password().is_some()
        || (protocol.is_none() && url.path() == "/")
    {
        return Err(
            "请使用完整 HTTPS 地址，去掉账号、查询参数和片段。本机环回地址支持 HTTP。".into(),
        );
    }
    Ok(url)
}
fn payload(input: &Question) -> Result<Value> {
    if input.model.trim().is_empty()
        || input.model.len() > 512
        || input.model.chars().any(char::is_control)
    {
        return Err("请检查模型 ID。".into());
    }
    if input.key.len() > 4096 || !input.key.bytes().all(|b| b.is_ascii_graphic()) {
        return Err("请检查本次密钥的长度与格式。".into());
    }
    if input.text.trim().is_empty() || input.text.chars().count() > 10000 {
        return Err("本次问题限 1 到 10,000 个字。".into());
    }
    let msg = json!([{"role":"user","content":input.text}]);
    let mut body = match input.protocol.as_str() {
        "Chat"
            if matches!(
                input.endpoint.as_str(),
                "https://api.deepseek.com/chat/completions"
                    | "https://api.deepseek.com/v1/chat/completions"
            ) =>
        {
            json!({"model":input.model,"messages":msg,"stream":false,"thinking":{"type":"disabled"}})
        }
        "Responses" => json!({"model":input.model,"input":input.text,"store":false,"stream":false}),
        "Anthropic" => json!({"model":input.model,"messages":msg,"max_tokens":2048}),
        "Gemini" => json!({"contents":[{"role":"user","parts":[{"text":input.text}]}]}),
        "" | "Chat" | "Ollama" => json!({"model":input.model,"messages":msg,"stream":false}),
        _ => return Err("未知模型协议".into()),
    };
    let effort = input.effort.as_str();
    if !effort.is_empty() {
        match input.protocol.as_str() {
            "Chat"
                if body.get("thinking").is_some()
                    && matches!(effort, "off" | "low" | "high" | "max") =>
            {
                if effort != "off" {
                    body["thinking"]["type"] = json!("enabled");
                    body["reasoning_effort"] = json!(effort);
                }
            }
            "Chat"
                if body.get("thinking").is_none()
                    && matches!(
                        effort,
                        "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max"
                    ) =>
            {
                body["reasoning_effort"] = json!(effort)
            }
            "Responses"
                if matches!(
                    effort,
                    "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max"
                ) =>
            {
                body["reasoning"] = json!({"effort":effort})
            }
            "Ollama" if matches!(effort, "off" | "on") => body["think"] = json!(effort == "on"),
            "Ollama"
                if matches!(
                    effort,
                    "low" | "medium" | "high" | "max" | "minimal" | "xhigh"
                ) =>
            {
                body["think"] = json!(effort)
            }
            _ => return Err("请重新选择此连接的推理等级".into()),
        }
    }
    if let Some(max) = input.max_tokens {
        if !(256..=65536).contains(&max) {
            return Err("请检查输出上限".into());
        }
        match input.protocol.as_str() {
            "Gemini" => body["generationConfig"] = json!({"maxOutputTokens":max}),
            "Responses" => body["max_output_tokens"] = json!(max),
            "Ollama" => body["options"] = json!({"num_predict":max}),
            "Chat" if input.endpoint.starts_with("https://api.openai.com/") => {
                body["max_completion_tokens"] = json!(max)
            }
            _ => body["max_tokens"] = json!(max),
        }
    }
    Ok(body)
}
fn decoded(proto: &str, v: &Value) -> Result<String> {
    let path = match proto {
        "Responses" => "/output/0/content/0/text",
        "Anthropic" => "/content/0/text",
        "Gemini" => "/candidates/0/content/parts/0/text",
        "Ollama" => "/message/content",
        _ => return answer(v),
    };
    let text = if proto == "Responses" {
        v["output"].as_array().and_then(|a| {
            a.iter()
                .find_map(|m| m.pointer("/content/0/text").and_then(Value::as_str))
        })
    } else {
        v.pointer(path).and_then(Value::as_str)
    };
    text.filter(|t| !t.trim().is_empty() && t.len() <= 300_000)
        .map(str::to_owned)
        .ok_or_else(|| "未收到有效文本，请核对协议和端点".into())
}

async fn request_json(req: RequestBuilder) -> Result<Value> {
    bounded(req, RESPONSE_LIMIT).await
}
async fn bounded(req: RequestBuilder, limit: usize) -> Result<Value> {
    let data = bounded_raw(req, limit).await?;
    serde_json::from_slice(&data).map_err(|_| "服务未返回有效的 JSON。".into())
}
async fn bounded_raw(req: RequestBuilder, limit: usize) -> Result<Vec<u8>> {
    // Errors from the provider can contain credentials or private prompts.
    let mut response = req.send().await.map_err(|e| {
        if e.is_timeout() {
            "请求超时，未取得结果。"
        } else {
            "连接失败，请核对网络、地址与证书。"
        }
    })?;
    if !response.status().is_success() {
        return Err(format!(
            "请求未成功（HTTP {}），请检查服务地址和访问权限。",
            response.status().as_u16()
        ));
    }
    let zipped = response
        .headers()
        .get("content-encoding")
        .and_then(|v| v.to_str().ok())
        .is_some_and(|v| v.eq_ignore_ascii_case("gzip"));
    let mut data = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|_| "接收结果中断，请重试。")?
    {
        if data.len() + chunk.len() > limit {
            return Err("响应超过本次大小限制。".into());
        }
        data.extend_from_slice(&chunk);
    }
    if zipped {
        use std::io::Read;
        let mut plain = Vec::new();
        flate2::read::GzDecoder::new(data.as_slice())
            .take(limit as u64 + 1)
            .read_to_end(&mut plain)
            .map_err(|_| "压缩响应不完整")?;
        if plain.len() > limit {
            return Err("解压后的索引超出限制".into());
        }
        data = plain;
    }
    Ok(data)
}

fn answer(v: &Value) -> Result<String> {
    v.pointer("/choices/0/message/content")
        .and_then(Value::as_str)
        .filter(|s| !s.trim().is_empty() && s.len() <= 300_000)
        .map(str::to_owned)
        .ok_or_else(|| "未收到完整的文本回复，请确认端点兼容 Chat Completions。".into())
}
#[tauri::command]
pub(crate) async fn ask_model(
    state: State<'_, Session>,
    workspace_id: String,
    scope: Scope,
    input: Question,
    job: Option<String>,
) -> Result<String> {
    let mut input = input;
    input.key = crate::vault::resolve(&input.key, &input.endpoint)?;
    let url = checked_address(&input.endpoint, Some(&input.protocol))?;
    let question = payload(&input)?;
    let mut req = client()?
        .post(url)
        .timeout(Duration::from_secs(180))
        .json(&question);
    if !input.key.is_empty() {
        req = match input.protocol.as_str() {
            "Anthropic" => req
                .header("x-api-key", &input.key)
                .header("anthropic-version", "2023-06-01"),
            "Gemini" => req.header("x-goog-api-key", &input.key),
            _ => req.bearer_auth(&input.key),
        }
    }
    let mut content = String::new();
    let request = async {
        preflight(&state, workspace_id.clone(), &scope).await?;
        content = decoded(&input.protocol, &request_json(req).await?)?;
        preflight(&state, workspace_id, &scope).await
    };
    if let Some(job) = job {
        let active = ActiveRequest::start(job)?;
        until_stopped(&active.stop, request).await?;
    } else {
        request.await?;
    }
    Ok(content)
}

use std::collections::HashMap;
use std::future::{poll_fn, Future};
use std::sync::{Arc, LazyLock, Mutex};
use tokio::sync::Notify;
static RUNNING: LazyLock<Mutex<HashMap<String, Arc<Notify>>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

// Register before the first await, including workspace preflight. Drop also
// runs when the caller closes a window or abandons the command future.
struct ActiveRequest {
    job: String,
    stop: Arc<Notify>,
}
impl ActiveRequest {
    fn start(job: String) -> Result<Self> {
        if job.is_empty() || job.len() > 80 {
            return Err("请求编号无效".into());
        }
        let stop = Arc::new(Notify::new());
        let mut running = RUNNING.lock().map_err(|_| "任务表暂时不可用")?;
        if running.contains_key(&job) {
            return Err("请求正在处理中".into());
        }
        running.insert(job.clone(), stop.clone());
        Ok(Self { job, stop })
    }
}
impl Drop for ActiveRequest {
    fn drop(&mut self) {
        if let Ok(mut running) = RUNNING.lock() {
            running.remove(&self.job);
        }
    }
}

#[tauri::command]
pub(crate) fn cancel_agent(job: String) {
    if let Ok(map) = RUNNING.lock() {
        if let Some(stop) = map.get(&job) {
            stop.notify_one();
        }
    }
}

// Dropping the request future cancels a pending connection, backoff, or read.
// notify_one retains a stop sent before the first poll. Never restart tools.
async fn until_stopped(stop: &Notify, request: impl Future<Output = Result<()>>) -> Result<()> {
    let mut cancelled = std::pin::pin!(stop.notified());
    let mut work = std::pin::pin!(request);
    poll_fn(|cx| {
        if cancelled.as_mut().poll(cx).is_ready() {
            return std::task::Poll::Ready(Err("已停止".into()));
        }
        work.as_mut().poll(cx)
    })
    .await
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Request {
    job: String,
    input: Question,
    tools: Vec<Value>,
    follow: Option<Vec<Value>>,
    #[serde(default)]
    complete: bool,
}
#[tauri::command]
pub(crate) async fn stream_agent(
    state: State<'_, Session>,
    workspace_id: String,
    scope: Scope,
    request: Request,
    output: tauri::ipc::Channel<String>,
) -> Result<u32> {
    let Request {
        job,
        input,
        tools,
        follow,
        complete,
    } = request;
    if job.len() > 80 || tools.len() > 128 {
        return Err("流式请求无效".into());
    }
    let mut input = input;
    input.key = crate::vault::resolve(&input.key, &input.endpoint)?;
    let mut body = payload(&input)?;
    let url = checked_address(&input.endpoint, Some(&input.protocol))?;
    let more = follow.unwrap_or_default();
    if more.len() > 160 {
        return Err("工具对话轮数过多".into());
    }
    let proto = input.protocol.as_str();
    if proto != "Gemini" {
        body["stream"] = json!(!(complete && proto == "Chat"));
    }
    let mut functions = Vec::new();
    for tool in &tools {
        let f = &tool["function"];
        if !f["name"].is_string() || !f["parameters"].is_object() {
            return Err("工具定义不完整".into());
        }
        functions.push(match proto{
            "Anthropic"=>json!({"name":f["name"],"description":f["description"],"input_schema":f["parameters"]}),
            "Responses"=>json!({"type":"function","name":f["name"],"description":f["description"],"parameters":f["parameters"],"strict":false}),
            "Gemini"=>json!({"name":f["name"],"description":f["description"],"parametersJsonSchema":f["parameters"]}),
            _=>tool.clone()
        });
    }
    if !functions.is_empty() {
        body["tools"] = if proto == "Gemini" {
            json!([{"functionDeclarations":functions}])
        } else {
            Value::Array(functions)
        };
    }
    let field = match proto {
        "Responses" => {
            body["input"] = json!([{"role":"user","content":input.text}]);
            "input"
        }
        "Gemini" => "contents",
        "Anthropic" | "Chat" | "Ollama" => "messages",
        _ => return Err("未识别的模型协议".into()),
    };
    for m in more {
        let role = m["role"].as_str().unwrap_or_default();
        let valid = match proto {
            "Responses" => {
                (role == "user" && m["content"].is_string())
                    || matches!(
                        m["type"].as_str(),
                        Some("function_call" | "function_call_output")
                    )
            }
            "Gemini" => matches!(role, "user" | "model") && m["parts"].is_array(),
            "Anthropic" => matches!(role, "user" | "assistant") && m["content"].is_array(),
            _ => {
                matches!(role, "assistant" | "tool") || (role == "user" && m["content"].is_string())
            }
        };
        if !valid {
            return Err("工具回合无效".into());
        }
        body[field].as_array_mut().ok_or("会话格式错误")?.push(m);
    }
    if body.to_string().len() > 512000 {
        return Err("请缩小上下文或工具范围".into());
    }
    // Reasoning can run for minutes while still sending progress.
    let mut query = http_client(Duration::from_secs(900), Duration::from_secs(180))?
        .post(url)
        .json(&body);
    if proto == "Anthropic" {
        query = query.header("anthropic-version", "2023-06-01");
    }
    if !input.key.is_empty() {
        query = match proto {
            "Anthropic" => query.header("x-api-key", &input.key),
            "Gemini" => query.header("x-goog-api-key", &input.key),
            _ => query.bearer_auth(&input.key),
        };
    }
    let active = ActiveRequest::start(job)?;
    let mut delivered = 0u32;
    let res = until_stopped(&active.stop, async {
        // Repeat just this model request on a transient server status.
        // No streamed data has been delivered and no local steps are replayed.
        let mut attempt = 0;
        let mut response = loop {
            preflight(&state, workspace_id.clone(), &scope).await?;
            let res = query
                .try_clone()
                .ok_or("请求不可重试")?
                .send()
                .await
                .map_err(|_| "连接失败，请检查服务与网络")?;
            if attempt == 2 || !matches!(res.status().as_u16(), 500 | 502 | 503 | 504) {
                break res;
            }
            attempt += 1;
            drop(res);
            tokio::time::sleep(Duration::from_millis(900 * attempt)).await;
        };
        if !response.status().is_success() {
            return Err(format!("HTTP {} · 服务未完成本次请求", response.status()));
        }
        let mut buffer = Vec::new();
        let mut total = 0;
        while let Some(bytes) = response.chunk().await.map_err(|e| {
            if e.is_timeout() {
                "响应超时，请检查已保存的内容再继续"
            } else {
                "响应中断"
            }
        })? {
            total += bytes.len();
            if total > RESPONSE_LIMIT {
                return Err("响应超出 2 MiB".into());
            }
            buffer.extend_from_slice(&bytes);
            if let Some(end) = buffer.iter().rposition(|v| *v == b'\n') {
                let part = String::from_utf8(buffer.drain(..=end).collect())
                    .map_err(|_| "响应编码错误")?;
                output.send(part).map_err(|_| "会话已结束")?;
                delivered += 1;
            }
        }
        if !buffer.is_empty() {
            output
                .send(String::from_utf8(buffer).map_err(|_| "编码错误")?)
                .map_err(|_| "会话已结束")?;
            delivered += 1;
        }
        preflight(&state, workspace_id, &scope).await
    })
    .await;
    res.map(|_| delivered)
}

fn search_url(query: &str) -> Result<Url> {
    if query.trim().is_empty() || query.chars().count() > 500 || query.chars().any(char::is_control)
    {
        return Err("请填写 1 至 500 字的单行公开检索词。".into());
    }
    let mut url = Url::parse(SEARCH).map_err(|_| "文献服务地址异常。")?;
    url.query_pairs_mut()
        .append_pair("query", query)
        .append_pair("format", "json")
        .append_pair("pageSize", "10")
        .append_pair("resultType", "lite");
    Ok(url)
}
fn citations(v: &Value) -> Result<Value> {
    let count = v["hitCount"]
        .as_u64()
        .ok_or("文献服务未返回有效命中数，本次未更新。")?;
    let mut rows = vec![];
    if let Some(list) = v.pointer("/resultList/result").and_then(Value::as_array) {
        for row in list.iter().take(10) {
            let field = |k: &str, limit: usize| {
                row[k]
                    .as_str()
                    .unwrap_or("")
                    .split_whitespace()
                    .collect::<Vec<_>>()
                    .join(" ")
                    .chars()
                    .take(limit)
                    .collect::<String>()
            };
            let title = field("title", 500);
            let id = field("id", 120);
            let source = field("source", 20);
            if title.is_empty() || id.is_empty() || source.is_empty() {
                continue;
            }
            rows.push(json!({
                "title":title,"id":id,"source":source,"doi":field("doi",300),"pmid":field("pmid",30),
                "year":field("pubYear",10),"authors":field("authorString",500),"journal":field("journalTitle",250),
                "date":field("firstPublicationDate",20),"type":field("pubType",240)
            }));
        }
    }
    if count > 0 && rows.is_empty() {
        return Err("命中文献但缺少可核对的题录，本次未更新。".into());
    }
    Ok(json!({"count":count,"rows":rows}))
}
#[tauri::command]
pub(crate) async fn find_papers(
    state: State<'_, Session>,
    workspace_id: String,
    scope: Scope,
    query: String,
) -> Result<Value> {
    let req = client()?.get(search_url(&query)?);
    preflight(&state, workspace_id.clone(), &scope).await?;
    let list = citations(&request_json(req).await?)?;
    preflight(&state, workspace_id, &scope).await?;
    Ok(list)
}

fn crossref_rows(data: &Value) -> Result<Vec<Value>> {
    let list = data["message"]["items"]
        .as_array()
        .ok_or("Crossref 返回格式变化")?;
    Ok(list.iter().filter_map(|v|{
 let title=v["title"][0].as_str()?;
 let doi=v["DOI"].as_str()?;
 Some(json!({"title":title,"source":"Crossref","id":doi,"doi":doi,"year":v["published"]["date-parts"][0][0].as_u64().map(|x|x.to_string()).unwrap_or_default(),"journal":v["container-title"][0],"type":v["type"],"url":v["URL"]}))
 }).collect())
}
fn hot_rows(data: &Value, q: &str) -> Result<Vec<Value>> {
    let list = data["items"].as_array().ok_or("AI4S 索引格式变化")?;
    let terms: Vec<_> = q.split_whitespace().map(|s| s.to_lowercase()).collect();
    Ok(list.iter().filter_map(|v|{
 let title=v["title"].as_str()?;
 let text=format!("{} {} {} {} {}",title,v["title_zh"],v["topics"],v["venue"],v["entities"]).to_lowercase();
 if !terms.iter().all(|w|text.contains(w)){return None}
 Some(json!({"title":title,"source":"AI4S","id":v["id"],"doi":v["doi"],"pmid":v["pmid"],"journal":v["venue"],"type":v["item_type"],"url":v["url"],"origin":v["source_name"],"date":v["published_at"]}))
 }).take(40).collect())
}
#[tauri::command]
pub(crate) async fn radar_search(
    state: State<'_, Session>,
    workspace_id: String,
    scope: Scope,
    provider: String,
    query: String,
    version: String,
) -> Result<Value> {
    if query.trim().is_empty() || query.chars().count() > 300 || query.chars().any(char::is_control)
    {
        return Err("请输入 1 至 300 字的公开检索词".into());
    }
    preflight(&state, workspace_id.clone(), &scope).await?;
    let http = client()?;
    let result = match provider.as_str() {
        "Crossref DOI" => {
            let doi = query.trim();
            if !doi.starts_with("10.") || !doi.contains('/') || doi.chars().any(char::is_whitespace) {
                return Err("请核对 DOI".into());
            }
            let mut url = Url::parse("https://api.crossref.org/works").map_err(|_| "Crossref 地址异常")?;
            url.query_pairs_mut().append_pair("filter", &format!("doi:{doi}"))
                .append_pair("rows", "1").append_pair("select","DOI,title,published,container-title,type,URL,author");
            let data = request_json(http.get(url).header("user-agent","ResearchOS/1.1.0")).await?;
            let mut rows = crossref_rows(&data)?;
            rows.retain(|r| r["doi"].as_str().is_some_and(|v| v.eq_ignore_ascii_case(doi)));
            if let Some(row) = rows.first_mut() {
                row["authors"] = json!(data["message"]["items"][0]["author"].as_array()
                    .into_iter().flatten().filter_map(|a| {
                        let family = a["family"].as_str().or_else(|| a["name"].as_str())?;
                        Some(format!("{} {}", family,a["given"].as_str().unwrap_or("")).trim().to_owned())
                    }).collect::<Vec<_>>().join(", "));
            }
            json!({"rows":rows})
        }
        "Crossref" => {
            let mut url =
                Url::parse("https://api.crossref.org/works").map_err(|_| "Crossref 地址异常")?;
            url.query_pairs_mut()
                .append_pair("query.title", &query)
                .append_pair("rows", "15")
                .append_pair("sort", "published")
                .append_pair("order", "desc")
                .append_pair("select", "DOI,title,published,container-title,type,URL");
            let v = request_json(http.get(url).header("user-agent", "ResearchOS/0.6.0")).await?;
            json!({"rows":crossref_rows(&v)?})
        }
        "AI4S" => {
            let meta = request_json(
                http.get("https://forrestgump618.github.io/ai4s-medicine-hot/data/meta.json")
                    .header("accept-encoding", "gzip")
                    .header("user-agent", "ResearchOS/0.6.0"),
            )
            .await?;
            let current = meta["site"]["data_version"]
                .as_str()
                .filter(|v| !v.is_empty())
                .ok_or("AI4S 版本缺失")?;
            if current == version {
                json!({"unchanged":true,"version":current})
            } else {
                let mut url = Url::parse(
                    "https://forrestgump618.github.io/ai4s-medicine-hot/data/index.json",
                )
                .map_err(|_| "索引地址异常")?;
                url.query_pairs_mut().append_pair("v", current);
                let data = bounded(
                    http.get(url)
                        .header("accept-encoding", "gzip")
                        .header("user-agent", "ResearchOS/0.6.0"),
                    32 * 1024 * 1024,
                )
                .await?;
                if data["version"] != current {
                    return Err("索引正在切换版本，请稍后刷新".into());
                }
                json!({"version":current,"rows":hot_rows(&data,&query)?})
            }
        }
        _ => return Err("未知文献来源".into()),
    };
    preflight(&state, workspace_id, &scope).await?;
    Ok(result)
}
#[cfg(test)]
mod radar_tests {
    use super::*;
    #[test]
    fn snapshots_and_crossref() {
        let items =
            json!({"items":[{"title":"Open data","id":"1","item_type":"news"},{"title":"Other"}]});
        let hits = hot_rows(&items, "data open").unwrap();
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0]["type"], "news");
        assert!(hot_rows(&json!({}), "data").is_err());
        assert!(crossref_rows(&json!({})).is_err());
        let v = json!({"message":{"items":[{"DOI":"test","title":["Record"]}]}});
        assert_eq!(crossref_rows(&v).unwrap()[0]["doi"], "test");
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cancellation_registry_preempts_requests_and_releases_ids() {
        let job = String::from("qa-cancel-non-stream");
        let active = ActiveRequest::start(job.clone()).unwrap();
        assert!(ActiveRequest::start(job.clone()).is_err());
        cancel_agent(job.clone());
        {
            let mut cx = std::task::Context::from_waker(std::task::Waker::noop());
            let mut work = std::pin::pin!(until_stopped(&active.stop, async { panic!("sent") }));
            assert_eq!(
                work.as_mut().poll(&mut cx),
                std::task::Poll::Ready(Err("已停止".into()))
            );
        }
        drop(active);
        assert!(ActiveRequest::start(job).is_ok());
    }
    #[test]
    fn stop_preempts_blocked_network_and_preserves_completed_requests() {
        let stop = Notify::new();
        let mut cx = std::task::Context::from_waker(std::task::Waker::noop());
        let mut blocked = std::pin::pin!(until_stopped(&stop, std::future::pending()));
        assert!(blocked.as_mut().poll(&mut cx).is_pending());
        stop.notify_one();
        assert_eq!(
            blocked.as_mut().poll(&mut cx),
            std::task::Poll::Ready(Err("已停止".into()))
        );
        let mut ready = std::pin::pin!(until_stopped(&stop, async { Ok(()) }));
        assert_eq!(ready.as_mut().poll(&mut cx), std::task::Poll::Ready(Ok(())));
    }
    #[test]
    fn early_stop_prevents_send() {
        let stop = Notify::new();
        stop.notify_one();
        let mut cx = std::task::Context::from_waker(std::task::Waker::noop());
        let mut work = std::pin::pin!(until_stopped(&stop, async { panic!("sent") }));
        assert_eq!(
            work.as_mut().poll(&mut cx),
            std::task::Poll::Ready(Err("已停止".into()))
        );
    }
    #[test]
    fn scope_fails_closed_on_missing_changed_or_restricted_project() {
        let s = Scope {
            project: Some("local".into()),
            revision: Some(4),
        };
        let mut p = json!({"kind":"project","id":"local","rev":4,"restricted":true});
        assert!(authorize(&s, &[]).is_err());
        assert!(authorize(&s, std::slice::from_ref(&p)).is_err());
        p["restricted"] = json!(false);
        assert!(authorize(&s, std::slice::from_ref(&p)).is_ok());
        p["rev"] = json!(5);
        assert!(authorize(&s, &[p]).is_err());
    }
    #[test]
    fn adapter_fixtures() {
        for (name, path, reply) in [
            (
                "Chat",
                "/messages/0/content",
                json!({"choices":[{"message":{"content":"output"}}]}),
            ),
            (
                "Ollama",
                "/messages/0/content",
                json!({"message":{"content":"output"}}),
            ),
            (
                "Responses",
                "/input",
                json!({"output":[{},{"content":[{"text":"output"}]}]}),
            ),
            (
                "Anthropic",
                "/messages/0/content",
                json!({"content":[{"text":"output"}]}),
            ),
            (
                "Gemini",
                "/contents/0/parts/0/text",
                json!({"candidates":[{"content":{"parts":[{"text":"output"}]}}]}),
            ),
        ] {
            let q = Question {
                effort: String::new(),
                max_tokens: None,
                protocol: name.into(),
                model: "stub".into(),
                endpoint: "http://localhost/test".into(),
                key: "secret".into(),
                text: "input".into(),
            };
            let data = payload(&q).unwrap();
            assert_eq!(data.pointer(path).unwrap(), "input");
            assert!(!data.to_string().contains("secret"));
            assert_eq!(decoded(name, &reply).unwrap(), "output");
            assert!(decoded(name, &json!({})).is_err());
        }
    }
    #[test]
    fn discover_models_with_protocol_prefixes() {
        for (source, protocol, dest) in [
            (
                "https://api.deepseek.com/chat/completions",
                "Chat",
                "https://api.deepseek.com/models",
            ),
            (
                "https://api.openai.com",
                "Responses",
                "https://api.openai.com/v1/models",
            ),
            (
                "https://example.org/local/v1/responses",
                "Responses",
                "https://example.org/local/v1/models",
            ),
            (
                "https://example.org/gateway/v1/",
                "Chat",
                "https://example.org/gateway/v1/models",
            ),
            (
                "https://example.org/v1beta/models/abc:streamGenerateContent?alt=sse",
                "Gemini",
                "https://example.org/v1beta/models",
            ),
            (
                "http://localhost:11434/api/chat",
                "Ollama",
                "http://localhost:11434/api/tags",
            ),
            (
                "http://localhost:11434/api",
                "Ollama",
                "http://localhost:11434/api/tags",
            ),
        ] {
            assert_eq!(catalog_url(source, protocol).unwrap().as_str(), dest)
        }
        assert!(catalog_url("https://bad.test/v1?key=x", "Chat").is_err());
    }
    #[test]
    fn catalog_metadata_and_deduplication() {
        let data = json!({"data":[{"id":"m","effort":{"supported_levels":["low","max"],"default_level":"low"}},{"name":"models/m"},{"model":"local:1"},{"id":"x","supports_reasoning":false},null," ","test"]});
        let rows = catalog_entries(&data).unwrap();
        assert_eq!(rows.len(), 4);
        assert_eq!(
            rows[0],
            json!({"id":"m","effort":["low","max"],"defaultEffort":"low"})
        );
        assert_eq!(rows[2]["effort"], json!([]));
        assert!(catalog_entries(&json!({"data":[]})).is_err());
    }
    #[test]
    fn per_model_thinking_and_limits() {
        let mut input = Question {
            protocol: "Chat".into(),
            model: "deepseek-flash".into(),
            endpoint: "https://api.deepseek.com/chat/completions".into(),
            key: String::new(),
            text: "test".into(),
            effort: "high".into(),
            max_tokens: Some(8192),
        };
        let obj = payload(&input).unwrap();
        assert_eq!(obj["thinking"]["type"], "enabled");
        assert_eq!(obj["reasoning_effort"], "high");
        assert_eq!(obj["max_tokens"], 8192);
        input.protocol = "Responses".into();
        assert_eq!(payload(&input).unwrap()["reasoning"]["effort"], "high");
        input.effort = "invalid".into();
        assert!(payload(&input).is_err());
        input.max_tokens = Some(999999);
        input.effort.clear();
        assert!(payload(&input).is_err());
    }
    #[test]
    fn network_payload_is_an_allowlist() {
        let mut ds = Question {
            effort: String::new(),
            max_tokens: None,
            endpoint: "https://api.deepseek.com/chat/completions".into(),
            protocol: "Chat".into(),
            key: String::new(),
            text: "OK".into(),
            model: "deepseek-flash".into(),
        };
        assert_eq!(payload(&ds).unwrap()["thinking"]["type"], "disabled");
        ds.endpoint = "https://example.com/chat/completions".into();
        assert!(payload(&ds).unwrap().get("thinking").is_none());
        assert_eq!(
            checked_address("https://api.deepseek.com", Some("Responses"))
                .unwrap()
                .path(),
            "/"
        );
        assert_eq!(
            checked_address("https://host.test/proxy/v1/", Some("Chat"))
                .unwrap()
                .path(),
            "/proxy/v1/"
        );
        assert!(checked_address("https://host.test/?alt=sse", Some("Gemini")).is_ok());
        assert!(checked_address("https://host.test/?key=x", Some("Gemini")).is_err());
        assert!(endpoint("https://host.test/").is_err());
        for url in [
            "http://example.org/test",
            "https://abc@example.org/api",
            "https://example.org/a?key=x",
            "file:///x",
            "http://localhost.evil/a",
        ] {
            assert!(endpoint(url).is_err())
        }
        for url in [
            "http://127.0.0.1:1234/chat",
            "http://[::1]/stub",
            "https://example.org/chat",
        ] {
            assert!(endpoint(url).is_ok())
        }
        let q = Question {
            effort: String::new(),
            max_tokens: None,
            model: "model".into(),
            protocol: String::new(),
            endpoint: "https://example.org/chat".into(),
            key: "secret".into(),
            text: "hello".into(),
        };
        assert_eq!(
            payload(&q).unwrap(),
            json!({"model":"model","messages":[{"role":"user","content":"hello"}],"stream":false})
        );
        assert!(answer(&json!({"choices":[{"message":{"tool_calls":[]}}]})).is_err());
    }
    #[test]
    fn public_query_is_one_field_and_errors_are_not_empty_results() {
        let url = search_url("test &format=xml").unwrap();
        assert_eq!(url.query_pairs().count(), 4);
        assert_eq!(url.query_pairs().next().unwrap().1, "test &format=xml");
        assert!(citations(&json!({"error":"unreachable"})).is_err());
        assert!(citations(&json!({"hitCount":2})).is_err());
        assert_eq!(citations(&json!({"hitCount":0})).unwrap()["count"], 0);
        let data = json!({"hitCount":1,"resultList":{"result":[{"title":"A\nB","id":"1","source":"MED","pmid":"1","extra":"ignore"}]}});
        let row = &citations(&data).unwrap()["rows"][0];
        assert_eq!(row["title"], "A B");
        assert!(row["extra"].is_null());
    }
}

fn catalog_url(address: &str, protocol: &str) -> Result<Url> {
    let mut url = checked_address(address, Some(protocol))?;
    url.set_query(None);
    let path = url.path().trim_end_matches('/');
    let prefix = [
        "/chat/completions",
        "/responses",
        "/messages",
        "/api/chat",
        "/api/generate",
        "/api/tags",
        "/models",
    ]
    .iter()
    .find_map(|suffix| path.strip_suffix(suffix))
    .or_else(|| path.rsplit_once("/models/").map(|(base, _)| base))
    .unwrap_or(path);
    let prefix = match (url.host_str(), prefix, protocol) {
        (Some("api.openai.com" | "api.anthropic.com"), "", _) => "/v1",
        (Some("generativelanguage.googleapis.com"), "", "Gemini") => "/v1beta",
        (_, root, "Ollama") => root.strip_suffix("/api").unwrap_or(root),
        _ => prefix,
    };
    let suffix = if protocol == "Ollama" {
        "/api/tags"
    } else {
        "/models"
    };
    url.set_path(&format!("{prefix}{suffix}"));
    Ok(url)
}
fn catalog_entries(v: &Value) -> Result<Vec<Value>> {
    let items = v["models"]
        .as_array()
        .or_else(|| v["data"].as_array())
        .or_else(|| v.as_array())
        .ok_or("服务未返回模型列表，请核对地址或手填模型 ID")?;
    let mut seen = std::collections::HashSet::new();
    let mut rows = Vec::new();
    for item in items {
        let Some(raw) = item
            .as_str()
            .or_else(|| item["id"].as_str())
            .or_else(|| item["model"].as_str())
            .or_else(|| item["name"].as_str())
        else {
            continue;
        };
        let id = raw.trim().trim_start_matches("models/");
        if id.is_empty() || id.len() > 512 || id.chars().any(char::is_control) || !seen.insert(id) {
            continue;
        }
        let mut row = json!({"id":id});
        let efforts = item
            .pointer("/effort/supported_levels")
            .or_else(|| item.get("reasoning_efforts"))
            .or_else(|| item.pointer("/reasoning/supported_efforts"));
        if let Some(levels) = efforts.and_then(Value::as_array) {
            row["effort"] = json!(levels
                .iter()
                .filter_map(|v| v.as_str().or_else(|| v["id"].as_str()))
                .filter(|s| s.len() <= 24)
                .take(16)
                .collect::<Vec<_>>());
            if let Some(default) = item
                .pointer("/effort/default_level")
                .and_then(Value::as_str)
                .filter(|s| s.len() <= 24)
            {
                row["defaultEffort"] = json!(default)
            }
        } else if item.get("reasoning") == Some(&json!(false))
            || item.get("supports_reasoning") == Some(&json!(false))
        {
            row["effort"] = json!([]);
        }
        rows.push(row);
        if rows.len() == 2000 {
            break;
        }
    }
    if rows.is_empty() {
        return Err("当前连接没有可用模型，请核对密钥权限或手填模型 ID".into());
    }
    Ok(rows)
}
#[tauri::command]
pub async fn model_list(address: String, protocol: String, key: String) -> Result<Vec<Value>> {
    let url = catalog_url(&address, &protocol)?;
    let mut req = client()?.get(url).header("accept", "application/json");
    let key = crate::vault::resolve(&key, &address)?;
    if !key.is_empty() {
        req = match protocol.as_str() {
            "Anthropic" => req
                .header("x-api-key", key)
                .header("anthropic-version", "2023-06-01"),
            "Gemini" => req.header("x-goog-api-key", key),
            _ => req.bearer_auth(key),
        }
    }
    let v = bounded(req, 8 * 1024 * 1024).await?;
    catalog_entries(&v)
}
#[tauri::command]
pub async fn ollama_model(address: String, key: String, model: String) -> Result<Value> {
    if model.is_empty() || model.len() > 512 || model.chars().any(char::is_control) {
        return Err("请核对模型 ID".into());
    }
    let mut url = catalog_url(&address, "Ollama")?;
    let path = format!("{}/show", url.path().trim_end_matches("/tags"));
    url.set_path(&path);
    let mut req = client()?.post(url).json(&json!({"model":model}));
    let key = crate::vault::resolve(&key, &address)?;
    if !key.is_empty() {
        req = req.bearer_auth(key)
    }
    let v = request_json(req).await?;
    let mut entry = json!({"id":model});
    if let Some(values) = v.pointer("/thinking/values").and_then(Value::as_array) {
        let level = |v: &Value| match v {
            Value::Bool(b) => Some(if *b {
                "on".to_string()
            } else {
                "off".to_string()
            }),
            Value::String(s) if s.len() < 25 => Some(s.clone()),
            _ => None,
        };
        entry["effort"] = json!(values.iter().filter_map(level).take(16).collect::<Vec<_>>());
        entry["defaultEffort"] = json!(level(&v["thinking"]["default"]));
    } else if let Some(caps) = v["capabilities"].as_array() {
        if !caps.iter().any(|s| s == "thinking") {
            entry["effort"] = json!([])
        } else if !model.starts_with("gpt-oss") {
            entry["effort"] = json!(["off", "on"])
        }
    }
    Ok(entry)
}

#[tauri::command]
pub(crate) async fn explore(
    state: State<'_, Session>,
    workspace_id: String,
    scope: Scope,
    provider: String,
    query: String,
    page: u32,
    sort: String,
) -> Result<Value> {
    if query.len() > 2000 || query.chars().any(char::is_control) || page >= 500 {
        return Err("请缩短检索式或限定日期范围".into());
    }
    preflight(&state, workspace_id.clone(), &scope).await?;
    let http = client()?;
    let result = if let Some(section) = sort.strip_prefix("feed/") {
        let (site, index) = match provider.as_str() {
            "AI4S" => ("ai4s-medicine-hot", "index"),
            "临床证据" => ("clinical-evidence-radar", "search"),
            _ => return Err("未知频道".into()),
        };
        let resource = match section {
            "index" => index,
            "meta" | "weekly" | "hot" => section,
            "front" => {
                if provider == "AI4S" {
                    "digest"
                } else {
                    "home"
                }
            }
            _ => return Err("未知栏目".into()),
        };
        let url = format!("https://forrestgump618.github.io/{site}/data/{resource}.json");
        bounded(http.get(url).header("accept-encoding", "gzip"), 20000000).await?
    } else if provider == "PubMed" {
        if query.trim().is_empty() {
            return Err("请填写公开检索词".into());
        }
        let mut url = Url::parse("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi")
            .map_err(|_| "地址异常")?;
        url.query_pairs_mut()
            .append_pair("db", "pubmed")
            .append_pair("term", &query)
            .append_pair("retmode", "json")
            .append_pair(
                "sort",
                if sort == "date" {
                    "pub_date"
                } else {
                    "relevance"
                },
            )
            .append_pair("retmax", "20")
            .append_pair("retstart", &(page * 20).to_string());
        let search = request_json(http.get(url)).await?;
        let r = &search["esearchresult"];
        let ids = r["idlist"]
            .as_array()
            .ok_or("请检查 PubMed 检索式")?
            .iter()
            .filter_map(Value::as_str)
            .collect::<Vec<_>>()
            .join(",");
        let mut xml = String::new();
        if !ids.is_empty() {
            tokio::time::sleep(Duration::from_millis(380)).await;
            let req = http
                .get(format!("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&retmode=xml&id={ids}"));
            xml =
                String::from_utf8(bounded_raw(req, 4000000).await?).map_err(|_| "文献编码错误")?;
        }
        json!({"total":r["count"],"translation":r["querytranslation"],"xml":xml})
    } else {
        let (url, key) = match provider.as_str() {
            "AI4S" => (
                "https://forrestgump618.github.io/ai4s-medicine-hot/data/index.json",
                "items",
            ),
            "临床证据" => (
                "https://forrestgump618.github.io/clinical-evidence-radar/data/search.json",
                "docs",
            ),
            _ => return Err("未知来源".into()),
        };
        let data = bounded(http.get(url).header("accept-encoding", "gzip"), 20000000).await?;
        let words = query.to_lowercase();
        let matches = data[key]
            .as_array()
            .ok_or("索引格式变化")?
            .iter()
            .filter(|v| {
                let s = v.to_string().to_lowercase();
                words.split_whitespace().all(|w| s.contains(w))
            })
            .collect::<Vec<_>>();
        let rows = matches
            .iter()
            .skip((page * 20) as usize)
            .take(20)
            .collect::<Vec<_>>();
        json!({"total":matches.len(),"rows":rows})
    };
    preflight(&state, workspace_id, &scope).await?;
    Ok(result)
}
