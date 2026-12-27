# 更新流程

工作資料夾放網站全部檔案（index.html、*.js、data/、tools/）。瀏覽器指內建瀏覽器的 javascript_tool。
每個分頁先定義輸出函式，讓大結果存成檔案（一次一段，每段一個呼叫）：

    window.out=(k,s,i,N=100000)=>`§${k}§${i}§${Math.ceil(s.length/N)}§`+s.slice(i*N,(i+1)*N)+'§END§'+' '.repeat(70000)

1. 法院：開 https://aomp109.judicial.gov.tw/judbp/wkw/WHD1A02.htm ，等 4 秒，執行 tools/court-page.js 全文。每 28 秒查一次 CourtJob.done、CourtJob.error，約 2 到 4 分鐘。完成後 `window.CJ=JSON.stringify({to:CourtJob.to,sales:CourtJob.sales,sold:CourtJob.sold})`，逐段 `out('court',CJ,0)`、`1`…。出現 error、驗證碼或拒絕訊息時，停止這一項並沿用舊資料，不要重試或改用別的方式查詢。
2. 國有財產署：開 https://od.fnp.gov.tw/swagger/index.html ，讀 `/api/Json/9655` 為 fnp、`/api/Json/9659` 為 unsold（JSON.parse 後再 JSON.stringify），逐段輸出。
3. 執行 `node tools/apply.mjs <工具結果資料夾>`。會印出 KEYS。
4. 實價登錄：只在 data/meta.json 的 price 早於最近一個 1、11、21 日時做。開 https://plvr.land.moi.gov.tw/DownloadOpenData ，執行 tools/price-page.js 全文，等 PriceJob.tx 出現（約 1 分鐘）。把 KEYS 字串 split(',') 後執行 `window.MK=JSON.stringify(Market.build(PriceJob.tx,KEYS,'今天日期 YYYY-MM-DD'))`，逐段 `out('market',MK,i)`，再執行 `node tools/apply.mjs <工具結果資料夾> --price`。
5. 用 publish_files（mode patch）更新有變動的 data/*.json。不要改其他檔案。

apply.mjs 筆數異常時會停止且不寫入，這時不要發布那一項。
