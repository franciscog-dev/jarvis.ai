from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
root=Path(__file__).resolve().parent.parent/'public'
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(root),**kwargs)
    def do_GET(self):
        path=urlsplit(self.path).path
        if path=='/':self.path='/landing.html'
        elif path in ('/app','/app/'):self.path='/index.html'
        return super().do_GET()
ThreadingHTTPServer(('127.0.0.1',5173),Handler).serve_forever()
