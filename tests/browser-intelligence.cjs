const assert=require('node:assert/strict');const a=require('../js/browser-intelligence.js');
const dark=new Uint8ClampedArray(8),light=new Uint8ClampedArray([0,0,0,255,255,255,255,255]);assert.ok(a.frameDelta(dark,light,2,1).x>.5);
const rows=a.candidates(Array.from({length:30},(_,t)=>({t,audio:t>=15?.3:.01,motion:t>=15?.4:.01,x:.8,y:.4})),30,10);assert.ok(rows.length&&rows[0].start>=10&&rows[0].score>70);
assert.equal(a.review('Kamera kamera merekam video. Bagaimana hasilnya?').keywords[0],'kamera');assert.ok(a.srt([{start:1.2,end:2,text:'Halo'}]).includes('00:00:01,200 --> 00:00:02,000'));console.log('Browser analysis unit tests passed.');

const captions=[{start:4,end:7,text:'Awal'},{start:7,end:10,text:'Akhir'},{start:12,end:13,text:'Luar'}];
assert.deepEqual(a.clipCaptions(captions,5,9),[{start:0,end:2,text:'Awal'},{start:2,end:4,text:'Akhir'}]);
assert.deepEqual(a.parseSrt('1\r\n00:00:00,000 --> 00:00:03,000\r\nHalo\r\n',5,7),[{start:5,end:7,text:'Halo'}]);
assert.equal(a.parseSrt('invalid',0,10).length,0);
assert.deepEqual(a.cropOffset({x:.8,y:.5},100,100,200,100),{x:-100,y:0});
console.log('Clip-relative SRT, subtitle import and crop offsets passed.');

const tailSamples=Array.from({length:45},(_,i)=>({t:i,audio:i>=35?1:0,motion:i>=35?1:0,x:.5,y:.5}));
assert.equal(a.candidates(tailSamples,45,30).some(c=>c.end===45),true);
assert.deepEqual(a.candidates(tailSamples,45,0),[]);
console.log('Final candidate coverage and invalid target passed.');
