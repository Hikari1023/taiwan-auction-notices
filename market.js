// 實價登錄：解析內政部買賣 CSV，算出同棟、同路段、同行政區的行情。瀏覽器與 Node 共用。
(function (root) {
  const CITY = { a: '臺北市', b: '臺中市', c: '基隆市', d: '臺南市', e: '高雄市', f: '新北市', g: '宜蘭縣', h: '桃園市', i: '嘉義市', j: '新竹縣', k: '苗栗縣', m: '南投縣', n: '彰化縣', o: '新竹市', p: '雲林縣', q: '嘉義縣', t: '屏東縣', u: '花蓮縣', v: '臺東縣', w: '金門縣', x: '澎湖縣', z: '連江縣' };
  // 親友、債務、持分、瑕疵、增建等會讓單價失真的交易不列入
  const SKIP = /特殊關係|親友|債權|債務|拍賣|法拍|持分|共有人|急買|急賣|瑕疵|凶宅|非自然|占用|佔用|糾紛|協議|調解|和解|未登記|增建|加蓋|夾層|毛胚|毛坯|陽台外推|政府機關|標讓售|地上權|僅|裝潢/;
  const D = '零一二三四五六七八九';
  const cn = s => { if (!/十/.test(s)) return +[...s].map(c => D.indexOf(c)).join(''); const [a, b] = s.split('十'); return (a ? D.indexOf(a) : 1) * 10 + (b ? D.indexOf(b) : 0); };
  const norm = s => String(s || '').replace(/[０-９Ａ-Ｚａ-ｚ－]/g, c => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/台/g, '臺').replace(/[–—－]/g, '-').replace(/\s/g, '')
    .replace(/[零一二三四五六七八九十]+(?=段|樓|層|巷|弄|號)/g, cn).replace(/(\d+)-(\d+)號/, '$1之$2號').replace(/(\d+)號之(\d+)/, '$1之$2號');
  // 行政區寫法統一：內政部資料的嘉義市、新竹市不分區；有些公告省略「鄉、區」
  function ward(city, town) {
    const w = norm(town), u = city.endsWith('市'); if (/^(嘉義|新竹)市$/.test(city) || w === city) return '';
    return !w || (u ? /區$/ : /[鄉鎮市]$/).test(w) ? w : w + (u ? '區' : '鄉');
  }
  // 地址 → 路段、同棟門牌、樓層
  function addr(s, city, town) {
    let a = norm(s); town = norm(town); const c = a.startsWith(city); if (c) a = a.slice(city.length);
    const w = c && a.match(/^((?:前鎮|平鎮|左鎮|新市)區|[^\d路街]{1,3}?[鄉鎮市區])(?!路|街|\d)/);      // 地址寫的行政區優先於公告欄位
    if (w) { town = w[1]; a = a.slice(town.length); } else if (town && a.startsWith(town)) a = a.slice(town.length);
    a = a.replace(/^[^\d路街道段巷弄號]{1,3}[村里](?!路|街|大道|\d*巷)/, '').replace(/^\d+鄰/, '');
    const no = a.match(/^(.*?\d+(?:之\d+)?號)/), road = a.match(/^(\D+?(?:大道|路|街)(?:\d+段)?)/) || a.match(/^(\D{2,8}?)(?=\d)/);
    return { town: ward(city, town), road: road ? road[1] : '', no: no ? no[1] : '', fl: +((a.match(/(\d+)樓/) || [])[1] || 0), flat: /號.*\d+[樓層]|樓之/.test(a) };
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
  // CSV 文字（或已解析好的表）→ 依欄名取值
  function sheet(x) {
    if (x.g) return x; const g = csv(x.replace(/^\uFEFF/, '')), H = Object.fromEntries(g[0].map((h, i) => [h.trim(), i])), v = (r, k) => r[H[k]] || '';
    return { g, v, n: (r, k) => +v(r, k) || 0 };
  }
  const day = d => d.length === 7 ? `${+d.slice(0, 3) + 1911}-${d.slice(3, 5)}-${d.slice(5)}` : '';
  function parse(text, city) {
    const { g, v, n } = sheet(text), out = [];
    for (const r of g.slice(1)) {
      if (!v(r, '交易標的').startsWith('房地') || !/建物1(?!\d)/.test(v(r, '交易筆棟數')) || SKIP.test(v(r, '備註'))) continue;
      const t = v(r, '建物型態'), kind = /透天/.test(t) ? '透天' : /公寓|華廈|住宅大樓|套房/.test(t) ? '大樓公寓' : ''; if (!kind) continue;
      const date = day(v(r, '交易年月日')); if (!date) continue;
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
  async function collect(get, site, log = () => {}, also) {      // also：同一份檔案順便交給 deals 整理
    const S = await (await get(site + '/DownloadSeason_ajax_list', { method: 'POST' })).text(), H = await (await get(site + '/DownloadHistory_ajax_list', { method: 'POST' })).text();
    const seasons = [...new Set([...S.matchAll(/value=["'](\d{3}S\d)["']/g)].map(m => m[1]))].sort().slice(-8), dates = [...new Set([...H.matchAll(/\b(20\d{6})\b/g)].map(m => m[1]))].sort();
    if (!seasons.length) throw Error('找不到實價登錄季別');
    const urls = [...seasons.map(s => `/DownloadSeason?season=${s}&type=zip&fileName=lvr_landcsv.zip`), ...dates.map(d => `/DownloadHistory?type=history&fileName=${d}`), '/Download?type=zip&fileName=lvr_landcsv.zip'];
    const seen = new Map();
    for (const u of urls) { try { const f = await unzip(await (await get(site + u)).arrayBuffer(), /^[a-z]_lvr_land_a\.csv$/i); let n = 0;
        for (const [k, t] of Object.entries(f)) { const c = CITY[k[0].toLowerCase()]; if (!c) continue; const g = sheet(t); also?.add(g, c); for (const x of parse(g, c)) { seen.set(x.id, x); n++; } } log(u, n); }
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
    const U = units(t); if (!U.list) return { why: U.why }; let est = 0, lv = 0, n = 0, sure = true;
    for (const x of U.list) {
      const all = (M.comps[x.key] || []).filter(c => (c[2] === 4) === (x.kind === '透天')), like = a => a.filter(c => c[5] >= x.m * .6 && c[5] <= x.m / .6);      // 只和面積相近的比
      const same = x.kind === '透天' ? [] : like(all.filter(c => x.no === x.road + c[0])), road = like(all); let u, l, k;
      if (same.length >= 3) [u, l, k] = [median(same.map(c => c[6])), 1, same.length];
      else if (road.length >= 5) [u, l, k] = [median(road.map(c => c[6])), 2, road.length];
      else if (M.roads[x.key + '|' + x.kind]) [u, k] = M.roads[x.key + '|' + x.kind], l = 2, sure = false;
      else if (M.towns[t.city + x.town + '|' + x.kind]) [u, k] = M.towns[t.city + x.town + '|' + x.kind], l = 3;
      else return { why: '兩年內附近成交太少' };
      est += u * x.m; if (l > lv) { lv = l; n = k; } else if (l === lv) n = Math.min(n, k);
    }
    return { est: Math.round(est), lv, n, off: Math.round((t.price / est - 1) * 1000) / 10, firm: sure && lv < 3 && U.list.every(x => x.kind !== '透天'), house: U.list.some(x => x.kind === '透天') };
  }
  // 附近實價登錄：房屋依路段、土地依地段，保留官方的總面積、單價、車位、分區與備註
  const KINDS = [...TYPES, '店面', '辦公商業大樓', '廠辦', '工廠', '農舍', '倉庫', '其他'];
  function lot(s, city, town) {
    let a = norm(String(s || '').split(/[：:/]/).find(x => x.includes('段'))).replace(/巿/g, '市').replace(/^.*元[)）]/, '');
    const w = ward(city, town) || /區$/.test(town) && norm(town);
    for (let p; (p = [city, '臺' + city, w].find(x => x && a.startsWith(x)));) a = a.slice(p.length);      // 去掉開頭重複的縣市與行政區
    const m = a.match(/^(.*?段(?:[^\d段]*小段)?)\D{0,2}(\d+(?:-\d+)?)?/); return m ? { sec: m[1], no: m[2] || '' } : null;
  }
  // 物件 → 要查的路段或地段
  function spot(t) {
    if (t.kind !== '土地') { const d = door(t); return d?.road ? { land: false, name: d.road, town: d.town, own: d.no.slice(d.road.length), keys: [d.key] } : null; }
    const a = (t.lands?.length ? t.lands.map(x => x.addr) : t.lots?.length ? t.lots.map(x => x[0]) : [t.addr]).map(s => lot(s, t.city, t.town)).filter(Boolean); if (!a.length) return null;
    const secs = [...new Set(a.map(x => x.sec))], town = ward(t.city, t.town); return { land: true, name: secs.join('、'), town, own: a.map(x => x.sec + x.no), keys: secs.map(x => t.city + town + x) };
  }
  const odd = s => SKIP.test(s.replace(/臺/g, '台'));      // 備註有「陽台」也有「陽臺」
  const zone = (u, z, k) => k || z || ({ 住: '住宅區', 商: '商業區', 工: '工業區', 農: '農業區' })[u] || u.replace(/^都市[：:]/, '').replace(/^其他[：:]/, '') || '未註明';
  function deals(items, today) {
    const since = `${+today.slice(0, 4) - RANGE}${today.slice(4)}`, want = new Map(), towns = new Set(), seen = new Map(), NEW = 30;
    for (const t of items) { const s = spot(t); if (s) { for (const k of s.keys) want.set((s.land ? 'l' : 'b') + k, t.city); towns.add((s.land ? 'l' : 'b') + t.city + s.town); } }
    const late = {}, keep = (k, x) => { const a = late[k] ??= new Map(); a.set(x.id, x); if (a.size > NEW * 8) late[k] = new Map([...a].sort((p, q) => p[1].date < q[1].date ? 1 : -1).slice(0, NEW * 2)); };      // 每個行政區另留最近成交
    return {
      add(x, city) {
        const { g, v, n } = sheet(x);
        for (const r of g.slice(1)) {
          const what = v(r, '交易標的'), land = what === '土地'; if (!land && !what.startsWith('房地')) continue;
          const date = day(v(r, '交易年月日')), total = n(r, '總價元'); if (!date || date < since || date > today || !total) continue;
          const t0 = v(r, '鄉鎮市區'), at = city + ward(city, t0), s = v(r, '土地位置建物門牌'), note = v(r, '備註').replace(/[；;\s]+$/, ''), cnt = v(r, '交易筆棟數'), id = v(r, '編號'), base = { id, city, date, total: Math.round(total / 1e3) / 10, u: n(r, '單價元平方公尺') }; let o;
          if (land) { const a = lot(s, city, t0), m = n(r, '土地移轉總面積平方公尺'); if (!a || !m) continue;
            o = { ...base, key: 'l' + at + a.sec, area: 'l' + at, at: a.sec, no: a.no, row: [+m.toFixed(1), zone(v(r, '都市土地使用分區'), v(r, '非都市土地使用分區'), v(r, '非都市土地使用編定')), +(cnt.match(/土地(\d+)/) || [])[1] || 1, note.slice(0, 80)] }; o.u ||= Math.round(total / m); }
          else { const a = addr(s, city, t0), ty = v(r, '建物型態').replace(/\(.*/, ''), b = v(r, '建築完成年月'), lv = norm(v(r, '移轉層次')), many = +(cnt.match(/建物(\d+)/) || [])[1] || 1; if (!a.road) continue;
            o = { ...base, key: 'b' + at + a.road, area: 'b' + at, at: a.road, no: a.no.slice(a.road.length), row: [a.fl || +(lv.match(/^(\d+)層$/) || [])[1] || 0, Math.max(0, KINDS.includes(ty) ? KINDS.indexOf(ty) : KINDS.length - 1), +n(r, '建物移轉總面積平方公尺').toFixed(1), +n(r, '主建物面積').toFixed(1), /車位/.test(what) ? Math.round(n(r, '車位總價元') / 1e4) || -1 : 0, b.length >= 6 ? +b.slice(0, -4) + 1911 : 0, many, note.slice(0, 80)] }; }
          if (want.has(o.key)) seen.set(id, o); else seen.delete(id);
          if (towns.has(o.area) && !odd(note)) keep(o.area, o);
        }
      },
      // 每個縣市一份：b、l 是路段與地段的成交，tb、tl 是行政區最近成交。空陣列代表查過但沒有成交
      out() {
        const F = {}, code = Object.fromEntries(Object.entries(CITY).map(([k, v]) => [v, k])), file = c => F[code[c]] ??= { since, to: '', b: {}, l: {}, tb: {}, tl: {} }, by = (x, y) => x.date < y.date ? 1 : x.date > y.date ? -1 : x.id < y.id ? 1 : -1;
        for (const [k, c] of want) if (code[c]) file(c)[k[0]][k.slice(1)] = [];
        for (const o of [...seen.values()].sort(by)) { const f = file(o.city); f[o.key[0]][o.key.slice(1)].push([o.no, o.date, o.total, o.u, ...o.row]); }
        for (const [k, m] of Object.entries(late)) { const a = [...m.values()].sort(by).slice(0, NEW); file(a[0].city)['t' + k[0]][k.slice(1)] = a.map(o => [o.at + (o.key[0] === 'l' ? ' ' : '') + o.no, o.date, o.total, o.u, ...o.row]); }
        const to = [...seen.values()].reduce((m, o) => o.date > m ? o.date : m, ''); for (const f of Object.values(F)) f.to = to; return F;
      },
    };
  }
  // rel：0 同門牌／同地號、1 同巷弄／同母號、2 同巷、3 同路段／同地段、4 同行政區；gap：門牌號差距（巷口位置以巷號計）
  function nearby(t, D) {
    const s = spot(t); if (!s) return null; const k = s.land ? 'l' : 'b', rows = s.keys.flatMap(x => (D?.[k][x] || []).map(c => [s.land ? x.slice((t.city + s.town).length) : '', c])), area = D?.['t' + k][t.city + s.town] || [];
    const place = x => { const [, l, a, n] = x.match(/^(?:(\d+)巷)?(?:(\d+)弄)?(\d+)?/) || []; return { l: +l || 0, a: +a || 0, n: +n || 0 }; }, o = s.land ? null : place(s.own), mom = x => x.replace(/-\d+$/, '');
    const row = ([sec, c], far) => { const x = { at: far ? '' : s.land ? sec : s.name, no: c[0], date: c[1], total: c[2] * 1e4, u: c[3], rel: 4, gap: null };
      if (s.land) { Object.assign(x, { m: c[4], zone: c[5], many: c[6], note: c[7] }); if (!far) x.rel = s.own.includes(sec + c[0]) ? 0 : s.own.some(y => mom(y) === mom(sec + c[0])) ? 1 : 3; }
      else { Object.assign(x, { fl: c[4], type: c[5], m: c[6], main: c[7], car: c[8], built: c[9], many: c[10], note: c[11] }); x.um = x.main >= 10 && x.car >= 0 ? (x.total - x.car * 1e4) / x.main : 0;
        if (!far) { const p = place(c[0]), lane = o.l && p.l === o.l; x.rel = !s.own ? 3 : c[0] === s.own ? 0 : lane && p.a === o.a ? 1 : lane ? 2 : 3; x.gap = !(p.l || p.n) || !(o.l || o.n) ? null : x.rel === 3 ? Math.abs((p.l || p.n) - (o.l || o.n)) : Math.abs(p.n - o.n); } }      // 「某某新村21號」這類不是路段門牌，遠近不明
      x.odd = odd(x.note) || !x.u || !s.land && (x.car < 0 || x.many > 1); return x; };
    const sort = (a, b) => a.rel - b.rel || (a.gap ?? 1e9) - (b.gap ?? 1e9) || (a.date < b.date ? 1 : -1);
    return { ...s, city: t.city, known: s.keys.some(x => D?.[k][x]), list: [...rows.map(x => row(x)).sort(sort), ...area.map(c => row(['', c], true))] };
  }
  root.Market = { CITY, TYPES, norm, addr, mapAddr, parse, unzip, collect, history, facts, door, pick, classify, units, keys, build, value, spot, deals, nearby, KINDS, median };
})(typeof window === 'undefined' ? globalThis : window);
