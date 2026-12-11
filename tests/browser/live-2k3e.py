import hashlib, pathlib, re, subprocess, urllib.request, urllib.parse
from html.parser import HTMLParser
BASE='https://app.malix.se/index.html'
SHA='2cb3175550584e9d1e3e412065f5c569cfb3b702'
class Page(HTMLParser):
    def __init__(self):
        super().__init__(); self.assets=[]; self.gate=False
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='main': self.gate='hidden' in a and 'inert' in a and a.get('aria-hidden')=='true'
        if tag=='script' and a.get('src'): self.assets.append(a['src'])
        if tag=='link' and a.get('rel')=='stylesheet': self.assets.append(a['href'])
def fetch(url):
    assert urllib.parse.urlsplit(url).scheme=='https'
    req=urllib.request.Request(url,headers={'Cache-Control':'no-cache','User-Agent':'Malix-release-verification'})
    with urllib.request.urlopen(req,timeout=25) as response:
        assert response.status==200
        assert urllib.parse.urlsplit(response.url).scheme=='https'
        assert urllib.parse.urlsplit(response.url).hostname=='app.malix.se'
        return response.read()
def expected(path):
    return subprocess.check_output(['git','show',SHA+':'+path])
def check(path,url):
    actual=fetch(url); wanted=expected(path)
    assert actual==wanted, 'BYTE MISMATCH '+path
    print('MATCH',path,hashlib.sha256(actual).hexdigest(),flush=True)
    return actual
html=check('index.html',BASE)
p=Page(); p.feed(html.decode()); assert p.gate
print('PASS initial HTML main hidden/inert/aria-hidden',flush=True)
for src in p.assets:
    url=urllib.parse.urljoin(BASE,src); u=urllib.parse.urlsplit(url)
    if u.hostname!='app.malix.se':
        assert u.scheme=='https'
        print('EXTERNAL HTTPS dependency (not byte-pinned)',u.hostname,flush=True)
        continue
    path=u.path.lstrip('/')
    check(path,url)
    print('VERSION',path,u.query or '(unversioned)',flush=True)
print('PASS HTTPS certificate validation and all first-party asset byte comparisons',flush=True)
