'use strict';
const el=id=>document.getElementById(id);
let tab, running=false;
async function refresh(op='state') {
  let info;
  try { info=await chrome.tabs.sendMessage(tab.id,{op,enabled:!running}); } catch {}
  el('status').textContent=info?.status || 'YouTube’da bir video açın. Açık bir sekmeniz varsa sayfayı yenileyin.';
  running=!!info?.running;
  el('change').hidden=!info?.id;
  el('change').textContent=running?'Orijinal sese dön':'Türkçe dinle';
  el('change').classList.toggle('back',running);
}
async function init() {
  [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  const prefs=await chrome.storage.local.get({automatic:true,subtitles:false,gain:1});
  for (const key of ['automatic','subtitles']) {
    el(key).checked=prefs[key];
    el(key).onchange=async()=>{await chrome.storage.local.set({[key]:el(key).checked});setTimeout(()=>refresh(),100);};
  }
  el('gain').value=Math.round(prefs.gain*100);
  el('value').textContent='%'+el('gain').value;
  el('gain').oninput=()=>{
    el('value').textContent='%'+el('gain').value;
    chrome.storage.local.set({gain:Number(el('gain').value)/100});
  };
  el('change').onclick=()=>refresh('toggle');
  await refresh();
  setInterval(()=>refresh(),1300);
  const state=await chrome.runtime.sendMessage({op:'status'}).catch(()=>null);
  const ok=!!(state?.ok && state.voice && state.translate);
  el('voice').textContent=ok?'Mac bağlı · '+state.voice:state?.error || 'Mac’te Dublaj uygulamasını açıp kurulumu tamamlayın.';
  el('voice').parentElement.classList.toggle('ok',ok);
}
init();
