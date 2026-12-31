# Changelog · 변경 내역

## 1.8.2 (browser version only) — 2026-12-31
- **The browser version is now open source** (AGPL-3.0): [web-src](web-src), with a build script that reproduces the published pages.
- The page now tells the browser to block connections to any other site (Content-Security-Policy).
- The Windows app stays at 1.8.1 and is closed source.
- 웹 판 소스 공개(AGPL-3.0), 다른 사이트로의 통신을 막는 설정 추가. 윈도우 판은 1.8.1 그대로.

## 1.8.1 — 2026-12-31
- **Live demo**: https://jung0075-del.github.io/gphoto-album-views/index.html?demo=1 — explore every screen with made-up data, no Takeout needed. Kept separate from your own data.
- New first screen; link previews when the page is shared.
- Windows app: no functional change (version number aligned).
- 웹 판: "예시로 보기" 추가(내 자료와 따로 보관), 첫 화면 개선, 링크 미리보기. 윈도우 판은 기능 변화 없이 버전만 맞춤.

## 1.8.0 — 2026-12-30
- **Browser version for Mac, Windows and Linux**: https://jung0075-del.github.io/gphoto-album-views/ — same screens, no install. Choose or drop the Takeout zips; everything is read inside the browser, nothing is uploaded. Backup file is compatible with the Windows data folder.
- Not in the browser version: automatic Takeout download, folder settings, deleting source zips.
- Windows app: no functional change (version number aligned).
- 맥 · 윈도우 · 리눅스 브라우저에서 바로 쓰는 웹 판 추가. 윈도우 판은 기능 변화 없음.

## 1.7.2 — 2026-12-30
- English name changed to **Google Photos Shared Album View Count Checker** (was "View Checker") — it counts views. Window title, file properties, README and guides updated.
- 영어 이름을 Google Photos Shared Album View Count Checker 로 바꿈(조회수를 세는 도구라는 뜻이 드러나게).

## 1.7.1 — 2026-12-30
- Author and copyright shown in the file properties (Details tab) and on the Settings · Help card.
- File properties now carry the current product name instead of the old one.
- 실행 파일 속성과 설정·도움말 카드에 만든 사람 · 저작권 표시.

## 1.7.0 — 2026-12-30
- Messages produced inside the program are now translated too: progress steps, errors, warnings, self-check, photo status names, period names, dialog and tray titles. CSV files, logs and folder names stay Korean by design.
- Sidebar title no longer clipped in Japanese / Chinese.
- 프로그램 안쪽 글(진행 단계·오류·주의·자가 점검·판정 이름·기간 이름·창 제목)도 4개 언어로.

## 1.6.0 — 2026-12-30
- App screens in four languages (English · 한국어 · 日本語 · 繁體中文). Progress/error messages, CSV and logs remain Korean for now.
- 프로그램 화면 4개 언어.

## 1.5.0 — 2026-12-30
- New name: **Google Photos Shared Album View Checker** (구글포토 공유앨범 조회수 체크). File name `GPhoto_Album_Views_<version>.exe`.
- Language setting (auto / 한국어 / English / 日本語 / 繁體中文) for the window title and the export guide.
- Export guide: Chinese is now Traditional Chinese (Taiwan).
- 이름 변경, 언어 설정(창 제목·메뉴얼), 중국어를 대만 번체로. 프로그램 화면은 아직 한국어.

## 1.4.7 — 2026-12-30
- Illustrated 9-step export guide in four languages (in-app, PDF, GIF).

## 1.4.5 — 2026-12-23
- "Longest-staying" rankings. Animated rank flow and rank race.

## 1.4.0 – 1.4.3 — 2026-12-23
- Built-in browser window, automatic download of the latest Takeout export with per-file progress.
