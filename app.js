{
const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const P = 0.3025, d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const get = (k, z, s = localStorage) => { try { return JSON.parse(s.getItem(k)) ?? z; } catch { return z; } };
const put = (k, v, s = localStorage) => { try { s.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const wan = n => n >= 1e8 ? (n / 1e8).toFixed(2) + ' 億' : (n / 1e4).toLocaleString('zh-TW', { maximumFractionDigits: n < 1e6 ? 1 : 0 }) + ' 萬';
const yuan = n => Math.round(n).toLocaleString('zh-TW') + ' 元', ping = m => (m * P).toLocaleString('zh-TW', { maximumFractionDigits: 2 }) + ' 坪';
const md = s => { const [, m, x] = s.split('-'); return `${+m}/${+x}`; }, wk = s => '週' + '日一二三四五六'[new Date(s + 'T00:00').getDay()];
const left = s => Math.round((new Date(s + 'T00:00') - new Date(today + 'T00:00')) / 864e5), url = u => /^https:\/\//.test(u || '') ? esc(u) : '#';
const median = a => { a = [...a].sort((x, y) => x - y); const h = a.length >> 1; return a.length ? a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2 : 0; };
let MK = null, BL = {}, uni = [], items = [], sold = [], uns = [], meta = {}, track = get('ap.track', {}), day = '', n = 30, sn = 30, un = 30, view = 'sale', open = null, mode = 'list', shown = [];

// 每坪只在面積可信時才算：應有部分不明、或持分土地的標示面積都不算
const unit = t => t.price0 || !t.m2 || t.unsure || (t.src === 'fnp' && t.kind === '土地' && t.share) || (t.src === 'court' && t.kind === '土地' && !t.whole) ? null : t.price / (t.m2 * P);
const firstOf = t => t.parts?.length ? t.parts : t.lands?.length ? t.lands : t.lots?.length ? t.lots.map(l => ({ addr: l[0] })) : [{ addr: t.addr || '未載明地址' }];
const name = t => { const p = firstOf(t), a = t.door || p[0].addr, n = t.n || p.length; return (a.startsWith(t.city) ? a : t.city + t.town + a) + (!t.door && n > 1 ? ` 等${n}筆` : ''); };
const text = t => [name(t), t.no, t.org, t.city, t.town, ...['parts', 'lands'].flatMap(k => (t[k] || []).map(p => p.addr)), ...(t.lots || []).map(l => l[0])].join(' ');
const roundNo = t => +(String(t.round || '').match(/\d+/) || [0])[0] || { 一: 1, 二: 2, 三: 3, 四: 4 }[(String(t.round || '').match(/^第([一二三四])拍/) || [])[1]] || 0;
const F = ['q', 'src', 'city', 'town', 'type', 'state', 'r1', 'r2', 'g1', 'g2', 'a1', 'a2', 'l1', 'l2', 'p1', 'p2', 'u1', 'u2', 'sp', 'sort'], INIT = { state: 'wait', r1: '1', r2: '4', sort: 'date' }, C = ['base', 'up', 'dep', 'loan', 'rate', 'yr', 'tax', 'etc'].map(x => 'c-' + x);
const fill = (id, list) => { const v = $(id).value; $(id).innerHTML = '<option value="">全部' + [...new Set(list)].filter(Boolean).sort((a, b) => a.localeCompare(b, 'zh-TW')).map(x => `<option>${esc(x)}`).join(''); $(id).value = v; if ($(id).selectedIndex < 0) $(id).value = ''; };

// 把待標、應買、拍定、未標脫整理成同一種資料，並標上拍賣情況、種類、屋齡
const plus = (s, m) => { const x = new Date(s + 'T12:00'); x.setMonth(x.getMonth() + m); return x.toISOString().slice(0, 10); };
// 應買公告的日期有的法院填公告日、有的填截止日：晚於今天的就是截止日
const until = t => t.date > today ? t.date : plus(t.date, 3);
function unify() {
  const y = +today.slice(0, 4), won = new Set(sold.map(t => t.org + t.no + t.date));
  const live = items.filter(t => t.date >= today || !won.has(t.org + t.no + t.date)).map(t => (t.state = t.stop ? 'stop' : t.buy ? (until(t) >= today ? 'buy' : 'other') : t.date >= today ? 'wait' : left(t.date) >= -10 ? 'other' : 'fail', t.guess = t.state === 'fail' || (t.state === 'other' && !t.buy), t));
  const done = sold.map((t, i) => ({ ...t, id: `s-${t.org}-${t.no}-${t.date}-${t.price}-${t.base}-${t.addr}`, state: t.how ? 'sold' : 'other', got: t.price, price: t.base, kind: t.kind === '土地' ? '土地' : '房地', parts: t.kind === '土地' ? [] : [{ addr: t.addr, m2: t.m2 }], lands: t.kind === '土地' ? [{ addr: t.addr, m2: t.m2 }] : [], lm2: t.kind === '土地' ? t.m2 : t.lm2 }));
  const gone = uns.map(t => ({ ...t, id: `u-${t.org}-${t.no}-${t.lots[0][0]}`, src: 'fnp', state: 'fail', kind: '土地', price0: true, price: Math.round(t.lots.reduce((s, l) => s + l[1] * l[3], 0)), m2: +t.lots.reduce((s, l) => s + l[1], 0).toFixed(2), memo: '', docs: [], failed: [] }));
  uni = [...live, ...done, ...gone];
  for (const t of uni) { t.k = Market.classify(t, BL, y); if (/凶宅|非自然死亡|自殺|命案/.test(t.memo || '') && !t.k.bad?.length) t.k.bad = [0]; t.hp = t.kind === '土地' ? 0 : t.m2 * P; t.lp = (t.src === 'fnp' ? (t.kind === '土地' ? t.m2 : t.share ? null : t.lots.filter(l => l[0].endsWith('地號')).reduce((s, l) => s + l[1], 0)) : t.lm2 ?? null); if (t.lp != null) t.lp *= P; }
}
const part = t => /部[分份]點交/.test(t.give || ''), KIND = {
  nl: t => t.kind !== '土地', tall: t => t.k.cls === '大樓', car: t => t.k.cls === '大樓' && t.k.park, first: t => t.k.first, apt: t => t.k.cls === '公寓', house: t => t.k.cls === '透天', land: t => t.kind === '土地',
  bad: t => t.k.bad?.length || t.k.near?.length, b: t => t.give === '點交' || part(t), c: t => t.give === '不點交' || part(t), k: t => t.give === '不點交', e: () => false, f: t => t.src === 'moj',
  wait: t => t.state === 'wait', wf: t => t.state === 'wait' || t.state === 'fail', buy: t => t.state === 'buy', fail: t => t.state === 'fail', sold: t => t.state === 'sold', stop: t => t.state === 'stop', other: t => t.state === 'other' };
const vals = () => Object.fromEntries(F.map(i => [i, $(i).value.trim()]));
let noAge = 0, noLand = 0, noUnit = 0;
const within = (x, a, b) => !(a && x < +a || b && x > +b);
function match(t, v, skipDay) {
  if (!skipDay && day && t.date !== day) return false;
  if (v.src && t.src !== v.src || v.city && t.city !== v.city || v.town && t.town !== v.town) return false;
  if (v.type && !KIND[v.type](t) || v.state && !KIND[v.state](t)) return false;
  if ((v.r1 !== '1' || v.r2 !== '4') && !(r => r && r >= +v.r1 && (v.r2 === '4' || r <= +v.r2))(roundNo(t))) return false;
  if (!within(t.price / 1e4, v.p1, v.p2) || (+v.a1 || v.a2) && (t.kind === '土地' || !within(t.hp, v.a1, v.a2))) return false;
  if (v.sp && !(v.sp === 'failed' ? (t.failed || []).length : v.sp.startsWith('off') ? t.mv?.firm && t.mv.off <= -v.sp.slice(3) : t[v.sp])) return false;
  if (v.q && !v.q.replace(/台/g, '臺').split(/\s+/).every(k => text(t).includes(k))) return false;
  if (+v.l1 || v.l2) { if (t.lp == null) { noLand++; return false; } if (!within(t.lp, v.l1, v.l2)) return false; }
  if (+v.u1 || v.u2) { const u = unit(t); if (u == null) { noUnit++; return false; } if (!within(u / 1e4, v.u1, v.u2)) return false; }
  if (+v.g1 || v.g2) { if (t.kind === '土地') return false; if (t.k.age == null) { noAge++; return false; } if (!within(t.k.age, v.g1, v.g2)) return false; }
  return true;
}
function tips(v, a) {
  const o = [], has = x => v.type === x || v.state === x;
  if (has('bad')) o.push('疑似凶宅是比對實價登錄備註，看同門牌過去成交時是否註記非自然死亡等情形，並分開標示同一戶和同棟他戶。沒有列出不代表沒有發生過，投標前請看公告全文並向管委會或鄰里查詢。');
  if (has('e')) o.push('金拍屋由台灣金融資產服務公司受法院委託辦理，沒有開放資料，本站未收錄。請到<a href="https://www.tfasc.com.tw/">該公司網站</a>查詢。');
  if (has('f')) o.push(`法務部行政執行署只開放拍定紀錄${v.state === 'wait' ? '，請把拍賣情況改成「全部」或「得標與承受」查看' : ''}。待標案件的官方查詢要輸入驗證碼，請到<a href="https://www.tpkonsale.moj.gov.tw/">行政執行署拍賣查詢</a>。`);
  if (v.state === 'fail' || v.state === 'wf') o.push('流標包含國有財產署公布的未標脫土地（價格為公告現值），以及開標超過 10 天仍沒有拍定紀錄的法院案件（推定）。');
  if (v.state === 'other') o.push('其他包含剛開標、結果還沒公布的案件，應買期限可能已過的案件，以及官方未註明拍定方式的紀錄。');
  if (v.state === 'buy') o.push('公告應買：公告日起三個月內，可依原定條件向法院表示應買。標「約到」的期限是推算，以公告為準。');
  if (['tall', 'car', 'apt', 'house'].includes(v.type)) o.push(`種類優先採用同門牌的成交登錄，查不到時依樓層推定並標「推定」。${v.type === 'car' ? '車位依公告地址或備註判斷，可能有遺漏。' : ''}`);
  if (noUnit) o.push(`另有 ${noUnit.toLocaleString()} 件含持分或面積不明、無法算每坪單價，沒有列入。`); if (noAge) o.push(`另有 ${noAge.toLocaleString()} 件查不到屋齡，沒有列入。`); if (noLand) o.push(`另有 ${noLand.toLocaleString()} 件沒有可用的土地面積，沒有列入。`);
  $('tip').innerHTML = o.join('<br>'); $('tip').hidden = view !== 'sale' || !o.length;
}
const key = t => t.state === 'buy' ? until(t) : t.date, rank = t => ({ wait: 0, buy: 1 })[t.state] ?? 2;
const sorts = { date: (a, b) => rank(a) - rank(b) || (rank(a) > 1 ? b.date.localeCompare(a.date) : key(a).localeCompare(key(b))) || a.price - b.price, price: (a, b) => a.price - b.price, '-price': (a, b) => b.price - a.price, off: (a, b) => (a.mv?.firm ? a.mv.off : 1e9) - (b.mv?.firm ? b.mv.off : 1e9), unit: (a, b) => (unit(a) ?? 1e15) - (unit(b) ?? 1e15), '-m2': (a, b) => b.hp - a.hp, '-lm2': (a, b) => (b.lp || 0) - (a.lp || 0), age: (a, b) => (a.k.age ?? 1e9) - (b.k.age ?? 1e9), post: (a, b) => (b.post || '').localeCompare(a.post || '') };

// 司法院連結：開新分頁直達該案；有公告檔名時可直接開 PDF
const ext = (href, label, cls = '') => `<a${cls && ` class="${cls}"`} href="${esc(href)}" target="_blank" rel="noopener">${label}</a>`;
const courtLink = t => { const u = t.src === 'court' && Court.link(t); return u ? '　' + ext(u, '看公告') : ''; };
function courtActs(t) {
  const u = Court.link(t), p = Court.pdf(t);
  return (p ? ext(p, '看公告全文（PDF）', 'btn go') : '') + (u ? ext(u, '到司法院看這一案', p ? 'btn' : 'btn go') : ext(Court.HOME, '到司法院查公告', p ? 'btn' : 'btn go')) + '<button data-a="no">複製案號</button>';
}
function courtHelp(t) {
  if (!Court.link(t)) return '使用情形請用案號到司法院系統看公告全文。';
  const gone = !t.got && ['fail', 'other', 'stop'].includes(t.state);
  return `按「到司法院看這一案」會直接列出這個案號${t.got ? '的拍定結果' : `，再點${t.mark ? `標別 ${esc(t.mark)} 的` : ''}地址就是公告全文`}。${gone ? '開標日已過或停拍的案件，司法院可能已經下架。' : ''}顯示「查無資料」時，可改到${ext(Court.HOME, '司法院查詢首頁')}自行查詢。`;
}

const LV = ['', '同棟', '同路段', '同行政區'], gap = v => Math.abs(v.off) < 3 ? '與行情相近' : `${v.off < 0 ? '低於' : '高於'}行情 ${Math.abs(v.off).toFixed(0)}%`;
const chip = v => !v?.est ? '' : v.firm ? `<b class="${v.off <= -3 ? 'low' : v.off >= 3 ? 'hot' : ''}">${gap(v)}（${LV[v.lv]} ${v.n} 筆）</b>` : `<span class="soft">行情粗估 ${wan(v.est)}</span>`;
function market(v) {
  if (!v) return ''; const h = '<h3 style="margin-block:18px 6px">實價登錄行情</h3>';
  if (v.why) return `${h}<p class="soft">${esc(v.why)}，不估行情。</p>`;
  return `${h}<p><b>估計市價 ${wan(v.est)}</b>，底價${v.firm ? gap(v) : `約為市價的 ${Math.round(100 + v.off)}%`}。依${LV[v.lv]}近兩年 ${v.n} 筆成交的中位數計算。</p>${v.firm ? '' : `<p class="hot">${v.house ? '透天厝的土地大小差異大' : '附近沒有足夠的相近坪數成交'}，這個估價只能粗略參考。</p>`}
<p class="small soft">用主建物面積估算，不含公設。沒有調整樓層、屋齡、屋況與占用情形。</p>`;
}
// 附近實價登錄：點開物件時載入該縣市的成交，房屋看路段、土地看地段
const TOWN = ['同行政區最近成交', c => c.rel === 4], NEAR = { near: ['附近（同巷或相差 100 號內）', c => c.rel < 3 || c.rel < 4 && c.gap != null && c.gap <= 100], same: ['同門牌', c => c.rel === 0], road: ['整條路段', c => c.rel < 4], town: TOWN }, LNEAR = { same: ['同地號或同母號', c => c.rel < 2], road: ['整個地段', c => c.rel < 4], town: TOWN };
const NTYPE = { '': ['全部種類', () => true], apt: ['公寓', c => c.type === 0], tall: ['華廈、大樓、套房', c => c.type > 0 && c.type < 4], house: ['透天厝', c => c.type === 4], etc: ['店面、辦公、廠房等', c => c.type > 4] };
const ZONE = z => /道路|交通|公園|學校|文教|綠地|公共|機關|廣場|停車|水利|河川|溝|墳墓|殯葬|特定目的/.test(z) ? 'pub' : /農|養殖/.test(z) ? 'farm' : /丁種|工業/.test(z) ? 'ind' : /住|商|[甲乙丙]種建築|鄉村區/.test(z) ? 'home' : /林業|保護|保育|保安|國土|山坡/.test(z) ? 'wood' : 'etc';
const LTYPE = { '': ['全部分區', () => true], ...Object.fromEntries([['home', '住宅、商業與建地'], ['farm', '農地'], ['ind', '工業用地'], ['wood', '林地與保護區'], ['pub', '道路與公共設施用地'], ['etc', '其他或未註明']].map(([k, x]) => [k, [x, c => ZONE(c.zone) === k]])) };
const hasNear = t => !!Market.spot(t), sec = s => s.replace(/(\d)段/g, (_, n) => '零一二三四五六七八九'[n] + '段'), per = u => u / P < 1e4 ? yuan(u / P) : wan(u / P), ymd = s => s.replace(/-/g, '/');
const CODE = Object.fromEntries(Object.entries(Market.CITY).map(([k, v]) => [v, k])), DL = {};
const deals = city => DL[city] ??= !CODE[city] ? Promise.resolve(null) : fetch(`data/deals/${CODE[city]}.json`).then(r => { if (r.ok) return r.json(); if (r.status === 404) return null; throw 0; }).catch(e => { delete DL[city]; throw e; });
let nr = null;
async function nearOpen(t, go) {
  const box = $('near'); if (!hasNear(t)) return; box.hidden = false; box.innerHTML = '<h3 style="margin-block:18px 6px">附近實價登錄</h3><p class="soft">載入中</p>'; if (go) box.scrollIntoView({ block: 'start' });
  let D; try { D = await deals(t.city); } catch { if (open === t) box.innerHTML = '<h3 style="margin-block:18px 6px">附近實價登錄</h3><p>載入失敗。<button data-a="near">再試一次</button></p>'; return; }
  if (open !== t) return; const d = Market.nearby(t, D), N = d.land ? LNEAR : NEAR, T = d.land ? LTYPE : NTYPE;
  nr = { t, d, D, N, T, n: 10, type: d.land ? '' : { 公寓: 'apt', 大樓: 'tall', 透天: 'house' }[t.k?.cls] || '' };
  const first = () => (d.land ? ['road', 'town'] : ['near', 'road', 'town']).find(r => d.list.some(c => !c.odd && N[r][1](c) && T[nr.type][1](c)));
  nr.range = first() || ''; if (nr.range !== 'near' && nr.type) { const k = nr.type; nr.type = ''; const r = first(); if (r && r !== nr.range) nr.range = r; else nr.type = k; }      // 沒有同種類的成交就放寬
  nr.range ||= 'road'; nearDraw(); if (go) box.scrollIntoView({ block: 'start' });
}
function nearDraw() {
  const { t, d, D, N, T, range, type } = nr, all = d.list.filter(N[range][1]), a = all.filter(T[type][1]), ok = a.filter(c => !c.odd), mid = (l, f) => Market.median(l.map(f));
  const opt = (o, v, l) => Object.entries(o).map(([k, x]) => [k, x[0], l.filter(x[1]).length]).filter(x => x[2] || !x[0] || x[0] === v).map(x => `<option value="${x[0]}"${x[0] === v ? ' selected' : ''}>${x[1]}（${x[2]}）`).join('');
  const rel = c => c.rel === 4 ? '同行政區' : ['同門牌', '同巷弄', '同巷', ''][c.rel] || (c.gap == null ? '同路段' : c.gap <= 2 ? '相鄰' : `差 ${c.gap} 號`), sm = x => x ? `<br><span class="small soft">${x}</span>` : '';
  const main = ok.filter(c => c.um), mine = unit(t), base = mine ? `這件${t.got ? '的拍賣底價' : '底價'}每坪約 ${per(mine * P)}${d.land ? '' : '，也是只算主建物'}。` : '';
  const sum = !ok.length ? '' : d.land && !type ? `<b>每坪中位數</b>：${Object.entries(LTYPE).slice(1).map(([, [x, f]]) => [x, ok.filter(f)]).filter(x => x[1].length).map(([x, l]) => `${x} <b>${per(mid(l, c => c.u))}</b>（${l.length} 筆）`).join('，')}。${base}`
    : `<b>${ok.length} 筆一般成交，每坪中位數 ${per(mid(ok, c => c.u))}</b>${d.land ? `。${base}` : `（含公設）${main.length ? `，只算主建物是 ${per(mid(main, c => c.um))}` : ''}。${t.src === 'court' ? base : ''}`}`;
  const flag = c => c.note ? `<br><span class="small${c.odd ? ' hot' : ' soft'}">${c.odd ? '特殊交易：' : ''}${esc(c.note)}</span>` : c.odd && c.many > 1 && !d.land ? '<br><span class="small hot">特殊交易：多戶一起成交</span>' : '';
  const cells = d.land ? c => [ymd(c.date), `${esc(sec(c.at + c.no))}${c.no ? '地號' : ''}${c.rel < 2 ? `<br><b class="small">${c.rel ? '和本件同母號' : '和本件同地號'}</b>` : ''}${sm(esc(c.zone) + (c.many > 1 ? `，共 ${c.many} 筆土地` : ''))}${flag(c)}`, ping(c.m), wan(c.total), c.u ? per(c.u) : '—']
    : c => [ymd(c.date), `${esc(sec(c.at + c.no))}${c.fl ? ` <span style="white-space:nowrap">${c.fl}樓</span>` : ''}${sm(esc(Market.KINDS[c.type]) + (c.built ? `，${c.built} 年完工` : ''))}${flag(c)}`, rel(c), ping(c.m) + sm(c.main ? `主建物 ${ping(c.main)}` : ''), wan(c.total) + sm(c.car > 0 ? `含車位 ${wan(c.car * 1e4)}` : c.car < 0 ? '含車位，未拆價' : ''), (c.u ? per(c.u) : '—') + sm(c.um ? `主建物 ${per(c.um)}` : '')];
  const what = d.land ? '地段' : '路段', none = !D || !d.known ? `還沒有這個${what}的成交資料。新公告的${what}要等下次更新實價登錄（每月三次）才會有。` : !d.list.some(c => c.rel < 4) ? `這個${what}近兩年沒有成交。` : '';
  $('near').innerHTML = `<h3 style="margin-block:18px 6px">附近實價登錄：${esc(d.town + sec(d.name))}</h3>${none ? `<p>${none}${d.list.length ? '下面是同行政區的最近成交，只能粗略參考。' : ''}</p>` : ''}${d.list.length ? `<div class="f" style="margin-block:6px 10px"><label>範圍<select data-n="range">${opt(N, range, d.list)}</select></label><label>${d.land ? '分區' : '種類'}<select data-n="type">${opt(T, type, all)}</select></label></div>
<p>${sum || (a.length ? '這個條件只有特殊交易，不計算中位數。' : '這個條件沒有成交，請放寬範圍或' + (d.land ? '分區。' : '種類。'))}</p>
${a.length ? table(d.land ? ['成交日', '地號', '面積', '總價', '每坪單價'] : ['成交日', '門牌', '遠近', '總面積', '總價', '每坪單價'], a.slice(0, nr.n).map(cells)) : ''}${a.length > nr.n ? `<button data-a="nmore" style="margin-top:10px">再顯示 20 筆（共 ${a.length} 筆）</button>` : ''}
<p class="small soft">內政部實價登錄，${ymd(D.since)} 到 ${ymd(D.to)}。「特殊交易」是備註親友、持分、債務、瑕疵、增建等情形，或車位沒有拆價，不計入中位數。${d.land ? '同母號是同一塊地分割出來的地號，地號相近不一定相鄰。' : '遠近依門牌號推算，不是實際距離。每坪單價已扣除車位；法拍底價只算主建物，要和「主建物」那個數字比。'}</p>` : ''}`;
}
const when = t => { const l = left(t.date); return { wait: l ? `剩 ${l} 天` : '今天開標', buy: `應買${t.date > today ? '到' : '約到'} ${md(until(t))}`, stop: '停拍或撤回', sold: t.how || '拍定', fail: t.guess ? '推定流標' : '未標脫', other: t.buy ? '應買期限可能已過' : t.guess ? '等待公布結果' : '結果未註明' }[t.state]; };
const facts = t => { const k = t.k || {}; return [t.kind === '土地' ? '土地' : k.cls ? `${k.cls}${k.first ? '一樓' : ''}${k.sure ? '' : '（推定）'}` : '', k.age != null ? `屋齡約 ${k.age} 年` : '', k.park ? '含車位' : '']; };
function card(t) {
  const l = left(t.date), u = unit(t), tags = [...facts(t)], court = t.src === 'court' && t.state !== 'sold';
  if (!court) tags.push(t.lots?.find(x => x[2])?.[2]);
  if (t.hp) tags.push(`${t.src === 'fnp' ? '主要建號' : '房屋'} ${ping(t.m2)}`); if (t.lp) tags.push(`土地 ${ping(t.lp / P)}`);
  const up = t.got ? (t.got / t.price - 1) * 100 : 0;
  return `<article class="it"><div class="when"><b class="num">${t.date.slice(0, 4) < today.slice(0, 4) ? t.date.slice(0, 7).replace('-', '/') : md(t.date)}</b><span>${wk(t.date)}</span> <span class="${t.state === 'wait' && l < 4 || t.state === 'stop' ? 'hot' : 'soft'}">${when(t)}</span></div>
<div><button class="plate" data-o="${esc(t.id)}">${esc(name(t))}</button><div class="tags">${Geo.badgeHtml(t)}${tags.filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('')}${chip(t.mv)}</div><p class="small soft">${esc(t.org)}　${esc(t.no)}${t.mark ? '　標別 ' + esc(t.mark) : ''}${t.post ? '　公告 ' + md(t.post) : ''}${courtLink(t)}${hasNear(t) ? `　<button class="lk" data-near="${esc(t.id)}">附近實價</button>` : ''}</p>${view === 'track' && track[t.id]?.note ? `<p>筆記：${esc(track[t.id].note)}</p>` : ''}${view === 'track' && track[t.id]?.hist?.length > 1 ? `<p class="small">底價歷程：${esc(histText(track[t.id]))}${track[t.id].firstPrice > t.price ? `（已降 ${((1 - t.price / track[t.id].firstPrice) * 100).toFixed(1)}%）` : ''}</p>` : ''}</div>
<div class="cost"><b class="num">${wan(t.got || t.price)}</b><span class="small soft num">${t.got ? `底價 ${wan(t.price)}，${up < 0 ? '' : '+'}${up.toFixed(1)}%` : t.price0 ? '公告現值' : u ? `每坪約 ${wan(u)}` : '含持分，不計每坪'}</span><button class="star" data-s="${esc(t.id)}" aria-pressed="${!!track[t.id]}">${track[t.id] ? '追蹤中' : '追蹤'}</button></div></article>`;
}
function list() {
  noAge = noLand = noUnit = 0; const v = vals(), find = k => uni.find(t => t.id === k);
  let a = view === 'track' ? Object.keys(track).map(k => find(k) || { state: 'other', k: {}, ...track[k].item }) : view === 'news' ? uni.filter(t => t.state === 'wait' && t.post) : uni.filter(t => match(t, v));
  a.sort(view === 'news' ? sorts.post : sorts[view === 'track' ? 'date' : v.sort] || sorts.date);
  $('count').innerHTML = view === 'track' ? `<b>${a.length}</b> 筆追蹤中` : `<b>${a.length.toLocaleString()}</b> 件${day && view === 'sale' ? `，只看 ${md(day)} 開標 <button id="allday">看全部日期</button>` : v.state === 'wait' || view === 'news' ? '尚未開標' : '符合條件'}`;
  shown = a;
  $('mapwrap').hidden = mode !== 'map'; $('list').hidden = mode === 'map';
  if (mode === 'map') Geo.drawMap($('mapwrap'), a, { name, wan, when }); else Geo.stopMap();
  $('list').innerHTML = a.slice(0, n).map(card).join('') || `<p style="padding-block:30px">${view === 'track' ? '還沒有追蹤物件。在投標總表按「追蹤」就會出現在這裡。' : uni.some(t => t.state === 'wait') ? '沒有符合條件的物件，請放寬條件或更換拍賣情況。' : '收錄的物件都已過開標日，請更新資料或匯入最新法院公告。'}</p>`; tips(v, a);
  $('next').hidden = mode === 'map' || a.length <= n; $('sortl').hidden = view !== 'sale'; $('tn').textContent = Object.keys(track).length ? ` ${Object.keys(track).length}` : '';
}
function strip() {
  const m = {}, v = { ...vals(), ...(['', 'wf'].includes($('state').value) && { state: 'wait' }) }; for (const t of uni) if (t.state === 'wait' && match(t, v, true)) (m[t.date] ??= { court: 0, fnp: 0 })[t.src]++;
  const k = Object.keys(m).sort(), top = Math.max(1, ...k.map(x => m[x].court + m[x].fnp)), all = k.reduce((s, x) => s + m[x].court + m[x].fnp, 0);
  const wkN = k.filter(x => left(x) <= 7).reduce((s, x) => s + m[x].court + m[x].fnp, 0);
  $('dh').textContent = all ? `未來七天有 ${wkN} 件開標` : '目前沒有符合條件的開標日';
  $('strip').innerHTML = k.map(x => `<button class="day num" data-d="${x}" aria-pressed="${x === day}" aria-label="${md(x)} 法院 ${m[x].court} 件，國有 ${m[x].fnp} 件"><b>${m[x].court + m[x].fnp}</b><i style="height:${m[x].court / top * 110}px"></i><i style="height:${m[x].fnp / top * 110}px"></i><span><strong>${md(x)}</strong><br>${wk(x)}</span></button>`).join('');
}
function sale() { fill('town', uni.filter(t => t.city === $('city').value).map(t => t.town)); strip(); list(); }

const table = (h, rows) => `<table class="stack"><thead><tr>${h.map(x => `<th${/價|值|面積/.test(x) ? ' class="r"' : ''}>${x}`).join('')}</thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td data-l="${h[i]}"${/價|值|面積/.test(h[i]) ? ' class="r num"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
function results() {
  const s = $('ssrc').value, c = $('scity').value, k = $('skind').value, q = $('sq').value.trim().replace(/台/g, '臺'), up = t => (t.price / t.base - 1) * 100;
  const a = sold.filter(t => (!s || t.src === s) && (!k || (t.kind === '土地') === (k === 'l')) && (!q || (t.addr + t.no + t.city).includes(q))), b = a.filter(t => !c || t.city === c), pc = v => (v < 0 ? '' : '+') + v.toFixed(1) + '%';
  $('med').textContent = b.length ? pc(median(b.map(up))) : '沒有資料'; $('medt').textContent = `${c || '全部縣市'} ${b.length.toLocaleString()} 件，成交價比底價的中位數`;
  const g = {}; a.forEach(t => (g[t.city] ??= []).push(up(t))); const r = Object.entries(g).filter(x => x[1].length >= 10).map(([x, v]) => [x, median(v), v.length]).sort((x, y) => y[1] - x[1]).slice(0, 8), top = Math.max(1, ...r.map(x => x[1]));
  $('cb').innerHTML = r.map(x => `<div class="rb num"><span>${esc(x[0])}</span><i style="width:${Math.max(1, x[1] / top * 100)}%"></i><span>${pc(x[1])}，${x[2]} 件</span></div>`).join('') + '<p class="small soft">件數滿 10 件才列出，最多 8 個縣市。</p>';
  $('stab').innerHTML = table(['日期', '地址', '面積', '底價', '成交價', '來源'], b.slice(0, sn).map(t => [t.date.replace(/-/g, '/'), `${esc(t.addr.startsWith(t.city) ? t.addr : t.city + t.town + t.addr)}${t.n > 1 ? ` 等${t.n}筆` : ''}<br><span class="small soft">${esc(t.kind)}　${esc(t.how)}</span>`, ping(t.m2), wan(t.base), `<b>${wan(t.price)}</b><br><span class="small">${pc(up(t))}</span>`, `${esc(t.org)}<br><span class="small">${t.url ? `<a href="${url(t.url)}">${esc(t.no)}</a>` : esc(t.no) + courtLink(t)}</span>`]));
  $('snext').hidden = b.length <= sn;
}
function unsoldView() {
  const c = $('ucity').value, q = $('uq').value.trim().replace(/台/g, '臺'), a = uns.filter(t => (!c || t.city === c) && (!q || (t.city + t.town + t.no + t.lots.map(l => l[0])).includes(q)));
  $('ucount').innerHTML = `<b>${a.length}</b> 標`;
  $('utab').innerHTML = table(['開標日', '土地', '分區', '持分面積', '公告現值', '標號'], a.slice(0, un).map(t => [t.date.replace(/-/g, '/'), esc(t.city + t.town) + t.lots.map(l => esc(l[0])).join('、'), esc([...new Set(t.lots.map(l => l[2]).filter(Boolean))].join('、')), ping(t.lots.reduce((s, l) => s + l[1], 0)), wan(t.lots.reduce((s, l) => s + l[1] * l[3], 0)), `${esc(t.org)}<br><span class="small">${esc(t.no)}</span>`]));
  $('unext').hidden = a.length <= un;
}
function calc() {
  const [base, up, dep, loan, rate, yr, tax, etc] = C.map(i => +$(i).value.replace(/,/g, '') || 0), bid = base * (1 + up / 100), D = dep || base * .2, L = bid * loan / 100, r = rate / 1200, m = yr * 12, pay = !m ? 0 : r ? L * r / (1 - (1 + r) ** -m) : L / m, t = tax * .06;
  $('o-cash').textContent = yuan(bid - L + t + etc);
  $('o').innerHTML = [['預計投標價', bid], ['投標前先備保證金', D], ['得標後補繳尾款', Math.max(0, bid - D)], ['其中貸款', L], ['契稅估算', t], ['每月本息', pay]].map(x => `<dt>${x[0]}</dt><dd>${yuan(x[1])}</dd>`).join('');
}
function detail(id, go) {
  const t = uni.find(x => x.id === id) || (track[id] && { state: 'other', k: {}, ...track[id].item }); if (!t) return; open = t;
  const court = t.src === 'court', where = [t.door, ...(t.parts || []).map(p => p.addr)].map(a => Market.mapAddr(a, t.city, t.town)).find(Boolean) || '', k = t.k || {};
  const kv = [[t.price0 ? '公告現值' : '底價', `<b>${yuan(t.price)}</b>${unit(t) ? `，每坪約 ${wan(unit(t))}` : ''}`], ...(t.got ? [['成交價', `<b>${yuan(t.got)}</b>`]] : []), ['拍賣情況', esc(when(t))], ...(t.got || t.price0 ? [] : [['保證金', t.deposit ? yuan(t.deposit) : '依法院公告']]), [t.buy ? (t.date > today ? '應買截止日' : '應買公告日') : '開標日', `${t.date.replace(/-/g, '/')} ${wk(t.date)}${t.round && !t.buy ? '，' + esc(t.round) : ''}`], [court ? '法院' : '機關', esc(t.org)], [t.src === 'fnp' ? '標號' : '案號', esc(t.no) + (t.sec ? `（${esc(t.sec)}）` : '') + (t.mark ? `，標別 ${esc(t.mark)}` : '')]];
  if (t.kind !== '土地') kv.push(['種類', `${esc(k.cls || '無法判斷')}${k.sure ? `，同門牌登錄為${esc(k.type || k.cls)}${k.floors ? `，共 ${k.floors} 層` : ''}` : '，依樓層推定'}`], ['屋齡', k.age != null ? `約 ${k.age} 年（${k.built} 年完工，依實價登錄）` : '查不到同門牌的登錄，請看謄本']);
  if (k.bad?.length) kv.push(['凶宅註記', `<span class="hot">${k.bad[0] ? `同門牌${k.bad.filter(Boolean).join('、')}年成交備註` : '公告備註'}提到非自然死亡等情形，請自行查證</span>`]);
  else if (k.near?.length) kv.push(['凶宅註記', `同門牌${k.near.map(x => `${x[0] ? x[0] + '樓' : '未註明樓層'}（${x[1]}年）`).join('、')}的成交備註提到非自然死亡等情形，不是這一戶`]);
  if (track[id]?.hist?.length > 1) kv.push(['底價歷程', esc(histText(track[id])) + (track[id].firstPrice > t.price ? `（已降 ${((1 - t.price / track[id].firstPrice) * 100).toFixed(1)}%）` : '')]);
  if (court && !t.got) kv.push(['點交', esc(t.give || '未註明')], ['空屋註記', t.empty ? '本標別有空屋或空地' : '未註記'], ['通訊投標', t.mail ? '可' : '否']);
  else if (t.failed?.length) kv.push(['未標脫紀錄', t.failed.map(x => x.replace(/-/g, '/')).join('、')]);
  $('dlg').innerHTML = `<div class="dh"><h2 id="dt" tabindex="-1" autofocus style="outline:0">${esc(name(t))}</h2><button class="x" data-a="x" aria-label="關閉詳情">✕</button></div><div class="db"><div class="tags" style="margin:0 0 12px">${Geo.badgeHtml(t)}</div><dl class="kv">${kv.map(x => `<dt>${x[0]}</dt><dd>${x[1]}</dd>`).join('')}</dl>
${!t.lots ? [['建物', t.parts], ['土地', t.lands]].filter(x => x[1]?.length).map(x => table([x[0], '登記面積', '權利範圍'], x[1].map(p => [esc(p.addr), ping(p.m2), esc(p.right || (t.got ? '面積已計入持分' : '未註明'))]))).join('') : table(['標示', '標示面積', '使用分區'], t.lots.map(l => [esc(l[0]), ping(l[1]), esc(l[2])]))}
${(() => { const rel = uni.filter(x => x.org === t.org && x.no === t.no && x.id !== t.id).sort((p, q) => p.date.localeCompare(q.date)); return rel.length ? `<h3 style="margin-block:18px 6px">歷次拍賣紀錄（同案號）</h3>` + table(['日期', '拍次／結果', '底價', '成交價'], [...rel, t].sort((p, q) => p.date.localeCompare(q.date)).map(x => [x.date.replace(/-/g, '/'), esc(x.got ? (x.how || '拍定') : x.round || when(x)) + (x.id === t.id ? '（本件）' : ''), wan(x.price), x.got ? wan(x.got) : '—'])) + '<p class="small soft">依本站收錄的公告與拍定紀錄整理，早期拍次可能未收錄。</p>' : ''; })()}
${market(t.mv)}
<div id="near" hidden></div><div id="env"><p class="small soft">周邊環境距離查詢中…</p></div>
${court ? '<p class="small soft" style="margin-top:8px">房屋面積只算主建物，不含公共設施。' + courtHelp(t) + '</p>' : t.memo ? `<h3 style="margin-block:16px 6px">公告備註</h3><div class="memo">${esc(t.memo)}</div>` : ''}
<div class="acts">${court ? courtActs(t) : t.src === 'moj' ? `<a class="btn go" href="${url(t.url)}">行政執行署公告</a><button data-a="no">複製案號</button>` : ['招標公告', '投標須知', '投標單'].map((x, i) => t.docs[i] ? `<a class="btn${i ? '' : ' go'}" href="${url(t.docs[i])}">${x}</a>` : '').join('') + (t.img ? `<a class="btn" href="${url(t.img)}">位置圖或照片</a>` : '')}
${where ? ext(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where)}`, 'Google 地圖', 'btn') : ''}<a class="btn" href="https://maps.nlsc.gov.tw/">國土測繪圖查地號</a><button data-a="calc">帶入試算</button></div>
${where ? `<p class="small soft">地圖查詢：${esc(where)}。要看街景，在電腦上把地圖右下角的小黃人拖到標記旁的路上。</p>` : ''}
<label>我的筆記（輸入後自動加入追蹤）<textarea id="note" rows="3">${esc(track[id]?.note || '')}</textarea></label><div class="acts"><button class="star" data-s="${esc(id)}" aria-pressed="${!!track[id]}">${track[id] ? '追蹤中' : '追蹤'}</button><button data-a="x">關閉</button><span id="dmsg" role="status"></span></div></div>`;
  if (!$('dlg').open) $('dlg').showModal(); nearOpen(t, go); Geo.env(t).then(h => { if (open === t && $('env')) $('env').innerHTML = h; });
}
const keyOf = t => t.src === 'court' ? `c|${t.org}|${t.no}|${t.mark || ''}` : `f|${t.city}|${t.town}|${firstOf(t)[0].addr}`;
const histText = x => (x.hist || []).map(h => `${h.d.replace(/-/g, '/')} ${wan(h.p)}`).join(' → ');
function trackHist() {
  let changed = false;
  for (const id of Object.keys(track)) {
    const x = track[id]; if (!x.item) continue;
    x.key ??= keyOf(x.item); x.since ??= today; x.firstPrice ??= x.item.price; x.hist ??= [{ d: x.since, p: x.firstPrice }];
    let t = uni.find(u => u.id === id);
    if (!t || keyOf(t) !== x.key) { const m = uni.filter(u => u.state === 'wait' && keyOf(u) === x.key).sort((p, q) => p.date.localeCompare(q.date))[0]; if (m) { if (m.id !== id) { track[m.id] = x; delete track[id]; changed = true; } t = m; } }
    if (t && t.price !== x.hist.at(-1).p) { x.hist.push({ d: today, p: t.price }); changed = true; }
    if (t) x.item = t;
  }
  if (changed) put('ap.track', track);
}
function star(id) { if (track[id]) delete track[id]; else { const t = uni.find(t => t.id === id) || open; track[id] = { note: '', item: t, key: keyOf(t), since: today, firstPrice: t.price, hist: [{ d: today, p: t.price }] }; } put('ap.track', track); list(); document.querySelectorAll('#dlg [data-s]').forEach(b => { b.setAttribute('aria-pressed', !!track[id]); b.textContent = track[id] ? '追蹤中' : '追蹤'; }); }
function merge(base, extra) { const k = t => t.id || [t.org, t.no, t.date, t.base, t.price, t.addr].join(), m = new Map(base.map((t, i) => [t.id || k(t) + '#' + i, t])), have = new Set(base.map(k)); extra.forEach(t => { if (t.id) m.set(t.id, t); else if (!have.has(k(t))) m.set(k(t), t); }); return [...m.values()]; }
function take(r) {
  if (!r.sales.length && !r.sold.length) { $('imsg').textContent = '沒有讀到法拍資料。請確認複製的範圍包含「法院名稱、案號」那幾欄。'; return; }
  const old = get('ap.court', { sales: [], sold: [] }), now = { sales: merge(old.sales.filter(t => t.date >= today), r.sales), sold: merge(old.sold, r.sold) }, ok = put('ap.court', now);
  items = merge(items, r.sales); sold = merge(sold, r.sold).sort((a, b) => b.date.localeCompare(a.date)); cities(); refresh(); trackHist(); list();
  $('imsg').textContent = `已匯入 ${r.sales.length} 件拍賣公告、${r.sold.length} 件拍定結果。${ok ? '' : '瀏覽器空間不足，重新整理後要再匯入。'}`;
}
function cities() { fill('city', [...items, ...sold, ...uns].map(t => t.city)); fill('scity', sold.map(t => t.city)); fill('ucity', uns.map(t => t.city)); }
const price = () => { unify(); uni.forEach(t => t.mv = MK && ['wait', 'buy', 'stop'].includes(t.state) ? Market.value(t, MK) : null); };
const refresh = () => { price(); sale(); results(); unsoldView(); calc(); };
const save = () => put('ap.form', Object.fromEntries([...F, ...C].map(i => [i, $(i).value])), sessionStorage);
function route() {
  const h = location.hash.slice(1); view = document.querySelector(`nav a[href="#${CSS.escape(h)}"]`) ? h : 'sale'; n = 30;
  document.querySelectorAll('[data-v]').forEach(s => s.hidden = !s.dataset.v.split(' ').includes(view));
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); list();
}

addEventListener('hashchange', route);
$('ff').addEventListener('submit', e => { e.preventDefault(); n = 30; sale(); });
$('ff').addEventListener('input', e => { if (e.target.id === 'city') $('town').value = ''; n = 30; sale(); save(); });
$('clear').onclick = () => { F.slice(0, -1).forEach(i => $(i).value = INIT[i] || ''); day = ''; sale(); save(); };
$('sort').onchange = () => { n = 30; list(); save(); };
const setMode = m => { mode = m; $('vlist').setAttribute('aria-pressed', m === 'list'); $('vmap').setAttribute('aria-pressed', m === 'map'); list(); };
$('vlist').onclick = () => setMode('list'); $('vmap').onclick = () => setMode('map');
$('next').onclick = () => { n += 30; list(); }; $('snext').onclick = () => { sn += 30; results(); }; $('unext').onclick = () => { un += 30; unsoldView(); };
['ssrc', 'scity', 'skind', 'sq'].forEach(i => $(i).addEventListener('input', () => { sn = 30; results(); })); ['ucity', 'uq'].forEach(i => $(i).addEventListener('input', () => { un = 30; unsoldView(); }));
C.forEach(i => $(i).addEventListener('input', () => { calc(); save(); }));
$('strip').onclick = e => { const b = e.target.closest('[data-d]'); if (b) { day = day === b.dataset.d ? '' : b.dataset.d; n = 30; strip(); list(); } };
document.addEventListener('click', e => { const o = e.target.closest('[data-o]'), s = e.target.closest('[data-s]'); const x = e.target.closest('[data-near]'); if (x) detail(x.dataset.near, true); if (o) detail(o.dataset.o); if (s) star(s.dataset.s); if (e.target.id === 'allday') { day = ''; strip(); list(); } });
$('dlg').addEventListener('click', async e => {
  if (e.target === $('dlg')) return $('dlg').close(); const a = e.target.dataset.a;
  if (a === 'x') $('dlg').close();
  if (a === 'near') nearOpen(open);
  if (a === 'nmore') { nr.n += 20; nearDraw(); }
  if (a === 'no') try { await navigator.clipboard.writeText(open.no); $('dmsg').textContent = '已複製案號'; } catch { $('dmsg').textContent = '無法複製，請手動選取案號'; }
  if (a === 'calc') { $('c-base').value = open.price; $('c-dep').value = open.deposit || ''; $('cfor').textContent = `已帶入：${name(open)}`; $('dlg').close(); location.hash = 'calc'; calc(); save(); }
});
$('dlg').addEventListener('change', e => { const k = e.target.dataset.n; if (k) { nr[k] = e.target.value; nr.n = 10; if (k === 'range' && !nr.d.list.some(c => nr.N[nr.range][1](c) && nr.T[nr.type][1](c))) nr.type = ''; nearDraw(); $('near').querySelector(`[data-n=${k}]`).focus(); } });
$('dlg').addEventListener('input', e => { if (e.target.id === 'note') { track[open.id] = { ...track[open.id], item: open, note: e.target.value, key: track[open.id]?.key || keyOf(open), since: track[open.id]?.since || today, firstPrice: track[open.id]?.firstPrice ?? open.price, hist: track[open.id]?.hist || [{ d: today, p: open.price }] }; put('ap.track', track); list(); } });
$('texport').onclick = () => { const s = JSON.stringify({ app: 'taiwan-auction-notices', version: 1, exportedAt: new Date().toISOString(), track }, null, 2), u = URL.createObjectURL(new Blob([s], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = `拍屋追蹤清單-${today}.json`; a.click(); URL.revokeObjectURL(u); $('cmsg').textContent = `已匯出 ${Object.keys(track).length} 筆`; };
$('timport').onclick = () => $('tfile').click();
$('tfile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const j = JSON.parse(await f.text()), src = j.track || j; if (!src || typeof src !== 'object') throw 0; let add = 0, upd = 0; for (const [id, x] of Object.entries(src)) { if (!x || !x.item) continue; if (!track[id]) { track[id] = x; add++; } else { const cur = track[id], hist = [...(cur.hist || []), ...(x.hist || [])].filter((h, i, arr) => arr.findIndex(y => y.d === h.d && y.p === h.p) === i).sort((p, q) => p.d.localeCompare(q.d)); track[id] = { ...x, ...cur, note: cur.note || x.note || '', since: [cur.since, x.since].filter(Boolean).sort()[0], firstPrice: cur.firstPrice ?? x.firstPrice, hist }; upd++; } } trackHist(); put('ap.track', track); list(); $('cmsg').textContent = `匯入完成：新增 ${add} 筆、更新 ${upd} 筆`; } catch { $('cmsg').textContent = '匯入失敗，請確認是匯出的追蹤清單檔'; } };
$('copy').onclick = async () => { const s = Object.values(track).map(x => [x.item.date, name(x.item), yuan(x.item.price), x.item.org, x.item.no, x.note].join('\t')).join('\n'); try { await navigator.clipboard.writeText(s); $('cmsg').textContent = '已複製，可貼到試算表'; } catch { $('cmsg').textContent = '瀏覽器不允許複製'; } };
$('drop').addEventListener('paste', e => { e.preventDefault(); take(Court.fromHTML(e.clipboardData.getData('text/html'))); });
$('drop').addEventListener('beforeinput', e => e.preventDefault());
$('file').onchange = async e => {
  const f = e.target.files[0]; if (!f) return; $('imsg').textContent = '讀取中';
  try {
    if (!window.XLSX) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
    const b = XLSX.read(await f.arrayBuffer(), { cellDates: false }); take(Court.fromSheet(XLSX.utils.sheet_to_json(b.Sheets[b.SheetNames[0]], { header: 1, raw: false })));
  } catch { $('imsg').textContent = '這個檔案打不開，請改用複製表格的方式。'; }
  e.target.value = '';
};
$('iclear').onclick = () => { put('ap.court', { sales: [], sold: [] }); $('imsg').textContent = '已清除，重新整理後生效。'; };

(async () => {
  try {
    const J = f => fetch('data/' + f).then(r => { if (!r.ok) throw 0; return r.json(); });
    const [c, f, cs, ms, u, m, mk, bl] = await Promise.all(['court.json', 'fnp.json', 'court-sold.json', 'moj-sold.json', 'unsold.json', 'meta.json', 'market.json', 'buildings.json'].map(J)), mine = get('ap.court', { sales: [], sold: [] });
    items = merge([...c, ...f], mine.sales); fetch('data/geo.json').then(r => r.ok ? r.json() : {}).then(g => { Geo.setData(g); if (mode === 'map') list(); }).catch(() => {}); sold = merge([...cs, ...ms], mine.sold).sort((a, b) => b.date.localeCompare(a.date)); uns = u; meta = m; MK = mk; BL = bl;
    cities(); const v = get('ap.form', {}, sessionStorage); if (v.city) { $('city').value = v.city; fill('town', uni.filter(t => t.city === v.city).map(t => t.town)); }
    for (const i of [...F, ...C]) if (v[i] != null) $(i).value = v[i];
    if (innerWidth < 700) $('more').open = false;
    $('asof').textContent = `更新日期：國有財產署 ${md(m.fnp)}，法院公告 ${md(m.court)}，實價登錄 ${md(m.price)}`;
    $('cover').textContent = `內建的法院公告收錄到 ${md(m.courtTo)} 開標，之後的請自行匯入。`;
    $('sdesc').textContent = `法院拍定結果（${md(cs.at(-1).date)} 到 ${md(cs[0].date)}）與行政執行署拍定紀錄（${ms.at(-1).date.slice(0, 7).replace('-', '/')} 到 ${ms[0].date.slice(0, 7).replace('-', '/')}）。`;
    const od = '<a href="https://data.gov.tw/license">政府資料開放授權條款第1版</a>';
    $('srcs').innerHTML = [['國有不動產標售', '財政部國有財產署，<a href="https://data.gov.tw/dataset/9655">國有非公用財產標售不動產資訊</a>', od, `${f.length} 標，${md(m.fnp)} 取得`], ['國有土地未標脫', '財政部國有財產署，<a href="https://data.gov.tw/dataset/9659">國有非公用土地未標脫資訊</a>', od, `${u.length} 標，最近一年`], ['法院法拍屋與拍定結果', '司法院，<a href="https://aomp109.judicial.gov.tw/judbp/wkw/WHD1A02.htm">法拍屋查詢系統</a>', '<a href="https://www.judicial.gov.tw/tw/cp-1327-84674-d8e05-1.html">司法院網站資料開放宣告</a>', `${c.length} 件公告（含應買與停拍）、${cs.length} 件拍定，${md(m.court)} 查詢`], ['行政執行署拍定紀錄', '法務部行政執行署，<a href="https://data.gov.tw/dataset/' + (+m.mojId || 177921) + '">已拍定不動產資料</a>', od, `${ms.length} 件，按季公布`], ['實價登錄行情', '內政部，<a href="https://plvr.land.moi.gov.tw/DownloadOpenData">不動產成交案件實際資訊開放資料</a>', od, `${mk.n.toLocaleString()} 筆住宅成交，${mk.since.replace(/-/g, '/')} 到 ${mk.to.replace(/-/g, '/')}；已排除親友、債務、增建等特殊交易。附近實價登錄另外收錄土地、店面與特殊交易。屋齡、種類與凶宅註記取自 101 年起同門牌的登錄`], ['地圖座標', '臺北市政府民政局<a href="https://data.gov.tw/dataset/155472">臺北市門牌位置數值資料</a>、新北市政府民政局<a href="https://data.gov.tw/dataset/168887">新北市門牌位置數值資料</a>比對門牌；查不到時以 OpenStreetMap 路段位置代替並標約略', od + '；OpenStreetMap 依 <a href="https://www.openstreetmap.org/copyright">ODbL</a>', '地圖圖釘與環境距離的座標'], ['地圖底圖與周邊設施', '<a href="https://www.openstreetmap.org/">OpenStreetMap</a> 圖磚與 Overpass 即時查詢（捷運、公車、學校、醫院等設施）', '<a href="https://www.openstreetmap.org/copyright">ODbL</a>，© OpenStreetMap 貢獻者', '地圖模式與詳情的環境距離；學區無可靠開放資料，未收錄']].map(r => `<tr>${r.map((x, i) => `<td data-l="${['內容', '來源', '授權', '收錄範圍'][i]}">${x}</td>`).join('')}</tr>`).join('');
    refresh(); trackHist(); list();
  } catch { $('count').textContent = '資料載入失敗，請重新整理。若是在自己電腦開啟，請依 README 啟動本機網站。'; }
  route();
})();
}
