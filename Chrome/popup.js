'use strict';
const el=id=>document.getElementById(id);
let tab,running=false,english=false,profile,languages=[],switching=false;
const t=(tr,en)=>english?en:tr;
const message=m=>chrome.runtime.sendMessage(m).catch(()=>null);
const names=new Intl.DisplayNames(['en'],{type:'language'});
const label=l=>english?names.of(l.id):l.menu;
function volume() {
  el('value').textContent=english?el('gain').value+'%':'%'+el('gain').value;
}
function localize() {
  document.documentElement.lang=t('tr','en');
  for (const [id,value] of Object.entries({
    locale:t('English','Türkçe'),now:t('BU VİDEO','THIS VIDEO'),targetLabel:t('Dublaj dili','Dub language'),
    autoLabel:t('Otomatik seslendir','Dub automatically'),autoNote:t('İngilizce videolar açıldığında','When you open an English video'),
    textLabel:t('Çevrilmiş metni göster','Show translated captions'),volumeLabel:t('Dublaj sesi','Dub volume')
  })) el(id).textContent=value;
  volume();
  if (profile!==undefined) display();
}
function display() {
  const select=el('target');
  const available=languages.length>0;
  const ok=!!(profile?.ok && profile.voice && profile.translate && available);
  const voice=profile?.voice?.replace('Geliştirilmiş',t('Geliştirilmiş','Enhanced')).replace('Standart',t('Standart','Standard'));
  el('voice').textContent=ok?t('Mac bağlı · ','Mac connected · ')+voice:
    t('Mac’te Dublaj’ı açıp kurulumu tamamlayın.','Open Dublaj on your Mac to finish setup.');
  el('voice').parentElement.classList.toggle('ok',ok);
  el('code').textContent=profile?.code || '···';
  select.replaceChildren();
  select.disabled=!available || switching;
  if (!available) { select.add(new Option(t('Bağlantı bekleniyor','Waiting for connection'),''));return; }
  for (const ready of [true,false]) {
    const group=document.createElement('optgroup');
    group.label=ready?t('Kullanıma hazır','Ready to use'):t('Mac’te indir','Download on Mac');
    const list=languages.filter(l=>l.ready===ready).sort((a,b)=>label(a).localeCompare(label(b),t('tr','en')));
    for (const item of list) group.append(new Option(label(item),item.id));
    if (list.length) select.append(group);
  }
  select.value=profile.target;
}
function englishState(info) {
  if (info.state==='error') return 'Check your language downloads in Dublaj and try again.';
  if (!info.running) return 'Original audio';
  if (info.mode==='listen') return 'Live speech recognition · A few seconds behind';
  return info.mode==='cues'?'Dubbing active':'Preparing audio…';
}
async function refresh(op='state') {
  let info;
  try { info=await chrome.tabs.sendMessage(tab.id,{op,enabled:!running}); } catch {}
  el('status').textContent=info?.id?(english?englishState(info):info.status):
    t('YouTube’da bir video açın. Açık bir sekmeniz varsa sayfayı yenileyin.','Open a YouTube video or reload your existing tab.');
  running=!!info?.running;
  el('change').hidden=!info?.id;
  el('change').textContent=running?t('Orijinal sese dön','Play original audio'):t('Dublajı aç','Start dubbing');
  el('change').classList.toggle('back',running);
}
async function init() {
  [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  const prefs=await chrome.storage.local.get({automatic:true,subtitles:false,gain:1,englishUI:!navigator.language.startsWith('tr')});
  english=prefs.englishUI;
  el('gain').value=Math.round(prefs.gain*100);
  localize();
  el('locale').onclick=()=>{
    english=!english;
    chrome.storage.local.set({englishUI:english});
    localize();refresh();
  };
  for (const key of ['automatic','subtitles']) {
    el(key).checked=prefs[key];
    el(key).onchange=async()=>{await chrome.storage.local.set({[key]:el(key).checked});setTimeout(()=>refresh(),100);};
  }
  el('gain').oninput=()=>{
    volume();
    chrome.storage.local.set({gain:Number(el('gain').value)/100});
  };
  el('change').onclick=()=>refresh('toggle');
  el('target').onchange=async()=>{
    const target=el('target').value;
    switching=true;
    el('target').disabled=true;
    el('hint').textContent='';
    const result=await message({op:'choose',target});
    if (result?.setup) el('hint').textContent=t('Dublaj penceresinde indirmeyi tamamlayın.','Finish the download in the Dublaj window.');
    else if (result?.ok) profile=result;
    else el('hint').textContent=t('Mac’te Dublaj’ı açıp dili seçin.','Open Dublaj on your Mac to select this language.');
    switching=false;
    display();refresh();
  };
  refresh();
  setInterval(()=>refresh(),1300);
  profile=await message({op:'catalog'});
  languages=profile?.languages || [];
  display();
}
init();
