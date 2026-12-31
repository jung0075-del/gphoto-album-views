# Google 相簿 共享相簿瀏覽次數檢查

[English](README.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · [繁體中文](README.zh-TW.md)

**Google 相簿共享相簿中，哪張相片最多人看？**

### ▶ [查看範例](https://jung0075-del.github.io/gphoto-album-views/zh.html?demo=1&l=zh) · [開始使用](https://jung0075-del.github.io/gphoto-album-views/zh.html)

可直接在 Mac、Windows、Linux 的瀏覽器執行。免安裝、免註冊、不上傳。瀏覽器版為開放原始碼，[歡迎自行檢查](web-src)。範例使用虛構資料，匯出之前就能先看看。

查看 **Google 相簿共享相簿中每張相片、每部影片被瀏覽了幾次**，以及這些數字隨時間的變化。可直接在瀏覽器使用，也有免安裝的 Windows 版，讀取你自己的 Google 匯出（Takeout）資料中所含的瀏覽次數。

> 本工具並非 Google 的產品，與 Google 沒有合作或背書關係。Google、Google 相簿是 Google LLC 的商標。

## 直接在瀏覽器使用 — Mac、Windows、Linux (1.8.0 起)

**▶ [https://jung0075-del.github.io/gphoto-album-views/zh.html](https://jung0075-del.github.io/gphoto-album-views/zh.html)**

免安裝。開啟網頁，選擇 Google 匯出的 zip 檔(或拖放到視窗)，就會看到和 Windows 版相同的畫面。

- 相片**只在你的瀏覽器內**讀取，不會上傳到任何地方，也沒有伺服器。
- 記錄保存在該瀏覽器中。請用**設定 · 說明 → 下載備份檔**保存或移到其他電腦。備份與 Windows 版的資料夾結構相同，可以雙向搬移。
- 瀏覽器版沒有的功能：自動下載匯出檔、資料夾設定、刪除原始 zip。
- 數字與 Windows 版相同(以相同 zip 對照)。HEIC 與部分影片的縮圖視瀏覽器而定。

## 畫面截圖

![排名變化與排名競賽 — 每次匯入名次如何變動](docs/screenshots/rank_race.gif)

排名變化與排名競賽 — 每次匯入名次如何變動

![單張相片的喜歡與留言（虛構資料）](docs/screenshots/reactions_photo.png)

單張相片的喜歡與留言（虛構資料）

![喜歡 · 留言（虛構名稱）](docs/screenshots/reactions.png)

喜歡 · 留言（虛構名稱）

![總覽 — 每次匯入增加的瀏覽次數](docs/screenshots/overview.png)

總覽 — 每次匯入增加的瀏覽次數

![排名 — 每張相片的名次變化與排名競賽動畫](docs/screenshots/rankings.png)

排名 — 每張相片的名次變化與排名競賽動畫

![匯入比較 — 兩次匯入之間的變化](docs/screenshots/compare.png)

匯入比較 — 兩次匯入之間的變化

*畫面為虛構的範例資料（非真實相片）。繁體中文介面的版面相同。*

## 功能

- 直接讀取 Google 匯出 zip 檔中每張相片的瀏覽次數（不需解壓縮）。
- 累積歷史紀錄：下週或下個月再匯入一次，就會顯示這段期間增加了多少。
- 排名、排名變化圖、動態排名競賽、快速上升、長期在榜的相片。
- 顯示每張相片的**喜歡與留言**，也能找出觀看多但沒有回應的相片。按下「顯示名稱」之前，名稱會隱藏。*(1.9.0 新功能)*
- 各相簿、各相片的趨勢，可匯出 Excel 用的 CSV。
- 以圖解說明如何申請匯出（繁體中文、英文、韓文、日文）。

## 隱私

所有處理都 **只在你的電腦上** 進行。相片、瀏覽次數與統計資料不會上傳到任何地方。沒有伺服器，也不需要帳號。

## 下載

從 [Releases](../../releases) 下載 `GPhoto_Album_Views_1.9.1.exe` 後直接執行，不需安裝。

- Windows 10 / 11（64 位元）、.NET Framework 4.8（Windows 10/11 已內建）
- 第一次執行時，Windows SmartScreen 可能會顯示警告（尚未進行程式碼簽署）。如果你信任下載來源，請選擇 **其他資訊 → 仍要執行**。

## 使用方式

1. 在 Google 匯出中申請匯出共享相簿 — 請參考 [圖解手冊（PDF）](docs/Google匯出_共享相簿匯入手冊_繁體中文_1.7.2.pdf)。
2. 將 zip 檔下載到同一個資料夾。
3. 在工具的 **7. 匯入** 中選擇該資料夾並開始匯入。
4. 每次需要新的數據時重複上述步驟。每次都選同一個相簿，趨勢才不會中斷。

## 語言

程式畫面、匯出手冊與 README 支援 4 種語言（繁體中文、English、한국어、日本語），可在 **10. 設定 · 說明** 選擇。進度、錯誤與注意訊息也會以所選語言顯示（1.7.0 起）。CSV 與記錄依設計維持韓文。

## 注意事項

- 瀏覽次數是匯出資料中 Google 提供的累計數值。一般認為包含你自己的瀏覽，且無法得知是誰看過。
- 如果 Google 變更匯出格式或移除瀏覽次數欄位，在工具更新之前可能無法使用。
- **原始碼**：瀏覽器版已公開(AGPL-3.0，[web-src](web-src))。Windows 版不公開。

## 授權

可免費使用，請參閱 [LICENSE.txt](LICENSE.txt)。意見與錯誤回報請到 [Issues](../../issues)。

## 作者

由 **jung0075-del** 製作。Copyright © 2026 jung0075-del. 瀏覽器版採用 AGPL-3.0，Windows 版請參閱 [LICENSE.txt](LICENSE.txt)。
