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
let MK = null, items = [], sold = [], uns = [], meta = {}, track = get('ap.track', {}), day = '', n = 30, sn = 30, un = 30, view = 'sale', open = null;

// 每坪只在面積可信時才算：應有部分不明、或持分土地的標示面積都不算
const unit = t => t.m2 && !t.unsure && !(t.src === 'fnp' && t.kind === '土地' && t.share) ? t.price / (t.m2 * P) : null;
const name = t => { if (t.src === 'court') { const a = t.parts[0].addr, pre = t.city + t.town; return (a.startsWith(t.city) ? a : pre + a) + (t.parts.length > 1 ? ` 等${t.parts.length}筆` : ''); }
  return t.city + t.town + (t.door || t.lots[0][0]) + (!t.door && t.lots.length > 1 ? ` 等${t.lots.length}筆` : ''); };
const text = t => [name(t), t.no, t.org, t.city, t.town, ...(t.parts || []).map(p => p.addr), ...(t.lots || []).map(l => l[0])].join(' ');
const roundNo = t => +(String(t.round || '').match(/\d+/) || [0])[0];
const F = ['q', 'src', 'city', 'town', 'kind', 'p1', 'p2', 'a1', 'a2', 'round', 'give', 'sp', 'sort'], C = ['base', 'up', 'dep', 'loan', 'rate', 'yr', 'tax', 'etc'].map(x => 'c-' + x);
const fill = (id, list) => { const v = $(id).value; $(id).innerHTML = '<option value="">全部' + [...new Set(list)].filter(Boolean).sort((a, b) => a.localeCompare(b, 'zh-TW')).map(x => `<option>${esc(x)}`).join(''); $(id).value = v; if ($(id).selectedIndex < 0) $(id).value = ''; };

function match(t, skipDay) {
  const v = Object.fromEntries(F.map(i => [i, $(i).value.trim()])), w = t.price / 1e4, a = t.m2 * P;
  if (t.date < today || (!skipDay && day && t.date !== day)) return false;
  if (v.q && !v.q.replace(/台/g, '臺').split(/\s+/).every(k => text(t).includes(k))) return false;
  if (v.src && t.src !== v.src || v.city && t.city !== v.city || v.town && t.town !== v.town || v.kind && t.kind !== v.kind) return false;
  if (v.p1 && w < +v.p1 || v.p2 && w > +v.p2 || v.a1 && a < +v.a1 || v.a2 && a > +v.a2) return false;
  if (v.round && (v.round === '4' ? roundNo(t) < 4 : roundNo(t) !== +v.round)) return false;
  if (v.give && (t.src !== 'court' || (v.give === 'y' ? t.give !== '點交' : v.give === 'n' ? t.give !== '不點交' : ['點交', '不點交'].includes(t.give)))) return false;
  if (v.sp && !(v.sp === 'failed' ? (t.failed || []).length : v.sp.startsWith('off') ? t.mv?.firm && t.mv.off <= -v.sp.slice(3) : t[v.sp])) return false;
  return true;
}
const sorts = { date: (a, b) => a.date.localeCompare(b.date) || a.price - b.price, price: (a, b) => a.price - b.price, '-price': (a, b) => b.price - a.price, off: (a, b) => (a.mv?.firm ? a.mv.off : 1e9) - (b.mv?.firm ? b.mv.off : 1e9), unit: (a, b) => (unit(a) ?? 1e15) - (unit(b) ?? 1e15), '-m2': (a, b) => b.m2 - a.m2, post: (a, b) => (b.post || '').localeCompare(a.post || '') };

const LV = ['', '同棟', '同路段', '同行政區'], gap = v => Math.abs(v.off) < 3 ? '與行情相近' : `${v.off < 0 ? '低於' : '高於'}行情 ${Math.abs(v.off).toFixed(0)}%`;
const chip = v => !v?.est ? '' : v.firm ? `<b class="${v.off <= -3 ? 'low' : v.off >= 3 ? 'hot' : ''}">${gap(v)}（${LV[v.lv]} ${v.n} 筆）</b>` : `<span class="soft">行情粗估 ${wan(v.est)}</span>`;
function market(v) {
  if (!v) return ''; const h = '<h3 style="margin-block:18px 6px">實價登錄行情</h3>';
  if (v.why) return `${h}<p class="soft">${esc(v.why)}，不估行情。</p>`;
  return `${h}<p><b>估計市價 ${wan(v.est)}</b>，底價${v.firm ? gap(v) : `約為市價的 ${Math.round(100 + v.off)}%`}。依${LV[v.lv]}近兩年 ${v.n} 筆成交的中位數計算。</p>${v.firm ? '' : `<p class="hot">${v.house ? '透天厝的土地大小差異大' : '附近沒有足夠的相近坪數成交'}，這個估價只能粗略參考。</p>`}
${v.near.length ? table(['成交日', '門牌', '主建物面積', '總價', '每坪單價'], v.near.map(c => [c[4].replace(/-/g, '/'), `${esc(c[0] + c[1])}${c[2] ? ` ${c[2]}樓` : ''}<br><span class="small soft">${esc(Market.TYPES[c[3]] || '')}${c[8] ? `，${c[8]} 年完工` : ''}</span>`, ping(c[6]), wan(c[5] * 1e4), wan(c[7] / P)])) : ''}
<p class="small soft">單價是扣除車位後的總價除以主建物面積，會比一般含公設的單價高。沒有調整樓層、屋齡、屋況與占用情形。</p>`;
}
function card(t) {
  const l = left(t.date), u = unit(t), tags = [];
  if (t.src === 'court') { tags.push(t.round, t.give.replace('如備註或使用情形欄所示', '點交情形看備註')); if (!t.whole) tags.push('持分或部分持分'); if (t.empty) tags.push('有空屋或空地'); if (t.mail) tags.push('可通訊投標'); }
  else { tags.push(t.kind, t.lots.find(x => x[2])?.[2]); if (t.kind === '土地' && t.share) tags.push('備註提到持分'); }
  tags.push(`${t.src === 'fnp' && t.kind === '土地' ? '標示面積 ' : t.src === 'fnp' ? '主要建號 ' : '建物 '}${ping(t.m2)}`);
  return `<article class="it"><div class="when"><b class="num">${md(t.date)}</b><span>${wk(t.date)}</span> <span class="${l >= 0 && l < 4 ? 'hot' : 'soft'}">${l < 0 ? '已過開標日' : l ? `剩 ${l} 天` : '今天開標'}</span></div>
<div><button class="plate" data-o="${esc(t.id)}">${esc(name(t))}</button><div class="tags">${tags.filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('')}${(t.failed || []).length ? `<span class="hot">一年內 ${t.failed.length} 次未標脫</span>` : ''}${chip(t.mv)}${dropTag(t)}${t.stop ? '<b class="hot">停標</b>' : ''}</div><p class="small soft">${esc(t.org)}　${esc(t.no)}${t.mark ? '　標別 ' + esc(t.mark) : ''}${t.post ? '　公告 ' + md(t.post) : ''}</p>${view === 'track' ? histLine(t) : ''}${view === 'track' && track[t.id]?.note ? `<p>筆記：${esc(track[t.id].note)}</p>` : ''}</div>
<div class="cost"><b class="num">${wan(t.price)}</b><span class="small soft num">${u ? `每坪約 ${wan(u)}` : '面積含持分，不計每坪'}</span><button class="star" data-s="${esc(t.id)}" aria-pressed="${!!track[t.id]}">${track[t.id] ? '追蹤中' : '追蹤'}</button></div></article>`;
}
function list() {
  let a = view === 'track' ? Object.keys(track).map(k => items.find(t => t.id === k) || track[k].item) : view === 'news' ? items.filter(t => t.date >= today && t.post) : items.filter(t => match(t));
  a.sort(view === 'news' ? sorts.post : sorts[view === 'track' ? 'date' : $('sort').value] || sorts.date);
  $('count').innerHTML = view === 'track' ? `<b>${a.length}</b> 筆追蹤中` : `<b>${a.length.toLocaleString()}</b> 件${day && view === 'sale' ? `，只看 ${md(day)} 開標 <button id="allday">看全部日期</button>` : '尚未開標'}`;
  $('list').innerHTML = a.slice(0, n).map(card).join('') || `<p style="padding-block:30px">${view === 'track' ? '還沒有追蹤物件。在投標總表按「追蹤」就會出現在這裡。' : items.some(t => t.date >= today) ? '沒有符合條件的物件，請放寬價格、坪數或縣市。' : '收錄的物件都已過開標日，請更新資料或匯入最新法院公告。'}</p>`;
  $('next').hidden = a.length <= n; $('sortl').hidden = view !== 'sale'; $('tn').textContent = Object.keys(track).length ? ` ${Object.keys(track).length}` : '';
}
function strip() {
  const m = {}; for (const t of items) if (match(t, true)) (m[t.date] ??= { court: 0, fnp: 0 })[t.src]++;
  const k = Object.keys(m).sort(), top = Math.max(1, ...k.map(x => m[x].court + m[x].fnp)), all = k.reduce((s, x) => s + m[x].court + m[x].fnp, 0);
  const wkN = k.filter(x => left(x) <= 7).reduce((s, x) => s + m[x].court + m[x].fnp, 0);
  $('dh').textContent = all ? `未來七天有 ${wkN} 件開標` : '目前沒有符合條件的開標日';
  $('strip').innerHTML = k.map(x => `<button class="day num" data-d="${x}" aria-pressed="${x === day}" aria-label="${md(x)} 法院 ${m[x].court} 件，國有 ${m[x].fnp} 件"><b>${m[x].court + m[x].fnp}</b><i style="height:${m[x].court / top * 110}px"></i><i style="height:${m[x].fnp / top * 110}px"></i><span><strong>${md(x)}</strong><br>${wk(x)}</span></button>`).join('');
}
function sale() { fill('town', items.filter(t => t.city === $('city').value).map(t => t.town)); strip(); list(); }

const table = (h, rows) => `<table class="stack"><thead><tr>${h.map(x => `<th${/價|值|面積/.test(x) ? ' class="r"' : ''}>${x}`).join('')}</thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td data-l="${h[i]}"${/價|值|面積/.test(h[i]) ? ' class="r num"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
function results() {
  const s = $('ssrc').value, c = $('scity').value, k = $('skind').value, q = $('sq').value.trim().replace(/台/g, '臺'), up = t => (t.price / t.base - 1) * 100;
  const a = sold.filter(t => (!s || t.src === s) && (!k || (t.kind === '土地') === (k === 'l')) && (!q || (t.addr + t.no + t.city).includes(q))), b = a.filter(t => !c || t.city === c), pc = v => (v < 0 ? '' : '+') + v.toFixed(1) + '%';
  $('med').textContent = b.length ? pc(median(b.map(up))) : '沒有資料'; $('medt').textContent = `${c || '全部縣市'} ${b.length.toLocaleString()} 件，成交價比底價的中位數`;
  const g = {}; a.forEach(t => (g[t.city] ??= []).push(up(t))); const r = Object.entries(g).filter(x => x[1].length >= 10).map(([x, v]) => [x, median(v), v.length]).sort((x, y) => y[1] - x[1]).slice(0, 8), top = Math.max(1, ...r.map(x => x[1]));
  $('cb').innerHTML = r.map(x => `<div class="rb num"><span>${esc(x[0])}</span><i style="width:${Math.max(1, x[1] / top * 100)}%"></i><span>${pc(x[1])}，${x[2]} 件</span></div>`).join('') + '<p class="small soft">件數滿 10 件才列出，最多 8 個縣市。</p>';
  $('stab').innerHTML = table(['日期', '地址', '面積', '底價', '成交價', '來源'], b.slice(0, sn).map(t => [t.date.replace(/-/g, '/'), `${esc(t.addr.startsWith(t.city) ? t.addr : t.city + t.town + t.addr)}${t.n > 1 ? ` 等${t.n}筆` : ''}<br><span class="small soft">${esc(t.kind)}　${esc(t.how)}</span>`, ping(t.m2), wan(t.base), `<b>${wan(t.price)}</b><br><span class="small">${pc(up(t))}</span>`, `${esc(t.org)}<br><span class="small">${t.url ? `<a href="${url(t.url)}">${esc(t.no)}</a>` : esc(t.no)}</span>`]));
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
function detail(id) {
  const t = items.find(x => x.id === id) || track[id]?.item; if (!t) return; open = t;
  const court = t.src === 'court', a = court ? t.parts[0].addr : t.door, where = a ? (a.startsWith(t.city) ? a : t.city + t.town + a) : '';
  const kv = [['底價', `<b>${yuan(t.price)}</b>${unit(t) ? `，每坪約 ${wan(unit(t))}` : ''}`], ['保證金', court ? '依法院公告' : yuan(t.deposit)], ['開標日', `${t.date.replace(/-/g, '/')} ${wk(t.date)}${t.round ? '，' + esc(t.round) : ''}`], [court ? '法院' : '機關', esc(t.org)], [court ? '案號' : '標號', esc(t.no) + (t.sec ? `（${esc(t.sec)}）` : '') + (t.mark ? `，標別 ${esc(t.mark)}` : '')]];
  if (court) kv.push(['點交', esc(t.give || '未註明')], ['空屋註記', t.empty ? '本標別有空屋或空地' : '未註記'], ['通訊投標', t.mail ? '可' : '否']);
  else if (t.failed.length) kv.push(['未標脫紀錄', t.failed.map(x => x.replace(/-/g, '/')).join('、')]);
  $('dlg').innerHTML = `<div class="dh"><h2 id="dt" tabindex="-1" autofocus style="outline:0">${esc(name(t))}</h2></div><div class="db"><dl class="kv">${kv.map(x => `<dt>${x[0]}</dt><dd>${x[1]}</dd>`).join('')}</dl>
${court ? table(['建物', '登記面積', '權利範圍'], t.parts.map(p => [esc(p.addr), ping(p.m2), esc(p.right || '未註明')])) : table(['標示', '標示面積', '使用分區'], t.lots.map(l => [esc(l[0]), ping(l[1]), esc(l[2])]))}
${histLine(t)}${market(t.mv)}
${court ? '<p class="small soft" style="margin-top:8px">總底價包含土地。土地筆數與使用情形，請用案號到司法院系統看公告全文。</p>' : t.memo ? `<h3 style="margin-block:16px 6px">公告備註</h3><div class="memo">${esc(t.memo)}</div>` : ''}
<div class="acts">${court ? '<a class="btn go" href="https://aomp109.judicial.gov.tw/judbp/wkw/WHD1A02.htm">到司法院查公告</a><button data-a="no">複製案號</button>' : ['招標公告', '投標須知', '投標單'].map((x, i) => t.docs[i] ? `<a class="btn${i ? '' : ' go'}" href="${url(t.docs[i])}">${x}</a>` : '').join('') + (t.img ? `<a class="btn" href="${url(t.img)}">位置圖或照片</a>` : '')}
${where ? `<a class="btn" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where)}">Google 地圖</a>` : ''}<a class="btn" href="https://maps.nlsc.gov.tw/">國土測繪圖查地號</a><button data-a="calc">帶入試算</button></div>
<label>我的筆記（輸入後自動加入追蹤）<textarea id="note" rows="3">${esc(track[id]?.note || '')}</textarea></label><div class="acts"><button class="star" data-s="${esc(id)}" aria-pressed="${!!track[id]}">${track[id] ? '追蹤中' : '追蹤'}</button><button data-a="x">關閉</button><span id="dmsg" role="status"></span></div></div>`;
  if (!$('dlg').open) $('dlg').showModal();
}
const keyOf = t => !t ? '' : t.src === 'court' ? `c|${t.org}|${t.no}|${t.mark || ''}` : `f|${t.city}|${t.town}|${t.door || (t.lots || []).map(l => l[0]).join(',')}`;
function star(id) { if (track[id]) delete track[id]; else { const it = items.find(t => t.id === id) || open; if (!it) return; track[id] = { note: '', item: it, key: keyOf(it), since: today, firstPrice: it.price, hist: [{ date: today, price: it.price, round: it.round || '' }] }; } put('ap.track', track); list(); document.querySelectorAll('#dlg [data-s]').forEach(b => { b.setAttribute('aria-pressed', !!track[id]); b.textContent = track[id] ? '追蹤中' : '追蹤'; }); }
// 追蹤物件跨拍次比對：法院下一拍 id 會變（開標日不同），以法院+案號+標別認同一物件，底價變了就記入歷程
function trackHist() {
  const byKey = {}; for (const t of items) { const k = keyOf(t); if (!byKey[k] || t.date > byKey[k].date) byKey[k] = t; }
  let ch = false;
  for (const id of Object.keys(track)) {
    const r = track[id]; if (!r) continue;
    r.key ??= keyOf(r.item);
    r.hist ??= [{ date: r.since || today, price: r.firstPrice ?? r.item?.price, round: r.item?.round || '' }];
    r.firstPrice ??= r.hist[0].price;
    const t = byKey[r.key]; if (!t) continue;
    if (r.hist.at(-1).price !== t.price) { r.hist.push({ date: today, price: t.price, round: t.round || '' }); ch = true; }
    if (t.id !== id) { track[t.id] = r; delete track[id]; ch = true; }
    if (r.item?.id !== t.id || r.item?.price !== t.price) ch = true;
    r.item = t;
  }
  if (ch) put('ap.track', track);
}
const dropTag = t => { const r = track[t.id]; if (!r?.firstPrice || t.price >= r.firstPrice) return ''; const p = (1 - t.price / r.firstPrice) * 100; return `<span class="hot">已降 ${p.toFixed(0)}%（追蹤時 ${wan(r.firstPrice)}）</span>`; };
const histLine = t => { const h = track[t.id]?.hist; return h?.length > 1 ? `<p class="small">底價歷程：${h.map(x => `${md(x.date)} ${wan(x.price)}${x.round ? '（' + esc(x.round) + '）' : ''}`).join(' → ')}</p>` : ''; };
function merge(base, extra) { const m = new Map(base.map(t => [t.id || t.no + t.date + t.price, t])); extra.forEach(t => m.set(t.id || t.no + t.date + t.price, t)); return [...m.values()]; }
function take(r) {
  if (!r.sales.length && !r.sold.length) { $('imsg').textContent = '沒有讀到法拍資料。請確認複製的範圍包含「法院名稱、案號」那幾欄。'; return; }
  const old = get('ap.court', { sales: [], sold: [] }), now = { sales: merge(old.sales.filter(t => t.date >= today), r.sales), sold: merge(old.sold, r.sold) }, ok = put('ap.court', now);
  items = merge(items, r.sales); trackHist(); sold = merge(sold, r.sold).sort((a, b) => b.date.localeCompare(a.date)); cities(); refresh();
  $('imsg').textContent = `已匯入 ${r.sales.length} 件拍賣公告、${r.sold.length} 件拍定結果。${ok ? '' : '瀏覽器空間不足，重新整理後要再匯入。'}`;
}
function cities() { fill('city', items.map(t => t.city)); fill('scity', sold.map(t => t.city)); fill('ucity', uns.map(t => t.city)); }
const price = () => items.forEach(t => t.mv = MK ? Market.value(t, MK) : null);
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
$('clear').onclick = () => { F.slice(0, -1).forEach(i => $(i).value = ''); day = ''; sale(); save(); };
$('sort').onchange = () => { n = 30; list(); save(); };
$('next').onclick = () => { n += 30; list(); }; $('snext').onclick = () => { sn += 30; results(); }; $('unext').onclick = () => { un += 30; unsoldView(); };
['ssrc', 'scity', 'skind', 'sq'].forEach(i => $(i).addEventListener('input', () => { sn = 30; results(); })); ['ucity', 'uq'].forEach(i => $(i).addEventListener('input', () => { un = 30; unsoldView(); }));
C.forEach(i => $(i).addEventListener('input', () => { calc(); save(); }));
$('strip').onclick = e => { const b = e.target.closest('[data-d]'); if (b) { day = day === b.dataset.d ? '' : b.dataset.d; n = 30; strip(); list(); } };
document.addEventListener('click', e => { const o = e.target.closest('[data-o]'), s = e.target.closest('[data-s]'); if (o) detail(o.dataset.o); if (s) star(s.dataset.s); if (e.target.id === 'allday') { day = ''; strip(); list(); } });
$('dlg').addEventListener('click', async e => {
  if (e.target === $('dlg')) return $('dlg').close(); const a = e.target.dataset.a;
  if (a === 'x') $('dlg').close();
  if (a === 'no') try { await navigator.clipboard.writeText(open.no); $('dmsg').textContent = '已複製案號'; } catch { $('dmsg').textContent = '無法複製，請手動選取案號'; }
  if (a === 'calc') { $('c-base').value = open.price; $('c-dep').value = open.deposit || ''; $('cfor').textContent = `已帶入：${name(open)}`; $('dlg').close(); location.hash = 'calc'; calc(); save(); }
});
$('dlg').addEventListener('input', e => { if (e.target.id === 'note') { track[open.id] = { ...track[open.id], item: open, key: keyOf(open), since: track[open.id]?.since || today, firstPrice: track[open.id]?.firstPrice ?? open.price, hist: track[open.id]?.hist || [{ date: today, price: open.price, round: open.round || '' }], note: e.target.value }; put('ap.track', track); list(); } });
$('texport').onclick = () => { const blob = new Blob([JSON.stringify({ app: 'taiwan-auction-notices', version: 1, exportedAt: new Date().toISOString(), track }, null, 1)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `拍屋追蹤清單-${today}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); $('cmsg').textContent = `已匯出 ${Object.keys(track).length} 筆追蹤`; };
$('timport').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text()), inc = j.track || j;
    if (!inc || typeof inc !== 'object' || Array.isArray(inc)) throw 0;
    let add = 0, upd = 0;
    for (const [id, r] of Object.entries(inc)) {
      if (!r || typeof r !== 'object' || !r.item) continue;
      const old = track[id];
      const hist = [...(old?.hist || []), ...(r.hist || [])].filter((x, i, a) => x && a.findIndex(y => y.date === x.date && y.price === x.price) === i).sort((a, b) => a.date.localeCompare(b.date));
      track[id] = { ...old, ...r, note: r.note || old?.note || '', key: r.key || old?.key || keyOf(r.item), since: [old?.since, r.since].filter(Boolean).sort()[0] || today, firstPrice: old?.firstPrice ?? r.firstPrice ?? hist[0]?.price ?? r.item.price, hist: hist.length ? hist : [{ date: today, price: r.item.price, round: r.item.round || '' }] };
      old ? upd++ : add++;
    }
    trackHist(); put('ap.track', track); list();
    $('cmsg').textContent = `已匯入：新增 ${add} 筆、更新 ${upd} 筆，目前共 ${Object.keys(track).length} 筆追蹤`;
  } catch { $('cmsg').textContent = '這個檔案不是追蹤清單匯出檔，無法匯入。'; }
  e.target.value = '';
};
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
    const [c, f, cs, ms, u, m, mk] = await Promise.all(['court.json', 'fnp.json', 'court-sold.json', 'moj-sold.json', 'unsold.json', 'meta.json', 'market.json'].map(J)), mine = get('ap.court', { sales: [], sold: [] });
    items = merge([...c, ...f], mine.sales); trackHist(); sold = merge([...cs, ...ms], mine.sold).sort((a, b) => b.date.localeCompare(a.date)); uns = u; meta = m; MK = mk;
    cities(); const v = get('ap.form', {}, sessionStorage); if (v.city) { $('city').value = v.city; fill('town', items.filter(t => t.city === v.city).map(t => t.town)); }
    for (const i of [...F, ...C]) if (v[i] != null) $(i).value = v[i];
    if (innerWidth < 700) $('more').open = false;
    $('asof').textContent = `更新日期：國有財產署 ${md(m.fnp)}，法院公告 ${md(m.court)}，實價登錄 ${md(m.price)}`;
    $('cover').textContent = `內建的法院公告只收錄到 ${md(m.courtTo)} 開標的房屋，之後的請自行匯入。`;
    $('sdesc').textContent = `法院房屋拍定結果（${md(cs.at(-1).date)} 到 ${md(cs[0].date)}）與行政執行署拍定紀錄（${ms.at(-1).date.slice(0, 7).replace('-', '/')} 到 ${ms[0].date.slice(0, 7).replace('-', '/')}）。`;
    const od = '<a href="https://data.gov.tw/license">政府資料開放授權條款第1版</a>';
    $('srcs').innerHTML = [['國有不動產標售', '財政部國有財產署，<a href="https://data.gov.tw/dataset/9655">國有非公用財產標售不動產資訊</a>', od, `${f.length} 標，${md(m.fnp)} 取得`], ['國有土地未標脫', '財政部國有財產署，<a href="https://data.gov.tw/dataset/9659">國有非公用土地未標脫資訊</a>', od, `${u.length} 標，最近一年`], ['法院法拍屋與拍定結果', '司法院，<a href="https://aomp109.judicial.gov.tw/judbp/wkw/WHD1A02.htm">法拍屋查詢系統</a>', '<a href="https://www.judicial.gov.tw/tw/cp-1327-84674-d8e05-1.html">司法院網站資料開放宣告</a>', `房屋類 ${c.length} 件公告、${cs.length} 件拍定，${md(m.court)} 查詢；未含純土地案`], ['行政執行署拍定紀錄', '法務部行政執行署，<a href="https://data.gov.tw/dataset/' + (+m.mojId || 177921) + '">已拍定不動產資料</a>', od, `${ms.length} 件，按季公布`], ['實價登錄行情', '內政部，<a href="https://plvr.land.moi.gov.tw/DownloadOpenData">不動產成交案件實際資訊開放資料</a>', od, `${mk.n.toLocaleString()} 筆住宅成交，${mk.since.replace(/-/g, '/')} 到 ${mk.to.replace(/-/g, '/')}；已排除親友、債務、增建等特殊交易`]].map(r => `<tr>${r.map((x, i) => `<td data-l="${['內容', '來源', '授權', '收錄範圍'][i]}">${x}</td>`).join('')}</tr>`).join('');
    refresh();
  } catch { $('count').textContent = '資料載入失敗，請重新整理。若是在自己電腦開啟，請依 README 啟動本機網站。'; }
  route();
})();
}
