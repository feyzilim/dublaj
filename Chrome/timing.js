'use strict';
const DublajTiming = (() => {
  function clean(input) {
    return input.replace(/^\s*(?:çeviri|çevirmen|translator|reviewer|gözden geçirme|translated by|subtitles by)\s*[:：].*$/iu,'')
      .replace(/(?:\[|\()(?:[^\]\)]{0,22}\s)?(?:kahkahalar|alkışlar|gülüşmeler|music|applause|cheering|laughter|laughs|müzik|alkış|kahkaha)(?:\]|\))/giu,' ')
      .replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"')
      .replace(/<[^>]*>/g,' ').replace(/(?:\[|\()(?:music|laughter|applause|sighs?|cheers?|inaudible|foreign|silence|müzik|alkış|kahkaha)(?:\]|\))/giu,' ')
      .replace(/(^|\s)>>\s*/g,' ').replace(/[♪♫♬]/g,' ').replace(/\s+/g,' ').trim();
  }
  // Build semantic units instead of translating each rolling YouTube caption.
  // Word offsets are exact for ASR tracks. A manual caption is interpolated only
  // when it needs to be divided into more than one spoken sentence.
  function timeline(rows, auto=false, duration=Infinity) {
    let lines=[];
    for (const row of rows) {
      if (!Number.isFinite(row.start) || row.start<0 || row.start>=duration || !Array.isArray(row.segs)) continue;
      const text=clean(row.segs.map(x=>x[1]).join(''));
      if (!/[\p{L}\p{N}]/u.test(text)) continue;
      const prev=lines.at(-1);
      if (prev && prev.text===text && Math.abs(prev.start-row.start)<.25) continue;
      lines.push({...row,text});
    }
    lines.sort((a,b)=>a.start-b.start);
    const words=[];
    lines.forEach((line,i)=>{
      const {start,segs,text}=line;
      const list=text.split(' ');
      const next=lines[i+1]?.start ?? duration;
      const limit=Number.isFinite(line.dur) && line.dur>0 ? Math.min(18,line.dur) : Math.min(8,Math.max(.9,list.length*.45));
      const hasMarks=segs.some(s=>s[0]>0);
      const estimates = [];
      if (hasMarks) {
        for (const [offset,word] of segs) {
          const s=clean(word);
          if (s) for (const _ of s.split(' ')) estimates.push(start+Math.max(0,Number(offset)||0));
        }
      }
      const timed=hasMarks && estimates.length===list.length;
      const actual = auto && timed ? Math.max(.5,estimates.at(-1)-start+.55) : limit;
      const end=Math.max(start+.05,Math.min(start+limit,next,start+actual,duration));
      const at = j=>j>=list.length ? end : timed ? Math.min(end,estimates[j]) : start+(end-start)*j/list.length;
      for (let j=0;j<list.length;j++) {
        const s=at(j), nextWord=at(j+1);
        // A long gap in a word-timed row is a pause, not a long vowel.
        const e=timed && nextWord-s>1.15 ? s+.5 : nextWord;
        words.push({t:list[j],s,e,boundary:j===list.length-1});
      }
    });
    let buf=[], cues=[];
    function flush() {
      if (!buf.length) return;
      const text=buf.map(w=>w.t).join(' ').replace(/\s+([,.!?。！？，،؟।])/g,'$1');
      if (/[\p{L}\p{N}]/u.test(text)) cues.push({text,start:buf[0].s,end:buf.at(-1).e});
      buf=[];
    }
    const sentence=w=>/[.!?…。！？؟।]["'”)]*$/.test(w.t) &&
      !/^(?:Dr|Mr|Mrs|Ms|St|Prof|e\.g|i\.e|[A-Z]|(?:[A-Za-z]\.)+[A-Za-z])\.$/.test(w.t);
    for (let i=0;i<words.length;i++) {
      const w=words[i], next=words[i+1];
      buf.push(w);
      const length=w.e-buf[0].s, gap=next?next.s-w.e:Infinity;
      // Prefer the end of a thought over an arbitrary rolling-caption break.
      // In particular, keep "do not" together with the following verb.
      const soft=length>=5.4 && (w.boundary || /[,;:،，、；]$/.test(w.t));
      const close=soft && words.slice(i+1,i+9).some(u=>u.e-buf[0].s<=8.6 && sentence(u));
      if (gap>.78 || (sentence(w) && length>=1.35) || length>=9 || buf.length>=28 ||
          (soft && !close) || (gap>.35 && length>=4.2)) flush();
    }
    flush();
    // Merge extremely short overlaps and give a line a little breathing room
    // in the silence before the next one, without moving the next start.
    const output=[];
    for (const cue of cues) {
      const p=output.at(-1);
      if (p && cue.start-p.start<.55 && p.text.length+cue.text.length<380) {
        p.text+=' '+cue.text;
        p.end=Math.max(p.end,cue.end);
      } else output.push(cue);
    }
    return output.map((c,i)=>{
      const next=output[i+1]?.start ?? duration;
      const end=Math.min(next,duration,Math.max(c.start+.9,c.end+.48));
      return {...c,end};
    }).filter(c=>c.end>c.start+.03);
  }
  function indexAt(cues,time) {
    let low=0,high=cues.length;
    while (low<high) {
      const mid=(low+high)>>>1;
      if (cues[mid].end<=time) low=mid+1;
      else high=mid;
    }
    return low;
  }
  // All scheduling is in media time. A 2x video consumes a two-second
  // window in one wall-clock second without changing the synthesized WAV.
  const breath=.085;
  function limit(cues,i,duration=Infinity) {
    return Math.min(cues[i].end+.72,cues[i+1]?.start??Infinity,duration);
  }
  function budget(cues,i,duration) {
    return Math.max(.25,limit(cues,i,duration)-cues[i].start-breath);
  }
  function windowFor(cues,i,seconds,following,previousEnd=0,duration=Infinity) {
    const cue=cues[i], next=cues[i+1];
    const start=Math.max(cue.start,previousEnd);
    let stop=limit(cues,i,duration);
    // Share only measured spare time. A late sentence never propagates
    // through a chain of dense cues or crosses the end of the video.
    if (next && stop===next.start && following>0) {
      const spare=next.end-next.start-following-breath;
      stop+=Math.max(0,Math.min(.28,spare,(next.end-next.start)*.15));
    }
    const end=Math.min(duration,Math.max(cue.end,Math.min(stop,start+seconds+breath)));
    return {start,end};
  }
  const clampRate=r=>Math.max(.25,Math.min(4,r));
  function clock(cue,time,seconds,speed) {
    const room=cue.end-cue.start;
    const stretch=Math.max(1,seconds/Math.max(.05,room-Math.min(breath,room*.08)));
    return {offset:Math.max(0,(time-cue.start)*stretch),rate:clampRate(stretch*speed)};
  }
  function correction(offset,position,rate) {
    const delta=offset-position;
    // Ignore ordinary frame jitter, ease back into sync after a decoder
    // delay, and reserve a position jump for a real discontinuity.
    const seek=Math.abs(delta)>Math.max(.36,.28*rate);
    const trim=seek || Math.abs(delta)<.055 ? 0 : Math.max(-.045,Math.min(.045,delta*.35));
    return {seek,rate:clampRate(rate*(1+trim))};
  }
  function liveRate(seconds,duration,late,speed) {
    const pace=Math.max(1,seconds/Math.max(.5,duration));
    const catchUp=Math.max(0,Math.min(.16,(late-.6)*.07));
    return clampRate(speed*Math.min(1.38,pace+catchUp));
  }
  function phraseReady(samples,lastVoice) {
    const elapsed=samples/16000, quiet=(samples-lastVoice)/16000;
    return elapsed>=4.2 || (elapsed>=3 && quiet>=.08) ||
      (elapsed>=2 && quiet>=.14) || (elapsed>=1.2 && quiet>=.23) || quiet>=.5;
  }
  return {clean,timeline,indexAt,clock,budget,windowFor,correction,liveRate,phraseReady};
})();
if (typeof module!=='undefined' && module.exports) module.exports=DublajTiming;
