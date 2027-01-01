"""Serve the game: python serve.py [port] [address]. Browsers ask every time whether a file has changed, so nobody plays an old version.

A character can belong to somebody. ~/.config/code-characters/owned.json says who may have which one: {"character": ["login"]}.
Who is asking comes from Tailscale Serve, which signs people in and puts their login in a header. Only a program on this computer can
write that header itself, so it is believed only when this server listens on this computer alone (127.0.0.1). Everybody else gets
neither the model nor the name.

The page and its code are one set: a browser that mixes a new file with an old saved one breaks. So the page points at v/<number>/, where
the number changes with the code, and every file of a new version has an address nobody has saved.
"""
import functools
import hashlib
import html
import http.server
import io
import ipaddress
import json
import os
import pathlib
import re
import sys
import urllib.parse

OWNED = pathlib.Path.home() / '.config/code-characters/owned.json'


def owned(path=OWNED):
    """Character to logins. A file that cannot be read stops the server: better no game than somebody's character for everybody."""
    got = json.loads(path.read_text())
    if not isinstance(got, dict) or not all(isinstance(v, list) and all(isinstance(x, str) for x in v) for v in got.values()):
        raise ValueError(f'{path} must map each character to a list of logins')
    return {name.lower(): {login.lower() for login in logins} for name, logins in got.items()}


def version(folder):
    """A short number for the page's code as it is now."""
    h = hashlib.sha256()
    for f in sorted(p for p in pathlib.Path(folder).iterdir() if p.suffix in ('.js', '.mjs', '.css', '.wasm', '.html')):
        h.update(f.name.encode() + b'\0' + f.read_bytes())
    return h.hexdigest()[:10]


class Handler(http.server.SimpleHTTPRequestHandler):
    owners = {}

    def translate_path(self, path):
        return super().translate_path(re.sub(r'^/+v/[0-9a-f]{10}/', '/', path))

    def give(self, body, kind):
        self.send_response(200)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        return io.BytesIO(body)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def login(self):
        try:
            alone = ipaddress.ip_address(self.server.server_address[0]).is_loopback
        except ValueError:
            alone = False
        return self.headers.get('Tailscale-User-Login', '').lower() if alone else ''

    def may(self, name):
        key = name.lower()
        return key not in self.owners or (bool(self.login()) and self.login() in self.owners[key])

    def hidden(self, filename):
        """True for a file or folder name that is, or starts with, a character this viewer may not see."""
        n = filename.lower()
        return any((n == k or n.startswith(k + '.')) and not self.may(k) for k in self.owners)

    def list_directory(self, path):
        try:
            names = os.listdir(path)
        except OSError:
            self.send_error(404, 'No permission to list directory')
            return None
        shown = [n for n in names if not self.hidden(n) and not self.hidden(os.path.basename(os.path.realpath(os.path.join(path, n))))]
        rows = []
        for n in sorted(shown, key=str.lower):
            slash = '/' if os.path.isdir(os.path.join(path, n)) else ''
            rows.append('<li><a href="' + html.escape(urllib.parse.quote(n) + slash) + '">' + html.escape(n + slash) + '</a></li>')
        title = 'Directory listing'
        page = '<!DOCTYPE HTML><html lang="en"><head><meta charset="utf-8"><title>' + title + '</title></head><body><h1>' + title + '</h1><hr><ul>' + ''.join(rows) + '</ul><hr></body></html>\n'
        return self.give(page.encode(), 'text/html; charset=utf-8')

    def send_head(self):
        raw = pathlib.Path(self.translate_path(self.path))
        path = pathlib.Path(os.path.realpath(raw))
        root = pathlib.Path(os.path.realpath(self.directory))
        parts = path.relative_to(root).parts if path.is_relative_to(root) else (path.name,)
        if any(self.hidden(part) for part in parts):
            self.send_error(404)
            return None
        if path.name == 'index.json' and path.parent.name == 'models' and path.is_file():
            cast = [dict(c, mine=True) if c['file'].lower() in self.owners else c for c in json.loads(path.read_text()) if self.may(c['file'])]
            return self.give(json.dumps(cast).encode(), 'application/json')
        if path == pathlib.Path(os.path.realpath(self.directory)) and self.path.split('?')[0].endswith('/'):
            path = path / 'index.html'
        if path.name == 'index.html' and path.is_file():
            page = re.sub(r'(src|href)="(viewer\.(?:js|css))[^"]*"', rf'\1="v/{version(path.parent)}/\2"', path.read_text())
            return self.give(page.encode(), 'text/html; charset=utf-8')
        return super().send_head()


def server(port, address, owners, folder=pathlib.Path(__file__).resolve().parent / 'viewer'):
    owners = {name.lower(): {login.lower() for login in logins} for name, logins in owners.items()}
    handler = type('Handler', (Handler,), {'owners': owners})
    return http.server.ThreadingHTTPServer((address, port), functools.partial(handler, directory=str(folder)))


if __name__ == '__main__':
    server(int(sys.argv[1]) if len(sys.argv) > 1 else 8000, sys.argv[2] if len(sys.argv) > 2 else '127.0.0.1', owned()).serve_forever()
