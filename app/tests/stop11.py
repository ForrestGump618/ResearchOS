"""Exercise real WebView2 Stop while a loopback stream is blocked."""
import http.server
import threading
import time

from native2 import sync_playwright, session, live, click

started, disconnected = threading.Event(), threading.Event()

class Local(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        self.rfile.read(int(self.headers["Content-Length"]))
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream')
        self.end_headers()
        self.wfile.write(b': ready\n\n')
        self.wfile.flush()
        started.set()
        self.connection.settimeout(10)
        try:
            if not self.connection.recv(1):
                disconnected.set()
        except ConnectionResetError:
            disconnected.set()
        except TimeoutError:
            pass

server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Local)
threading.Thread(target=server.serve_forever, daemon=True).start()
try:
    with sync_playwright() as pw:
        with session(pw) as p:
            p.set_default_timeout(6500)
            assert not live(p)
            click(p, '设置')
            click(p, '智能体')
            click(p, '模型与供应商')
            p.get_by_placeholder("连接名称").fill("等待测试")
            p.get_by_label("完整对话接口").fill(f"http://127.0.0.1:{server.server_port}/chat/completions")
            p.get_by_label("模型 ID", exact=True).fill("mock")
            p.get_by_label("API Key", exact=True).fill("local-test")
            click(p, '仅本次')
            p.get_by_text("仅在本次打开期间使用", exact=True).wait_for()
            p.keyboard.press("Escape")
            p.wait_for_timeout(400)
            click(p, '智能工作台')
            p.get_by_label("任务描述").fill("整理今天的计划")
            click(p, '发送')
            for _ in range(40):
                if started.wait(0.1):
                    break
                if p.locator('.preview10:visible').count():
                    click(p, '确认发送')
            assert started.is_set(), 'mock did not receive request'
            stop = p.locator(".running11 .stop71")
            stop.wait_for()
            t = time.monotonic()
            stop.click()
            stop.wait_for(state="hidden", timeout=2200)
            assert disconnected.wait(1.5), 'request remained open'
            assert not live(p)
            print("PASS cancelled pending stream and closed connection in", round(time.monotonic()-t, 3), "seconds, no writes")
finally:
    server.shutdown()
    server.server_close()
