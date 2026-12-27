#!/usr/bin/env node
// 排程用：把瀏覽器讀出的官方資料組回來，整理成 data/ 底下的檔案。
//   node tools/apply.mjs <工具結果資料夾>          套用公告資料，並印出實價登錄要用的路段
//   node tools/apply.mjs <工具結果資料夾> --price  套用實價登錄
import '../court.js'; import '../official.js'; import '../market.js';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'; import { join } from 'node:path';
const { Court, Official, Market } = globalThis, [root, mode] = process.argv.slice(2), dir = new URL('../data/', import.meta.url), got = {};
const read = f => JSON.parse(readFileSync(new URL(f, dir), 'utf8')), today = new Date(Date.now() + 288e5).toISOString().slice(0, 10);
const files = readdirSync(root, { recursive: true }).map(f => join(root, f)).filter(f => /\.(txt|json)$/.test(f) && Date.now() - statSync(f).mtimeMs < 6 * 36e5).sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs);
for (const f of files) { let t; try { t = JSON.parse(readFileSync(f, 'utf8'))[0].text; } catch { continue; }
  if (!t?.startsWith('"§')) continue; let i = 1; while (i < t.length && t[i] !== '"') i += t[i] === '\\' ? 2 : 1;
  const m = JSON.parse(t.slice(0, i + 1)).match(/^§([\w-]+)§(\d+)§(\d+)§([\s\S]*)§END§/); if (m) { const g = got[m[1]] ??= { n: +m[3], p: [] }; if (g.n !== +m[3]) Object.assign(g, { n: +m[3], p: [] }); g.p[+m[2]] = m[4]; } }
const take = k => { const g = got[k]; if (!g) return null; for (let i = 0; i < g.n; i++) if (g.p[i] == null) throw Error(`${k} 缺第 ${i} 段`); return JSON.parse(g.p.join('')); };
const save = (f, a, min) => { const old = (() => { try { return read(f).length; } catch { return 0; } })(); if (a.length < min) throw Error(`${f} 只有 ${a.length} 筆，疑似抓取不完整，未寫入`); writeFileSync(new URL(f, dir), '[\n' + a.map(x => JSON.stringify(x)).join(',\n') + '\n]\n'); console.log(`${f}: ${old} -> ${a.length}`); };
const meta = read('meta.json');
if (mode === '--price') { const m = take('market'); if (!m || m.n < 50000) throw Error('實價登錄資料不完整，未寫入'); writeFileSync(new URL('market.json', dir), JSON.stringify(m)); meta.price = today; console.log('market.json', m.n, '筆，到', m.to); }
else {
  const c = take('court'), f = take('fnp'), u = take('unsold');
  if (c) { save('court.json', Court.sales(c.sales), 50); const k = t => [t.org, t.no, t.date, t.base, t.price].join(), all = new Map([...read('court-sold.json'), ...Court.sold(c.sold)].map(t => [k(t), t]));      // 司法院只留三個月，這裡逐次累積
    save('court-sold.json', [...all.values()].sort((a, b) => a.date < b.date ? 1 : -1), 10); meta.court = today; meta.courtTo = c.to; }
  if (f && u) { const x = Official.unsold(u); save('unsold.json', x, 100); save('fnp.json', Official.sales(f, x), 1); meta.fnp = today; }
  console.log('KEYS ' + Market.keys([...read('court.json'), ...read('fnp.json')]).join(','));
}
writeFileSync(new URL('meta.json', dir), JSON.stringify(meta)); console.log(JSON.stringify(meta));
