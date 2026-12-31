# Google Photos Shared Album View Count Checker

[English](README.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · [繁體中文](README.zh-TW.md)

**Which photo in your Google Photos shared album gets viewed the most?**

### ▶ [Try the live demo](https://jung0075-del.github.io/gphoto-album-views/index.html?demo=1&l=en) · [Open the app](https://jung0075-del.github.io/gphoto-album-views/)

Runs in your browser on Mac, Windows and Linux. No install, no sign-up, nothing uploaded. The browser version is open source, so [inspect the code yourself](web-src). The demo uses made-up photos, so you can look around before exporting anything.

See **how many times each photo and video in your Google Photos shared album has been viewed** — and how that changes over time. It runs in your browser (there is also a no-install Windows app) and reads the view counts contained in your own Google Takeout export.

> Not a Google product. Not affiliated with or endorsed by Google. Google and Google Photos are trademarks of Google LLC.

## Use it in your browser — Mac, Windows, Linux (new in 1.8.0)

**▶ [https://jung0075-del.github.io/gphoto-album-views/](https://jung0075-del.github.io/gphoto-album-views/)**

No install. Open the page, choose your Takeout zip files (or drop them on the window) and you get the same screens as the Windows app.

- Your photos are read **inside your browser only**. Nothing is uploaded; there is no server.
- History is kept in that browser. Use **Settings · Help → Download backup** to keep a copy or move it to another computer. The backup has the same layout as the Windows data folder, so data moves both ways.
- Not in the browser version: automatic Takeout download, folder settings, deleting the source zips.
- Numbers match the Windows app (checked with the same zips). Thumbnails for HEIC and some videos depend on the browser.

## Screenshots

![Rank flow and rank race — watch ranks change import by import](docs/screenshots/rank_race.gif)

Rank flow and rank race — watch ranks change import by import

![A photo's own likes and comments (made-up data)](docs/screenshots/reactions_photo.png)

A photo's own likes and comments (made-up data)

![Likes and comments (made-up names)](docs/screenshots/reactions.png)

Likes and comments (made-up names)

![Overview — views gained per import](docs/screenshots/overview.png)

Overview — views gained per import

![Rankings — how each photo's rank moved, with an animated rank race](docs/screenshots/rankings.png)

Rankings — how each photo's rank moved, with an animated rank race

![Compare — what changed between two imports](docs/screenshots/compare.png)

Compare — what changed between two imports

*Screens show made-up sample data, not real photos.*

## What it does

- Reads the per-photo view counts from your Google Takeout zip files (no unzipping needed).
- Keeps a history: import again next week or next month and it shows only what increased.
- Rankings, rank-flow chart and animated "rank race", fastest risers, longest-staying photos.
- Shows **likes and comments** on each photo, and finds photos that were viewed a lot but got no reaction. Names are hidden until you choose to show them. *(new in 1.9.0)*
- Per-album and per-photo trends, export to CSV for Excel.
- Step-by-step illustrated guide for requesting the export, in English, Korean, Japanese and Traditional Chinese.

## Privacy

Everything is processed **on your PC only**. Photos, view counts and statistics are never uploaded anywhere. The tool has no server and no account.

## Download

Get `GPhoto_Album_Views_1.9.1.exe` from the [Releases](../../releases) page and run it. There is nothing to install.

- Windows 10 / 11 (64-bit), .NET Framework 4.8 (already included in Windows 10/11)
- The first time you run it, Windows SmartScreen may show a warning because the file is not code-signed yet. Choose **More info → Run anyway** if you trust the download.

## How to use

1. Request an export of your shared album in Google Takeout — see the [illustrated guide (PDF)](docs/Google_Takeout_shared_album_import_guide_English_1.7.2.pdf).
2. Download the zip files into one folder.
3. In the tool, open **7. Import**, choose that folder and start the import.
4. Repeat whenever you want a new data point. The same album each time keeps the trend continuous.

## Languages

| | English | 한국어 | 日本語 | 繁體中文 |
|---|---|---|---|---|
| README | ✅ | ✅ | ✅ | ✅ |
| Export guide (in-app, PDF, GIF) | ✅ | ✅ | ✅ | ✅ |
| Window title | ✅ | ✅ | ✅ | ✅ |
| App screens (menus, buttons, tables, help) | ✅ | ✅ | ✅ | ✅ |

Choose the language in **10. Settings · Help**. Progress, error and warning messages follow the chosen language too (since 1.7.0). CSV files and logs stay in Korean by design.

## Good to know

- View counts are Google's own cumulative numbers from the Takeout data. Your own views are believed to be included; who viewed is not available.
- If Google changes the Takeout format or removes the view-count field, the tool may stop working until it is updated.
- **Source code**: the browser version is open source (AGPL-3.0), see [web-src](web-src). The Windows app is closed source.

## License

Free to use. See [LICENSE.txt](LICENSE.txt). Feedback and bug reports: please open an [Issue](../../issues).

## Author

Made by **jung0075-del**. Copyright © 2026 jung0075-del. Browser version: AGPL-3.0. Windows app: see [LICENSE.txt](LICENSE.txt).
