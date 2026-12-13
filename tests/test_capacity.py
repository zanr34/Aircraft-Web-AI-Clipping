"""Bounded local capacity and access regression. Never targets a public host."""
import concurrent.futures
import http.client
import json
import statistics
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch
import jobs
import server


class LocalCapacityTests(unittest.TestCase):
    def test_concurrent_health_and_access(self):
        with patch.multiple(server, HOSTED=True, CONTAINER_LOCAL=False, USERNAME='test-admin', PASSWORD='test-only-password'):
            with server.BoundedHTTPServer(('127.0.0.1', 0), server.Handler, max_connections=16) as http:
                thread=threading.Thread(target=http.serve_forever, daemon=True)
                thread.start()
                try:
                    def request(path):
                        started=time.monotonic()
                        conn=http.client.HTTPConnection('127.0.0.1', http.server_port, timeout=10)
                        try:
                            conn.request('GET',path)
                            response=conn.getresponse()
                            data=response.read()
                            return response.status,dict(response.getheaders()),data,(time.monotonic()-started)*1000
                        finally:
                            conn.close()
                    for workers in (1,4,8):
                        with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
                            results=list(pool.map(request,['/healthz']*24))
                        for status,headers,data,_ in results:
                            self.assertEqual(status,200)
                            self.assertEqual(json.loads(data),{'status':'ok'})
                            self.assertEqual(headers['X-Content-Type-Options'],'nosniff')
                            self.assertEqual(headers['X-Frame-Options'],'DENY')
                            self.assertIn("frame-ancestors 'none'",headers['Content-Security-Policy'])
                        times=sorted(r[3] for r in results)
                        print(f'LOCAL health workers={workers} requests=24 p50={statistics.median(times):.2f}ms p95={times[22]:.2f}ms')
                    for path in ('/studio.html','/api/health','/api/admin/testers','/server.py'):
                        self.assertEqual(request(path)[0],401)
                    self.assertEqual(request('/healthz')[0],200)
                finally:
                    http.shutdown()
                    thread.join(timeout=5)

    def test_concurrent_queue_limits_and_recovery(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            # Initialize SQLite before concurrent admission.
            with jobs.db(root): pass
            def enqueue(owner):
                try: return owner,jobs.enqueue(root,owner,{'id':'fixture'})
                except ValueError: return owner,None
            owners=['owner'+str(i%4) for i in range(24)]
            with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
                results=list(pool.map(enqueue,owners))
            accepted=[(owner,job) for owner,job in results if job]
            self.assertEqual(len(accepted),10)
            for owner in set(owners):
                self.assertLessEqual(sum(o==owner for o,j in accepted),3)
            for owner,job in accepted:
                self.assertEqual(jobs.get(root,owner,job)['state'],'queued')
                self.assertIsNone(jobs.get(root,'unrelated-owner',job))
            jobs.recover(root)
            for owner,job in accepted:
                self.assertEqual(jobs.get(root,owner,job)['state'],'failed')
            self.assertTrue(jobs.enqueue(root,'owner0',{'id':'new'}))
            print('LOCAL queue admission: 24 attempts, 10 accepted, 14 rejected; ownership and recovery verified')
