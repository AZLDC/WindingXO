# Angel Rain 字型與背景方案

## 字型資產

`assets/fonts/angel-rain-mono.ttf`供本機使用，`angel-rain-mono.woff2`供網頁使用。`angel-rain-sources.json`保存完整允許字元、排除字元、來源對照、來源檔雜湊與內附授權文字。重建同時產生`angel-rain-font.js`，內含相同WOFF2與字元白名單，供直接開啟HTML時以script載入，避免file協定讀取字型的跨來源限制。

- A–Z、a–z：天使文字。
- 0–9與後現代科幻已有的符號：後現代科幻（VHIA）。
- `# % & *`：SimSun。
- 排除 `+ - < = > ^`、反引號、直線與波浪號，不以系統字型補字。
- 共85個非空白字元，另外保留空白。字格1000×1000，前進寬度1000，非空白可見輪廓變形至800×800並置中，四邊約100留白。曲線轉為整數輪廓後，邊界允許1/1000 em誤差；這不是只統一字距。標點也會依此放大變形。

使用者介面及文件內容保留原字型；此字型只供背景。字元白名單從來源表的`characters`讀取，避免抽出缺字或中文。

來源授權仍適用。VHIA內附CC BY-SA 3.0；天使文字未附授權文字；SimSun內附條款限制使用與散布。合成產物保留預覽／列印嵌入標記，並未取得或宣告公開散布權。資產先供本機使用，公開發布前需另行處理來源授權。

## 重建與驗證

需要Python與fonttools、brotli；一般開啟網站不需要安裝。來源路徑由參數傳入，不修改原字型，不將系統字型整份複製進專案。

```powershell
.venv\Scripts\python.exe -m pip install fonttools brotli
.venv\Scripts\python.exe tools/build_angel_font.py --angel "來源目錄/天使文字.otf" --scifi "來源目錄/後現代科幻.ttf" --simsun "系統字型目錄/simsun.ttc"
.venv\Scripts\python.exe -m unittest discover -s tests -p test_angel_font.py
```

字型檢查涵蓋來源選擇、排除清單、TTF／WOFF2的可見輪廓與字格；未安裝fonttools時，此組測試明確略過。字型檔使用前須等待`FontFace.load()`或`document.fonts.load()`完成，避免先繪出替代字形。

## 原有動畫

原有人形與刻度環移除32毫秒節流，每次瀏覽器畫面更新時繪製；60Hz螢幕以每秒60格為目標。高更新率螢幕可同步提高。位移與旋轉沿用時間計算，人形每圈5秒。收起、分頁隱藏與閒置黑屏沿用既有停止／恢復流程。實際格數取決於裝置與瀏覽器，移除節流不代表保證穩定60格。

## Shader逐格資料雨

Angel視覺區使用WebGL Shader，主色`#487CFF`、亮頭`#AFC8FF`。字元固定在格點，按各自節奏換字；亮頭逐格往下推進，尾端逐字衰減至透明。各欄具有不同速度、長度、相位與間隔，保留空欄；不做整幅圖片平移、拉伸或模糊拖曳。文件側欄與編輯器保留原底色，其他介面色彩不變。

### 顯示與效能取捨

| 方案 | 工作方式 | 取捨 |
| --- | --- | --- |
| Canvas逐字繪製 | 每格在主執行緒逐字繪製 | 換字容易，但字元多時呼叫成本增加 |
| 預繪直欄與CSS位移 | 重複播放整條固定圖案 | 減少主執行緒繪製，但字元不能獨立變化，動作呈整條滑動 |
| 字形貼圖與WebGL Shader | 顯示晶片決定字元、頭尾與顏色 | 採用；需要WebGL，須處理裝置與連線失敗 |

字形貼圖只在初始化或WebGL恢復時建立／上傳。85個字元以32px格子排成16欄、6列的512×192貼圖，原始RGBA約384KiB。雙層固定字格網格只在尺寸改變或恢復時上傳；每格只更新時間並提交一次GPU繪製，不逐格呼叫fillText、上傳貼圖或重建網格。

頂點Shader計算欄速度、頭尾、亮度與字形索引，避免在每個像素重複計算。片段Shader只取字形透明度並套色；遠層先畫、近層再畫，以預乘透明度混合。遠層字格14×16.8px、透明度上限0.20；近層21×25.2px、透明度上限0.78，字形顯示區保持正方形。各欄每秒約14～29格，尾長5～15格、間隔9～24格；各字格每秒約3～8次換字，約15%的欄保留空白。

沿用AngelVisual的畫面更新時鐘，不另開瀑布動畫迴圈；以時間截止點控制瀑布每秒最多60次GPU繪製，144Hz輸入的模擬也只提交60次，動態速度按經過時間計算。繪圖緩衝區像素倍率不超過1，長寬同時限制在1920×1080範圍內並等比例縮小，字格仍以CSS像素定位。穩態不讀回GPU像素；像素讀取只用於測試。

每秒60幀是排程目標與上限，實際流暢度受裝置效能、瀏覽器與原有人形／刻度環成本影響；無視窗檢查不等於實體裝置穩定60幀或耗電量量測。

### 啟停與失敗處理

- 畫布位於模型與刻度畫布後方，`pointer-events:none`、`aria-hidden=true`，不遮斷輸入或建立額外操作區。
- 收起Angel、分頁隱藏、閒置黑屏及Compile時沿用start／stop暫停；恢復接續原進度，不補播暫停時間。
- 字型缺少或載入失敗、WebGL不可用或Shader無法建立時隱藏瀑布，保留原有模型、介面及文字功能，不回退成固定圖片滑動。
- WebGL連線遺失時隱藏畫布並停止提交；恢復後重建Shader、貼圖與網格，遵守原暫停狀態。首次字型載入途中與暫停中發生連線遺失，亦須能恢復。

### 檢查

```powershell
node tests/shader_rain_check.mjs
node tests/cursor_rain_check.mjs
node tests/avatar_render_check.mjs
node tests/browser_check.mjs
```

檢查實際GPU像素隨時間改變、亮藍色與透明空隙、固定字格無CSS平移、每格一次繪製／穩態零貼圖上傳、144Hz輸入的60幀上限，以及桌面與手機版面、啟停、字型失敗、無WebGL與連線遺失／恢復。字型來源與輪廓另由test_angel_font.py驗證。

參考：[WebGL效能與資源管理原則](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)、[瀏覽器畫面更新與時間式動畫](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame)。

### 天使系統調整工具

工具與App共用ruler-layout.js的rain預設及normalizeRain；完整欄位與操作見[工具說明](../tools/ruler-layout/README.md)。range以x／y／width／height表示，start是相對範圍高度的初始相位，density調整水平字串數量，length是尾長基準，speed以經過時間的倍率控制整體速度；randomness控制欄空白、長度、間隔與初始相位的差異，speedRandomness控制各欄速度差，glyphRandomness切換字格換字，seed提供可重現的隨機來源。

參數以uniform送入Shader，範圍以GPU裁切保證不在矩形外留下像素。只有範圍寬高、密度或視窗大小改變時重建字格頂點；速度、隨機與起點調整不重建貼圖或網格。穩態仍只有一次drawArrays，字形貼圖不逐格上傳。暫停瀑布時改參數會在原進度重繪預覽，不會讓動畫自行繼續。
