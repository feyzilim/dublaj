// Runs only in YouTube's main world. This file receives no extension privileges.
// Never pass caption URLs, cookies, player configuration or page credentials out.
(() => {
  'use strict';
  const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
  const idFromURL = () => new URL(location.href).searchParams.get('v') || location.pathname.match(/^\/(?:shorts|live)\/([\w-]+)/)?.[1];
  const safely = fn => { try { return fn(); } catch { return null; } };
  const player = () => document.querySelector('ytd-reel-video-renderer[is-active] #movie_player, ytd-reel-video-renderer[is-active] .html5-video-player') || document.querySelector('#movie_player');
  const language = t => {
    const raw=typeof t==='string' ? t : t?.languageCode || t?.lang || t?.id || t?.audioTrackId || t?.language || '';
    const code=String(raw).toLowerCase().split(/[._-]/)[0];
    if (code==='zh') return /[-_](?:tw|hk|mo|hant)\b/i.test(raw)?'zh-Hant':'zh-Hans';
    if (code==='iw') return 'he';
    if (code==='in') return 'id';
    if (code==='no') return 'nb';
    if (code==='eng') return 'en';
    if (code==='tur') return 'tr';
    return /^[a-z]{2,3}$/.test(code) && !['und','zxx','mul'].includes(code) ? code : '';
  };
  function sourceLanguage(p, data, resp, info, tracks) {
    const active=safely(()=>p.getAudioTrack());
    const all=safely(()=>p.getAvailableAudioTracks()) || [];
    // A dubbed default reflects the account locale. Prefer the current stream,
    // the original stream and the ASR source, never the first translated track.
    const audio=t=>language(t?.audioTrack) || language(t);
    const selected=audio(active) || audio(data?.audioTrack);
    const original=all.find?.(t=>t.isOriginal===true || t.audioTrack?.isOriginal===true ||
      /(?:original|orijinal|оригинал)\s*\)?$/iu.test(t.displayName || t.audioTrack?.displayName || ''));
    const defaults=info?.audioTracks?.[info?.defaultAudioTrackIndex??0];
    const fromCaption=defaults?.defaultCaptionTrackIndex;
    const auto=tracks.filter(t=>t.kind==='asr' || t.vssId?.startsWith('a.'));
    const primary=tracks[fromCaption];
    const explicit=language(resp?.videoDetails?.defaultAudioLanguage) || audio(original);
    if (explicit==='en' || selected==='en') return 'en';
    if (explicit) return explicit;
    if (auto.some(t=>language(t)==='en') && (auto.length===1 || !selected || selected===language(primary))) return 'en';
    if (selected) return selected;
    if (language(defaults?.audioTrackId)) return language(defaults.audioTrackId);
    if (primary?.kind==='asr') return language(primary);
    return auto.length===1 ? language(auto[0]) : '';
  }
  let busy = null;
  const cache = new Map();
  const cleanXML = text => text.replace(/<[^>]*>/g,'').replace(/&#(\d+);/g,(_,code) => String.fromCodePoint(Math.min(Number(code),1114111)))
    .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
  function parse(input) {
    if (!input || input.length > 16_000_000) return [];
    let json = typeof input === 'string' ? safely(()=>JSON.parse(input)) : input;
    if (Array.isArray(json?.events)) {
      return json.events.filter(e => e.segs && e.segs.length && e.tStartMs != null).map(e => {
        const start = Number(e.tStartMs)/1000;
        return {start, dur:Number(e.dDurationMs || 0)/1000,
          segs:e.segs.map(s => [Number(s.tOffsetMs || 0)/1000,String(s.utf8 || '')])};
      }).filter(e=>e.segs.some(s=>s[1].trim()));
    }
    if (typeof input !== 'string') return [];
    const result=[];
    for (const [,tag,attrs,body] of input.matchAll(/<(text|p)\s+([^>]*)>([\s\S]*?)<\/\1>/g)) {
      const fields = Object.fromEntries(Array.from(attrs.matchAll(/(\w+)="([0-9.]+)"/g), m=>[m[1],Number(m[2])]));
      result.push({start:tag === 'p' ? fields.t/1000 : fields.start, dur:tag === 'p'?fields.d/1000:fields.dur, segs:[[0,cleanXML(body)]]});
    }
    return result;
  }
  function captionURL(raw, id, code) {
    const u = safely(()=>new URL(raw,location.href));
    if (!u || u.origin !== location.origin || u.pathname !== '/api/timedtext' || u.searchParams.get('v') !== id) return null;
    const lang = u.searchParams.get('tlang') || u.searchParams.get('lang') || '';
    return language(lang) === code ? u : null;
  }
  async function read(url) {
    if (!url) return [];
    try {
      const r = await fetch(url.href,{credentials:'same-origin',signal:AbortSignal.timeout(3400)});
      return r.ok ? parse(await r.text()) : [];
    } catch { return []; }
  }
  async function fromPlayer(p, track, id, code, stillCurrent) {
    // Use the player's own timed text when a bare caption URL returns an empty
    // response. Observe only the chosen video + language, then restore controls.
    const cc = p.querySelector('.ytp-subtitles-button');
    const old = safely(()=>p.getOption('captions','track'));
    const wasOn = cc ? cc.getAttribute('aria-pressed') === 'true' : !!old?.languageCode;
    let captured = [], changed = false;
    const nativeOpen = XMLHttpRequest.prototype.open, nativeFetch = window.fetch;
    const observe = (url, body) => {
      if (!captured.length && captionURL(url,id,code)) {
        const rows = safely(()=>parse(body));
        if (rows?.length) captured=rows;
      }
    };
    function wrapper(method,url,...args) {
      if (captionURL(url,id,code)) this.addEventListener('load',() => {
        safely(()=>observe(url,this.responseType === 'json'?this.response:this.responseText));
      },{once:true});
      return Reflect.apply(nativeOpen,this,[method,url,...args]);
    }
    function fetchWrapper(input,...args) {
      const request = Reflect.apply(nativeFetch,this,[input,...args]);
      const url = input?.url || input;
      if (captionURL(url,id,code)) request.then(r=>r.clone().text()).then(s=>observe(url,s)).catch(()=>{});
      return request;
    }
    try {
      XMLHttpRequest.prototype.open = wrapper;
      window.fetch = fetchWrapper;
      if (stillCurrent()) {
        if (!wasOn && cc && !cc.disabled) { changed = true; cc.click(); }
        if (!cc) safely(()=>p.loadModule('captions'));
        await wait(160);
        if (stillCurrent() && !captured.length && (!wasOn || language(old)!==code)) {
          changed = true;
          const choice = {languageCode:track.languageCode};
          if (track.kind) choice.kind = track.kind;
          if (track.vssId) choice.vssId = track.vssId;
          safely(()=>p.setOption('captions','track',choice));
        }
      }
      const tried = new Set();
      for (let i=0;i<38 && stillCurrent();i++) {
        if (captured.length) return captured;
        if (i===1 || i===10 || i===24) {
          const entries = performance.getEntriesByType('resource').filter(x=>x.name.includes('/api/timedtext')).reverse();
          const entry = entries.find(x=>!tried.has(x.name) && captionURL(x.name,id,code));
          if (entry) {
            tried.add(entry.name);
            read(captionURL(entry.name,id,code)).then(rows=>{ if (rows.length) captured=rows; });
          }
        }
        await wait(100);
      }
      return captured;
    } finally {
      if (XMLHttpRequest.prototype.open === wrapper) XMLHttpRequest.prototype.open=nativeOpen;
      if (window.fetch === fetchWrapper) window.fetch=nativeFetch;
      if (changed && idFromURL() === id && p.isConnected) {
        if (wasOn && old) safely(()=>p.setOption('captions','track',old));
        if (!wasOn) {
          if (cc?.getAttribute('aria-pressed')==='true') cc.click();
          else if (!cc) safely(()=>p.setOption('captions','track',{}));
        }
      }
    }
  }
  async function load(id, forced, current, target) {
    const key = id+':'+target+(forced?':manual':':auto');
    if (cache.has(key)) return cache.get(key);
    let p, tracks, info, lang='', title='';
    for (let attempt=0;attempt<36 && current();attempt++) {
      p=player();
      if (p && !p.matches('.ad-showing,.ad-interrupting')) {
        const live = safely(()=>p.getPlayerResponse());
        const init = window.ytInitialPlayerResponse;
        const data = safely(()=>p.getVideoData());
        const same = r=>r?.videoDetails?.videoId===id;
        const resp = same(live) ? live : same(init) ? init : null;
        const vid = data?.video_id || data?.videoId;
        if ((!vid || vid===id) && (resp || vid===id)) {
          info = resp?.captions?.playerCaptionsTracklistRenderer;
          tracks = info?.captionTracks || (same(init) && init?.captions?.playerCaptionsTracklistRenderer?.captionTracks) || safely(()=>p.getOption('captions','tracklist')) || [];
          lang=sourceLanguage(p,data,resp,info,tracks);
          title=String(resp?.videoDetails?.title || data?.title || '').slice(0,180);
          if (attempt<4 && lang!=='en' && tracks.length) { await wait(180);continue; }
          if (tracks.length || attempt>15) break;
        }
      }
      await wait(150);
    }
    if (!p || !current() || !tracks) return {error:'Oynatıcı henüz hazır değil. Yeniden deneyin.'};
    const en = tracks.filter(t=>language(t)==='en').sort((a,b)=>Number(a.kind==='asr')-Number(b.kind==='asr'));
    const humanTarget = tracks.find(t=>language(t)===target && t.kind!=='asr');
    const english = lang==='en' || (!lang && en.length>0);
    if (!forced && !english) return {skip:true, lang, title, reason:lang ? 'Algılanan dil '+lang.toUpperCase()+'. Dublaj için tıklayın.' : 'Dil belirlenemedi. İngilizceyse bu videoda başlatın.'};
    for (const track of [humanTarget, ...en.slice(0,2)].filter(Boolean)) {
      if (!current()) break;
      const code=language(track);
      const url=captionURL(track.baseUrl,id,code);
      if (url) url.searchParams.set('fmt','json3');
      let rows=await read(url);
      if (!rows.length && current()) rows=await fromPlayer(p,track,id,code,current);
      if (rows.length && current()) {
        const result={rows, lang:code, auto:track.kind==='asr'};
        cache.set(key,result);
        if (cache.size>3) cache.delete(cache.keys().next().value);
        return result;
      }
    }
    return {listen:true, lang:'en'};
  }
  document.addEventListener('dublaj-request',async event=>{
    const request = safely(()=>JSON.parse(event.detail));
    const id=idFromURL();
    if (!id || request?.id!==id || !/^[\w-]{6,32}$/.test(id) || typeof request.ticket !== 'string' || request.ticket.length>80) return;
    if (typeof request.target!=='string' || !/^(?:[a-z]{2}|zh-Hans|zh-Hant)$/.test(request.target)) return;
    if (busy && busy.id===id && busy.ticket===request.ticket) return;
    const state = busy = {id,ticket:request.ticket};
    const current=()=>busy===state && idFromURL()===id;
    let answer;
    try { answer=await load(id,request.force===true,current,request.target); }
    catch { answer={error:'Altyazılar okunamadı. Videoyu yeniden yükleyin.'}; }
    if (current()) document.dispatchEvent(new CustomEvent('dublaj-response',{detail:JSON.stringify({...answer,id,ticket:request.ticket})}));
    if (busy===state) busy=null;
  });
  document.addEventListener('dublaj-cancel',()=>{busy=null;});
})();
