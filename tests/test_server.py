"""Regression tests for AirCraft. Run: python -m unittest discover -s tests -v."""
import base64
import json
import io
import shutil
import subprocess
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from unittest.mock import patch
import server
import accounts
import jobs
import integrations
import local_engine
import local_llm
import os
from unittest.mock import MagicMock


class LocalLLMTests(unittest.TestCase):
    def test_off_by_default(self):
        with patch.dict(os.environ,{},clear=True):
            self.assertFalse(local_llm.status()['configured'])
            with self.assertRaises(ValueError):local_llm.review('Hello')
    def test_private_model_and_endpoint(self):
        base={'AIRCRAFT_LLM_MODE':'ollama','AIRCRAFT_LLM_MODEL':'qwen2.5:3b'}
        with patch.dict(os.environ,base,clear=True):
            self.assertEqual(local_llm.settings()[1],'http://127.0.0.1:11434/v1')
        for extras in ({'AIRCRAFT_LLM_BASE_URL':'https://external.example/v1'},{'AIRCRAFT_LLM_MODEL':'qwen-cloud'}):
            with patch.dict(os.environ,{**base,**extras},clear=True):self.assertIsNone(local_llm.settings())
    def test_router_requires_local_assertion_token_and_route(self):
        env={'AIRCRAFT_LLM_MODE':'9router','AIRCRAFT_ROUTER_KEY':'test-private-token-123','AIRCRAFT_ROUTER_MODEL':'ollama/qwen2.5:3b'}
        with patch.dict(os.environ,env,clear=True):self.assertIsNone(local_llm.settings())
        with patch.dict(os.environ,{**env,'AIRCRAFT_ROUTER_LOCAL_ONLY':'1'},clear=True):
            self.assertEqual(local_llm.settings()[2],'ollama/qwen2.5:3b')
        with patch.dict(os.environ,{**env,'AIRCRAFT_ROUTER_LOCAL_ONLY':'1','AIRCRAFT_ROUTER_MODEL':'cloud/other'},clear=True):
            self.assertIsNone(local_llm.settings())
    def test_mock_completion_and_failure(self):
        with patch.dict(os.environ,{'AIRCRAFT_LLM_MODE':'ollama'},clear=True),patch('local_llm.build_opener') as build:
            opener=build.return_value
            response=opener.open.return_value.__enter__.return_value
            response.read.return_value=b'{"choices":[{"message":{"content":"Hook test"}}]}'
            self.assertEqual(local_llm.review('Test transcript')['text'],'Hook test')
            request=opener.open.call_args.args[0]
            self.assertEqual(request.full_url,'http://127.0.0.1:11434/v1/chat/completions')
            self.assertFalse(json.loads(request.data)['stream'])
            opener.open.side_effect=OSError('offline')
            with self.assertRaises(ValueError):local_llm.review('Test transcript')

    def test_response_limit(self):
        with patch.dict(os.environ,{'AIRCRAFT_LLM_MODE':'ollama'},clear=True),patch('local_llm.build_opener') as build:
            response=build.return_value.open.return_value.__enter__.return_value
            response.read.return_value=b'x'*(local_llm.MAX_RESPONSE_BYTES+1)
            with self.assertRaises(ValueError):local_llm.review('Test')
            response.read.assert_called_once_with(local_llm.MAX_RESPONSE_BYTES+1)


class LocalEngineTests(unittest.TestCase):
    def test_review(self):
        result=local_engine.review([{'start':0,'end':3,'text':'Tips editing video. Editing cepat.'}],0,3)
        self.assertIn('editing',result['keywords'])
        self.assertTrue(result['hooks'])
    def test_graphic(self):
        if __import__('importlib.util').util.find_spec('cv2') is None:self.skipTest('OpenCV unavailable')
        self.assertTrue(local_engine.graphic('AirCraft test','emerald').startswith(b'\x89PNG'))
        with self.assertRaises(ValueError):local_engine.graphic('','emerald')


class ProviderTests(unittest.TestCase):
    def test_youtube_allowlist(self):
        self.assertEqual(integrations.youtube_id('https://youtu.be/abcdefghijk'),'abcdefghijk')
        self.assertEqual(integrations.youtube_id('https://www.youtube.com/watch?v=abcdefghijk'),'abcdefghijk')
        for url in ('https://evil.example/watch?v=abcdefghijk','http://youtu.be/abcdefghijk','https://youtu.be@evil.example/abcdefghijk'):
            with self.assertRaises(ValueError):integrations.youtube_id(url)
    def test_quota(self):
        with tempfile.TemporaryDirectory() as tmp:
            integrations.quota(Path(tmp),'test',1)
            with self.assertRaises(ValueError):integrations.quota(Path(tmp),'test',1)


class QueueTests(unittest.TestCase):
    def test_ownership_and_recovery(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            job=jobs.enqueue(root,'owner',{'id':'fixture'})
            self.assertEqual(jobs.get(root,'owner',job)['state'],'queued')
            self.assertIsNone(jobs.get(root,'other',job))
            jobs.recover(root)
            self.assertEqual(jobs.get(root,'owner',job)['state'],'failed')
            jobs.clear(root,'owner')
            self.assertIsNone(jobs.get(root,'owner',job))

    def test_payload_limit_and_nonfinite_values(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            with self.assertRaises(ValueError):jobs.enqueue(root,'owner',{'text':'é'*jobs.MAX_PAYLOAD_BYTES})
            with self.assertRaises(ValueError):jobs.enqueue(root,'owner',{'number':float('nan')})
            self.assertFalse((root/'jobs.sqlite3').exists())
            job=jobs.enqueue(root,'owner',{'text':'Halo'})
            self.assertEqual(jobs.get(root,'owner',job)['state'],'queued')


class RequestLimitsTests(unittest.TestCase):
    def handler(self,data):
        h=object.__new__(server.Handler)
        h.rfile=io.BytesIO(data)
        h.connection=MagicMock()
        return h

    def test_exact_body_and_truncation(self):
        h=self.handler(b'abc')
        self.assertEqual(h.read_body(3),b'abc')
        with self.assertRaises(ValueError):self.handler(b'a').read_body(2)

    def test_hosted_body_deadline(self):
        h=self.handler(b'abc')
        with patch.object(server,'HOSTED',True),patch('server.time.monotonic',side_effect=[0,0,121]):
            with self.assertRaises(TimeoutError):h.read_body(3)
        h.connection.settimeout.assert_called_with(30)

    def test_connection_slots(self):
        with server.BoundedHTTPServer(('127.0.0.1',0),server.Handler,max_connections=1) as http:
            with patch.object(server.ThreadingHTTPServer,'process_request') as start,patch.object(http,'shutdown_request') as reject,patch.object(server.ThreadingHTTPServer,'process_request_thread'):
                http.process_request('first',('127.0.0.1',1))
                http.process_request('second',('127.0.0.1',2))
                self.assertEqual(start.call_count,1)
                reject.assert_called_once_with('second')
                http.process_request_thread('first',('127.0.0.1',1))
                http.process_request('third',('127.0.0.1',3))
                self.assertEqual(start.call_count,2)
                http.process_request_thread('third',('127.0.0.1',3))


class AccountsTests(unittest.TestCase):
    def test_tester_accounts(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            password=accounts.create(root,'beta_test')
            self.assertTrue(accounts.verify(root,'beta_test',password))
            self.assertFalse(accounts.verify(root,'beta_test','wrong'))
            self.assertEqual(accounts.list_testers(root),['beta_test'])
            self.assertTrue(accounts.revoke(root,'beta_test'))
            self.assertFalse(accounts.verify(root,'beta_test',password))


class CropTests(unittest.TestCase):
    def test_expression(self):
        self.assertEqual(server.crop_expression([],'x',.5),'0.5000')
        expr=server.crop_expression([{'t':0,'x':.2},{'t':1,'x':.8}],'x',.5)
        self.assertIn('if(lt(t,1.0000)',expr)


class MediaTests(unittest.TestCase):
    def test_segments(self):
        self.assertEqual(server.validated_segments([{'start':0,'end':2,'text':'Halo'}])[0]['end'],2)
        for segments in ([{'start':0,'end':float('nan'),'text':'x'}],
                         [{'start':4,'end':1,'text':'x'}], [{}], 'not a list'):
            with self.assertRaises(ValueError):
                server.validated_segments(segments)

    def test_owner_and_kind(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(server,'DATA',Path(tmp)):
            uid, folder=server.new_folder('one','video')
            (folder/'source').write_bytes(b'test')
            self.assertEqual(server.media(uid,'one'),folder/'source')
            for media_id, owner, kind in [(uid,'two','video'),(uid,'one','image'),('../','one','video')]:
                with self.assertRaises(ValueError):
                    server.media(media_id,owner,kind)


@unittest.skipUnless(shutil.which('ffmpeg') and shutil.which('ffprobe'),'FFmpeg required')
class IntegrationTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.patch=patch.multiple(server,DATA=Path(self.tmp.name),HOSTED=True,
            ORIGIN='https://aircraft.example',USERNAME='tester',PASSWORD='test-only-long-password',
            MAX=100*1024*1024,MAX_SECONDS=120,MAX_EXPORT=60)
        self.patch.start()
        self.addCleanup(self.patch.stop)
        self.http=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler)
        self.thread=threading.Thread(target=self.http.serve_forever,daemon=True)
        self.thread.start()
        self.addCleanup(self.http.server_close)
        self.addCleanup(self.http.shutdown)
        self.base='http://127.0.0.1:'+str(self.http.server_port)
        self.auth='Basic '+base64.b64encode(b'tester:test-only-long-password').decode()

    def request(self,path,data=None,cookie=None,origin='https://aircraft.example',authorized=True):
        headers={}
        if authorized:headers['Authorization']=self.auth
        if cookie:headers['Cookie']=cookie
        if data is not None:
            headers['Origin']=origin
            if isinstance(data,bytes):headers['Content-Type']='application/octet-stream'
            else:
                headers['Content-Type']='application/json'
                data=json.dumps(data).encode()
        try: r=urlopen(Request(self.base+path,data=data,headers=headers),timeout=90)
        except HTTPError as error:r=error
        with r:return r.status,r.headers,r.read()

    def test_assets_and_private_render(self):
        for p in ('/','/css/style.css','/studio.html','/js/studio.js','/healthz'):
            self.assertEqual(self.request(p)[0],200,p)
        self.assertEqual(self.request('/studio.html',authorized=False)[0],401)
        self.assertEqual(self.request('/api/health',authorized=False)[0],401)
        def new_session():
            status,headers,body=self.request('/api/health')
            self.assertEqual(status,200)
            self.assertTrue(json.loads(body)['hosted'])
            self.assertIn('HttpOnly',headers['Set-Cookie'])
            return headers['Set-Cookie'].split(';')[0]
        first,second=new_session(),new_session()
        self.assertNotEqual(first,second)
        video=Path(self.tmp.name)/'fixture.mp4'
        subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','lavfi','-i','color=c=green:s=320x240:r=15','-f','lavfi','-i','sine=frequency=440','-t','2','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',str(video)],check=True,timeout=30)
        data=video.read_bytes()
        self.assertEqual(self.request('/api/upload',data,first,'https://other.example')[0],403)
        self.assertEqual(self.request('/api/upload',b'not video',first)[0],400)
        status,_,body=self.request('/api/upload',data,first)
        self.assertEqual(status,200,body)
        uid=json.loads(body)['id']
        self.assertEqual(self.request('/api/analyze',{'id':uid},second)[0],400)
        status,_,body=self.request('/api/analyze',{'id':uid,'length':15},first)
        self.assertEqual(status,200,body)
        self.assertTrue(json.loads(body)['clips'])
        status,_,body=self.request('/api/trim-silence',{'id':uid,'start':0,'end':1},first)
        self.assertEqual(status,200,body)
        self.assertFalse(json.loads(body)['changed'])
        if __import__('importlib.util').util.find_spec('cv2') is not None:
            status,_,body=self.request('/api/reframe',{'id':uid,'start':0,'end':1},first)
            self.assertEqual(status,200,body)
            self.assertEqual(json.loads(body)['samples'],0)
        status,_,body=self.request('/api/export',{'id':uid,'start':0,'end':1,'manual':'AirCraft test','ratio':'9:16','quality':'720','denoise':True,'crop_x':.8,'crop_y':.3},first)
        self.assertEqual(status,200,body)
        download=json.loads(body)['download']
        self.assertEqual(self.request(download,cookie=second)[0],404)
        status,headers,body=self.request(download,cookie=first)
        self.assertEqual(status,200)
        self.assertEqual(headers['Content-Type'],'video/mp4')
        self.assertGreater(len(body),1000)
        status,_,body=self.request('/api/jobs/export',{'id':uid,'start':0,'end':1,'ratio':'9:16','quality':'720','dynamic_crop':__import__('importlib.util').util.find_spec('cv2') is not None},first)
        self.assertEqual(status,202,body)
        job=json.loads(body)['id']
        self.assertEqual(self.request('/api/jobs/'+job,cookie=second)[0],404)
        import time
        for _ in range(60):
            status,_,body=self.request('/api/jobs/'+job,cookie=first)
            self.assertEqual(status,200,body)
            result=json.loads(body)
            if result['state'] in ('done','failed'):break
            time.sleep(.5)
        self.assertEqual(result['state'],'done',result)
        self.assertEqual(self.request(result['result']['download'],cookie=first)[0],200)
        self.assertEqual(self.request('/api/clear-session',{},second)[0],200)
        self.assertEqual(self.request(download,cookie=first)[0],200)
        self.assertEqual(self.request('/api/clear-session',{},first)[0],200)
        self.assertEqual(self.request(download,cookie=first)[0],404)


if __name__=='__main__':
    unittest.main()
