"""Integration test using real, local macOS speech, translation and ASR."""
import sys, subprocess as sp, json, base64, struct, io, time, wave, pathlib, tempfile, math, array
exe, out = sys.argv[1], pathlib.Path(sys.argv[2])
out.mkdir(parents=True,exist_ok=True)
origin="chrome-extension://okanldlpaipgoeekhkfllfmdcbiojjhl/"
assert sp.run([exe,"chrome-extension://invalid/"]).returncode == 1
pr=sp.Popen([exe,origin],stdin=sp.PIPE,stdout=sp.PIPE)
index=0
def call(op, **opts):
    global index
    index+=1
    start=time.monotonic()
    if op in ('render','status','listen'): opts.setdefault('target','tr')
    req=json.dumps(dict(id=index,op=op,**opts)).encode()
    pr.stdin.write(struct.pack('<I',len(req))+req)
    pr.stdin.flush()
    data=bytearray()
    while True:
        head=pr.stdout.read(4)
        assert len(head)==4, (head,pr.poll())
        n,=struct.unpack('<I',head)
        assert n<1048576
        r=json.loads(pr.stdout.read(n))
        assert r['id']==index
        if 'part' in r: data.extend(base64.b64decode(r.pop("part")))
        if not r.get("more"): break
    print(round(time.monotonic()-start,3),'s',str(r)[:280],flush=True)
    if data:
        with wave.open(io.BytesIO(data)) as w:
            if index==7: assert w.getnframes()/w.getframerate()>50
            assert w.getnchannels()==1 and w.getsampwidth()==2
            samples=array.array('h',w.readframes(w.getnframes()))
            assert max(samples)>100 and math.sqrt(sum(x*x for x in samples)/len(samples))>25
            print('WAV',w.getframerate(),'Hz',round(w.getnframes()/w.getframerate(),2),'s',flush=True)
        (out/f'{index}.wav').write_bytes(data)
    elif r['ok'] and op in ('render','listen'): assert r.get('silent')
    return r
try:
    state=call('status')
    assert state['ok'] and state['translate'] and state['voice']
    assert call('render',lang='en',text='Today, we are going to learn how sound travels through water.')['ok']
    assert call('render',lang='en',text='Do not turn off your computer until the installation is complete.')['ok']
    assert call('render',lang='tr',text='Merhaba. Bu ses, videoyla birlikte durur ve kaldığı yerden devam eder.',voice='com.apple.voice.enhanced.tr-TR.Cem')['ok']
    assert not call('render',lang='fr',text='test')['ok']
    assert not call('render',lang='en',text='x'*1601)['ok']
    assert call('render',lang='tr',text='Bu deneme, uzun metinlerde ses aktarımının sorunsuz çalıştığını kontrol ediyor. '*10)['ok']
    with tempfile.TemporaryDirectory() as td:
        f=td+'/test.aiff'
        sp.run(['say','-v','Samantha','-o',f,'The meeting starts at three, not at five.'],check=True)
        pcm=sp.check_output(['ffmpeg','-loglevel','error','-i',f,'-ar','16000','-ac','1','-f','s16le','-'])
        r=call('listen',pcm=base64.b64encode(pcm).decode())
        assert r['ok'] and 'meeting' in r['source'].lower() and 'not' in r['source'].lower()
    assert call('listen',pcm=base64.b64encode(bytes(64000)).decode()).get('silent')
    assert call('language',text='How does sound travel through water?')['english']
    assert not call('language',text='Bugün hava neden bu kadar güzel?')['english']
    profile=call('profile')
    catalog=call('catalog')
    manifest=json.loads((pathlib.Path(__file__).resolve().parents[1]/'Chrome/manifest.json').read_text())
    assert catalog['target']==profile['target'] and catalog['version']==manifest['version']
    available={item['id']:item for item in catalog['languages']}
    assert available['tr']['ready'] and len(available)==len(catalog['languages'])
    assert not call('render',target='../../invalid',lang='en',text='test')['ok']
    assert not call('render',target='es',lang='tr',text='test')['ok']
    if 'es' in available:
        spanish='La reunión empieza a las tres.'
        assert call('render',target='es',lang='es',text=spanish)['text']==spanish
        if available['es']['ready']:
            r=call('render',target='es',lang='en',text='The meeting starts at three.')
            assert r['ok'] and 'tres' in r['text'].lower(), r
            r=call('listen',target='es',pcm=base64.b64encode(pcm).decode())
            assert r['ok'] and 'meeting' in r['source'].lower() and r['text']!=r['source']
            r=call('render',target='tr',lang='en',text='The meeting starts at three.')
            assert r['ok'] and 'toplant' in r['text'].lower(), r
        else: print('Spanish translation pack unavailable. Tested direct Spanish captions.')
    assert call('profile')['target']==profile['target']
    print("PASS")
finally:
    pr.stdin.close()
    pr.wait(timeout=5)
