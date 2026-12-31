# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (C) 2026 jung0075-del — https://github.com/jung0075-del/gphoto-album-views
"""Builds the browser version. Only Python 3 is needed (no packages, no network).

    python3 build.py [output folder]     (default: ../docs, the folder that GitHub Pages serves)

page.html (screens) + src/*.js (engine that runs in the browser) + i18n/*.json (translations)
-> index.html (English), ko.html, ja.html, zh.html. Nothing is minified or obfuscated.
"""
import json, os, re, shutil, sys
H = os.path.dirname(os.path.abspath(__file__)) + '/'
out = (sys.argv[1] if len(sys.argv) > 1 else H + '../docs').rstrip('/') + '/'
rd = lambda p: open(H + p, encoding='utf-8').read()
C = json.loads(rd('config.json')); D = json.loads(rd('i18n/ui.json')); T = json.loads(rd('i18n/engine.json')); s = rd('page.html')
VER, OWNER, HOME, PAGES = C['version'], C['owner'], C['home'], C['pages']
HTML_LANG = {'ko': 'ko', 'en': 'en', 'ja': 'ja', 'zh': 'zh-Hant-TW'}
DESC = {'ko': '구글포토 공유앨범의 사진·영상별 조회수를 구글 테이크아웃 자료로 보는 무료 도구. 설치 없이 브라우저에서 바로 실행.', 'en': 'See view counts for every photo and video in your Google Photos shared albums, from your own Google Takeout export. Runs in your browser, nothing is uploaded.', 'ja': 'Googleフォト共有アルバムの写真・動画ごとの閲覧数を Google データエクスポートから確認。ブラウザだけで動作。', 'zh': '以 Google 匯出資料查看 Google 相簿共享相簿中每張相片與影片的瀏覽次數。在瀏覽器中直接執行。'}
OG = {'ko': ('내 구글포토 공유앨범, 어떤 사진을 제일 많이 봤을까?', '사진·동영상별 조회수와 순위 변화를 브라우저에서 바로. 설치 없음 · 업로드 없음 · 예시로 먼저 보기'), 'en': ('Which photo in your Google Photos shared album gets viewed the most?', 'Per-photo view counts and rank changes, right in your browser. No install, nothing uploaded, live demo.'), 'ja': ('Googleフォトの共有アルバム、いちばん見られた写真はどれ？', '写真・動画ごとの閲覧数と順位の変化をブラウザで。インストール不要・アップロードなし・サンプルあり'), 'zh': ('Google 相簿共享相簿中，哪張相片最多人看？', '直接在瀏覽器查看每張相片與影片的瀏覽次數與排名變化。免安裝、不上傳、可先看範例')}
# Comment lines are left out of the served pages to keep them small; read them here in src/.
engine = ''.join(rd('src/' + f) + '\n' for f in ('a_zip.js', 'b_engine.js', 'c_api.js'))
engine = ''.join(l + '\n' for l in engine.split('\n') if l.strip() and not l.lstrip().startswith('//'))
TR = {k: [v['en'], v['ja'], v['zh']] for k, v in T.items()}
NOTE = '<!--\n  %s %s\n  Copyright (C) 2026 %s. Licensed under the GNU Affero General Public License v3 (AGPL-3.0-only).\n  Source code: %s/tree/main/web-src\n-->\n'
# The page may only connect to its own site (it loads demo.zip from there). The browser enforces this.
CSP = '<meta http-equiv="Content-Security-Policy" content="connect-src \'self\'; form-action \'none\'">\n'
rx = re.compile(r'"((?:[^"\\\n]|\\.)*)"')
a = s.index('<script>'); g0 = s.index('const GDL={'); g1 = s.index('};\nlet gdLang=')  # GDL = the picture guide, already in 4 languages
os.makedirs(out, exist_ok=True)
for lg in ('ko', 'en', 'ja', 'zh'):
    def tr(m):
        v = D.get(m.group(1), {}).get(lg)
        return m.group(0) if v is None else '"' + v + '"'
    page = s if lg == 'ko' else s[:a] + rx.sub(tr, s[a:g0]) + s[g0:g1] + rx.sub(tr, s[g1:])
    U = 'https://' + OWNER + '.github.io/gphoto-album-views/'; t, d = OG[lg]
    meta = ('<title>%s %s</title>\n' % (C['product'][lg], VER) + CSP + '<meta name="description" content="%s">\n' % DESC[lg]
            + '<meta property="og:type" content="website"><meta property="og:title" content="%s"><meta property="og:description" content="%s">' % (t, d)
            + '<meta property="og:image" content="%sscreenshots/overview.png"><meta property="og:url" content="%s"><meta name="twitter:card" content="summary_large_image">' % (U, U + ('' if lg == 'en' else PAGES[lg])))
    page = page.replace('<html lang="ko"', '<html lang="%s"' % HTML_LANG[lg], 1).replace('<title>TITLE</title>', meta, 1)
    vals = (lg, VER, C['build'], OWNER, HOME, C['product'], C['storage'], PAGES, {} if lg == 'ko' else TR)
    pre = 'const WEB_LANG=%s,WEB_VER=%s,WEB_BUILD=%s,WEB_OWNER=%s,WEB_HOME=%s,WEB_PRODUCT=%s,WEB_ROOT=%s,WEB_PAGES=%s,WEB_TR=%s;\n' % tuple(json.dumps(x, ensure_ascii=False) for x in vals)
    j = page.index('<script>')
    page = page[:j] + '<script>\nconst WEBAPI=(()=>{\n' + pre + engine + 'return WEBAPI;})();\n</script>\n' + page[j:]
    k = page.index('<html'); page = page[:k] + NOTE % (C['product']['en'], VER, OWNER, HOME) + page[k:]
    open(out + PAGES[lg], 'w', encoding='utf-8', newline='\n').write(page); print(lg, PAGES[lg], len(page))
for f in os.listdir(H + 'assets'): shutil.copy(H + 'assets/' + f, out + f)
print('built', VER, '->', out)
