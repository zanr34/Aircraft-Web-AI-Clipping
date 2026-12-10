const $=id=>document.getElementById(id),v=$('video'),seek=$('seek');
let id=null,brId=null,url=null,brUrl=null,start=0,end=0,segments=[],clips=[],selected=null,rangePlaying=false,busy=false;
let config=null,cropX=.5,cropY=.5;
function applyCrop(x,y){cropX=x;cropY=y;v.style.objectPosition=`${x*100}% ${y*100}%`;$('cropStatus').textContent=`Crop: ${Math.round(x*100)}% / ${Math.round(y*100)}%`;}
const fmt=t=>{t=Math.max(0,Math.floor(Number(t)||0));return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')};
const status=t=>{$('status').textContent=t;$('projectState').textContent=t;};
const api=async(path,data,raw=false)=>{const r=await fetch('/api/'+path,{method:'POST',headers:raw?{'Content-Type':'application/octet-stream'}:{'Content-Type':'application/json'},body:raw?data:JSON.stringify(data)});let j;try{j=await r.json()}catch{throw Error(`Server tidak memberikan respons yang valid (${r.status}).`)}if(!r.ok)throw Error(j.error||`Gagal (${r.status})`);return j;};
async function task(fn){if(busy)return;busy=true;controls();try{await fn()}catch(e){status('Gagal: '+e.message)}finally{busy=false;controls();}}
function controls(){for(const x of ['analyze','transcribe','export'])$(x).disabled=!id||busy||!config;$('transcribe').disabled=!id||busy||!config?.whisper;$('export').disabled=!id||busy||!config||!(end>start)||end-start>config.max_export+.001;for(const x of ['seek','markIn','markOut','playRange'])$(x).disabled=!Number.isFinite(v.duration)||busy;$('openExport').disabled=!id||busy;$('file').disabled=busy||!config;$('broll').disabled=busy||!config||!id;$('srt').disabled=busy||!id;$('removeBroll').disabled=busy||!brId;$('resetProject').disabled=busy||!config;$('reframe').disabled=busy||!id||!config?.vision;$('dynamicCrop').disabled=busy||!config?.vision;$('batchExport').disabled=busy||!id||!clips.length||!config;$('localReview').disabled=busy||!id||!config;$('localLLMReview').disabled=busy||!config?.llm?.configured||config?.role!=='developer';$('localScenes').disabled=busy||!id||!config?.vision;$('localGraphic').disabled=busy||!id||!config?.vision;$('trimSilence').disabled=busy||!id||!config;}
function bar(el,a,b){const d=v.duration||0;el.style.left=(d?100*a/d:0)+'%';el.style.width=(d?100*Math.max(0,b-a)/d:0)+'%';}
function update(){
const d=v.duration||0;seek.value=v.currentTime||0;$('clock').textContent=fmt(v.currentTime)+' / '+fmt(d);$('range').textContent=fmt(start)+' — '+fmt(end);bar($('clipbar'),start,end);bar($('audiobar'),start,end);
const t=v.currentTime||0;const s=segments.find(c=>c.start<=t&&t<c.end);$('captionPreview').textContent=$('captionInput').value||(s?s.text:'');
const bs=start+Number($('brollTime').value),be=Math.min(end,bs+Number($('brollDuration').value));$('brollPreview').hidden=!brUrl||t<bs||t>=be;bar($('brollbar'),brUrl?bs:0,brUrl?be:0);
$('rangeWarning').textContent=config&&end-start>config.max_export?`Maksimum ekspor ${config.max_export} detik. Pilih highlight atau pendekkan rentang.`:'';controls();
}
function renderSegments(){const wrap=$('segments');wrap.replaceChildren();for(const s of segments){const row=document.createElement('label');row.className='segment';const stamp=document.createElement('button');stamp.className='secondary';stamp.textContent=fmt(s.start);stamp.onclick=()=>{v.currentTime=s.start;};const edit=document.createElement('textarea');edit.rows=2;edit.value=s.text;edit.oninput=()=>{s.text=edit.value;update()};row.append(stamp,edit);wrap.append(row);}const cb=$('captionbar');cb.replaceChildren();for(const s of segments){const i=document.createElement('i');bar(i,s.start,s.end);cb.append(i);}update();}
function setClip(c){applyCrop(.5,.5);selected=c;start=c.start;end=c.end;v.currentTime=start;$('score').textContent=c.score===null?'—':c.score+' / 100';$('scoreFill').style.width=(Number(c.score)||0)+'%';update();}
function renderClips(){$('projectClips').textContent=clips.length;const list=$('clips');list.replaceChildren();clips.forEach((c,i)=>{const b=document.createElement('button');b.className='clip';b.textContent=`${String(i+1).padStart(2,'0')} · ${fmt(c.start)}–${fmt(c.end)} · ${c.score??'—'}`;b.onclick=()=>setClip(c);list.append(b)});if(clips.length)setClip(clips[0]);}
$('file').onchange=e=>{const f=e.target.files[0];if(!f)return;task(async()=>{if(!config)throw Error('Server belum siap.');if(f.size>config.max_upload_mb*1024*1024)throw Error(`Batas upload ${config.max_upload_mb} MB.`);$('removeBroll').onclick();applyCrop(.5,.5);$('denoise').checked=false;$('dynamicCrop').checked=false;$('batchResults').replaceChildren();v.pause();rangePlaying=false;id=null;segments=[];clips=[];selected=null;start=0;end=0;$('clips').replaceChildren();$('score').textContent='—';$('hooks').replaceChildren();$('ideas').replaceChildren();$('download').hidden=true;$('captionInput').value='';if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(f);v.src=url;v.style.display='block';$('placeholder').hidden=true;$('filename').textContent=f.name+' · '+(f.size/1024/1024).toFixed(1)+' MB';$('projectName').textContent=f.name;$('projectClips').textContent='0';$('scoreFill').style.width='0%';status('Mengunggah video ke server…');id=(await api('upload',f,true)).id;status('Video siap. Jalankan transkripsi atau cari highlight.');});};
v.onloadedmetadata=()=>{start=0;end=Math.min(v.duration,config?.max_export||v.duration);seek.max=v.duration;controls();renderSegments();update();};
v.ontimeupdate=()=>{if(rangePlaying&&v.currentTime>=end){v.pause();rangePlaying=false;}update();};
seek.oninput=()=>{rangePlaying=false;v.currentTime=Number(seek.value);};
function clearScore(){applyCrop(.5,.5);selected=null;$('score').textContent='—';$('scoreFill').style.width='0%';}
$('markIn').onclick=()=>{start=v.currentTime;if(end<=start)end=Math.min(v.duration,start+(config?.max_export||v.duration));clearScore();update();};
$('markOut').onclick=()=>{end=v.currentTime;if(end<=start)start=0;clearScore();update();};
$('playRange').onclick=()=>{if(end<=start)return;rangePlaying=true;v.currentTime=start;v.play().catch(e=>status(e.message));};
$('ratio').onchange=()=>{$('viewer').style.aspectRatio=$('ratio').value.replace(':',' / ');$('previewRatio').textContent=$('ratio').value;};
$('captionInput').oninput=update;
$('template').onchange=()=>{$('viewer').dataset.template=$('template').value;};
$('viewer').dataset.template='emerald';
$('analyze').onclick=()=>task(async()=>{status('Menganalisis video…');const j=await api('analyze',{id,segments,length:Number($('length').value)});clips=j.clips;$('method').textContent=j.method;renderClips();status(`${clips.length} kandidat siap ditinjau.`);});
$('transcribe').onclick=()=>task(async()=>{status('Whisper sedang memproses. Model pertama mungkin perlu diunduh.');const j=await api('transcribe',{id});segments=j.segments;renderSegments();status(`${segments.length} segmen transkrip. Klik Temukan highlight untuk analisis berbasis transkrip.`);});
function parseTime(s){const [h,m,x]=s.trim().replace(',','.').split(':').map(Number);return h*3600+m*60+x;}
$('srt').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>2*1024*1024)throw Error('Batas SRT 2 MB.');segments=(await f.text()).replace(/\r/g,'').trim().split(/\n\s*\n/).flatMap(b=>{const lines=b.split('\n'),i=lines.findIndex(l=>l.includes('-->'));if(i<0)return [];const [a,z]=lines[i].split('-->');const start=parseTime(a),end=parseTime(z.split(' ').filter(Boolean)[0]);return Number.isFinite(start)&&Number.isFinite(end)&&start>=0&&start<end&&end<=(config?.max_seconds||3600)+1?[{start,end,text:lines.slice(i+1).join(' ').slice(0,2000)}]:[];}).slice(0,5000).sort((a,b)=>a.start-b.start);renderSegments();status(`${segments.length} subtitle diimpor.`);}catch(e){status(e.message)}};
function clipText(){return segments.filter(s=>s.end>start&&s.start<end).map(s=>s.text).join(' ')||$('captionInput').value.trim();}
$('hook').onclick=()=>{const txt=clipText();const wrap=$('hooks');wrap.replaceChildren();if(!txt){wrap.textContent='Transkripsi video, impor SRT, atau tulis caption terlebih dahulu.';return;}const sentences=txt.match(/[^.!?]+[.!?]?/g)||[txt];const first=sentences[0].trim().split(/\s+/).slice(0,16).join(' ');const key=txt.match(/\b(?:cara|tips|kenapa|mengapa|penting|rahasia)\b[^.!?]{0,75}/i)?.[0];for(const line of [...new Set([first,key].filter(Boolean))]){const b=document.createElement('button');b.className='clip';b.textContent=line;b.onclick=()=>{$('captionInput').value=line;update();};wrap.append(b)};const p=document.createElement('p');p.className='small muted';p.textContent='Saran ekstraktif dari teks asli. Klik untuk memakai sebagai caption tetap.';wrap.append(p);};
$('suggest').onclick=()=>{const txt=clipText().toLowerCase(),terms=[[/video|klip|editing|caption/,'Timeline editing atau proses potong video'],[/website|aplikasi|studio|platform/,'Screen recording antarmuka produk'],[/ai|whisper|transkripsi/,'Diagram alur pemrosesan AI'],[/kamera|rekaman|podcast/,'Cuplikan alat rekam atau suasana studio'],[/sekolah|siswa|belajar/,'Dokumentasi kegiatan belajar']];const a=terms.filter(([r])=>r.test(txt)).map(([,t])=>t);$('ideas').textContent=txt?(a.length?a.join(' • '):'Gunakan ilustrasi objek/topik utama yang dibahas dalam klip.'):'Tambahkan transkrip atau caption untuk saran berbasis kata kunci.';};
$('broll').onchange=e=>{const f=e.target.files[0];if(!f)return;task(async()=>{status('Memuat B-roll…');if(f.size>10*1024*1024)throw Error('Batas B-roll 10 MB.');const j=await api('upload?kind=image',f,true);brId=j.id;if(brUrl)URL.revokeObjectURL(brUrl);brUrl=URL.createObjectURL(f);$('brollPreview').src=brUrl;$('brollName').textContent=f.name;update();status('B-roll siap.');});};
$('removeBroll').onclick=()=>{brId=null;if(brUrl)URL.revokeObjectURL(brUrl);brUrl=null;$('brollPreview').removeAttribute('src');$('brollName').textContent='Belum ada gambar.';$('broll').value='';update();};
$('brollTime').oninput=$('brollDuration').oninput=update;
$('autoTemplate').onclick=()=>{const t=clipText();$('template').value=/[!?]|\btips\b/i.test(t)?'bold':t.split(/\s+/).length>55?'clean':'emerald';$('template').onchange();status('Preset dipilih berdasarkan panjang dan gaya teks.');};
$('export').onclick=()=>task(async()=>{if(!(end>start)||!config||end-start>config.max_export+.001)throw Error('Rentang klip tidak valid atau terlalu panjang.');v.pause();$('exportDialog').close();$('download').hidden=true;status('Rendering MP4 dengan FFmpeg…');const queued=await api('jobs/export',{id,start,end,ratio:$('ratio').value,quality:$('quality').value,crop_x:cropX,crop_y:cropY,dynamic_crop:$('dynamicCrop').checked,denoise:$('denoise').checked,template:$('template').value,manual:$('captionInput').value,segments,broll:brId,broll_time:Number($('brollTime').value),broll_duration:Number($('brollDuration').value)});const j=await waitForRender(queued.id);$('download').href=j.download;$('download').download='AirCraft-clip.mp4';$('download').hidden=false;status(`MP4 siap: ${j.width} × ${j.height} · ${Math.round(j.duration)} detik.`);});
$('reframe').onclick=()=>task(async()=>{status('Mendeteksi posisi wajah dalam klip…');const r=await api('reframe',{id,start,end});applyCrop(r.x,r.y);status(r.samples?`Crop wajah statis dari ${r.samples} sampel. Tinjau hasil ekspor.`:'Wajah tidak terdeteksi; crop tengah digunakan.');});
$('centerCrop').onclick=()=>applyCrop(.5,.5);
$('trimSilence').onclick=()=>task(async()=>{status('Menganalisis bagian audio yang hening…');const r=await api('trim-silence',{id,start,end});if(r.changed){start=r.start;end=r.end;clearScore();v.currentTime=start;update();status('Rentang diperpendek pada awal/akhir yang hening. Tinjau sebelum ekspor.');}else status('Tidak ditemukan bagian hening di tepi klip yang bisa dipotong.');});
fetch('/api/health',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Server tidak tersedia');return r.json()}).then(j=>{if(!j.ffmpeg)throw Error('FFmpeg tidak ditemukan');config=j;if(j.lite){$('quality').value='480';for(const opt of $('quality').options)opt.disabled=opt.value!=='480';}$('llmPanel').hidden=j.role!=='developer';$('llmStatus').textContent=j.llm?.configured?`Dikonfigurasi: ${j.llm.mode} · ${j.llm.model}. Koneksi belum diuji.`:'Model teks lokal nonaktif. Review dasar tetap tersedia.';$('integrationsPanel').hidden=j.role!=='developer';for(const key of ['youtube','text','image'])$('provider'+key).disabled=!j.integrations?.[key];$('adminPanel').hidden=!(j.hosted&&j.role==='developer');$('roleLabel').textContent=j.role==='developer'?'Developer':'Penguji';if(j.hosted&&j.role==='developer')refreshTesters().catch(e=>status(e.message));$('health').textContent=`FFMPEG READY · WHISPER ${j.lite?'OFF (LITE)':j.model_loaded?'LOADED':j.whisper?'INSTALLED':'NOT INSTALLED'}`;$('sessionMode').textContent=j.hosted?'Pilot online · sesi browser terpisah':'Studio lokal';$('filename').textContent=`Pilih video dari perangkat (maks. ${j.max_upload_mb} MB, ${Math.round(j.max_seconds/60)} menit).`;$('limits').textContent=j.hosted?`Pilot terbatas: media diunggah ke server, maks. ${j.max_export} detik per ekspor. Sesi dan penyimpanan sementara sekitar 2 jam. Jangan unggah konten sensitif.`:`Mode lokal: media diproses di perangkat ini. Ekspor maks. ${j.max_export/60} menit.`;for(const opt of $('length').options)opt.disabled=Number(opt.value)>j.max_export;if(j.hosted)$('length').value=j.lite?'15':'30';if(j.lite){$('limits').textContent='Demo online ringan: maks. 25 MB, sumber 45 detik/720p, ekspor 15 detik/480p. Whisper nonaktif; gunakan SRT atau caption manual. Media sementara. Jangan unggah konten sensitif.';$('filename').textContent='Pilih video 720p, maksimum 25 MB dan 45 detik.';}controls();}).catch(e=>{$('health').textContent='SERVER OFFLINE';status(e.message+'. Muat ulang halaman setelah server tersedia.');controls();});
controls();

$('resetProject').onclick=()=>{if(confirm('Hapus seluruh media dan hasil render dari sesi browser ini, lalu mulai proyek baru? Simpan hasil penting terlebih dahulu.'))task(async()=>{await api('clear-session',{});location.reload();});};
$('saveSrt').onclick=()=>{if(!segments.length){status('Belum ada subtitle.');return}const stamp=t=>{let ms=Math.round(t*1000);return String(Math.floor(ms/3600000)).padStart(2,'0')+':'+String(Math.floor(ms/60000)%60).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+','+String(ms%1000).padStart(3,'0')};const body=segments.map((s,i)=>`${i+1}\n${stamp(s.start)} --> ${stamp(s.end)}\n${s.text}`).join('\n\n');const link=document.createElement('a');const href=URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'}));link.href=href;link.download='AirCraft-captions.srt';link.click();setTimeout(()=>URL.revokeObjectURL(href),1000)};
$('openExport').onclick=()=>{$('exportDialog').showModal();controls();};$('closeExport').onclick=()=>$('exportDialog').close();

async function refreshTesters(){
  const r=await fetch('/api/admin/testers',{cache:'no-store'});
  if(!r.ok)throw Error('Gagal membaca daftar penguji.');
  const data=await r.json(),list=$('testerList');list.replaceChildren();
  for(const username of data.testers){
    const row=document.createElement('div');row.className='tester-row';
    const label=document.createElement('span');label.textContent=username;
    const button=document.createElement('button');button.className='secondary';button.textContent='Cabut akses';
    button.onclick=()=>{if(confirm('Cabut akses akun penguji ini?'))task(async()=>{await api('admin/testers/revoke',{username});await refreshTesters();status('Akses penguji dicabut.');});};
    row.append(label,button);list.append(row);
  }
}
$('createTester').onclick=()=>task(async()=>{
  const username=$('testerName').value.trim();
  if(!/^[a-zA-Z0-9_-]{3,32}$/.test(username))throw Error('Username 3-32 karakter: huruf, angka, underscore, strip.');
  $('testerSecret').textContent='';
  const r=await api('admin/testers/create',{username});
  $('testerSecret').textContent='Username: '+r.username+' | Password sementara: '+r.password+' — salin secara privat; tidak dapat ditampilkan ulang.';
  $('testerName').value='';await refreshTesters();status('Akun penguji dibuat.');
});
$('hideTesterSecret').onclick=()=>{$('testerSecret').textContent='';};

async function waitForRender(job){
  for(let i=0;i<1000;i++){
    const r=await fetch('/api/jobs/'+encodeURIComponent(job),{cache:'no-store'});
    if(!r.ok)throw Error('Status render tidak dapat dibaca. Sesi mungkin berakhir.');
    const info=await r.json();
    if(info.state==='done')return info.result;
    if(info.state==='failed')throw Error(info.result?.error||'Render gagal.');
    status(info.state==='running'?'Worker FFmpeg sedang merender…':'Dalam antrean render…');
    await new Promise(resolve=>setTimeout(resolve,2000));
  }
  throw Error('Waktu pemantauan habis. Pekerjaan mungkin masih berjalan.');
}
$('saveProject').onclick=()=>{
  if(!id){status('Pilih video sebelum menyimpan proyek.');return;}
  const project={version:1,sourceName:$('projectName').textContent,start,end,segments,ratio:$('ratio').value,quality:$('quality').value,template:$('template').value,manual:$('captionInput').value,cropX,cropY,denoise:$('denoise').checked,brollTime:Number($('brollTime').value),brollDuration:Number($('brollDuration').value)};
  const href=URL.createObjectURL(new Blob([JSON.stringify(project,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=href;a.download='AirCraft-project.json';a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
  status('Pengaturan proyek disimpan. File video/B-roll tidak disertakan.');
};
$('loadProject').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  if(!id||busy){status('Unggah video sumber terlebih dahulu.');return;}
  try{
    if(f.size>2*1024*1024)throw Error('File proyek terlalu besar.');
    const p=JSON.parse(await f.text());
    if(p.version!==1||p.sourceName!==$('projectName').textContent||!Number.isFinite(p.start)||!Number.isFinite(p.end)||p.start<0||p.end<=p.start||p.end>v.duration+.05||!Array.isArray(p.segments)||p.segments.length>5000||!p.segments.every(s=>Number.isFinite(s.start)&&Number.isFinite(s.end)&&s.start>=0&&s.start<s.end&&s.end<=config.max_seconds+1&&typeof s.text==='string'&&s.text.length<=2000))throw Error('Proyek tidak cocok dengan video atau formatnya tidak valid.');
    if(!['9:16','16:9','1:1'].includes(p.ratio)||!['480','720','1080'].includes(p.quality)||!['emerald','clean','bold'].includes(p.template))throw Error('Preset proyek tidak valid.');
    start=p.start;end=p.end;segments=p.segments;clearScore();$('ratio').value=p.ratio;$('ratio').onchange();$('quality').value=config.lite?'480':p.quality;$('template').value=p.template;$('template').onchange();$('captionInput').value=typeof p.manual==='string'?p.manual.slice(0,2000):'';
    applyCrop(Math.max(0,Math.min(1,Number(p.cropX)||0)),Math.max(0,Math.min(1,Number(p.cropY)||0)));$('denoise').checked=p.denoise===true;
    $('brollTime').value=Math.max(0,Math.min(end-start,Number(p.brollTime)||0));$('brollDuration').value=Math.max(.5,Math.min(15,Number(p.brollDuration)||4));
    v.currentTime=start;renderSegments();status('Proyek dipulihkan. Tambahkan ulang file B-roll bila diperlukan.');
  }catch(e){status('Gagal membuka proyek: '+e.message);}
};

$('provideryoutube').onclick=()=>task(async()=>{
  if(!confirm('Kirim ID video ke YouTube Data API? Integrasi hanya mengambil metadata, bukan file video.'))return;
  const r=await api('integrations/youtube',{url:$('youtubeUrl').value,consent:true});
  $('providerResult').textContent=r.title+' · '+r.channel+' · '+r.duration+' — unggah salinan video yang kamu miliki/diizinkan untuk edit.';
});
$('providertext').onclick=()=>task(async()=>{
  const text=clipText();if(!text)throw Error('Tambahkan transkrip atau caption.');
  if(!confirm('Kirim teks klip ke penyedia AI eksternal? Jangan sertakan data pribadi. Pemakaian API dapat dikenai biaya.'))return;
  const r=await api('integrations/text',{text:text.slice(0,8000),consent:true});$('providerResult').textContent=r.text;
});
$('providerimage').onclick=()=>task(async()=>{
  if(!id)throw Error('Pilih video terlebih dahulu.');
  if(!confirm('Kirim prompt ke penyedia gambar AI? Pemakaian API dapat dikenai biaya.'))return;
  const r=await api('integrations/image',{prompt:$('brollPrompt').value.trim(),consent:true});
  if(brUrl?.startsWith('blob:'))URL.revokeObjectURL(brUrl);
  brId=r.id;brUrl=r.url;$('brollPreview').src=r.url;$('brollName').textContent='B-roll AI';update();status('B-roll AI dibuat; tinjau sebelum ekspor.');
});

$('batchExport').onclick=()=>task(async()=>{
  const candidates=clips.filter(c=>c.end>c.start&&c.end-c.start<=config.max_export+.001).slice(0,3);
  if(!candidates.length)throw Error('Tidak ada kandidat yang bisa diekspor.');
  if(!confirm('Ekspor '+candidates.length+' kandidat klip dengan preset caption, rasio dan pengaturan audio saat ini? B-roll dan caption manual tidak disertakan dalam batch.'))return;
  const list=$('batchResults');list.replaceChildren();
  for(let i=0;i<candidates.length;i++){
    const c=candidates[i],entry=document.createElement('p');entry.textContent='Klip '+(i+1)+' sedang diproses…';list.append(entry);
    try{
      const q=await api('jobs/export',{id,start:c.start,end:c.end,ratio:$('ratio').value,quality:$('quality').value,template:$('template').value,segments,manual:'',dynamic_crop:$('dynamicCrop').checked,denoise:$('denoise').checked});
      const r=await waitForRender(q.id);
      const a=document.createElement('a');a.className='button secondary';a.href=r.download;a.download='AirCraft-clip-'+(i+1)+'.mp4';a.textContent='Unduh klip '+(i+1);entry.replaceChildren(a);
    }catch(e){entry.textContent='Klip '+(i+1)+': '+e.message;}
  }
  status('Batch selesai. Periksa hasil setiap klip.');
});

$('localReview').onclick=()=>task(async()=>{
  const r=await api('local/review',{id,start,end,segments});
  const out=$('localResult');out.replaceChildren();
  for(const line of [r.method,'Kata kunci: '+(r.keywords.join(', ')||'—'),'Perkiraan tempo: '+r.words_per_minute_estimate+' kata/menit',...r.hooks.map(h=>'Kandidat hook: '+h),...r.tips]){
    const p=document.createElement('p');p.textContent=line;out.append(p);
  }
  status('Review lokal selesai.');
});
$('localScenes').onclick=()=>task(async()=>{
  const r=await api('local/scenes',{id,start,end});
  const out=$('localResult');out.replaceChildren();
  const p=document.createElement('p');p.textContent=r.scenes.length+' perubahan adegan terdeteksi. Klik untuk melihat frame.';out.append(p);
  for(const scene of r.scenes){const b=document.createElement('button');b.className='clip';b.textContent='Adegan · '+fmt(scene.time);b.onclick=()=>{v.currentTime=scene.time;};out.append(b)}
  status('Analisis adegan lokal selesai.');
});
$('localGraphic').onclick=()=>task(async()=>{
  const r=await api('local/graphic',{id,start,end,title:$('graphicTitle').value.trim(),theme:$('graphicTheme').value});
  if(brUrl?.startsWith('blob:'))URL.revokeObjectURL(brUrl);
  brId=r.id;brUrl=r.url;$('brollPreview').src=r.url;$('brollName').textContent='Grafik B-roll lokal';update();status('Grafik preset dibuat; tinjau sebelum ekspor.');
});

$('localLLMReview').onclick=()=>task(async()=>{
  const text=clipText();if(!text)throw Error('Tambahkan transkrip atau caption.');
  if(!confirm('Proses teks melalui model lokal yang dikelola developer? Jangan sertakan data pribadi.'))return;
  const result=$('llmResult');result.textContent='Model lokal sedang memproses…';
  try{
    const r=await api('local/llm-review',{text:text.slice(0,6000),consent:true});
    result.textContent=r.text;status('Review LLM selesai: '+r.model);
  }catch(e){
    result.textContent='Model lokal gagal. Gunakan Review teks klip (tanpa LLM).';
    throw e;
  }
});
