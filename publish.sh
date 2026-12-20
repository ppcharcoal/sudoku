#!/usr/bin/env bash
# Publishes a version of the game for the in-app updater.
#   ./publish.sh testing   makes the current code the newest testing version
#   ./publish.sh release   approves the newest testing version: everybody gets exactly that file
# Testing signs with the app's key: KEYSTORE (default release.keystore) and KEYSTORE_PASS.
# What is new goes in updates/NOTES.txt, one line each. Commit and push updates/ and the APKs afterwards.
set -euo pipefail
cd "$(dirname "$0")"
case "${1:-}" in
testing)
  KEYSTORE=${KEYSTORE:-release.keystore}; : "${KEYSTORE_PASS:?set KEYSTORE_PASS}"; export KEYSTORE KEYSTORE_PASS
  APK=updates/sudoku-testing.apk ./build.sh
  python3 - <<'PY'
import base64, hashlib, json, os, re, subprocess, tempfile
A = 'app/src/main/assets/'
read = lambda n: open(A + n, encoding='utf-8').read()
v = dict(re.findall(r"(\w+): '?([\w.]+)'?", read('version.js').split('window.VERSION')[1]))
code, shell = int(v['code']), int(v['shell'])
manifest = open('app/src/main/AndroidManifest.xml').read()
assert 'versionCode="%d"' % code in manifest and 'versionName="%s"' % v['name'] in manifest, 'version.js and AndroidManifest.xml differ'
page = read('index.html')                        # everything in one file
page = re.sub(r'<link rel="stylesheet" href="([\w.]+)">', lambda m: '<style>\n' + read(m[1]) + '</style>', page)
page = re.sub(r'<script src="([\w.]+)"></script>', lambda m: '<script>\n' + read(m[1]).replace('</script', '<\\/script') + '</script>', page)
assert 'src="' not in page and 'stylesheet' not in page
data = page.encode()
sha = hashlib.sha256(data).hexdigest()
os.makedirs('updates/games', exist_ok=True)
open('updates/games/%d.html' % code, 'wb').write(data)
key = subprocess.run(['openssl', 'pkcs12', '-in', os.environ['KEYSTORE'], '-passin', 'env:KEYSTORE_PASS', '-nodes', '-nocerts'], check=True, capture_output=True).stdout
with tempfile.NamedTemporaryFile() as f:         # readable by this user only, removed right away
    f.write(key); f.flush()
    sig = subprocess.run(['openssl', 'dgst', '-sha256', '-sign', f.name], input=('sudoku %d %d %s' % (code, shell, sha)).encode(), check=True, capture_output=True).stdout
info = {'version': v['name'], 'code': code, 'shell': shell, 'size': len(data), 'sha256': sha, 'signature': base64.b64encode(sig).decode(),
        'notes': [l.strip() for l in open('updates/NOTES.txt', encoding='utf-8') if l.strip()]}
json.dump(info, open('updates/testing.json', 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
print('Testing is now', v['name'], '(%d KB)' % (len(data) // 1024))
PY
  ;;
release)
  cp updates/testing.json updates/release.json
  cp updates/sudoku-testing.apk sudoku.apk
  python3 -c "import json;print('Release is now', json.load(open('updates/release.json'))['version'])"
  ;;
*) sed -n '2,7p' "$0"; exit 1 ;;
esac
