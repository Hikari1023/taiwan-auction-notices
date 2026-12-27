(function (root) {
  const CITY = { a: '臺北市', b: '臺中市', c: '基隆市', d: '臺南市', e: '高雄市', f: '新北市', g: '宜蘭縣', h: '桃園市', i: '嘉義市', j: '新竹縣', k: '苗栗縣', m: '南投縣', n: '彰化縣', o: '新竹市', p: '雲林縣', q: '嘉義縣', t: '屏東縣', u: '花蓮縣', v: '臺東縣', w: '金門縣', x: '澎湖縣', z: '連江縣' };
  const SKIP = /特殊關係|親友|債權|債務|拍賣|法拍|持分|共有人|急買|急賣|瑕疵|凶宅|非自然|占用|佔用|糾紛|協議|調解|和解|未登記|增建|加蓋|夾層|毛胚|毛坯|陽台外推|政府機關|標讓售|地上權|僅|裝潢/;
  const D = '零一二三四五六七八九';
  const cn = s => { if (!/十/.test(s)) return +[...s].map(c => D.indexOf(c)).join(''); const [a, b] = s.split('十'); return (a ? D.indexOf(a) : 1) * 10 + (b ? D.indexOf(b) : 0); };
  const norm = s => String(s || '').replace(/[０-９Ａ-Ｚａ-ｚ－]/g, c => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/台/g, '臺').replace(/[–—－]/g, '-').replace(/\s/g, '')
    .replace(/[零一二三四五六七八九十]+(?=段|樓|層|巷|弄|號)/g, cn).replace(/(\d+)-(\d+)號/, '$1之$2號').replace(/(\d+)號之(\d+)/, '$1之$2號');
  function addr(s, city, town) {
    let a = norm(s); const c = a.startsWith(city); if (c) a = a.slice(city.length);
    const w = c && a.match(/^((?:前鎮|平鎮|左鎮|新市)區|[^\d路街]{1,3}?[鄉鎮市區])(?!路|街|\d)/);
    if (w) { town = w[1]; a = a.slice(town.length); } else if (town && a.startsWith(town)) a = a.slice(town.length);
    a = a.replace(/^[^\d路街道段巷弄號]{1,3}[村里](?!路|街|大道|\d*巷)/, '').replace(/^\d+鄰/, '');
    const no = a.match(/^(.*?\d+(?:之\d+)?號)/), road = a.match(/^(\D+?(?:大道|路|街)(?:\d+段)?)/) || a.match(/^(\D{2,8}?)(?=\d)/);
    return { town: town === city ? '' : town, road: road ? road[1] : '', no: no ? no[1] : '', fl: +((a.match(/(\d+)樓/) || [])[1] || 0), flat: /號.*\d+[樓層]|樓之/.test(a) };
  }
  function csv(t) {
    const out = []; let r = [], f = '', q = false;
    for (let i = 0; i < t.length; i++) { const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += c; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',') { r.push(f); f = ''; } else if (c === '\n') { r.push(f.replace(/\r$/, '')); out.push(r); r = []; f = ''; } else f += c; }
    if (f || r.length) { r.push(f); out.push(r); } return out;
  }
  function parse(text, city) {
    const g = csv(text.replace(/^\uFEFF/, '')), H = Object.fromEntries(g[0].map((h, i) => [h.trim(), i])), out = [];
    const v = (r, k) => r[H[k]] || '', n = (r, k) => +v(r, k) || 0;
    for (const r of g.slice(1)) {
      if (!v(r, '交易標的').startsWith('房地') || !/建物1(?!\d)/.test(v(r, '交易筆棟數')) || SKIP.test(v(r, '備註'))) continue;
      const t = v(r, '建物型態'), kind = /透天/.test(t) ? '透天' : /公寓|華廈|住宅大樓|套房/.test(t) ? '大樓公寓' : ''; if (!kind) continue;
      const d = v(r, '交易年月日'), date = d.length === 7 ? `${+d.slice(0, 3) + 1911}-${d.slice(3, 5)}-${d.slice(5)}` : ''; if (!date) continue;
      const pk = n(r, '車位總價元'); if (/車位/.test(v(r, '交易標的')) && !pk) continue;
      const m = n(r, '主建物面積'), total = n(r, '總價元'); if (m < 10 || !total) continue;
      const town = v(r, '鄉鎮市區').replace(/台/g, '臺'), a = addr(v(r, '土地位置建物門牌'), city, town), b = v(r, '建築完成年月');
      out.push({ id: v(r, '編號'), city, ...a, town: town === city ? '' : town, kind, type: t.replace(/\(.*/, ''), date, total, m, u: Math.round((total - pk) / m), built: b.length >= 6 ? +b.slice(0, -4) + 1911 : 0 });
    }
    return out;
  }
  async function unzip(buf, want) {
    const v = new DataView(buf), u = new Uint8Array(buf); let e = u.length - 22; while (e > 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e <= 0) throw Error('不是 zip 檔'); let n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true); const out = {}, td = new TextDecoder();
    while (n--) { const m = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), skip = v.getUint16(p + 30, true) + v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true), name = td.decode(u.subarray(p + 46, p + 46 + nl));
      if (want.test(name)) { const q = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), raw = u.subarray(q, q + cs); out[name] = m ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : td.decode(raw); }
      p += 46 + nl + skip; }
    return out;
  }
  async function collect(get, site, log = () => {}) {
    const S = await (await get(site + '/DownloadSeason_ajax_list', { method: 'POST' })).text(), H = await (await get(site + '/DownloadHistory_ajax_list', { method: 'POST' })).text();
    const seasons = [...new Set([...S.matchAll(/value=["'](\d{3}S\d)["']/g)].map(m => m[1]))].sort().slice(-8), dates = [...new Set([...H.matchAll(/\b(20\d{6})\b/g)].map(m => m[1]))].sort();
    if (!seasons.length) throw Error('找不到實價登錄季別');
    const urls = [...seasons.map(s => `/DownloadSeason?season=${s}&type=zip&fileName=lvr_landcsv.zip`), ...dates.map(d => `/DownloadHistory?type=history&fileName=${d}`), '/Download?type=zip&fileName=lvr_landcsv.zip'];
    const seen = new Map();
    for (const u of urls) { try { const f = await unzip(await (await get(site + u)).arrayBuffer(), /^[a-z]_lvr_land_a\.csv$/i); let n = 0;
        for (const [k, t] of Object.entries(f)) { const c = CITY[k[0].toLowerCase()]; if (c) for (const x of parse(t, c)) { seen.set(x.id, x); n++; } } log(u, n); }
      catch (e) { if (u.includes('Season')) throw e; log(u, '略過：' + e.message); } }
    return [...seen.values()];
  }
  const BAD = /凶宅|兇宅|非自然|自殺|輕生|命案|他殺/, NOTBAD = /非凶宅|非兇宅|無凶宅|不是凶宅/;
  function facts(text, city, roads, out) {
    const g = csv(text.replace(/^\uFEFF/, '')), H = Object.fromEntries(g[0].map((h, i) => [h.trim(), i])), v = (r, k) => r[H[k]] || '';
    for (const r of g.slice(1)) {
      if (!/建物/.test(v(r, '交易標的'))) continue; const town0 = v(r, '鄉鎮市區').replace(/台/g, '臺'), a = addr(v(r, '土地位置建物門牌'), city, town0), town = town0 === city ? '' : town0;
      if (!a.no || !roads.has(city + town + a.road)) continue;
      const b = v(r, '建築完成年月'), y = b.length >= 6 ? +b.slice(0, -4) + 1911 : 0, ty = v(r, '建物型態').replace(/\(.*/, ''), fl = v(r, '總樓層數').replace(/層$/, ''), n = /^[一二三四五六七八九十百]+$/.test(fl) ? cn(fl.replace(/.*百/, '')) : 0, m = v(r, '備註');
      const o = out[city + town + a.no] ??= [0, '', 0, []]; if (y > 1900) o[0] = y; if (ty && ty !== '其他') o[1] = ty; if (n) o[2] = n;
      if (BAD.test(m) && !NOTBAD.test(m)) { const d = v(r, '交易年月日'), k = [a.fl, d.length === 7 ? +d.slice(0, 3) + 1911 : 0]; if (!o[3].some(x => x.join() === k.join())) o[3].push(k); }
    }
  }
  async function history(get, site, roads, log = () => {}, last = 99) {
    const S = await (await get(site + '/DownloadSeason_ajax_list', { method: 'POST' })).text(), R = new Set(roads), out = {};
    for (const s of [...new Set([...S.matchAll(/value=["'](\d{3}S\d)["']/g)].map(m => m[1]))].sort().slice(-last)) {
      try { const f = await unzip(await (await get(`${site}/DownloadSeason?season=${s}&type=zip&fileName=lvr_landcsv.zip`)).arrayBuffer(), /^[a-z]_lvr_land_a\.csv$/i); for (const [k, t] of Object.entries(f)) { const c = CITY[k[0].toLowerCase()]; if (c) facts(t, c, R, out); } log(s, Object.keys(out).length); }
      catch (e) { log(s, '略過：' + e.message); } }
    return out;
  }
  const TYPES = ['公寓', '華廈', '住宅大樓', '套房', '透天厝'], RANGE = 2;
  const median = a => { a = [...a].sort((x, y) => x - y); const h = a.length >> 1; return a.length % 2 ? a[h] : Math.round((a[h - 1] + a[h]) / 2); };
  function build(tx, want, today) {
    const since = `${+today.slice(0, 4) - RANGE}${today.slice(4)}`, W = new Set(want), roads = {}, towns = {}, comps = {}, a = tx.filter(t => t.date >= since && t.date <= today);
    for (const t of a) { const k = t.city + t.town;
      (towns[k + '|' + t.kind] ??= []).push(t.u);
      if (/[路街道段]$/.test(t.road)) (roads[k + t.road + '|' + t.kind] ??= []).push(t.u);
      if (W.has(k + t.road)) (comps[k + t.road] ??= []).push(t); }
    const sum = (o, n) => Object.fromEntries(Object.entries(o).filter(x => x[1].length >= n).map(([k, v]) => [k, [median(v), v.length]]));
    for (const k in comps) comps[k] = comps[k].sort((x, y) => x.date < y.date ? 1 : -1).slice(0, 100).map(t => [t.no.slice(t.road.length), t.fl, TYPES.indexOf(t.type), t.date, Math.round(t.total / 1e4), +t.m.toFixed(1), t.u, t.built]);
    return { since, to: a.reduce((m, t) => t.date > m ? t.date : m, ''), n: a.length, towns: sum(towns, 10), roads: sum(roads, 5), comps };
  }
  root.Market = { addr, collect, build, history };
})(window);
// 在內政部下載頁執行。路段來自網址 # 後面的清單（由法院分頁帶過來，見 ROUTINE.md），或事先設定的 window.KEYS
window.unzip64 = async s => new Response(new Blob([Uint8Array.from(atob(s), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
window.PriceJob = { log: [] };
(async J => { try {
  const K = new Set(window.KEYS || []); if (location.hash.length > 9) for (const [p, a] of JSON.parse(await unzip64(decodeURIComponent(location.hash.slice(1))))) { const [c, t] = p.split(' '), x = Market.addr(a, c.replace('台', '臺'), t || ''); if (x.no && x.road) K.add(c.replace('台', '臺') + x.town + x.road); }
  if (!K.size) throw Error('沒有路段清單'); J.keys = K.size; const g = (u, o) => fetch(u, o), log = (...a) => J.log.push(a);
  J.tx = await Market.collect(g, '', log); J.market = Market.build(J.tx, [...K], new Date(Date.now() + 288e5).toISOString().slice(0, 10)); J.tx = null; J.buildings = await Market.history(g, '', [...K], log); J.done = true;
} catch (e) { J.error = e.message; } })(PriceJob);
