"""AirCraft local studio and restricted hosted pilot."""
import array, json, math, os, re, shutil, subprocess, sys, threading, uuid, base64, hmac, time
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parent
DATA=ROOT/'workspace_data'
DATA.mkdir(exist_ok=True)
HOSTED=os.getenv('AIRCRAFT_HOSTED')=='1'
PASSWORD=os.getenv('AIRCRAFT_PASSWORD','')
USERNAME=os.getenv('AIRCRAFT_USERNAME','aircraft')
ORIGIN=os.getenv('AIRCRAFT_PUBLIC_ORIGIN') or os.getenv('RENDER_EXTERNAL_URL','')
MAX=(100 if HOSTED else 1024)*1024*1024
MAX_SECONDS=120 if HOSTED else 3600
MAX_EXPORT=60 if HOSTED else 600
PROCESS=threading.BoundedSemaphore(1 if HOSTED else 2)
def cleanup():
    if not HOSTED:return
    cutoff=time.time()-7200
    for p in DATA.iterdir():
        if p.is_dir() and re.fullmatch(r'[a-f0-9]{32}',p.name) and p.stat().st_mtime<cutoff:
            shutil.rmtree(p,ignore_errors=True)

MODEL=None
LOCK=threading.Lock()
def run(args,timeout=600):
    p=subprocess.run(args,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=timeout)
    if p.returncode: raise RuntimeError(p.stderr.decode(errors='replace')[-1400:])
    return p.stdout
def probe(p):
    return json.loads(run(['ffprobe','-v','error','-protocol_whitelist','file,pipe','-show_streams','-show_format','-of','json',str(p)],40))
def media(id):
    if not re.fullmatch(r'[a-f0-9]{32}',str(id)): raise ValueError('ID media tidak valid')
    p=DATA/id/'source'
    if not p.is_file(): raise ValueError('Media tidak ditemukan')
    return p
def transcribe(p):
    global MODEL
    try: from faster_whisper import WhisperModel
    except ImportError: raise RuntimeError('Whisper belum terpasang. Jalankan pip install -r requirements-ai.txt.')
    with LOCK:
        if MODEL is None: MODEL=WhisperModel(os.getenv('AIRCRAFT_MODEL','tiny'),device='cpu',compute_type='int8')
        segments,info=MODEL.transcribe(str(p),vad_filter=True,beam_size=3)
        return [{'start':round(s.start,2),'end':round(s.end,2),'text':s.text.strip()} for s in segments if s.text.strip()]
def analysis(p,segments,length):
    info=probe(p); d=float(info['format']['duration'])
    length=max(5,min(90,float(length))); span=min(length,d)
    try:
        pcm=run(['ffmpeg','-v','error','-protocol_whitelist','file,pipe','-i',str(p),'-vn','-ac','1','-ar','8000','-f','s16le','-'],600)
        a=array.array('h');a.frombytes(pcm)
        if sys.byteorder!='little':a.byteswap()
        energy=[math.sqrt(sum(x*x for x in a[i:i+8000])/max(1,len(a[i:i+8000])))/32768 for i in range(0,len(a),8000)]
    except RuntimeError: energy=[]
    max_e=max(energy,default=0) or 1
    starts=sorted(set([0,round(max(0,d-span),2)]+[round(x,2) for x in range(0,max(1,math.ceil(d-span)),max(3,int(span/2)))]+[round(min(max(0,d-span),float(s['start'])),2) for s in segments if 0<=float(s['start'])<d]))
    clips=[]
    for st in starts:
        en=min(d,st+span)
        vals=energy[int(st):math.ceil(en)]
        signal=sum(vals)/max(1,len(vals))/max_e
        speech=[s for s in segments if float(s['end'])>st and float(s['start'])<en]
        txt=' '.join(str(s['text']) for s in speech)
        words=txt.split()
        density=min(1,len(words)/max(1,en-st)/3) if segments else 0
        hook=bool(re.search(r'\b(cara|kenapa|mengapa|tips|rahasia|penting|how|why|what)\b',txt,re.I))
        score=round(min(99,30+45*signal+18*density+6*hook)) if energy or segments else None
        clips.append({'start':round(st,2),'end':round(en,2),'score':score,'text':txt,'hook':hook})
    clips.sort(key=lambda c: -(c['score'] or 0))
    selected=[]
    for c in clips:
        if all(abs(c['start']-x['start'])>=span*.45 for x in selected):
            selected.append(c)
        if len(selected)>=5:break
    return {'clips':selected,'duration':d,'method':'Energi audio + kepadatan transkrip & kata hook' if segments else ('Energi audio (heuristik)' if energy else 'Pembagian durasi; skor tidak tersedia')}
def ass_time(t):
    t=max(0,round(t*100));return f'{t//360000}:{t//6000%60:02}:{t//100%60:02}.{t%100:02}'
def ass_text(t):
    return str(t).replace('\\','／').replace('{','(').replace('}',')').replace('\r','').replace('\n',r'\N')[:2000]
def export(p,req):
    info=probe(p); d=float(info['format']['duration'])
    st=float(req['start']);en=float(req['end'])
    if not (math.isfinite(st) and math.isfinite(en) and 0<=st<en<=d+.05 and en-st<=MAX_EXPORT):raise ValueError('Rentang klip melebihi batas ekspor atau durasi video.')
    en=min(en,d); dur=en-st
    w,h={'9:16':(720,1280),'16:9':(1280,720),'1:1':(720,720)}[req.get('ratio','9:16')]
    if req.get('quality')=='1080':w,h=int(w*1.5),int(h*1.5)
    style=req.get('template','emerald')
    primary,outline,back,fontsize,bold={'emerald':('&H00A5F277','&H00102316','&H80000000',.045,1),'clean':('&H00FFFFFF','&H00101010','&H80000000',.036,0),'bold':('&H0000DFFF','&H00000000','&H80000000',.057,1)}.get(style,('&H00FFFFFF','&H00000000','&H80000000',.04,1))
    job=uuid.uuid4().hex; folder=DATA/job;folder.mkdir()
    ass=folder/'captions.ass'
    margin=round(h*.13);fs=round(min(w,h)*fontsize)
    head=f"""[Script Info]
ScriptType: v4.00+
PlayResX: {w}
PlayResY: {h}
WrapStyle: 0
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,{fs},{primary},&H00FFFFFF,{outline},{back},{-1 if bold else 0},0,0,0,100,100,0,0,1,3,1,2,40,40,{margin},1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    cues=[]
    if req.get('manual','').strip():cues=[(0,dur,req['manual'])]
    else:
        for s in req.get('segments',[])[:5000]:
            a=max(0,float(s['start'])-st);b=min(dur,float(s['end'])-st)
            if a<b:cues.append((a,b,s['text']))
    ass.write_text(head+''.join(f'Dialogue: 0,{ass_time(a)},{ass_time(b)},Default,,0,0,0,,{ass_text(t)}\n' for a,b,t in cues),encoding='utf-8')
    args=['ffmpeg','-hide_banner','-loglevel','error','-y','-ss',str(st),'-protocol_whitelist','file,pipe','-i',str(p)]
    chain=f'[0:v]scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},setsar=1[v0]'
    if req.get('broll'):
        br=media(req['broll'])
        t=max(0,min(dur,float(req.get('broll_time',0))))
        b=min(dur,t+max(.5,min(15,float(req.get('broll_duration',4)))))
        args+=['-protocol_whitelist','file,pipe','-i',str(br)]
        chain+=f";[1:v]scale={int(w*.42)}:-2[br];[v0][br]overlay=W-w-24:24:enable='between(t,{t},{b})'[v1]"
        label='v1'
    else:label='v0'
    if cues:
        # relative filename avoids Windows drive-colon issues; ffmpeg runs in job directory
        chain+=f';[{label}]ass=captions.ass[vout]'
    else: chain+=f';[{label}]null[vout]'
    out=folder/'clip.mp4'
    args+=['-filter_complex',chain,'-map','[vout]','-map','0:a:0?','-t',str(dur),'-c:v','libx264','-threads','2','-preset','veryfast','-crf','22','-pix_fmt','yuv420p','-r','30','-c:a','aac','-b:a','160k','-movflags','+faststart',str(out)]
    res=subprocess.run(args,cwd=folder,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=1800)
    if res.returncode:raise RuntimeError(res.stderr.decode(errors='replace')[-1500:])
    return {'download':'/api/download/'+job,'duration':dur,'width':w,'height':h}
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
    def send_json(self,status,obj):
        b=json.dumps(obj,ensure_ascii=False).encode();self.send_response(status);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b)
    def authorized(self):
        if not HOSTED:return True
        raw=self.headers.get('Authorization','')
        expected='Basic '+base64.b64encode((USERNAME+':'+PASSWORD).encode()).decode()
        if hmac.compare_digest(raw.encode(),expected.encode()):return True
        self.send_response(401)
        self.send_header('WWW-Authenticate','Basic realm="AirCraft Pilot"')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length','0')
        self.end_headers()
        return False
    def end_headers(self):
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Cache-Control','no-store')
        super().end_headers()
    def do_HEAD(self):
        if HOSTED and not self.authorized():return
        return self.send_error(405)
    def do_GET(self):
        path=urlsplit(self.path).path
        if path=='/healthz':
            return self.send_json(200,{'status':'ok'})
        if path not in ('/','/index.html','/css/style.css','/healthz') and not self.authorized():return
        if path=='/api/health':
            return self.send_json(200,{'ffmpeg':bool(shutil.which('ffmpeg') and shutil.which('ffprobe')),'whisper':__import__('importlib.util').util.find_spec('faster_whisper') is not None})
        if path.startswith('/api/download/'):
            id=path.rsplit('/',1)[-1]
            if not re.fullmatch('[a-f0-9]{32}',id):return self.send_error(404)
            p=DATA/id/'clip.mp4'
            if not p.is_file():return self.send_error(404)
            self.send_response(200);self.send_header('Content-Type','video/mp4');self.send_header('Content-Disposition','attachment; filename="AirCraft-clip.mp4"');self.send_header('Content-Length',str(p.stat().st_size));self.end_headers()
            with p.open('rb') as f:shutil.copyfileobj(f,self.wfile)
            return
        if path not in ('/','/index.html','/studio.html','/css/style.css','/js/studio.js'):return self.send_error(404)
        super().do_GET()
    def do_POST(self):
        if not self.authorized():return
        if not PROCESS.acquire(blocking=False):
            self.close_connection=True
            return self.send_json(429,{'error':'Server sedang memproses pekerjaan lain.'})
        try:
            cleanup()
            if self.headers.get('Origin') not in ((ORIGIN,) if HOSTED else (None,'http://127.0.0.1:8765','http://localhost:8765')):return self.send_json(403,{'error':'Origin tidak diizinkan'})
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=MAX:raise ValueError(f'Batas ukuran {MAX//1024//1024} MB.')
            path=urlsplit(self.path).path
            if path=='/api/upload':
                if HOSTED and (shutil.disk_usage(DATA).free<512*1024**2 or len(list(DATA.iterdir()))>=30):
                    raise ValueError('Penyimpanan sementara penuh. Tunggu penghapusan otomatis.')
                id=uuid.uuid4().hex;folder=DATA/id;folder.mkdir();p=folder/'source'
                with p.open('wb') as f:
                    left=n
                    while left:
                        chunk=self.rfile.read(min(left,1024*1024))
                        if not chunk:raise ValueError('Upload tidak lengkap')
                        f.write(chunk);left-=len(chunk)
                try:
                    info=probe(p)
                    if not any(s['codec_type']=='video' for s in info['streams']):raise ValueError('File bukan video/gambar.')
                    if HOSTED:
                        # Allow only ordinary containers and still-image formats, not playlists.
                        fmt=set(info['format']['format_name'].split(','))
                        if not fmt.intersection({'mov','mp4','matroska','webm','avi','image2','png_pipe','jpeg_pipe','webp_pipe'}):raise ValueError('Format file tidak didukung.')
                        if float(info['format'].get('duration',0))>MAX_SECONDS:raise ValueError('Durasi video maksimum 2 menit untuk pilot.')
                        for stream in info['streams']:
                            if stream.get('codec_type')=='video' and (int(stream.get('width',0))*int(stream.get('height',0))>3840*2160):raise ValueError('Resolusi maksimum 4K.')
                except Exception:
                    shutil.rmtree(folder,ignore_errors=True);raise
                return self.send_json(200,{'id':id})
            if n>10*1024*1024:raise ValueError('Data terlalu besar.')
            req=json.loads(self.rfile.read(n));p=media(req['id'])
            if path=='/api/analyze':result=analysis(p,req.get('segments',[]),req.get('length',30))
            elif path=='/api/transcribe':result={'segments':transcribe(p)}
            elif path=='/api/export':result=export(p,req)
            else:return self.send_json(404,{'error':'Endpoint tidak ditemukan'})
            self.send_json(200,result)
        except Exception as e:
            self.send_json(400,{'error':str(e)[:500] if not HOSTED else ('Pemrosesan gagal. Periksa format, durasi, atau pengaturan.' if not isinstance(e,ValueError) else str(e)[:200])})
        finally:
            PROCESS.release()
if __name__=='__main__':
    if not shutil.which('ffmpeg') or not shutil.which('ffprobe'):print('Install FFmpeg dan FFprobe terlebih dahulu.');sys.exit(1)
    if HOSTED and (len(PASSWORD)<16 or not ORIGIN.startswith('https://')):
        sys.exit('Set AIRCRAFT_PASSWORD (16+ chars) and HTTPS AIRCRAFT_PUBLIC_ORIGIN / RENDER_EXTERNAL_URL.')
    host='0.0.0.0' if HOSTED else '127.0.0.1'
    port=int(os.getenv('PORT','10000')) if HOSTED else 8765
    print(f'AirCraft Studio: {host}:{port}',flush=True)
    ThreadingHTTPServer((host,port),Handler).serve_forever()
