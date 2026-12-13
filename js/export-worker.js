// Single-threaded FFmpeg runs in a disposable worker. Only bundled code is fetched.
import createCore from './export-vendor/ffmpeg-core.js';

self.onmessage=async({data})=>{
  try {
    const {source,overlays,start,end,width,height,focus}=data;
    const core=await createCore({locateFile:()=>new URL('./export-vendor/ffmpeg-core.wasm',self.location.href).href});
    core.setProgress(({time})=>self.postMessage({progress:Math.min(.99,time/1000000/(end-start))}));
    core.FS.writeFile('source',new Uint8Array(await source.arrayBuffer()));
    const playlist=['ffconcat version 1.0'];
    for(const [index,overlay] of overlays.entries()){
      const name='layer-'+index+'.png';
      core.FS.writeFile(name,new Uint8Array(await overlay.image.arrayBuffer()));
      playlist.push('file '+name,'duration '+overlay.duration.toFixed(6));
    }
    playlist.push('file layer-'+(overlays.length-1)+'.png');
    core.FS.writeFile('layers.txt',playlist.join('\n')+'\n');
    const cropX='max(0,min(iw-ow,iw*'+focus.x+'-ow/2))';
    const cropY='max(0,min(ih-oh,ih*'+focus.y+'-oh/2))';
    const filter=`[0:v]setpts=PTS-STARTPTS,scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}:x='${cropX}':y='${cropY}',setsar=1[video];[video][1:v]overlay=0:0,format=yuv420p[out]`;
    core.exec('-hide_banner','-loglevel','error','-ss',String(start),'-protocol_whitelist','file,pipe','-format_whitelist','mov,mp4,m4a,3gp,3g2,mj2,matroska,webm','-i','source',
      '-f','concat','-safe','1','-i','layers.txt','-filter_complex',filter,'-map','[out]','-map','0:a:0?',
      '-t',String(end-start),'-c:v','libx264','-preset','ultrafast','-crf','23','-r','24','-threads','1',
      '-c:a','aac','-b:a','128k','-movflags','+faststart','clip.mp4');
    if(core.ret!==0)throw Error('Video ini tidak bisa dirender. Coba format sumber lain atau perekam browser.');
    const bytes=core.FS.readFile('clip.mp4');
    self.postMessage({bytes},[bytes.buffer]);
  } catch(error) {
    self.postMessage({error:error.message||'Mesin ekspor gagal dimuat.'});
  }
};
