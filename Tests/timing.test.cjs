const { test } = require('node:test');
const assert = require('node:assert/strict');
const {timeline,clock,indexAt,clean} = require('../Chrome/timing.js');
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
  assert.equal(clock(cue,4,2,1).rate,.96);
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
