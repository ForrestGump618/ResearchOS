#[tauri::command]
pub async fn read_citation_image(data: String) -> Result<String, String> {
    #[cfg(any(windows, target_os = "macos"))]
    {
        use base64::{engine::general_purpose::STANDARD, Engine};
        if data.len() > 12 * 1024 * 1024 {
            return Err("请裁剪截图后再试".into());
        }
        tauri::async_runtime::spawn_blocking(move || {
            let raw = STANDARD.decode(data).map_err(|_| "截图数据不完整")?;
            if !raw.starts_with(b"\x89PNG\r\n\x1a\n") && !raw.starts_with(&[255, 216, 255]) {
                return Err("请选择 PNG 或 JPEG 截图".into());
            }
            #[cfg(target_os = "macos")]
            let text = recognize_mac(&raw)?;
            #[cfg(windows)]
            let text = recognize(&raw).map_err(|_| "请检查 Windows 文字识别语言或更换截图")?;
            if text.trim().is_empty() {
                return Err("未识别到文字，请使用更清晰的截图".into());
            }
            Ok(text)
        })
        .await
        .map_err(|_| "文字识别中断".to_string())?
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        let _ = data;
        Err("请粘贴图片中的标题或 DOI".into())
    }
}

#[cfg(windows)]
fn recognize(bytes: &[u8]) -> windows::core::Result<String> {
    use windows::{
        Graphics::Imaging::{BitmapAlphaMode, BitmapDecoder, BitmapPixelFormat},
        Media::Ocr::OcrEngine,
        Storage::Streams::{DataWriter, InMemoryRandomAccessStream},
    };
    let stream = InMemoryRandomAccessStream::new()?;
    let writer = DataWriter::new()?;
    writer.WriteBytes(bytes)?;
    stream.WriteAsync(&writer.DetachBuffer()?)?.join()?;
    stream.Seek(0)?;
    let decoder = BitmapDecoder::CreateAsync(&stream)?.join()?;
    let max = OcrEngine::MaxImageDimension()?.min(4096);
    if decoder.PixelWidth()? > max || decoder.PixelHeight()? > max {
        return Ok(String::new());
    }
    let image = decoder
        .GetSoftwareBitmapConvertedAsync(BitmapPixelFormat::Bgra8, BitmapAlphaMode::Premultiplied)?
        .join()?;
    let engine = OcrEngine::TryCreateFromUserProfileLanguages()?;
    let result = engine.RecognizeAsync(&image)?.join()?.Text()?.to_string();
    // Chinese language packs may break Latin words or use a full-width decimal point.
    // Prefer the English pack for Latin citations, keeping CJK titles in the primary language.
    if result
        .chars()
        .any(|c| ('\u{3400}'..='\u{9fff}').contains(&c))
    {
        return Ok(result);
    }
    if let Ok(language) = windows::Globalization::Language::CreateLanguage(&"en-US".into()) {
        if let Ok(english) = OcrEngine::TryCreateFromLanguage(&language) {
            if let Ok(secondary) = english
                .RecognizeAsync(&image)
                .and_then(|op| op.join())
                .and_then(|r| r.Text())
            {
                if !secondary.is_empty() {
                    return Ok(secondary.to_string());
                }
            }
        }
    }
    Ok(result)
}

// Vision works locally. Only immutable source goes to osascript, never a path or user text.
// The image is passed as a byte stream, not an argument or a temporary file.
#[cfg(target_os = "macos")]
fn recognize_mac(bytes: &[u8]) -> Result<String, String> {
    use std::io::{Read, Write};
    use std::process::{Command, Stdio};
    use std::time::{Duration, Instant};
    const FAILURE: &str = "图片识别未完成，请裁剪截图或粘贴题名";
    const SCRIPT: &str = r#"
        ObjC.import('Foundation');
        ObjC.import('Vision');
        function run() {
            const data = $.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile;
            const request = $.VNRecognizeTextRequest.alloc.init;
            request.recognitionLevel = 0;
            request.usesLanguageCorrection = false;
            const handler = $.VNImageRequestHandler.alloc.initWithDataOptions(data, $({}));
            if (!handler.performRequestsError($([request]), null)) return '';
            const found = request.results;
            const lines = [];
            for (let i = 0; i < found.count && i < 80; i++) {
                const options = found.objectAtIndex(i).topCandidates(1);
                if (options.count) lines.push(ObjC.unwrap(options.firstObject.string));
            }
            return lines.join(' ').slice(0, 3500);
        }
    "#;
    let mut child = Command::new("/usr/bin/osascript")
        .args(["-l", "JavaScript", "-e", SCRIPT])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| FAILURE)?;
    let mut stdin = child.stdin.take().ok_or(FAILURE)?;
    let mut stdout = child.stdout.take().ok_or(FAILURE)?;
    let input = bytes.to_vec();
    let writer = std::thread::spawn(move || stdin.write_all(&input));
    let reader = std::thread::spawn(move || {
        let mut result = String::new();
        stdout.read_to_string(&mut result).map(|_| result)
    });
    let started = Instant::now();
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if started.elapsed() < Duration::from_secs(30) => {
                std::thread::sleep(Duration::from_millis(50))
            }
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(FAILURE.into());
            }
        }
    };
    if !status.success() {
        return Err(FAILURE.into());
    }
    writer.join().map_err(|_| FAILURE)?.map_err(|_| FAILURE)?;
    reader
        .join()
        .map_err(|_| FAILURE)?
        .map_err(|_| FAILURE.into())
}
