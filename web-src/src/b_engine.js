// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 jung0075-del — https://github.com/jung0075-del/gphoto-album-views
// ── 웹 판 엔진 2/3: 테이크아웃 분석 · 저장 · 장부 · 통계 (TakeoutScan.cs · Store.cs · Stats.cs · Compare.cs 를 옮김)
const RxZip = /^takeout-(\d{8}T\d{6}Z)(?:-(\d+))?-(\d{3,})(?: ?\(\d+\))?\.(?:zip)$/i, RxStamp = /takeout-(\d{8}T\d{6}Z)/i, RxTailNo = /\((\d+)\)$/;
const RxYear = /^(Photos from (19|20)\d{2}|(19|20)\d{2}년의 ?사진|(19|20)\d{2}년에 찍은 ?사진|(19|20)\d{2}年の写真|Fotos (von|de|del) (19|20)\d{2}|Photos de (19|20)\d{2}|Foto (del|dal|da) (19|20)\d{2})(\(\d+\))?$/i;
const RxYearLoose = /^((19|20)\d{2}년? ?사진|사진 ?(19|20)\d{2}년?)(\(\d+\))?$/;
const RxEdited = /-(edited|수정됨|편집됨|bearbeitet|modifié|modificato|editado|編集済み|已修改)(\(\d+\))?\.[^.]+$/i;
const VideoExt = new Set([".mp4", ".mov", ".m4v", ".avi", ".3gp", ".mkv", ".mpg", ".mpeg", ".mts", ".m2ts", ".wmv", ".webm", ".mp"]);
const Suffix = ".supplemental-metadata", MaxJson = 4 * 2 ** 20;
const extOf = n => { const i = n.lastIndexOf("."); return i < 0 ? "" : n.slice(i); }, stemOf = n => { const i = n.lastIndexOf("."); return i < 0 ? n : n.slice(0, i); }, withNo = (n, k) => k === 0 ? n : stemOf(n) + "(" + k + ")" + extOf(n);
const stampUnix = s => { const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/.exec(s || ""); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) / 1000 : null; };
const J = { S: (d, k, def) => { const v = d ? d[k] : undefined; return v == null ? (def === undefined ? "" : def) : String(v); }, L: (d, k, def) => { const v = d ? d[k] : undefined; if (v == null || v === "") return def || 0; const n = Number(v); return isNaN(n) ? (def || 0) : Math.trunc(n); }, B: (d, k) => { const v = d ? d[k] : undefined; return v === true || v === "true" || v === 1; }, O: (d, k) => { const v = d ? d[k] : undefined; return v && typeof v === "object" && !Array.isArray(v) ? v : null; }, A: (d, k) => { const v = d ? d[k] : undefined; return Array.isArray(v) ? v : []; }, SA: (d, k) => (d && Array.isArray(d[k]) ? d[k] : []).map(String) };

// ───────── 1. 묶음 찾기 (브라우저에서는 고른 파일 목록에서)
function scanFind(files) {
  const zips = [], seen = new Set();
  for (const f of files) { if (!/\.zip$/i.test(f.name)) continue; const key = (f.webkitRelativePath || f.name).toLowerCase() + "|" + f.size; if (seen.has(key)) continue; seen.add(key); zips.push(f); }
  const gs = new Map();
  for (const f of zips) {
    const m = RxZip.exec(f.name), ms = RxStamp.exec(f.name), stamp = m ? m[1] : ms ? ms[1] : null, rel = f.webkitRelativePath || "", folder = rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "";
    const s = { path: rel || f.name, name: f.name, type: "zip", size: f.size, mtime: f.lastModified, part: 0, series: -1, error: null, file: f };
    if (m) { s.part = parseInt(m[3], 10); s.series = m[2] ? parseInt(m[2], 10) : 0; }
    const mt = Math.floor(f.lastModified / 1000), id = stamp || "F" + sha10(folder.toLowerCase()).slice(0, 8) + ymd(mt);
    let g = gs.get(id);
    if (!g) { g = { id, stamp, folder, date: stamp ? stampUnix(stamp) : mt, sources: [], albums: [], errors: [], errorCount: 0, missing: [], listed: 0, got: 0, others: [], jsonCount: 0, photoCount: 0, withViews: 0, noMedia: 0, noJson: 0, trashed: 0, parsed: false }; gs.set(id, g); }
    g.sources.push(s);
  }
  for (const g of gs.values()) {
    g.sources.sort(by(asc(s => s.part), (a, b) => cmpI(a.path, b.path)));
    const lines = new Map(); for (const s of g.sources) if (s.part > 0) { if (!lines.has(s.series)) lines.set(s.series, []); lines.get(s.series).push(s); }
    for (const [key, line] of lines) { const have = new Set(line.map(s => s.part)), max = Math.max(...have); for (let i = 1; i <= max; i++) if (!have.has(i)) g.missing.push("takeout-" + g.stamp + (key > 0 ? "-" + key : "") + "-" + String(i).padStart(3, "0") + ".zip"); }
  }
  return [...gs.values()].sort(asc(g => g.date));
}
const gErr = (g, s) => { g.errorCount++; if (g.errors.length < 40) g.errors.push(s); };
const gSize = g => sum(g.sources, s => s.size);
const gComplete = g => g.parsed && g.errorCount === 0 && g.missing.length === 0 && g.listed <= g.got && g.others.length === 0 && g.photoCount > 0;
const aViews = a => sum(a.photos, p => p.views);

function findMedia(json, title, m) { // m: Map(소문자 이름 → entry). [entry, no]
  let s = json.slice(0, json.length - 5), no = 0, e = m.get(s.toLowerCase());
  if (e) { const q = RxTailNo.exec(stemOf(s)); if (q) no = parseInt(q[1], 10) || 0; return [e, no]; }
  const t = RxTailNo.exec(s); if (t && !isNaN(parseInt(t[1], 10))) { no = parseInt(t[1], 10); s = s.slice(0, t.index); }
  let c = s;
  for (let len = Suffix.length; len >= 1; len--) if (s.toLowerCase().endsWith(Suffix.slice(0, len).toLowerCase())) { c = s.slice(0, s.length - len); break; }
  if ((e = m.get(withNo(c, no).toLowerCase()))) return [e, no];
  if ((e = m.get(withNo(s, no).toLowerCase()))) return [e, no];
  if (title.length > 0) { const san = title.replace(/[<>:"/\\|?*&%#'\x00-\x1f]/g, "_"), st = stemOf(san), ex = extOf(san); for (const cut of [47, 46, 48, 51]) if ((e = m.get(withNo((st.length > cut ? st.slice(0, cut) : st) + ex, no).toLowerCase()))) return [e, no]; }
  const jl = json.length - 5, cutName = jl >= 44 || TEu.encode(json).length - 5 >= 44, head = cutName && stemOf(c).length >= 8 ? c : null;
  if (head != null) {
    let best = null; const h1 = head.toLowerCase(), h2 = stemOf(head).toLowerCase();
    for (const [key, val] of m) {
      if (RxEdited.test(val.name)) continue; if (!key.startsWith(h1) && !key.startsWith(h2)) continue;
      const k = RxTailNo.exec(stemOf(val.name)); let kn = 0; if (k) kn = parseInt(k[1], 10) || 0; if (kn !== no) continue;
      if (title.length > 0 && extOf(title).length > 1 && extOf(title).toLowerCase() !== extOf(val.name).toLowerCase()) continue;
      if (best == null || val.name.length < best.name.length) best = val;
    }
    if (best) return [best, no];
  }
  return [null, no];
}

// ───────── 2. 목차 합치기 + JSON 읽기
async function scanParse(g, progress, cancel) {
  const all = new Map(), unrelated = []; let si = 0;
  for (const s of g.sources) {
    progress(TrT("목차 읽는 중 — ") + s.name, si++, g.sources.length);
    try { const es = await zipIndex(s.file); if (!es.some(x => x.path.toLowerCase().startsWith("takeout/"))) { unrelated.push(s); continue; } for (const e of es) { const k = e.path.toLowerCase(); if (!all.has(k)) all.set(k, e); } }
    catch (ex) { s.error = ex.message; gErr(g, s.name + " — " + ex.message); }
  }
  for (const s of unrelated) g.sources.splice(g.sources.indexOf(s), 1);
  const media = new Map(); let jsons = [];
  for (const e of all.values()) {
    const ln = e.name.toLowerCase();
    if (ln.endsWith(".json")) { if (e.size > 1 && e.size <= MaxJson) jsons.push(e); continue; }
    if (ln.endsWith(".html")) continue;
    const dk = e.dir.toLowerCase(); let m = media.get(dk); if (!m) media.set(dk, m = new Map()); m.set(ln, e);
  }
  jsons.sort(by((a, b) => cmpI(a.zip, b.zip), asc(e => e.off)));
  const albums = new Map(), used = new Map(), albumOf = dir => { const k = dir.toLowerCase(); let a = albums.get(k); if (!a) { a = { folderPath: dir, folder: dir.slice(dir.lastIndexOf("/") + 1), title: null, kind: null, hasMeta: false, date: 0, photos: [] }; albums.set(k, a); } return a; };
  let n = 0;
  for (const e of jsons) {
    if (cancel()) throw new Cancelled();
    if (n++ % 50 === 0) { progress(TrT("조회수 읽는 중"), n, jsons.length); await new Promise(r => setTimeout(r)); }
    let d; try { d = JSON.parse(TDu.decode(await entryBytes(e, MaxJson))); } catch (ex) { gErr(g, e.path + " — " + ex.message); continue; }
    if (d == null || typeof d !== "object" || Array.isArray(d)) continue;
    const isPhoto = "photoTakenTime" in d || "imageViews" in d || "googlePhotosOrigin" in d;
    if (!isPhoto) {
      const ad = J.O(d, "albumData") || d, nm = e.name.toLowerCase(), looks = "title" in ad && ("access" in ad || "date" in ad || "description" in ad || nm.startsWith("metad") || nm.startsWith("메타"));
      if (looks && (e.dir.length === 0 ? 0 : e.dir.split("/").length) >= 3) { const a = albumOf(e.dir), t = J.S(ad, "title").trim(); if (t.length > 0) { a.title = t; a.hasMeta = true; } a.date = J.L(J.O(ad, "date"), "timestamp"); }
      continue;
    }
    g.jsonCount++; if (J.B(d, "trashed")) { g.trashed++; continue; }
    const p = { json: e.name, title: J.S(d, "title").trim(), url: J.S(d, "url"), taken: J.L(J.O(d, "photoTakenTime"), "timestamp", J.L(J.O(d, "creationTime"), "timestamp")), created: J.L(J.O(d, "creationTime"), "timestamp"), hasViews: "imageViews" in d, views: Math.max(0, J.L(d, "imageViews")), r: reactsOf(d), entry: null, media: null, size: 0, thumb: null, dupNo: 0 };
    const dm = media.get(e.dir.toLowerCase()); const fm = dm ? findMedia(e.name, p.title, dm) : [null, 0]; p.dupNo = fm[1]; const me = fm[0];
    if (me) { p.entry = me; p.media = me.name; p.size = me.size; const dk = e.dir.toLowerCase(); let us = used.get(dk); if (!us) used.set(dk, us = new Set()); us.add(me.name.toLowerCase()); }
    if (p.title.length === 0) p.title = p.media || e.name;
    p.type = VideoExt.has(extOf(p.media || p.title).toLowerCase()) ? "video" : "image";
    albumOf(e.dir).photos.push(p);
  }
  for (const a of albums.values()) {
    const bare = a.folder.replace(RxTailNo, "").trim();
    if (RxYear.test(a.folder) || (!a.hasMeta && RxYearLoose.test(a.folder))) { a.kind = "year"; a.title = bare; }
    else if (/^(휴지통|Trash|Bin|보관함|Archive|잠긴 폴더|Locked Folder)$/i.test(bare) && !a.hasMeta) a.kind = "etc"; else a.kind = "album";
    if (!a.title) a.title = bare.length > 0 ? bare : a.folder;
    const dup = new Map(); a.photos.sort(by(asc(p => p.taken), (x, y) => cmpS(x.title, y.title), asc(p => p.dupNo), (x, y) => cmpS(x.url, y.url)));
    for (const p of a.photos) { const k = p.title + "|" + p.taken, c = dup.get(k) || 0; dup.set(k, c + 1); p.key = c === 0 ? k : k + "#" + (c + 1); if (p.entry) p.thumb = sha10(p.title + "|" + p.taken + "|" + p.size); }
    const m = media.get(a.folderPath.toLowerCase()), us2 = used.get(a.folderPath.toLowerCase());
    if (m) for (const [k, v] of m) if ((!us2 || !us2.has(k)) && !RxEdited.test(v.name)) g.noJson++;
    g.photoCount += a.photos.length; g.withViews += a.photos.filter(p => p.hasViews).length; g.noMedia += a.photos.filter(p => !p.entry).length;
  }
  const any = new Map(); for (const a of albums.values()) for (const p of a.photos) if (p.entry) any.set(p.title + "|" + p.taken, p);
  for (const a of albums.values()) for (const p of a.photos) { const q = any.get(p.title + "|" + p.taken); if (!p.entry && q) { p.entry = q.entry; p.thumb = q.thumb; p.media = q.media; p.size = q.size; g.noMedia--; } }
  g.albums = [...albums.values()].filter(a => a.photos.length > 0).sort(by(asc(a => a.kind === "album" ? 0 : 1), desc(aViews), (x, y) => cmpS(x.folder, y.folder)));
  const second = p => { const a = p.split("/"); return a.length > 1 ? a[1] : ""; }, roots = new Set([...albums.values()].map(a => second(a.folderPath).toLowerCase())), oth = new Map();
  for (const e of all.values()) if (e.path.split("/").length > 2) { const s = second(e.path); if (!oth.has(s.toLowerCase())) oth.set(s.toLowerCase(), s); }
  g.others = [...oth.entries()].filter(([k]) => !roots.has(k)).map(([, v]) => v).sort(cmpI);
  g.got = [...all.values()].filter(e => e.path.split("/").length > 2).length;
  const idx = all.get("takeout/archive_browser.html");
  if (idx && idx.size < 80 * 2 ** 20) try { const txt = TDu.decode(new Uint8Array(await (await entryBlob(idx)).arrayBuffer())); g.listed = (txt.match(/class="file-leaf"/g) || []).length; } catch (ex) { log("warn", "scan.list", "목록 파일을 읽지 못함: " + ex.message); }
  g.parsed = true; progress(TrT("분석 끝"), jsons.length, jsons.length);
}

// 공유앨범에서 받은 반응: 좋아요(l) · 댓글(x) · 남긴 사람(o) · 시각(t). 사진 json 의 sharedAlbumComments (1.9.0)
function reactsOf(d) { const r = []; for (const c of J.A(d, "sharedAlbumComments")) { if (!c || typeof c !== "object") continue; const q = { l: J.B(c, "liked"), x: J.S(c, "text").trim().slice(0, 2000), o: J.S(c, "contentOwnerName").trim(), t: J.L(J.O(c, "creationTime"), "timestamp") }; if (q.l) q.x = ""; if (q.l || q.x.length > 0) r.push(q); } return r; }
const reactsIn = p => J.A(p, "r").filter(c => c && typeof c === "object").map(c => ({ l: J.B(c, "l"), x: J.S(c, "x"), o: J.S(c, "o"), t: J.L(c, "t") }));
const reactId = q => q.t + "|" + (q.l ? "1" : "0") + "|" + q.o + "|" + q.x;
const likesOf = x => x.R.filter(q => q.l).length, cmtsOf = x => x.R.filter(q => !q.l).length;
const hasReact = s => J.L(s.info, "react") > 0;

// ───────── 저장 (윈도우 판의 자료 폴더 대신 브라우저 저장소)
const ST = { albums: [], snaps: [], gone: [], settings: {}, rev: 1, thumbFail: {}, thumbSame: {}, thumbs: new Map(), born: null, cache: new Map(), warning: null };
const snapTime = s => { const t = stampUnix(s.stamp); return t != null ? t : s.date; };
const snapOld = s => s.albums.every(a => a.photos.every(p => !p.c));
function loadSnap(d) {
  if (!d || !J.S(d, "id")) return null;
  const s = { id: J.S(d, "id"), label: J.S(d, "label"), note: J.S(d, "note"), date: J.L(d, "date"), importedAt: J.L(d, "importedAt"), stamp: J.S(d, "stamp"), sourceState: J.S(d, "sourceState", "present"), folder: J.S(d, "sourceFolder"), info: J.O(d, "info") || {}, warnings: J.SA(d, "warnings"), sourceCount: 0, sourceSize: 0, albums: [], doc: d };
  for (const o of J.A(d, "sources")) { s.sourceCount++; s.sourceSize += J.L(o, "size"); }
  for (const x of J.A(d, "albums")) { if (!x || typeof x !== "object") continue; const a = { id: J.S(x, "id"), folder: J.S(x, "folder"), title: J.S(x, "title"), kind: J.S(x, "kind", "album"), photos: [] }; for (const p of J.A(x, "photos")) if (p && typeof p === "object") a.photos.push({ k: J.S(p, "k"), n: J.S(p, "n"), t: J.L(p, "t"), v: J.L(p, "v"), u: J.S(p, "u"), h: J.S(p, "h"), y: J.S(p, "y", "image"), c: J.L(p, "c"), r: reactsIn(p) }); s.albums.push(a); }
  return s;
}
const sortSnaps = () => ST.snaps.sort(by(asc(snapTime), asc(s => s.importedAt)));
const touch = () => { ST.rev++; ST.cache.clear(); ST.born = null; TICK++; };
const findA = id => ST.albums.find(a => a.id === id) || null;
function resolveA(id) { let a = findA(id), guard = 0; while (a && a.mergedInto != null && guard++ < 50) { const b = findA(a.mergedInto); if (!b) break; a = b; } return a; }
const norm = s => { s = s || ""; try { s = s.normalize("NFC"); } catch (e) { } return s.replace(/[\u200b-\u200f\ufeff\u00ad]/g, "").replace(/\s+/g, " ").trim().toLowerCase(); };
const loose = s => norm(s).replace(/[<>:"/\\|?*&%#'’_.]/g, "_").replace(/[_ ]+/g, "_").replace(/^_+|_+$/g, "");
function overlap(a, b) { if (a.length === 0 || b.length === 0) return [0, 0]; const k = new Set(b.map(p => p.k)), u = new Set(b.filter(p => p.u.length > 0).map(p => p.u)); let same = 0; for (const p of a) if ((p.url.length > 0 && u.has(p.url)) || k.has(p.key)) same++; return [same / Math.min(a.length, b.length), same]; }
function lastPhotos(finalId, exceptSnap) { for (let i = ST.snaps.length - 1; i >= 0; i--) { if (ST.snaps[i].id === exceptSnap) continue; const r = []; for (const a of ST.snaps[i].albums) { const g = resolveA(a.id); if (g && g.id === finalId) r.push(...a.photos); } if (r.length > 0) return r; } return []; }
function matchAlbums(g) {
  const taken = new Set(); for (const a of g.albums) { a.matchId = null; a.matchHow = null; a.suggestId = null; a.suggestRate = 0; a.finalTitle = a.title; }
  const grp = new Map(); for (const a of g.albums) { const k = a.kind + "|" + norm(a.title); if (!grp.has(k)) grp.set(k, []); grp.get(k).push(a); }
  for (const l of grp.values()) {
    const fs = l.slice().sort(by(asc(a => a.folder.length), (x, y) => cmpS(x.folder, y.folder))), key = norm(fs[0].title), lo = loose(fs[0].title);
    let cand = ST.albums.filter(r => r.titles.some(t => norm(t) === key) || norm(r.name) === key);
    if (cand.length === 0 && lo.length > 0) cand = ST.albums.filter(r => r.titles.some(t => loose(t) === lo) || loose(r.name) === lo);
    cand = [...new Set(cand.map(r => resolveA(r.id)).filter(r => r && !taken.has(r.id)))];
    const pairs = []; if (fs.length > 1 || cand.length > 1) for (const r of cand) { const lp = lastPhotos(r.id, g.id); for (const f of fs) pairs.push([overlap(f.photos, lp)[0], f, r]); }
    for (const t of pairs.slice().sort(desc(x => x[0]))) if (t[0] > 0 && t[1].matchId == null && !taken.has(t[2].id)) { t[1].matchId = t[2].id; t[1].matchHow = "name"; taken.add(t[2].id); }
    for (const f of fs) { if (f.matchId != null) continue; const r = cand.find(x => !taken.has(x.id)); if (r) { f.matchId = r.id; f.matchHow = "name"; taken.add(r.id); } }
    let no = 1; const names = new Set(cand.map(r => norm(r.name)));
    for (const f of fs) { if (f.matchId != null) { no++; continue; } let nm = no === 1 ? f.title : f.title + " (" + no + ")"; while (names.has(norm(nm))) { no++; nm = f.title + " (" + no + ")"; } names.add(norm(nm)); f.finalTitle = nm; no++; }
  }
  const free = ST.albums.filter(r => r.mergedInto == null && r.kind === "album" && !taken.has(r.id));
  for (const f of g.albums.filter(a => a.matchId == null && a.kind === "album")) for (const r of free) { const lp = lastPhotos(r.id, g.id), [o, same] = overlap(f.photos, lp); if (o >= 0.5 && (same >= 3 || same === lp.length) && o > f.suggestRate) { f.suggestId = r.id; f.suggestRate = o; } }
}
const existing = id => ST.snaps.find(s => s.id === id) || null;
async function commit(g, label, date, note, map, warnings) {
  const albums = [], anyAlbum = g.albums.some(a => a.kind === "album");
  for (const f of g.albums) {
    let want = map == null ? null : J.S(map, f.folderPath, null), r = null; const explicitNew = want === "new";
    if (want == null || want === "auto") want = f.matchId || "new"; if (want !== "new") r = resolveA(want);
    if (!r) { r = { id: (window.__webTestIds && window.__webTestIds[f.finalTitle || f.title]) || "a" + sha10(g.id + "|" + f.folderPath + "|" + Math.random() + "|" + Date.now()).slice(0, 10), name: f.finalTitle || f.title, kind: f.kind, hidden: f.kind !== "album" && anyAlbum, userNamed: false, titles: [], mergedInto: null, suggest: null, suggestRate: 0 }; ST.albums.push(r); if (!explicitNew && f.suggestId != null) { r.suggest = f.suggestId; r.suggestRate = f.suggestRate; } }
    if (!r.titles.some(t => norm(t) === norm(f.title))) r.titles.push(f.title);
    const numbered = r.name.startsWith(f.title + " ("); if (!r.userNamed && !numbered && want !== "new" && f.hasMeta && !ST.snaps.some(s => s.date > date && s.id !== g.id)) r.name = f.title;
    albums.push({ id: r.id, folder: f.folder, title: f.title, kind: f.kind, photos: f.photos.map(p => Object.assign({ k: p.key, n: p.title, t: p.taken, v: p.views, u: p.url, h: p.thumb || "", y: p.type, c: p.created }, p.r.length > 0 ? { r: p.r } : {})) });
  }
  const old = existing(g.id); if (old) await DB.put("gone", "바꾸기전_" + Date.now() + "_" + old.id, old.doc);
  const d = { schema: 1, app: WEB_VER, id: g.id, stamp: g.stamp || "", label, note: note || "", date, importedAt: nowUnix(), sourceFolder: g.folder, sourceState: "web", sources: g.sources.map(s => ({ path: s.path, type: s.type, size: s.size, mtime: s.mtime, part: s.part, error: s.error })),
    info: { json: g.jsonCount, photos: g.photoCount, withViews: g.withViews, noMedia: g.noMedia, noJson: g.noJson, trashed: g.trashed, listed: g.listed, got: g.got, complete: gComplete(g), missing: g.missing, errors: g.errorCount, react: 1 }, warnings, albums };
  await DB.put("snaps", g.id, d); await saveAlbums();
  const back = loadSnap(JSON.parse(JSON.stringify(d)));
  if (!back || sum(back.albums, a => a.photos.length) !== g.photoCount || sum(back.albums, a => sum(a.photos, p => p.v)) !== sum(g.albums, aViews)) throw new Error(TrT("저장한 통계를 다시 읽어 확인하는 데 실패했습니다. 원본은 지우지 않습니다."));
  if (old) ST.snaps.splice(ST.snaps.indexOf(old), 1); ST.snaps.push(back); sortSnaps(); touch(); return back;
}
const saveAlbums = async () => { await DB.put("kv", "albums", { schema: 1, app: WEB_VER, albums: ST.albums }); touch(); };
const saveSettings = () => DB.put("kv", "settings", ST.settings);
const needS = id => { const s = existing(id); if (!s) throw new UserError(TrT("이력을 찾을 수 없습니다.")); return s; };
const needA = id => { const a = findA(id); if (!a) throw new UserError(TrT("앨범을 찾을 수 없습니다.")); return a; };
async function editSnap(s, f) { f(s.doc); await DB.put("snaps", s.id, s.doc); ST.snaps[ST.snaps.indexOf(s)] = loadSnap(s.doc); sortSnaps(); touch(); }

// ───────── 장부
const tzBase = (() => { const y = new Date().getFullYear(); return -Math.max(new Date(y, 0, 1).getTimezoneOffset(), new Date(y, 6, 1).getTimezoneOffset()) * 60; })();
const itTotal = (x, i) => { let t = (x.NewAt < 0 || x.NewAt <= i || x.Base > 0) ? x.Base : 0; for (let j = 0; j <= i; j++) if (x.D[j] > 0) t += x.D[j]; return t; };
const itSum = (x, idx) => { let t = 0; for (const i of idx) if (x.D[i] > 0) t += x.D[i]; return t; };
const itEng = (x, idx) => { let t = 0; for (const i of idx) t += x.E[i]; return t; };
const itData = (x, idx) => { for (const i of idx) if (x.D[i] >= 0) return true; return false; };
const gTotal = (g, i) => { let t = g.BaseSum; for (let j = 0; j <= i; j++) t += g.Inc[j]; return t; };
const lastIdx = g => { for (let i = g.S.length - 1; i >= 0; i--) if (g.Has[i]) return i; return -1; };
const prevIdx = (g, i) => { for (let j = i - 1; j >= 0; j--) if (g.Has[j]) return j; return -1; };
const snapComplete = s => !("complete" in s.info) || J.B(s.info, "complete");
function getLedger(album) { album = album || ""; let g = ST.cache.get(album); if (!g) { g = buildLedger(album); ST.cache.set(album, g); } return g; }
function buildLedger(album) {
  const n = ST.snaps.length, z = v => new Array(n).fill(v), g = { S: ST.snaps.slice(), Items: [], ByKey: new Map(), Ranked: false, Has: z(false), Inc: z(0), Raw: z(0), IncNew: z(0), Dec: z(0), Photos: z(0), Eng: z(0), New: z(0), Late: z(0), AlbumHas: new Map(), BaseSum: 0, Google: 0, Gone: 0, Again: 0 };
  g.Time = g.S.map(snapTime);
  if (!ST.born) { ST.born = new Map(); for (const s of g.S) for (const a of s.albums) for (const p of a.photos) if (p.c > 0 && p.u.length > 0) ST.born.set(p.u, p.c); }
  const cs = new Map(), albumLast = new Map();
  for (let i = 0; i < n; i++) {
    const now = new Map(), order = [], here = [], rx = hasReact(g.S[i]);
    for (const a of g.S[i].albums) {
      const r = resolveA(a.id); if (!r || !(album.length > 0 ? r.id === album : !r.hidden)) continue; const aid = r.id; here.push(aid);
      for (const p of a.photos) {
        const c = p.u.length > 0 ? p.u : aid + "|" + p.k, q = now.get(c);
        if (!q) { now.set(c, [p, aid]); order.push(c); } else if (p.v > q[0].v) now.set(c, [p, q[1]]);
        let k = cs.get(c);
        if (!k) { let it = g.ByKey.get(p.k); if (!it) { it = { K: p.k, N: null, U: null, H: null, Y: null, Album: null, T: 0, C: 0, Base: 0, Google: 0, First: -1, Last: -1, NewAt: -1, ReAt: -1, RAt: -1, R: [], Albums: new Set(), D: z(-1), F: z(-1), E: z(0), O: z(false), Raw: z(-1), Cls: z(0), Rk: null }; g.ByKey.set(p.k, it); g.Items.push(it); } k = { V: 0, At: -1, It: it }; cs.set(c, k); }
        k.It.Albums.add(aid);
        if (rx) { const t = k.It; if (t.RAt !== i) { t.RAt = i; t.R = []; } for (const q1 of p.r) if (!t.R.some(z => reactId(z) === reactId(q1))) t.R.push(q1); }
      }
    }
    if (here.length === 0) continue; g.Has[i] = true;
    for (const a of here) { let ah = g.AlbumHas.get(a); if (!ah) g.AlbumHas.set(a, ah = z(false)); ah[i] = true; }
    for (const c of order) {
      const [p, aid] = now.get(c), k = cs.get(c), it = k.It; let add = -1;
      if (it.First < 0) it.First = i; it.Last = i; it.N = p.n; it.T = p.t; it.Y = p.y; it.Album = aid; if (p.h.length > 0) it.H = p.h; if (p.u.length > 0) it.U = p.u;
      let cr; if (p.c > 0) cr = p.c; else if (p.u.length === 0 || !ST.born.has(p.u)) cr = 0; else cr = ST.born.get(p.u); if (cr > it.C) it.C = cr;
      if (!it.O[i]) g.Photos[i]++; it.O[i] = true; it.Raw[i] = Math.max(0, it.Raw[i]) + p.v; g.Raw[i] += p.v;
      if (k.At >= 0) { add = Math.max(0, p.v - k.V); if (p.v < k.V) g.Dec[i]++; if (it.Cls[i] === 0) it.Cls[i] = 2; }
      else {
        const had = albumLast.has(aid), t0 = had ? g.Time[albumLast.get(aid)] - 900 : 0;
        if (had && (cr > 0 ? cr : p.t - tzBase) > t0) { add = p.v; g.IncNew[i] += p.v; if (it.First === i) { it.NewAt = i; g.New[i]++; it.Cls[i] = 3; } else { g.Again++; it.ReAt = i; it.Cls[i] = 5; } }
        else { it.Base += p.v; g.BaseSum += p.v; if (had) { g.Late[i]++; it.Cls[i] = 4; } else if (it.Cls[i] === 0) it.Cls[i] = 1; }
      }
      k.V = p.v; k.At = i; if (add >= 0) { it.D[i] = Math.max(0, it.D[i]) + add; g.Inc[i] += add; }
    }
    for (const a of here) albumLast.set(a, i);
  }
  for (const k of cs.values()) { let at = -1; for (const a of k.It.Albums) { const x = albumLast.get(a); if (x !== undefined && x > at) at = x; } if (k.At === at) { k.It.Google += k.V; g.Google += k.V; } }
  for (const it of g.Items) { if (it.H == null) it.H = ""; if (it.U == null) it.U = ""; const al = albumLast.get(it.Album); if (al !== undefined && it.Last < al && snapComplete(g.S[al])) g.Gone++; }
  g.Items.sort(by((a, b) => cmpS(a.Album, b.Album), desc(x => x.T), (a, b) => cmpS(a.N, b.N)));
  for (let i = 0; i < n; i++) if (g.Has[i] && g.Inc[i] > 0) neighbors(g, i);
  return g;
}
function neighbors(g, i) {
  const W = 10; let s = 0;
  while (s < g.Items.length) {
    const all0 = [], a = g.Items[s].Album; while (s < g.Items.length && g.Items[s].Album === a) { if (g.Items[s].D[i] >= 0) all0.push(g.Items[s]); s++; }
    for (const l of [all0.filter(x => x.NewAt !== i && x.ReAt !== i), all0.filter(x => x.NewAt === i || x.ReAt === i)])
      for (let p = 0; p < l.length; p++) {
        const same = [], all = [], lo = Math.max(0, p - W), hi = Math.min(l.length - 1, p + W);
        for (let q = lo; q <= hi; q++) if (q !== p) { all.push(l[q].D[i]); if (l[q].Y === l[p].Y) same.push(l[q].D[i]); }
        const nb = same.length >= 6 ? same : all; if (nb.length < 4) continue; const med = median(nb), mad = median(nb.map(x => Math.abs(x - med))), over = l[p].D[i] - med;
        l[p].F[i] = med; if (over >= 1 && over > 2 * mad) { l[p].E[i] = over; g.Eng[i] += over; }
      }
  }
}
function ensureRanks(g) {
  if (g.Ranked) return; const n = g.S.length; for (const x of g.Items) x.Rk = new Array(n).fill(0);
  for (let i = 0; i < n; i++) { if (!g.Has[i]) continue; const l = g.Items.filter(x => x.O[i]).map(x => [x, itTotal(x, i)]).sort((a, b) => b[1] - a[1]); let rank = 0, prev = -1; for (let k = 0; k < l.length; k++) { if (l[k][1] !== prev) { rank = k + 1; prev = l[k][1]; } l[k][0].Rk[i] = rank; } }
  g.Ranked = true;
}
const rankAt = (x, i) => i >= 0 && x.O[i] && x.Rk[i] > 0 ? x.Rk[i] : null;
const ord = i => (i + 1) + "차";
const ClsName = ["", "첫 수집", "증가", "새로 올림", "처음 보임(기준값)", "다시 올림"];
const judge = (x, i) => { if (!x.O[i]) return i > x.First && i <= x.Last + 1000 ? "이번에 없음" : ""; if (x.Cls[i] === 2) return x.D[i] > 0 ? "증가" : "변동 없음"; return ClsName[x.Cls[i]]; };

// ───────── 기간 · 개요
function makePeriod(g, id) {
  const p = { Id: id, Name: null, From: 0, To: 0, Idx: [], Prev: null, PrevName: null }, last = lastIdx(g), all = []; for (let i = 0; i < g.S.length; i++) if (g.Has[i] && prevIdx(g, i) >= 0) all.push(i);
  if (last < 0) return p; p.To = g.Time[last];
  if (id === "last") { p.Name = TrT("마지막 수집 구간"); if (all.length > 0) { p.Idx.push(all[all.length - 1]); p.From = g.Time[prevIdx(g, last)]; } if (all.length > 1) { p.Prev = [all[all.length - 2]]; p.PrevName = TrT("바로 앞 구간"); } return p; }
  if (id.startsWith("m:")) {
    const m = id.slice(2), y = parseInt(m.slice(0, 4), 10), mo = parseInt(m.slice(5), 10); p.Name = y + TrT("년 ") + mo + TrT("월"); p.Idx = all.filter(i => ym(g.Time[i]) === m);
    const d0 = new Date(y, mo - 1, 1), d1 = new Date(y, mo, 1), dp = new Date(y, mo - 2, 1); p.From = Math.floor(d0 / 1000); p.To = Math.min(p.To, Math.floor(d1 / 1000) - 1); const pm = dp.getFullYear() + "-" + pad2(dp.getMonth() + 1), b = all.filter(i => ym(g.Time[i]) === pm); if (b.length > 0) { p.Prev = b; p.PrevName = TrT("지난달"); }
    if (p.Idx.length > 0) p.From = Math.max(p.From, g.Time[prevIdx(g, p.Idx[0])]); return p;
  }
  if (id.endsWith("d") && /^\d+$/.test(id.slice(0, -1))) {
    const days = parseInt(id, 10), len = days * 86400; p.Name = days === 1 ? TrT("지난 24시간") : TrT("지난 ") + days + TrT("일"); p.From = p.To - len; p.Idx = all.filter(i => g.Time[i] > p.From);
    const f2 = p.From - len; let first = -1; for (let i = 0; i < g.S.length && first < 0; i++) if (g.Has[i]) first = i;
    if (g.Time[first] <= f2 + Math.trunc(len / 10)) { p.Prev = all.filter(i => g.Time[i] > f2 && g.Time[i] <= p.From); p.PrevName = TrT("그 앞 ") + days + TrT("일"); if (p.Prev.length === 0) p.Prev = null; }
    if (p.Idx.length > 0) p.From = Math.max(p.From, g.Time[prevIdx(g, p.Idx[0])]); return p;
  }
  p.Name = TrT("전체 기간"); p.Idx = all; p.From = all.length > 0 ? g.Time[prevIdx(g, all[0])] : p.To; return p;
}
function rowJson(g, x, p, spark) {
  const d = { k: x.K, n: x.N, t: x.T, c: x.C, y: x.Y, h: x.H, u: x.U, a: x.Album, p: itData(x, p.Idx) ? itSum(x, p.Idx) : null, e: rnd(itEng(x, p.Idx)), v: itTotal(x, g.S.length - 1), nw: x.NewAt >= 0 && p.Idx.includes(x.NewAt), lk: x.RAt < 0 ? null : likesOf(x), cm: x.RAt < 0 ? null : cmtsOf(x) };
  if (spark) { const l = []; for (let i = Math.max(0, g.S.length - 14); i < g.S.length; i++) if (g.Has[i]) l.push(i < x.First && x.NewAt >= 0 ? 0 : itTotal(x, i)); d.s = l; } return d;
}
function groupBy(l, key) { const m = new Map(); for (const x of l) { const k = key(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; }
function points(g, idx) {
  const r = []; if (idx.length === 0) return r; let unit = "one", key = i => String(i); const Max = 31;
  if (idx.length > Max) { key = i => ymd(g.Time[i]); unit = "day"; if (groupBy(idx, key).size > Max) { key = i => { const d = dOf(g.Time[i]), s = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)); return s.getFullYear() + pad2(s.getMonth() + 1) + pad2(s.getDate()); }; unit = "week"; } if (groupBy(idx, key).size > Max) { key = i => ym(g.Time[i]).replace("-", ""); unit = "month"; } }
  for (const x of groupBy(idx, key).values()) { const l = x.slice().sort((a, b) => a - b), e = l[l.length - 1]; r.push({ unit, label: g.S[e].label, t0: g.Time[prevIdx(g, l[0])], t: g.Time[e], inc: sum(l, i => g.Inc[i]), eng: rnd(sum(l, i => g.Eng[i])), new: sum(l, i => g.New[i]), late: sum(l, i => g.Late[i]), total: gTotal(g, e) }); }
  return r;
}
const groupStat = (it, x, n, key) => [...groupBy(it, key).entries()].sort((a, b) => cmpS(b[0], a[0])).map(([k, l]) => ({ id: k, n: l.length, p: sum(l, q => itSum(q, x)), e: rnd(sum(l, q => itEng(q, x))), v: sum(l, q => itTotal(q, n - 1)) }));
function reach(g, x, p) {
  if (x.length === 0 || g.Items.length < 100) return null; let l = null; for (const v of groupBy(g.Items, q => q.Album).values()) if (!l || v.length > l.length) l = v;
  const B = Math.min(80, Math.max(10, Math.trunc(l.length / 6))); let r = [], v = new Array(B).fill(0);
  for (let b = 0; b < B; b++) {
    const s = Math.floor(l.length * b / B), e = Math.floor(l.length * (b + 1) / B);
    for (const i of x) { let d = [], im = []; for (let q = s; q < e; q++) if (l[q].D[i] >= 0) { d.push(l[q].D[i]); if (l[q].Y !== "video") im.push(l[q].D[i]); } if (im.length >= 3) d = im; if (d.length > 0) v[b] += median(d); }
    r.push({ v: v[b], i: s, j: e - 1, row: rowJson(g, l[Math.trunc((s + e) / 2)], p, false) });
  }
  const mx = sum(v) / B, my = (B - 1) / 2; let sxy = 0, sxx = 0, syy = 0; for (let b = 0; b < B; b++) { sxy += (v[b] - mx) * (b - my); sxx += (v[b] - mx) * (v[b] - mx); syy += (b - my) * (b - my); }
  const cor = sxx > 0 ? sxy / Math.sqrt(sxx * syy) : 0; if (Math.abs(cor) < 0.5) return null; const old = cor > 0; if (old) { r.reverse(); v.reverse(); for (let b = 0; b < B; b++) r[b].v = r[b].v; }
  const top = Math.max(...v.slice(0, Math.max(1, Math.trunc(B / 20)))), end = median(v.slice(B - Math.max(2, Math.trunc(B / 20)))); return { album: l[0].Album, count: l.length, top, end, half: v[Math.trunc(B / 2)], old, pts: r };
}
function reacts(g, p, last, n) {
  const k = g.Items.filter(q => q.RAt >= 0), w = k.filter(q => q.R.length > 0);
  return { known: k.length > 0, fresh: hasReact(g.S[last]), likes: sum(w, likesOf), comments: sum(w, cmtsOf), photos: w.length, of: k.length, people: new Set(w.flatMap(q => q.R.map(z => z.o)).filter(o => o.length > 0)).size,
    top: w.slice().sort(by(desc(q => q.R.length), desc(q => itTotal(q, n - 1)))).slice(0, 6).map(q => rowJson(g, q, p, false)),
    recent: w.flatMap(q => q.R.map(z => [q, z])).sort(desc(z => z[1].t)).slice(0, 8).map(z => ({ l: z[1].l, x: z[1].x, o: z[1].o, t: z[1].t, row: rowJson(g, z[0], p, false) })) };
}
const periodLike = (h, p) => p.Idx.filter(i => h.Has[i] && prevIdx(h, i) >= 0);
function studio(pid, album) {
  const g = getLedger(album), last = lastIdx(g); if (last < 0) return { empty: true };
  const p = makePeriod(g, pid), x = p.Idx, lp = makePeriod(g, "last"), n = g.S.length, it = g.Items, moved = it.filter(q => itSum(q, x) > 0), views = sum(x, i => g.Inc[i]), pb = x.length > 0 ? prevIdx(g, x[0]) : -1;
  const r = { period: { id: p.Id, name: p.Name, from: p.From, to: p.To, n: x.length }, views: x.length > 0 ? views : null, eng: rnd(sum(x, i => g.Eng[i])), newN: sum(x, i => g.New[i]), late: sum(x, i => g.Late[i]), moved: moved.length, photos: it.length - g.Gone,
    prev: p.Prev == null ? null : { name: p.PrevName, views: sum(p.Prev, i => g.Inc[i]), eng: rnd(sum(p.Prev, i => g.Eng[i])), newN: sum(p.Prev, i => g.New[i]) }, total: gTotal(g, last), google: g.Google, gone: g.Gone, again: g.Again, points: points(g, x),
    base: x.length > 0 ? { label: g.S[pb].label, t: g.Time[pb], total: gTotal(g, pb) } : { label: g.S[last].label, t: g.Time[last], total: gTotal(g, last) } };
  const tot = new Map(it.map(q => [q, itTotal(q, n - 1)])), sm = new Map(moved.map(q => [q, itSum(q, x)])), en = new Map(moved.map(q => [q, itEng(q, x)]));
  r.top = moved.slice().sort(by(desc(q => sm.get(q)), desc(q => tot.get(q)))).slice(0, 10).map(q => rowJson(g, q, p, false));
  r.topE = moved.filter(q => en.get(q) >= 1).sort(by(desc(q => en.get(q)), desc(q => sm.get(q)))).slice(0, 10).map(q => rowJson(g, q, p, false));
  r.topAll = it.slice().sort(desc(q => tot.get(q))).slice(0, 10).map(q => rowJson(g, q, p, false));
  r.react = reacts(g, p, last, n);
  const all = makePeriod(g, "all").Idx;
  if (lp.Idx.length > 0) { const i = lp.Idx[0], mins = it.filter(q => q.D[i] >= 0 && q.NewAt !== i).map(q => q.D[i]); r.last = { label: g.S[i].label, t0: lp.From, t: lp.To, inc: g.Inc[i], up: it.filter(q => q.D[i] > 0).length, seen: it.filter(q => q.D[i] >= 0).length, min: mins.length ? Math.min(...mins) : 0, prevRate: lp.Prev == null ? null : g.Inc[lp.Prev[0]] / Math.max(1 / 60, (g.Time[lp.Prev[0]] - g.Time[prevIdx(g, lp.Prev[0])]) / 3600), points: points(g, all.slice(Math.max(0, all.length - 12))), top: it.filter(q => q.D[i] > 0).sort(desc(q => q.D[i])).slice(0, 3).map(q => rowJson(g, q, lp, false)) }; }
  const up = it.filter(q => q.C > 0 && q.Last === last).sort(desc(q => q.C)); if (up.length > 0) { let m = 1; while (m < up.length && up[m - 1].C - up[m].C < 1800) m++; const b = up.slice(0, m), be = b.slice().sort(desc(q => tot.get(q))); r.latest = { n: b.length, t: b[0].C, views: sum(b, q => tot.get(q)), best: be.slice(0, 4).map(q => rowJson(g, q, p, false)), avgAll: it.length === 0 ? 0 : rnd(sum(it, q => tot.get(q)) / it.length, 1) }; }
  r.reach = reach(g, x, p); r.months = groupStat(it, x, n, q => ym(q.T)); r.types = groupStat(it, x, n, q => q.Y);
  const al = []; if (!album) for (const a of ST.albums.filter(a => a.mergedInto == null && !a.hidden)) { const h = getLedger(a.id); if (lastIdx(h) < 0) continue; al.push({ id: a.id, name: a.name, p: sum(periodLike(h, p), i => h.Inc[i]), v: gTotal(h, lastIdx(h)), n: h.Items.length - h.Gone }); } r.albums = al; return r;
}

// ───────── 사진 목록 · 사진 한 장
function pickItems(g, p, q, sort) {
  let r = g.Items; const n = g.S.length; if (q) { q = norm(q); r = r.filter(x => norm(x.N).includes(q) || [...x.Albums].some(a => norm(findA(a).name).includes(q))); } r = r.slice();
  const tot = new Map(r.map(x => [x, itTotal(x, n - 1)])), sm = x => itSum(x, p.Idx);
  if (sort === "like") return r.sort(by(desc(likesOf), desc(cmtsOf), desc(x => tot.get(x)))); if (sort === "cmt") return r.sort(by(desc(cmtsOf), desc(likesOf), desc(x => tot.get(x))));
  if (sort === "nore") return r.filter(x => x.RAt >= 0 && x.R.length === 0).sort(desc(x => tot.get(x)));
  if (sort === "e") { const e = new Map(r.map(x => [x, itEng(x, p.Idx)])), s = new Map(r.map(x => [x, sm(x)])); return r.sort(by(desc(x => e.get(x)), desc(x => s.get(x)))); }
  if (sort === "v") return r.sort(desc(x => tot.get(x))); if (sort === "low") return r.sort(asc(x => tot.get(x)));
  if (sort === "up") return r.sort(by(desc(x => x.C), desc(x => x.T))); if (sort === "new") return r.sort(desc(x => x.T)); if (sort === "old") return r.sort(asc(x => x.T)); if (sort === "name") return r.sort((a, b) => cmpS(a.N, b.N));
  const s = new Map(r.map(x => [x, sm(x)])); return r.sort(by(desc(x => s.get(x)), desc(x => tot.get(x))));
}
function content(pid, album, q, sort, off, lim) { const g = getLedger(album), p = makePeriod(g, pid), r = pickItems(g, p, q, sort); return { total: r.length, sumP: sum(r, x => itSum(x, p.Idx)), sumV: sum(r, x => itTotal(x, g.S.length - 1)), period: p.Name, n: p.Idx.length, rows: r.slice(off, off + lim).map(x => rowJson(g, x, p, true)) }; }
function one(pid, album, key) {
  const g = getLedger(album), x = g.ByKey.get(key); if (!x) throw new UserError(TrT("사진을 찾을 수 없습니다.")); const p = makePeriod(g, pid), n = g.S.length, l = [];
  const al = g.Items.filter(q => q.Album === x.Album), at = al.indexOf(x), nb = []; for (let q = Math.max(0, at - 10); q <= Math.min(al.length - 1, at + 10); q++) if (q !== at) nb.push(al[q]);
  for (let i = 0; i < n; i++) if (g.Has[i]) { const yet = x.NewAt > i; l.push({ label: g.S[i].label, ord: i + 1, t: g.Time[i], total: yet ? null : itTotal(x, i), inc: x.D[i] >= 0 ? x.D[i] : null, near: x.F[i] >= 0 ? rnd(x.F[i], 1) : null, e: rnd(x.E[i]), typ: nb.length > 3 ? median(nb.filter(q => !(q.NewAt > i)).map(q => itTotal(q, i))) : null, state: yet ? "올리기 전" : x.D[i] >= 0 ? (x.NewAt === i ? "새로 올림" : "") : i < x.First ? "이 수집에 없음" : i === x.First ? "기준" : "이 수집에 없음" }); }
  const mine = itSum(x, p.Idx), tot = itTotal(x, n - 1); return { row: rowJson(g, x, p, false), period: p.Name, series: l, count: g.Items.length, rankP: 1 + g.Items.filter(q => itSum(q, p.Idx) > mine).length, rankV: 1 + g.Items.filter(q => itTotal(q, n - 1) > tot).length, pos: at + 1, of: al.length, albums: [...x.Albums].map(a => findA(a).name), react: x.RAt < 0 ? null : x.R.slice().sort(desc(z => z.t)) };
}

// ───────── 앨범 표 · 상태
function albumTable(unit) {
  const S = ST.snaps, keys = [], names = new Map(), key = i => unit === "month" ? ym(snapTime(S[i])) : S[i].id;
  for (let i = 0; i < S.length; i++) { const k = key(i); if (!keys.includes(k)) keys.push(k); const d = dOf(snapTime(S[i])); names.set(k, unit === "month" ? d.getFullYear() + "년 " + (d.getMonth() + 1) + "월" : S[i].label); }
  const cells = h => keys.map(k => { const x = []; for (let i = 0; i < S.length; i++) if (key(i) === k && h.Has[i]) x.push(i); if (x.length === 0) return null; const y = x.filter(i => prevIdx(h, i) >= 0), e = x[x.length - 1]; return { v: gTotal(h, e), inc: y.length > 0 ? sum(y, i => h.Inc[i]) : null, new: sum(y, i => h.New[i]) }; });
  const rows = []; for (const a of ST.albums.filter(a => a.mergedInto == null && !a.hidden)) { const h = getLedger(a.id); if (lastIdx(h) < 0) continue; rows.push({ id: a.id, name: a.name, titles: a.titles, n: h.Items.length - h.Gone, v: gTotal(h, lastIdx(h)), cells: cells(h) }); }
  return { cols: keys.map(k => names.get(k)), rows, sum: cells(getLedger("")) };
}
const hasThumb = h => h.length > 0 && ST.thumbs.has(h);
function risks(g, s) {
  const r = [], i = g.S.findIndex(x => x.id === s.id), miss = J.SA(s.info, "missing"), listed = J.L(s.info, "listed"), got = J.L(s.info, "got");
  if (miss.length > 0) r.push(TrT("빠진 zip 이 있습니다: ") + miss.join(", "));
  if (listed > 0 && listed > got) r.push(TrT("구글 목록에는 파일이 ") + N0(listed) + TrT("개인데 ") + N0(got) + TrT("개만 읽었습니다."));
  if (i >= 0) { let nx = -1; for (let j = i + 1; j < g.S.length; j++) if (g.Has[j]) { nx = j; break; } if (nx >= 0 && g.Has[i] && g.Late[nx] > Math.max(5, Math.trunc(g.Photos[nx] / 50))) r.push(TrT("다음 수집(") + ord(nx) + TrT(")에서 ") + N0(g.Late[nx]) + TrT("장이 처음 보였습니다. 이 수집에 zip 이 빠졌던 것 같습니다. 빠진 zip 을 받아 다시 수집하면 채워집니다.")); }
  return r;
}
function stateJson() {
  const albums = [], hist = [], g = getLedger("");
  for (const a of ST.albums) { const h = a.mergedInto == null ? getLedger(a.id) : null, has = h != null && lastIdx(h) >= 0; albums.push({ id: a.id, name: a.name, titles: a.titles, hidden: a.hidden, kind: a.kind, mergedInto: a.mergedInto, suggest: a.suggest, rate: a.suggestRate, n: has ? h.Items.length - h.Gone : null, v: has ? gTotal(h, lastIdx(h)) : null }); }
  for (let i = 0; i < ST.snaps.length; i++) { const s = ST.snaps[i], vis = s.albums.filter(a => { const r = resolveA(a.id); return r && !r.hidden; }); hist.push({ id: s.id, label: s.label, note: s.note, time: snapTime(s), stamp: s.stamp, state: s.sourceState, folder: s.folder, size: s.sourceSize, files: s.sourceCount, info: s.info, warnings: s.warnings, old: false, albums: vis.length, photos: sum(vis, a => a.photos.length), google: sum(vis, a => sum(a.photos, p => p.v)), inc: g.Has[i] && prevIdx(g, i) >= 0 ? g.Inc[i] : null, new: g.New[i], late: g.Late[i], total: g.Has[i] ? gTotal(g, i) : null, ord: i + 1, risk: risks(g, s) }); }
  const ls = ST.settings.lang || "";
  return { web: true, ver: WEB_VER, build: WEB_BUILD, product: WEB_PRODUCT[WEB_LANG], owner: WEB_OWNER, copyright: "Copyright \u00a9 2026 " + WEB_OWNER + " \u00b7 GNU AGPL v3", home: WEB_HOME, lang: WEB_LANG, langSet: ls.length === 0 ? "auto" : ls, exe: "", rev: ST.rev, albums, history: hist, gone: ST.gone.map(s => ({ id: s.id, label: s.label, date: s.date })), settings: ST.settings, root: WEB_ROOT[WEB_LANG], movedFrom: null, warning: ST.warning,
    months: [...new Set(ST.snaps.map(s => ym(snapTime(s))))].sort((a, b) => cmpS(b, a)), oldN: 0, oldReady: 0, noThumb: g.Items.filter(x => !hasThumb(x.H)).length, vidFail: Object.keys(ST.thumbFail).length };
}

// ───────── 수집 비교 · 수집별 표 · 순위 (Compare.cs)
let CmpA = 0, CmpB = 0;
function compareRows(g, a, b) {
  let R = 0; for (let i = a + 1; i <= b; i++) if (g.Has[i]) R += g.Inc[i] - g.IncNew[i]; const r = [];
  for (const x of g.Items) {
    if (x.First < 0 || x.First > b || x.Last < a) continue;
    const ta = itTotal(x, a), tb = itTotal(x, b), c = { It: x, A: null, AState: "", BState: "", B: tb, D: tb - ta, Pct: null, Exp: 0, Ex: 0, Ratio: 0, New: false, Late: false, Gone: false, Again: false, Flat: false };
    if (x.First <= a) { c.A = ta; if (!x.O[a]) c.AState = "이 수집에 없음"; } else if (x.NewAt > a && x.NewAt <= b) { c.A = 0; c.AState = "올리기 전"; c.New = true; } else { c.A = null; c.AState = "그때 안 보임"; c.Late = true; }
    if (!x.O[b]) { const ah = g.AlbumHas.get(x.Album), there = !!(ah && ah[b]); c.Gone = there; c.BState = there ? "빠짐" : "수집 안 됨"; }
    for (let i = a + 1; i <= b; i++) if (x.ReAt === i) c.Again = true;
    if (c.A != null && c.A > 0) c.Pct = c.D * 100 / c.A;
    let num = 0, den = 0; for (let j = 0; j <= a; j++) if (g.Has[j] && prevIdx(g, j) >= 0 && x.D[j] >= 0 && j !== x.NewAt && j !== x.ReAt) { num += x.D[j]; den += g.Inc[j] - g.IncNew[j]; }
    const share = den > 0 ? num / den * R : 0; let nb = 0; for (let i = a + 1; i <= b; i++) if (x.F[i] >= 0) nb += x.F[i];
    c.Exp = Math.max(share, nb); c.Ex = c.D - c.Exp; c.Ratio = c.D / Math.max(1, c.Exp); c.Flat = !c.New && !c.Late && !c.Gone && c.D === 0 && x.O[b];
    c.Surge = !c.New && !c.Late && c.D > 0 && c.Ex >= 5 && c.Ratio >= 2; r.push(c);
  }
  return r;
}
function pickCmp(rows, list) {
  const top = c => c.It.O[CmpB] && c.It.Rk[CmpB] > 0 && c.It.Rk[CmpB] <= 50;
  switch (list) {
    case "surge": return rows.filter(c => !c.New && !c.Late && c.D > 0 && c.Ex >= 3).sort(by(desc(c => c.Ex), desc(c => c.D)));
    case "pct": return rows.filter(c => c.A != null && c.A >= 10 && c.D > 0).sort(by(desc(c => c.Pct), desc(c => c.D)));
    case "new": return rows.filter(c => c.New).sort(desc(c => c.B)); case "late": return rows.filter(c => c.Late).sort(desc(c => c.B)); case "gone": return rows.filter(c => c.Gone).sort(desc(c => c.B)); case "flat": return rows.filter(c => c.Flat).sort(desc(c => c.B));
    case "all": return rows.slice().sort(by(desc(c => c.B), desc(c => c.D)));
    case "rank": return rows.filter(top).sort(by(asc(c => c.It.Rk[CmpB]), (x, y) => cmpS(x.It.N, y.It.N)));
    default: return rows.filter(c => c.D > 0).sort(by(desc(c => c.D), desc(c => c.B)));
  }
}
const findS = (g, id, def) => { const i = g.S.findIndex(s => s.id === id); return i >= 0 && g.Has[i] ? i : def; };
function rangeAB(g, aId, bId) { const has = []; for (let i = 0; i < g.S.length; i++) if (g.Has[i]) has.push(i); if (has.length < 2) return [-1, -1]; let b = findS(g, bId, has[has.length - 1]), a = findS(g, aId, -1); if (b === has[0]) b = has[1]; if (a < 0 || a >= b) a = prevIdx(g, b); return [a, b]; }
const snapJson = (g, i) => ({ id: g.S[i].id, ord: i + 1, label: g.S[i].label, t: g.Time[i] });
function cmpJson(g, c, b) {
  const x = c.It, sp = []; for (let i = 0; i <= b; i++) if (x.O[i]) sp.push(itTotal(x, i)); const ra = rankAt(x, CmpA), rb = rankAt(x, b);
  return { ra, rb, rc: ra != null && rb != null ? ra - rb : null, k: x.K, n: x.N, t: x.T, c: x.C, y: x.Y, h: x.H, u: x.U, a: x.Album, va: c.A, vas: TrT(c.AState), vb: c.B, vbs: TrT(c.BState), d: c.D, pct: c.Pct != null ? rnd(c.Pct, 1) : null, exp: rnd(c.Exp, 1), ex: rnd(c.Ex, 1), x: rnd(c.Ratio, 1), nw: c.New, late: c.Late, gone: c.Gone, re: c.Again, sg: c.Surge, s: sp, v: c.B, p: c.D };
}
function compare(aId, bId, album, list, q, off, lim) {
  const g = getLedger(album), [a, b] = rangeAB(g, aId, bId), snaps = []; for (let i = 0; i < g.S.length; i++) if (g.Has[i]) snaps.push(snapJson(g, i));
  if (a < 0) return { empty: true, snaps }; ensureRanks(g); CmpA = a; CmpB = b;
  const rows = compareRows(g, a, b), ta = gTotal(g, a), tb = gTotal(g, b), in50 = (x, i) => x.O[i] && x.Rk[i] > 0 && x.Rk[i] <= 50;
  const outTop = rows.filter(c => in50(c.It, a) && !(c.It.O[b] && c.It.Rk[b] <= 50)).sort(asc(c => c.It.Rk[a])).map(c => ({ n: c.It.N, h: c.It.H, ra: c.It.Rk[a], rb: rankAt(c.It, b), vb: c.B })), hr = Math.max(1 / 60, (g.Time[b] - g.Time[a]) / 3600);
  let L = pickCmp(rows, list); if (q) { const k = norm(q); L = L.filter(c => norm(c.It.N).includes(k)); }
  let eng = 0; for (let i = a + 1; i <= b; i++) eng += g.Eng[i]; const mu = rows.filter(c => c.It.O[b] && !c.New && !c.Late && c.It.O[a]).map(c => c.D);
  return { a: snapJson(g, a), b: snapJson(g, b), snaps, ta, tb, d: tb - ta, pct: ta > 0 ? rnd((tb - ta) * 100 / ta, 2) : null, hours: rnd(hr, 2), eng: rnd(eng), rawA: g.Raw[a], rawB: g.Raw[b], na: g.Photos[a], nb: g.Photos[b], up: rows.filter(c => c.D > 0 && !c.New).length, seen: rows.filter(c => c.It.O[b]).length, newN: rows.filter(c => c.New).length, lateN: rows.filter(c => c.Late).length, goneN: rows.filter(c => c.Gone).length, flatN: rows.filter(c => c.Flat).length,
    surgeN: rows.filter(c => c.Surge).length, rankN: rows.filter(c => in50(c.It, b)).length, rankIn: rows.filter(c => in50(c.It, b) && !(c.It.O[a] && c.It.Rk[a] <= 50)).length, rankOut: outTop, surgeL: rows.filter(c => !c.New && !c.Late && c.D > 0 && c.Ex >= 3).length, pctN: rows.filter(c => c.A != null && c.A >= 10 && c.D > 0).length, reN: rows.filter(c => c.Again).length,
    minUp: mu.length ? Math.min(...mu) : 0, list, total: L.length, rows: L.slice(off, off + lim).map(c => cmpJson(g, c, b)) };
}
function mKey(g, sort, last, prev) {
  if (sort === "n" || sort === "t" || sort === "c") return null;
  if (sort === "dl") return x => prev >= 0 && x.O[last] && (x.First <= prev || x.NewAt === last) ? itTotal(x, last) - itTotal(x, prev) : -1;
  if (sort === "dt") return x => itTotal(x, last) - (x.NewAt >= 0 ? 0 : x.Base);
  if (sort && sort.startsWith("v:")) { const i = parseInt(sort.slice(2), 10); if (i >= 0 && i < g.S.length) return x => x.O[i] ? itTotal(x, i) : -1; }
  return x => itTotal(x, last);
}
function mRows(g, q, sort, up) {
  const last = lastIdx(g), prev = last < 0 ? -1 : prevIdx(g, last); let r = g.Items; if (q) { const k = norm(q); r = r.filter(x => norm(x.N).includes(k)); } r = r.slice();
  const f = mKey(g, sort, last, prev), tl = new Map(r.map(x => [x, itTotal(x, Math.max(0, last))])), tail = [desc(x => tl.get(x)), (a, b) => cmpS(a.N, b.N)]; let o;
  if (sort === "n") o = [up ? (a, b) => cmpS(a.N, b.N) : (a, b) => cmpS(b.N, a.N)]; else if (sort === "t") o = [up ? asc(x => x.T) : desc(x => x.T)]; else if (sort === "c") o = [up ? asc(x => x.C) : desc(x => x.C)];
  else { const fv = new Map(r.map(x => [x, f(x)])); o = [asc(x => fv.get(x) < 0 ? 1 : 0), up ? asc(x => fv.get(x)) : desc(x => fv.get(x))]; }
  return r.sort(by(...o, ...tail));
}
function matrix(album, q, sort, up, off, lim) {
  const g = getLedger(album), last = lastIdx(g); if (last < 0) return { empty: true }; const prev = prevIdx(g, last); ensureRanks(g);
  const cols = []; for (let i = 0; i < g.S.length; i++) if (g.Has[i]) cols.push(i); const r = mRows(g, q, sort, up), dl = mKey(g, "dl", last, prev), rows = [];
  for (const x of r.slice(off, off + lim)) {
    const v = [], d = [], st = [];
    for (const i of cols) { v.push(x.O[i] ? itTotal(x, i) : null); d.push(x.O[i] && x.D[i] >= 0 && i !== x.First ? x.D[i] : x.O[i] && i === x.NewAt ? x.D[i] : null); st.push(x.O[i] ? judge(x, i) : i < x.First ? (x.NewAt > i ? "올리기 전" : "안 보임") : "이번에 없음"); }
    const l = dl(x); rows.push({ rk: cols.map(i => rankAt(x, i)), k: x.K, n: x.N, t: x.T, c: x.C, y: x.Y, h: x.H, u: x.U, a: x.Album, vals: v, ds: d, st, stx: st.map(TrT), dl: l < 0 ? null : l, dt: itTotal(x, last) - (x.NewAt >= 0 ? 0 : x.Base), v: itTotal(x, last) });
  }
  return { cols: cols.map(i => ({ id: g.S[i].id, ord: i + 1, label: g.S[i].label, t: g.Time[i], raw: g.Raw[i], total: gTotal(g, i), n: g.Photos[i], inc: prevIdx(g, i) >= 0 ? g.Inc[i] : null })), total: r.length, rows };
}
function rankApi(album, top) {
  const g = getLedger(album); if (lastIdx(g) < 0) return { empty: true }; ensureRanks(g); const last = lastIdx(g), cols = []; for (let i = 0; i < g.S.length; i++) if (g.Has[i]) cols.push(i);
  const pick = g.Items.filter(x => cols.some(i => x.O[i] && x.Rk[i] > 0 && x.Rk[i] <= top)).sort(by(asc(x => x.O[last] && x.Rk[last] > 0 ? x.Rk[last] : 2147483647), (a, b) => cmpS(a.N, b.N)));
  return { top, cols: cols.map(i => ({ id: g.S[i].id, ord: i + 1, label: g.S[i].label, t: g.Time[i], total: gTotal(g, i) })), rows: pick.map(x => ({ k: x.K, n: x.N, t: x.T, c: x.C, y: x.Y, h: x.H, u: x.U, a: x.Album, v: itTotal(x, last), p: 0, rk: cols.map(i => rankAt(x, i)), vals: cols.map(i => x.O[i] ? itTotal(x, i) : null) })) };
}
function stayApi(album, top) {
  const g = getLedger(album); if (lastIdx(g) < 0) return { empty: true }; ensureRanks(g); const last = lastIdx(g), cols = []; for (let i = 0; i < g.S.length; i++) if (g.Has[i]) cols.push(i); const n = cols.length;
  const row = x => ({ k: x.K, n: x.N, t: x.T, c: x.C, y: x.Y, h: x.H, u: x.U, a: x.Album, v: itTotal(x, last), rk: rankAt(x, last) });
  const run = (x, ok) => { let cnt = 0, best = 0, bs = -1, be = -1, cur = 0, cs = -1; for (let j = 0; j < n; j++) { if (ok(cols[j])) { cnt++; if (cur === 0) cs = j; cur++; if (cur >= best) { best = cur; bs = cs; be = j; } } else cur = 0; } return [cnt, best, bs, be, cur > 0 && cur === best ? 1 : 0]; };
  const days = (a, b) => a < 0 || b < 0 ? 0 : rnd((g.Time[cols[b]] - g.Time[cols[a]]) / 86400, 1);
  const mk = (x, ok) => { const r = run(x, ok); if (r[0] === 0) return null; const d = row(x), rk = cols.filter(i => x.O[i] && x.Rk[i] > 0).map(i => x.Rk[i]); d.cnt = r[0]; d.run = r[1]; d.from = r[2] + 1 > 0 ? cols[r[2]] + 1 : null; d.to = cols[r[3]] + 1; d.days = days(r[2], r[3]); d.now = r[4] === 1; d.best = rk.length ? Math.min(...rk) : 0; return d; };
  const stay = g.Items.map(x => mk(x, i => x.O[i] && x.Rk[i] > 0 && x.Rk[i] <= top)).filter(d => d).sort(by(desc(d => d.cnt), desc(d => d.run), asc(d => d.best), desc(d => d.v))).slice(0, 30);
  const first = g.Items.map(x => mk(x, i => x.O[i] && x.Rk[i] === 1)).filter(d => d).sort(by(desc(d => d.cnt), desc(d => d.run), desc(d => d.v))).slice(0, 30);
  let steady = [], loved = []; const now = g.Time[last];
  for (const x of g.Items) {
    let poss = 0, hit = 0, sm = 0, min = Number.MAX_SAFE_INTEGER, recent = 0;
    for (let j = 1; j < n; j++) { const i = cols[j], pv = cols[j - 1]; if (!x.O[i] || !x.O[pv] || x.D[i] < 0) continue; poss++; if (x.D[i] > 0) { hit++; sm += x.D[i]; min = Math.min(min, x.D[i]); } if (j >= n - 3) recent += Math.max(0, x.D[i]); }
    if (poss >= 2 && hit >= 2) { const d = row(x); d.hit = hit; d.poss = poss; d.sum = sm; d.min = hit === poss ? min : 0; d.all = hit === poss; steady.push(d); }
    const up = x.C > 0 ? x.C : x.T; if (up > 0 && recent >= 3 && poss >= 1) { const d = row(x); d.age = rnd((now - up) / 86400, 0); d.recent = recent; d.up = up; loved.push(d); }
  }
  steady = steady.sort(by(desc(d => d.all ? 1 : 0), desc(d => d.hit), desc(d => d.min), desc(d => d.sum))).slice(0, 30); loved = loved.sort(by(desc(d => d.age), desc(d => d.recent))).slice(0, 30);
  return { top, n, span: days(0, n - 1), stay, first, steady, loved };
}
const fmtSigned = v => v > 0 ? "+" + N0(v).replace(/,/g, "") : v < 0 ? "-" + N0(-v).replace(/,/g, "") : "0";
function checkApi() {
  const g = getLedger(""), it = [], sm = [], last = lastIdx(g), add = (lv, name, msg) => it.push({ lv, name, msg });
  if (last < 0) { add("info", TrT("자료"), TrT("아직 수집한 자료가 없습니다.")); return { items: it, summary: sm }; }
  const items = sum(g.Items, x => itTotal(x, last)), okSum = items === gTotal(g, last);
  add(okSum ? "ok" : "bad", TrT("사진별 합계 = 전체 누적"), okSum ? TrT("사진 ") + N0(g.Items.length) + TrT("장의 누적을 더한 값과 전체 누적이 같습니다 (") + N0(items) + TrT("회).") : TrT("다릅니다: 사진별 ") + N0(items) + TrT(" / 전체 ") + N0(gTotal(g, last)));
  const diff = gTotal(g, last) - g.Raw[last], dv = x => itTotal(x, last) - (x.O[last] ? x.Raw[last] : 0), ex = g.Items.filter(x => dv(x) !== 0).sort(desc(x => Math.abs(dv(x))));
  add(diff >= 0 ? "ok" : "warn", TrT("장부 누적 − 마지막 구글 값 합계"), diff === 0 ? TrT("같습니다.") : (diff > 0 ? "+" : "") + N0(diff) + TrT("회. 다시 올렸거나(주소가 바뀜) 앨범에서 빠진 사진의 예전 조회입니다: ") + ex.slice(0, 5).map(x => x.N + "(" + fmtSigned(dv(x)) + ")").join(", ") + (ex.length > 5 ? TrT(" 외 ") + (ex.length - 5) + TrT("장") : ""));
  const dec = sum(g.Dec); add(dec === 0 ? "ok" : "warn", TrT("구글 값이 줄어든 사진"), dec === 0 ? TrT("없습니다. (조회수는 늘기만 해야 합니다)") : dec + TrT("건 있습니다. 줄어든 만큼은 0으로 처리했습니다."));
  const noC = g.Items.filter(x => x.NewAt >= 0 && x.C === 0).length; add(noC === 0 ? "ok" : "warn", TrT("새로 올림 판정의 근거"), noC === 0 ? TrT("새로 올림으로 센 ") + N0(g.Items.filter(x => x.NewAt >= 0).length) + TrT("장 모두 구글의 올린 시각이 있습니다.") : noC + TrT("장은 올린 시각이 없어 찍은 시각으로 짐작했습니다."));
  for (let i = 0; i <= last; i++) {
    if (!g.Has[i]) continue; const p = prevIdx(g, i);
    if (p >= 0 && g.Late[i] > Math.max(5, Math.trunc(g.Photos[i] / 50))) add("warn", ord(i) + TrT(" 처음 보인 사진"), N0(g.Late[i]) + TrT("장이 ") + ord(i) + TrT("에서 처음 보였는데 올린 시각은 그 전입니다. ") + ord(p) + TrT(" 수집에 zip 이 빠졌던 것으로 보입니다. 이 사진들은 ") + ord(i) + TrT(" 값으로 채워, 늘어난 조회로 세지 않았습니다."));
    if (p >= 0 && g.Photos[i] < g.Photos[p] * 0.98 - 2) add("warn", ord(i) + TrT(" 사진 수"), ord(p) + TrT("보다 ") + N0(g.Photos[p] - g.Photos[i]) + TrT("장 적습니다. zip 이 빠졌거나 앨범에서 사진을 뺐을 수 있습니다."));
    const s = g.S[i]; sm.push({ ord: i + 1, id: s.id, label: s.label, t: g.Time[i], n: g.Photos[i], raw: g.Raw[i], total: gTotal(g, i), inc: p >= 0 ? g.Inc[i] : null, pct: p >= 0 && gTotal(g, p) > 0 ? rnd(g.Inc[i] * 100 / gTotal(g, p), 2) : null, hours: p >= 0 ? rnd((g.Time[i] - g.Time[p]) / 3600, 2) : null, new: g.New[i], late: g.Late[i], dec: g.Dec[i], listed: J.L(s.info, "listed"), got: J.L(s.info, "got"), missing: J.SA(s.info, "missing").length, warn: s.warnings.length });
  }
  const noThumb = g.Items.filter(x => !hasThumb(x.H)).length; add(noThumb === 0 ? "ok" : "info", TrT("썸네일"), noThumb === 0 ? TrT("모든 사진에 썸네일이 있습니다.") : N0(noThumb) + TrT("장은 썸네일이 없습니다."));
  return { time: nowUnix(), items: it, summary: sm, bad: it.filter(o => o.lv === "bad").length, warn: it.filter(o => o.lv === "warn").length };
}

// ───────── CSV (윈도우 판과 같은 머리글 — 한국어 고정)
function csvLine(...f) { return f.map(o => { let s = o == null ? "" : String(o); if (typeof o === "string" && s.length > 0 && "=+-@".includes(s[0])) s = "'" + s; return /[,"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(",") + "\r\n"; }
function exportAlbums(unit) { const t = albumTable(unit), h = ["앨범", "사진 수"]; for (const c of t.cols) { h.push(c + " 누적"); h.push(c + " 늘어난 조회"); } let sb = csvLine(...h); for (const a of t.rows) { const r = [a.name, a.n]; for (const c of a.cells) { r.push(c ? c.v : null); r.push(c ? c.inc : null); } sb += csvLine(...r); } return sb; }
function exportPhotos(pid, album, q, sort) {
  const g = getLedger(album), p = makePeriod(g, pid), h = ["순위", "사진", "앨범", "찍은 날짜", "올린 날짜", p.Name + " 조회수", "골라 본 조회(추정)", "누적 조회수"]; for (let i = 0; i < g.S.length; i++) if (g.Has[i]) h.push(g.S[i].label + " 누적"); h.push("구글포토 주소", "좋아요", "댓글"); let sb = csvLine(...h), n = 0;
  for (const x of pickItems(g, p, q, sort)) { const r = [++n, x.N, [...x.Albums].map(a => findA(a).name).join(" / "), dayStr(x.T) || dayStr(1), x.C > 0 ? dayStr(x.C) : "", itSum(x, p.Idx), rnd(itEng(x, p.Idx)), itTotal(x, g.S.length - 1)]; for (let i = 0; i < g.S.length; i++) if (g.Has[i]) r.push(x.NewAt > i ? null : itTotal(x, i)); r.push(x.U, x.RAt < 0 ? null : likesOf(x), x.RAt < 0 ? null : cmtsOf(x)); sb += csvLine(...r); }
  return sb;
}
function exportCompare(aId, bId, album) {
  const g = getLedger(album), [a, b] = rangeAB(g, aId, bId); if (a < 0) throw new UserError(TrT("비교하려면 수집이 둘 이상 있어야 합니다.")); ensureRanks(g); CmpA = a; CmpB = b;
  const rows = compareRows(g, a, b), rk = l => new Map(l.map((c, i) => [c, i + 1])), rs = rk(pickCmp(rows, "surge")), ru = rk(pickCmp(rows, "up")), rp = rk(pickCmp(rows, "pct"));
  let sb = csvLine("기준(as-is)", ord(a) + " " + g.S[a].label, dayStr(g.Time[a]), "비교(to-be)", ord(b) + " " + g.S[b].label, dayStr(g.Time[b]));
  sb += csvLine("증가 순위", "급상승 순위", "증감률 순위", "사진", "앨범", "찍은 날", "올린 날", "as-is 누적", "to-be 누적", "증감", "증감률(%)", "평소대로면(예상)", "예상보다 더", "배수", "상태", "as-is 누적 순위", "to-be 누적 순위", "순위 변화(+ 오름)", "구글포토 주소");
  for (const c of pickCmp(rows, "all").sort(by(desc(c => c.D), desc(c => c.B)))) { const st = c.New ? "새로 올림" : c.Late ? "처음 보임(기준값)" : c.Gone ? "빠짐" : c.Again ? "다시 올림" : c.Surge ? "급상승" : c.D > 0 ? "증가" : "변동 없음", ra = rankAt(c.It, a), rb = rankAt(c.It, b); sb += csvLine(ru.get(c) || null, rs.get(c) || null, rp.get(c) || null, c.It.N, findA(c.It.Album).name, dayStr(c.It.T), dayStr(c.It.C), c.A, c.B, c.D, c.Pct != null ? rnd(c.Pct, 1) : null, rnd(c.Exp, 1), rnd(c.Ex, 1), rnd(c.Ratio, 2), st, ra, rb, ra != null && rb != null ? ra - rb : null, c.It.U); }
  return sb;
}
function exportMatrix(album, q, sort, up) {
  const g = getLedger(album), last = lastIdx(g); if (last < 0) return ""; const prev = prevIdx(g, last), cols = []; for (let i = 0; i < g.S.length; i++) if (g.Has[i]) cols.push(i);
  const h = ["순위", "사진", "앨범", "찍은 날", "올린 날"]; for (const i of cols) h.push(ord(i) + " " + g.S[i].label); h.push("마지막 증감", "처음 수집 이후 증감", "구글포토 주소"); let sb = csvLine(...h), n = 0;
  for (const x of mRows(g, q, sort, up)) { const r = [++n, x.N, findA(x.Album).name, dayStr(x.T), dayStr(x.C)]; for (const i of cols) r.push(x.O[i] ? itTotal(x, i) : null); const hp = prev >= 0 && x.O[last] && (x.First <= prev || x.NewAt === last); r.push(hp ? itTotal(x, last) - itTotal(x, prev) : null); r.push(itTotal(x, last) - (x.NewAt >= 0 ? 0 : x.Base)); r.push(x.U); sb += csvLine(...r); }
  return sb;
}
