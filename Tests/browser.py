"""Run self-contained playback assertions in Google Chrome for Testing (macOS).
The production extension never has access to localhost. A temporary build adds
a single fixture origin, an in-process test hook and a local result collector.
"""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse
import json, subprocess as sp, shutil, tempfile, threading, os, sys, secrets, time
root=Path(__file__).resolve().parent.parent
home=Path.home()
browser=next(iter(sorted((home/'Library/Caches/ms-playwright').glob('chromium-*/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),reverse=True)),None)
browser=os.environ.get('CHROME_FOR_TESTING',browser)
assert browser,'Set CHROME_FOR_TESTING to the Chrome for Testing executable.'
app=Path(os.environ.get('DUBLAJ_APP',root/'build/Dublaj.app')).resolve()
host=app/'Contents/Helpers/DublajHost'
assert host.is_file(),'Run build.sh first'
secret=secrets.token_hex(16)
outcome=[]
done=threading.Event()
captions=[
  'Welcome. Today, we will learn how sound travels through water.',
  'I have two questions about your project.',
  'Do not turn off the computer until the installation is complete.',
  'We will start the next meeting at three.',
  'Thank you for watching this video.'
]
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_POST(self):
        if self.path!='/'+secret: self.send_error(404);return
        msg=self.rfile.read(min(int(self.headers.get('Content-Length',0)),3000)).decode()
        print(msg,flush=True)
        self.send_response(200);self.end_headers()
        if msg.startswith(('PASS','FAIL')):
            outcome.append(msg);done.set()
    def do_GET(self):
        path=urlparse(self.path).path
        typ='text/html; charset=utf-8'
        if path=='/watch':
            data=(root/'Tests/fixture.html').read_bytes()
        elif path=='/sample.webm':
            data=movie
            typ='video/webm'
        elif path=='/api/timedtext':
            typ='application/json'
            lines=['Esta es una frase en español.']*len(captions) if 'lang=es-ES' in self.path else captions
            if 'v=testPartial' in self.path: lines=lines[:1]
            rows=[(i*5000,4900,line) for i,line in enumerate(lines)]
            if 'v=testRhythm' in self.path:
                rows=[
                    (0,2200,'Today, we are going to learn how sound travels through water.'),
                    (2200,2800,'Listen carefully.'),
                    (5000,1700,'Do not turn off your computer until the installation is complete.'),
                    (8600,2100,'The meeting starts at three, not at five.'),
                    (10700,3100,'I have two questions about your project.'),
                    (13800,3400,'Thank you for watching this video.')]
            data=json.dumps(dict(events=[dict(tStartMs=start,dDurationMs=duration,segs=[{'utf8':line}]) for start,duration,line in rows])).encode()
        else: self.send_error(404);return
        if self.headers.get('Range','').startswith('bytes=') and path=='/sample.webm':
            i=int(self.headers['Range'][6:].split('-')[0])
            self.send_response(206);self.send_header('Content-Range',f'bytes {i}-{len(data)-1}/{len(data)}')
            data=data[i:]
        else: self.send_response(200)
        self.send_header('Content-Type',typ)
        self.send_header('Accept-Ranges','bytes');self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)
with tempfile.TemporaryDirectory(prefix='dublaj-') as d:
    tmp=Path(d)
    profile=tmp/'profile'
    ext=tmp/'Chrome'
    aiff=tmp/'voice.aiff'
    sp.run(['say','-v','Samantha','-o',aiff,'The meeting starts at three, not at five.'],check=True)
    sp.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','color=c=teal:size=320x180:rate=10:duration=25','-stream_loop','-1','-i',aiff,'-t','25','-c:a','libopus','-c:v','libvpx','-deadline','realtime',tmp/'sample.webm'],check=True)
    movie=(tmp/'sample.webm').read_bytes()
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    origin='http://127.0.0.1:'+str(server.server_port)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    shutil.copytree(app/'Contents/Resources/Chrome',ext)
    manifest=json.loads((ext/'manifest.json').read_text())
    for script in manifest['content_scripts']+manifest['web_accessible_resources']: script['matches']=['http://127.0.0.1/*']
    (ext/'manifest.json').write_text(json.dumps(manifest))
    worker=ext/'worker.js'
    # Route test preferences to the fixture profile only. No real app settings change.
    worker.write_text(worker.read_text().replace("'https://www.youtube.com','https://m.youtube.com'",repr(origin))
        .replace('function native(q,send) {', """function native(q,send) {
  chrome.storage.local.get({testTarget:'tr',testVoice:'local.ema-lightning.tr'}).then(({testTarget,testVoice})=>{
    const msg=['status','profile'].includes(q.op)?{op:'status',target:testTarget}:q;
    testNative({...msg,voice:msg.target==='tr'?testVoice:''},send);
  });
}
function testNative(q,send) {"""))
    player=ext/'player.js'
    player.write_text(player.read_text().replace('  const routes=',"  globalThis.testApi={state:()=>active,setVideo:value=>setVideo(value)};\n  const routes=")+'\n'+(root/'Tests/playback.js').read_text().replace('REPORT_PATH',secret))
    reg={'name':'local.dublaj.mac','description':'Dublaj test','type':'stdio','path':str(host),'allowed_origins':['chrome-extension://okanldlpaipgoeekhkfllfmdcbiojjhl/']}
    cfg=profile/'NativeMessagingHosts/local.dublaj.mac.json'
    cfg.parent.mkdir(parents=True)
    cfg.write_text(json.dumps(reg))
    systemTest=home/'Library/Application Support/Google/ChromeForTesting/NativeMessagingHosts/local.dublaj.mac.json'
    systemTest.parent.mkdir(parents=True,exist_ok=True)
    backup=False
    if not systemTest.exists():
        with systemTest.open('x') as f: f.write(json.dumps(reg))
        backup=True
    try:
        args=[browser,'--user-data-dir='+str(profile),'--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-extensions-except='+str(ext),'--load-extension='+str(ext),'--autoplay-policy=no-user-gesture-required','--mute-audio',origin+'/watch?v=testEnglish']
        with (tmp/'browser.log').open('w') as log:
            proc=sp.Popen(args,stdout=log,stderr=log)
            try: done.wait(100)
            finally:
                proc.terminate()
                try: proc.wait(timeout=8)
                except sp.TimeoutExpired: proc.kill();proc.wait()
        if not outcome or not outcome[0].startswith('PASS'):
            print((tmp/'browser.log').read_text(errors='replace')[-1200:])
            raise RuntimeError('Playback self-test failed')
    finally:
        server.shutdown()
        if backup and systemTest.exists() and systemTest.read_text()==json.dumps(reg): systemTest.unlink()
