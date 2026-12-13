(() => {
'use strict';
const $=id=>document.getElementById(id),v=$('video'),status=t=>$('status').textContent=t;
let sourceURL='',resultURL='',busy=false,ready=false,run=null,audio=null,source=null,dest=null,gain=null,previewEnd=null;
const ai=window.AirCraftIntelligence;let analysisBusy=false,abortAnalysis=false,asrWorker=null,asrReject=null,segmentsAI=[],graphicText='',anchor={x:.5,y:.5};
const canRender=typeof Worker==='function'&&typeof WebAssembly==='object';
const canRecord=typeof MediaRecorder!=='undefined'&&typeof HTMLCanvasElement.prototype.captureStream==='function'&&!!(window.AudioContext||window.webkitAudioContext);
const supported=canRender||canRecord;
$('encoder').options[0].disabled=!canRender;
$('encoder').options[1].disabled=!canRecord;
$('encoder').value=canRender?'mp4':'recorder';
function clearResult(){if(resultURL)URL.revokeObjectURL(resultURL);resultURL='';$('download').hidden=true;$('download').removeAttribute('href');}
function range(){const a=Number($('start').value),b=Number($('end').value);return {a,b,valid:ready&&$('start').value.trim()!==''&&$('end').value.trim()!==''&&Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>a+.1&&b<=v.duration+.02&&b-a<=30.001};}
function refresh(){const r=range();const locked=busy||analysisBusy;const audioSupported=canRender||!!(window.AudioContext||window.webkitAudioContext);$('autoClip').disabled=locked||!ready||!ai||!audioSupported;$('autoCaption').disabled=locked||!r.valid||!ai||!audioSupported||typeof Worker==='undefined'; $('stopAnalysis').hidden=!analysisBusy;for(const id of ['clipLength','language','reviewText','graphic','reframe','useTranscript','transcript'])$(id).disabled=locked;$('removeGraphic').disabled=locked||!graphicText;$('downloadSrt').disabled=locked||!r.valid||!ai?.clipCaptions(segmentsAI,r.a,r.b).length;$('importSrt').disabled=locked||!r.valid;$('clearCaptions').disabled=locked||!segmentsAI.length;for(const id of ['file','sample','ratio','caption','template','quality','encoder'])$(id).disabled=locked;for(const id of ['start','end'])$(id).disabled=!ready||locked;$('playClip').disabled=locked||!r.valid;$('export').disabled=locked||!r.valid||!supported;$('cancel').hidden=!busy;$('progress').hidden=!busy;$('duration').textContent=r.valid?(r.b-r.a).toFixed(1)+' detik dipilih':'Pilih rentang hingga 30 detik';$('rangeBar').style.left=ready?Math.max(0,Math.min(100,r.a/v.duration*100))+'%':'0';$('rangeBar').style.width=r.valid?(r.b-r.a)/v.duration*100+'%':'0';$('playhead').disabled=$('markIn').disabled=$('markOut').disabled=!ready||locked;
$('cueEditor').disabled=locked;v.controls=!locked;v.style.pointerEvents=locked?'none':'';}
function load(url,name){if(busy||analysisBusy){if(url.startsWith('blob:'))URL.revokeObjectURL(url);return;}setSegments([]);$('importSrt').value='';graphicText='';anchor={x:.5,y:.5};$('graphicPreview').hidden=true;$('graphicPreview').textContent='';applyFocus();$('candidates').replaceChildren();$('transcript').value='';$('caption').value='';$('captionPreview').textContent='';$('textReview').textContent='';$('transcriptStatus').textContent='';$('aiStatus').textContent='Pilih analisis setelah video siap.';v.pause();ready=false;previewEnd=null;clearResult();if(sourceURL)URL.revokeObjectURL(sourceURL);sourceURL=url.startsWith('blob:')?url:'';v.hidden=true;$('empty').hidden=false;$('source').textContent=name;status('Membuka video…');$('playhead').max='0';showPlayhead(0);v.preload='auto';v.src=url;v.load();refresh();}
$('file').addEventListener('change',()=>{const f=$('file').files[0];if(!f)return;if(f.size>100*1024*1024){status('Video lebih besar dari 100 MB.');$('file').value='';return;}load(URL.createObjectURL(f),f.name);});
$('sample').onclick=()=>load(v.canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"')?'media/demo.mp4':'media/demo.webm','AirCraft · Video contoh sintetis');
v.addEventListener('loadedmetadata',()=>{if(!Number.isFinite(v.duration)||v.duration<=.2||v.duration>300||!v.videoWidth){ready=false;v.hidden=true;$('empty').hidden=false;status('Video tidak didukung atau durasi melebihi 5 menit.');refresh();return;}ready=true;$('playhead').max=String(v.duration);v.hidden=false;$('empty').hidden=true;$('start').value='0';$('end').value=String(Math.min(10,v.duration));$('start').max=$('end').max=String(v.duration);status(supported?'Video siap. Pilih bagian yang ingin dipotong.':'Video siap untuk diedit. Untuk ekspor, buka editor di browser yang mendukung perekaman canvas.');refresh();});
v.addEventListener('error',()=>{ready=false;status('Format video tidak dapat dibuka di browser ini. Coba MP4 atau WebM.');refresh();});
for(const id of ['start','end'])$(id).addEventListener('input',()=>{previewEnd=null;for(const button of $('candidates').children)button.setAttribute('aria-pressed','false');clearResult();refresh();});
function stylePreview(){const r=$('ratio').value.split(':');$('view').style.aspectRatio=r.join('/');$('view').style.setProperty('--preview-ratio',Number(r[0])/Number(r[1]));applyFocus();$('captionPreview').textContent=captionAt(v.currentTime);$('captionPreview').style.color={emerald:'#75f2c0',clean:'#ffffff',bold:'#ffe26a'}[$('template').value];}
for(const id of ['ratio','caption','template'])$(id).addEventListener('input',()=>{stylePreview();clearResult();});
function seek(t){return new Promise((resolve,reject)=>{if(Math.abs(v.currentTime-t)<.02&&!v.seeking&&v.readyState>=2){resolve();return;}let timer;function clean(){clearTimeout(timer);v.removeEventListener('seeked',done);v.removeEventListener('loadeddata',done);v.removeEventListener('error',fail);}function done(){clean();resolve();}function fail(){clean();reject(new Error('Tidak dapat membuka posisi video.'));}v.addEventListener('seeked',done);v.addEventListener('error',fail);timer=setTimeout(fail,8000);if(Math.abs(v.currentTime-t)<.02&&!v.seeking){v.addEventListener('loadeddata',done,{once:true});}else v.currentTime=t;});}
$('playClip').onclick=async()=>{const r=range();if(!r.valid||busy)return;try{v.pause();await seek(r.a);previewEnd=r.b;await v.play();}catch(e){status(e.message);}};
function showPlayhead(time) {
  $('playhead').value=String(time);
  $('playheadTime').value=time.toFixed(1)+' dtk';
  $('playhead').setAttribute('aria-valuetext',time.toFixed(1)+' detik');
}
$('playhead').oninput=()=>{
  if(!ready||busy||analysisBusy)return;
  previewEnd=null;
  v.pause();
  v.currentTime=Number($('playhead').value);
  showPlayhead(v.currentTime);
};
function markBoundary(field) {
  if(!ready||analysisBusy||busy)return;
  const point=Math.min(v.duration,Math.round(v.currentTime*10)/10);
  const from=field==='start'?point:Number($('start').value);
  const to=field==='end'?point:Number($('end').value);
  if(to-from<=.1||to-from>30) {
    status('Pilih titik awal dan akhir dengan jarak lebih dari 0,1 hingga 30 detik.');
    return;
  }
  $(field).value=String(point);
  $(field).dispatchEvent(new Event('input'));
  status('Rentang klip diperbarui.');
}
$('markIn').onclick=()=>markBoundary('start');
$('markOut').onclick=()=>markBoundary('end');
v.addEventListener('timeupdate',()=>showPlayhead(v.currentTime));
v.addEventListener('timeupdate',()=>{$('captionPreview').textContent=captionAt(v.currentTime);if(!busy&&!analysisBusy&&previewEnd!==null&&v.currentTime>=previewEnd){v.pause();previewEnd=null;}});
function draw(ctx,w,h){const scale=Math.max(w/v.videoWidth,h/v.videoHeight),dw=v.videoWidth*scale,dh=v.videoHeight*scale;ctx.fillStyle='#050a12';ctx.fillRect(0,0,w,h);const focus=$('reframe').value==='smart'?anchor:{x:.5,y:.5};const offset=ai.cropOffset(focus,w,h,dw,dh);ctx.drawImage(v,offset.x,offset.y,dw,dh);drawOverlay(ctx,w,h,captionAt(v.currentTime));}
function drawOverlay(ctx,w,h,text){if(graphicText){ctx.fillStyle='#071d29e8';ctx.fillRect(w*.07,h*.08,w*.86,h*.15);ctx.fillStyle='#75f2c0';ctx.font='bold '+Math.round(w*.043)+'px system-ui';ctx.textAlign='center';ctx.fillText(graphicText,w/2,h*.16,w*.79);}const caption=text.slice(0,240);if(!caption)return;const font=Math.round(w*.06);ctx.font='bold '+font+'px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle={emerald:'#75f2c0',clean:'#ffffff',bold:'#ffe26a'}[$('template').value];ctx.strokeStyle='#071019';ctx.lineWidth=Math.max(3,font*.12);ctx.lineJoin='round';const lines=[];let line='';for(const ch of caption){if(ch==='\n'||ctx.measureText(line+ch).width>w*.84){lines.push(line);line=ch==='\n'?'':ch;}else line+=ch;}if(line)lines.push(line);const base=h*.80-(lines.length-1)*font*.64;lines.forEach((s,i)=>{ctx.strokeText(s.trim(),w/2,base+i*font*1.28);ctx.fillText(s.trim(),w/2,base+i*font*1.28);});}
async function seekableWebm(blob) {
  await import('./vendor/EBML.min.js');
  const {Decoder,Reader,tools}=window.EBML;
  const reader=new Reader();
  for(const element of new Decoder().decode(await blob.arrayBuffer()))reader.read(element);
  reader.stop();
  const header=tools.makeMetadataSeekable(reader.metadatas,reader.duration,reader.cues);
  return new Blob([header,blob.slice(reader.metadataSize)],{type:blob.type});
}
async function resumeAudio() {
  ensureAudio();
  let timer;
  try {
    await Promise.race([audio.resume(),new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('Audio browser belum siap. Aktifkan keluaran audio perangkat lalu coba lagi.')),5000);
    })]);
  } finally {clearTimeout(timer);}
}
async function renderMp4(r,w,h){
  const controller=new AbortController();
  let worker;
  run={finish:()=>controller.abort()};
  const signal=controller.signal;
  const timeout=setTimeout(()=>controller.abort('timeout'),300000);
  try {
    const response=await fetch(v.currentSrc,{signal});
    if(!response.ok)throw Error('Video sumber tidak dapat dibaca.');
    const file=await response.blob();
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d');
    const times=new Set([r.a,r.b]);
    if(!$('caption').value.trim())for(const cue of segmentsAI){
      if(cue.start>r.a&&cue.start<r.b)times.add(cue.start);
      if(cue.end>r.a&&cue.end<r.b)times.add(cue.end);
    }
    const points=Array.from(times).sort((a,b)=>a-b);
    const overlays=[];
    for(let i=1;i<points.length;i++){
      signal.throwIfAborted();
      ctx.clearRect(0,0,w,h);
      drawOverlay(ctx,w,h,captionAt((points[i]+points[i-1])/2));
      const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!image)throw Error('Layer caption gagal dibuat.');
      overlays.push({image,duration:points[i]-points[i-1]});
    }
    signal.throwIfAborted();
    const bytes=await new Promise((resolve,reject)=>{
      signal.addEventListener('abort',()=>reject(Error('Dibatalkan.')),{once:true});
      worker=new Worker(new URL('js/media-worker.js',location.href),{type:'module'});
      worker.onerror=()=>reject(Error('Mesin MP4 gagal dimuat. Periksa koneksi atau pilih perekam browser.'));
      worker.onmessage=({data})=>{
        if(data.error)reject(Error(data.error));
        else if(data.bytes)resolve(data.bytes);
        else $('progress').value=data.progress;
      };
      status('Merender MP4 di perangkat…');
      worker.postMessage({source:file,overlays,start:r.a,end:r.b,width:w,height:h,focus:$('reframe').value==='smart'?anchor:{x:.5,y:.5}});
    });
    resultURL=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}));
    $('download').href=resultURL;$('download').download='AirCraft-clip.mp4';$('download').hidden=false;
    status('Klip MP4 siap diunduh.');
  } catch(e) {
    status(signal.aborted?(signal.reason==='timeout'?'Ekspor melebihi batas waktu.':'Ekspor dibatalkan.'):e.message);
  } finally {
    clearTimeout(timeout);worker?.terminate();run=null;busy=false;refresh();
  }
}
function cancel(){if(run)run.finish(false,'Ekspor dibatalkan.');}
$('cancel').onclick=cancel;
document.addEventListener('visibilitychange',()=>{if(document.hidden&&busy)cancel();});
$('export').onclick=async()=>{
 const r=range();if(!r.valid||busy||!supported)return;
 busy=true;previewEnd=null;clearResult();$('progress').value=0;refresh();v.pause();status('Menyiapkan ekspor…');
  const short=Number($('quality').value)===720?720:480,long=short===720?1280:854;
  const [w,h]={'9:16':[short,long],'16:9':[long,short],'1:1':[short,short]}[$('ratio').value];
 if($('encoder').value==='mp4'){await renderMp4(r,w,h);return;}
 let stream,recorder,raf=0,timer,finished=false,success=false,message='',chunks=[];
 const oldRate=v.playbackRate,oldMuted=v.muted,oldVolume=v.volume,oldGain=gain?gain.gain.value:1;
 function cleanup(){cancelAnimationFrame(raf);clearTimeout(timer);v.pause();v.playbackRate=oldRate;v.muted=oldMuted;v.volume=oldVolume;if(gain)gain.gain.value=oldGain;if(stream)stream.getVideoTracks().forEach(t=>t.stop());run=null;busy=false;refresh();}
 function finish(ok,msg){if(finished)return;finished=true;success=ok;message=msg;cancelAnimationFrame(raf);clearTimeout(timer);v.pause();if(recorder&&recorder.state!=='inactive'){recorder.stop();}else{cleanup();status(msg);}}
 run={finish};
 try{
  await resumeAudio();if(finished)return;
  gain.gain.value=0;v.muted=false;v.volume=1;v.playbackRate=1;
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d');
  await seek(r.a);if(finished)return;draw(ctx,w,h);
  stream=canvas.captureStream(24);for(const track of dest.stream.getAudioTracks())stream.addTrack(track);
  const mime=['video/webm;codecs=vp8,opus','video/webm','video/mp4'].find(m=>MediaRecorder.isTypeSupported(m));
  recorder=new MediaRecorder(stream,mime?{mimeType:mime,videoBitsPerSecond:short===720?3500000:1800000}:undefined);
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  recorder.onerror=()=>finish(false,'Browser gagal merekam. Coba Chrome desktop.');
  recorder.onstop=async()=>{
    try {
      if(!success||!chunks.length){status(message||'Ekspor gagal.');return;}
      const type=recorder.mimeType||chunks[0].type||'video/webm';
      let blob=new Blob(chunks,{type});
      if(type.includes('webm'))blob=await seekableWebm(blob);
      resultURL=URL.createObjectURL(blob);
      $('download').href=resultURL;
      $('download').download='AirCraft-clip.'+(type.includes('mp4')?'mp4':'webm');
      $('download').hidden=false;
      status('Klip siap diunduh.');
    }catch(e){status('Gagal menyiapkan unduhan: '+e.message);}
    finally{cleanup();}
  };
  await v.play();if(finished)return;recorder.start(250);
  function frame(){if(finished)return;try{draw(ctx,w,h);$('progress').value=Math.min(1,(v.currentTime-r.a)/(r.b-r.a));if(v.currentTime>=r.b-.035||v.ended){finish(true,'Selesai');return;}raf=requestAnimationFrame(frame);}catch(e){finish(false,e.message);}}
  timer=setTimeout(()=>finish(false,'Ekspor melebihi batas waktu.'),(r.b-r.a+20)*1000);frame();status('Merekam klip… jangan pindah tab.');
 }catch(e){finish(false,e.message||'Ekspor tidak didukung.');}
};

function ensureAudio(){if(audio)return;const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('Web Audio tidak tersedia.');audio=new AC();source=audio.createMediaElementSource(v);dest=audio.createMediaStreamDestination();gain=audio.createGain();source.connect(dest);source.connect(gain);gain.connect(audio.destination);}
function setSegments(rows) {
  segmentsAI=rows;
  const options=rows.map((cue,index)=>new Option(cue.start.toFixed(1)+' – '+cue.end.toFixed(1)+' dtk',String(index)));
  $('cueChoice').replaceChildren(...options);
  $('cueEditor').hidden=!rows.length;
  $('cueText').value=rows[0]?.text||'';
}
$('cueChoice').onchange=()=>{
  const cue=segmentsAI[Number($('cueChoice').value)];
  if(!cue)return;
  $('cueText').value=cue.text;
  v.pause();
  previewEnd=null;
  v.currentTime=cue.start;
};
$('saveCue').onclick=()=>{
  const cue=segmentsAI[Number($('cueChoice').value)];
  const text=$('cueText').value.trim();
  if(!cue||busy||analysisBusy)return;
  if(!text){$('transcriptStatus').textContent='Isi teks segmen sebelum menyimpan.';return;}
  cue.text=text;
  $('transcript').value=segmentsAI.map(row=>row.text).join(' ').slice(0,4000);
  stylePreview();
  clearResult();
  $('transcriptStatus').textContent='Koreksi subtitle tersimpan.';
};
function captionAt(t){const manual=$('caption').value.trim();if(manual)return manual;return segmentsAI.find(s=>t>=s.start&&t<s.end)?.text||'';}
const aiStatus=t=>$('aiStatus').textContent=t;
let decodeController=null;
function stopAI(){abortAnalysis=true;decodeController?.abort();v.pause();if(asrWorker){asrWorker.terminate();asrWorker=null;}if(asrReject){asrReject(Error('Analisis dihentikan.'));asrReject=null;}}
$('stopAnalysis').onclick=stopAI;
document.addEventListener('visibilitychange',()=>{if(document.hidden&&analysisBusy)stopAI();});
async function decodeAnalysis(start,end,audioOnly) {
  const controller=new AbortController();
  decodeController=controller;
  let worker;
  const timeout=setTimeout(()=>controller.abort('timeout'),180000);
  try {
    const response=await fetch(v.currentSrc,{signal:controller.signal});
    if(!response.ok)throw Error('Video sumber tidak dapat dibaca.');
    const file=await response.blob();
    controller.signal.throwIfAborted();
    const data=await new Promise((resolve,reject)=>{
      worker=new Worker(new URL('js/media-worker.js',location.href),{type:'module'});
      worker.onerror=()=>reject(Error('Mesin analisis lokal tidak dapat dimuat.'));
      worker.onmessage=({data})=>{
        if(data.error)reject(Error(data.error));
        else if(data.pcm)resolve(data);
        else aiStatus('Menganalisis '+Math.round(data.progress*100)+'%');
      };
      controller.signal.addEventListener('abort',()=>reject(Error('Dihentikan.')),{once:true});
      worker.postMessage({mode:'analyze',source:file,start,end,audioOnly});
    });
    const samples=[];
    if(!audioOnly){
      const size=32*18*4;
      let previous=null;
      for(let offset=0,index=0;offset+size<=data.frames.length;offset+=size,index++){
        const frame=data.frames.subarray(offset,offset+size);
        const sound=data.pcm.subarray(index*4000,(index+1)*4000);
        const power=sound.reduce((sum,value)=>sum+value*value,0);
        samples.push({t:start+index/4,audio:Math.sqrt(power/Math.max(1,sound.length)),...ai.frameDelta(previous,frame,32,18)});
        previous=frame;
      }
    }
    return {samples,pcm:data.pcm};
  } catch(e) {
    if(controller.signal.aborted)throw Error(controller.signal.reason==='timeout'?'Analisis melebihi batas waktu.':'Analisis dihentikan.');
    throw e;
  } finally {
    worker?.terminate();clearTimeout(timeout);decodeController=null;
  }
}
async function capture(a,b,collectPCM){
 if(canRender&&!canRecord)return decodeAnalysis(a,b,collectPCM);
 await resumeAudio();if(abortAnalysis)throw Error('Dihentikan.');
 const oldRate=v.playbackRate,oldMuted=v.muted,oldVolume=v.volume,oldGain=gain.gain.value;let processor,raf=0,timer,previous=null,finished=false,parts=[],samples=[];
 const canvas=document.createElement('canvas');canvas.width=32;canvas.height=18;const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const analyser=audio.createAnalyser();analyser.fftSize=1024;const waveform=new Float32Array(analyser.fftSize);source.connect(analyser);
 try{
  gain.gain.value=0;v.muted=false;v.volume=1;v.playbackRate=1;v.pause();previewEnd=null;await seek(a);if(abortAnalysis)throw Error('Dihentikan.');
  if(collectPCM){processor=audio.createScriptProcessor(4096,1,1);processor.onaudioprocess=e=>{if(!finished&&!v.paused&&!v.seeking)parts.push(new Float32Array(e.inputBuffer.getChannelData(0)));};source.connect(processor);processor.connect(audio.destination);}
  await v.play();
  await new Promise((resolve,reject)=>{
   let last=-1;
   function tick(){try{if(abortAnalysis){reject(Error('Analisis dihentikan.'));return;}const t=v.currentTime;if(t-last>=.25){ctx.drawImage(v,0,0,32,18);const now=ctx.getImageData(0,0,32,18).data;const delta=ai.frameDelta(previous,now,32,18);previous=new Uint8ClampedArray(now);analyser.getFloatTimeDomainData(waveform);const rms=Math.sqrt(waveform.reduce((s,n)=>s+n*n,0)/waveform.length);samples.push({t,audio:rms,...delta});last=t;aiStatus('Menganalisis '+Math.round((t-a)/(b-a)*100)+'%');}
    if(t>=b-.04||v.ended){resolve();return;}raf=requestAnimationFrame(tick);}catch(e){reject(e);}}
   timer=setTimeout(()=>reject(Error('Analisis melebihi batas waktu.')),(b-a+15)*1000);tick();
  });
  finished=true;v.pause();
  let pcm=null;if(collectPCM){const n=parts.reduce((s,p)=>s+p.length,0);if(n<100)throw Error('Audio tidak terbaca.');const raw=new Float32Array(n);let off=0;for(const p of parts){raw.set(p,off);off+=p.length;}const len=Math.max(1,Math.floor(n*16000/audio.sampleRate));pcm=new Float32Array(len);for(let i=0;i<len;i++){const x=i*audio.sampleRate/16000,k=Math.floor(x);pcm[i]=raw[k]*(1-(x-k))+(raw[Math.min(n-1,k+1)]||0)*(x-k);}}
  return {samples,pcm};
 }finally{finished=true;cancelAnimationFrame(raf);clearTimeout(timer);v.pause();source.disconnect(analyser);if(processor){source.disconnect(processor);processor.disconnect();processor.onaudioprocess=null;}v.playbackRate=oldRate;v.muted=oldMuted;v.volume=oldVolume;gain.gain.value=oldGain;}
}
async function analysisTask(fn){if(busy||analysisBusy||!ready)return;analysisBusy=true;abortAnalysis=false;clearResult();refresh();try{await fn();}catch(e){aiStatus(e.message||'Analisis gagal.');}finally{analysisBusy=false;refresh();}}
$('autoClip').onclick=()=>analysisTask(async()=>{
 const limit=Math.min(v.duration,60),target=Number($('clipLength').value);const {samples}=await capture(0,limit,false);const rows=ai.candidates(samples,limit,target);
 const root=$('candidates');root.replaceChildren();for(const r of rows){const btn=document.createElement('button');btn.className='secondary';btn.setAttribute('aria-pressed','false');btn.textContent=r.start.toFixed(1)+'–'+r.end.toFixed(1)+' dtk · skor klip '+r.score+'/100';btn.onclick=()=>{if(busy||analysisBusy)return;$('start').value=r.start.toFixed(2);$('end').value=String(Math.min(v.duration,Number(r.end.toFixed(2))));for(const option of root.children)option.setAttribute('aria-pressed',String(option===btn));
v.pause();v.currentTime=r.start;previewEnd=null;
anchor={x:r.x,y:r.y};applyFocus();clearResult();refresh();aiStatus('Skor '+r.score+'/100 · Energi audio '+Math.round(r.energy*100)+'% · Gerakan '+Math.round(r.movement*100)+'%.');};root.append(btn);}
 aiStatus(rows.length?'Analisis selesai. Pilih kandidat klip.':'Tidak ada kandidat yang dapat dihitung.');
});
$('autoCaption').onclick=()=>analysisTask(async()=>{try{
 const r=range();if(!r.valid)throw Error('Pilih rentang hingga 30 detik.');$('transcriptStatus').textContent='Membaca audio…';const {pcm}=await capture(r.a,r.b,true);
 if(abortAnalysis)throw Error('Dihentikan.');if(!pcm.some(n=>Math.abs(n)>.001))throw Error('Tidak terdeteksi audio yang cukup.');
 if(!asrWorker){const url=new URL('js/whisper-worker.js',location.href);const version=new URL(document.querySelector('script[src*="browser-studio.js"]').src).searchParams.get('v');if(version)url.searchParams.set('v',version);asrWorker=new Worker(url,{type:'module'});}
 const result=await new Promise((resolve,reject)=>{asrReject=reject;const worker=asrWorker;const timeout=setTimeout(()=>{worker.terminate();asrWorker=null;asrReject=null;reject(Error('Whisper melebihi batas waktu.'));},240000);function done(fn,value){clearTimeout(timeout);asrReject=null;fn(value);}asrReject=e=>done(reject,e);worker.onerror=e=>done(reject,Error(e.message||'Worker gagal.'));worker.onmessage=({data})=>{if(data.type==='progress')$('transcriptStatus').textContent=data.message;else if(data.type==='error')done(reject,Error(data.message));else if(data.type==='result')done(resolve,data.result);};worker.postMessage({audio:pcm.buffer,language:$('language').value},[pcm.buffer]);});
 setSegments((Array.isArray(result.chunks)?result.chunks:[]).filter(c=>c.text?.trim()&&Number.isFinite(c.timestamp?.[0])).map(c=>({start:Math.min(r.b,r.a+Math.max(0,c.timestamp[0])),end:Math.min(r.b,r.a+(Number.isFinite(c.timestamp[1])?c.timestamp[1]:r.b-r.a)),text:c.text.trim()})).filter(c=>c.end>c.start));
 $('transcript').value=String(result.text||'').slice(0,4000);$('caption').value='';stylePreview();$('transcriptStatus').textContent=segmentsAI.length?'Whisper selesai · '+segmentsAI.length+' segmen. Periksa hasil.':'Whisper selesai; tidak ada segmen bertimestamp.';aiStatus('Transkripsi selesai. Caption bertimestamp dipakai saat preview dan ekspor.');
 }catch(e){if(asrWorker){asrWorker.terminate();asrWorker=null;}$('transcriptStatus').textContent='Whisper belum berhasil: '+(e.message||'Model gagal dimuat.')+' Coba lagi atau gunakan caption manual.';throw e;}
});
$('downloadSrt').onclick=()=>{const r=range();if(!r.valid||busy||analysisBusy)return;const captions=ai.clipCaptions(segmentsAI,r.a,r.b);if(!captions.length)return;const url=URL.createObjectURL(new Blob([ai.srt(captions)],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='AirCraft.srt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('importSrt').onchange=async()=>{const file=$('importSrt').files[0],r=range(),source=v.currentSrc;if(!file||!r.valid||busy||analysisBusy)return;try{if(file.size>200000)throw Error('File SRT maksimal 200 KB.');const contents=await file.text();const current=range();if(v.currentSrc!==source||busy||analysisBusy||!current.valid||current.a!==r.a||current.b!==r.b)return;const rows=ai.parseSrt(contents,r.a,r.b);if(!rows.length)throw Error('Tidak ada subtitle valid dalam rentang klip.');setSegments(rows);$('caption').value='';$('transcript').value=rows.map(c=>c.text).join(' ').slice(0,4000);$('transcriptStatus').textContent=rows.length+' segmen SRT diimpor.';stylePreview();clearResult();refresh();}catch(e){aiStatus(e.message);}finally{$('importSrt').value='';}};
$('clearCaptions').onclick=()=>{setSegments([]);$('transcriptStatus').textContent='Caption bertimestamp dihapus.';stylePreview();clearResult();refresh();};
$('quality').onchange=$('encoder').onchange=clearResult;
$('useTranscript').onclick=()=>{$('caption').value=$('transcript').value.trim().slice(0,100);stylePreview();clearResult();};
$('reviewText').onclick=()=>{const text=$('transcript').value||$('caption').value;if(!text.trim()){$('textReview').textContent='Masukkan transkrip terlebih dahulu.';return;}const r=ai.review(text);$('textReview').textContent='Hook: '+r.hook+'\nKata kunci: '+r.keywords.join(', ')+'\n'+r.visuals.join('\n');};
$('graphic').onclick=()=>{const r=ai.review($('transcript').value||$('caption').value);if(!r.keywords.length){aiStatus('Masukkan teks untuk membuat kartu B-roll.');return;}graphicText=r.keywords.slice(0,3).join(' · ').slice(0,70);$('graphicPreview').textContent=graphicText;$('graphicPreview').hidden=false;clearResult();refresh();aiStatus('Kartu visual preset siap untuk ekspor.');};
$('removeGraphic').onclick=()=>{graphicText='';$('graphicPreview').hidden=true;clearResult();refresh();};
function applyFocus(){const p=$('reframe').value==='smart'?anchor:{x:.5,y:.5};const w=v.clientWidth,h=v.clientHeight;if(!ready||!w||!h||!v.videoWidth){v.style.objectPosition='50% 50%';return;}const scale=Math.max(w/v.videoWidth,h/v.videoHeight),dw=v.videoWidth*scale,dh=v.videoHeight*scale,offset=ai.cropOffset(p,w,h,dw,dh);v.style.objectPosition=(dw>w?100*offset.x/(w-dw):50)+'% '+(dh>h?100*offset.y/(h-dh):50)+'%';}
if(typeof ResizeObserver==='function')new ResizeObserver(applyFocus).observe($('view'));
v.addEventListener('loadedmetadata',applyFocus);
$('reframe').onchange=()=>{applyFocus();clearResult();};
stylePreview();refresh();if(!supported)status('Browser ini belum mendukung ekspor video. Preview dan trim tetap dapat dicoba.');
})();