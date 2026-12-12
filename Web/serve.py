"""Serve Stitch Studio on loopback only."""
from argparse import ArgumentParser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import os
import re
from threading import BoundedSemaphore
from urllib.parse import parse_qs, urlsplit
from urllib.error import HTTPError

from yarn_gateway import Gateway, LookupError as YarnLookupError
import webbrowser


def local_settings(env_file, environ=None):
    settings = {}
    try:
        lines = env_file.read_text(encoding="utf-8-sig").splitlines()
    except FileNotFoundError:
        lines = []
    for index, line in enumerate(lines, start=1):
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        key, separator, value = line.partition("=")
        key, value = key.strip(), value.strip()
        if not separator or not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", key):
            raise ValueError(f"Invalid .env assignment on line {index}.")
        if value.startswith(('"', "'")):
            end = value.find(value[0], 1)
            trailing = value[end + 1:].strip() if end >= 0 else ""
            if end < 0 or (trailing and not trailing.startswith("#")):
                raise ValueError(f"Invalid .env quoted value on line {index}.")
            value = value[1:end]
        else:
            value = re.split(r"\s+#", value, maxsplit=1)[0].strip()
        settings[key] = value
    settings.update(os.environ if environ is None else environ)
    return settings


class StudioHandler(SimpleHTTPRequestHandler):
    ASSETS = {"/", "/index.html", "/studio.css", "/studio.js", "/domain.js", "/search.js",
              "/manifest.webmanifest", "/icon.png", "/sw.js"}
    API = "/api/yarn/"

    def __init__(self, *args, gateway, **kwargs):
        self.gateway = gateway
        super().__init__(*args, **kwargs)

    def valid_host(self):
        port = self.server.server_port
        return self.headers.get("Host") in {f"localhost:{port}", f"127.0.0.1:{port}"}

    def do_HEAD(self):
        if not self.valid_host() or urlsplit(self.path).path not in self.ASSETS:
            self.send_error(404)
            return
        super().do_HEAD()

    def do_GET(self):
        if not self.valid_host():
            self.send_error(403)
            return
        path = urlsplit(self.path)
        if not path.path.startswith(self.API):
            if path.path not in self.ASSETS:
                self.send_error(404)
                return
            super().do_GET()
            return
        if (self.headers.get("X-Stitch-Studio") != "yarn-v1" or
                self.headers.get("Sec-Fetch-Site") not in (None, "same-origin") or
                self.headers.get("Origin") not in (None, "http://" + self.headers.get("Host", ""))):
            self.json(403, {"error":"仅允许本机 Stitch Studio 请求。"})
            return
        if len(self.path) > 9500:
            self.json(400, {"error":"查询过长。"})
            return
        if not self.server.yarn_slots.acquire(blocking=False):
            self.json(429, {"error":"查询过多，请稍后重试。"})
            return
        try:
            query = parse_qs(path.query)
            if path.path == self.API + "status":
                self.json(200,self.gateway.status())
            elif path.path == self.API + "search":
                self.json(200,self.gateway.search(query.get("q",[""])[0]))
            elif path.path == self.API + "suggest":
                self.json(200,self.gateway.suggest(query.get("q",[""])[0]))
            elif path.path == self.API + "product":
                self.json(200,self.gateway.detail(query.get("id",[""])[0],ai=query.get("ai",["0"])[0]=="1"))
            elif path.path == self.API + "colorway-images":
                self.json(200,self.gateway.resolve_colorway_images(query.get("id",[""])[0]))
            else:
                self.json(404,{"error":"接口不存在。"})
        except YarnLookupError as error:
            self.json(400,{"error":str(error)})
        except HTTPError as error:
            self.json(429 if error.code == 429 else 502,{"error":"授权数据源返回 HTTP " + str(error.code) + "。"})
        except (OSError,ValueError,KeyError,TypeError):
            self.json(502,{"error":"授权数据源暂不可用。"})
        finally:
            self.server.yarn_slots.release()

    def log_request(self, code="-", size="-"):
        if self.path.startswith(self.API):
            self.log_message("%s %s %s", self.command, urlsplit(self.path).path, code)
        else:
            super().log_request(code,size)

    def json(self, code, payload):
        data = json.dumps(payload,ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type","application/json; charset=utf-8")
        self.send_header("Content-Length",str(len(data)))
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError,ConnectionResetError):
            pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def list_directory(self, path):
        self.send_error(404, "Page not found")
        return None


def main():
    parser = ArgumentParser(description="Run Stitch Studio on this computer.")
    parser.add_argument("--port", type=int, default=3000)
    parser.add_argument("--open", action="store_true", help="Open the browser after starting.")
    args = parser.parse_args()
    web_root = Path(__file__).resolve().parent
    try:
        gateway = Gateway(local_settings(web_root / ".env"))
    except (YarnLookupError,OSError,ValueError) as error:
        parser.error("Yarn source configuration: " + str(error))
    handler = partial(StudioHandler, directory=web_root, gateway=gateway)
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        server.yarn_slots = BoundedSemaphore(4)
        url = f"http://localhost:{server.server_port}/"
        print(f"Stitch Studio: {url}", flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
