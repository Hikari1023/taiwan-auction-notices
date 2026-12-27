#!/usr/bin/env node
// 自動更新國有財產署、行政執行署、實價登錄資料。需要 Node.js 20.12 以上，不用安裝套件。
//   node update.mjs             全部更新
//   node update.mjs --no-price  不更新實價登錄（少下載約 150 MB）
// 法院公告沒有開放介面，請在網站「匯入法院公告」頁更新。
import './official.js'; import './market.js';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const { Official, Market } = globalThis, dir = new URL('./data/', import.meta.url), read = (f, z) => existsSync(new URL(f, dir)) ? JSON.parse(readFileSync(new URL(f, dir), 'utf8')) : z;
const FNP = process.env.FNP_URL || 'https://od.fnp.gov.tw/api/Json/', PRICE = process.env.PRICE_URL || 'https://plvr.land.moi.gov.tw';
const DATA = process.env.DATA_URL || 'https://data.gov.tw', MOJ_LAST = 'https://www.tpk.moj.gov.tw/media/20746023/' + encodeURIComponent('不動產已拍定標的資料') + '.json?mediaDL=true';
const today = new Date(Date.now() + 288e5).toISOString().slice(0, 10), meta = read('meta.json', {}); let bad = 0;
const get = async (u, o = {}) => { const r = await fetch(u, { ...o, headers: { 'User-Agent': 'auction-notice-reader/2.0', ...(o.type && { 'Content-Type': o.type }) }, signal: AbortSignal.timeout(180000) }); if (!r.ok) throw Error(`HTTP ${r.status} ${u}`); return r; };
const json = async u => JSON.parse((await (await get(u)).text()).replace(/^\uFEFF/, ''));
// 行政執行署每季上架一個新資料集，標題像「行政執行署115年至第二季止所屬分署已拍定不動產資料」，這裡挑最新一季
async function mojUrl() {
  if (process.env.MOJ_URL) return process.env.MOJ_URL;
  try {
    const q = await (await get(DATA + '/api/front/dataset/list', { method: 'POST', type: 'application/json', body: JSON.stringify({ bool: [{ fulltext: { value: '行政執行署 已拍定不動產' } }], filter: [], page_num: 1, page_limit: 50, tids: [], sort: '_score_desc' }) })).json();
    const best = q.payload.search_result.map(r => { const m = r.title.match(/^行政執行署(\d{3})年.*?第([一二三四1-4])季止.*已拍定不動產/); return m && { id: +r.nid, at: +m[1] * 10 + ('一二三四'.indexOf(m[2]) + 1 || +m[2]) }; }).filter(Boolean).sort((a, b) => b.at - a.at)[0];
    const d = (await json(`${DATA}/api/v2/rest/dataset/${best.id}`)).result.distribution.find(x => x.resourceFormat === 'JSON');
    if (/^https:\/\/www\.tpk\.moj\.gov\.tw\//.test(d.resourceDownloadUrl)) { console.log('行政執行署資料集', best.id); meta.mojId = best.id; return d.resourceDownloadUrl; }
  } catch (e) { console.error('找不到新一季資料集，改用上次的網址：' + e.message); }
  return MOJ_LAST;
}
const save = (f, a) => { if (!a.length) throw Error(f + ' 沒有資料，保留舊檔'); writeFileSync(new URL(f, dir), '[\n' + a.map(x => JSON.stringify(x)).join(',\n') + '\n]\n'); console.log(f, a.length); };
const step = async (name, fn) => { try { await fn(); } catch (e) { bad++; console.error(`${name}未更新，沿用舊檔：${e.message}`); } };   // 一個來源失敗，不影響其他來源
await step('國有財產署', async () => { const u = Official.unsold(await json(FNP + '9659')), s = Official.sales(await json(FNP + '9655'), u); save('unsold.json', u); save('fnp.json', s); meta.fnp = today; });
await step('行政執行署', async () => { save('moj-sold.json', Official.sold(await json(await mojUrl()))); meta.moj = today; });
if (!process.argv.includes('--no-price')) await step('實價登錄', async () => {
  const tx = await Market.collect(get, PRICE, (u, n) => console.log(' ', u, n)), m = Market.build(tx, Market.keys([...read('court.json', []), ...read('fnp.json', [])]), today);
  if (m.n < 1000 && !process.env.PRICE_URL) throw Error('筆數異常'); writeFileSync(new URL('market.json', dir), JSON.stringify(m)); meta.price = today; console.log('market.json', m.n);
});
writeFileSync(new URL('meta.json', dir), JSON.stringify(meta)); process.exitCode = bad ? 1 : 0;
