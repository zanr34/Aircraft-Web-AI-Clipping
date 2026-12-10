const assert=require('node:assert/strict');const a=require('../js/browser-intelligence.js');
const dark=new Uint8ClampedArray(8),light=new Uint8ClampedArray([0,0,0,255,255,255,255,255]);assert.ok(a.frameDelta(dark,light,2,1).x>.5);
const rows=a.candidates(Array.from({length:30},(_,t)=>({t,audio:t>=15?.3:.01,motion:t>=15?.4:.01,x:.8,y:.4})),30,10);assert.ok(rows.length&&rows[0].start>=10&&rows[0].score>70);
assert.equal(a.review('Kamera kamera merekam video. Bagaimana hasilnya?').keywords[0],'kamera');assert.ok(a.srt([{start:1.2,end:2,text:'Halo'}]).includes('00:00:01,200 --> 00:00:02,000'));console.log('Browser analysis unit tests passed.');
