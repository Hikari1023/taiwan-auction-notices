#!/usr/bin/env node
// 自動更新國有財產署、行政執行署、實價登錄資料。需要 Node.js 20.12 以上，不用安裝套件。
//   node update.mjs             全部更新
//   node update.mjs --no-price  不更新實價登錄（少下載約 300 MB）
//   node update.mjs --history   一併重讀 101 年起的登錄，補齊屋齡與種類（多下載約 700 MB）
// 法院公告沒有開放介面，請在網站「匯入法院公告」頁更新。
import './official.js'; import './market.js';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
const { Official, Market } = globalThis, dir = new URL('./data/', import.meta.url), read = (f, z) => existsSync(new URL(f, dir)) ? JSON.parse(readFileSync(new URL(f, dir), 'utf8')) : z;
const FNP = process.env.FNP_URL || 'https://od.fnp.gov.tw/api/Json/', PRICE = process.env.PRICE_URL || 'https://plvr.land.moi.gov.tw';
const DATA = process.env.DATA_URL || 'https://data.gov.tw', MOJ_LAST = 'https://www.tpk.moj.gov.tw/media/20746023/' + encodeURIComponent('不動產已拍定標的資料') + '.json?mediaDL=true';
const today = new Date(Date.now() + 288e5).toISOString().slice(0, 10), meta = read('meta.json', {}); let bad = 0;
const get = async (u, o = {}) => { const r = await fetch(u, { ...o, headers: { 'User-Agent': 'auction-notice-reader/2.0', ...(o.type && { 'Content-Type': o.type }) }, signal: AbortSignal.timeout(180000) }); if (!r.ok) throw Error(`HTTP ${r.status} ${u}`); return r; };
const json = async u => JSON.parse((await (await get(u)).text()).replace(/^\uFEFF/, ''));
// 行政執行署每季上架一個新資料集（季末後約 1–17 天，多在次月上旬），標題像「行政執行署115年至第二季止所屬分署已拍定不動產資料」。
// 偵測必須帶民國年份查詢：不帶年份的關鍵字搜尋只回舊年份資料集，找不到最新一季（2026-12-30 實測）。
// 資料檔在 www.tpk.moj.gov.tw，該主機擋機房 IP（本機與 GitHub Actions 皆連不上），所以平日只偵測、不抓取：
// id 與 meta.mojId 相同就跳過（不算失敗）；新一季上架才嘗試抓取，抓不到就標記 mojPending 待瀏覽器下載，不讓整體更新失敗。
async function mojLatest() {
  const roc = +today.slice(0, 4) - 1911; let best = null;
  for (const y of [roc, roc - 1]) {
    const q = await (await get(DATA + '/api/front/dataset/list', { method: 'POST', type: 'application/json', body: JSON.stringify({ bool: [{ fulltext: { value: `行政執行署${y}年 已拍定不動產` } }], filter: [], page_num: 1, page_limit: 50, tids: [], sort: '_score_desc' }) })).json();
    for (const r of q.payload.search_result) { const m = r.title.match(/^行政執行署(\d{3})年.*?第([一二三四1-4])季止.*已拍定不動產/); if (m) { const at = +m[1] * 10 + ('一二三四'.indexOf(m[2]) + 1 || +m[2]); if (!best || at > best.at) best = { id: +r.nid, at, title: r.title }; } }
  }
  return best;
}
async function mojStep() {
  if (process.env.MOJ_URL) { save('moj-sold.json', Official.sold(await json(process.env.MOJ_URL))); meta.moj = today; delete meta.mojPending; return; }
  const best = await mojLatest();
  if (!best) { console.error('行政執行署：data.gov.tw 查不到資料集，沿用舊檔'); return; }
  if (best.id === meta.mojId) { console.log('行政執行署：無新一季（最新', best.id, '），跳過'); return; }
  console.log('行政執行署新一季已上架：', best.id, best.title);
  try {
    const d = (await json(`${DATA}/api/v2/rest/dataset/${best.id}`)).result.distribution.find(x => x.resourceFormat === 'JSON');
    if (!/^https:\/\/www\.tpk\.moj\.gov\.tw\//.test(d.resourceDownloadUrl)) throw Error('下載網址異常');
    save('moj-sold.json', Official.sold(await json(d.resourceDownloadUrl)));
    meta.moj = today; meta.mojId = best.id; delete meta.mojPending;
  } catch (e) { meta.mojPending = best.id; console.error(`行政執行署新版 ${best.id} 待抓取（直抓失敗：${e.message}），沿用舊檔，請用瀏覽器下載後以 MOJ_URL 匯入`); }
}
const save = (f, a) => { if (!a.length) throw Error(f + ' 沒有資料，保留舊檔'); writeFileSync(new URL(f, dir), '[\n' + a.map(x => JSON.stringify(x)).join(',\n') + '\n]\n'); console.log(f, a.length); };
const step = async (name, fn) => { try { await fn(); } catch (e) { bad++; console.error(`${name}未更新，沿用舊檔：${e.message}`); } };   // 一個來源失敗，不影響其他來源
await step('國有財產署', async () => { const u = Official.unsold(await json(FNP + '9659')), s = Official.sales(await json(FNP + '9655'), u); save('unsold.json', u); save('fnp.json', s); meta.fnp = today; });
await step('行政執行署', mojStep);
const listed = () => [...read('court.json', []), ...read('fnp.json', []), ...[...read('court-sold.json', []), ...read('moj-sold.json', [])].map(t => ({ ...t, parts: t.kind === '土地' ? [] : [{ addr: t.addr, share: 1 }] }))];
if (!process.argv.includes('--no-price')) await step('實價登錄', async () => {
  const log = (u, n) => console.log(' ', u, n), all = listed(), old = read('buildings.json', {}), D = Market.deals([...all, ...read('unsold.json', []).map(t => ({ ...t, kind: '土地' }))], today), tx = await Market.collect(get, PRICE, log, D), m = Market.build(tx, Market.keys(all), today);
  if (m.n < 1000 && !process.env.PRICE_URL) throw Error('筆數異常'); writeFileSync(new URL('market.json', dir), JSON.stringify(m)); meta.price = today; console.log('market.json', m.n);
  // 附近實價登錄：每個縣市一個檔案，點開物件才載入
  mkdirSync(new URL('deals/', dir), { recursive: true }); for (const [k, d] of Object.entries(D.out())) writeFileSync(new URL(`deals/${k}.json`, dir), JSON.stringify(d)); console.log('deals 到', m.to);
  // 屋齡、種類、凶宅註記：加 --history 讀 101 年起全部季檔（約 700 MB），否則只補最近 8 季
  const now = await Market.history(get, PRICE, Market.keys(all), log, process.argv.includes('--history') ? 99 : 8);
  for (const k in now) if (old[k]) { const a = old[k], b = now[k]; now[k] = [b[0] || a[0], b[1] || a[1], b[2] || a[2], [...new Map([...a[3], ...b[3]].map(x => [x.join(), x])).values()]]; }
  const B = Market.pick({ ...old, ...now }, all); writeFileSync(new URL('buildings.json', dir), JSON.stringify(B)); console.log('buildings.json', Object.keys(B).length);
});
writeFileSync(new URL('meta.json', dir), JSON.stringify(meta)); process.exitCode = bad ? 1 : 0;
