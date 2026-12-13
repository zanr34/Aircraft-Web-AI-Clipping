"""Bounded single-instance SQLite render queue. Not a distributed worker."""
import json
import sqlite3
import threading
import time
import uuid
from contextlib import contextmanager

TTL=7200
MAX_PAYLOAD_BYTES=1024*1024
LOCK=threading.Lock()
WORKERS=set()

@contextmanager
def db(root):
    c=sqlite3.connect(root/'jobs.sqlite3',timeout=5)
    try:
        c.execute('CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, owner TEXT, state TEXT, payload TEXT, result TEXT, created REAL, updated REAL)')
        yield c
        c.commit()
    finally:
        c.close()

def enqueue(root,owner,payload):
    payload_json=json.dumps(payload,ensure_ascii=False,allow_nan=False)
    if len(payload_json.encode('utf-8'))>MAX_PAYLOAD_BYTES:
        raise ValueError('Metadata render terlalu besar (maksimum 1 MiB).')
    now=time.time()
    job=uuid.uuid4().hex
    with db(root) as c:
        c.execute('BEGIN IMMEDIATE')
        c.execute("DELETE FROM jobs WHERE updated<? AND state NOT IN ('queued','running')",(now-TTL,))
        if c.execute("SELECT COUNT(*) FROM jobs WHERE state IN ('queued','running')").fetchone()[0]>=10:
            raise ValueError('Antrean render penuh.')
        if c.execute("SELECT COUNT(*) FROM jobs WHERE owner=? AND state IN ('queued','running')",(owner,)).fetchone()[0]>=3:
            raise ValueError('Maksimum tiga pekerjaan aktif per sesi.')
        c.execute('INSERT INTO jobs VALUES (?,?,?,?,?,?,?)',(job,owner,'queued',payload_json,None,now,now))
    return job

def get(root,owner,job):
    with db(root) as c:
        row=c.execute('SELECT state,result FROM jobs WHERE id=? AND owner=?',(job,owner)).fetchone()
    if row is None:return None
    return {'id':job,'state':row[0],'result':json.loads(row[1]) if row[1] else None}

def clear(root,owner):
    with db(root) as c:c.execute('DELETE FROM jobs WHERE owner=?',(owner,))

def recover(root):
    with db(root) as c:
        c.execute("UPDATE jobs SET state='failed',payload=NULL,result=?,updated=? WHERE state IN ('queued','running')",
                  (json.dumps({'error':'Server dimulai ulang. Kirim pekerjaan lagi.'}),time.time()))

def start(root,process,render):
    key=str(root.resolve())
    with LOCK:
        if key in WORKERS:return
        WORKERS.add(key)
        def loop():
            try:
                while True:
                    with process:
                        with db(root) as c:
                            c.execute('BEGIN IMMEDIATE')
                            row=c.execute("SELECT id,owner,payload FROM jobs WHERE state='queued' ORDER BY created LIMIT 1").fetchone()
                            if row:c.execute("UPDATE jobs SET state='running',updated=? WHERE id=?",(time.time(),row[0]))
                        if row:
                            jid,owner,payload=row
                            try:result=render(owner,json.loads(payload));state='done'
                            except Exception:
                                result={'error':'Render gagal. Periksa media dan pengaturan.'};state='failed'
                            with db(root) as c:
                                c.execute('UPDATE jobs SET state=?,payload=NULL,result=?,updated=? WHERE id=?',(state,json.dumps(result),time.time(),jid))
                            continue
                    # Check and remove the worker atomically relative to start().
                    with LOCK:
                        with db(root) as c:
                            pending=c.execute("SELECT 1 FROM jobs WHERE state='queued' LIMIT 1").fetchone()
                        if pending:continue
                        WORKERS.discard(key)
                        return
            except Exception:
                with LOCK:WORKERS.discard(key)
        threading.Thread(target=loop,daemon=True,name='aircraft-render').start()
