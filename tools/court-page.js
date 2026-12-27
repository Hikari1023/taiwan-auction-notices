// 在司法院法拍屋查詢頁內執行：用頁面自己的查詢與換頁按鈕，讀出房屋類公告與拍定結果。
// 不直接呼叫介面、不改查詢權杖，每頁間隔約 1.3 秒。遇到驗證或拒絕訊息就停止。
window.CourtJob = { log: [], sales: [], sold: [], done: false };
(async J => {
  const S = ms => new Promise(r => setTimeout(r, ms)), V = n => document.querySelector(`iframe[name=${n}]`).contentWindow, page = () => V('v2').document.querySelector('#page_info')?.innerText || '';
  const wait = async f => { for (let i = 0; i < 40; i++) { if (f()) return; await S(400); } throw Error('頁面沒有回應'); };
  const day = s => { const [y, m, d] = s.split('/'); return `${+y + 1911}-${m}-${d}`; };
  const rows = () => [...V('v2').document.querySelectorAll('#allTable tr#trdata')].map(tr => [...tr.cells].map(c => c.innerText.trim()).concat(tr.querySelector('[data-filenm]')?.dataset.filenm || ''));
  async function search(type, desc) {
    const back = V('v2').document.querySelector('#btnRtn'); if (back) { back.click(); await S(1200); }
    const d = V('v1').document; d.querySelector('[name=proptype][value=C52]').click(); d.querySelector(`[name=saletype][value="${type}"]`).click(); await S(500);
    [...d.querySelectorAll('button')].find(b => /查詢/.test(b.innerText)).click(); await S(2500); await wait(() => rows().length);
    V('v2').document.querySelector('#column_date').click(); await S(3000); if (desc) { V('v2').document.querySelector('#sorted_desc').click(); await S(3000); } await wait(() => rows().length);
  }
  async function next() { const p = page(), [, a, b] = p.match(/(\d+)\s*\/\s*(\d+)/); if (+a >= +b) return false; V('v2').document.querySelector('.fa-caret-right').click(); await wait(() => page() !== p && rows().length); await S(900); return true; }
  try {
    const end = new Date(Date.now() + 288e5 + J.days * 864e5).toISOString().slice(0, 10), from = new Date(Date.now() + 288e5 - 15 * 864e5).toISOString().slice(0, 10);
    await search('1'); let n = 0;
    for (;;) { const r = rows(); for (const c of r) if (day(c[3].split('\n')[0]) <= end) J.sales.push([c[1].replace(/\n/g, ''), c[2], c[3], c[4].replace(/\s+/g, ' '), c[5], c[6], c[7], c[8], c[9], c[11], c[12], c.at(-1)]); J.log = ['公告', page()]; if (day(r.at(-1)[3].split('\n')[0]) > end || ++n >= 90 || !await next()) break; }
    J.to = end; if (n >= 90) J.to = day(J.sales.at(-1)[2].split('\n')[0]);
    await search('5', true); n = 0;
    for (;;) { const r = rows(); for (const c of r) if (day(c[3]) >= from) J.sold.push([c[1].replace(/\n/g, ''), c[2], c[3], c[4].replace(/\s+/g, ' '), c[5], c[6], c[7]]); J.log = ['拍定', page()]; if (day(r.at(-1)[3]) < from || ++n >= 30 || !await next()) break; }
    J.done = true;
  } catch (e) { J.error = e.message; }
})(Object.assign(window.CourtJob, { days: 12 }));
