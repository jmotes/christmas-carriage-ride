# Local dev server: serves this folder and lets the bake page save into site/assets.
import http.server, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def end_headers(s): s.send_header('Cache-Control', 'no-store'); super().end_headers()
    def log_message(s, *a): pass
    def do_PUT(s):
        p = os.path.realpath(ROOT + s.path)
        if not p.startswith(os.path.realpath(ROOT + '/site/assets') + os.sep) or s.headers.get('Host') != 'localhost:8123': return s.send_error(403)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, 'wb') as f: f.write(s.rfile.read(int(s.headers['Content-Length'])))
        s.send_response(204); s.end_headers()
http.server.ThreadingHTTPServer(('127.0.0.1', 8123), H).serve_forever()
