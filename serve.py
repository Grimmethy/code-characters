"""Serve the game: python serve.py [port] [address]. Browsers ask every time whether a file has changed, so nobody plays an old version.

A character can belong to somebody. ~/.config/code-characters/owned.json says who may have which one: {"character": ["login"]}.
Who is asking comes from Tailscale Serve, which signs people in and puts their login in a header. Only a program on this computer can
write that header itself, so it is believed only when this server listens on this computer alone (127.0.0.1). Everybody else gets
neither the model nor the name.
"""
import functools
import http.server
import io
import ipaddress
import json
import os
import pathlib
import sys

OWNED = pathlib.Path.home() / '.config/code-characters/owned.json'


def owned(path=OWNED):
    """Character to logins. A file that cannot be read stops the server: better no game than somebody's character for everybody."""
    if not path.exists():
        return {}
    got = json.loads(path.read_text())
    return {str(name): {login.lower() for login in logins} for name, logins in got.items()}


class Handler(http.server.SimpleHTTPRequestHandler):
    owners = {}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def login(self):
        alone = ipaddress.ip_address(self.server.server_address[0]).is_loopback
        return self.headers.get('Tailscale-User-Login', '').lower() if alone else ''

    def may(self, name):
        return name not in self.owners or (bool(self.login()) and self.login() in self.owners[name])

    def send_head(self):
        path = pathlib.Path(os.path.realpath(self.translate_path(self.path)))
        if not all(self.may(name) for name in self.owners if path.name.lower().split('.')[0] == name.lower()):
            self.send_error(404)
            return None
        if path.name == 'index.json' and path.parent.name == 'models' and path.is_file():
            cast = [dict(c, mine=True) if c['file'] in self.owners else c for c in json.loads(path.read_text()) if self.may(c['file'])]
            body = json.dumps(cast).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            return io.BytesIO(body)
        return super().send_head()


def server(port, address, owners, folder=pathlib.Path(__file__).resolve().parent / 'viewer'):
    handler = type('Handler', (Handler,), {'owners': owners})
    return http.server.ThreadingHTTPServer((address, port), functools.partial(handler, directory=str(folder)))


if __name__ == '__main__':
    server(int(sys.argv[1]) if len(sys.argv) > 1 else 8000, sys.argv[2] if len(sys.argv) > 2 else '127.0.0.1', owned()).serve_forever()
