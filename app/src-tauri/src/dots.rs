use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{
    menu::MenuBuilder, tray::TrayIconBuilder, AppHandle, Emitter, Manager, WebviewUrl,
    WebviewWindowBuilder,
};

#[derive(Default)]
pub struct Clock {
    enabled: AtomicBool,
    pending: Mutex<Vec<i64>>,
    namespace: String,
}

fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64
}

fn reveal(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

pub fn close(win: &tauri::Window, event: &tauri::WindowEvent) {
    if win.label() != "main" {
        return;
    }
    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
        if win.state::<Clock>().enabled.load(Ordering::SeqCst) && win.hide().is_ok() {
            api.prevent_close()
        }
    }
}

fn tray(app: &AppHandle) -> tauri::Result<()> {
    if app.tray_by_id("dots").is_some() {
        return Ok(());
    }
    let menu = MenuBuilder::new(app)
        .text("dots-open", "打开 Research OS")
        .text("dots-inbox", "查看跟进")
        .separator()
        .text("dots-exit", "退出 Research OS")
        .build()?;
    let mut icon = TrayIconBuilder::with_id("dots")
        .menu(&menu)
        .tooltip("Research OS · Milo");
    if let Some(image) = app.default_window_icon() {
        icon = icon.icon(image.clone())
    }
    icon.on_menu_event(|app, event| match event.id().as_ref() {
        "dots-open" => reveal(app),
        "dots-inbox" => {
            reveal(app);
            let _ = app.emit_to("main", "dots-inbox", ());
        }
        "dots-exit" => app.exit(0),
        _ => {}
    })
    .build(app)?;
    Ok(())
}

fn take_due(queue: &mut Vec<i64>, stamp: i64) -> bool {
    let n = queue.partition_point(|t| *t <= stamp);
    let due = n > 0 && stamp - queue[n - 1] < 86400;
    queue.drain(..n);
    due
}

pub fn start(app: &AppHandle, config: &std::path::Path) {
    let hash = crate::fsutil::digest(config.to_string_lossy().as_bytes());
    app.manage(Clock {
        namespace: format!("ros{}", &hash[..8]),
        ..Default::default()
    });
    let app = app.clone();
    std::thread::spawn(move || {
        let mut last = 0;
        loop {
            std::thread::sleep(Duration::from_secs(5));
            let clock = app.state::<Clock>();
            if !clock.enabled.load(Ordering::SeqCst) {
                continue;
            }
            let stamp = now();
            if stamp - last >= 60 || stamp < last {
                last = stamp;
                let _ = app.emit_to("main", "dots-tick", ());
            }
            let due = clock
                .pending
                .lock()
                .map(|mut q| take_due(&mut q, stamp))
                .unwrap_or(false);
            if !due {
                continue;
            }
            let _ = app.emit_to("main", "dots-tick", ());
            if app
                .get_webview_window("main")
                .is_some_and(|w| w.is_focused().unwrap_or(false))
            {
                continue;
            }
            if let Some(w) = app.get_webview_window("dots-notice") {
                let _ = w.show();
                continue;
            }
            let _ = WebviewWindowBuilder::new(
                &app,
                "dots-notice",
                WebviewUrl::App("index.html".into()),
            )
            .initialization_script("window.__dotsNotice=true")
            .title("Research OS · 提醒")
            .inner_size(338., 118.)
            .decorations(false)
            .always_on_top(true)
            .focused(false)
            .resizable(false)
            .skip_taskbar(true)
            .build();
        }
    });
}

#[tauri::command]
pub fn dots_notice(window: tauri::WebviewWindow, open: bool) -> Result<(), String> {
    if window.label() != "dots-notice" {
        return Err("窗口已关闭".into());
    }
    if open {
        reveal(window.app_handle());
        let _ = window.emit_to("main", "dots-inbox", ());
    }
    window.destroy().map_err(|e| e.to_string())
}

#[derive(serde::Serialize)]
pub struct Receipt {
    enabled: bool,
    queued: usize,
    system: usize,
}

#[tauri::command]
pub async fn dots_clock(
    window: tauri::WebviewWindow,
    workspace_id: String,
    enabled: bool,
    times: Vec<i64>,
) -> Result<Receipt, String> {
    if window.label() != "main" || times.len() > 512 {
        return Err("请在主窗口设置提醒".into());
    }
    let app = window.app_handle().clone();
    app.state::<crate::Session>()
        .run(move |p| {
            p.current(Some(&workspace_id))?;
            Ok(())
        })
        .await?;
    let clock = app.state::<Clock>();
    if enabled {
        tray(&app).map_err(|_| "系统托盘不可用，提醒限于应用内")?;
    }
    clock.enabled.store(enabled, Ordering::SeqCst);
    if !enabled && app.remove_tray_by_id("dots").is_some() {
        reveal(&app)
    }
    let time = now();
    let mut queue = if enabled { times } else { vec![] };
    queue.retain(|t| *t > time && *t < time + 366 * 86400);
    queue.sort_unstable();
    queue.dedup();
    let queued = queue.len();
    let ns = clock.namespace.clone();
    let registered = tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<Clock>();
        let mut pending = state.pending.lock().map_err(|_| "提醒服务忙")?;
        let plan = register(&ns, &queue).unwrap_or_default();
        *pending = queue.into_iter().filter(|t| !plan.contains(t)).collect();
        Ok::<_, String>(plan.len())
    })
    .await
    .map_err(|_| "提醒服务不可用")??;
    Ok(Receipt {
        enabled,
        queued,
        system: registered,
    })
}

// System reminders contain no project names, document text, or credentials.
#[cfg(windows)]
fn register(prefix: &str, times: &[i64]) -> windows::core::Result<Vec<i64>> {
    use windows::{
        core::HSTRING,
        Data::Xml::Dom::XmlDocument,
        Foundation::DateTime,
        UI::Notifications::{ScheduledToastNotification, ToastNotificationManager},
    };
    let notifier = ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(
        "app.researchos.desktop",
    ))?;
    let list = notifier.GetScheduledToastNotifications()?;
    for i in 0..list.Size()? {
        let t = list.GetAt(i)?;
        if t.Id()?.to_string().starts_with(prefix) {
            notifier.RemoveFromSchedule(&t)?
        }
    }
    let mut ok = vec![];
    for (i, &time) in times.iter().take(64).enumerate() {
        let xml = XmlDocument::new()?;
        xml.LoadXml(&HSTRING::from("<toast><visual><binding template=\"ToastGeneric\"><text>Research OS</text><text>有事项需要跟进</text></binding></visual></toast>"))?;
        let t = ScheduledToastNotification::CreateScheduledToastNotification(
            &xml,
            DateTime {
                UniversalTime: (time + 11644473600) * 10000000,
            },
        )?;
        t.SetId(&HSTRING::from(format!("{prefix}{i:02}")))?;
        if notifier.AddToSchedule(&t).is_ok() {
            ok.push(time)
        }
    }
    let confirmed = notifier.GetScheduledToastNotifications()?;
    let mut actual = Vec::new();
    for i in 0..confirmed.Size()? {
        let id = confirmed.GetAt(i)?.Id()?.to_string();
        if let Some(time) = id
            .strip_prefix(prefix)
            .and_then(|j| j.parse::<usize>().ok())
            .and_then(|j| times.get(j))
        {
            if ok.contains(time) {
                actual.push(*time)
            }
        }
    }
    Ok(actual)
}

#[cfg(target_os = "macos")]
#[allow(deprecated)]
fn register(prefix: &str, times: &[i64]) -> Result<Vec<i64>, ()> {
    use objc2_foundation::{NSDate, NSString, NSUserNotification, NSUserNotificationCenter};
    let center = NSUserNotificationCenter::defaultUserNotificationCenter();
    let old = center.scheduledNotifications();
    for i in 0..old.count() {
        let n = old.objectAtIndex(i);
        if n.identifier()
            .is_some_and(|v| v.to_string().starts_with(prefix))
        {
            center.removeScheduledNotification(&n)
        }
    }
    for (i, &time) in times.iter().take(64).enumerate() {
        let n = NSUserNotification::new();
        n.setTitle(Some(&NSString::from_str("Research OS")));
        n.setInformativeText(Some(&NSString::from_str("有事项需要跟进")));
        n.setIdentifier(Some(&NSString::from_str(&format!("{prefix}{i:02}"))));
        n.setDeliveryDate(Some(&NSDate::dateWithTimeIntervalSince1970(time as f64)));
        center.scheduleNotification(&n);
    }
    let scheduled = center.scheduledNotifications();
    let mut ok = vec![];
    for i in 0..scheduled.count() {
        let n = scheduled.objectAtIndex(i);
        if let Some(id) = n.identifier() {
            if let Some(t) = id
                .to_string()
                .strip_prefix(prefix)
                .and_then(|s| s.parse::<usize>().ok())
                .and_then(|j| times.get(j))
            {
                ok.push(*t)
            }
        }
    }
    Ok(ok)
}
#[cfg(not(any(windows, target_os = "macos")))]
fn register(_: &str, _: &[i64]) -> Result<Vec<i64>, ()> {
    Ok(vec![])
}

#[test]
fn handles_sleep_once() {
    let mut q = vec![11, 12, 17];
    assert!(take_due(&mut q, 13));
    assert!(!take_due(&mut q, 13));
    assert_eq!(q, vec![17]);
    assert!(!take_due(&mut q, 100000));
    assert!(q.is_empty());
}
