// 國有財產署、行政執行署開放資料的整理。瀏覽器與 Node 共用。
(function (root) {
  const num = v => Math.round((parseFloat(v) || 0) * 100) / 100, tw = s => String(s || '').trim().replace(/台/g, '臺');
  const iso = s => { const [y, m, d] = s.split(/[\/-]/); return `${+y + 1911}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`; };
  function place(mark) { const s = tw(mark), m = s.match(/^(..[縣市])((?:前鎮|平鎮|左鎮|新市)區|.{1,3}?[鄉鎮市區])(.*)$/); return m ? [m[1], m[2] === m[1] ? '' : m[2], m[3]] : [s.slice(0, 3), '', s.slice(3)]; }
  const lot = s => s.replace(/(\d+)-(\d+)(地號|建號)/g, (_, a, b, c) => +b ? `${+a}-${+b}${c}` : +a + c);
  function unsold(rows) {
    const out = new Map();
    for (const r of rows) { const k = [r.name, r['bid-no'], r['bid-date']].join('|'), [city, town, rest] = place(r.address);
      if (!out.has(k)) out.set(k, { org: '國產署' + r.name, no: r['bid-no'].replace('國有非公用不動產', ''), date: iso(r['bid-date']), city, town, lots: [] });
      out.get(k).lots.push([lot(rest), num(r['area-sub']), r.purp || r.type, num(r['pprc-total'])]); }
    return [...out.values()].sort((a, b) => a.date < b.date ? 1 : -1);
  }
  // 同一批號、標號的多筆地號與建號屬於同一標，底價只算一次
  function sales(rows, failed) {
    const seen = {}, out = new Map();
    for (const t of failed) for (const l of t.lots) (seen[t.city + t.town + l[0]] ??= new Set()).add(t.date);
    for (const r of rows) {
      const id = ['f', r.name, r.year, r['batch-no'], r.number].join('-'), [city, town, rest] = place(r.mark);
      if (!out.has(id)) { const memo = (r.memo || '').replace(/<br\s*\/?>/g, '\n').trim(), door = memo.match(/門牌[為：:]?\s*([^（(，,。、\n]{3,30}?號[^（(，,。、\n國]{0,10})/), main = memo.match(/主建物面積([\d.]+)平方公尺/);
        out.set(id, { id, src: 'fnp', org: '國產署' + r.name, no: `${r.year}年第${r['batch-no']}批第${r.number}標`, date: r['bid-date'], post: r['post-date'], city, town, door: door ? door[1].trim() : '',
          // 註明不得作住宅的辦公室，不拿住宅成交來比
          main: main && !/無容許作一般住宅|不得作住宅/.test(memo) ? +main[1] : 0, price: Math.round(num(r['base-price'])), deposit: Math.round(num(r.earnest)), stop: !['', '0'].includes(r.stop), memo, docs: [r['bulletin-url'], r['notice-url'], r['sample-url']], img: r.code, lots: [] }); }
      out.get(id).lots.push([lot(rest), num(r.area), r.use]);
    }
    for (const t of out.values()) { const h = t.lots.filter(l => l[0].endsWith('建號'));
      t.kind = h.length ? '房地' : '土地'; t.m2 = h.length ? Math.max(...h.map(l => l[1])) : num(t.lots.reduce((s, l) => s + l[1], 0));
      if (!t.main && h.length === 1 && !/無容許作一般住宅|不得作住宅/.test(t.memo)) t.main = h[0][1];
      t.share = /持分|權利範圍|應有部分/.test(t.memo);
      t.failed = [...new Set(t.lots.filter(l => !(h.length && l[0].endsWith('地號'))).flatMap(l => [...(seen[t.city + t.town + l[0]] || [])]))].filter(d => d !== t.date).sort(); }
    return [...out.values()].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1);
  }
  function sold(rows, since = '2024-01-01') {
    return rows.filter(r => num(r['拍賣底價']) && iso(r['拍定日期']) >= since).map(r => ({ src: 'moj', org: '行政執行署' + tw(r['分署別']), date: iso(r['拍定日期']), no: `${r['執行案號-年度']}年第${r['執行案號-流水號'].replace(/^0+/, '')}號${r['標別'] ? ` ${r['標別']}標` : ''}`, city: tw(r['縣市']), town: r['鄉鎮區'], addr: r['地址'], kind: r['拍賣類別'], m2: num(r['面積-平方公尺']), round: r['拍次'], how: r['用途'], base: Math.round(num(r['拍賣底價'])), price: Math.round(num(r['拍定金額'])), url: r['網址'] })).sort((a, b) => a.date < b.date ? 1 : -1);
  }
  root.Official = { unsold, sales, sold };
})(typeof window === 'undefined' ? globalThis : window);
