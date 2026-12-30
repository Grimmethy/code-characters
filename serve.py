"""Serve the game: python serve.py [port] [address]. Browsers ask every time whether a file has changed, so nobody plays an old version."""
import functools
import http.server
import pathlib
import sys


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    address = sys.argv[2] if len(sys.argv) > 2 else '127.0.0.1'
    folder = pathlib.Path(__file__).resolve().parent / 'viewer'
    http.server.ThreadingHTTPServer((address, port), functools.partial(Handler, directory=str(folder))).serve_forever()
