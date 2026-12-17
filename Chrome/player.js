(() => {
  'use strict';
  const {timeline,indexAt,clock,budget,windowFor,correction,liveRate,phraseReady}=DublajTiming;
  const routes=new WeakMap();
  const options={automatic:true, gain:1, subtitles:false, englishUI:!navigator.language.startsWith('tr')};
  const t=(tr,en)=>options.englishUI?en:tr;
  let active, override=null, enabled=false, timer=0, ready=false, lastPage='', busy=false, lastCode='▶';
  const idFromURL = () => location.pathname==='/watch' ? new URL(location.href).searchParams.get('v') : location.pathname.match(/^\/(?:shorts|live)\/([\w-]+)/)?.[1];
  const getPlayer=()=>document.querySelector('ytd-reel-video-renderer[is-active] .html5-video-player') || document.querySelector('#movie_player');
  const ad=p=>p.matches('.ad-showing,.ad-interrupting') || !!p.querySelector('.ytp-ad-player-overlay:not([hidden]) .ytp-ad-skip-button');
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const call=async payload=>{
    let answer;
    try { answer=await chrome.runtime.sendMessage(payload); }
    catch { throw new Error('Uzantı yenilendi. YouTube sayfasını yenileyin.'); }
    if (!answer?.ok) throw new Error(answer?.error || 'Mac bağlantısı kurulamadı.');
    return answer;
  };
  function requestTracks(id, force, signal, target) {
    return new Promise((resolve,reject)=>{
      const ticket=crypto.randomUUID();
      const timeout=setTimeout(()=>finish(null,'Altyazı zaman aşımı. Tekrar deneyin.'),26000);
      const receive=e=>{
        if (typeof e.detail!=='string' || e.detail.length>24_000_000) return;
        try {
          const msg=JSON.parse(e.detail);
          if (msg.id===id && msg.ticket===ticket) finish(msg);
        } catch {}
      };
      function finish(result,error) {
        clearTimeout(timeout);
        document.removeEventListener('dublaj-response',receive);
        signal.removeEventListener('abort',cancel);
        if (error) reject(new Error(error)); else resolve(result);
      }
      function cancel() {
        document.dispatchEvent(new CustomEvent('dublaj-cancel'));
        finish(null,'İptal edildi.');
      }
      document.addEventListener('dublaj-response',receive);
      signal.addEventListener('abort',cancel,{once:true});
      document.dispatchEvent(new CustomEvent('dublaj-request',{detail:JSON.stringify({id,force,ticket,target})}));
    });
  }

  function makePanel(parent,onClick) {
    const host=document.createElement('div');
    host.setAttribute('data-dublaj','');
    host.style.cssText='position:absolute;left:14px;top:14%;z-index:62;pointer-events:none;line-height:normal;width:calc(100% - 28px);height:70%;';
    const root=host.attachShadow({mode:'open'});
    const style=document.createElement('style');
    style.textContent=[
      ':host{all:initial} *{box-sizing:border-box} button{pointer-events:auto;cursor:pointer;display:flex;align-items:center;gap:7px;padding:0 11px;min-height:31px;border-radius:18px;font:600 12px -apple-system,BlinkMacSystemFont,sans-serif;color:white;background:#14191ef0;border:1px solid #ffffff36;box-shadow:0 2px 8px #0003;transition:opacity .2s;opacity:.82;max-width:100%;text-align:left}',
      'button:hover,button:focus-visible,button.open{opacity:1}b{font-size:11px;letter-spacing:.04em}i{display:flex;height:16px;gap:2px;align-items:center;color:#bbc6cf}i span{display:block;width:2px;background:currentColor;border-radius:3px}button.on i{color:#6df3bf}button.error i{color:#ffaf72}',
      'em{font-style:normal;font-weight:500;display:none;padding:6px 0}button:is(:hover,:focus-visible,.open) em{display:block}button.dim:not(:hover,:focus-visible,.open){opacity:.12}p{position:absolute;bottom:0;left:50%;transform:translateX(-50%);width:max-content;max-width:88%;font:600 clamp(16px,2.05vw,34px)/1.35 -apple-system,sans-serif;background:#101615e8;color:white;padding:5px 13px;border-radius:6px;text-align:center;pointer-events:none;margin:0}p:empty{display:none}'
    ].join('');
    const button=document.createElement('button');
    const icon=document.createElement('i');
    for (const h of [6,12,16,9,5]) {
      const bar=document.createElement('span'); bar.style.height=h+'px'; icon.append(bar);
    }
    const title=document.createElement('b'); title.textContent='···';
    const note=document.createElement('em'), caption=document.createElement('p');
    caption.dir='auto';
    button.append(icon,title,note); root.append(style,button,caption);
    let collapse, fade;
    const move=()=>{button.classList.remove('dim'); clearTimeout(fade);fade=setTimeout(()=>button.classList.add('dim'),2600);};
    parent.addEventListener('pointermove',move,{passive:true}); move();
    button.addEventListener('click',e=>{e.stopPropagation();onClick();});
    for (const type of ['keydown','keyup','mousedown','dblclick']) button.addEventListener(type,e=>e.stopPropagation());
    parent.append(host);
    return {host,caption,language(code) {
      title.textContent=code;
      button.setAttribute('aria-label',code+' · Dublaj. '+note.textContent);
    },show(label,state,expand=true) {
      note.textContent=label; button.title=label;
      button.setAttribute('aria-label',title.textContent+' · Dublaj. '+label);
      button.setAttribute('aria-pressed',String(state==='on'));
      button.classList.toggle('on',state==='on');
      button.classList.toggle('error',state==='error');
      button.classList.toggle('open',expand);
      clearTimeout(collapse);
      if (expand) collapse=setTimeout(()=>button.classList.remove('open'),state==='error'?7500:3000);
    },remove(){clearTimeout(collapse);clearTimeout(fade);parent.removeEventListener('pointermove',move);host.remove();}};
  }

  // An audio node keeps the YouTube volume and mute controls functional. Set
  // only the original branch to zero. Restore unity gain on every exit path.
  async function routeFor(video,live) {
    let r=routes.get(video);
    if (!r) {
      const url=video.currentSrc || video.src;
      if (!url || !(url.startsWith('blob:'+location.origin+'/') || url.startsWith(location.origin+'/') || video.crossOrigin)) return null;
      const ctx=new AudioContext({latencyHint:'interactive'});
      if (ctx.state!=='running') await Promise.race([ctx.resume(),sleep(220)]);
      if (ctx.state!=='running' || !live()) { await ctx.close(); return null; }
      try {
        const gain=ctx.createGain();
        const source=ctx.createMediaElementSource(video);
        source.connect(gain); gain.connect(ctx.destination);
        r={ctx,source,gain};
        routes.set(video,r);
      } catch { await ctx.close(); return null; }
    }
    if (r.ctx.state!=='running') await Promise.race([r.ctx.resume(),sleep(220)]);
    return r.ctx.state==='running'?r:null;
  }
  function makeBlob(parts) {
    if (!parts?.length) throw new Error('Boş ses alındı.');
    const chunks=parts.map(s=>Uint8Array.fromBase64 ? Uint8Array.fromBase64(s) : Uint8Array.from(atob(s),c=>c.charCodeAt(0)));
    const hdr=new DataView(chunks[0].buffer);
    return {url:URL.createObjectURL(new Blob(chunks,{type:'audio/wav'})),seconds:hdr.getUint32(40,true)/hdr.getUint32(28,true)};
  }
  function encode(samples) {
    const bytes=new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
    if (bytes.toBase64) return bytes.toBase64();
    let str='';
    for(let i=0;i<bytes.length;i+=8192) str+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(str);
  }
  class Session {
    constructor(id,p,v) {
      this.id=id; this.p=p; this.v=v;
      this.panel=makePanel(p,()=>setVideo(!this.running));
      this.status='Hazırlanıyor'; this.running=false; this.mode='';
      this.cache=new Map(); this.abort=new AbortController();
      this.serial=0; this.pending=[]; this.slot=-1;
      this.newPlayer();
      const events=['play','playing','pause','waiting','seeking','seeked','ended','ratechange','volumechange','timeupdate','emptied'];
      for (const e of events) v.addEventListener(e,()=>this.event(e),{signal:this.abort.signal});
      this.observer=new MutationObserver(()=>this.checkAd());
      this.observer.observe(p,{attributes:true,attributeFilter:['class']});
      this.pulse=setInterval(()=>this.tick(),65);
      this.ad=ad(p);
    }
    alive(){return active===this && !this.abort.signal.aborted && idFromURL()===this.id && this.v.isConnected;}
    newPlayer() {
      const a=this.player=new Audio();
      a.preservesPitch=true;
      a.preload='auto';
      a.onended=()=>this.tick();
    }
    monitorOutput() {
      const ctx=this.route?.ctx;
      if (!ctx) return;
      // Measure the dubbed branch only. It never feeds back into recognition.
      // The audio element keeps pitch correction when playback speed changes.
      const meter=ctx.createAnalyser();
      meter.fftSize=4096;
      const samples=new Float32Array(meter.fftSize);
      const source=ctx.createMediaElementSource(this.player);
      source.connect(meter); meter.connect(ctx.destination);
      this.output={source,meter,samples};
    }
    hasSignal() {
      if (!this.output) return true;
      const {meter,samples}=this.output;
      meter.getFloatTimeDomainData(samples);
      return samples.some(x=>Math.abs(x)>.00001);
    }
    releaseOutput() {
      this.player.onended=null;
      this.output?.source.disconnect();
      this.output?.meter.disconnect();
      this.output=null;
    }
    recoverOutput(error) {
      if (this.retriedOutput) { this.fail(error); return; }
      // Retry once using the browser's direct media output if the first
      // decoder or Web Audio branch stalls. Keep the clip and video position.
      this.retriedOutput=true;
      this.pauseAudio(); this.original(true);
      this.releaseOutput();
      this.player.removeAttribute('src'); this.player.load();
      this.newPlayer(); this.slot=-1;
      this.show(t('Ses yeniden başlatılıyor…','Restarting audio…'),'wait',false);
    }
    show(label,state='on',expand=true) {
      if (this.status===label && this.state===state) return;
      this.status=label; this.state=state; this.panel.show(label,state,expand);
    }
    async start() {
      this.running=enabled;
      if (!enabled) {
        // Opening a video in manual mode must not start the Mac helper.
        this.panel.language(lastCode);
        this.show(t('Bu videoda dublajı aç','Start dubbing'),'off',false);
        return;
      }
      this.show(t('Mac’e bağlanılıyor…','Connecting to your Mac…'),'wait',false);
      const time=this.v.currentTime;
      try {
        const info=await call({op:'status'});
        if (!this.alive()) return;
        if (!info.target) throw new Error('Mac’te Dublaj uygulamasını güncelleyin.');
        this.target=info.target;
        this.selection=info.selection;
        lastCode=info.code;
        this.panel.language(lastCode);
        this.show(t('Altyazılar aranıyor…','Looking for captions…'),'wait',false);
        const tracks=await requestTracks(this.id,override===true,this.abort.signal,this.target);
        if (!this.alive()) return;
        if (tracks.skip && !tracks.lang && tracks.title?.split(/\s+/).length>=4) {
          const guess=await call({op:'language',text:tracks.title});
          if (!this.alive()) return;
          if (guess.english) { tracks.skip=false;tracks.lang='en';tracks.listen=true; }
        }
        if (tracks.skip) { this.running=false; this.show(t(tracks.reason,'Original audio · Click to try dubbing'),'off',false); return; }
        if (tracks.error) throw new Error(tracks.error);
        if (!info.voice) throw new Error('Mac’te '+info.name+' bir ses seçin.');
        if (tracks.lang!==this.target && !info.translate) throw new Error('Mac’te Dublaj’ı açıp dilleri indirin.');
        this.voice=options.englishUI?info.voice.replace('Geliştirilmiş','Enhanced').replace('Standart','Standard'):info.voice;
        const live=!!this.p.querySelector('.ytp-live-badge:not([disabled])') && !Number.isFinite(this.v.duration);
        this.cues=tracks.rows && !live ? timeline(tracks.rows,tracks.auto,this.v.duration||Infinity) : [];
        this.windows=this.cues.slice();
        this.lang=tracks.lang;
        this.canListen=info.asr && info.translate;
        if (!this.cues.length && !info.asr) throw new Error('Dublaj’dan konuşma tanımayı indirin.');
        if (!this.cues.length && !info.translate) throw new Error('Mac’te Dublaj’ı açıp dilleri indirin.');
        this.captionStatus=(this.lang===this.target?t('Video altyazısı','Video captions'):t('Mac çevirisi','Mac translation'))+' · '+this.voice;
        this.show(t(info.name+' ses hazırlanıyor…','Preparing audio…'),'wait');
        const k=indexAt(this.cues,this.v.currentTime);
        const first=this.cues[k];
        // When a video has just begun, buffer its first spoken line before
        // enabling replacement. No failure path may leave a silent video.
        const hold=first && !this.v.paused && !this.ad && first.start<=this.v.currentTime+1 && this.v.currentTime<6 && time<2;
        if (hold) this.beginHold();
        if (first && first.start<=this.v.currentTime+6) await this.render(k);
        if (!this.alive() || !this.running) return;
        if (this.cache.has(k)) this.prefetch(k+1);
        this.route=await routeFor(this.v,()=>this.alive());
        if (!this.alive()) return;
        if (!this.route && !this.cues.length) throw new Error('Oynat’a basın, ardından dublajı açıp tekrar deneyin.');
        this.monitorOutput();
        this.mode='cues';
        this.selectMode();
        if (this.held && this.v.currentTime-time<5 && !this.ad && !this.v.seeking) this.v.currentTime=Math.max(0,time<.9?0:time);
        this.releaseHold();
        this.tick();
      } catch (error) { if (this.alive()) this.fail(error); }
    }
    // A valid caption file may cover only part of the video. Use the same
    // on-device recognition path as an uncaptioned video during long gaps.
    // Switch back just ahead of the next caption, including on a backward seek.
    selectMode() {
      const time=this.v.currentTime;
      const next=this.windows[indexAt(this.windows,time)];
      const gap=(next?.start ?? this.v.duration)-time;
      const listen=this.canListen && this.route &&
        (!this.cues.length || (this.mode==='listen' ? !next || gap>1 : gap>6));
      if (listen && this.mode!=='listen') {
        this.stopAudio(); this.original(true); this.releaseHold();
        this.mode='listen';
        this.startListening().catch(e=>{if (this.alive() && this.mode==='listen') this.fail(e);});
      } else if (!listen && this.mode==='listen') {
        this.stopAudio(); this.clearListening(); this.detachListener();
        this.mode='cues';
      }
    }
    // Buffer only the missing cue. Never advance past it with the source
    // audible. Explicit player input cancels our right to resume playback.
    beginHold() {
      if (this.held || this.v.paused || this.v.ended || this.ad) return;
      this.held=true;
      this.holdEvents=new AbortController();
      const cancel=()=>this.releaseHold(false);
      const opts={once:true,signal:this.holdEvents.signal};
      this.p.addEventListener('pointerdown',cancel,opts);
      document.addEventListener('keydown',cancel,opts);
      this.v.pause();
      this.holdTimer=setTimeout(()=>{
        if (this.alive() && this.held) this.fail(new Error('Ses gecikti. Yeniden denemek için tıklayın.'));
      },8000);
    }
    releaseHold(resume=true) {
      if (!this.held) return;
      this.held=false;
      clearTimeout(this.holdTimer);
      this.holdEvents?.abort();
      if (resume && this.v.paused && this.v.isConnected && idFromURL()===this.id && !this.ad && !this.v.ended) this.v.play().catch(()=>{});
    }
    fail(error) {
      this.reset();
      const message=error.message || 'Tekrar denemek için tıklayın.';
      const hint=/indirin|yükleyin|paket|bir ses/.test(message)?'Open Dublaj on your Mac and check downloads.':
        /Oynat/.test(message)?'Press Play, then try dubbing again.':
        /bağlantı|Mac/.test(message)?'Open Dublaj on your Mac and check the Chrome connection.':
        'Click to retry or reload the video.';
      this.show(t(message,hint),'error');
    }
    checkAd() {
      if (!this.alive()) return;
      const now=ad(this.p);
      if (now===this.ad) return;
      this.ad=now;
      this.waiting=false;
      this.stopAudio(); this.clearListening();
      if (now) {
        this.releaseHold(false); this.original(true);
        if (this.running) this.show(t('Reklam bitince devam edecek','Waiting for the ad to finish'),'wait',false);
      }
      else this.tick();
    }
    original(restore) {
      if (this.route) { this.route.gain.gain.value=restore?1:0; return; }
      if (restore && this.savedMute!==undefined) {
        const was=this.savedMute; this.savedMute=undefined; this.v.muted=was;
      } else if (!restore && this.savedMute===undefined) {
        this.savedMute=this.v.muted;
        this.v.muted=true;
      }
    }
    event(name) {
      if (!this.alive()) return;
      if (name==='play') {
        this.releaseHold(false);
        const ctx=this.route?.ctx;
        if (ctx && ctx.state==='suspended') ctx.resume().catch(()=>{});
      }
      if (name==='seeked' && this.mode==='cues' && !this.ad) {
        const index=indexAt(this.windows,this.v.currentTime);
        if (!this.cache.has(index)) this.prefetch(index);
      }
      if (name==='waiting' || name==='emptied') this.waiting=true;
      if (name==='playing' || name==='seeked' || (name==='timeupdate' && this.v.readyState>=3 && !this.v.paused)) this.waiting=false;
      if (name==='seeking' || name==='emptied' || name==='ended') {
        this.stopAudio(); this.clearListening();
        if (name==='ended' || name==='emptied') this.original(true);
      }
      if (name==='volumechange' && this.savedMute!==undefined && !this.v.muted) {
        this.savedMute=false; this.v.muted=true;
      }
      if (['pause','waiting','ended','emptied','seeking'].includes(name)) this.pauseAudio();
      this.tick();
    }
    pauseAudio() {
      this.player.pause();
      this.playingNow=null; this.progressAt=0;
    }
    stopAudio() {
      this.pauseAudio();
      this.player.removeAttribute('src'); this.player.load();
      this.slot=-1; this.panel.caption.textContent='';
      if (this.liveClip) {URL.revokeObjectURL(this.liveClip.url);this.liveClip=null;}
    }
    async render(index) {
      const cue=this.cues[index];
      const seconds=budget(this.cues,index,this.v.duration||Infinity);
      const data=await call({op:'render',target:this.target,text:cue.text,lang:this.lang,seconds});
      if (!this.alive() || !this.running) return;
      this.cache.set(index,{...makeBlob(data.parts),text:data.text});
      if (this.cache.size>38) {
        const closest=indexAt(this.windows,this.v.currentTime);
        const far=[...this.cache.keys()].sort((a,b)=>Math.abs(b-closest)-Math.abs(a-closest))[0];
        URL.revokeObjectURL(this.cache.get(far).url);
        this.cache.delete(far);
      }
    }
    async prefetch(index) {
      if (this.fetching || index>=this.cues.length) return;
      let n=index;
      while(n<this.cues.length && n<index+8 && this.cache.has(n)) n++;
      if (n>=this.cues.length || n>=index+8) return;
      this.fetching=true;
      try { await this.render(n); this.errors=0; }
      catch(e) {
        if (this.alive() && this.running) {
          this.errors=(this.errors||0)+1;
          if (this.errors>=2) this.fail(e);
          else await sleep(450);
        }
      } finally { this.fetching=false; }
    }
    audible() {
      const v=this.v;
      return this.alive() && this.running && !this.ad && !this.waiting && !v.paused && !v.ended && !v.seeking && v.readyState>=2;
    }
    mutedReason() {
      if ((this.savedMute ?? this.v.muted) || !this.v.volume) return t('YouTube sesi kapalı','YouTube is muted');
      if (!options.gain) return t('Dublaj sesi kapalı','Dub volume is zero');
      return '';
    }
    waitingForSpeech() {
      // Keep the original track during a cold start or a loss of speech.
      // Bridge short pauses between phrases without mixing languages.
      const recent=this.v.currentTime-this.lastSpoken < (this.mode==='listen'?3:1.5);
      if (recent) return;
      this.original(true);
      const waiting=this.mode==='listen'?t('Konuşma bekleniyor · Orijinal ses','Listening for speech · Original audio'):
        t('Altyazı bekleniyor · Orijinal ses','Waiting for captions · Original audio');
      this.show(this.mutedReason() || waiting,'wait',false);
    }
    play(clip,slot,offset,rate) {
      const a=this.player;
      const now=performance.now();
      if (this.slot!==slot) {
        this.pauseAudio();
        this.slot=slot;
        a.src=clip.url;
        // Keep the consonant at the beginning of the sentence. A normal
        // frame arriving a few milliseconds late is not a mid-phrase seek.
        a.currentTime=offset<=.085*rate ? 0 : offset;
      } else if (this.mode==='cues' && !a.seeking && a.readyState>=2 && !a.paused && !this.playingNow) {
        const adjust=correction(offset,a.currentTime,rate);
        if (adjust.seek) a.currentTime=offset;
        rate=adjust.rate;
      }
      if (Math.abs(a.playbackRate-rate)>.004) a.playbackRate=rate;
      const muted=this.mutedReason();
      a.volume=muted?0:Math.min(1,this.v.volume*options.gain);
      this.panel.caption.textContent=options.subtitles?clip.text:'';
      // Do not confuse an assigned src, a successful render, or our own
      // synchronization seeks with the browser actually playing the audio.
      if (!this.progressAt) {
        this.progressAt=now;
        this.lastPosition=a.currentTime;
      }
      const advancing=!a.paused && !a.seeking && !this.playingNow && a.readyState>=2 && a.currentTime>this.lastPosition;
      if (advancing && (muted || this.hasSignal())) {
        this.progressAt=now;
        this.lastSpoken=this.v.currentTime;
        this.original(false);
        const label=this.mode==='listen'?t('Canlı çeviri','Live translation')+' · '+this.voice:this.captionStatus;
        this.show(muted || label,muted?'wait':'on',!muted && !this.announced);
        if (!muted) this.announced=true;
      } else if (a.error || now-this.progressAt>1800) {
        this.recoverOutput(new Error('Dublaj sesi başlamadı. Yeniden denemek için tıklayın.'));
        return;
      }
      this.lastPosition=a.currentTime;
      if (a.paused && !a.ended && !this.playingNow && this.audible()) {
        const attempt=this.playingNow=a.play();
        attempt.then(()=>{
          if (this.playingNow===attempt && this.audible() && !a.paused) this.original(false);
        }).catch(e=>{
          if (!this.alive() || this.playingNow!==attempt || e.name==='AbortError') return;
          this.recoverOutput(new Error(e.name==='NotAllowedError'?'Oynat’a basın, sonra dublajı açın.':'Dublaj sesi oynatılamadı.'));
        }).finally(()=>{if (this.playingNow===attempt) this.playingNow=null;});
      }
    }
    // Keep the low-frequency heartbeat for background tabs and stalled
    // videos. Use the display clock only close to a sentence boundary.
    watchBoundary(boundary) {
      if (this.frame || !Number.isFinite(boundary) ||
          boundary-this.v.currentTime>.14*this.v.playbackRate || document.hidden) return;
      this.frame=requestAnimationFrame(()=>{this.frame=0;this.tick();});
    }
    tick() {
      if (!this.alive() || !this.mode || !this.running || this.ad) return;
      const v=this.v;
      if (!v.seeking && !v.ended) this.selectMode();
      if (this.held && this.mode==='cues' && !v.seeking) {
        const n=indexAt(this.windows,v.currentTime);
        if (n<this.cues.length && !this.cache.has(n)) { this.prefetch(n);return; }
        this.releaseHold();
      }
      if (!this.audible()) {
        this.pauseAudio();
        if (v.ended) this.original(true);
        this.show(v.ended?t('Video bitti','Video ended'):v.paused && !this.held?t('Video duraklatıldı · Oynat’a basın','Video paused · Press Play'):t('Ses hazırlanıyor…','Preparing audio…'),'wait',false);
        return;
      }
      if (this.mode==='listen') { this.tickListening(); return; }
      const time=v.currentTime, i=indexAt(this.windows,time), c=this.windows[i];
      this.prefetch(i);
      if (!c || time<c.start) {
        if (this.slot!==-1) this.stopAudio();
        if (c) this.watchBoundary(c.start);
        this.waitingForSpeech();
        return;
      }
      const clip=this.cache.get(i);
      if (!clip) {
        if (this.slot!==-1) this.stopAudio();
        this.original(false);
        this.show(t('Ses hazırlanıyor…','Preparing audio…'),'wait',false);
        this.beginHold();
        return;
      }
      // Lock the schedule on entry. Later prefetches and cache eviction
      // cannot change the clock of a phrase already being spoken.
      const previous=this.windows[i-1]?.end || 0;
      if (c===this.cues[i] || c.start<previous) {
        this.windows[i]=windowFor(this.cues,i,clip.seconds,this.cache.get(i+1)?.seconds,
          previous,v.duration||Infinity);
      }
      const window=this.windows[i];
      this.watchBoundary(this.windows[i+1]?.start<=window.end ? window.end : this.windows[i+1]?.start);
      const {offset,rate}=clock(window,time,clip.seconds,v.playbackRate);
      if (this.slot===i ? this.player.ended : offset>=clip.seconds) {
        this.pauseAudio(); this.panel.caption.textContent='';
        if (this.lastSpoken===undefined) this.waitingForSpeech();
        return;
      }
      this.play(clip,i,Math.min(offset,clip.seconds),rate);
    }
    clearListening() {
      this.node?.port?.postMessage('flush');
      this.recognized=false; this.lastSpoken=undefined;
      this.serial++; this.backlog=[]; this.samples=[]; this.size=0; this.lastVoice=0;
      this.span=0;
      for(const c of this.pending) URL.revokeObjectURL(c.url);
      this.pending=[];
    }
    async startListening() {
      const {ctx,source}=this.route;
      const token=this.listenerToken={};
      const valid=()=>this.listenerToken===token && this.mode==='listen' && this.alive();
      this.clearListening();
      this.show(t('Konuşma tanınıyor · Birkaç saniye gecikmeli','Recognizing speech · A few seconds behind'),'wait');
      // Request no microphone or screen access. This branch receives only
      // samples from this particular media element and outputs silence.
      const receive=channel=>{
        if (!valid() || !this.audible() || this.v.muted || !this.v.volume) return;
        // MediaElementAudioSourceNode follows the video volume. Undo its
        // attenuation for recognition only, keeping both output levels intact.
        const level=Math.max(.01,this.v.volume);
        const step=ctx.sampleRate/16000;
        const block=new Int16Array(Math.floor(channel.length/step));
        let rms=0;
        for (let i=0;i<block.length;i++) {
          const from=Math.floor(i*step), to=Math.floor((i+1)*step);
          let sum=0;
          for (let j=from;j<to;j++) sum+=channel[j];
          const mean=sum/(to-from)/level;
          block[i]=Math.min(1,Math.max(-1,mean))*32767; rms+=mean*mean;
        }
        // Retain a little pre-roll for quiet consonants. Leading silence
        // should not consume the time budget of the first spoken phrase.
        const speech=rms/block.length>.00009;
        if (!speech && !this.lastVoice && this.size>=1600) {
          const oldest=this.samples.shift();
          this.size-=oldest.length;
          this.span=Math.max(0,this.span-oldest.length/16000*this.v.playbackRate);
        }
        this.samples.push(block); this.size+=block.length;
        this.span+=block.length/16000*this.v.playbackRate;
        if (speech) this.lastVoice=this.size;
        if (phraseReady(this.size,this.lastVoice)) {
          const frame=new Int16Array(this.size);
          let at=0;
          for (const b of this.samples) {frame.set(b,at);at+=b.length;}
          this.samples=[]; this.size=0;
          if (this.lastVoice) this.listen(frame,this.serial,this.v.currentTime,this.span);
          this.lastVoice=0; this.span=0;
        }
      };
      try {
        this.route.module ??= ctx.audioWorklet.addModule(chrome.runtime.getURL('capture.js'));
        await this.route.module;
        if (!valid()) return;
        this.node=new AudioWorkletNode(ctx,'dublaj-capture',{channelCount:1,channelCountMode:'explicit',outputChannelCount:[1]});
        this.node.port.onmessage=e=>receive(e.data);
        this.node.onprocessorerror=()=>{
          if (valid()) this.fail(new Error('Ses işlenemedi. Yeniden deneyin.'));
        };
      } catch {
        // Preserve speech recognition when the browser blocks worklet modules.
        if (!valid()) return;
        this.node=ctx.createScriptProcessor(1024,1,1);
        this.node.onaudioprocess=e=>receive(e.inputBuffer.getChannelData(0));
      }
      source.connect(this.node);
      this.node.connect(ctx.destination);
    }
    async listen(frame,serial,end,duration) {
      if (this.transcribing) {
        this.backlog.push([frame,serial,end,duration]);
        if (this.backlog.length>3) this.backlog.shift();
        return;
      }
      this.transcribing=true;
      try {
        const response=await call({op:'listen',target:this.target,pcm:encode(frame),seconds:duration});
        if (!this.alive() || serial!==this.serial || response.silent) return;
        this.pending.push({...makeBlob(response.parts),duration,end,text:response.text});
        if (this.pending.length>3) URL.revokeObjectURL(this.pending.shift().url);
        this.recognized=true;
        this.tick();
      } catch(e) { if (this.alive() && serial===this.serial) this.fail(e); }
      finally {
        this.transcribing=false;
        if (this.backlog.length && this.alive()) this.listen(...this.backlog.shift());
      }
    }
    tickListening() {
      if (this.player.ended && this.liveClip) this.stopAudio();
      if (!this.liveClip && this.pending.length) {
        this.liveClip=this.pending.shift();
        this.liveClip.late=Math.max(0,this.v.currentTime-this.liveClip.end);
      }
      const c=this.liveClip;
      if (c) this.play(c,c.url,this.slot===c.url?this.player.currentTime:0,
        liveRate(c.seconds,c.duration,c.late,this.v.playbackRate));
      else this.waitingForSpeech();
    }
    detachListener() {
      this.listenerToken=null;
      if (this.node) {
        if (this.node.port) {
          this.node.onprocessorerror=null;
          this.node.port.onmessage=null;
          this.node.port.postMessage('stop');
          this.node.port.close();
        } else this.node.onaudioprocess=null;
        this.route.source.disconnect(this.node); this.node.disconnect(); this.node=null;
      }
    }
    reset() {
      this.releaseHold(!busy);
      this.mode=''; this.running=false;
      this.stopAudio(); this.clearListening(); this.original(true);
      this.releaseOutput();
      this.detachListener();
      for (const c of this.cache.values()) URL.revokeObjectURL(c.url);
      this.cache.clear();
    }
    destroy() {
      this.abort.abort(); this.observer.disconnect();
      cancelAnimationFrame(this.frame);
      clearInterval(this.pulse); this.reset(); this.panel.remove();
    }
  }

  function refresh(force=false) {
    if (!ready || busy) return;
    if (!chrome.runtime?.id) {dispose(); clearInterval(timer); return;}
    const id=idFromURL();
    if (id!==lastPage) {override=null; lastPage=id;}
    const p=id && getPlayer(), v=p && (p.querySelector('video.html5-main-video') || p.querySelector('video'));
    if (!force && active && active.id===id && active.v===v && active.p===p && active.panel.host.isConnected) return;
    dispose();
    if (!id || !p || !v || ad(p)) return;
    enabled=override ?? options.automatic;
    active=new Session(id,p,v);
    active.start();
  }
  function dispose() {const old=active;active=null;old?.destroy();}
  function setVideo(value) {override=value;refresh(true);}
  chrome.runtime.onMessage.addListener((msg,sender,send)=>{
    if (sender.id!==chrome.runtime.id) return;
    if (msg.op==='toggle') setVideo(!!msg.enabled);
    else if (msg.op==='retry') setVideo(true);
    else if (msg.op!=='state') return;
    send({id:active?.id || '', status:active?.status || 'YouTube’da bir video açın.',running:!!active?.running,mode:active?.mode,state:active?.state});
  });
  chrome.storage.onChanged.addListener((changes,area)=>{
    if (area!=='local') return;
    for (const [k,v] of Object.entries(changes)) if (k in options) options[k]=v.newValue;
    if (changes.automatic) { override=null;refresh(true); }
    else if (changes.dubbing || changes.englishUI) refresh(true);
    else active?.tick();
  });
  // The Mac app can change the language or voice independently of Chrome.
  // Discard any prefetched audio before playing the new profile.
  let checking=false;
  async function syncProfile(force=false) {
    const session=active;
    if (checking || !session || !session.target || (!force && (!session.running || session.v.paused))) return;
    checking=true;
    try {
      const current=await call({op:'profile'});
      if (session.alive() && (current.target!==session.target || current.selection!==session.selection)) refresh(true);
    } catch {} finally { checking=false; }
  }
  window.addEventListener('focus',()=>syncProfile(true));
  document.addEventListener('visibilitychange',()=>{if (!document.hidden) syncProfile(true);});
  setInterval(()=>syncProfile(),3000);
  document.addEventListener('yt-navigate-start',()=>{busy=true; dispose(); setTimeout(()=>{busy=false;refresh();},2200);});
  document.addEventListener('yt-navigate-finish',()=>{busy=false;refresh();});
  window.addEventListener('pagehide',()=>{busy=true;dispose();});
  window.addEventListener('pageshow',()=>{busy=false;refresh();});
  chrome.storage.local.get(options).then(prefs=>{
    Object.assign(options,prefs);ready=true;refresh();timer=setInterval(refresh,500);
  });
})();
