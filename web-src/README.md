# Browser version: source code

This folder is the complete source of the web app at https://jung0075-del.github.io/gphoto-album-views/
Please inspect it before you give it your photos. Nothing is minified or obfuscated.

## What to check first

- **No uploads.** There is no server. The page's Content-Security-Policy (`connect-src 'self'`, set in `build.py`) tells your browser to block connections to any other site. The only file the app itself requests is `demo.zip`, and only when you open the demo.
- **Your zips** are read with the browser's File API in `src/a_zip.js`. View counts come from the `imageViews` field of each photo's JSON file (`src/b_engine.js`); likes and comments come from `sharedAlbumComments`.
- **Your history** is stored in your browser's IndexedDB (`src/c_api.js`). Settings · Help has a button that deletes all of it.
- To see it yourself, open the developer tools (F12), Network tab, and import a zip. The app also keeps working offline once the page has loaded.

## Files

| | |
|---|---|
| `page.html` | Screens and charts. Shared with the Windows app, so it also contains a few Windows-only functions that the browser version never uses |
| `src/a_zip.js` | Reads zip files (ZIP64, inflate, CRC32) |
| `src/b_engine.js` | Finds albums, keeps the ledger, calculates rankings and comparisons |
| `src/c_api.js` | Browser storage, import jobs, thumbnails, backup, demo mode |
| `i18n/` | English, Japanese and Traditional Chinese text (the original language is Korean, and so are the code comments) |
| `assets/` | Fonts, icon, demo data (made-up photos) |
| `build.py` | Puts it together |

## Build it and compare

Python 3 is enough. No packages, no network.

```
python3 build.py /tmp/out
diff -r /tmp/out ../docs
```

The four pages, fonts, icon and `demo.zip` should be identical to the published files. `diff` will only list the PDFs and screenshots that exist in `docs` alone.

## License

GNU Affero General Public License v3.0 only (AGPL-3.0-only), see [LICENSE](LICENSE). Copyright (C) 2026 jung0075-del.
The Pretendard font files are under the SIL Open Font License 1.1, see [LICENSE-FONT-OFL.txt](LICENSE-FONT-OFL.txt).

The separate Windows app (`.exe` on the Releases page) is free but closed source and is not covered by this license.

Not a Google product. Not affiliated with or endorsed by Google.

---

**한국어 요약**: 이 폴더는 브라우저 판의 전체 소스입니다. AGPL-3.0 조건으로 공개합니다. 윈도우 판(exe)은 무료이지만 소스를 공개하지 않으며 이 조건이 적용되지 않습니다.
