"""Integration test using real, local macOS speech, translation and ASR."""
import sys, subprocess as sp, json, base64, struct, io, time, wave, pathlib, tempfile, math, array, plistlib, shutil
exe, out = sys.argv[1], pathlib.Path(sys.argv[2])
out.mkdir(parents=True,exist_ok=True)
origin="chrome-extension://okanldlpaipgoeekhkfllfmdcbiojjhl/"
assert sp.run([exe,"chrome-extension://invalid/"]).returncode == 1
pr=sp.Popen([exe,origin],stdin=sp.PIPE,stdout=sp.PIPE)
index=0
ema='local.ema-lightning.tr'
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
            if r.get('voice')=='EMA Lightning':
                assert w.getframerate()==48000 and not r['fallback']
                assert w.getnframes()>=9600 and len(data)==44+w.getnframes()*2
                if len(opts.get('text',''))>400: assert len(data)>1_020_000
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
    longtext='Bu deneme, uzun metinlerde ses aktarımının sorunsuz çalıştığını kontrol ediyor. '*10
    assert call('render',lang='tr',text=longtext,voice='')['ok']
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
    info=plistlib.loads((pathlib.Path(__file__).resolve().parent.parent/'Mac/Info.plist').read_bytes())
    assert catalog['target']==profile['target'] and catalog['extensionVersion']==manifest['version']
    assert catalog['version']==info['CFBundleShortVersionString']
    assert call('status',voice=ema)['voice']=='EMA Lightning'
    assert call('render',lang='tr',text='Bugün, sesin suda nasıl ilerlediğini öğreneceğiz.',voice=ema)['voice']=='EMA Lightning'
    r=call('render',lang='en',text='The meeting starts at three.',voice=ema)
    assert r['voice']=='EMA Lightning' and 'toplant' in r['text'].lower()
    assert call('render',lang='tr',text="Saat 14:30'da 15 kişi geldi. Yüzde 5, %20 ve 2,5 milyon.",voice=ema)['voice']=='EMA Lightning'
    assert call('render',lang='tr',text=longtext,voice=ema)['voice']=='EMA Lightning'
    assert call('listen',pcm=base64.b64encode(pcm).decode(),voice=ema)['voice']=='EMA Lightning'
    assert call('render',lang='tr',text='Tekrar merhaba.',voice='')['voice']!='EMA Lightning'
    assert call('profile')['selection']==profile['selection']
    available={item['id']:item for item in catalog['languages']}
    assert available['tr']['ready'] and len(available)==len(catalog['languages'])
    assert not call('render',target='../../invalid',lang='en',text='test')['ok']
    assert not call('render',target='es',lang='tr',text='test')['ok']
    if 'es' in available:
        spanish='La reunión empieza a las tres.'
        assert call('render',target='es',lang='es',text=spanish,voice=ema)['voice']!='EMA Lightning'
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
    phrase='Bugün, sesin suda nasıl ilerlediğini öğreneceğiz.'
    def timed(seconds):
        spoken=call('render',lang='tr',text=phrase,voice=ema,seconds=seconds)
        assert spoken['voice']=='EMA Lightning' and spoken['text']==phrase
        file=out/f'{index}.wav'
        with wave.open(str(file)) as w:
            return w.getnframes()/w.getframerate(),file.read_bytes()
    raw,original=timed(5)
    fit,_=timed(2.12)
    assert .899*raw<=fit<raw and timed(.25)[0]==fit
    assert timed(-1)[1]==original and timed(200)[1]==original
    print('EMA duration:',raw,'→',fit,'seconds, natural render unchanged with no timing pressure')
finally:
    pr.stdin.close()
    pr.wait(timeout=5)

# An incomplete update must not make Chrome silent. Exercise the actual native
# executable without a model directory, outside the installed application.
with tempfile.TemporaryDirectory() as td:
    standalone=pathlib.Path(td)/'Helpers'/'DublajHost'
    standalone.parent.mkdir()
    shutil.copy2(exe,standalone)
    pr=sp.Popen([standalone,origin],stdin=sp.PIPE,stdout=sp.PIPE)
    try:
        r=call('status',voice=ema)
        assert r['ok'] and r['fallback'] and r['voice'] and r['voice']!='EMA Lightning'
        r=call('render',voice=ema,lang='tr',text='Ses denemesi.')
        assert r['ok'] and r['fallback'] and r['voice']!='EMA Lightning'
    finally:
        pr.stdin.close()
        pr.wait(timeout=5)
print("PASS")
