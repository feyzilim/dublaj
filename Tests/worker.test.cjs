const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const manifest=require('../Chrome/manifest.json');
const script=fs.readFileSync(require.resolve('../Chrome/worker.js'),'utf8');
function setup() {
  const posts=[], updates=[], listeners={}, channels=[], timers=new Map();
  const capture=name=>({addListener:fn=>listeners[name]=fn});
  function connectNative() {
    const events={};
    channels.push(events);
    return {postMessage:q=>posts.push(q),disconnect:()=>{},
      onDisconnect:{addListener:fn=>events.disconnect=fn},onMessage:{addListener:fn=>events.answer=fn}};
  }
  const root='chrome-extension://fixture/';
  const chrome={runtime:{id:'fixture',getURL:s=>root+s,getManifest:()=>manifest,
    connectNative,onInstalled:capture('install'),onStartup:capture('start'),onMessage:capture('send')},
    storage:{local:{set:obj=>updates.push(obj)}}};
  vm.runInNewContext(script,{chrome,clearTimeout:fn=>timers.delete(fn),setTimeout:(fn,ms)=>{timers.set(fn,ms);return fn;}});
  const page={id:'fixture',origin:'https://www.youtube.com',frameId:0};
  const popup={id:'fixture',url:root+'popup.html'};
  return {posts,updates,page,popup,channels,timers,...listeners,answer:msg=>channels.at(-1).answer(msg)};
}
test('A manual start after idle opens a fresh native channel without the app',()=>{
  const {channels,timers,posts,send,page,popup,answer}=setup();
  send({op:'profile'},page,()=>{});
  answer({id:posts[0].id,ok:true});
  const idle=[...timers].find(([,ms])=>ms===45000)[0];
  idle();
  const replies=[];
  send({op:'catalog'},popup,msg=>replies.push(msg));
  send({op:'status'},page,msg=>replies.push(msg));
  assert.equal(channels.length,2);
  channels[0].disconnect();
  assert.equal(replies.length,0);
  for(const q of posts.slice(1)) answer({id:q.id,ok:true});
  assert.equal(replies.length,2);
  assert.ok(replies.every(r=>r.ok));
});
test('Interrupted speech is retried once and never includes a partial old WAV',()=>{
  const {channels,posts,send,page,answer}=setup();
  const replies=[];
  const q={op:'render',lang:'en',target:'tr',text:'The meeting starts at three.'};
  send(q,page,r=>replies.push(r));
  answer({id:posts[0].id,ok:true,part:'old',more:true});
  channels[0].disconnect();
  assert.equal(channels.length,2);
  assert.notEqual(posts[1].id,posts[0].id);
  assert.equal(posts[1].text,q.text);
  channels[0].answer({id:posts[0].id,ok:true,part:'late'});
  answer({id:posts[1].id,ok:true,part:'fresh'});
  assert.equal(replies.length,1);
  assert.deepEqual([...replies[0].parts],['fresh']);
  send(q,page,r=>replies.push(r));
  channels[1].disconnect();
  channels[2].disconnect();
  assert.equal(channels.length,3);
  assert.equal(replies.length,2);
  assert.equal(replies[1].ok,false);
});
test('A setup or setting change is never replayed after disconnect',()=>{
  const {channels,posts,send,popup}=setup();
  let reply;
  send({op:'choose',target:'es'},popup,r=>reply=r);
  channels[0].disconnect();
  assert.equal(posts.length,1);
  assert.equal(reply.ok,false);
});
test('Pages cannot override the Mac voice or pass a model path',()=>{
  const {posts,send,page}=setup();
  send({op:'render',target:'tr',lang:'en',text:'Hello',voice:'local.ema-lightning.tr',modelPath:'test'},page,()=>{});
  assert.equal(posts.length,1);
  assert.ok(!('voice' in posts[0]) && !('modelPath' in posts[0]));
});
test('Only finite, bounded media durations reach the local voice',()=>{
  const {posts,send,page}=setup();
  for (const seconds of [1.5,NaN,Infinity,-1,21,'2',0]) {
    send({op:'render',target:'tr',lang:'en',text:'Hello',seconds},page,()=>{});
  }
  send({op:'listen',target:'tr',pcm:'AAAA',seconds:3},page,()=>{});
  assert.deepEqual(posts.map(q=>q.seconds),[1.5,...Array(6).fill(undefined),3]);
});
test('Setup handshake carries the exact extension version',()=>{
  const {posts,install,start}=setup();
  install(); start();
  assert.deepEqual(posts.map(q=>q.op),['profile','profile']);
  assert.ok(posts.every(q=>q.version===manifest.version));
});
test('Only the extension popup can request setup or persist a language',()=>{
  const {posts,updates,send,answer,page,popup}=setup();
  const change={op:'choose',target:'es'};
  for (const sender of [page,{...popup,id:'other'},{...page,frameId:3}]) send(change,sender,()=>{});
  send({op:'catalog'},page,()=>{});
  send({op:'choose',target:'../bad'},popup,()=>{});
  assert.equal(posts.length,0);
  send(change,popup,()=>{});
  answer({id:posts[0].id,ok:true,setup:true});
  assert.equal(updates.length,0);
  send(change,popup,()=>{});
  answer({id:posts[1].id,ok:true,target:'es',selection:''});
  assert.equal(updates[0].dubbing.target,'es');
});
test('A render request accepts only English or the matching target',()=>{
  const {posts,send,page}=setup();
  const q={op:'render',target:'zh-Hant',lang:'zh-Hant',text:'你好。',path:'/invalid'};
  for (const bad of [{...q,lang:'zh-Hans'},{...q,target:'bad'},{...q,text:'x'.repeat(801)}]) send(bad,page,()=>{});
  send(q,{...page,origin:'https://example.org'},()=>{});
  send(q,{...page,frameId:1},()=>{});
  send(q,page,()=>{});
  send({...q,lang:'en'},page,()=>{});
  assert.deepEqual(posts.map(q=>q.lang),['zh-Hant','en']);
  assert.ok(posts.every(q=>!('path' in q)));
});
