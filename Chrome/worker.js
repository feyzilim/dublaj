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
chrome.runtime.onMessage.addListener((m, sender, send) => {
  if (sender.id !== chrome.runtime.id) return;
  const popup = sender.url === chrome.runtime.getURL('popup.html');
  if (!popup && (!['https://www.youtube.com','https://m.youtube.com'].includes(sender.origin) || sender.frameId !== 0)) return;
  const q = {id:++serial, op:m?.op};
  if (m?.op === 'render' && !popup && typeof m.text === 'string' && m.text.length <= 800 && ['tr','en'].includes(m.lang)) {
    q.text = m.text;
    q.lang = m.lang;
  } else if (m?.op === 'listen' && !popup && typeof m.pcm === 'string' && m.pcm.length <= 640000 && /^[0-9a-z+/]+=*$/i.test(m.pcm)) {
    q.pcm = m.pcm;
  } else if (m?.op === 'language' && !popup && typeof m.text==='string' && m.text.length<=180) {
    q.text=m.text;
  } else if (m?.op !== 'status') return;
  if (calls.size >= 12) { send({ok:false,error:'Ses sırası dolu. Birkaç saniye sonra yeniden deneyin.'}); return; }
  clearTimeout(expiry);
  try {
    const channel = connect();
    const timer = setTimeout(() => reset(channel,'Mac zamanında yanıt vermedi.'), 20000);
    calls.set(q.id,{timer,send,parts:[]});
    channel.postMessage(q);
  } catch {
    if (port) reset(port,offline);
    else send({ok:false,error:offline});
    return;
  }
  return true;
});
