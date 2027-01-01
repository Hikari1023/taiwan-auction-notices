// 司法院法拍公告的欄位解析。網站匯入與產生 data/court.json 都用這一支。
(function (root) {
  const iso = s => { const m = String(s).match(/(\d{2,3})[\/.-]?(\d{2})[\/.-]?(\d{2})/); return m ? `${+m[1] + 1911}-${m[2]}-${m[3]}` : ''; };
  const money = s => +String(s).replace(/[^\d]/g, '') || 0;
  const clean = s => String(s || '').replace(/[\u3000\u00a0]/g, ' ').trim();
  // 「6分之1」→ 1/6；「200萬分之4萬0896」→ 40896/2000000；「全部」→ 1
  const cnt = s => { const m = String(s).match(/^(?:(\d+)億)?(?:(\d+)萬)?(\d*)$/); return m ? (+m[1] || 0) * 1e8 + (+m[2] || 0) * 1e4 + (+m[3] || 0) : 0; };
  const share = s => { if (/全部/.test(s)) return 1; const m = s.match(/([\d億萬]+)\s*分之\s*([\d億萬]+)/); if (!m) return null; const a = cnt(m[1]), b = cnt(m[2]); return a && b && b <= a ? b / a : null; };
  // 土地列：「崇文段 小段 169號 … x 全部、土地拍賣底價」；房屋列用大寫 X
  const isLand = cell => /土地拍賣底價/.test(cell) || (!/建物拍賣底價/.test(cell) && /段\s.*小段/.test(cell.split('\n')[0]) && /\)\s*x\s/.test(cell));
  const land = p => ({ ...p, addr: p.addr.replace(/\s小段\s*/, '').replace(/\s+/g, '').replace(/號$/, '地號') });
  const area = l => +l.reduce((a, p) => a + p.m2 * (p.share ?? 0), 0).toFixed(2);
  const place = s => { const [city, town] = clean(s).split(/\s+/); return [(city || '').replace('台', '臺'), town || '']; };
  function part(cell) {
    const [addr, ...rest] = clean(cell).split('\n'), t = rest.join(' ');
    const m2 = +(t.match(/([\d.]+)\s*平方公尺/) || [])[1] || 0, right = clean((t.match(/[Xx×]\s*(.+?)(?:\s*(?:建物|土地)?拍賣底價|\s*拍定金額|$)/) || [])[1]);
    return { addr: clean(addr), m2, right, share: share(right) };
  }
  // 檔名帶上傳時間：/cyd/11511/30132239950.008.pdf → 115 年 11 月 30 日
  const posted = f => { const m = String(f).match(/\/(\d{3})(\d{2})\/(\d{2})\d{6}/); return m ? iso(m[1] + '/' + m[2] + '/' + m[3]) : ''; };

  // 公告 PDF 檔名；停拍等沒有檔案的列會是空字串或 undefined
  const pdfName = f => /^\/\w+\/\d+\/[\w.-]+\.pdf$/i.test(f || '') ? f : '';

  // 直達司法院該案的網址：用查詢頁給電子看板 QR code 的網址參數（ek 有值就直接查詢），不必再輸入條件
  const BASE = 'https://aomp109.judicial.gov.tw/judbp/wkw/', HOME = BASE + 'WHD1A02.htm';
  const CODE = { 臺北: 'TPD', 新北: 'PCD', 士林: 'SLD', 桃園: 'TYD', 新竹: 'SCD', 苗栗: 'MLD', 臺中: 'TCD', 南投: 'NTD', 彰化: 'CHD', 雲林: 'ULD', 嘉義: 'CYD', 臺南: 'TND', 橋頭: 'CTD', 高雄: 'KSD', 屏東: 'PTD', 臺東: 'TTD', 花蓮: 'HLD', 宜蘭: 'ILD', 基隆: 'KLD', 澎湖: 'PHD', 金門: 'KMD', 連江: 'LCD' };
  // saletype：1 一般程序、4 應買公告、5 拍定價格。案號或法院認不出來時回傳空字串
  function link(t) {
    const m = String(t.no || '').match(/^(\d+)(.+?)字第0*(\d+)號/), c = CODE[(String(t.org || '').replace(/台/g, '臺').match(/^(?:臺灣|福建)(.+)地方法院$/) || [])[1]];
    return m && c ? `${BASE}WHD1A02/V2.htm?` + new URLSearchParams({ ek: 'Y', court: c, crmyy: m[1], crmid: m[2], crmno: m[3], proptype: 'C51C52', saletype: t.got || t.how ? '5' : t.buy ? '4' : '1' }) : '';
  }
  const pdf = t => pdfName(t.file) && `${BASE}WHD1A02/DO_VIEWPDF.htm?filenm=${t.file}`;

  // r: [法院, 案號\n股別, 日期\n拍次, 縣市 鄉鎮, 地址\n面積, 總底價, 點交, 空屋, 標別, 備註, 通訊投標, 檔名]
  // mode：wait 一般拍賣；buy 應買公告（公告日起三個月內可應買）
  function sales(rows, mode = 'wait') {
    const out = new Map();
    for (const r of rows) {
      const [no, sec] = clean(r[1]).split('\n'), [d, round] = clean(r[2]).split('\n'), [city, town] = place(r[3]);
      const date = iso(d), mark = clean(r[8]), price = money(r[5]);
      if (!date || !price) continue;
      const id = [mode === 'buy' ? 'b' : 'c', clean(r[0]).replace(/\s/g, ''), no, mark, date].join('-');
      if (!out.has(id)) out.set(id, { id, src: 'court', org: clean(r[0]).replace(/\s/g, ''), no: no.replace(/第0+/, '第'), sec: clean(sec).replace(/[()（）]/g, ''),
        date, post: posted(r[11]), round: clean(round), mark, city, town, price, give: clean(r[6]), empty: !!clean(r[7]), mail: clean(r[10]) === '是', ...(pdfName(r[11]) && { file: r[11] }), ...(mode === 'buy' && { buy: true }), kind: '房地', parts: [], lands: [] });
      const t = out.get(id), L = isLand(r[4]), p = L ? land(part(r[4])) : part(r[4]), to = L ? t.lands : t.parts;
      if (/停拍|撤回|延緩|暫緩/.test(r[9])) t.stop = true;
      if (!to.some(x => x.addr === p.addr && x.m2 === p.m2 && x.right === p.right)) to.push(p);
    }
    for (const t of out.values()) {
      if (!t.parts.length) t.kind = '土地'; const main = t.parts.length ? t.parts : t.lands;
      t.m2 = area(main); t.lm2 = area(t.lands); t.whole = main.every(p => p.share === 1); t.unsure = main.some(p => p.share == null);
    }
    return [...out.values()].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1);
  }
  // r: [法院, 案號\n股別, 日期, 縣市 鄉鎮, 地址\n面積, 總底價, 總拍定價]
  function sold(rows) {
    const out = new Map();
    for (const r of rows) {
      const no = clean(r[1]).split('\n')[0].replace(/第0+/, '第'), [city, town] = place(r[3]), L = isLand(r[4]), p = L ? land(part(r[4])) : part(r[4]), date = iso(r[2]), base = money(r[5]), price = money(r[6]);
      if (!date || !price) continue;
      const id = [r[0], no, date, base, price].join();
      const t = out.get(id) || { src: 'court', org: clean(r[0]).replace(/\s/g, ''), date, no, city, town, addr: '', kind: '土地', m2: 0, lm2: 0, how: '拍定', base, price, n: 0 };
      const a = p.m2 * (p.share ?? 0);
      if (L) { t.lm2 = +(t.lm2 + a).toFixed(2); if (!t.addr) t.addr = p.addr; } else { if (t.kind === '土地') { t.kind = '房地'; t.addr = p.addr; t.n = 0; } t.m2 = +(t.m2 + a).toFixed(2); }
      if (!L || t.kind === '土地') t.n++; out.set(id, t);
    }
    for (const t of out.values()) if (t.kind === '土地') t.m2 = t.lm2;
    return [...out.values()].sort((a, b) => a.date < b.date ? 1 : -1);
  }
  // 從司法院查詢結果頁複製的表格（text/html）→ 列
  function fromHTML(html) {
    const c3 = []; const doc = new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, '\n'), 'text/html'), a = [], b = [];
    for (const tr of doc.querySelectorAll('tr')) {
      const c = [...tr.cells].map(td => td.textContent.replace(/[ \t]+/g, ' ').replace(/ ?\n[\n ]*/g, '\n').trim());
      if (!/法院/.test(c[1] || '') || !/字第/.test(c[2] || '')) continue;
      const f = tr.querySelector('[data-filenm]'), s = c.slice(1); s[0] = s[0].replace(/\n/g, '');
      if (/拍$|特別程序/.test(s[2])) (/特別程序/.test(s[2]) ? c3 : a).push([s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[8], s[10], s[11], f ? f.dataset.filenm : '']);
      else b.push(s.slice(0, 7));
    }
    return { sales: [...sales(a), ...sales(c3, 'buy')], sold: sold(b) };
  }
  // 試算表（查詢結果另存 Excel）：依標題列文字找欄位
  function fromSheet(grid) {
    const h = grid.findIndex(r => r.some(c => /案號/.test(c)) && r.some(c => /底價/.test(c)));
    if (h < 0) return { sales: [], sold: [] };
    const find = re => grid[h].findIndex(c => re.test(String(c || ''))), at = (r, i) => i < 0 || r[i] == null ? '' : String(r[i]);
    const i = { org: find(/法院/), no: find(/案號/), sec: find(/股別/), date: find(/日期/), round: find(/拍次|拍賣次數/), city: find(/縣市/), town: find(/鄉鎮/), addr: find(/地址|坐落|門牌/), area: find(/面積/), price: find(/總拍賣底價|底價/), got: find(/拍定價/), give: find(/^點交/), empty: find(/空屋|空地/), mark: find(/標別/), memo: find(/備註/), mail: find(/通訊/) };
    const two = (r, x, y) => at(r, x) + (y >= 0 && y !== x ? '\n' + at(r, y) : '');
    const a = [], b = [];
    for (const r of grid.slice(h + 1)) {
      if (!at(r, i.no)) continue;
      const city = at(r, i.city) + (i.town >= 0 && i.town !== i.city ? ' ' + at(r, i.town) : ''), addr = two(r, i.addr, i.area);
      if (i.got >= 0) b.push([at(r, i.org), at(r, i.no), at(r, i.date), city, addr, at(r, i.price), at(r, i.got)]);
      else a.push([at(r, i.org).replace(/\s/g, ''), two(r, i.no, i.sec), two(r, i.date, i.round), city, addr, at(r, i.price), at(r, i.give), at(r, i.empty), at(r, i.mark), at(r, i.memo), at(r, i.mail), '']);
    }
    return { sales: sales(a), sold: sold(b) };
  }
  root.Court = { sales, sold, fromHTML, fromSheet, link, pdf, HOME };
})(typeof window === 'undefined' ? globalThis : window);
