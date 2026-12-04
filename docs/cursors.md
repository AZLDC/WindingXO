# 水晶游標

登入與桌面使用32×32透明PNG，以CSS原生游標顯示，滑鼠不建立跟隨圖層；觸控圖像由外層mobile-input.js顯示並依同站iframe換算座標，不修改系統設定。Loading、模擬關機與閒置黑屏維持黑色單像素游標。插入線與文字編輯功能保留。

## 用途與外觀

| 用途代號 | 外觀／動作 | 自動套用 |
| --- | --- | --- |
| arrow | 中空水晶Arrow每2秒旋轉一圈、120幀 | 一般區域與按鈕 |
| helpsel | Arrow＋問號 | 有title說明的元素，iframe除外 |
| working | Arrow沿原本軸向旋轉，每1.5秒一圈 | 文件action進行時的背景區域 |
| busy | 躺平Arrow以固定尖端為軸±7度扭動，不改形狀或比例，始終指向左上 | Compile面板，取消按鈕仍用arrow |
| cross | 靜態十字精確選擇 | 明確指定data-cursor=cross的區域 |
| i | 靜態I形 | 輸入框、文字區及contenteditable |
| unavail | 靜態禁止符號 | disabled與aria-disabled=true |
| ns | 靜態垂直雙箭頭 | 上、下縮放邊 |
| ew | 靜態水平雙箭頭 | 左、右縮放邊 |
| nesw | 靜態右上／左下雙箭頭 | 右上、左下縮放角 |
| nwse | 靜態左上／右下雙箭頭 | 左上、右下縮放角 |
| move | 靜態四向箭頭 | 可拖曳標題列，標題列按鈕仍用arrow |
| up | 靜態向上箭頭 | 明確指定data-cursor=up的區域 |
| link | 靜態手形 | a[href]與role=link |

所有用途也可透過data-cursor指定，未知代號回到arrow；未建立說明或其他選擇功能時，不虛構對應操作。跨來源iframe內的游標由該網頁管理。

一般Arrow為120幀、2000毫秒；背景作業與忙碌各90幀、1500毫秒，時間決定幀索引，60Hz下每次畫面更新約一幀。其餘11種用途僅單幀，不持續排動畫。隱藏分頁、pagehide與閒置時停止動畫，恢復時依時間接續，不補播積欠影格。只有目前指向的用途更新CSS變數，避免每格重設14種游標。

Arrow、helpsel、working與busy的點擊尖端固定3,2；中央操作符號使用16,16；up使用16,3，link使用15,3。busy只套用平面剛體旋轉，working保留原中空箭頭的立體軸向轉動。

## 建置與檢查

來源為tools/crystal-cursor-source.js，正式PNG與幀資料位於assets/cursors。以下命令使用Node.js 22與系統Edge，無可見視窗：

```powershell
node tools/build-cursors.mjs
node tests/cursor_state_check.mjs
node tests/cursor_rain_check.mjs
node tests/browser_check.mjs
```

檢查涵蓋14種用途的單幀／動畫規格、語意切換、Compile與取消、閒置恢復、瀑布字型失敗，以及桌面與手機尺寸。無視窗檢查不等同實體裝置游標體感與效能驗證。


觸控的平滑移動、三秒隱藏與減少動態效果規則見[手機操作](mobile-app.md#觸控游標)。原生滑鼠游標與文字插入線不變。
