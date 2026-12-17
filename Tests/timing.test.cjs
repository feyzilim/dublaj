const { test } = require('node:test');
const assert = require('node:assert/strict');
const {timeline,clock,indexAt,clean,budget,windowFor,correction,liveRate,phraseReady} = require('../Chrome/timing.js');
const row = (start,dur,text)=>({start,dur,segs:[[0,text]]});
test('Noise, tags, whitespace and speaker markers',()=>{
  assert.equal(clean(' >> <i>Hello</i>  [Music] (applause) world! ♪'),'Hello world!');
  assert.equal(clean('Merhaba [Müzik] &amp; yolculuk'),'Merhaba & yolculuk');
  assert.equal(timeline([row(0,5,'[Music]')]).length,0);
  assert.equal(clean('Çeviri: Örnek Kişi'), '');
  assert.equal(clean('(Kahkahalar) Merhaba'), 'Merhaba');
});
test('Combines incomplete fragments and retains negations',()=>{
  const c=timeline([row(0,2,'Please do not'),row(2,2,'turn it off.'),row(4,2,'Wait for it.')]);
  assert.deepEqual(c.map(i=>i.text),['Please do not turn it off.','Wait for it.']);
  assert.equal(c[0].end,4); assert.equal(c[1].start,4);
});
test('Word timings on overlapping rolling captions',()=>{
  const c=timeline([{start:0,dur:6,segs:[[0,'One'],[.34,' word'],[1.56,' here.']]},row(2.18,4,'Another thought.')],true,6);
  assert.equal(c[0].text,'One word here.');
  assert.equal(c[0].end,c[1].start);
  assert.ok(c.at(-1).end<=6);
});
test('Order, duplicates, invalid data and silence',()=>{
  const c=timeline([row(12,3,'The example ends.'),row(3,2,'First sentence.'),row(3,2,'First sentence.'),row(-1,1,'no'),row(NaN,1,'bad')]);
  assert.equal(c.length,2);
  assert.equal(indexAt(c,0),0);
  assert.equal(indexAt(c,4),0);
  assert.equal(indexAt(c,7),1);
  assert.equal(indexAt(c,13),1);
  assert.equal(indexAt(c,50),2);
  assert.equal(indexAt(c,3),0);
});
test('Seeking keeps the spoken position independent of playback speed',()=>{
  const cue={start:4,end:9}, a=clock(cue,6,6.5,1), b=clock(cue,6,6.5,1.5);
  assert.equal(b.rate,a.rate*1.5);
  assert.equal(a.offset,b.offset);
  assert.equal(a.offset,2*a.rate);
  assert.equal(clock(cue,4,2,1).offset,0);
  assert.equal(clock(cue,4,2,1).rate,1);
});
test('A negation and its verb survive a long rolling break',()=>{
  const rows=[row(0,5.5,'While this update is still in progress, do not'),
              row(5.5,2.3,'turn off your computer.'),row(7.8,2.1,'Please wait.')];
  assert.deepEqual(timeline(rows).map(c=>c.text),[
    'While this update is still in progress, do not turn off your computer.', 'Please wait.']);
  const words=[{start:0,dur:9,segs:[[0,'Today'],[.45,' matters'],[3.7,' even'],[4.1,' more.']]}];
  assert.deepEqual(timeline(words,true).map(c=>c.text),['Today matters','even more.']);
});
test('Use available silence before speeding up or shifting a later cue',()=>{
  const cues=[{start:0,end:2.2},{start:3.5,end:6}];
  assert.ok(budget(cues,0)>2.64);
  const first=windowFor(cues,0,2.64,2.2);
  assert.ok(first.end>2.64 && first.end<3.5);
  assert.equal(clock(first,1,2.64,1).rate,1);
  assert.equal(windowFor(cues,1,1,0,first.end,6).start,3.5);
  assert.equal(windowFor(cues,1,4,0,first.end,6).end,6);
  assert.equal(cues[0].end,2.2);
});
test('Adjacent speech borrows a bounded amount and repays it immediately',()=>{
  const cues=[{start:0,end:2.2},{start:2.2,end:5.5},{start:5.5,end:9}];
  const a=windowFor(cues,0,2.4,2.1);
  const b=windowFor(cues,1,2.1,3.4,a.end);
  assert.ok(a.end<=2.48+1e-8 && a.end>2.4);
  assert.equal(a.end,b.start);
  assert.equal(b.end,5.5);
  assert.ok(clock(a,1,2.4,1).rate<1.01);
  assert.equal(clock(b,3.1,2.1,1).rate,1);
  assert.equal(windowFor(cues,0,2.4,3.4).end,2.2);
  assert.equal(windowFor(cues,0,2.4,undefined).end,2.2);
  assert.equal(indexAt([a,b,cues[2]],2.25),0);
});
test('Seek and rate changes preserve the clock over thousands of varied cues',()=>{
  let previous=0;
  const n=4000,duration=n*2;
  const cues=Array.from({length:n},(_,i)=>({start:2*i,end:2*i+1+(i%3)*.5}));
  const length=i=>.75+(i%7)*.36;
  const windows=cues.map((c,i)=>{
    const w=windowFor(cues,i,length(i),length(i+1),previous,duration);
    assert.ok(w.start>=previous && w.end>w.start && w.end<=duration);
    assert.ok(w.start-c.start<.281);
    const a=clock(w,w.start+.5,length(i),.75);
    const b=clock(w,w.start+.5,length(i),2);
    assert.equal(a.offset,b.offset);
    assert.ok(w.start+length(i)/(a.rate/.75)<=w.end);
    previous=w.end;
    return w;
  });
  for(let i=0;i<n;i++) assert.equal(indexAt(windows,windows[i].start),i);
});
test('Small decoder drift adjusts tempo without a position jump',()=>{
  assert.deepEqual(correction(1,.973,1),{seek:false,rate:1});
  assert.ok(correction(1,.85,1).rate>1 && correction(1,.85,1).rate<=1.045);
  assert.ok(correction(1,1.12,1).rate<1);
  assert.equal(correction(1,.85,1).seek,false);
  assert.equal(correction(1,.2,1).seek,true);
});
test('Live speech follows media speed and cuts at progressively shorter pauses',()=>{
  assert.equal(liveRate(1.9,2.2,.35,1.5),1.5);
  assert.equal(liveRate(2.4,2.2,1,.75),.75*liveRate(2.4,2.2,1,1));
  assert.equal(liveRate(6,2,4,1),1.38);
  assert.equal(phraseReady(16000,14800),false);
  assert.equal(phraseReady(22000,16000),true);
  assert.equal(phraseReady(35000,32500),true);
  assert.equal(phraseReady(50000,48500),true);
  assert.equal(phraseReady(68000,68000),true);
});
test('Long ASR tracks stay sorted, bounded and non-overlapping',()=>{
  const c=timeline(Array.from({length:3200},(_,i)=>row(i*2,4,'Now this is a test')),true,6400);
  assert.ok(c.length>800);
  for(let i=1;i<c.length;i++) {
    assert.ok(c[i].start>=c[i-1].end);
    assert.equal(indexAt(c,c[i].start+.01),i);
  }
});
test('Chinese, Arabic and Hindi sentences keep their boundaries',()=>{
  const lines=['你好。','كيف الحال؟','नमस्ते।','早上好！'];
  const cues=timeline(lines.map((s,i)=>row(2*i,2,s)));
  assert.deepEqual(cues.map(c=>c.text),lines);
});
