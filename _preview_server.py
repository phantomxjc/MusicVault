# -*- coding: utf-8 -*-
import http.server, socketserver, urllib.request, os
WEB=os.path.join(os.path.dirname(os.path.abspath(__file__)),'web')
API='http://100.66.1.3:23330'
class H(http.server.BaseHTTPRequestHandler):
    def _proxy(self):
        url=API+self.path
        try:
            body=None
            if self.command=='POST':
                ln=int(self.headers.get('Content-Length','0'));body=self.rfile.read(ln)
            req=urllib.request.Request(url,data=body,method=self.command,
                headers={'Content-Type':self.headers.get('Content-Type','application/json')})
            with urllib.request.urlopen(req,timeout=30) as r:
                data=r.read();code=r.status;ct=r.headers.get('Content-Type','application/json')
            self.send_response(code);self.send_header('Content-Type',ct)
            self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
        except Exception as e:
            d=str(e).encode();self.send_response(502);self.send_header('Content-Length',str(len(d)));self.end_headers();self.wfile.write(d)
    def do_GET(self):
        if self.path.startswith('/api/'):return self._proxy()
        p=self.path.split('?')[0]
        if p=='/':p='/index.html'
        fp=os.path.join(WEB,p.lstrip('/'))
        if not os.path.isfile(fp):fp=os.path.join(WEB,'index.html')
        with open(fp,'rb') as f:data=f.read()
        ct='text/html; charset=utf-8'
        if fp.endswith('.js'):ct='application/javascript; charset=utf-8'
        elif fp.endswith('.css'):ct='text/css; charset=utf-8'
        elif 'webmanifest' in fp:ct='application/manifest+json'
        elif fp.endswith('.png'):ct='image/png'
        self.send_response(200);self.send_header('Content-Type',ct)
        self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
    def do_POST(self):
        if self.path.startswith('/api/'):return self._proxy()
        self.send_response(404);self.end_headers()
    def log_message(self,*a):pass
class S(socketserver.ThreadingTCPServer):
    allow_reuse_address=True;daemon_threads=True
S(('127.0.0.1',8098),H).serve_forever()
