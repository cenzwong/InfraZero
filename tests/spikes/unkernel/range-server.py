from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os, re
os.chdir('/private/tmp/infrazero-unkernel-spike')
class Handler(SimpleHTTPRequestHandler):
 def do_GET(self):
  r=self.headers.get('Range')
  if r and self.path == '/alpine.erofs':
   size=os.path.getsize('alpine.erofs'); m=re.fullmatch(r'bytes=(\d+)-(\d*)',r)
   if not m: self.send_error(416); return
   start=int(m[1]); end=min(int(m[2]) if m[2] else size-1,size-1)
   self.send_response(206); self.send_header('Content-Type','application/octet-stream'); self.send_header('Content-Range',f'bytes {start}-{end}/{size}'); self.send_header('Accept-Ranges','bytes'); self.send_header('Content-Length',str(end-start+1)); self.end_headers()
   with open('alpine.erofs','rb') as f: f.seek(start); self.wfile.write(f.read(end-start+1))
  else: super().do_GET()
ThreadingHTTPServer(('127.0.0.1',18770),Handler).serve_forever()
