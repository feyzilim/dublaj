(async () => {
  const report=body=>fetch('/REPORT_PATH',{method:'POST',body});
  const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
  const state=testApi.state;
  const until=async(fn,description,timeout=6500)=>{
    const start=Date.now();
    while(!fn()) {
      if(Date.now()-start>timeout || (state()?.state==='error' && description!=='Forced error')) throw Error(description+' · '+state()?.status);
      await sleep(40);
    }
  };
  const check=(condition,what)=>{if(!condition)throw Error(what);};
  const next=id=>document.dispatchEvent(new CustomEvent('fixture',{detail:id}));
  try {
    await until(()=>state()?.mode==='cues','EN recognition / native port / caption reading',12000);
    const a=state(), v=a.v, dub=a.player;
    const rate=async clip=>new DataView(await (await fetch(clip.url)).arrayBuffer()).getUint32(24,true);
    check(a.voice==='EMA Lightning' && await rate(a.cache.get(0))===48000,'Expected local EMA output');
    await report('EMA Lightning · 48 kHz native WAV OK');
    check(a.state!=='on','A paused video was marked as dubbed');
    await report('Ready · '+a.status+' · '+a.cache.get(0).text);
    check(!a.cache.get(0).text.includes('Welcome'),'No translation');
    await v.play();
    await until(()=>a.state==='on' && !dub.paused && dub.currentTime>.15,'Turkish playback');
    check(a.route && a.route.gain.gain.value===0,'Original audio not silenced');
    v.pause();await sleep(90);
    const t=dub.currentTime;
    await sleep(380);
    check(dub.paused && dub.currentTime===t && a.state!=='on','Pause drift');
    await v.play();
    await until(()=>dub.currentTime>t+.12,'Resume');
    await report('Pause / resume / original audio isolation OK');
    // Simulate seeking farther than the warm cache even on a short fixture.
    const target=a.cache.get(2);
    if (target) {URL.revokeObjectURL(target.url);a.cache.delete(2);}
    const actualRender=a.render.bind(a);
    a.render=async n=>{if(n===2) await sleep(350);return actualRender(n);};
    v.currentTime=10.65;
    await sleep(110);
    check(a.route.gain.gain.value===0,'Original leaked during cold seek');
    await until(()=>a.slot===2 && a.state==='on' && !dub.paused && dub.readyState>=2 && !dub.seeking,'Forward seek');
    check(Math.abs(dub.currentTime-(v.currentTime-10)*Math.max(1,dub.duration/4.915))<.18,
          'Audio drift · '+[v.currentTime,dub.currentTime,dub.duration].join(' / '));
    const speed=dub.playbackRate;
    v.playbackRate=1.5; await sleep(100);
    check(Math.abs(dub.playbackRate-1.5*speed)<.01,'Speed did not follow');
    v.volume=.37;await sleep(100);
    check(Math.abs(dub.volume-.37)<.02,'Volume');
    v.muted=true;await sleep(120);check(dub.volume===0 && a.state!=='on','Mute');v.muted=false;
    v.currentTime=.25;
    await until(()=>a.slot===0 && !dub.paused,'Backward seek');
    a.p.classList.add('ad-showing');await sleep(120);
    check(dub.paused && a.route.gain.gain.value===1,'Ad handover');
    a.p.classList.remove('ad-showing');
    await until(()=>!dub.paused,'Ad resume');
    await report('Forward / backward / speed / volume / mute / ads OK');
    v.pause();v.playbackRate=1;v.volume=1;
    v.currentTime=.1;
    const changeTarget=async id=>{
      await chrome.storage.local.set({testTarget:id,dubbing:{target:id}});
      await until(()=>state()?.target===id && state().mode==='cues','Switch to '+id,11000);
    };
    await changeTarget('es');
    const spanish=state();
    check(spanish.lang==='es' && spanish.cache.get(0)?.text==='Esta es una frase en español.','Spanish manual caption');
    check(!a.cache.size && dub.paused && v.paused,'Stale voice or unrequested resume');
    await v.play();
    await until(()=>!spanish.player.paused && spanish.player.currentTime>.12,'Spanish voice');
    v.pause();
    await changeTarget('tr');
    check(!spanish.cache.size && spanish.player.paused && state().lang==='en','Return to translated English');
    await report('Turkish → Spanish captions → Turkish on same video OK');
    const changeVoice=async id=>{
      const old=state();
      await chrome.storage.local.set({testVoice:id});
      window.dispatchEvent(new Event('focus'));
      await until(()=>state()?.selection===id && state().mode==='cues','Switch voice',11000);
      check(!old.cache.size && old.player.paused && v.paused,'Voice change left a stale queue');
    };
    await changeVoice('');
    check(state().voice!=='EMA Lightning' && state().cache.get(0),'Apple voice unavailable');
    await changeVoice('local.ema-lightning.tr');
    check(state().voice==='EMA Lightning' && await rate(state().cache.get(0))===48000,'EMA switch failed');
    await report('EMA → macOS → EMA on the same paused video OK');
    v.currentTime=0;
    next('testRhythm');
    await until(()=>state()?.id==='testRhythm' && state()?.mode==='cues' && state()?.cache.has(1) && !v.seeking,
      'Prepare crowded captions',12000);
    const rhythm=state(), marks=[],drifts=[],started=new Set(),finished=new Set();
    check(rhythm.cache.get(0).seconds<2.64,'EMA did not use the subtitle duration');
    rhythm.player.addEventListener('ended',()=>finished.add(rhythm.slot));
    await v.play();
    const deadline=performance.now()+22000;
    const speeds=[1,.75,1.5,2,1,1.25];
    while(v.currentTime<16.9 && performance.now()<deadline) {
      const i=rhythm.slot, a=rhythm.player;
      if (i>=0 && !a.paused && !a.seeking && a.readyState>=2 && a.currentTime>0 && rhythm.hasSignal()) {
        const w=rhythm.windows[i], elapsed=v.currentTime-w.start;
        const scale=Math.max(1,a.duration/(w.end-w.start-.085));
        drifts.push(Math.abs(elapsed-a.currentTime/scale));
        if (!started.has(i)) {
          started.add(i);
          marks.push([i,Math.round(elapsed*1000),+a.duration.toFixed(2),+(a.playbackRate/v.playbackRate).toFixed(3)]);
          v.playbackRate=speeds[i];
        }
      }
      await sleep(16);
    }
    await report('Clock · [cue, first signal ms, WAV seconds, relative speed] '+JSON.stringify(marks));
    drifts.sort((a,b)=>a-b);
    const p95=drifts[Math.floor(.95*drifts.length)];
    await report('Clock · '+drifts.length+' samples, p95 '+Math.round(1000*p95)+' ms, max '+Math.round(1000*drifts.at(-1))+' ms, completed '+[...finished]);
    check(started.size===6 && finished.size===6 && drifts.length>150 && p95<.12 && drifts.at(-1)<.22,'Continuous multi-speed alignment or clipped speech');
    check(rhythm.windows[0].end>2.2 && rhythm.windows[0].end<=2.481 && rhythm.windows[1].end===5,'Phrase timing did not settle');
    check(rhythm.windows[2].end>rhythm.cues[2].end && rhythm.windows[2].end<8.6,'Unused caption gap');
    v.pause(); v.playbackRate=1;
    testApi.setVideo(false);
    await sleep(140);
    check(dub.paused && a.route.gain.gain.value===1,'Original audio restore');
    // YouTube can return a track containing only the introduction. Start
    // manually in the uncaptioned part, with the desktop app closed.
    const beforeManual=state();
    await chrome.storage.local.set({automatic:false});
    await until(()=>state()!==beforeManual && state()?.state==='off','Manual setting applied');
    next('testPartial');
    v.currentTime=8;
    await until(()=>state()?.id==='testPartial' && state().state==='off' && !v.seeking,'Manual setup');
    state().panel.host.shadowRoot.querySelector('button').click();
    await until(()=>state()?.mode,'Manual start');
    const partial=state();
    // Tap the actual dubbed output before Chrome for Testing mutes the device.
    // The video clock alone cannot tell us if the translation is audible.
    const ctx=partial.route.ctx, meter=ctx.createAnalyser();
    const dubNode=partial.output.meter;
    dubNode.connect(meter);
    const samples=new Float32Array(meter.fftSize);
    const voiced=()=>{
      meter.getFloatTimeDomainData(samples);
      return samples.some(x=>Math.abs(x)>.002);
    };
    await v.play();await sleep(300);
    check(partial.state!=='on' && partial.route.gain.gain.value===1,
          'Falsely active with a silent video beyond the last caption');
    await until(()=>partial.mode==='listen' && partial.state==='on' && partial.recognized && voiced(),'Missing caption speech fallback',14000);
    v.currentTime=.2;
    await until(()=>partial.mode==='cues' && partial.slot===0 && partial.state==='on' && voiced(),'Back to captions after ASR');
    check(!partial.node && !partial.liveClip && !partial.pending.length,'ASR leaked over captions');
    v.pause();
    dubNode.disconnect(meter);
    await report('Partial captions → manual start → audible speech fallback → audible captions OK');
    // Simulate Chrome accepting play() but never starting the audio decoder.
    const blocked=partial.player;
    blocked.play=()=>new Promise(()=>{});
    v.currentTime=.1;
    await until(()=>!v.seeking && partial.slot===-1,'Prepare stalled playback');
    await v.play();await sleep(300);
    check(partial.state!=='on','Stalled player falsely reported dubbing');
    await until(()=>partial.player!==blocked && partial.state==='on' && partial.player.currentTime>0,'Automatic audio recovery');
    check(blocked.paused && partial.route.gain.gain.value===0,'Stalled output remained connected');
    v.pause();
    await report('Stalled audio → automatic restart OK');
    await chrome.storage.local.set({automatic:true});
    next('testTurkish');
    await until(()=>state()?.state==='off','Non-English skip');
    await report('Manual disable / original restore / non-English skip OK');
    next('testSpeech');v.currentTime=0;
    await until(()=>state()?.mode==='listen','No-caption fallback');
    await v.play();
    await until(()=>state()?.recognized && state().state==='on' && !state().player.paused,'Real ASR -> Turkish audio',14000);
    const b=state();
    check(b.voice==='EMA Lightning' && await rate(b.liveClip)===48000,'Speech recognition did not use EMA');
    check(b.node instanceof AudioWorkletNode,'AudioWorklet was not loaded');
    await report('ASR · first sound at '+v.currentTime.toFixed(2)+' s · '+b.liveClip.text);
    check(b.liveClip.end>0 && b.liveClip.end<4.5 && b.liveClip.duration>0,'Live timestamp missing');
    check(b.route.gain.gain.value===0,'ASR original not silenced');
    const pace=b.player.playbackRate;
    v.playbackRate=1.5;await sleep(100);
    check(Math.abs(b.player.playbackRate-1.5*pace)<.01,'Live speed change');
    v.playbackRate=1;
    v.pause();await sleep(130);
    check(b.player.paused,'ASR pause');
    v.currentTime=15;await sleep(200);
    check(!b.recognized && !b.liveClip && b.pending.length===0,'ASR queue not flushed');
    next('testEnglish');
    await until(()=>state()?.mode==='cues','SPA navigation');
    v.currentTime=24.5;await v.play();
    await until(()=>v.ended,'End');
    await sleep(100);
    check(state().player.paused && state().route.gain.gain.value===1,'End restore');
    const end=state();
    end.cache.forEach(c=>URL.revokeObjectURL(c.url));end.cache.clear();
    end.render=async()=>{throw Error('Offline test');};
    v.currentTime=5.4;
    await v.play().catch(()=>{});
    await until(()=>end.state==='error','Forced error');
    check(end.route.gain.gain.value===1 && end.player.paused && !end.held,'Failure restoration');
    await report('PASS · captions + native translation + voice + real media clock + offline ASR + error recovery');
  } catch(error){await report('FAIL · '+String(error)+' '+error.stack);}
})();
