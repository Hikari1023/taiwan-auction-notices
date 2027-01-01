// ==UserScript==
// @name         拍屋公告站：內政部實價登錄自動帶入
// @namespace    https://hikari1023.github.io/taiwan-auction-notices/
// @version      1.0.0
// @description  從拍屋公告站按連結時，自動在內政部實價登錄選好縣市、行政區與路名並查詢
// @match        https://lvr.land.moi.gov.tw/jsp/index.jsp*
// @match        https://hikari1023.github.io/taiwan-auction-notices/*
// @downloadURL  https://hikari1023.github.io/taiwan-auction-notices/lvr-helper.user.js
// @updateURL    https://hikari1023.github.io/taiwan-auction-notices/lvr-helper.user.js
// @run-at       document-idle
// @grant        none
// ==/UserScript==
// 只在網址帶有 #auction= 時動作：填官網自己的表單，再按官網自己的「搜尋」。不讀取、不傳送任何資料。
(async () => {
  if (location.hostname !== 'lvr.land.moi.gov.tw') { document.documentElement.dataset.lvr = '1'; return; }      // 讓網站知道已安裝
  const raw = location.hash.match(/^#auction=(.+)/); if (!raw) return;
  let want; try { want = JSON.parse(decodeURIComponent(raw[1])); } catch { return; }
  history.replaceState(null, '', location.pathname);      // 只執行一次，按上一頁不會重複查詢
  const $ = s => document.querySelector(s), same = s => String(s || '').trim().replace(/台/g, '臺'), wait = async f => { for (let i = 0; i < 50; i++) { const v = f(); if (v) return v; await new Promise(r => setTimeout(r, 200)); } return null; };
  const set = (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
  const say = m => { const d = document.createElement('div'); d.textContent = m; d.setAttribute('role', 'status'); d.style.cssText = 'position:fixed;inset:auto 16px 16px auto;z-index:99999;max-width:360px;padding:14px 18px;border-radius:8px;background:#0b3f9e;color:#fff;font-size:16px'; document.body.append(d); setTimeout(() => d.remove(), 12000); };
  const city = await wait(() => [...($('#p_city')?.options || [])].find(o => o.value && same(o.text) === same(want.city)));
  if (!city || !$('#p_build')) return say('官網頁面可能改版了，沒有辦法自動帶入，請自行查詢。');
  set($('#p_city'), city.value);
  const towns = await wait(() => { const a = [...$('#p_town').options].filter(o => o.value && !/鄉鎮市區|請選擇/.test(o.text)); return a.length && a; });
  for (const c of document.querySelectorAll('input[name=ptype]')) if (c.checked !== (c.value === (want.land ? '3' : '1,2'))) c.click();
  const y = $('#p_startY'), from = String(+$('#p_endY')?.value - 2); if (y && [...y.options].some(o => o.value === from)) set(y, from);      // 官網預設一年，放寬到兩年
  set($('#p_build'), String(want.q || '').slice(0, 40));
  const near = (towns || []).filter(o => want.town && same(o.text).startsWith(same(want.town)));      // 有些公告省略「鄉、區」
  const town = (towns || []).find(o => same(o.text) === same(want.town)) || (near.length === 1 ? near[0] : towns?.length === 1 ? towns[0] : null);
  if (!town) return say('請選擇鄉鎮市區，再按「搜尋」。其他條件已填好。');
  set($('#p_town'), town.value);
  const go = [...document.querySelectorAll('.form-button[go_type=list]')].find(b => b.offsetParent);
  if (go) go.click(); else say('條件已填好，請按「搜尋」。');
})();
