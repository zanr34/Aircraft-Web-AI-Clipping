"""Invite-only tester accounts. No public signups. Credentials are hashed."""
import hashlib
import hmac
import re
import secrets
import sqlite3
from contextlib import contextmanager

ROUNDS=310000

@contextmanager
def db(root):
    connection=sqlite3.connect(root/'accounts.sqlite3',timeout=5)
    try:
        connection.execute('CREATE TABLE IF NOT EXISTS testers (username TEXT PRIMARY KEY,salt BLOB NOT NULL,digest BLOB NOT NULL)')
        yield connection
        connection.commit()
    finally:
        connection.close()

def valid(name):
    return isinstance(name,str) and re.fullmatch(r'[a-zA-Z0-9_-]{3,32}',name) is not None

def derive(password,salt):
    return hashlib.pbkdf2_hmac('sha256',password.encode(),salt,ROUNDS)

def create(root,name):
    if not valid(name):raise ValueError('Username 3-32 karakter: huruf, angka, underscore atau strip.')
    password=secrets.token_urlsafe(24)
    salt=secrets.token_bytes(16)
    digest=derive(password,salt)
    with db(root) as conn:
        conn.execute('BEGIN IMMEDIATE')
        if conn.execute('SELECT COUNT(*) FROM testers').fetchone()[0]>=20:raise ValueError('Maksimum 20 akun penguji.')
        try:conn.execute('INSERT INTO testers VALUES (?,?,?)',(name,salt,digest))
        except sqlite3.IntegrityError:raise ValueError('Username sudah digunakan.') from None
    return password

def verify(root,name,password):
    if not valid(name) or not isinstance(password,str) or len(password)>128:return False
    with db(root) as conn:
        row=conn.execute('SELECT salt,digest FROM testers WHERE username=?',(name,)).fetchone()
    if row is None:return False
    return hmac.compare_digest(derive(password,row[0]),row[1])

def list_testers(root):
    with db(root) as conn:return [row[0] for row in conn.execute('SELECT username FROM testers ORDER BY username')]

def revoke(root,name):
    if not valid(name):raise ValueError('Username tidak valid.')
    with db(root) as conn:return conn.execute('DELETE FROM testers WHERE username=?',(name,)).rowcount==1
