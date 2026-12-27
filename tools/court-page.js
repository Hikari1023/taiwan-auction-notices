// 在司法院法拍屋查詢頁內執行：用頁面自己的查詢與換頁按鈕，讀出拍賣公告、應買公告、停拍與拍定結果（房屋與土地）。
// 不直接呼叫介面、不改查詢權杖，每頁間隔約 1.3 秒。遇到驗證或拒絕訊息就停止。
window.CourtJob = { log: [], sales: [], buy: [], stop: [], sold: [], done: false };
(async J => {
  const S = ms => new Promise(r => setTimeout(r, ms)), V = n => document.querySelector(`iframe[name=${n}]`).contentWindow, page = () => V('v2').document.querySelector('#page_info')?.innerText || '';
  const wait = async f => { for (let i = 0; i < 50; i++) { if (f()) return; await S(400); } throw Error('頁面沒有回應'); };
  const day = n => new Date(Date.now() + 288e5 + n * 864e5).toISOString().slice(0, 10), roc = s => String(+s.slice(0, 4) - 1911).padStart(3, '0') + s.slice(5, 7) + s.slice(8, 10);
  const rows = () => [...V('v2').document.querySelectorAll('#allTable tr#trdata')].map(tr => [...tr.cells].map(c => c.innerText.trim()).concat(tr.querySelector('[data-filenm]')?.dataset.filenm || ''));
  async function run(name, type, from, to, stop, max) {
    const back = V('v2').document.querySelector('#btnRtn'); if (back) { back.click(); await S(1300); }
    const d = V('v1').document, set = (n, v) => { d.querySelector(`[name=${n}]`).value = v; }; d.querySelector('[name=proptype][value=C51C52]').click(); d.querySelector(`[name=saletype][value="${type}"]`).click(); set('saledate1', from); set('saledate2', to);
    const c = d.querySelector('[name=stopitem]'); if (c.checked !== stop) c.click(); await S(500);
    [...d.querySelectorAll('button')].find(b => /查詢/.test(b.innerText)).click(); await S(3000); await wait(() => rows().length || /查無資料/.test(V('v2').document.body.innerText));
    for (let n = 1; ; n++) {
      for (const c of rows()) J[name].push(type === '5' ? [c[1].replace(/\n/g, ''), c[2], c[3], c[4].replace(/\s+/g, ' '), c[5], c[6], c[7]] : [c[1].replace(/\n/g, ''), c[2], c[3], c[4].replace(/\s+/g, ' '), c[5], c[6], c[7], c[8], c[9], c[11], c[12], c.at(-1)]);
      const p = page(), m = p.match(/(\d+)\s*\/\s*(\d+)/); J.log = [name, p, J[name].length]; if (!m || +m[1] >= +m[2]) return true; if (n >= max) return false;
      V('v2').document.querySelector('.fa-caret-right').click(); await wait(() => page() !== p && rows().length); await S(900);
    }
  }
  try {
    J.to = day(J.days);
    J.full = { stop: await run('stop', '1', '', '', true, 20), sold: await run('sold', '5', roc(day(-15)), '', false, 80), sales: await run('sales', '1', '', roc(J.to), false, 320), buy: await run('buy', '4', '', '', false, 300) };
    J.done = true;
  } catch (e) { J.error = e.message; }
})(Object.assign(window.CourtJob, { days: 12 }));
