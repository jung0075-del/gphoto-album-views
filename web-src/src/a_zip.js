// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 jung0075-del — https://github.com/jung0075-del/gphoto-album-views
// ── 웹 판 엔진 1/3: 작은 도구 · zip 읽기 (윈도우 판 ZipRead.cs 를 옮김)
"use strict";
const TDu = new TextDecoder("utf-8"), TDs = new TextDecoder("utf-8", { fatal: true }), TEu = new TextEncoder();
class UserError extends Error { }
class Cancelled extends Error { }
// 프로그램 안 글 번역 (윈도우 판 Tr.T 와 같은 표: i18n/server_tr.json) — WEB_TR, WEB_LANG 은 빌드가 넣음
const TrT = s => { if (!s || WEB_LANG === "ko") return s; const v = WEB_TR[s]; return v ? v[WEB_LANG === "en" ? 0 : WEB_LANG === "ja" ? 1 : 2] : s; };
const N0 = n => Number(n).toLocaleString("en-US");
const pad2 = n => String(n).padStart(2, "0");
const nowUnix = () => Math.floor(Date.now() / 1000);
const dOf = t => { const d = new Date(t * 1000); return isNaN(d) ? new Date(0) : d; };
const ym = t => { const d = dOf(t); return d.getFullYear() + "-" + pad2(d.getMonth() + 1); };
const ymd = t => { const d = dOf(t); return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()); };
const dayStr = t => { if (!(t > 0)) return ""; const d = dOf(t); return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes()); };
// .NET Math.Round 와 같은 은행원 반올림
function rnd(v, d) { const m = Math.pow(10, d || 0), x = v * m, f = Math.floor(x), r = x - f; let q; if (Math.abs(r - 0.5) < 1e-9) q = (f % 2 === 0) ? f : f + 1; else q = Math.round(x); return q / m; }
const cmpS = (a, b) => a < b ? -1 : a > b ? 1 : 0;           // StringComparer.Ordinal
const cmpI = (a, b) => cmpS(a.toLowerCase(), b.toLowerCase()); // OrdinalIgnoreCase (근사)
function by(...fs) { return (a, b) => { for (const f of fs) { const r = f(a, b); if (r) return r; } return 0; }; }
const asc = k => (a, b) => { const x = k(a), y = k(b); return x < y ? -1 : x > y ? 1 : 0; };
const desc = k => (a, b) => { const x = k(a), y = k(b); return x > y ? -1 : x < y ? 1 : 0; };
const sum = (l, f) => { let t = 0; for (const x of l) t += f ? f(x) : x; return t; };
function median(v) { const a = v.slice().sort((x, y) => x - y); return a.length === 0 ? 0 : a.length % 2 === 1 ? a[a.length >> 1] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2; }
function sizeStr(b) { if (b >= 2 ** 30) return (b / 2 ** 30).toFixed(2) + "GB"; if (b >= 2 ** 20) return (b / 2 ** 20).toFixed(1) + "MB"; if (b >= 1024) return (b / 1024).toFixed(1) + "KB"; return b + "B"; }

// SHA-1 앞 10바이트(20글자) — 윈도우 판 U.Sha 와 같은 값이어야 썸네일·id 가 맞음
function sha10(s) {
  const m = TEu.encode(s), l = m.length, n = ((l + 8) >> 6) + 1, w = new Uint32Array(n * 16);
  for (let i = 0; i < l; i++) w[i >> 2] |= m[i] << (24 - (i % 4) * 8);
  w[l >> 2] |= 0x80 << (24 - (l % 4) * 8); w[n * 16 - 1] = l * 8; w[n * 16 - 2] = Math.floor(l / 536870912);
  let h0 = 0x67452301, h1 = 0xEFCDAB89, h2 = 0x98BADCFE, h3 = 0x10325476, h4 = 0xC3D2E1F0; const x = new Uint32Array(80);
  for (let i = 0; i < n; i++) {
    for (let t = 0; t < 16; t++) x[t] = w[i * 16 + t];
    for (let t = 16; t < 80; t++) { const v = x[t - 3] ^ x[t - 8] ^ x[t - 14] ^ x[t - 16]; x[t] = (v << 1) | (v >>> 31); }
    let a = h0, b = h1, c = h2, d = h3, e = h4;
    for (let t = 0; t < 80; t++) {
      let f, k; if (t < 20) { f = (b & c) | (~b & d); k = 0x5A827999; } else if (t < 40) { f = b ^ c ^ d; k = 0x6ED9EBA1; } else if (t < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDC; } else { f = b ^ c ^ d; k = 0xCA62C1D6; }
      const tmp = (((a << 5) | (a >>> 27)) + f + e + k + x[t]) | 0; e = d; d = c; c = (b << 30) | (b >>> 2); b = a; a = tmp;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
  }
  const hx = v => (v >>> 0).toString(16).padStart(8, "0"); return (hx(h0) + hx(h1) + hx(h2)).slice(0, 20);
}
const CRCT = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRCT[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

// 작은 파일용 deflate 풀기 (JSON 은 몇 KB — 스트림을 만드는 것보다 빠름)
const LBASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LEXT = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DBASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DEXT = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
function huff(lens) { const cnt = new Uint16Array(16), off = new Uint16Array(16), sym = new Uint16Array(lens.length); for (let i = 0; i < lens.length; i++) cnt[lens[i]]++; cnt[0] = 0; for (let i = 1; i < 16; i++) off[i] = off[i - 1] + cnt[i - 1]; for (let i = 0; i < lens.length; i++) if (lens[i]) sym[off[lens[i]]++] = i; return { cnt, sym }; }
let FIXL, FIXD;
function inflateRaw(src, outLen) {
  const out = new Uint8Array(outLen); let ip = 0, bb = 0, bn = 0, op = 0;
  const bits = n => { while (bn < n) { if (ip >= src.length) throw new Error("deflate"); bb |= src[ip++] << bn; bn += 8; } const v = bb & ((1 << n) - 1); bb >>>= n; bn -= n; return v; };
  const dec = h => { let code = 0, first = 0, index = 0; for (let len = 1; len < 16; len++) { code |= bits(1); const c = h.cnt[len]; if (code - c < first) return h.sym[index + (code - first)]; index += c; first += c; first <<= 1; code <<= 1; } throw new Error("deflate"); };
  for (; ;) {
    const last = bits(1), type = bits(2);
    if (type === 0) { bb = 0; bn = 0; const len = src[ip] | (src[ip + 1] << 8); ip += 4; if (op + len > outLen || ip + len > src.length) throw new Error("deflate"); out.set(src.subarray(ip, ip + len), op); ip += len; op += len; }
    else {
      let hl, hd;
      if (type === 1) { if (!FIXL) { const l = new Uint8Array(288); l.fill(8, 0, 144); l.fill(9, 144, 256); l.fill(7, 256, 280); l.fill(8, 280, 288); FIXL = huff(l); FIXD = huff(new Uint8Array(30).fill(5)); } hl = FIXL; hd = FIXD; }
      else if (type === 2) {
        const nlen = bits(5) + 257, ndist = bits(5) + 1, ncode = bits(4) + 4, ord = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15], cl = new Uint8Array(19);
        for (let i = 0; i < ncode; i++) cl[ord[i]] = bits(3); const hc = huff(cl), lens = new Uint8Array(nlen + ndist); let i = 0;
        while (i < nlen + ndist) { let s = dec(hc); if (s < 16) lens[i++] = s; else { let rep, v = 0; if (s === 16) { if (i === 0) throw new Error("deflate"); v = lens[i - 1]; rep = 3 + bits(2); } else if (s === 17) rep = 3 + bits(3); else rep = 11 + bits(7); if (i + rep > nlen + ndist) throw new Error("deflate"); while (rep--) lens[i++] = v; } }
        hl = huff(lens.subarray(0, nlen)); hd = huff(lens.subarray(nlen));
      } else throw new Error("deflate");
      for (; ;) {
        const s = dec(hl);
        if (s < 256) { if (op >= outLen) throw new Error("deflate"); out[op++] = s; }
        else if (s === 256) break;
        else { const k = s - 257; if (k >= 29) throw new Error("deflate"); let len = LBASE[k] + bits(LEXT[k]); const ds = dec(hd); if (ds >= 30) throw new Error("deflate"); const dist = DBASE[ds] + bits(DEXT[ds]); if (dist > op || op + len > outLen) throw new Error("deflate"); let p = op - dist; while (len--) out[op++] = out[p++]; }
      }
    }
    if (last) break;
  }
  if (op !== outLen) throw new Error("deflate"); return out;
}

async function rdFile(file, off, len) { return new Uint8Array(await file.slice(off, off + len).arrayBuffer()); }
const u16 = (b, o) => b[o] | (b[o + 1] << 8), u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0, u64 = (b, o) => u32(b, o) + u32(b, o + 4) * 4294967296;
function zname(b, o, n, utf) { const s = b.subarray(o, o + n); try { return TDs.decode(s); } catch (e) { if (!utf) try { return new TextDecoder("euc-kr").decode(s); } catch (e2) { } return TDu.decode(s); } }

/** zip 의 목차만 읽습니다. 압축은 풀지 않습니다. → [{path,name,dir,size,csize,off,method,crc,enc,file}] */
async function zipIndex(file) {
  const tail = Math.min(file.size, 65557 + 64); if (tail < 22) throw new Error(TrT("zip 파일이 아니거나 비어 있습니다"));
  const t = await rdFile(file, file.size - tail, tail); let e = -1;
  for (let i = tail - 22; i >= 0; i--) if (t[i] === 0x50 && t[i + 1] === 0x4b && t[i + 2] === 5 && t[i + 3] === 6 && i + 22 + u16(t, i + 20) <= tail) { e = i; break; }
  if (e < 0) throw new Error(TrT("zip 이 덜 받아졌거나 손상되었습니다 (끝부분이 없음)"));
  let count = u16(t, e + 10), size = u32(t, e + 12), off = u32(t, e + 16);
  if (count === 0xFFFF || size === 0xFFFFFFFF || off === 0xFFFFFFFF) {
    const l = e - 20;
    if (l >= 0 && u32(t, l) === 0x07064b50) { const z = u64(t, l + 8), zb = await rdFile(file, z, 56); if (zb.length < 56 || u32(zb, 0) !== 0x06064b50) throw new Error(TrT("ZIP64 정보가 손상되었습니다")); count = u64(zb, 32); size = u64(zb, 40); off = u64(zb, 48); }
  }
  if (off < 0 || size < 0 || size > 2 ** 30 || off + size > file.size) throw new Error(TrT("zip 이 덜 받아졌거나 손상되었습니다"));
  const c = await rdFile(file, off, size), r = []; let p = 0;
  for (let k = 0; k < count; k++) {
    if (p + 46 > c.length || u32(c, p) !== 0x02014b50) throw new Error(TrT("zip 목차가 손상되었습니다"));
    const flags = u16(c, p + 8), nl = u16(c, p + 28), xl = u16(c, p + 30), cl = u16(c, p + 32);
    if (p + 46 + nl + xl + cl > c.length) throw new Error(TrT("zip 목차가 손상되었습니다"));
    const en = { file, zip: file.name, method: u16(c, p + 10), crc: u32(c, p + 16), enc: (flags & 1) !== 0, nl };
    let cs = u32(c, p + 20), us = u32(c, p + 24), lo = u32(c, p + 42), x = p + 46 + nl; const xe = x + xl;
    while (x + 4 <= xe) {
      const id = u16(c, x), len = u16(c, x + 2); let q = x + 4;
      if (id === 1 && q + len <= xe) { const qe = q + len; if (us === 0xFFFFFFFF && q + 8 <= qe) { us = u64(c, q); q += 8; } if (cs === 0xFFFFFFFF && q + 8 <= qe) { cs = u64(c, q); q += 8; } if (lo === 0xFFFFFFFF && q + 8 <= qe) lo = u64(c, q); }
      x += 4 + len;
    }
    en.size = us; en.csize = cs; en.off = lo;
    let nm = zname(c, p + 46, nl, (flags & 0x800) !== 0).replace(/\\/g, "/"); p += 46 + nl + xl + cl;
    if (nm.endsWith("/")) continue;
    try { nm = nm.normalize("NFC"); } catch (e3) { }
    en.path = nm; const i = nm.lastIndexOf("/"); en.name = i < 0 ? nm : nm.slice(i + 1); en.dir = i < 0 ? "" : nm.slice(0, i); r.push(en);
  }
  return r;
}
/** 파일 내용이 시작하는 자리 (지역 머리글 뒤) */
async function entryStart(e) { if (e.start != null) return e.start; const h = await rdFile(e.file, e.off, 30); if (h.length < 30 || u32(h, 0) !== 0x04034b50) throw new Error(TrT("zip 내부 위치가 맞지 않습니다")); e.start = e.off + 30 + u16(h, 26) + u16(h, 28); return e.start; }
/** 압축을 풀지 않은 원본 조각 (저장만 된 파일이면 복사 없이 바로 쓸 수 있음) */
async function entryBlob(e, type) {
  if (e.enc) throw new Error(TrT("암호가 걸린 zip 입니다")); const s = await entryStart(e), part = e.file.slice(s, s + e.csize);
  if (e.method === 0) return type ? new Blob([part], { type }) : part;
  if (e.method !== 8) throw new Error(TrT("지원하지 않는 압축 방식 ") + e.method);
  if (typeof DecompressionStream === "undefined") { const b = new Uint8Array(await part.arrayBuffer()); return new Blob([inflateRaw(b, e.size)], type ? { type } : undefined); }
  return new Blob([await new Response(part.stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()], type ? { type } : undefined);
}
/** 통째로 읽습니다. CRC 까지 확인해서 덜 받아진 파일을 잡아냅니다. */
async function entryBytes(e, max) {
  if (e.size > max) throw new Error(TrT("파일이 너무 큽니다 (") + sizeStr(e.size) + ")");
  if (e.enc) throw new Error(TrT("암호가 걸린 zip 입니다"));
  let buf = await rdFile(e.file, e.off, 30 + e.nl + 96 + e.csize);
  if (buf.length < 30 || u32(buf, 0) !== 0x04034b50) throw new Error(TrT("zip 내부 위치가 맞지 않습니다"));
  const st = 30 + u16(buf, 26) + u16(buf, 28); e.start = e.off + st;
  let data = st + e.csize <= buf.length ? buf.subarray(st, st + e.csize) : await rdFile(e.file, e.off + st, e.csize);
  if (data.length !== e.csize) throw new Error(TrT("파일이 중간에 끊겼습니다"));
  let out;
  if (e.method === 0) out = data;
  else if (e.method === 8) { try { out = inflateRaw(data, e.size); } catch (x) { throw new Error(TrT("파일이 중간에 끊겼습니다")); } }
  else throw new Error(TrT("지원하지 않는 압축 방식 ") + e.method);
  if (out.length !== e.size) throw new Error(TrT("파일이 중간에 끊겼습니다"));
  if (crc32(out) !== e.crc) throw new Error(TrT("파일이 손상되었습니다 (CRC)"));
  return out;
}
