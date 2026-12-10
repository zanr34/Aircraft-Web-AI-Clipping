/* Small, deterministic local analysis helpers (not a generative model). */
(function(root){
'use strict';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function frameDelta(old,now,w,h){
 if(!old)return {motion:0,x:.5,y:.5};
 let sum=0,xs=0,ys=0;
 for(let i=0;i<w*h;i++){let d=0;for(let c=0;c<3;c++)d+=Math.abs(now[i*4+c]-old[i*4+c]);d/=765;sum+=d;xs+=d*(i%w+.5)/w;ys+=d*(Math.floor(i/w)+.5)/h;}
 return {motion:sum/(w*h),x:sum>.01?xs/sum:.5,y:sum>.01?ys/sum:.5};
}
function candidates(samples,duration,target){
 if(!samples.length||!Number.isFinite(duration)||duration<=0)return [];
 const len=Math.min(target,duration),step=Math.max(1,len/3),rows=[];
 const peak=Math.max(.015,...samples.map(s=>s.audio||0)),motionPeak=Math.max(.025,...samples.map(s=>s.motion||0));
 for(let a=0;a<=duration-len+.01;a+=step){const b=Math.min(duration,a+len),group=samples.filter(s=>s.t>=a&&s.t<b);if(!group.length)continue;
 const mean=k=>group.reduce((n,s)=>n+(s[k]||0),0)/group.length;
 const energy=clamp(mean('audio')/peak,0,1),movement=clamp(mean('motion')/motionPeak,0,1);
 const score=Math.round(100*(.6*energy+.4*movement));
 const weight=group.reduce((n,s)=>n+(s.motion||0),0);
 rows.push({start:a,end:b,score,energy,movement,x:weight>.02?group.reduce((n,s)=>n+s.x*s.motion,0)/weight:.5,y:weight>.02?group.reduce((n,s)=>n+s.y*s.motion,0)/weight:.5});
 }
 const chosen=[];rows.sort((a,b)=>b.score-a.score||a.start-b.start);
 for(const r of rows){if(chosen.every(q=>Math.min(q.end,r.end)-Math.max(q.start,r.start)<len*.5))chosen.push(r);if(chosen.length===3)break;}
 return chosen;
}
function review(text){
 const clean=String(text).trim().slice(0,4000);
 const parts=clean.split(/(?<=[.!?])\s+|\n+/).filter(Boolean);
 const stop=new Set('yang dan atau untuk dari dengan pada adalah ini itu aku kamu saya kita dia akan dalam the and for with this that you are'.split(' '));
 const counts=new Map();for(const word of clean.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)||[]){if(!stop.has(word))counts.set(word,(counts.get(word)||0)+1);}
 const keywords=[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,5).map(x=>x[0]);
 const hook=parts.sort((a,b)=>((/\?|!|\d/.test(b)?2:0)+(b.length<120?1:0))-((/\?|!|\d/.test(a)?2:0)+(a.length<120?1:0)))[0]||'';
 return {hook:hook.slice(0,160),keywords,visuals:keywords.slice(0,3).map(k=>'Ilustrasi atau footage relevan: '+k)};
}
function stamp(s){const n=Math.max(0,Math.round(s*1000));return [Math.floor(n/3600000),Math.floor(n/60000)%60,Math.floor(n/1000)%60].map(v=>String(v).padStart(2,'0')).join(':')+','+String(n%1000).padStart(3,'0');}
function srt(chunks){return chunks.map((c,i)=>(i+1)+'\n'+stamp(c.start)+' --> '+stamp(c.end)+'\n'+c.text+'\n').join('\n');}
const api={frameDelta,candidates,review,srt,clamp};if(typeof module!=='undefined')module.exports=api;else root.AirCraftIntelligence=api;
})(globalThis);