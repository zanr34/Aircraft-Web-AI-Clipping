(() => {
'use strict';
const $=id=>document.getElementById(id),v=$('video'),status=t=>$('status').textContent=t;
let sourceURL='',resultURL='',busy=false,ready=false,run=null,audio=null,source=null,dest=null,gain=null,previewEnd=null;
const supported=typeof MediaRecorder!=='undefined'&&typeof HTMLCanvasElement.prototype.captureStream==='function'&&!!(window.AudioContext||window.webkitAudioContext);
function clearResult(){if(resultURL)URL.revokeObjectURL(resultURL);resultURL='';$('download').hidden=true;$('download').removeAttribute('href');}
function range(){const a=Number($('start').value),b=Number($('end').value);return {a,b,valid:ready&&Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>a+.1&&b<=v.duration+.02&&b-a<=30.001};}
function refresh(){const r=range();for(const id of ['file','sample','ratio','caption','template'])$(id).disabled=busy;for(const id of ['start','end'])$(id).disabled=!ready||busy;$('playClip').disabled=busy||!r.valid;$('export').disabled=busy||!r.valid||!supported;$('cancel').hidden=!busy;$('progress').hidden=!busy;$('duration').textContent=r.valid?(r.b-r.a).toFixed(1)+' detik dipilih':'Pilih rentang hingga 30 detik';$('rangeBar').style.left=ready?Math.max(0,Math.min(100,r.a/v.duration*100))+'%':'0';$('rangeBar').style.width=r.valid?(r.b-r.a)/v.duration*100+'%':'0';v.controls=!busy;v.style.pointerEvents=busy?'none':'';}
function load(url,name){if(busy)return;v.pause();ready=false;previewEnd=null;clearResult();if(sourceURL)URL.revokeObjectURL(sourceURL);sourceURL=url.startsWith('blob:')?url:'';v.hidden=true;$('empty').hidden=false;$('source').textContent=name;status('Membuka video…');v.preload='auto';v.src=url;v.load();refresh();}
$('file').addEventListener('change',()=>{const f=$('file').files[0];if(!f)return;if(f.size>100*1024*1024){status('Video lebih besar dari 100 MB.');$('file').value='';return;}load(URL.createObjectURL(f),f.name);});
$('sample').onclick=()=>load('media/demo.webm','AirCraft · Video contoh sintetis');
v.addEventListener('loadedmetadata',()=>{if(!Number.isFinite(v.duration)||v.duration<=.2||v.duration>300||!v.videoWidth){ready=false;v.hidden=true;$('empty').hidden=false;status('Video tidak didukung atau durasi melebihi 5 menit.');refresh();return;}ready=true;v.hidden=false;$('empty').hidden=true;$('start').value='0';$('end').value=String(Math.min(10,v.duration));$('start').max=$('end').max=String(v.duration);status('Video siap. Pilih bagian yang ingin dipotong.');refresh();});
v.addEventListener('error',()=>{ready=false;status('Format video tidak dapat dibuka di browser ini. Coba MP4 atau WebM.');refresh();});
for(const id of ['start','end'])$(id).addEventListener('input',()=>{previewEnd=null;clearResult();refresh();});
function stylePreview(){const r=$('ratio').value.split(':');$('view').style.aspectRatio=r.join('/');$('captionPreview').textContent=$('caption').value;$('captionPreview').style.color={emerald:'#75f2c0',clean:'#ffffff',bold:'#ffe26a'}[$('template').value];}
for(const id of ['ratio','caption','template'])$(id).addEventListener('input',()=>{stylePreview();clearResult();});
function seek(t){return new Promise((resolve,reject)=>{if(Math.abs(v.currentTime-t)<.02&&!v.seeking&&v.readyState>=2){resolve();return;}let timer;function clean(){clearTimeout(timer);v.removeEventListener('seeked',done);v.removeEventListener('loadeddata',done);v.removeEventListener('error',fail);}function done(){clean();resolve();}function fail(){clean();reject(new Error('Tidak dapat membuka posisi video.'));}v.addEventListener('seeked',done);v.addEventListener('error',fail);timer=setTimeout(fail,8000);if(Math.abs(v.currentTime-t)<.02&&!v.seeking){v.addEventListener('loadeddata',done,{once:true});}else v.currentTime=t;});}
$('playClip').onclick=async()=>{const r=range();if(!r.valid||busy)return;try{v.pause();await seek(r.a);previewEnd=r.b;await v.play();}catch(e){status(e.message);}};
v.addEventListener('timeupdate',()=>{if(!busy&&previewEnd!==null&&v.currentTime>=previewEnd){v.pause();previewEnd=null;}});
function draw(ctx,w,h){const scale=Math.max(w/v.videoWidth,h/v.videoHeight),dw=v.videoWidth*scale,dh=v.videoHeight*scale;ctx.fillStyle='#050a12';ctx.fillRect(0,0,w,h);ctx.drawImage(v,(w-dw)/2,(h-dh)/2,dw,dh);const caption=$('caption').value.trim();if(!caption)return;const font=Math.round(w*.06);ctx.font='bold '+font+'px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle={emerald:'#75f2c0',clean:'#ffffff',bold:'#ffe26a'}[$('template').value];ctx.strokeStyle='#071019';ctx.lineWidth=Math.max(3,font*.12);ctx.lineJoin='round';const lines=[];let line='';for(const ch of caption){if(ch==='\n'||ctx.measureText(line+ch).width>w*.84){lines.push(line);line=ch==='\n'?'':ch;}else line+=ch;}if(line)lines.push(line);const base=h*.80-(lines.length-1)*font*.64;lines.forEach((s,i)=>{ctx.strokeText(s.trim(),w/2,base+i*font*1.28);ctx.fillText(s.trim(),w/2,base+i*font*1.28);});}
function cancel(){if(run)run.finish(false,'Ekspor dibatalkan.');}
$('cancel').onclick=cancel;
document.addEventListener('visibilitychange',()=>{if(document.hidden&&busy)cancel();});
$('export').onclick=async()=>{
 const r=range();if(!r.valid||busy||!supported)return;
 busy=true;previewEnd=null;clearResult();$('progress').value=0;refresh();v.pause();status('Menyiapkan ekspor…');
 let stream,recorder,raf=0,timer,finished=false,success=false,message='',chunks=[];
 const oldRate=v.playbackRate;
 function cleanup(){cancelAnimationFrame(raf);clearTimeout(timer);v.pause();v.playbackRate=oldRate;if(gain)gain.gain.value=1;if(stream)stream.getVideoTracks().forEach(t=>t.stop());run=null;busy=false;refresh();}
 function finish(ok,msg){if(finished)return;finished=true;success=ok;message=msg;cancelAnimationFrame(raf);clearTimeout(timer);v.pause();if(recorder&&recorder.state!=='inactive'){recorder.stop();}else{cleanup();status(msg);}}
 run={finish};
 try{
  const AC=window.AudioContext||window.webkitAudioContext;
  if(!audio){audio=new AC();source=audio.createMediaElementSource(v);dest=audio.createMediaStreamDestination();gain=audio.createGain();source.connect(dest);source.connect(gain);gain.connect(audio.destination);}
  await audio.resume();if(finished)return;
  gain.gain.value=0;v.muted=false;v.volume=1;v.playbackRate=1;
  const [w,h]={'9:16':[480,854],'16:9':[854,480],'1:1':[480,480]}[$('ratio').value];
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d');
  await seek(r.a);if(finished)return;draw(ctx,w,h);
  stream=canvas.captureStream(24);for(const track of dest.stream.getAudioTracks())stream.addTrack(track);
  const mime=['video/webm;codecs=vp8,opus','video/webm','video/mp4'].find(m=>MediaRecorder.isTypeSupported(m));
  recorder=new MediaRecorder(stream,mime?{mimeType:mime,videoBitsPerSecond:1800000}:undefined);
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  recorder.onerror=()=>finish(false,'Browser gagal merekam. Coba Chrome desktop.');
  recorder.onstop=()=>{if(success&&chunks.length){const type=recorder.mimeType||chunks[0].type||'video/webm';const blob=new Blob(chunks,{type});resultURL=URL.createObjectURL(blob);$('download').href=resultURL;$('download').download='AirCraft-clip.'+(type.includes('mp4')?'mp4':'webm');$('download').hidden=false;status('Klip siap diunduh.');}else status(message||'Ekspor gagal.');cleanup();};
  recorder.start(250);await v.play();if(finished)return;
  function frame(){if(finished)return;try{draw(ctx,w,h);$('progress').value=Math.min(1,(v.currentTime-r.a)/(r.b-r.a));if(v.currentTime>=r.b-.035||v.ended){finish(true,'Selesai');return;}raf=requestAnimationFrame(frame);}catch(e){finish(false,e.message);}}
  timer=setTimeout(()=>finish(false,'Ekspor melebihi batas waktu.'),(r.b-r.a+20)*1000);frame();status('Merekam klip… jangan pindah tab.');
 }catch(e){finish(false,e.message||'Ekspor tidak didukung.');}
};
stylePreview();refresh();if(!supported)status('Browser ini belum mendukung ekspor video. Preview dan trim tetap dapat dicoba.');
})();