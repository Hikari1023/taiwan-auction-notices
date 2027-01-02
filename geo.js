// 地圖、風險徽章、環境距離。
// 座標：data/geo.json（臺北市、新北市門牌位置開放資料比對，見 tools/geocode.mjs）；
//       查不到時即時以 OpenStreetMap Nominatim 查路段位置，標為約略位置並快取。
// 環境：OpenStreetMap Overpass 即時查詢（ODbL）。底圖：OpenStreetMap 圖磚。
(function (root) {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt()};`);
  let GEO = {};
  const cache = (k, z) => { try { return JSON.parse(localStorage.getItem(k)) ?? z; } catch { return z; } };
  const saveCache = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };

  const addr = t => [t.door, ...(t.parts || []).map(p => p.addr), t.addr].map(a => root.Market?.mapAddr(a, t.city, t.town)).find(Boolean) || '';

  // 風險徽章：只用公告與本站既有欄位可判定的項目；海砂屋、輻射屋、未保存登記等
  // 沒有可靠欄位，僅在公告備註明確出現關鍵字時顯示並註明來源，不推測。
  function badges(t) {
    const o = [], memo = t.memo || '', k = t.k || {};
    const add = (label, cls = '', title = '') => o.push({ label, cls, title });
    if (t.state === 'stop' || t.stop) add('停拍／撤回', 'hot');
    else if (t.state === 'buy' || t.buy) add('應買公告中', 'warn', '公告日起三個月內可依原定條件應買');
    else if (t.round && t.state !== 'sold') add(t.round === '特別程序' ? '特別程序' : t.round);
    if (t.mail) add('限通訊投標', 'warn');
    if (t.src === 'court' && t.state !== 'sold') {
      if (t.give === '不點交') add('不點交', 'hot');
      else if (/部[分份]點交/.test(t.give || '')) add('部分點交', 'warn');
      else if (t.give === '點交') add('點交', 'ok');
      else if (t.give) add('點交情形看備註', 'warn');
      if (!t.whole && t.kind !== '土地') add('持分或部分持分', 'warn');
      if (t.empty) add('註記空屋／空地', 'ok');
    }
    if (t.src === 'fnp' && t.share) add('備註提到持分', 'warn');
    if ((t.failed || []).length) add(`一年內 ${t.failed.length} 次未標脫`, 'hot');
    if (k.bad?.length) add('疑似凶宅註記', 'hot', '同門牌成交備註或公告備註提到非自然死亡等情形');
    else if (k.near?.length) add('同棟他戶凶宅註記', 'warn', '同門牌他戶成交備註提到非自然死亡等情形，不是這一戶');
    for (const [re, label] of [[/海砂/, '公告備註提及海砂'], [/輻射/, '公告備註提及輻射'], [/未保存登記|未登記建物|未辦保存登記/, '公告備註提及未保存登記'], [/優先承買|優先購買/, '公告備註提及優先承買權'], [/占用|佔用/, '公告備註提及占用'], [/租賃|租約/, '公告備註提及租賃']])
      if (re.test(memo)) add(label, 'warn', '依公告備註關鍵字標示，請看公告全文');
    return o;
  }
  const badgeHtml = t => badges(t).map(b => `<span class="bdg ${b.cls}"${b.title ? ` title="${esc(b.title)}"` : ''}>${esc(b.label)}</span>`).join('');

  // 地圖圖釘符號：凶宅 !、停拍 ✕、應買 A、通訊投標 T、其餘拍次數字
  function pin(t) {
    if (t.k?.bad?.length) return { sym: '!', cls: 'hot' };
    if (t.state === 'stop' || t.stop) return { sym: '✕', cls: 'stop' };
    if (t.state === 'buy' || t.buy) return { sym: 'A', cls: 'warn' };
    if (t.mail) return { sym: 'T', cls: 'warn' };
    const r = +(String(t.round || '').match(/\d+/) || [0])[0] || { 一: 1, 二: 2, 三: 3, 四: 4 }[(String(t.round || '').match(/^第([一二三四])拍/) || [])[1]] || '';
    return { sym: r || '●', cls: t.src === 'fnp' ? 'fnp' : '' };
  }

  // 定位：geo.json 精確門牌優先；否則 Nominatim 查路段（約略），佇列節流 1.1 秒、快取結果
  let queue = Promise.resolve();
  // 同步可得的座標（精確門牌或已快取）；undefined 表示要等 Nominatim
  function peek(t) {
    const a = addr(t); if (!a) return null;
    const g = GEO[root.Market?.norm ? root.Market.norm(a) : a]; if (g) return { lat: g[0], lon: g[1], exact: true, src: '門牌位置開放資料' };
    const c = cache('ap.geo', {}); if (a in c) return c[a];
    return undefined;
  }
  function locate(t) {
    const a = addr(t); if (!a) return Promise.resolve(null);
    const hit = peek(t); if (hit !== undefined) return Promise.resolve(hit);
    const road = a.replace(/\d+(?:之\d+)?號$/, '');
    const job = queue.then(async () => {
      await new Promise(r => setTimeout(r, 1100));
      try {
        const q = encodeURIComponent(road);
        const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=tw&q=${q}`);
        const j = r.ok ? await r.json() : [];
        const hit = j[0] ? { lat: +j[0].lat, lon: +j[0].lon, exact: false, src: 'OpenStreetMap 路段位置（約略）' } : null;
        const cc = cache('ap.geo', {}); cc[a] = hit; saveCache('ap.geo', cc);
        return hit;
      } catch { return null; }
    });
    queue = job.catch(() => { });
    return job;
  }

  const dist = (a, b, c, d) => { const R = 6371000, p = Math.PI / 180, x = (c - a) * p, y = (d - b) * p, h = Math.sin(x / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin(y / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  const CATS = [
    ['捷運／火車站', e => e.railway === 'station' || e.station === 'subway' || e.public_transport === 'station' && e.train === 'yes'],
    ['公車站', e => e.highway === 'bus_stop'],
    ['超商', e => e.shop === 'convenience'],
    ['超市', e => e.shop === 'supermarket'],
    ['市場', e => e.amenity === 'marketplace'],
    ['學校', e => e.amenity === 'school'],
    ['醫院', e => e.amenity === 'hospital'],
    ['藥局', e => e.amenity === 'pharmacy'],
    ['郵局', e => e.amenity === 'post_office'],
    ['圖書館', e => e.amenity === 'library'],
    ['嫌惡設施（焚化／廢棄物／變電所／殯葬）', e => e.power === 'substation' || /waste_disposal|waste_transfer_station|crematorium|funeral_hall/.test(e.amenity || '') || e.landuse === 'landfill' || e.man_made === 'wastewater_plant'],
  ];
  async function env(t) {
    const a = addr(t); if (!a) return '<p class="small soft">環境距離：公告沒有可定位的門牌，未確認。</p>';
    const key = 'ap.env.' + a;
    try { const hit = sessionStorage.getItem(key); if (hit) return hit; } catch { }
    const at = await locate(t);
    if (!at) return '<p class="small soft">環境距離：查不到座標（未確認），無法計算。可用上方 Google 地圖查詢。</p>';
    const q = `[out:json][timeout:25];(nwr(around:3000,${at.lat},${at.lon})[railway=station];nwr(around:3000,${at.lat},${at.lon})[station=subway];nwr(around:1000,${at.lat},${at.lon})[highway=bus_stop];nwr(around:2000,${at.lat},${at.lon})[shop~"^(convenience|supermarket)$"];nwr(around:2000,${at.lat},${at.lon})[amenity~"^(marketplace|school|hospital|pharmacy|post_office|library|waste_disposal|waste_transfer_station|crematorium|funeral_hall)$"];nwr(around:2000,${at.lat},${at.lon})[power=substation];nwr(around:2000,${at.lat},${at.lon})[landuse=landfill];);out center tags;`;
    let els;
    try {
      const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) });
      if (!r.ok) throw 0; els = (await r.json()).elements || [];
    } catch { return '<p class="small soft">環境距離：OpenStreetMap 查詢失敗（未確認），稍後再開一次詳情重試。</p>'; }
    const rows = CATS.map(([label, test]) => {
      let best = null;
      for (const e of els) { const g = e.tags || {}, la = e.lat ?? e.center?.lat, lo = e.lon ?? e.center?.lon; if (la == null || !test(g)) continue; const d = dist(at.lat, at.lon, la, lo); if (!best || d < best.d) best = { d, name: g.name || '' }; }
      return [label, best ? `${esc(best.name || '未命名')}，直線約 ${best.d < 1000 ? Math.round(best.d) + ' 公尺' : (best.d / 1000).toFixed(1) + ' 公里'}（步行約 ${Math.max(1, Math.round(best.d / 80))} 分鐘）` : '範圍內查無（未確認）'];
    });
    const html = `<h3 style="margin-block:18px 6px">周邊環境距離</h3><dl class="kv">${rows.map(r => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('')}<dt>學區</dt><dd>無可靠開放資料，未確認，請向學校或教育局查詢</dd></dl><p class="small soft">座標來源：${esc(at.src)}${at.exact ? '' : '，距離為約略值'}。設施資料 © OpenStreetMap 貢獻者（ODbL），直線距離、步行時間以每分鐘 80 公尺估算，實際路線與設施存續請現場確認。</p>`;
    try { sessionStorage.setItem(key, html); } catch { }
    return html;
  }

  // 地圖：Leaflet + markercluster（CDN 動態載入，列表模式不載入）
  let leafletP = null;
  function loadLeaflet() {
    if (root.L?.markerClusterGroup) return Promise.resolve();
    leafletP ??= (async () => {
      const css = u => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = u; document.head.append(l); };
      css('https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'); css('https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.css');
      const js = u => new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = no; document.head.append(s); });
      await js('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js');
      await js('https://unpkg.com/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js');
    })();
    return leafletP;
  }
  let map = null, layer = null, mapSeq = 0;
  async function drawMap(el, items, fmt) {
    const seq = ++mapSeq;
    el.innerHTML = '<p class="soft" style="padding:16px">地圖載入中…</p>';
    try { await loadLeaflet(); } catch { el.innerHTML = '<p class="soft" style="padding:16px">地圖程式載入失敗（未確認），請切回列表或重新整理。</p>'; return; }
    if (seq !== mapSeq) return;
    el.innerHTML = '<div id="mapbox" role="application" aria-label="物件地圖"></div><p id="mapmsg" class="small soft" role="status" style="margin-top:6px"></p>';
    el.scrollIntoView({ block: 'start' });
    map = root.L.map('mapbox').setView([23.8, 120.9], 8);
    root.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> 貢獻者（ODbL）' }).addTo(map);
    layer = root.L.markerClusterGroup({ maxClusterRadius: 60 });
    map.addLayer(layer);
    const cap = 150, withAddr = items.filter(t => addr(t)), list = withAddr.slice(0, cap), pts = [];
    let done = 0, placed = 0, approx = 0;
    const msg = () => { const m = document.getElementById('mapmsg'); if (m && seq === mapSeq) m.textContent = `地圖顯示目前篩選結果${withAddr.length > cap ? `前 ${cap} 件（可定位 ${withAddr.length.toLocaleString()} 件，請縮小篩選）` : ` ${withAddr.length} 件`}：已定位 ${placed} 件${approx ? `（其中 ${approx} 件為路段約略位置，空心圖釘）` : ''}${done < list.length ? `，定位中 ${done}/${list.length}…` : ''}${items.length > withAddr.length ? `；另 ${(items.length - withAddr.length).toLocaleString()} 件公告無門牌（多為土地）無法上圖` : ''}。圖釘數字為拍次，A 應買、T 通訊投標、! 疑似凶宅註記、✕ 停拍。`; };
    msg();
    // 使用者自己拖曳／縮放後就不再自動 fitBounds 搶畫面
    let userMoved = false;
    map.on('dragstart zoomstart', () => { userMoved = true; });
    const fit = () => { if (pts.length && !userMoved && seq === mapSeq) map.fitBounds(pts, { padding: [30, 30], maxZoom: 15 }); };
    const place = (t, at) => {
      if (!at) return;
      placed++; if (!at.exact) approx++;
      const p = pin(t);
      const icon = root.L.divIcon({ className: '', html: `<span class="pin ${p.cls}${at.exact ? '' : ' approx'}" title="${esc(fmt.name(t))}">${esc(p.sym)}</span>`, iconSize: [34, 34], iconAnchor: [17, 17] });
      const mk = root.L.marker([at.lat, at.lon], { icon }).bindPopup(`<b>${esc(fmt.name(t))}</b><br>${esc(fmt.when(t))}，底價 ${esc(fmt.wan(t.price))}<br>${badgeHtml(t)}<br><button data-o="${esc(t.id)}">看詳情</button>`);
      layer.addLayer(mk); pts.push([at.lat, at.lon]);
    };
    // 第一趟：精確門牌／已快取座標立刻上圖並定位畫面，不等 Nominatim
    const pending = [];
    for (const t of list) { const at = peek(t); if (at === undefined) pending.push(t); else { place(t, at); done++; } }
    const fitted = pts.length > 0; fit(); msg();
    // 第二趟：其餘逐件查路段約略位置（節流），只補圖釘、不再移動畫面
    for (const t of pending) {
      const at = await locate(t); done++;
      if (seq !== mapSeq) return;
      place(t, at);
      if (done % 5 === 0 || done === list.length) msg();
    }
    if (!fitted) fit();
    msg();
  }

  root.Geo = { setData: g => { GEO = g || {}; }, addr, badges, badgeHtml, pin, locate, env, drawMap, stopMap: () => { mapSeq++; } };
})(typeof window !== 'undefined' ? window : globalThis);
