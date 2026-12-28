use rusqlite::{
    hooks::{AuthAction, AuthContext, Authorization},
    limits::Limit,
    params_from_iter,
    types::ValueRef,
    Connection,
};
use serde_json::{json, Value};
type Result<T> = std::result::Result<T, String>;

#[tauri::command]
pub async fn analyze_table(
    headers: Vec<String>,
    rows: Vec<Vec<String>>,
    sql: String,
) -> Result<Value> {
    tauri::async_runtime::spawn_blocking(move || query(headers, rows, sql))
        .await
        .map_err(|_| "分析中断".to_string())?
}
fn query(headers: Vec<String>, rows: Vec<Vec<String>>, sql: String) -> Result<Value> {
    let n = headers.len();
    if n == 0
        || n > 128
        || rows.len() > 20000
        || n * rows.len() > 300000
        || sql.len() > 9000
        || sql.trim_end_matches([' ', ';', '\n']).contains(';')
        || !["SELECT ", "WITH "].iter().any(|p| {
            sql.trim_start()
                .to_ascii_uppercase()
                .replace(['\n', '\t', '\r'], " ")
                .starts_with(p)
        })
    {
        return Err("仅接受单条只读 SELECT 或 WITH 查询".into());
    }
    let db = Connection::open_in_memory().map_err(|e| e.to_string())?;
    db.execute_batch("PRAGMA temp_store=MEMORY; PRAGMA trusted_schema=OFF; BEGIN;")
        .map_err(|e| e.to_string())?;
    // Use text for identifiers so leading zeros survive, explicitly cast measurements.
    let cols = headers
        .iter()
        .map(|h| format!("\"{}\" TEXT", h.replace('"', "\"\"")))
        .collect::<Vec<_>>()
        .join(",");
    db.execute(&format!("CREATE TABLE cohort ({cols})"), [])
        .map_err(|_| "请使用不重复的列名")?;
    {
        let mut stmt = db
            .prepare(&format!(
                "INSERT INTO cohort VALUES ({})",
                vec!["?"; n].join(",")
            ))
            .map_err(|e| e.to_string())?;
        for row in &rows {
            if row.len() != n {
                return Err("请先检查表格列数".into());
            }
            stmt.execute(params_from_iter(row.iter().map(|s| {
                match s.trim().to_ascii_lowercase().as_str() {
                    "" | "null" | "na" | "n/a" | "nan" => None,
                    _ => Some(s.trim()),
                }
            })))
            .map_err(|_| "读取表格失败")?;
        }
    }
    db.execute_batch("COMMIT;PRAGMA query_only=ON;")
        .map_err(|e| e.to_string())?;
    db.set_limit(Limit::SQLITE_LIMIT_LENGTH, 65536)
        .map_err(|_| "设置分析上限失败")?;
    db.set_limit(Limit::SQLITE_LIMIT_COLUMN, 128)
        .map_err(|_| "设置分析上限失败")?;
    db.set_limit(Limit::SQLITE_LIMIT_EXPR_DEPTH, 48)
        .map_err(|_| "设置分析上限失败")?;
    db.set_limit(Limit::SQLITE_LIMIT_COMPOUND_SELECT, 8)
        .map_err(|_| "设置分析上限失败")?;
    db.set_limit(Limit::SQLITE_LIMIT_VARIABLE_NUMBER, 0)
        .map_err(|_| "设置分析上限失败")?;
    db.authorizer(Some(|c: AuthContext<'_>| match c.action {
        AuthAction::Select
        | AuthAction::Read {
            table_name: "cohort",
            ..
        } => Authorization::Allow,
        AuthAction::Function { function_name }
            if [
                "avg",
                "sum",
                "total",
                "max",
                "min",
                "count",
                "round",
                "abs",
                "coalesce",
                "nullif",
                "lower",
                "upper",
                "trim",
                "length",
                "substr",
                "rank",
                "row_number",
                "dense_rank",
                "lag",
                "lead",
                "typeof",
                "ifnull",
                "date",
                "strftime",
                "julianday",
                "like",
            ]
            .contains(&function_name.to_ascii_lowercase().as_str()) =>
        {
            Authorization::Allow
        }
        _ => Authorization::Deny,
    }));
    let start = std::time::Instant::now();
    let mut ticks = 0;
    db.progress_handler(
        1000,
        Some(move || {
            ticks += 1;
            ticks > 8000 || start.elapsed().as_secs() > 2
        }),
    );
    let mut stmt = db
        .prepare(&sql)
        .map_err(|_| "查询无效，请核对字段名和只读函数")?;
    if !stmt.readonly() {
        return Err("只允许读取".into());
    }
    let keys = stmt
        .column_names()
        .iter()
        .map(|s| s.to_string())
        .collect::<Vec<_>>();
    let mut cur = stmt.query([]).map_err(|_| "查询失败")?;
    let mut out = vec![];
    while let Some(row) = cur.next().map_err(|_| "查询超出限制，请缩小范围")? {
        if out.len() >= 100 {
            return Err("超过 100 行，请先汇总或限定范围".into());
        }
        let mut cells = vec![];
        for i in 0..keys.len() {
            cells.push(match row.get_ref(i).map_err(|_| "读取结果失败")? {
                ValueRef::Null => Value::Null,
                ValueRef::Integer(x) => json!(x),
                ValueRef::Real(x) if x.is_finite() => json!(x),
                ValueRef::Text(x) if x.len() <= 800 => json!(String::from_utf8_lossy(x)),
                _ => return Err("请检查非有限值或过长文本".into()),
            });
        }
        out.push(cells);
    }
    let data = json!({"columns":keys,"rows":out,"inputRows":rows.len()});
    if data.to_string().len() > 16000 {
        return Err("结果过长，请先分组汇总".into());
    }
    Ok(data)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cohort_filter() {
        let f = |s: &str| {
            query(
                vec!["id".into(), "v".into()],
                vec![
                    vec!["01".into(), "10".into()],
                    vec!["01".into(), "20".into()],
                    vec!["02".into(), "".into()],
                ],
                s.into(),
            )
        };
        assert_eq!(f("WITH unit AS (SELECT id, AVG(v) AS a FROM cohort WHERE v IS NOT NULL GROUP BY id) SELECT * FROM unit").unwrap()["rows"],json!([["01",15.0]]));
        for s in [
            "DELETE FROM cohort",
            "SELECT * FROM sqlite_master",
            "SELECT load_extension('x')",
            "SELECT 1;DROP TABLE cohort",
            "SELECT randomblob(1000)",
        ] {
            assert!(f(s).is_err())
        }
    }
}
