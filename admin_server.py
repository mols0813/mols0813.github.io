#!/usr/bin/env python3
"""Jade Wu 个人站的本地内容编辑与发布服务。"""

import json
import os
import re
import subprocess
import sys
import threading
import time
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent
HOST = "127.0.0.1"
PORT = 8123
MAX_BODY = 5 * 1024 * 1024
PUBLISH_LOCK = threading.Lock()
EDITABLE_FILES = {
    "posts/posts.json",
    "data/projects.json",
    "data/knowledge.json",
    "data/tools.json",
    "links.html",
    "tools.html",
}
POST_FILE = re.compile(r"posts/[A-Za-z0-9][A-Za-z0-9_-]*\.md\Z")


def run_git(args, timeout=180):
    """只执行代码内固定的 Git 参数，不经过 shell。"""
    result = subprocess.run(
        ["git"] + args,
        cwd=str(ROOT),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
    )
    output = "\n".join(x.strip() for x in (result.stdout, result.stderr) if x.strip())
    return result.returncode, output


def git_status():
    code, branch_output = run_git(["branch", "--show-current"])
    if code != 0:
        raise RuntimeError(branch_output or "无法读取当前分支")
    code, changes_output = run_git(["status", "--porcelain"])
    if code != 0:
        raise RuntimeError(changes_output or "无法读取改动状态")
    changes = [line for line in changes_output.splitlines() if line.strip()]
    return {
        "ok": True,
        "branch": branch_output.strip() or "HEAD",
        "changes": changes,
        "changeCount": len(changes),
    }


def ahead_count():
    code, output = run_git(["rev-list", "--count", "@{upstream}..HEAD"])
    return int(output.strip()) if code == 0 and output.strip().isdigit() else 0


def publish(message):
    """提交所有已保存改动并推送；推送失败后的重试也会继续推送已有提交。"""
    steps = []

    def git(args):
        code, output = run_git(args)
        if output:
            steps.append("$ git " + " ".join(args) + "\n" + output)
        if code != 0:
            raise RuntimeError(output or ("git " + args[0] + " 执行失败"))
        return output

    git(["add", "-A"])
    code, output = run_git(["diff", "--cached", "--quiet"])
    if code not in (0, 1):
        raise RuntimeError(output or "无法检查待提交改动")

    committed = False
    if code == 1:
        git(["commit", "-m", message])
        committed = True
    elif ahead_count() == 0:
        return {
            "ok": True,
            "published": False,
            "message": "没有检测到已保存的改动，无需发布。",
            "log": "",
        }

    try:
        push_output = git(["push"])
    except RuntimeError as exc:
        return {
            "ok": False,
            "committed": committed,
            "message": ("本地提交已完成，但推送失败。" if committed else "推送失败。") + str(exc),
            "log": "\n\n".join(steps),
        }

    return {
        "ok": True,
        "published": True,
        "committed": committed,
        "message": "发布成功，GitHub Pages 通常会在 1～2 分钟后更新。",
        "log": "\n\n".join(steps) or push_output,
    }


class AdminHandler(SimpleHTTPRequestHandler):
    """静态站点与受限的内容管理 API。"""

    server_version = "JadeAdmin/1.0"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        if self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/status":
            try:
                self.send_json(git_status())
            except (RuntimeError, OSError, subprocess.SubprocessError) as exc:
                self.send_json({"ok": False, "message": str(exc)}, 500)
            return
        if parsed.path == "/api/file":
            path = parse_qs(parsed.query).get("path", [""])[0]
            if not self.valid_file(path, False):
                self.send_json({"ok": False, "message": "不允许读取这个文件"}, 403)
                return
            try:
                content = self.target(path).read_text(encoding="utf-8")
                self.send_json({"ok": True, "path": path, "content": content})
            except (OSError, UnicodeError) as exc:
                self.send_json({"ok": False, "message": str(exc)}, 404)
            return
        if parsed.path.startswith("/api/"):
            self.send_json({"ok": False, "message": "接口不存在"}, 404)
            return
        super().do_GET()

    def do_PUT(self):
        if urlparse(self.path).path != "/api/file":
            self.send_json({"ok": False, "message": "接口不存在"}, 404)
            return
        data = self.read_json()
        if data is None:
            return
        path = data.get("path", "")
        content = data.get("content")
        if not self.valid_file(path, False) or not isinstance(content, str):
            self.send_json({"ok": False, "message": "文件路径或内容不合法"}, 400)
            return
        target = self.target(path)
        temporary = target.with_name(target.name + ".admin-tmp")
        try:
            with temporary.open("w", encoding="utf-8", newline="") as handle:
                handle.write(content)
            os.replace(str(temporary), str(target))
            self.send_json({"ok": True, "path": path})
        except OSError as exc:
            try:
                temporary.unlink()
            except OSError:
                pass
            self.send_json({"ok": False, "message": str(exc)}, 500)

    def do_DELETE(self):
        parsed = urlparse(self.path)
        if parsed.path != "/api/file":
            self.send_json({"ok": False, "message": "接口不存在"}, 404)
            return
        path = parse_qs(parsed.query).get("path", [""])[0]
        if not POST_FILE.fullmatch(path):
            self.send_json({"ok": False, "message": "只允许删除文章 Markdown 文件"}, 403)
            return
        try:
            self.target(path).unlink()
            self.send_json({"ok": True, "path": path})
        except OSError as exc:
            self.send_json({"ok": False, "message": str(exc)}, 500)

    def do_POST(self):
        if urlparse(self.path).path != "/api/publish":
            self.send_json({"ok": False, "message": "接口不存在"}, 404)
            return
        data = self.read_json()
        if data is None:
            return
        message = str(data.get("message", "")).strip() or "更新站点内容"
        if len(message) > 200 or "\n" in message or "\r" in message:
            self.send_json({"ok": False, "message": "更新说明需为不超过 200 字的单行文本"}, 400)
            return
        if not PUBLISH_LOCK.acquire(blocking=False):
            self.send_json({"ok": False, "message": "正在发布，请稍候"}, 409)
            return
        try:
            result = publish(message)
            self.send_json(result, 200 if result.get("ok") else 500)
        except (RuntimeError, OSError, subprocess.SubprocessError) as exc:
            self.send_json({"ok": False, "message": str(exc), "log": ""}, 500)
        finally:
            PUBLISH_LOCK.release()

    @staticmethod
    def valid_file(path, deleting):
        if deleting:
            return bool(POST_FILE.fullmatch(path))
        return path in EDITABLE_FILES or bool(POST_FILE.fullmatch(path))

    @staticmethod
    def target(path):
        return ROOT.joinpath(*path.split("/"))

    def read_json(self):
        content_type = self.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
        if content_type != "application/json":
            self.send_json({"ok": False, "message": "请求必须使用 application/json"}, 415)
            return None
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > MAX_BODY:
                raise ValueError("请求体为空或过大")
            data = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(data, dict):
                raise ValueError("请求体必须是对象")
            return data
        except (ValueError, UnicodeError, json.JSONDecodeError) as exc:
            self.send_json({"ok": False, "message": "请求格式错误：" + str(exc)}, 400)
            return None

    def send_json(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        sys.stderr.write("[内容管理] " + (fmt % args) + "\n")


def port_owners(port):
    """返回占用指定端口的进程 PID 列表（Windows）。"""
    pids = []
    try:
        out = subprocess.run(
            ["netstat", "-ano", "-p", "tcp"],
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            text=True, encoding="utf-8", errors="replace", timeout=15,
        ).stdout
    except (OSError, subprocess.SubprocessError):
        return pids
    for line in out.splitlines():
        parts = line.split()
        if len(parts) < 5 or parts[0].upper() != "TCP":
            continue
        local = parts[1]
        if not local.endswith(":" + str(port)):
            continue
        if parts[3].upper() != "LISTENING":
            continue
        try:
            pids.append(int(parts[4]))
        except ValueError:
            continue
    return pids


def process_command_line(pid):
    """取进程命令行；优先 wmic，失败则用 PowerShell。"""
    try:
        out = subprocess.run(
            ["wmic", "process", "where", f"ProcessId={pid}", "get", "CommandLine"],
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            text=True, encoding="utf-8", errors="replace", timeout=15,
        ).stdout
        if out and "admin_server" in out:
            return out
    except (OSError, subprocess.SubprocessError):
        pass
    try:
        out = subprocess.run(
            ["powershell", "-NoProfile", "-Command",
             f"(Get-CimInstance Win32_Process -Filter \"ProcessId={pid}\").CommandLine"],
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            text=True, encoding="utf-8", errors="replace", timeout=25,
        ).stdout
        return out or ""
    except (OSError, subprocess.SubprocessError):
        return ""


def kill_stale_servers(port):
    """结束占用端口的旧版内容管理服务（只杀 python 的 admin_server.py）。"""
    killed = []
    for pid in port_owners(port):
        if pid == os.getpid():
            continue
        if "admin_server" not in process_command_line(pid):
            continue  # 不是内容管理服务，不动它
        try:
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(pid)],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=20)
            killed.append(pid)
        except (OSError, subprocess.SubprocessError):
            continue
    return killed


def create_server(host, port, tries=12):
    """绑定端口；优先用标准端口，被占用时提示并改用备用端口。"""
    last = None
    for attempt in range(tries):
        candidate = port + attempt
        try:
            server = ThreadingHTTPServer((host, candidate), AdminHandler)
            # Windows 允许 SO_REUSEADDR：即使端口已被别的进程监听，也可能绑定成功。
            # 这里探测一下端口是否真由本进程独享，避免请求落到旧服务上。
            if attempt == 0 and not port_is_free(candidate):
                server.server_close()
                print(f"注意：端口 {candidate} 已被另一个服务占用（可能是之前打开的编辑台）。")
                print("请关闭那个窗口后重新运行本脚本；否则功能会异常。")
                last = OSError(f"port {candidate} in use")
                continue
            return server, candidate
        except OSError as exc:
            last = exc
            continue
    raise SystemExit(f"端口 {port}~{port + tries - 1} 都被占用，无法启动：{last}")


def port_is_free(port):
    """探测端口是否真的空闲（用一次真实连接判断）。"""
    import socket
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.4)
        try:
            s.connect((HOST, port))
        except OSError:
            return True
    return False


def main():
    server, actual_port = create_server(HOST, PORT)
    url = "http://{}:{}/admin.html".format(HOST, actual_port)
    print("内容管理已启动：" + url)
    print("编辑、保存和发布都在网页内完成；关闭本窗口即可停止服务。")
    if actual_port != PORT:
        print(f"注意：端口 {PORT} 被其它程序占用，已自动改用 {actual_port}。")
        print("如果页面功能异常，请关闭之前的服务窗口后重新运行本脚本。")
    if "--no-browser" not in sys.argv:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
