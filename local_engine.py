"""AirCraft offline analysis and graphic overlays, without cloud API requests."""
import math
import re
import unicodedata
from collections import Counter

STOP=set('yang dan atau ini itu untuk dari pada dengan adalah dalam tidak juga bisa akan agar kita kamu saya lebih sebagai oleh suatu tentang bagaimana the a an and or of in to is it for with that this you your we are on be as from'.split())

def review(segments,start,end):
    """Extractive analysis: no generative model, no claim of viral probability."""
    sentences=[]
    for item in segments:
        if item['end']<=start or item['start']>=end:continue
        sentences.extend(re.split(r'(?<=[.!?])\s+',item['text']))
    sentences=[' '.join(t.split())[:220] for t in sentences if t.strip()][:150]
    words=[w for sentence in sentences for w in re.findall(r'[^\W\d_]{3,}',sentence.lower(),re.UNICODE) if w not in STOP]
    counts=Counter(words)
    terms=[w for w,_ in counts.most_common(6)]
    total_words=sum(len(s.split()) for s in sentences)
    pace=round(total_words/max(1,end-start)*60)
    def score(s):
        tokens=re.findall(r'[^\W\d_]{3,}',s.lower(),re.UNICODE)
        return sum(counts[w] for w in set(tokens) if w in counts)/max(1,len(tokens)) + (2 if re.search(r'\b(cara|tips|kenapa|mengapa|why|how)\b',s,re.I) else 0)
    hooks=sorted(dict.fromkeys(sentences),key=score,reverse=True)[:3]
    tips=['Periksa apakah klip dapat dipahami tanpa konteks video panjang.']
    if not sentences:tips.append('Tambahkan transkripsi atau caption sebelum analisis teks.')
    elif pace>210:tips.append('Ucapan relatif padat; periksa keterbacaan caption.')
    else:tips.append('Tinjau kalimat pembuka dan jeda antar ucapan.')
    return {'keywords':terms,'hooks':hooks,'words_per_minute_estimate':pace,'tips':tips,'method':'Ekstraksi teks lokal dan frekuensi kata; bukan prediksi viral.'}

def scene_changes(p,start,end,run,input_flags):
    """Sample scene changes with HSV histogram distance, not an identity detector."""
    import cv2
    import numpy as np
    duration=end-start
    fps=min(2.0,120/max(duration,.1))
    w,h=160,90
    raw=run(['ffmpeg','-v','error','-ss',str(start),*input_flags,'-i',str(p),'-an','-t',str(duration),'-vf',f'fps={fps},scale={w}:{h}','-frames:v','120','-f','rawvideo','-pix_fmt','bgr24','-threads','1','-'],90)
    size=w*h*3; prev=None; result=[]
    for offset in range(0,len(raw)-size+1,size):
        frame=np.frombuffer(raw[offset:offset+size],dtype=np.uint8).reshape(h,w,3)
        hsv=cv2.cvtColor(frame,cv2.COLOR_BGR2HSV)
        hist=cv2.calcHist([hsv],[0,1],None,[24,16],[0,180,0,256]);cv2.normalize(hist,hist,alpha=1,norm_type=cv2.NORM_L1)
        t=start+(offset//size)/fps
        if prev is not None and t<end:
            distance=float(cv2.compareHist(prev,hist,cv2.HISTCMP_BHATTACHARYYA))
            if distance>.48 and (not result or t-result[-1]['time']>=.75):result.append({'time':round(t,2),'strength':round(distance,3)})
        prev=hist
    return result[:30]

def graphic(title,theme):
    """Render a local designed graphic; this is a preset, not generative AI."""
    import cv2
    import numpy as np
    if not isinstance(title,str) or not 1<=len(title.strip())<=100:raise ValueError('Judul visual 1–100 karakter.')
    if theme not in ('emerald','blue','amber'):raise ValueError('Tema tidak valid.')
    text=unicodedata.normalize('NFKD',title).encode('ascii','ignore').decode().strip()
    if not text:raise ValueError('Gunakan judul dengan huruf Latin.')
    accent={'emerald':(135,230,75),'blue':(240,170,90),'amber':(70,185,250)}[theme]
    w,h=640,360
    canvas=np.zeros((h,w,3),dtype=np.uint8)
    for y in range(h):canvas[y,:,:]=(22+y//20,17+y//25,10+y//30)
    for x in range(24,w,40):cv2.line(canvas,(x,0),(x,h),(40,34,27),1)
    for y in range(24,h,40):cv2.line(canvas,(0,y),(w,y),(40,34,27),1)
    cv2.rectangle(canvas,(20,20),(620,340),(80,70,55),1)
    cv2.line(canvas,(38,75),(102,75),accent,4)
    cv2.putText(canvas,'AIRCRAFT  /  VISUAL NOTE',(38,59),cv2.FONT_HERSHEY_SIMPLEX,.46,accent,1,cv2.LINE_AA)
    words=text.split();lines=[];line=''
    for word in words:
        candidate=(line+' '+word).strip()
        if cv2.getTextSize(candidate,cv2.FONT_HERSHEY_SIMPLEX,.8,2)[0][0]>550:
            if line:lines.append(line)
            line=word[:36]
        else:line=candidate
    if line:lines.append(line)
    for i,line in enumerate(lines[:4]):cv2.putText(canvas,line,(38,130+i*42),cv2.FONT_HERSHEY_SIMPLEX,.8,(240,246,247),2,cv2.LINE_AA)
    cv2.putText(canvas,'LOCAL STUDIO  /  GRAPHIC PRESET',(38,312),cv2.FONT_HERSHEY_SIMPLEX,.42,(155,158,145),1,cv2.LINE_AA)
    ok,png=cv2.imencode('.png',canvas)
    if not ok:raise RuntimeError('Gagal membuat grafik.')
    return png.tobytes()
