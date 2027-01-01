# 更新流程

工作資料夾放網站全部檔案（index.html、*.js、data/、tools/）。瀏覽器指內建瀏覽器的 javascript_tool，單次呼叫不要超過 40 秒。
執行中的分頁要用 tabs_select 放到前景，在背景會慢五倍以上。

每個分頁先定義這兩個函式。大資料先壓縮再分段輸出，一段一個呼叫，段數是 Math.ceil(長度/90000)：

    window.zip64=async s=>{const b=new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());let o='';for(let i=0;i<b.length;i+=30000)o+=String.fromCharCode(...b.subarray(i,i+30000));return 'gz:'+btoa(o)};
    window.out=(k,s,i,N=90000)=>`§${k}§${i}§${Math.ceil(s.length/N)}§`+s.slice(i*N,(i+1)*N)+'§END§'+' '.repeat(70000)

1. 法院：開 https://aomp109.judicial.gov.tw/judbp/wkw/WHD1A02.htm ，等 4 秒，執行 tools/court-page.js 全文。約 500 頁，15 到 25 分鐘，每幾分鐘查一次 CourtJob.log、done、error。完成後 `window.CZ=await zip64(JSON.stringify({to:CourtJob.to,sales:CourtJob.sales,sold:CourtJob.sold,buy:CourtJob.buy,stop:CourtJob.stop}))`，逐段 `out('court',CZ,0)`、`1`…。出現 error、驗證碼或拒絕訊息時，停止這一項並沿用舊資料，不要重試或改用別的方式查詢。
2. 國有財產署：開 https://od.fnp.gov.tw/swagger/index.html ，讀 `/api/Json/9655` 為 fnp、`/api/Json/9659` 為 unsold（JSON.parse 後再 JSON.stringify），zip64 後逐段輸出。
3. 執行 `node tools/apply.mjs <工具結果資料夾>`。
4. 實價登錄：只在 data/meta.json 的 price 早於最近一個 1、11、21 日時做。在法院分頁執行下面這段，把房屋地址帶到內政部下載頁（只放在網址 # 後面，不會送到伺服器）：

       const land=c=>/土地拍賣底價|段\s.*小段/.test(c),m=new Map();for(const r of [...CourtJob.sales,...CourtJob.buy,...CourtJob.stop,...CourtJob.sold])if(!land(r[4])){const a=r[4].split('\n')[0];m.set(r[3]+a,[r[3],a])}
       const z=(await zip64(JSON.stringify([...m.values()]))).slice(3);setTimeout(()=>{location.href='https://plvr.land.moi.gov.tw/DownloadOpenData#'+encodeURIComponent(z)},300);z.length

   再執行 tools/price-page.js 全文，約 4 分鐘後 PriceJob.done 為 true。輸出 `zip64(JSON.stringify(PriceJob.market))` 為 market、`zip64(JSON.stringify(PriceJob.buildings))` 為 buildings，再執行 `node tools/apply.mjs <工具結果資料夾> --price`。這個流程不會更新 data/deals/（附近實價登錄），那要用 `node update.mjs`。
5. 用 publish_files（mode patch）更新有變動的 data/*.json。不要改其他檔案。

apply.mjs 遇到缺段或筆數異常時會停止且不寫入，這時不要發布那一項。
