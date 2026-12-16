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
      for (let j=0;j<list.length;j++) words.push({t:list[j],s:at(j),e:at(j+1),boundary:j===list.length-1});
    });
    let buf=[], cues=[];
    function flush() {
      if (!buf.length) return;
      const text=buf.map(w=>w.t).join(' ').replace(/\s+([,.!?。！？，،؟।])/g,'$1');
      if (/[\p{L}\p{N}]/u.test(text)) cues.push({text,start:buf[0].s,end:buf.at(-1).e});
      buf=[];
    }
    for (let i=0;i<words.length;i++) {
      const w=words[i], next=words[i+1];
      buf.push(w);
      const length=w.e-buf[0].s, gap=next?next.s-w.e:Infinity;
      const full=/[.!?…。！？؟।]["'”)]*$/.test(w.t) && !/^(Dr|Mr|Mrs|Ms|St|Prof|e\.g|i\.e|[A-Z])\.$/.test(w.t);
      if (gap>.78 || (full && length>=1.35) || length>=9 || buf.length>=28 ||
          (length>=5.4 && (w.boundary || /[,;:،，、；]$/.test(w.t))) || (gap>.35 && length>=4.2)) flush();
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
  function clock(cue,time,seconds,speed) {
    const stretch=Math.max(.96,seconds/Math.max(.05,cue.end-cue.start-.045));
    return {offset:Math.max(0,(time-cue.start)*stretch),rate:Math.max(.25,Math.min(4,stretch*speed))};
  }
  return {clean,timeline,indexAt,clock};
})();
if (typeof module!=='undefined' && module.exports) module.exports=DublajTiming;
