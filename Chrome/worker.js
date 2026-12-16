'use strict';
// One short-lived native port for all tabs. Neither captions nor audio go to a server.
let port = null, serial = 0, expiry;
const calls = new Map();
const offline = 'Mac’te Dublaj uygulamasını açıp Chrome bağlantısını kurun.';
function reset(channel, message) {
  if (port !== channel) return;
  port = null;
  for (const call of calls.values()) {
    clearTimeout(call.timer);
    call.send({ok:false, error: message});
  }
  calls.clear();
  try { channel.disconnect(); } catch {}
}
function connect() {
  if (port) return port;
  const channel = chrome.runtime.connectNative('local.dublaj.mac');
  port = channel;
  channel.onDisconnect.addListener(() => { void chrome.runtime.lastError; reset(channel,offline); });
  channel.onMessage.addListener(msg => {
    const call = calls.get(msg.id);
    if (!call || channel !== port) return;
    if (msg.part) call.parts.push(msg.part);
    if (msg.more) return;
    clearTimeout(call.timer);
    calls.delete(msg.id);
    delete msg.part;
    call.send({...msg, parts:call.parts});
    if (!calls.size) expiry = setTimeout(() => reset(channel, offline), 45000);
  });
  return channel;
}
const version=chrome.runtime.getManifest().version;
const validTarget=target=>typeof target==='string' && /^(?:[a-z]{2}|zh-Hans|zh-Hant)$/.test(target) && target!=='en';
function native(q,send) {
  if (calls.size >= 12) { send({ok:false,error:'Ses sırası dolu. Birkaç saniye sonra yeniden deneyin.'}); return; }
  clearTimeout(expiry);
  const id=++serial;
  try {
    const channel=connect();
    const timer=setTimeout(()=>reset(channel,'Mac zamanında yanıt vermedi.'),20000);
    calls.set(id,{timer,send,parts:[]});
    channel.postMessage({...q,id,version});
  } catch {
    if (port && calls.has(id)) reset(port,offline);
    else send({ok:false,error:offline});
  }
}
// Let the setup window confirm that Chrome actually loaded this version.
const hello=()=>native({op:'profile'},()=>{});
chrome.runtime.onInstalled.addListener(hello);
chrome.runtime.onStartup.addListener(hello);
chrome.runtime.onMessage.addListener((m, sender, send) => {
  if (sender.id !== chrome.runtime.id) return;
  const popup = sender.url === chrome.runtime.getURL('popup.html');
  if (!popup && (!['https://www.youtube.com','https://m.youtube.com'].includes(sender.origin) || sender.frameId !== 0)) return;
  const q={op:m?.op};
  if (q.op==='render' && !popup && validTarget(m.target) && typeof m.text==='string' && m.text.length<=800 && ['en',m.target].includes(m.lang)) {
    q.text=m.text;
    q.lang=m.lang;
    q.target=m.target;
  } else if (q.op==='listen' && !popup && validTarget(m.target) && typeof m.pcm==='string' && m.pcm.length<=640000 && /^[0-9a-z+/]+=*$/i.test(m.pcm)) {
    q.pcm=m.pcm;
    q.target=m.target;
  } else if (q.op==='language' && !popup && typeof m.text==='string' && m.text.length<=180) {
    q.text=m.text;
  } else if (q.op==='choose' && popup && validTarget(m.target)) {
    q.target=m.target;
  } else if (!['profile','status'].includes(q.op) && !(popup && q.op==='catalog')) return;
  native(q,response=>{
    if (q.op==='choose' && response.ok && !response.setup) {
      chrome.storage.local.set({dubbing:{target:response.target,selection:response.selection,changed:Date.now()}});
    }
    send(response);
  });
  return true;
});
