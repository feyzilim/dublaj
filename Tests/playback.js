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
    await report('Ready · '+a.status+' · '+a.cache.get(0).text);
    check(!a.cache.get(0).text.includes('Welcome'),'No translation');
    await v.play();
    await until(()=>!dub.paused && dub.currentTime>.15,'Turkish playback');
    check(a.route && a.route.gain.gain.value===0,'Original audio not silenced');
    v.pause();await sleep(90);
    const t=dub.currentTime;
    await sleep(380);
    check(dub.paused && dub.currentTime===t,'Pause drift');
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
    await until(()=>a.slot===2 && !dub.paused,'Forward seek');
    check(Math.abs(dub.currentTime-(v.currentTime-10)*Math.max(.96,dub.duration/4.955))<.32,'Audio drift');
    const speed=dub.playbackRate;
    v.playbackRate=1.5; await sleep(100);
    check(Math.abs(dub.playbackRate-1.5*speed)<.01,'Speed did not follow');
    v.volume=.37;await sleep(100);
    check(Math.abs(dub.volume-.37)<.02,'Volume');
    v.muted=true;await sleep(80);check(dub.volume===0,'Mute');v.muted=false;
    v.currentTime=.25;
    await until(()=>a.slot===0 && !dub.paused,'Backward seek');
    a.p.classList.add('ad-showing');await sleep(120);
    check(dub.paused && a.route.gain.gain.value===1,'Ad handover');
    a.p.classList.remove('ad-showing');
    await until(()=>!dub.paused,'Ad resume');
    await report('Forward / backward / speed / volume / mute / ads OK');
    v.pause();v.playbackRate=1;v.volume=1;
    testApi.setVideo(false);
    await sleep(140);
    check(dub.paused && a.route.gain.gain.value===1,'Original audio restore');
    next('testTurkish');
    await until(()=>state()?.state==='off','Non-English skip');
    await report('Manual disable / original restore / non-English skip OK');
    next('testSpeech');v.currentTime=0;
    await until(()=>state()?.mode==='listen','No-caption fallback');
    await v.play();
    await until(()=>state()?.recognized && !state().player.paused,'Real ASR -> Turkish audio',13000);
    const b=state();
    await report('ASR · '+b.liveClip.text);
    check(b.route.gain.gain.value===0,'ASR original not silenced');
    v.pause();await sleep(130);
    check(b.player.paused,'ASR pause');
    v.currentTime=15;await sleep(200);
    check(!b.liveClip && b.pending.length===0,'ASR queue not flushed');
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
