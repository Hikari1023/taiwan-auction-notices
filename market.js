// 實價登錄：解析內政部買賣 CSV，算出同棟、同路段、同行政區的行情。瀏覽器與 Node 共用。
(function (root) {
  const CITY = { a: '臺北市', b: '臺中市', c: '基隆市', d: '臺南市', e: '高雄市', f: '新北市', g: '宜蘭縣', h: '桃園市', i: '嘉義市', j: '新竹縣', k: '苗栗縣', m: '南投縣', n: '彰化縣', o: '新竹市', p: '雲林縣', q: '嘉義縣', t: '屏東縣', u: '花蓮縣', v: '臺東縣', w: '金門縣', x: '澎湖縣', z: '連江縣' };
  // 親友、債務、持分、瑕疵、增建等會讓單價失真的交易不列入
  const SKIP = /特殊關係|親友|債權|債務|拍賣|法拍|持分|共有人|急買|急賣|瑕疵|凶宅|非自然|占用|佔用|糾紛|協議|調解|和解|未登記|增建|加蓋|夾層|毛胚|毛坯|陽台外推|政府機關|標讓售|地上權|僅|裝潢/;
  const D = '零一二三四五六七八九';
  const cn = s => { if (!/十/.test(s)) return +[...s].map(c => D.indexOf(c)).join(''); const [a, b] = s.split('十'); return (a ? D.indexOf(a) : 1) * 10 + (b ? D.indexOf(b) : 0); };
  const norm = s => String(s || '').replace(/[０-９Ａ-Ｚａ-ｚ－]/g, c => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/台/g, '臺').replace(/[–—－]/g, '-').replace(/\s/g, '')
    .replace(/[零一二三四五六七八九十]+(?=段|樓|層|巷|弄|號)/g, cn).replace(/(\d+)-(\d+)號/, '$1之$2號').replace(/(\d+)號之(\d+)/, '$1之$2號');
  // 地址 → 路段、同棟門牌、樓層
  function addr(s, city, town) {
    let a = norm(s); const c = a.startsWith(city); if (c) a = a.slice(city.length);
    const w = c && a.match(/^((?:前鎮|平鎮|左鎮|新市)區|[^\d路街]{1,3}?[鄉鎮市區])(?!路|街|\d)/);      // 地址寫的行政區優先於公告欄位
    if (w) { town = w[1]; a = a.slice(town.length); } else if (town && a.startsWith(town)) a = a.slice(town.length);
    a = a.replace(/^[^\d路街道段巷弄號]{1,3}[村里](?!路|街|大道|\d*巷)/, '').replace(/^\d+鄰/, '');
    const no = a.match(/^(.*?\d+(?:之\d+)?號)/), road = a.match(/^(\D+?(?:大道|路|街)(?:\d+段)?)/) || a.match(/^(\D{2,8}?)(?=\d)/);
    return { town: town === city ? '' : town, road: road ? road[1] : '', no: no ? no[1] : '', fl: +((a.match(/(\d+)樓/) || [])[1] || 0), flat: /號.*\d+[樓層]|樓之/.test(a) };
  }
  // 公告地址 → Google 地圖查得到的門牌：全形轉半形，去掉里鄰、樓層、附註與多餘門牌。沒有門牌號碼時回傳空字串
  function mapAddr(s, city, town) {
    let a = String(s || '').replace(/[\uff01-\uff5e]/g, c => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/巿/g, '市').replace(/台(?=[北中南東灣])/g, '臺').replace(/[台臺]臺/, '臺').replace(/[–—─]/g, '-').replace(/\s/g, '');
    const now = a.match(/(?:現編為|整編後[為:]|整編為|門牌號碼[為:]?|門牌[為:])([^()]*?\d號)/);      // 有新門牌或另註門牌時用那一個
    a = (now ? now[1] : a).replace(/\([^)]*\)/g, '').replace(/^門牌/, '');
    if (a.startsWith(city)) a = a.slice(city.length);
    const w = a.match(/^((?:前鎮|平鎮|左鎮|新市)區|[^\d路街]{1,3}?[鄉鎮市區])(?!路|街|\d)/);
    const at = town ? a.indexOf(town) : -1;      // 前面可能有寫漏字的縣市，如「高雄楠梓區」
    if (at === 0 || at > 0 && at < 4) a = a.slice(at + town.length); else if (w && town) { town = w[1]; a = a.slice(town.length); }
    // 沒有路名的鄉村門牌要靠村里名稱才找得到，只去掉鄰
    a = a.replace(/^([^\d路街道段巷弄號]{1,3}[村里])((?:\d+|[一二三四五六七八九十]+)鄰)?(?=[^\d路街]{2,}(?:大道|路|街))/, '').replace(/(?:\d+|[一二三四五六七八九十]+)鄰/, '').replace(/臨(?=\d)/, '');
    a = a.replace(/(\d+(?:[之-]\d+)?)號?(?:[、,及]\d+(?:[之-]\d+)?)+號/, '$1號');
    const m = a.match(/^([^、\/;,。]*?\d+)號(?!碼|機坪)(?:之([\d一二三四五六七八九十]+)(?![\d樓層]))?/);
    return m ? city + (town === city ? '' : town || '') + m[1] + (m[2] ? '之' + m[2] : '') + '號' : '';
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
      const pk = n(r, '車位總價元'); if (/車位/.test(v(r, '交易標的')) && !pk) continue;      // 車位價沒拆開，單價不準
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
  // 最近 8 季，加上季檔之後的每旬檔與本期檔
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
  // 歷年成交（101 年起）裡各門牌的完工年、建物型態、總樓層與凶宅註記
  const BAD = /凶宅|兇宅|非自然|自殺|輕生|命案|他殺/, NOTBAD = /非凶宅|非兇宅|無凶宅|不是凶宅/;
  function facts(text, city, roads, out) {
    const g = csv(text.replace(/^\uFEFF/, '')), H = Object.fromEntries(g[0].map((h, i) => [h.trim(), i])), v = (r, k) => r[H[k]] || '';
    for (const r of g.slice(1)) {
      if (!/建物/.test(v(r, '交易標的'))) continue; const town0 = v(r, '鄉鎮市區').replace(/台/g, '臺'), a = addr(v(r, '土地位置建物門牌'), city, town0), town = town0 === city ? '' : town0;
      if (!a.no || !roads.has(city + town + a.road)) continue;
      const b = v(r, '建築完成年月'), y = b.length >= 6 ? +b.slice(0, -4) + 1911 : 0, ty = v(r, '建物型態').replace(/\(.*/, ''), fl = v(r, '總樓層數').replace(/層$/, ''), n = /^[一二三四五六七八九十百]+$/.test(fl) ? cn(fl.replace(/.*百/, '')) : 0, m = v(r, '備註');
      const o = out[city + town + a.no] ??= [0, '', 0, [], [{}, {}, {}]], vote = (i, k) => { if (k) o[4][i][k] = (o[4][i][k] || 0) + 1; };
      vote(0, y > 1900 ? y : 0); vote(1, ty && ty !== '其他' ? ty : ''); vote(2, n);   // 同門牌多筆申報可能不一致，先計票，history 結束取多數
      if (BAD.test(m) && !NOTBAD.test(m)) { const d = v(r, '交易年月日'), k = [a.fl, d.length === 7 ? +d.slice(0, 3) + 1911 : 0]; if (!o[3].some(x => x.join() === k.join())) o[3].push(k); }
    }
  }
  async function history(get, site, roads, log = () => {}, last = 99) {
    const S = await (await get(site + '/DownloadSeason_ajax_list', { method: 'POST' })).text(), R = new Set(roads), out = {};
    for (const s of [...new Set([...S.matchAll(/value=["'](\d{3}S\d)["']/g)].map(m => m[1]))].sort().slice(-last)) {
      try { const f = await unzip(await (await get(`${site}/DownloadSeason?season=${s}&type=zip&fileName=lvr_landcsv.zip`)).arrayBuffer(), /^[a-z]_lvr_land_a\.csv$/i); for (const [k, t] of Object.entries(f)) { const c = CITY[k[0].toLowerCase()]; if (c) facts(t, c, R, out); } log(s, Object.keys(out).length); }
      catch (e) { log(s, '略過：' + e.message); } }
    const mode = c => Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0];
    for (const o of Object.values(out)) { o[0] = +mode(o[4][0]) || 0; o[1] = mode(o[4][1]) || ''; o[2] = +mode(o[4][2]) || 0; delete o[4]; }
    return out;
  }
  const TYPES = ['公寓', '華廈', '住宅大樓', '套房', '透天厝'], RANGE = 2;      // RANGE：取最近幾年的成交
  const median = a => { a = [...a].sort((x, y) => x - y); const h = a.length >> 1; return a.length % 2 ? a[h] : Math.round((a[h - 1] + a[h]) / 2); };
  const ANNEX = /增建|未登記|未辦|未保存|暫編|共同使用|共有部分|公設/, LOW = /地下|B\d|底[一二三四\d]+層/;
  // 拍賣物件 → 可以估價的建物。法院公告的面積等於實價登錄的主建物面積
  function units(t) {
    const m = new Map();
    const src = t.src === 'court' ? t.parts : t.door && t.main ? [{ addr: t.city + t.town + t.door, m2: t.main, share: 1 }] : [];
    for (const p of src) {
      if (ANNEX.test(p.addr) || (p.share && p.share < .05)) continue;                 // 增建與公共設施不另外估
      if (p.share !== 1) return { why: '只拍部分產權，不能和整戶成交比' };
      const a = addr(p.addr, t.city, t.town); if (LOW.test(p.addr)) return { why: '地下層用途特殊，沒有可比的住宅成交' };
      if (!a.no || !a.road) return { why: '公告沒有完整門牌' };
      const id = a.no + a.fl, k = { ...a, key: t.city + a.town + a.road, m: p.m2, kind: a.flat ? '大樓公寓' : '透天' };
      if (!m.has(id) || m.get(id).m < p.m2) m.set(id, k);                              // 同門牌多筆多半是增建，只取最大
    }
    return m.size ? { list: [...m.values()] } : { why: '純土地或沒有可比的建物' };
  }
  // 物件的主要門牌（含持分物件），用來查屋齡、型態與凶宅註記
  function door(t) {
    const p = (t.parts || []).find(p => !ANNEX.test(p.addr) && !LOW.test(p.addr) && !(p.share && p.share < .05) && /\d.*號/.test(norm(p.addr))) || (t.parts || [])[0], s = t.door ? t.city + t.town + t.door : p ? p.addr : '';
    if (!s) return null; const a = addr(s, t.city, t.town); return { ...a, id: t.city + a.town + a.no, key: t.city + a.town + a.road, low: LOW.test(s) };
  }
  // 種類與屋齡：同門牌的成交登錄優先，查不到時依樓層推定
  function classify(t, B, year) {
    if (t.kind === '土地') return { cls: '土地', sure: true }; const a = door(t); if (!a) return { cls: '', sure: false };
    const b = a.no && B[a.id] || [0, '', 0, []], ty = b[1]; let cls = '', sure = true;
    if (/透天|農舍/.test(ty)) cls = '透天'; else if (ty === '公寓') cls = '公寓'; else if (/大樓|華廈/.test(ty)) cls = '大樓'; else if (b[2]) cls = b[2] >= 6 ? '大樓' : a.flat ? '公寓' : '透天';
    if (cls === '透天' && a.flat && a.fl > 0 || !cls) { sure = false; cls = !a.flat ? '透天' : a.fl >= 6 || /樓之/.test(norm(JSON.stringify(t.parts || t.door))) ? '大樓' : '公寓'; }
    const car = [...(t.parts || []).map(p => p.addr + (p.share && p.share < .2 && LOW.test(p.addr) ? '車位' : '')), t.memo || ''].join();
    return { cls, sure, type: ty, floors: b[2], first: a.flat && a.fl === 1, park: /(?<!無)車位|停車/.test(car), built: b[0], age: b[0] ? Math.max(0, year - b[0]) : null, bad: b[3].filter(x => a.flat ? x[0] === a.fl : cls === '透天' && !x[0]).map(x => x[1]), near: b[3].filter(x => !(a.flat ? x[0] === a.fl : cls === '透天' && !x[0])) };
  }
  const keys = items => [...new Set(items.flatMap(t => [...(units(t).list || []).map(x => x.key), door(t)?.no && door(t).road ? door(t).key : '']).filter(Boolean))];
  const pick = (B, items) => { const o = {}; for (const t of items) { const d = door(t); if (d && B[d.id]) o[d.id] = B[d.id]; } return o; };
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
  // 估行情：先看同棟，再看同路段，最後才看同行政區
  function value(t, M) {
    const U = units(t); if (!U.list) return { why: U.why }; let est = 0, lv = 0, n = 0, sure = true; const near = [];
    for (const x of U.list) {
      const all = (M.comps[x.key] || []).filter(c => (c[2] === 4) === (x.kind === '透天')), like = a => a.filter(c => c[5] >= x.m * .6 && c[5] <= x.m / .6);      // 只和面積相近的比
      const same = x.kind === '透天' ? [] : like(all.filter(c => x.no === x.road + c[0])), road = like(all); let u, l, k;
      if (same.length >= 3) [u, l, k] = [median(same.map(c => c[6])), 1, same.length];
      else if (road.length >= 5) [u, l, k] = [median(road.map(c => c[6])), 2, road.length];
      else if (M.roads[x.key + '|' + x.kind]) [u, k] = M.roads[x.key + '|' + x.kind], l = 2, sure = false;
      else if (M.towns[t.city + x.town + '|' + x.kind]) [u, k] = M.towns[t.city + x.town + '|' + x.kind], l = 3;
      else return { why: '兩年內附近成交太少' };
      est += u * x.m; if (l > lv) { lv = l; n = k; } else if (l === lv) n = Math.min(n, k);
      near.push(...(same.length >= 3 ? same : road.length ? road : all).map(c => [x.road, ...c]));
    }
    return { est: Math.round(est), lv, n, off: Math.round((t.price / est - 1) * 1000) / 10, firm: sure && lv < 3 && U.list.every(x => x.kind !== '透天'), house: U.list.some(x => x.kind === '透天'), near: near.filter((c, i) => near.findIndex(d => d.join() === c.join()) === i).slice(0, 8) };
  }
  // 同一路段近兩年的成交，依門牌遠近排序。rel：0 同門牌、1 同巷弄、2 同巷、3 同路段；gap：門牌號差距（巷口位置以巷號計）
  function nearby(t, M) {
    const d = t.kind === '土地' ? null : door(t); if (!d || !d.road) return null;
    const spot = s => { const [, l, a, n] = s.match(/^(?:(\d+)巷)?(?:(\d+)弄)?(\d+)?/) || []; return { l: +l || 0, a: +a || 0, n: +n || 0 }; }, own = d.no.slice(d.road.length), o = spot(own);
    const list = (M?.comps[d.key] || []).map(c => { const s = spot(c[0]), lane = o.l && s.l === o.l, rel = !own ? 3 : c[0] === own ? 0 : lane && s.a === o.a ? 1 : lane ? 2 : 3;
      return { no: c[0], fl: c[1], type: c[2], date: c[3], total: c[4] * 1e4, m: c[5], u: c[6], built: c[7], rel, gap: !(s.l || s.n) || !(o.l || o.n) ? null : rel === 3 ? Math.abs((s.l || s.n) - (o.l || o.n)) : Math.abs(s.n - o.n) }; });      // 「某某新村21號」這類不是路段門牌，遠近不明
    const area = ['大樓公寓', '透天'].map(k => [k, ...(M?.towns[t.city + d.town + '|' + k] || [])]).filter(x => x[2]);
    return { road: d.road, town: d.town, city: t.city, key: d.key, area, list: list.sort((a, b) => a.rel - b.rel || (a.gap ?? 1e9) - (b.gap ?? 1e9) || (a.date < b.date ? 1 : -1)) };
  }
  // 內政部實價查詢的條件：房屋用路名，純土地用段名。改制前的舊縣市名換成現在的
  const OLD = { 桃園縣: '桃園市', 臺南縣: '臺南市', 臺中縣: '臺中市', 高雄縣: '高雄市', 臺北縣: '新北市' };
  function lvr(t) {
    const land = t.kind === '土地', city = OLD[t.city] || t.city, town = OLD[t.city] ? t.town.replace(/.$/, '區') : t.town;
    const flat = s => String(s).replace(/台/g, '臺').replace(/巿/g, '市').replace(/[\uff10-\uff19]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0));      // 字數不變，才能拿來對位置
    const bare = s => { s = s.replace(/^.*元[)）]/, '').trim(); for (let p; (p = [t.city, '臺' + t.city, /[鄉鎮市區]$/.test(t.town) && t.town, '門牌'].find(x => x && flat(s).startsWith(flat(x))));) s = s.slice(p.length); return s; };      // 去掉開頭重複的縣市與行政區
    const cut = s => String(s || '').split(/[：:/]/), q = land ? (bare(cut(t.lands?.[0]?.addr || t.lots?.[0]?.[0] || t.addr).find(x => x.includes('段')) || '').match(/^.*?段(?:[^\d０-９段]*小段)?/)?.[0] || '') : bare(cut(door(t)?.road).pop()).replace(/(\d)段/, (_, n) => '零一二三四五六七八九'[n] + '段');
    const typo = !town && q.match(/^(..)巿(.+)/); if (typo) return { city, town: typo[1] + '市', q: typo[2], land };      // 公告把「市」打成「巿」，行政區因此留白
    return city && q ? { city, town, q, land } : null;
  }
  root.Market = { CITY, TYPES, norm, addr, mapAddr, parse, unzip, collect, history, facts, door, pick, classify, units, keys, build, value, nearby, lvr, median };
})(typeof window === 'undefined' ? globalThis : window);
