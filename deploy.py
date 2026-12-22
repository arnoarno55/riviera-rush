"""Publish this static site from main using a one-time, payload-bound GitHub OIDC token."""
import base64
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urljoin, urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request

REPO = 'arnoarno55/riviera-rush'
BASE = 'https://arnaudjoakim.com/'
TARGET = BASE + 'riviera-rush/'
RECEIVER = BASE + 'aj-publish.php'
ROOT = Path(__file__).resolve().parent / 'site'
FILES = tuple(json.loads((ROOT.parent / 'files.json').read_text(encoding='utf-8')))


class Direct(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def get(url, token=None, body=None):
    headers = {'Cache-Control': 'no-cache', 'User-Agent': 'portfolio-publish/1'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    if body:
        headers['Content-Type'] = 'application/octet-stream'
    request = Request(url, data=body, headers=headers)
    with build_opener(Direct).open(request, timeout=25) as response:
        return response.read(4_000_000)


def encode_bundle(release):
    files = {k: base64.b64encode(v).decode('ascii') for k, v in release.items()}
    body = base64.b64encode(gzip.compress(json.dumps(files).encode(), mtime=0))
    if len(body) > 2_500_000:
        sys.exit('Release too large')
    return body


APP_FILES = ('assets.js', 'game.js', 'style.css', 'share.png', 'fr/index.html', 'index.html')


def validate_page(html, name):
    url = TARGET + name[:-10]
    lang = "fr-CA" if name.startswith("fr/") else "en-CA"
    required = [
        '<html lang="' + lang + '"', '<title>Riviera Rush', '<meta name="description"',
        '<link rel="canonical" href="' + url + '"',
        '<link rel="alternate" hreflang="fr-CA" href="' + TARGET + 'fr/"',
        '<link rel="alternate" hreflang="en-CA" href="' + TARGET + '"',
        'G-ED4JSV6HV7', 'id="aj-end"', 'id="language"', '<h1',
        '/brand/brand.css', '/brand/site.css', '/riviera-rush/share.png',
        '/riviera-rush/style.css', '/riviera-rush/game.js', '/riviera-rush/assets.js'
    ]
    for marker in required:
        if marker not in html:
            sys.exit('Missing ' + marker + ' on ' + name)
    if html.count('GTM-WFVJDPRF') != 1 or re.search(r'<meta\b[^>]*\bnoindex\b', html, re.I):
        sys.exit('Check indexing and analytics on ' + name)
    for value in re.findall(r'\b(?:src|href)=["\']([^"\']+)["\']', html, re.I):
        ref = urlsplit(urljoin(url, value))
        if ref.hostname == urlsplit(BASE).hostname and ref.path.startswith('/riviera-rush/'):
            path = ref.path[len('/riviera-rush/'):]
            if not path or path.endswith('/'):
                path += 'index.html'
            if path not in APP_FILES:
                sys.exit('Unlisted file ' + path)
    for attrs, script in re.findall(r'<script\b([^>]*)>(.*?)</script>', html, re.I | re.S):
        if script.strip() and 'json' not in attrs.lower():
            subprocess.run(['node', '--check'], input=script.encode(), check=True)


def pack():
    if FILES != APP_FILES:
        sys.exit('Unexpected filename or order in files.json')
    if ROOT.is_symlink() or not ROOT.is_dir():
        sys.exit('Missing site directory')
    entries = list(ROOT.rglob('*'))
    if any(p.is_symlink() for p in entries) or set(p.relative_to(ROOT).as_posix() for p in entries) != {*APP_FILES, 'fr'}:
        sys.exit('Unexpected release contents')
    release = {}
    for name in FILES:
        p = ROOT / name
        if not p.is_file() or not 0 < p.stat().st_size <= 1_500_000:
            sys.exit('Invalid static file ' + name)
        data = p.read_bytes()
        if b'<?' in data:
            sys.exit('Static content rejected by receiver: ' + name)
        if name == 'share.png':
            if not data.startswith(b'\x89PNG\r\n\x1a\n') or not data.endswith(b'IEND\xaeB\x60\x82'):
                sys.exit('Invalid share image')
        else:
            text = data.decode('utf-8')
            if not text.strip() or re.search(
                r'chatgpt\.com/space/|drive\.google\.com/|-----BEGIN .*PRIVATE KEY-----'
                r'|(?:sk-(?:proj-)?[A-Za-z0-9_-]{20,})|(?:[A-Z]:[\\/]+Users[\\/]+)'
                r'|127\.0\.0\.1|localhost:\d+|(?:chrome|file)://', text, re.I
            ):
                sys.exit('Check content of ' + name)
            if name.endswith('.js'):
                subprocess.run(['node', '--check'], input=data, check=True)
            if name.endswith('index.html'):
                validate_page(text, name)
        release[name] = data
    body = encode_bundle(release)
    print('Validated', len(release), 'files,', len(body), 'encoded bytes')
    return release


def publish(release):
    env = os.environ
    if (env['GITHUB_REPOSITORY'] != REPO or env['GITHUB_REF'] != 'refs/heads/main'
            or env['GITHUB_REPOSITORY_ID'] != '1506670489'):
        sys.exit('Not the production branch')
    sha = env['GITHUB_SHA']
    head = json.loads(get('https://api.github.com/repos/' + REPO + '/commits/main', env['GH_TOKEN']))
    if head['sha'] != sha:
        sys.exit('Superseded commit. Run this workflow on the latest main instead.')
    body = encode_bundle(release)
    audience = RECEIVER + '/' + hashlib.sha256(body).hexdigest()
    url = env['ACTIONS_ID_TOKEN_REQUEST_URL'] + '&audience=' + quote(audience, safe='')
    jwt = json.loads(get(url, env['ACTIONS_ID_TOKEN_REQUEST_TOKEN']))['value']
    print('::add-mask::' + jwt, flush=True)
    try:
        receipt = json.loads(get(RECEIVER, body=jwt.encode('ascii') + b'\n' + body))
    except HTTPError as e:
        reason = e.read(96)
        if re.fullmatch(rb'aj: [a-z -]+', reason):
            print(reason.decode())
        sys.exit('InMotion returned HTTP ' + str(e.code))
    if receipt.get('deployed') != sha:
        sys.exit('Missing deployment confirmation')
    print('InMotion accepted', sha, 'and updated', receipt['updated'], 'file(s)')
    for name, expected in release.items():
        url = TARGET + (name[:-10] if name.endswith('index.html') else name)
        for attempt in range(5):
            try:
                if get(url + '?release=' + sha + '-' + str(attempt)) == expected and get(url) == expected:
                    print('Verified', url, hashlib.sha256(expected).hexdigest())
                    break
            except (URLError, TimeoutError):
                pass
            time.sleep(3 * (attempt + 1))
        else:
            sys.exit('Live verification failed for ' + url)
    with open(env['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as out:
        print('Verified [' + TARGET + '](' + TARGET + ') against ' + sha + ' for all ' + str(len(release)) + ' files.', file=out)


if __name__ == '__main__':
    if sys.argv[1:] == ['check']:
        pack()
    elif sys.argv[1:] == ['publish']:
        publish(pack())
    else:
        sys.exit('Usage: python3 -I deploy.py check | publish')
