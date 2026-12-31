// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 jung0075-del — https://github.com/jung0075-del/gphoto-album-views
// ── 웹 판 엔진 3/3: 브라우저 저장소 · 작업(분석·수집·썸네일) · /api 처리 · 내려받기 (Jobs.cs · Program.cs 를 옮김)
let TICK = 0, FILES = [], GROUPS = [], LOGS = [], logTimer = null;
const SESSION = new Date().toISOString().slice(11, 19).replace(/:/g, "") + "-" + Math.random().toString(36).slice(2, 6);
// 예시 화면(?demo=1): 저장소 이름을 따로 써서 내 자료와 섞이지 않음. 열 때마다 처음 상태로 되돌림
const PARAM = new URLSearchParams(location.search), DEMO = PARAM.get("demo") === "1", DEMO_MSG = "예시 화면입니다. 내 자료는 '내 자료로 시작'을 눌러 주세요.";
const DEMO_NAMES = { "Wedding Day": ["결혼식", "Wedding Day", "結婚式", "婚禮"], "Summer Trip 2026": ["여름 여행 2026", "Summer Trip 2026", "夏の旅行 2026", "2026 夏季旅行"], "Family": ["가족", "Family", "家族", "家人"], "Hiking Club": ["등산 모임", "Hiking Club", "登山サークル", "登山社"] };
const demoUrl = () => (location.protocol === "file:" ? "https://" + WEB_OWNER + ".github.io/gphoto-album-views/" : "") + WEB_PAGES[WEB_LANG] + "?demo=1&l=" + WEB_LANG;
async function loadDemo() {
  const r = await realFetch("demo.zip"); if (!r.ok) throw new Error(TrT("예시 자료를 받지 못했습니다. 인터넷 연결을 확인해 주세요."));
  const es = await zipIndex(new File([await r.blob()], "demo.zip")), snaps = [], th = []; let al = null;
  for (const e of es) {
    if (e.path === "albums.json") al = JSON.parse(TDu.decode(await entryBytes(e, 2 ** 24)));
    else if (e.path.startsWith("이력/")) { const d = JSON.parse(TDu.decode(await entryBytes(e, 2 ** 24))); snaps.push([d.id, d]); }
    else if (e.path.startsWith("썸네일/")) th.push([e.name.slice(0, 20), await entryBlob(e, "image/jpeg")]);
  }
  const li = ["ko", "en", "ja", "zh"].indexOf(WEB_LANG); for (const a of al.albums) if (DEMO_NAMES[a.name]) a.name = DEMO_NAMES[a.name][li];
  for (const s of ["snaps", "gone", "thumbs"]) await DB.clear(s); for (const k of ["log", "thumbFail", "thumbSame"]) await DB.del("kv", k);
  for (const [, d] of snaps) for (const a of d.albums) for (const p of a.photos) for (const q of p.r || []) if (Array.isArray(q.x)) q.x = q.x[li];
  await DB.put("kv", "albums", al); await DB.putAll("snaps", snaps); await DB.putAll("thumbs", th);
}
const DB = {
  db: null,
  open() { return new Promise((res, rej) => { const r = indexedDB.open(DEMO ? "gphoto_album_views_demo" : "gphoto_album_views", 1); r.onupgradeneeded = () => { for (const s of ["kv", "snaps", "gone", "thumbs"]) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); }; r.onsuccess = () => { DB.db = r.result; res(); }; r.onerror = () => rej(r.error); }); },
  tx(store, mode, f) { return new Promise((res, rej) => { const t = DB.db.transaction(store, mode), q = f(t.objectStore(store)); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error("저장소 오류")); }); },
  get: (s, k) => DB.tx(s, "readonly", o => o.get(k)), put: (s, k, v) => DB.tx(s, "readwrite", o => o.put(v, k)), del: (s, k) => DB.tx(s, "readwrite", o => o.delete(k)), clear: s => DB.tx(s, "readwrite", o => o.clear()), putAll: (s, kvs) => DB.tx(s, "readwrite", o => { for (const [k, v] of kvs) o.put(v, k); }),
  async all(s) { const [ks, vs] = await Promise.all([DB.tx(s, "readonly", o => o.getAllKeys()), DB.tx(s, "readonly", o => o.getAll())]); return ks.map((k, i) => [k, vs[i]]); }
};
function log(lv, ev, msg, d) { LOGS.push({ t: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19), lv, ev, msg: msg || null, d: d || null, s: SESSION }); if (LOGS.length > 600) LOGS.splice(0, LOGS.length - 600); clearTimeout(logTimer); logTimer = setTimeout(() => { if (DB.db) DB.put("kv", "log", LOGS).catch(() => { }); }, 1500); }

let BOOT = null;
async function boot() {
  await DB.open(); if (DEMO) await loadDemo();
  ST.settings = (await DB.get("kv", "settings")) || {}; const al = await DB.get("kv", "albums"); ST.albums = (al && Array.isArray(al.albums) ? al.albums : []).map(a => ({ id: J.S(a, "id"), name: J.S(a, "name"), kind: J.S(a, "kind", "album"), hidden: J.B(a, "hidden"), userNamed: J.B(a, "userNamed"), titles: J.SA(a, "titles"), mergedInto: a.mergedInto || null, suggest: a.suggest || null, suggestRate: Number(a.suggestRate) || 0 })).filter(a => a.id);
  ST.thumbFail = (await DB.get("kv", "thumbFail")) || {}; ST.thumbSame = (await DB.get("kv", "thumbSame")) || {}; LOGS = (await DB.get("kv", "log")) || [];
  for (const [, d] of await DB.all("snaps")) { const s = loadSnap(d); if (s) ST.snaps.push(s); }
  for (const [k, d] of await DB.all("gone")) { if (String(k).startsWith("바꾸기전_")) continue; const s = loadSnap(d); if (s) ST.gone.push(s); }
  sortSnaps(); let fix = false;
  for (const s of ST.snaps) for (const a of s.albums) if (!findA(a.id)) { ST.albums.push({ id: a.id, name: a.title, kind: a.kind, hidden: a.kind !== "album", userNamed: false, titles: [a.title], mergedInto: null, suggest: null, suggestRate: 0 }); fix = true; }
  if (fix) await saveAlbums();
  for (const [k, b] of await DB.all("thumbs")) ST.thumbs.set(k, URL.createObjectURL(b));
  log("info", "app.start", "시작 " + WEB_VER + " · 웹", { ver: WEB_VER, lang: WEB_LANG, snaps: ST.snaps.length, thumbs: ST.thumbs.size });
  if (DEMO) { ST.settings.period = ST.settings.period || "90d"; ST.settings.lang = PARAM.get("l") || "auto"; }
  const ls = ST.settings.lang, nav = (navigator.language || "en").toLowerCase(), want = ["ko", "en", "ja", "zh"].includes(ls) ? ls : nav.startsWith("ko") ? "ko" : nav.startsWith("ja") ? "ja" : nav.startsWith("zh") ? "zh" : "en";
  if (want !== WEB_LANG && !/[?&]stay=1/.test(location.search)) { location.replace(WEB_PAGES[want] + location.search + location.hash); await new Promise(() => { }); }
}

// ───────── 작업
let JOB = { kind: "", stage: "", done: 0, total: 0, running: false, error: null, result: null, seq: 0, cancel: false };
const jobJson = () => ({ kind: JOB.kind, stage: JOB.stage, done: JOB.done, total: JOB.total, running: JOB.running, error: JOB.error, result: JOB.running ? null : JOB.result, seq: JOB.seq });
const step = (st, d, t) => { JOB.stage = st; JOB.done = d; JOB.total = t; TICK++; };
function startJob(kind, work) {
  if (JOB.running) throw new UserError(TrT("다른 작업이 진행 중입니다. 끝난 뒤에 다시 해 주세요."));
  const j = { kind, stage: "", done: 0, total: 0, running: true, error: null, result: null, seq: JOB.seq + 1, cancel: false }; JOB = j; TICK++; const t0 = Date.now(); log("info", "job.start", null, { kind });
  (async () => { try { j.result = await work(j); } catch (e) { if (e instanceof Cancelled) j.error = TrT("취소했습니다."); else { j.error = e.message || String(e); log(e instanceof UserError ? "warn" : "error", e instanceof UserError ? "job.user" : "error", j.error, { kind, stack: e instanceof UserError ? undefined : String(e.stack || "").slice(0, 600) }); } } log("info", "job.done", null, { kind, ms: Date.now() - t0, ok: j.error == null, error: j.error }); j.running = false; TICK++; })();
}
function warningsOf(g) {
  const w = [];
  if (g.missing.length > 0) w.push(TrT("빠진 zip 이 있습니다: ") + g.missing.join(", ") + TrT(". 그 안의 사진은 이번 수집에서 빠집니다(누적은 지난 값으로 유지)."));
  if (g.listed > g.got) w.push(TrT("구글이 만든 목록에는 파일이 ") + N0(g.listed) + TrT("개인데 ") + N0(g.got) + TrT("개만 있습니다. zip 을 덜 받은 것 같습니다."));
  for (const e of g.errors.slice(0, 5)) w.push(TrT("읽지 못함: ") + e); if (g.errorCount > 5) w.push(TrT("읽지 못한 것이 ") + (g.errorCount - 5) + TrT("건 더 있습니다."));
  if (g.photoCount === 0) w.push(TrT("사진 정보(JSON)가 없습니다. 테이크아웃에서 'Google 포토'를 골라 내보냈는지 확인해 주세요."));
  else if (g.withViews === 0) w.push(TrT("조회수(imageViews) 항목이 하나도 없습니다. 구글이 이번 내보내기에 조회수를 넣지 않은 것 같습니다."));
  else if (g.withViews < g.photoCount) w.push(TrT("조회수 항목이 없는 사진 ") + N0(g.photoCount - g.withViews) + TrT("장은 0회로 셉니다."));
  if (g.noMedia > 0) w.push(TrT("사진 파일을 찾지 못한 항목이 ") + N0(g.noMedia) + TrT("개 있습니다. 통계에는 들어가고 썸네일만 비어 있습니다."));
  if (g.others.length > 0) w.push(TrT("구글포토가 아닌 자료도 들어 있습니다 (") + g.others.slice(0, 6).join(", ") + ")."); // 웹 판에는 원본 삭제가 없음
  return w;
}
function moreOf(g) {
  const w = [];
  for (const a of g.albums.filter(x => x.kind === "album" && x.matchId != null)) {
    const prev = ST.snaps.filter(x => snapTime(x) < g.date + 1 && x.id !== g.id).sort(desc(snapTime)).find(x => x.albums.some(b => b.id === a.matchId)); if (!prev) continue;
    const before = prev.albums.find(b => b.id === a.matchId).photos.length; if (a.photos.length < before * 0.95 - 2) w.push("'" + a.finalTitle + TrT("' 사진이 앞 수집(") + prev.label + TrT(")보다 ") + N0(before - a.photos.length) + TrT("장 적습니다 (") + N0(before) + " → " + N0(a.photos.length) + TrT("). zip 을 덜 받았는지 확인해 주세요. 빠진 사진의 누적은 그대로 유지됩니다."));
  }
  for (const line of groupBy(g.sources.filter(x => x.type === "zip" && x.part > 0 && x.error == null), x => x.series).values()) { const parts = line.slice().sort(asc(x => x.part)); if (parts.length < 2) continue; const big = Math.max(...parts.slice(0, -1).map(x => x.size)); if (big > 64 * 2 ** 20 && parts[parts.length - 1].size >= big * 0.98) w.push(TrT("마지막 zip(") + parts[parts.length - 1].name + TrT(")이 다른 zip 과 크기가 같습니다. 뒤에 zip 이 더 있을 수 있습니다. 테이크아웃 다운로드 화면에서 마지막 번호를 확인해 주세요.")); }
  return w;
}
function notesOf(g) {
  const n = [];
  for (const l of groupBy(g.sources.filter(x => x.type === "zip" && x.part > 0), x => x.series + "-" + x.part).values()) { if (l.length < 2) continue; const same = l.every(x => x.size === l[0].size); n.push((same ? TrT("같은 zip 을 두 번 받았습니다: ") : TrT("번호가 같은 zip 이 여러 개인데 크기가 다릅니다: ")) + l.map(x => x.name).join(", ") + (same ? TrT(". 내용이 같아 한 번만 읽습니다. 하나는 지워도 됩니다.") : TrT(". 앞의 것만 읽습니다. 어느 쪽이 맞는지 확인해 주세요."))); }
  if (g.listed === 0) n.push(TrT("목록 파일(takeout-…-001.zip 안의 archive_browser.html)이 없어 zip 이 빠졌는지는 번호로만 확인했습니다. 다음부터 그 작은 zip 도 함께 받아 두면 빠진 파일까지 확인합니다."));
  return n;
}
const mainOf = g => g.albums.some(a => a.kind === "album") ? g.albums.filter(a => a.kind === "album") : g.albums;
function freeLabel(want, id) { let l = want, n = 2; while (ST.snaps.some(s => s.label === l && s.id !== id)) l = want + " (" + (n++) + ")"; return l; }
function autoLabel(g) { let f = (g.folder || "").replace(/[\\/]+$/, ""); f = f.slice(Math.max(f.lastIndexOf("/"), f.lastIndexOf("\\")) + 1); if (f.length === 0 || f.includes(":") || /^(downloads?|다운로드|desktop|바탕 ?화면|documents|문서|takeout.*|구글.?테이크아웃)$/i.test(f)) { const d = dOf(g.date); f = (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + pad2(d.getHours()) + ":" + pad2(d.getMinutes()); } return freeLabel(f, g.id); }
function groupJson(g) {
  const ex = existing(g.id), label = ex ? ex.label : autoLabel(g), exA = !ex ? null : (ex.albums.some(x => x.kind === "album") ? ex.albums.filter(x => x.kind === "album") : ex.albums);
  return { id: g.id, stamp: g.stamp, date: g.date, folder: g.folder, label, exists: ex ? ex.label : null, existsPhotos: exA == null ? null : sum(exA, x => x.photos.length), mainPhotos: sum(mainOf(g), x => x.photos.length), size: gSize(g), complete: gComplete(g),
    sources: g.sources.map(s => ({ path: s.path, type: s.type, size: s.size, mtime: s.mtime, part: s.part, error: s.error })), missing: g.missing, warnings: warningsOf(g).concat(moreOf(g)), notes: notesOf(g), json: g.jsonCount, listed: g.listed, got: g.got, photos: g.photoCount, withViews: g.withViews, noMedia: g.noMedia,
    albums: g.albums.map(a => ({ key: a.folderPath, folder: a.folder, title: a.title, final: a.finalTitle, kind: a.kind, photos: a.photos.length, views: aViews(a), match: a.matchId, suggest: a.suggestId, rate: a.suggestRate })) };
}
async function analyzeJob(j) {
  step(TrT("테이크아웃 파일 찾는 중"), 0, 0); const gs = scanFind(FILES); GROUPS = [];
  if (gs.length === 0) throw new UserError(TrT("이 경로에서 테이크아웃 zip 을 찾지 못했습니다. takeout-…zip 이 들어 있는 폴더인지 확인해 주세요."));
  for (const g of gs) { await scanParse(g, step, () => j.cancel); matchAlbums(g); }
  GROUPS = gs.filter(g => g.sources.length > 0);
  for (const g of GROUPS) log("info", "analyze.group", "분석: " + g.stamp + " · zip " + g.sources.length + "개 · 사진 " + g.photoCount + " · 목록 " + g.listed + "/받음 " + g.got + (g.missing.length ? " · 빠진 zip " + g.missing.join(",") : ""), { id: g.id, zips: g.sources.map(x => ({ name: x.name, size: x.size })), photos: g.photoCount, withViews: g.withViews, listed: g.listed, got: g.got, missing: g.missing, complete: gComplete(g), warnings: warningsOf(g) });
  if (GROUPS.length === 0) throw new UserError(TrT("zip 은 있지만 구글 테이크아웃 자료가 아닙니다."));
  return { groups: GROUPS.map(groupJson) };
}
function sameFiles(g) { for (const a of g.albums) for (const p of a.photos) { if (p.thumb == null || !p.entry) continue; const k = p.entry.crc.toString(16).padStart(8, "0") + "-" + p.size, h = ST.thumbSame[k]; if (h) p.thumb = h; else ST.thumbSame[k] = p.thumb; } }
async function importJob(j, plan, thumbs) {
  const outp = [];
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { }
  for (const p of plan.slice().sort(asc(x => J.L(x, "date")))) {
    const g = GROUPS.find(x => x.id === J.S(p, "id")); if (!g) throw new UserError(TrT("분석한 자료가 없습니다. 경로를 다시 불러와 주세요."));
    if (g.photoCount === 0) throw new UserError(TrT("사진 정보가 없어 수집하지 않았습니다."));
    step(TrT("통계 저장 중"), 0, 0); matchAlbums(g); sameFiles(g); const warn = warningsOf(g); let label = J.S(p, "label").trim(); if (label.length === 0) label = autoLabel(g);
    const old = existing(g.id); let was = null;
    if (old) { const oa = old.albums.some(a => a.kind === "album") ? old.albums.filter(a => a.kind === "album") : old.albums; was = { label: old.label, photos: sum(oa, a => a.photos.length), views: sum(oa, a => sum(a.photos, x => x.v)), files: old.sourceCount, state: old.sourceState }; }
    const sn = await commit(g, label, J.L(p, "date", g.date), J.S(p, "note"), J.O(p, "map"), warn); await DB.put("kv", "thumbSame", ST.thumbSame);
    const main = mainOf(g); log("info", "import.saved", "수집: " + label + " · 사진 " + g.photoCount + " · 조회수 " + sum(g.albums.filter(a => a.kind === "album"), aViews), { id: sn.id, label, photos: g.photoCount, listed: g.listed, got: g.got, complete: gComplete(g), missing: g.missing, warnings: warn });
    let made = 0, had = 0, cancelled = false; const fail = new Map();
    if (thumbs) { const r = await makeThumbs(g, j, fail); made = r.made; had = r.had; cancelled = r.cancelled; }
    log("info", "import.done", null, { id: sn.id, thumbsMade: made, thumbsHad: had, thumbFail: sum([...fail.values()]), cancelled });
    outp.push({ was, id: sn.id, label, photos: sum(main, a => a.photos.length), albums: main.length, views: sum(main, aViews), made, had, fail: [...fail.entries()].map(([why, n]) => ({ why, n })), cancelled, state: "web", hold: null, after: "keep", warnings: warn, size: gSize(g) });
    if (cancelled) break;
  }
  step(TrT("끝"), 1, 1); return { done: outp };
}
// ───────── 썸네일 (윈도우 판은 GDI+/WIC, 여기는 브라우저 캔버스)
const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp", ".bmp": "image/bmp", ".heic": "image/heic", ".heif": "image/heif", ".avif": "image/avif", ".mp4": "video/mp4", ".m4v": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm", ".3gp": "video/3gpp", ".mkv": "video/x-matroska" };
const SIDE = 480;
function canvasJpeg(src, w, h) { const k = Math.min(1, SIDE / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, c.width, c.height); return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error("jpeg")), "image/jpeg", 0.8)); }
async function thumbOf(p) {
  const e = p.entry, ext = extOf(e.name).toLowerCase(), type = MIME[ext] || (p.type === "video" ? "video/mp4" : "image/jpeg");
  if (p.type === "video") {
    if (e.method !== 0 && e.size > 300 * 2 ** 20) throw new Error("동영상이 너무 큼");
    const u = URL.createObjectURL(await entryBlob(e, type)); try { return await window.grab(u); } catch (x) { throw new Error("브라우저가 이 동영상을 열지 못함"); } finally { URL.revokeObjectURL(u); }
  }
  if (e.size > 150 * 2 ** 20) throw new Error("사진이 너무 큼");
  const blob = await entryBlob(e, type); let bm;
  try { bm = await createImageBitmap(blob, { imageOrientation: "from-image" }); } catch (x) { try { bm = await createImageBitmap(blob); } catch (y) { throw new Error("브라우저가 " + (ext || "이") + " 형식을 열지 못함"); } }
  try { return await canvasJpeg(bm, bm.width, bm.height); } finally { if (bm.close) bm.close(); }
}
async function makeThumbs(g, j, fail) {
  const seen = new Set(), todo = []; let had = 0, made = 0;
  for (const a of g.albums) for (const p of a.photos) { if (!p.entry || !p.thumb || seen.has(p.thumb)) continue; seen.add(p.thumb); if (ST.thumbs.has(p.thumb)) { had++; continue; } const why = ST.thumbFail[p.thumb]; if (why) { fail.set(why, (fail.get(why) || 0) + 1); continue; } todo.push(p); }
  let i = 0, dirty = false;
  for (const p of todo) {
    if (j.cancel) { await DB.put("kv", "thumbFail", ST.thumbFail); return { made, had, cancelled: true }; }
    step(TrT("썸네일 만드는 중"), i++, todo.length);
    try { const b = await thumbOf(p); await DB.put("thumbs", p.thumb, b); ST.thumbs.set(p.thumb, URL.createObjectURL(b)); made++; if (made % 40 === 0) TICK++; }
    catch (e) { const why = e.message || "실패"; ST.thumbFail[p.thumb] = why; fail.set(why, (fail.get(why) || 0) + 1); dirty = true; }
  }
  if (dirty) await DB.put("kv", "thumbFail", ST.thumbFail); ST.rev++; TICK++; return { made, had, cancelled: false };
}

// ───────── 파일 고르기 · 내려받기 · 백업
function pickFiles(kind, accept) { return new Promise(res => { const i = document.createElement("input"); i.type = "file"; if (kind === "folder") i.webkitdirectory = true; else { i.multiple = kind !== "one"; i.accept = accept || ".zip,application/zip"; } let done = false; const end = fs => { if (done) return; done = true; i.remove(); res(fs); }; i.onchange = () => end([...i.files]); i.addEventListener("cancel", () => end([])); i.style.display = "none"; document.body.append(i); i.click(); }); }
function download(name, parts, type) { const u = URL.createObjectURL(new Blob(parts, { type })), a = document.createElement("a"); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
const stampNow = () => { const d = new Date(); return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + "_" + pad2(d.getHours()) + pad2(d.getMinutes()); };
async function zipStore(items) { // [{name, data:Uint8Array|Blob}] → 압축 없는 zip (UTF-8 이름)
  const parts = [], cd = []; let off = 0;
  for (const it of items) {
    const nm = TEu.encode(it.name), data = it.data instanceof Uint8Array ? it.data : new Uint8Array(await it.data.arrayBuffer()), crc = crc32(data), lh = new Uint8Array(30 + nm.length), v = new DataView(lh.buffer);
    v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x800, true); v.setUint32(14, crc, true); v.setUint32(18, data.length, true); v.setUint32(22, data.length, true); v.setUint16(26, nm.length, true); lh.set(nm, 30);
    const ch = new Uint8Array(46 + nm.length), c = new DataView(ch.buffer); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true); ch.set(nm, 46);
    parts.push(lh, data); cd.push(ch); off += lh.length + data.length;
  }
  const cs = sum(cd, x => x.length), e = new Uint8Array(22), v = new DataView(e.buffer); v.setUint32(0, 0x06054b50, true); v.setUint16(8, cd.length, true); v.setUint16(10, cd.length, true); v.setUint32(12, cs, true); v.setUint32(16, off, true);
  return [...parts, ...cd, e];
}
const WEBAPI = {
  demo: DEMO, demoUrl, demoMsg: () => TrT(DEMO_MSG), mainUrl: () => WEB_PAGES[WEB_LANG], sourceUrl: WEB_HOME + "/tree/main/web-src",
  thumb: h => ST.thumbs.get(h) || "data:,",
  async pick(kind) { if (DEMO) return []; const fs = (await pickFiles(kind)).filter(f => /\.zip$/i.test(f.name)); if (fs.length) FILES = fs; return fs; },
  setFiles(fs) { if (DEMO) return []; fs = [...fs].filter(f => /\.zip$/i.test(f.name)); if (fs.length) FILES = fs; return fs; },
  csv(o) {
    const w = o.what, pid = o.p || "28d"; let s, nm;
    if (w === "albums") { s = exportAlbums(o.unit === "month" ? "month" : "all"); nm = "앨범_추세_"; } else if (w === "compare") { s = exportCompare(o.a, o.b, o.album); nm = "수집비교_"; }
    else if (w === "matrix") { s = exportMatrix(o.album, o.q, srt(o.sort), o.asc === "1" || o.asc === 1); nm = "사진_수집별_"; } else { s = exportPhotos(pid, o.album, o.q, o.sort); nm = "사진_조회수_"; }
    download(nm + stampNow() + "_" + WEB_VER + ".csv", [new Uint8Array([0xEF, 0xBB, 0xBF]), s], "text/csv;charset=utf-8"); log("info", "ui.csv", null, { what: w });
  },
  diag() { download("GPhoto_Album_Views_진단_" + stampNow() + ".json", [JSON.stringify({ ver: WEB_VER, lang: WEB_LANG, agent: navigator.userAgent, check: checkApi(), state: Object.assign(stateJson(), { albums: undefined }), history: ST.snaps.map(s => ({ id: s.id, label: s.label, time: snapTime(s), info: s.info, warnings: s.warnings })), log: LOGS }, null, 1)], "application/json"); },
  async usage() { try { const e = await navigator.storage.estimate(); return sizeStr(e.usage || 0) + " / " + sizeStr(e.quota || 0); } catch (e) { return ""; } },
  async backup() { // 윈도우 판 자료 폴더와 같은 모양 → 윈도우 판에서도 열 수 있음
    const j = o => TEu.encode(JSON.stringify(o)), items = [{ name: "albums.json", data: j({ schema: 1, app: WEB_VER, albums: ST.albums }) }, { name: "settings.json", data: j(ST.settings) }];
    for (const s of ST.snaps) items.push({ name: "이력/" + s.id + ".json", data: j(s.doc) }); for (const s of ST.gone) items.push({ name: "지운이력/" + s.id + ".json", data: j(s.doc) });
    for (const [k, b] of await DB.all("thumbs")) items.push({ name: "썸네일/" + k.slice(0, 2) + "/" + k + ".jpg", data: b });
    download("GPhoto_Album_Views_백업_" + stampNow() + ".zip", await zipStore(items), "application/zip"); log("info", "user.backup", null, { snaps: ST.snaps.length, thumbs: ST.thumbs.size });
  },
  async restore() {
    if (DEMO) throw new UserError(TrT(DEMO_MSG));
    const fs = await pickFiles("one"); if (!fs.length) return null; const es = await zipIndex(fs[0]); let ns = 0, nt = 0, na = 0; const rd = async e => JSON.parse(TDu.decode(await entryBytes(e, 64 * 2 ** 20)).replace(/^\ufeff/, ""));
    for (const e of es) {
      const p = e.path;
      try {
        if (/(^|\/)albums\.json$/.test(p)) { for (const a of J.A(await rd(e), "albums")) if (a && a.id && !findA(a.id)) { ST.albums.push({ id: J.S(a, "id"), name: J.S(a, "name"), kind: J.S(a, "kind", "album"), hidden: J.B(a, "hidden"), userNamed: J.B(a, "userNamed"), titles: J.SA(a, "titles"), mergedInto: a.mergedInto || null, suggest: a.suggest || null, suggestRate: Number(a.suggestRate) || 0 }); na++; } }
        else if (/(^|\/)이력\/[^/]+\.json$/.test(p) && !/(^|\/)(백업|지운이력)\//.test(p)) { const d = await rd(e), s = loadSnap(d); if (s) { await DB.put("snaps", s.id, d); const o = existing(s.id); if (o) ST.snaps.splice(ST.snaps.indexOf(o), 1); ST.snaps.push(s); ns++; } }
        else if (/(^|\/)썸네일\/[0-9a-f]{2}\/[0-9a-f]{20}\.jpg$/.test(p)) { const h = e.name.slice(0, 20); if (!ST.thumbs.has(h)) { const b = await entryBlob(e, "image/jpeg"); await DB.put("thumbs", h, b); ST.thumbs.set(h, URL.createObjectURL(b)); nt++; } }
      } catch (x) { log("warn", "restore.skip", p + " — " + x.message); }
    }
    for (const s of ST.snaps) for (const a of s.albums) if (!findA(a.id)) ST.albums.push({ id: a.id, name: a.title, kind: a.kind, hidden: a.kind !== "album", userNamed: false, titles: [a.title], mergedInto: null, suggest: null, suggestRate: 0 });
    sortSnaps(); await saveAlbums(); log("info", "user.restore", null, { snaps: ns, thumbs: nt, albums: na }); return [ns, nt];
  },
  async wipe() { for (const s of ["kv", "snaps", "gone", "thumbs"]) await DB.clear(s); },
  handle
};
const RxList = /^(up|surge|pct|new|late|gone|flat|all|rank)$/, RxSort = /^(n|t|c|v|dl|dt|v:\d{1,4})$/, lst = s => RxList.test(s || "") ? s : "up", srt = s => RxSort.test(s || "") ? s : "v";
const OK = { ok: true };
async function handle(method, url, d) {
  await BOOT; const q = url.indexOf("?"), path = q < 0 ? url : url.slice(0, q), G = new URLSearchParams(q < 0 ? "" : url.slice(q + 1)), g = k => G.get(k) || "", num = (k, def) => { const v = parseInt(G.get(k), 10); return isNaN(v) ? def : v; }, pd = () => { const p = g("p"); return /^(last|all|\d{1,4}d|m:\d{4}-\d{2})$/.test(p) ? p : "28d"; };
  if (method === "GET") switch (path) {
    case "/api/state": return stateJson();
    case "/api/job": return jobJson();
    case "/api/studio": return studio(pd(), g("album"));
    case "/api/content": return content(pd(), g("album"), g("q"), g("sort"), num("off", 0), Math.min(500, num("lim", 60)));
    case "/api/one": return one(pd(), g("album"), g("k"));
    case "/api/albums": return albumTable(g("unit") === "month" ? "month" : "all");
    case "/api/vid/list": return [];
    case "/api/compare": return compare(g("a"), g("b"), g("album"), lst(g("list")), g("q"), num("off", 0), Math.min(5000, num("lim", 50)));
    case "/api/matrix": return matrix(g("album"), g("q"), srt(g("sort")), g("asc") === "1", num("off", 0), Math.min(5000, num("lim", 100)));
    case "/api/check": return checkApi();
    case "/api/stay": return stayApi(g("album"), Math.max(3, Math.min(50, num("top", 10))));
    case "/api/rank": return rankApi(g("album"), Math.max(3, Math.min(50, num("top", 10))));
    case "/api/log": { const lv = g("lv"), ev = g("ev"), k = norm(g("q")), lim = Math.min(2000, num("lim", 300)); let r = LOGS.slice().reverse(); if (lv === "problem") r = r.filter(o => o.lv === "error" || o.lv === "warn"); if (ev) r = r.filter(o => (o.ev || "").startsWith(ev)); if (k) r = r.filter(o => norm(JSON.stringify(o)).includes(k)); return { session: SESSION, dir: "", archive: "", root: "", def: { archive: "", diag: "", log: "" }, diag: "", rows: r.slice(0, lim) }; }
    case "/api/auto/info": return { web: true }; case "/api/auto/status": return { files: [] };
    default: throw new UserError("없는 주소");
  }
  d = d || {}; const id = J.S(d, "id");
  switch (path) {
    case "/api/analyze": if (!FILES.length) throw new UserError(TrT("zip 파일이나 폴더 경로를 넣어 주세요.")); startJob("analyze", j => analyzeJob(j)); return OK;
    case "/api/import": { const th = J.B(d, "thumbs"), plan = J.A(d, "groups").filter(x => x && typeof x === "object"); if (plan.length === 0) throw new UserError(TrT("수집할 묶음을 골라 주세요.")); ST.settings.thumbs = th; await saveSettings(); startJob("import", j => importJob(j, plan, th)); return OK; }
    case "/api/cancel": JOB.cancel = true; return OK;
    case "/api/ui": log(J.S(d, "lv") === "error" ? "error" : "info", "ui." + J.S(d, "ev").replace(/[^a-z0-9_.]/g, ""), J.S(d, "lv") === "error" ? J.S(d, "msg") : null, J.O(d, "d")); return OK;
    case "/api/thumb/retry": ST.thumbFail = {}; await DB.put("kv", "thumbFail", ST.thumbFail); touch(); return OK;
    case "/api/bye": case "/api/vid/save": case "/api/refresh": case "/api/archive/rebuild": return OK;
    case "/api/snap/update": { const s = needS(id), label = J.S(d, "label"), note = "note" in d ? J.S(d, "note") : null, date = J.L(d, "date"); log("info", "user.snap.update", "이력 고침: " + id, { id, label }); await editSnap(s, x => { if (label) x.label = label; if (note != null) x.note = note; if (date > 0) x.date = date; }); return OK; }
    case "/api/snap/delete": { const s = needS(id); log("info", "user.snap.delete", "이력 지움: " + id, { id }); await DB.put("gone", s.id, s.doc); await DB.del("snaps", s.id); ST.snaps.splice(ST.snaps.indexOf(s), 1); ST.gone = ST.gone.filter(x => x.id !== s.id).concat([s]); touch(); return OK; }
    case "/api/snap/restore": { if (existing(id)) throw new UserError(TrT("같은 테이크아웃이 이미 이력에 있습니다.")); const s = ST.gone.find(x => x.id === id); if (!s) throw new UserError(TrT("지운 이력을 찾을 수 없습니다.")); await DB.put("snaps", s.id, s.doc); await DB.del("gone", s.id); ST.gone = ST.gone.filter(x => x !== s); ST.snaps.push(s); sortSnaps(); touch(); log("info", "user.snap.restore", "이력 되살림: " + id, { id }); return OK; }
    case "/api/album/rename": { const a = needA(id), name = J.S(d, "name").trim(); if (name.length === 0) throw new UserError(TrT("이름을 넣어 주세요.")); a.name = name; a.userNamed = true; await saveAlbums(); return OK; }
    case "/api/album/hide": needA(id).hidden = J.B(d, "hidden"); await saveAlbums(); return OK;
    case "/api/album/merge": { const a = resolveA(id), b = resolveA(J.S(d, "into")); if (!a || !b) throw new UserError(TrT("앨범을 찾을 수 없습니다.")); if (a === b) throw new UserError(TrT("이미 같은 앨범입니다.")); a.mergedInto = b.id; a.suggest = null; await saveAlbums(); return OK; }
    case "/api/album/split": needA(id).mergedInto = null; await saveAlbums(); return OK;
    case "/api/album/nosuggest": needA(id).suggest = null; await saveAlbums(); return OK;
    case "/api/settings": for (const [k, v] of Object.entries(d)) { if (k === "theme" || k === "period" || k === "cmpList" || k === "mxView" || k === "names") ST.settings[k] = v; else if (k === "lang") { ST.settings.lang = ["ko", "en", "ja", "zh"].includes(v) ? v : "auto"; log("info", "user.lang", null, { lang: v }); if (DEMO) { PARAM.set("l", ST.settings.lang); PARAM.delete("stay"); history.replaceState(null, "", "?" + PARAM + location.hash); } } } await saveSettings(); return OK;
    case "/api/open": { const w = J.S(d, "what"); if (w === "takeout") window.open("https://takeout.google.com/", "_blank", "noopener"); else if (w === "photo") { const u = J.S(d, "url"); if (!/^https:\/\/photos\.google\.com\/[A-Za-z0-9_\-/?=&.%]+$/.test(u)) throw new UserError(TrT("구글포토 주소가 아닙니다.")); window.open(u, "_blank", "noopener"); } return OK; }
    case "/api/diag": WEBAPI.diag(); return { path: "" };
    default: throw new UserError("없는 주소");
  }
}
// ───────── 화면 쪽 연결: fetch · EventSource 를 브라우저 안 처리기로 돌림
const realFetch = window.fetch.bind(window);
window.fetch = async (u, o) => {
  u = String(u); if (!u.startsWith("/api/")) return realFetch(u, o);
  try { let body = null; if (o && o.body != null && o.body !== "") body = typeof o.body === "string" ? JSON.parse(o.body) : o.body; const r = await handle(((o && o.method) || "GET").toUpperCase(), u, body); return new Response(JSON.stringify(r), { status: 200, headers: { "Content-Type": "application/json" } }); }
  catch (e) { const user = e instanceof UserError; if (!user) { try { log("error", "error", e.message, { url: u, stack: String(e.stack || "").slice(0, 600) }); } catch (x) { } console.error(e); } return new Response(JSON.stringify({ error: e.message || String(e) }), { status: user ? 400 : 500, headers: { "Content-Type": "application/json" } }); }
};
window.EventSource = class { constructor() { this.onmessage = null; this.onerror = null; let last = -1, rev = -1; const tick = () => { if ((TICK !== last || ST.rev !== rev) && this.onmessage) { last = TICK; rev = ST.rev; this.onmessage({ data: JSON.stringify({ rev: ST.rev, job: jobJson() }) }); } }; BOOT.then(() => { tick(); this.t = setInterval(tick, 250); }); } close() { clearInterval(this.t); } };
try { Object.defineProperty(navigator, "sendBeacon", { value: () => true, configurable: true }); } catch (e) { }
BOOT = boot(); BOOT.catch(e => { console.error(e); document.addEventListener("DOMContentLoaded", () => { document.body.insertAdjacentHTML("afterbegin", '<div style="padding:16px;background:#7f1d1d;color:#fff;font:16px sans-serif">' + String(e && e.message || e).replace(/</g, "&lt;") + "</div>"); }); });
