"""Review a saved performance from the running local Music Maker studio."""
import json
import re
import subprocess
import sys
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen

from analyze import analyze, report

try:
    with urlopen('http://127.0.0.1:4747/api/sessions',timeout=4) as response:
        songs = json.load(response)
except URLError:
    sys.exit('Start Music Maker on port 4747 first, with npm start.')
if not songs:
    sys.exit('Save a jam in Music Maker first.')
for i,song in enumerate(songs,1):
    print(f"{i}. {song['name']} ({song['bpm']} BPM)")
choice = sys.argv[1] if len(sys.argv)>1 else input('Choose a jam by number, or Return for the first one. ').strip() or '1'
if not choice.isdecimal() or not 1<=int(choice)<=len(songs):
    sys.exit('Choose one of the numbers listed above.')
key = songs[int(choice)-1]['id']
if not re.fullmatch('[a-z0-9-]{3,60}',key):
    sys.exit('Invalid session ID.')
print('Recording one loop silently in Chrome. This takes about one pass.',flush=True)
subprocess.run(['node','listen/capture.mjs',key],check=True)
path = Path('tests/browser/out/listen')/key
report(path,*analyze(path))
print((path/'Listen.html').resolve())
subprocess.run(['open','-a','Google Chrome',str(path/'Listen.html')],check=True)
