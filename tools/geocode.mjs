#!/usr/bin/env node
// 用臺北市、新北市「門牌位置數值資料」開放資料，幫 data/court.json 與 data/fnp.json
// 的門牌比對座標，寫入 data/geo.json（鍵為 Market.mapAddr 正規化門牌，值 [緯度, 經度]）。
// update.mjs 不會覆蓋 geo.json；新公告進來後重跑本工具補座標即可，
// 網站查不到的門牌會即時以 OpenStreetMap 路段位置代替並標約略。
// 來源（政府資料開放授權條款第1版）：
//   臺北市 https://data.gov.tw/dataset/155472
//   新北市 https://data.gov.tw/dataset/168887
import '../market.js';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const CACHE = { '臺北市': process.env.TAIPEI_CSV, '新北市': process.env.NTPC_CSV }; // 已下載的 CSV 路徑，免重抓
const { Market } = globalThis, dir = new URL('../data/', import.meta.url);
const read = f => JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
const SRC = {
  '臺北市': 'https://data.taipei/api/dataset/b7c8e724-1e98-45ee-a0bd-f3840623ed97/resource/ce76ca0c-7f94-4935-ab47-1d2a41ca2abb/download',
  '新北市': 'https://data.ntpc.gov.tw/api/datasets/d7b568ab-3819-40c8-a6e7-a6b199443101/csv/file',
};
// TWD97 / TM2 二度分帶（EPSG:3826）→ WGS84
function twd97(x, y) {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9999, lon0 = 121 * Math.PI / 180, dx = 250000;
  const e2 = f * (2 - f), e = Math.sqrt(e2), x1 = (x - dx) / k0, M = y / k0;
  const mu = M / (a * (1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const fp = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + (151 * e1 ** 3 / 96) * Math.sin(6 * mu);
  const sin = Math.sin(fp), cos = Math.cos(fp), tan = Math.tan(fp);
  const N = a / Math.sqrt(1 - e2 * sin ** 2), R = a * (1 - e2) / (1 - e2 * sin ** 2) ** 1.5, T = tan ** 2, C = e2 / (1 - e2) * cos ** 2, D = x1 / N;
  const lat = fp - N * tan / R * (D ** 2 / 2 - (5 + 3 * T + 10 * C - 4 * C ** 2 - 9 * e2 / (1 - e2)) * D ** 4 / 24 + (61 + 90 * T + 298 * C + 45 * T ** 2 - 252 * e2 / (1 - e2) - 3 * C ** 2) * D ** 6 / 720);
  const lon = lon0 + (D - (1 + 2 * T + C) * D ** 3 / 6 + (5 - 2 * C + 28 * T - 8 * C ** 2 + 8 * e2 / (1 - e2) + 24 * T ** 2) * D ** 5 / 120) / cos;
  return [+(lat * 180 / Math.PI).toFixed(6), +(lon * 180 / Math.PI).toFixed(6)];
}
// 門牌 CSV 只有行政區代碼、沒有名稱，用內政部行政區代碼對照（臺北 12 區、新北 29 區）
const TOWNCODE = {
  '臺北市': { 63000010: '松山區', 63000020: '信義區', 63000030: '大安區', 63000040: '中山區', 63000050: '中正區', 63000060: '大同區', 63000070: '萬華區', 63000080: '文山區', 63000090: '南港區', 63000100: '內湖區', 63000110: '士林區', 63000120: '北投區' },
  '新北市': { 65000010: '板橋區', 65000020: '三重區', 65000030: '中和區', 65000040: '永和區', 65000050: '新莊區', 65000060: '新店區', 65000070: '樹林區', 65000080: '鶯歌區', 65000090: '三峽區', 65000100: '淡水區', 65000110: '汐止區', 65000120: '瑞芳區', 65000130: '土城區', 65000140: '蘆洲區', 65000150: '五股區', 65000160: '泰山區', 65000170: '林口區', 65000180: '深坑區', 65000190: '石碇區', 65000200: '坪林區', 65000210: '三芝區', 65000220: '石門區', 65000230: '八里區', 65000240: '平溪區', 65000250: '雙溪區', 65000260: '貢寮區', 65000270: '金山區', 65000280: '萬里區', 65000290: '烏來區' },
};
const norm = s => Market.norm(s).replace(/之(\d+)號$/, '之$1號');
// 門牌 CSV → Map(正規化完整門牌 → [lat, lon])。欄位各縣市略有不同，依欄名找。
function parseDoors(text, city) {
  const rows = text.replace(/^\uFEFF/, '').split(/\r?\n/), H = rows[0].split(',').map(s => s.trim());
  const col = (...names) => H.findIndex(h => names.some(n => h.includes(n)));
  const ci = { code: col('鄉鎮市區代碼', 'areacode'), road: col('街路段', '路名', '街道', 'street'), area: col('地區', 'area'), lane: col('巷', 'lane'), alley: col('弄', 'alley'), no: col('號', 'number'), x: col('橫座標', 'X座標', 'x_3826', '經度'), y: col('縱座標', 'Y座標', 'y_3826', '緯度') };
  const out = new Map();
  for (const line of rows.slice(1)) {
    if (!line) continue;
    const c = line.split(',');
    const no = norm(c[ci.no] || '').replace(/(\d+)號之(\d+).*/, '$1之$2號').replace(/(\d+(?:之\d+)?)號.*$/, '$1號');
    if (!/號$/.test(no)) continue;
    const key = norm(city + (TOWNCODE[city]?.[c[ci.code]] || '') + (c[ci.road] || '') + (c[ci.area] || '') + norm(c[ci.lane] || '') + norm(c[ci.alley] || '') + no);
    const x = +c[ci.x], y = +c[ci.y]; if (!x || !y) continue;
    const ll = x > 1000 ? twd97(x, y) : [y, x]; // 橫縱座標為 TWD97；經緯度直接用
    const prev = out.get(key);
    if (prev === null) continue;
    if (prev && (Math.abs(prev[0] - ll[0]) > 0.0005 || Math.abs(prev[1] - ll[1]) > 0.0005)) out.set(key, null); // 跨區同路名歧義
    else out.set(key, ll);
  }
  return out;
}
const want = new Map(); // 正規化門牌 → 縣市
for (const t of [...read('court.json'), ...read('fnp.json')]) {
  const a = [t.door, ...(t.parts || []).map(p => p.addr), t.addr].map(s => Market.mapAddr(s, t.city, t.town)).find(Boolean);
  if (a && SRC[t.city]) want.set(norm(a), { city: t.city, key: norm(a) });
}
const geo = existsSync(new URL('geo.json', dir)) ? read('geo.json') : {};
let hit = 0;
for (const [city, url] of Object.entries(SRC)) {
  const keys = [...want].filter(([, v]) => v.city === city);
  if (!keys.length) continue;
  console.log(city, '待比對', keys.length, '下載門牌資料…');
  let text;
  if (CACHE[city] && existsSync(CACHE[city])) text = readFileSync(CACHE[city], 'utf8');
  else {
    const r = await fetch(url, { headers: { 'User-Agent': 'auction-notice-reader/2.0' }, signal: AbortSignal.timeout(900000) });
    if (!r.ok) { console.error(city, '下載失敗 HTTP', r.status, '，沿用既有 geo.json'); continue; }
    text = await r.text();
  }
  const doors = parseDoors(text, city);
  console.log(city, '門牌', doors.size);
  for (const [full, v] of keys) if (doors.get(v.key)) { geo[full] = doors.get(v.key); hit++; }
}
writeFileSync(new URL('geo.json', dir), JSON.stringify(geo));
console.log('geo.json', Object.keys(geo).length, '筆，本次比對命中', hit, '/', want.size);
