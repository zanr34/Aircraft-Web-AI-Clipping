"""AirCraft local studio and restricted hosted pilot."""
import array, json, math, os, re, shutil, subprocess, sys, threading, uuid, base64, hmac, time, secrets, hashlib, tempfile, logging
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlsplit, parse_qs
from http.cookies import SimpleCookie
import accounts
import jobs
import integrations
import local_engine
import local_llm
ROOT=Path(__file__).resolve().parent
DATA=Path(os.environ.get('AIRCRAFT_DATA_DIR',str(ROOT/'workspace_data'))).resolve()
DATA.mkdir(parents=True,exist_ok=True)
HOSTED=os.getenv('AIRCRAFT_HOSTED')=='1'
LITE=HOSTED and os.getenv('AIRCRAFT_LITE')=='1'
CONTAINER_LOCAL=os.getenv('AIRCRAFT_CONTAINER_LOCAL')=='1'
PASSWORD=os.getenv('AIRCRAFT_PASSWORD','')
USERNAME=os.getenv('AIRCRAFT_USERNAME','aircraft')
ORIGIN=os.getenv('AIRCRAFT_PUBLIC_ORIGIN') or os.getenv('RENDER_EXTERNAL_URL','')
MAX=(25 if LITE else 100 if HOSTED else 1024)*1024*1024
MAX_SECONDS=45 if LITE else 120 if HOSTED else 3600
SESSION_KEY=secrets.token_bytes(32)
FORMATS='mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,png_pipe,jpeg_pipe,webp_pipe'
IMAGE_FORMATS={'png_pipe','jpeg_pipe','webp_pipe'}
VIDEO_FORMATS={'mov','mp4','matroska','webm','avi'}
INPUT_FLAGS=['-protocol_whitelist','file,pipe','-format_whitelist',FORMATS]
LOG=logging.getLogger('aircraft')
SESSION_TTL=7200
AUTH_LOCK=threading.Lock()
AUTH_FAILURES={}
MAX_EXPORT=15 if LITE else 60 if HOSTED else 600
PROCESS=threading.BoundedSemaphore(1 if HOSTED else 2)
def cleanup():
    if not HOSTED:return
    cutoff=time.time()-SESSION_TTL
    for p in DATA.iterdir():
        try:
            if p.is_dir() and re.fullmatch(r'[a-f0-9]{32}',p.name) and p.stat().st_mtime<cutoff:
                shutil.rmtree(p,ignore_errors=True)
        except FileNotFoundError:pass

MODEL=None
LOCK=threading.Lock()
def run(args,timeout=600):
    p=subprocess.run(args,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=timeout)
    if p.returncode: raise RuntimeError(p.stderr.decode(errors='replace')[-1400:])
    return p.stdout
def probe(p):
    return json.loads(run(['ffprobe','-v','error',*INPUT_FLAGS,'-show_streams','-show_format','-of','json',str(p)],40))
def owned_folder(id,owner):
    if not isinstance(id,str) or not re.fullmatch(r'[a-f0-9]{32}',id):
        raise ValueError('Media tidak ditemukan.')
    folder=DATA/id
    try:
        if not hmac.compare_digest((folder/'owner').read_text(),owner):
            raise ValueError('Media tidak ditemukan.')
    except OSError:
        raise ValueError('Media tidak ditemukan.') from None
    return folder
def media(id,owner,kind='video'):
    folder=owned_folder(id,owner)
    p=folder/'source'
    if not p.is_file() or not (folder/'kind').is_file() or (folder/'kind').read_text()!=kind:
        raise ValueError('Media tidak ditemukan atau jenis media tidak sesuai.')
    return p
def new_folder(owner,kind):
    id=uuid.uuid4().hex
    folder=DATA/id
    folder.mkdir(mode=0o700)
    (folder/'owner').write_text(owner)
    (folder/'kind').write_text(kind)
    return id,folder
def validated_segments(value):
    if not isinstance(value,list) or len(value)>5000:raise ValueError('Maksimum 5000 segmen subtitle.')
    result=[]
    for segment in value:
        if not isinstance(segment,dict):raise ValueError('Subtitle tidak valid.')
        try:a,b=float(segment['start']),float(segment['end'])
        except (KeyError,ValueError,TypeError):raise ValueError('Timestamp subtitle tidak valid.') from None
        text=segment.get('text')
        if not math.isfinite(a) or not math.isfinite(b) or not 0<=a<b<=MAX_SECONDS+1 or not isinstance(text,str) or len(text)>2000:
            raise ValueError('Subtitle tidak valid.')
        result.append({'start':a,'end':b,'text':text})
    return sorted(result,key=lambda item:item['start'])
def transcribe(p):
    global MODEL
    if LITE:raise ValueError('Whisper dinonaktifkan pada hosting ringan. Gunakan SRT atau caption manual.')
    try: from faster_whisper import WhisperModel
    except ImportError: raise RuntimeError('Whisper belum terpasang. Jalankan pip install -r requirements-ai.txt.')
    with LOCK:
        if MODEL is None: MODEL=WhisperModel(os.getenv('AIRCRAFT_MODEL','tiny'),device='cpu',compute_type='int8')
        with tempfile.TemporaryDirectory(dir=DATA) as tmp:
            wav=Path(tmp)/'audio.wav'
            run(['ffmpeg','-v','error',*INPUT_FLAGS,'-i',str(p),'-vn','-ac','1','-ar','16000','-t',str(MAX_SECONDS),str(wav)],120)
            segments,info=MODEL.transcribe(str(wav),vad_filter=True,beam_size=3)
            return [{'start':round(s.start,2),'end':round(s.end,2),'text':s.text.strip()} for s in segments if s.text.strip()][:5000]
def analysis(p,segments,length):
    info=probe(p); d=float(info['format']['duration'])
    length=float(length)
    if not math.isfinite(length):raise ValueError('Durasi target tidak valid.')
    length=max(5,min(90,MAX_EXPORT,length)); span=min(length,d)
    try:
        pcm=run(['ffmpeg','-v','error',*INPUT_FLAGS,'-i',str(p),'-vn','-ac','1','-ar','8000','-f','s16le','-'],600)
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
def face_anchor(p,start,end):
    """Sample anonymous face positions for static or interpolated crop."""
    try:
        import cv2
        import numpy as np
    except ImportError:
        raise ValueError('OpenCV belum terpasang. Instal requirements-ai.txt.') from None
    cv2.setNumThreads(1)
    detector=cv2.CascadeClassifier(cv2.data.haarcascades+'haarcascade_frontalface_default.xml')
    if detector.empty():raise RuntimeError('Model deteksi wajah tidak tersedia.')
    duration=end-start
    fps=min(2.0,30/max(duration,.1))
    w,h=320,180
    raw=run(['ffmpeg','-v','error','-ss',str(start),*INPUT_FLAGS,'-i',str(p),'-an','-t',str(duration),'-vf',f'fps={fps},scale={w}:{h},format=gray','-frames:v','30','-f','rawvideo','-pix_fmt','gray','-threads','1','-'],90)
    coords=[]
    size=w*h
    for off in range(0,len(raw)-size+1,size):
        frame=np.frombuffer(raw[off:off+size],dtype=np.uint8).reshape(h,w)
        faces=detector.detectMultiScale(frame,scaleFactor=1.12,minNeighbors=5,minSize=(22,22))
        if len(faces):
            x,y,fw,fh=max(faces,key=lambda item:int(item[2])*int(item[3]))
            coords.append((round((off//size)/fps,4),(float(x)+float(fw)/2)/w,(float(y)+float(fh)/2)/h))
    if not coords:return {'x':.5,'y':.5,'samples':0,'keyframes':[]}
    points=[]
    for i,(t,x,y) in enumerate(coords):
        window=coords[max(0,i-1):i+2]
        points.append({'t':t,'x':round(float(np.median([p[1] for p in window])),4),'y':round(float(np.median([p[2] for p in window])),4)})
    return {'x':round(float(np.median([p[1] for p in coords])),4),'y':round(float(np.median([p[2] for p in coords])),4),'samples':len(coords),'keyframes':points}

def crop_expression(points,axis,fallback):
    """FFmpeg numeric-only piecewise interpolation. No user expressions."""
    if not points:return f'{fallback:.4f}'
    result=f"{points[-1][axis]:.4f}"
    for a,b in reversed(list(zip(points,points[1:]))):
        t0,t1=a['t'],b['t']
        if t1<=t0:continue
        v0,v1=a[axis],b[axis]
        segment=f'({v0:.4f}+({v1-v0:.4f})*(t-{t0:.4f})/{t1-t0:.4f})'
        result=f'if(lt(t,{t1:.4f}),{segment},{result})'
    return f"if(lt(t,{points[0]['t']:.4f}),{points[0][axis]:.4f},{result})"


def trim_silence(p,start,end):
    """Suggest trim of quiet beginning/end; never silently remove internal speech."""
    if end-start<.5:return {'start':start,'end':end,'changed':False}
    raw=run(['ffmpeg','-v','error','-ss',str(start),*INPUT_FLAGS,'-i',str(p),'-vn','-t',str(end-start),'-ac','1','-ar','8000','-f','s16le','-'],90)
    a=array.array('h');a.frombytes(raw)
    if sys.byteorder!='little':a.byteswap()
    size=1600
    active=[]
    for i in range(0,len(a),size):
        block=a[i:i+size]
        if len(block) and math.sqrt(sum(v*v for v in block)/len(block))/32768>=.012:
            active.append(i/8000)
    if not active:return {'start':start,'end':end,'changed':False}
    lo=max(start,start+active[0]-.2)
    hi=min(end,start+active[-1]+.4)
    if hi-lo<.3:return {'start':start,'end':end,'changed':False}
    return {'start':round(lo,3),'end':round(hi,3),'changed':lo>start+.05 or hi<end-.05}

def validate_range(p,req):
    duration=float(probe(p)['format']['duration'])
    start=float(req.get('start',0));end=float(req.get('end',duration))
    if not math.isfinite(start) or not math.isfinite(end) or not 0<=start<end<=duration+.05 or end-start>MAX_EXPORT+.05:
        raise ValueError('Pilih rentang klip valid sebelum analisis.')
    return start,min(end,duration)

def ass_time(t):
    t=max(0,round(t*100));return f'{t//360000}:{t//6000%60:02}:{t//100%60:02}.{t%100:02}'
def ass_text(t):
    return str(t).replace('\\','／').replace('{','(').replace('}',')').replace('\r','').replace('\n',r'\N')[:2000]
def validate_export(p,req):
    req['segments']=validated_segments(req.get('segments',[]))
    validate_range(p,req)
    if not isinstance(req.get('manual',''),str) or len(req.get('manual',''))>2000:raise ValueError('Caption maksimum 2000 karakter.')
    if req.get('ratio','9:16') not in ('9:16','16:9','1:1') or req.get('quality','720') not in ('480','720','1080') or (LITE and req.get('quality','720')!='480'):raise ValueError('Pengaturan ekspor tidak valid.')
    for key in ('start','end','broll_time','broll_duration','crop_x','crop_y'):
        if key in req and not math.isfinite(float(req[key])):raise ValueError('Waktu atau crop tidak valid.')
    if any(not 0<=float(req.get(k,.5))<=1 for k in ('crop_x','crop_y')):raise ValueError('Posisi crop tidak valid.')

def queued_export(owner,req):
    p=media(req.get('id'),owner)
    validate_export(p,req)
    return export(p,req,owner)

def export(p,req,owner):
    info=probe(p); d=float(info['format']['duration'])
    st=float(req['start']);en=float(req['end'])
    if not (math.isfinite(st) and math.isfinite(en) and 0<=st<en<=d+.05 and en-st<=MAX_EXPORT):raise ValueError('Rentang klip melebihi batas ekspor atau durasi video.')
    en=min(en,d); dur=en-st
    w,h={'9:16':(720,1280),'16:9':(1280,720),'1:1':(720,720)}[req.get('ratio','9:16')]
    if LITE or req.get('quality')=='480':w,h={'9:16':(480,854),'16:9':(854,480),'1:1':(480,480)}[req.get('ratio','9:16')]
    elif req.get('quality')=='1080':w,h=int(w*1.5),int(h*1.5)
    style=req.get('template','emerald')
    primary,outline,back,fontsize,bold={'emerald':('&H00A5F277','&H00102316','&H80000000',.045,1),'clean':('&H00FFFFFF','&H00101010','&H80000000',.036,0),'bold':('&H0000DFFF','&H00000000','&H80000000',.057,1)}.get(style,('&H00FFFFFF','&H00000000','&H80000000',.04,1))
    br=media(req['broll'],owner,'image') if req.get('broll') else None
    if HOSTED and (shutil.disk_usage(DATA).free<512*1024**2 or len(list(DATA.iterdir()))>=30):raise ValueError('Penyimpanan sementara penuh.')
    cx=float(req.get('crop_x',.5));cy=float(req.get('crop_y',.5))
    if not all(math.isfinite(v) and 0<=v<=1 for v in (cx,cy)):raise ValueError('Posisi crop tidak valid.')
    points=face_anchor(p,st,en)['keyframes'] if req.get('dynamic_crop') is True else []
    job,folder=new_folder(owner,'export')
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
    args=['ffmpeg','-hide_banner','-loglevel','error','-y','-ss',str(st),*INPUT_FLAGS,'-i',str(p)]
    ex=crop_expression(points,'x',cx);ey=crop_expression(points,'y',cy)
    chain=f"[0:v]setpts=PTS-STARTPTS,scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}:x='max(0,min(iw-ow,iw*({ex})-ow/2))':y='max(0,min(ih-oh,ih*({ey})-oh/2))',setsar=1[v0]"
    if br:
        t=max(0,min(dur,float(req.get('broll_time',0))))
        b=min(dur,t+max(.5,min(15,float(req.get('broll_duration',4)))))
        args+=[*INPUT_FLAGS,'-i',str(br)]
        chain+=f";[1:v]scale={int(w*.42)}:-2[br];[v0][br]overlay=W-w-24:24:enable='between(t,{t},{b})'[v1]"
        label='v1'
    else:label='v0'
    if cues:
        # relative filename avoids Windows drive-colon issues; ffmpeg runs in job directory
        chain+=f';[{label}]ass=captions.ass[vout]'
    else: chain+=f';[{label}]null[vout]'
    out=folder/'clip.mp4'
    args+=['-filter_complex',chain,'-map','[vout]','-map','0:a:0?','-t',str(dur),'-c:v','libx264','-threads','1' if LITE else '2','-preset','veryfast','-crf','22','-pix_fmt','yuv420p','-r','30','-c:a','aac','-b:a','160k','-movflags','+faststart',str(out)]
    if req.get('denoise') is True and any(v.get('codec_type')=='audio' for v in info['streams']):
        args[-1:-1]=['-af','afftdn=nf=-25']
    try:
        res=subprocess.run(args,cwd=folder,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=1800)
        if res.returncode:raise RuntimeError(res.stderr.decode(errors='replace')[-1500:])
    except Exception:
        shutil.rmtree(folder,ignore_errors=True)
        raise
    return {'download':'/api/download/'+job,'duration':dur,'width':w,'height':h}
class BoundedHTTPServer(ThreadingHTTPServer):
    """Limit simultaneous connection handlers in the single-instance pilot."""
    def __init__(self,*args,max_connections=None,**kwargs):
        limit=max_connections if max_connections is not None else (16 if HOSTED else 32)
        self.connection_slots=threading.BoundedSemaphore(limit)
        super().__init__(*args,**kwargs)
    def process_request(self,request,client_address):
        if not self.connection_slots.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request,client_address)
        except BaseException:
            self.connection_slots.release()
            raise
    def process_request_thread(self,request,client_address):
        try:
            super().process_request_thread(request,client_address)
        finally:
            self.connection_slots.release()

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
    def setup(self):
        super().setup()
        self.connection.settimeout(30 if HOSTED else 60)
    def body_chunks(self,n):
        """Read bounded chunks with both an idle timeout and a total body deadline."""
        idle=30 if HOSTED else 60
        deadline=time.monotonic()+(120 if HOSTED else 300)
        left=n
        try:
            while left:
                remaining=deadline-time.monotonic()
                if remaining<=0:raise TimeoutError('Request body deadline exceeded.')
                self.connection.settimeout(min(idle,remaining))
                chunk=self.rfile.read1(min(left,1024*1024))
                if not chunk:raise ValueError('Upload atau data permintaan tidak lengkap.')
                if time.monotonic()>deadline:raise TimeoutError('Request body deadline exceeded.')
                left-=len(chunk)
                yield chunk
        finally:
            self.connection.settimeout(idle)
    def read_body(self,n):
        return b''.join(self.body_chunks(n))
    def session(self,create=False):
        if not HOSTED:return 'local'
        principal=getattr(self,'principal','')
        if not principal:return None
        cookie=SimpleCookie()
        try:cookie.load(self.headers.get('Cookie',''))
        except Exception:pass
        val=cookie.get('aircraft_session')
        if val:
            token=val.value.split('.')
            if len(token)==3 and re.fullmatch(r'[a-f0-9]{32}',token[0]) and token[1].isascii() and token[1].isdigit() and len(token[1])<=12 and re.fullmatch(r'[a-f0-9]{64}',token[2]):
                sid,stamp,sig=token
                expected=hmac.new(SESSION_KEY,(principal+'|'+sid+'.'+stamp).encode(),hashlib.sha256).hexdigest()
                if 0<=time.time()-int(stamp)<SESSION_TTL and hmac.compare_digest(sig,expected):return sid
        if not create:return None
        sid=secrets.token_hex(16); stamp=str(int(time.time()))
        sig=hmac.new(SESSION_KEY,(principal+'|'+sid+'.'+stamp).encode(),hashlib.sha256).hexdigest()
        self.session_cookie=f'aircraft_session={sid}.{stamp}.{sig}; Path=/; Max-Age={SESSION_TTL}; HttpOnly; Secure; SameSite=Strict'
        return sid
    def send_json(self,status,obj):
        b=json.dumps(obj,ensure_ascii=False).encode();self.send_response(status);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b)
    def authorized(self):
        if not HOSTED:
            self.principal='local';self.role='developer';return True
        raw=self.headers.get('Authorization','')
        expected='Basic '+base64.b64encode((USERNAME+':'+PASSWORD).encode()).decode()
        if hmac.compare_digest(raw.encode(),expected.encode()):
            self.principal=USERNAME;self.role='developer';return True
        peer=self.client_address[0]
        now=time.monotonic()
        with AUTH_LOCK:
            for key,(stamp,count) in list(AUTH_FAILURES.items()):
                if now-stamp>60:AUTH_FAILURES.pop(key,None)
            stamp,count=AUTH_FAILURES.get(peer,(now,0))
            if count>=12 or len(AUTH_FAILURES)>2048:
                self.send_json(429,{'error':'Terlalu banyak percobaan login. Coba lagi dalam satu menit.'});return False
            AUTH_FAILURES[peer]=(stamp,count+1)
        try:
            if raw.startswith('Basic ') and len(raw)<1024:
                name,secret=base64.b64decode(raw[6:],validate=True).decode().split(':',1)
                if name!=USERNAME and accounts.verify(DATA,name,secret):
                    with AUTH_LOCK:AUTH_FAILURES.pop(peer,None)
                    self.principal=name;self.role='tester';return True
        except (ValueError,UnicodeError):pass
        self.send_response(401)
        self.send_header('WWW-Authenticate','Basic realm="AirCraft Pilot"')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length','0')
        self.end_headers()
        return False
    def end_headers(self):
        if getattr(self,'session_cookie',None):self.send_header('Set-Cookie',self.session_cookie)
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
        self.send_header('Permissions-Policy','camera=(), microphone=(), geolocation=()')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Cache-Control','no-store')
        super().end_headers()
    def do_HEAD(self):
        if HOSTED and not self.authorized():return
        return self.send_error(405)
    def local_host_ok(self):
        if not CONTAINER_LOCAL or HOSTED:return True
        if self.headers.get('Host','').lower() in ('127.0.0.1:8765','localhost:8765'):return True
        self.close_connection=True
        self.send_json(403,{'error':'Studio lokal hanya untuk localhost.'})
        return False
    def do_GET(self):
        if not self.local_host_ok():return
        path=urlsplit(self.path).path
        if path=='/healthz':
            return self.send_json(200,{'status':'ok'})
        if path not in ('/','/index.html','/css/style.css','/js/landing-motion.js','/js/vendor/gsap.min.js','/js/vendor/ScrollTrigger.min.js','/js/vendor/three.min.js','/js/vendor/vanta.net.min.js','/js/hero-net.js','/healthz') and not self.authorized():return
        if path=='/api/health':
            self.session(create=True)
            return self.send_json(200,{'ffmpeg':bool(shutil.which('ffmpeg') and shutil.which('ffprobe')),'whisper':not LITE and __import__('importlib.util').util.find_spec('faster_whisper') is not None,'lite':LITE,'model_loaded':MODEL is not None,'vision':__import__('importlib.util').util.find_spec('cv2') is not None,'hosted':HOSTED,'role':self.role,'integrations':integrations.enabled() if self.role=='developer' else {},'llm':local_llm.status() if self.role=='developer' else {'configured':False},'max_upload_mb':MAX//1024**2,'max_seconds':MAX_SECONDS,'max_export':MAX_EXPORT,'retention_seconds':SESSION_TTL if HOSTED else None})
        if path=='/api/admin/testers':
            if not HOSTED or self.role!='developer':return self.send_json(403,{'error':'Akses developer diperlukan.'})
            return self.send_json(200,{'testers':accounts.list_testers(DATA)})
        if path.startswith('/api/generated/'):
            owner=self.session()
            if not owner:return self.send_error(404)
            try:
                p=media(path.rsplit('/',1)[-1],owner,'image')
                if not (p.parent/'generated').is_file():return self.send_error(404)
                with p.open('rb') as f:
                    self.send_response(200);self.send_header('Content-Type','image/png');self.send_header('Content-Length',str(p.stat().st_size));self.end_headers();shutil.copyfileobj(f,self.wfile)
                return
            except (ValueError,OSError):return self.send_error(404)
        if path.startswith('/api/jobs/'):
            owner=self.session()
            jid=path.rsplit('/',1)[-1]
            if not owner or not re.fullmatch(r'[a-f0-9]{32}',jid):return self.send_json(404,{'error':'Pekerjaan tidak ditemukan.'})
            result=jobs.get(DATA,owner,jid)
            return self.send_json(200,result) if result else self.send_json(404,{'error':'Pekerjaan tidak ditemukan.'})
        if path.startswith('/api/download/'):
            id=path.rsplit('/',1)[-1]
            if not re.fullmatch('[a-f0-9]{32}',id):return self.send_error(404)
            owner=self.session()
            if not owner:return self.send_error(404)
            try:p=owned_folder(id,owner)/'clip.mp4'
            except ValueError:return self.send_error(404)
            if not p.is_file():return self.send_error(404)
            self.send_response(200);self.send_header('Content-Type','video/mp4');self.send_header('Content-Disposition','attachment; filename="AirCraft-clip.mp4"');self.send_header('Content-Length',str(p.stat().st_size));self.end_headers()
            with p.open('rb') as f:shutil.copyfileobj(f,self.wfile)
            return
        if path not in ('/','/index.html','/studio.html','/css/style.css','/js/studio.js','/js/landing-motion.js','/js/vendor/gsap.min.js','/js/vendor/ScrollTrigger.min.js','/js/vendor/three.min.js','/js/vendor/vanta.net.min.js','/js/hero-net.js'):return self.send_error(404)
        super().do_GET()
    def do_POST(self):
        if not self.local_host_ok():return
        if not self.authorized():return
        self.close_connection=True
        owner=self.session()
        if not owner:return self.send_json(401,{'error':'Sesi berakhir. Muat ulang Studio.'})
        if self.headers.get('Origin') not in ((ORIGIN,) if HOSTED else (None,'http://127.0.0.1:8765','http://localhost:8765')):return self.send_json(403,{'error':'Origin tidak diizinkan'})
        if urlsplit(self.path).path=='/api/jobs/export':
            try:
                n=int(self.headers.get('Content-Length','0'))
                if not 0<n<=2*1024*1024 or self.headers.get_content_type()!='application/json':raise ValueError('Permintaan render tidak valid.')
                req=json.loads(self.read_body(n))
                if not isinstance(req,dict):raise ValueError('Permintaan render tidak valid.')
                # Validate cheap input and ownership now; full probe runs under worker semaphore.
                media(req.get('id'),owner)
                if req.get('broll'):media(req['broll'],owner,'image')
                req['segments']=validated_segments(req.get('segments',[]))
                jid=jobs.enqueue(DATA,owner,req)
                jobs.start(DATA,PROCESS,queued_export)
                return self.send_json(202,{'id':jid,'state':'queued'})
            except (ValueError,TypeError,KeyError,TimeoutError):return self.send_json(400,{'error':'Permintaan render tidak valid atau antrean penuh.'})
        if not PROCESS.acquire(blocking=False):
            self.close_connection=True
            return self.send_json(429,{'error':'Server sedang memproses pekerjaan lain.'})
        try:
            cleanup()
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=MAX:raise ValueError(f'Batas ukuran {MAX//1024//1024} MB.')
            path=urlsplit(self.path).path
            if path=='/api/upload':
                if HOSTED and (shutil.disk_usage(DATA).free<512*1024**2 or len(list(DATA.iterdir()))>=30):
                    raise ValueError('Penyimpanan sementara penuh. Tunggu penghapusan otomatis.')
                kind=parse_qs(urlsplit(self.path).query).get('kind',['video'])[0]
                if kind not in ('video','image'):raise ValueError('Jenis media tidak didukung.')
                if kind=='image' and n>10*1024**2:raise ValueError('Batas gambar B-roll 10 MB.')
                id,folder=new_folder(owner,kind);p=folder/'source'
                try:
                    with p.open('wb') as f:
                        for chunk in self.body_chunks(n):
                            f.write(chunk)
                    info=probe(p)
                    fmt=set(info['format']['format_name'].split(','))
                    if not fmt.intersection(IMAGE_FORMATS if kind=='image' else VIDEO_FORMATS):
                        raise ValueError('Format file tidak didukung.')
                    videos=[v for v in info['streams'] if v.get('codec_type')=='video']
                    if not videos:raise ValueError('Media tidak memiliki jalur video/gambar.')
                    if kind=='video':
                        duration=float(info['format'].get('duration',0))
                        if not math.isfinite(duration) or not 0<duration<=MAX_SECONDS:raise ValueError(f'Durasi sumber maksimum {MAX_SECONDS} detik.')
                    for stream in videos:
                        w,h=int(stream.get('width',0)),int(stream.get('height',0))
                        if LITE and kind=='video' and (max(w,h)>1280 or w*h>1280*720):raise ValueError('Hosting ringan menerima video sumber hingga 720p.')
                        if not 0<w<=4096 or not 0<h<=4096 or w*h>3840*2160:raise ValueError('Resolusi sumber maksimum sekitar 4K.')
                except Exception:
                    shutil.rmtree(folder,ignore_errors=True);raise
                return self.send_json(200,{'id':id})
            if n>10*1024*1024:raise ValueError('Data terlalu besar.')
            if path not in ('/api/analyze','/api/transcribe','/api/export','/api/clear-session','/api/reframe','/api/trim-silence','/api/admin/testers/create','/api/admin/testers/revoke','/api/integrations/youtube','/api/integrations/text','/api/integrations/image','/api/local/review','/api/local/scenes','/api/local/graphic','/api/local/llm-review'):return self.send_json(404,{'error':'Endpoint tidak ditemukan'})
            if self.headers.get_content_type()!='application/json':raise ValueError('Content-Type harus application/json.')
            req=json.loads(self.read_body(n))
            if not isinstance(req,dict):raise ValueError('Data permintaan tidak valid.')
            if path=='/api/local/llm-review':
                if self.role!='developer':return self.send_json(403,{'error':'LLM beta hanya untuk developer.'})
                if req.get('consent') is not True:raise ValueError('Persetujuan pemrosesan model diperlukan.')
                text=req.get('text')
                if not isinstance(text,str) or not 1<=len(text.strip())<=6000:raise ValueError('Teks harus 1–6000 karakter.')
                if not local_llm.status()['configured']:raise ValueError('Model lokal belum dikonfigurasi.')
                integrations.quota(DATA,'local_llm',20)
                return self.send_json(200,local_llm.review(text))
            if path.startswith('/api/local/'):
                p=media(req.get('id'),owner)
                start,end=validate_range(p,req)
                if path.endswith('/review'):
                    return self.send_json(200,local_engine.review(validated_segments(req.get('segments',[])),start,end))
                if path.endswith('/scenes'):
                    return self.send_json(200,{'scenes':local_engine.scene_changes(p,start,end,run,INPUT_FLAGS)})
                if HOSTED and (shutil.disk_usage(DATA).free<512*1024**2 or len(list(DATA.iterdir()))>=30):raise ValueError('Penyimpanan sementara penuh.')
                data=local_engine.graphic(req.get('title'),req.get('theme','emerald'))
                iid,folder=new_folder(owner,'image')
                try:
                    (folder/'source').write_bytes(data)
                    (folder/'generated').touch()
                except Exception:
                    shutil.rmtree(folder,ignore_errors=True);raise
                return self.send_json(200,{'id':iid,'url':'/api/generated/'+iid})
            if path.startswith('/api/integrations/'):
                if self.role!='developer':return self.send_json(403,{'error':'Integrasi hanya untuk developer.'})
                if req.get('consent') is not True:raise ValueError('Persetujuan pengiriman ke penyedia eksternal diperlukan.')
                if path.endswith('/youtube'):return self.send_json(200,integrations.youtube(DATA,req.get('url')))
                if path.endswith('/text'):return self.send_json(200,{'text':integrations.ai_text(DATA,req.get('text'))})
                if HOSTED and (shutil.disk_usage(DATA).free<512*1024**2 or len(list(DATA.iterdir()))>=30):raise ValueError('Penyimpanan sementara penuh.')
                data=integrations.ai_image(DATA,req.get('prompt'))
                iid,folder=new_folder(owner,'image')
                try:
                    (folder/'source').write_bytes(data)
                    info=probe(folder/'source')
                    if 'png_pipe' not in info['format']['format_name'].split(','):raise ValueError('Gambar tidak valid.')
                    (folder/'generated').touch()
                except Exception:
                    shutil.rmtree(folder,ignore_errors=True);raise
                return self.send_json(200,{'id':iid,'url':'/api/generated/'+iid})
            if path.startswith('/api/admin/'):
                if not HOSTED or self.role!='developer':return self.send_json(403,{'error':'Akses developer diperlukan.'})
                name=req.get('username')
                if not isinstance(name,str) or name==USERNAME:raise ValueError('Username tidak valid.')
                if path.endswith('/create'):return self.send_json(200,{'username':name,'password':accounts.create(DATA,name)})
                return self.send_json(200,{'revoked':accounts.revoke(DATA,name)})
            if path=='/api/clear-session':
                jobs.clear(DATA,owner)
                deleted=0
                for folder in DATA.iterdir():
                    try:
                        owned_folder(folder.name,owner)
                        shutil.rmtree(folder)
                        deleted+=1
                    except (ValueError,OSError):pass
                return self.send_json(200,{'deleted':deleted})
            p=media(req.get('id'),owner)
            req['segments']=validated_segments(req.get('segments',[]))
            if path=='/api/analyze':result=analysis(p,req['segments'],req.get('length',30))
            elif path=='/api/transcribe':result={'segments':transcribe(p)}
            elif path=='/api/reframe':result=face_anchor(p,*validate_range(p,req))
            elif path=='/api/trim-silence':result=trim_silence(p,*validate_range(p,req))
            else:
                if not isinstance(req.get('manual',''),str) or len(req.get('manual',''))>2000:raise ValueError('Caption maksimum 2000 karakter.')
                if req.get('ratio','9:16') not in ('9:16','16:9','1:1') or req.get('quality','720') not in ('480','720','1080') or (LITE and req.get('quality','720')!='480'):raise ValueError('Pengaturan ekspor tidak valid.')
                for key in ('start','end','broll_time','broll_duration'):
                    if key in req and not math.isfinite(float(req[key])):raise ValueError('Waktu tidak valid.')
                result=export(p,req,owner)
            self.send_json(200,result)
        except Exception as e:
            if not isinstance(e,ValueError):LOG.warning('Processing failed: %s',type(e).__name__)
            self.send_json(400,{'error':str(e)[:500] if not HOSTED else ('Pemrosesan gagal. Periksa format, durasi, atau pengaturan.' if not isinstance(e,ValueError) else str(e)[:200])})
        finally:
            PROCESS.release()
if __name__=='__main__':
    if not shutil.which('ffmpeg') or not shutil.which('ffprobe'):print('Install FFmpeg dan FFprobe terlebih dahulu.');sys.exit(1)
    if HOSTED and (len(PASSWORD)<16 or not ORIGIN.startswith('https://')):
        sys.exit('Set AIRCRAFT_PASSWORD (16+ chars) and HTTPS AIRCRAFT_PUBLIC_ORIGIN / RENDER_EXTERNAL_URL.')
    jobs.recover(DATA)
    host='0.0.0.0' if HOSTED or CONTAINER_LOCAL else '127.0.0.1'
    port=int(os.getenv('PORT','10000')) if HOSTED else 8765
    print(f'AirCraft Studio: {host}:{port}',flush=True)
    with BoundedHTTPServer((host,port),Handler) as http:
        http.serve_forever()
