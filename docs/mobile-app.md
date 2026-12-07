# 安裝與手機操作

## 安裝到主畫面

使用公開網站的HTTPS入口。Android可從Chrome／Edge的選單選「安裝應用程式」或「新增至主畫面」；iPhone／iPad可在瀏覽器分享選單選「加入主畫面」，若顯示「作為網頁App」選項則開啟。開始選單提供「アプリをインストール」，電腦版天使系統調整工具亦保留「安裝到主畫面」按鈕，支援瀏覽器安裝提示時直接開啟提示，其他情況顯示操作方式。

manifest以專案相對路徑設定start_url與scope，沿用既有網址及網站資料名稱。安裝識別圖示沿用Angel Player四芒星幾何，由assets/icons/winding-app.svg產生180／192／512px PNG；重建指令為`.venv\Scripts\python.exe tools/build_app_icons.py`，需要測試用Playwright及Edge。

本版本需要網路，不增加Service Worker或離線快取，網站更新沿用原部署方式。

| 啟動方式 | 顯示與離開 |
| --- | --- |
| Android安裝版 | manifest優先使用fullscreen；實際系統狀態列與導覽列是否隱藏由瀏覽器及系統決定 |
| iPhone／iPad安裝版 | 使用獨立App畫面，不顯示瀏覽器網址列；系統狀態列與主畫面操作仍由iOS控制 |
| 電腦安裝版 | 以瀏覽器獨立視窗啟動，不增加滑鼠長按或自動Fullscreen；既有Alt+Enter、Esc及系統操作仍保留 |
| 普通網頁 | 維持瀏覽器模式；長按可嘗試Fullscreen或捲動收合網址列，不保證被接受 |
| Python本機App | 沿用既有原生全螢幕與關閉機制，不由網頁要求切換原生視窗 |

安裝版關機時嘗試window.close；受阻時回到既有關機畫面。普通網頁仍顯示關機畫面。網站不攔截系統返回、主畫面手勢或Esc，也不製造返回迴圈；返回後是關閉、切到背景或退出全螢幕，依平台決定。

## 長按三秒嘗試隱藏網址列

- 手機單指觸控或手寫筆按住同一位置滿3000ms後，檢查目前模式並嘗試一次。滑鼠所有按鍵皆不觸發，Windows不計時、不嘗試收合。
- 允許6 CSS px內的手部微動；超出後以新位置重計三秒。放開、取消、多指、失焦、離開頁面或背景隱藏會清除計時；恢復頁面不補觸發。
- 已安裝、已全螢幕或Python原生模式只檢查狀態，不重複切換。普通瀏覽器在使用者互動許可仍有效時嘗試Fullscreen，不支援或被拒絕時嘗試捲動。
- iframe只轉送自己頁面收到的輸入；各層僅接受appFrame、rulerSettingsFrame及preview的訊息。跨來源的Echochrome網頁不注入或代為監控。
- 根框架依dvh／VisualViewport配合可用高度，納入安全區；普通觸控瀏覽器保留外層捲動空間，App本體固定於可見區，不反覆上下搬動內容。

網址列收合與展開動畫由瀏覽器控制；程式只能記錄已檢查及已嘗試，不能將捲動呼叫視為隱藏成功。Android與iOS實際工具列、系統安裝及返回行為仍需實體手機驗證。

## 觸控游標

登入、桌面與同站系統工具使用既有32px水晶游標。第一次觸控直接出現在觸點，後續以180ms動畫從保留位置移往新觸點；最後一次觸控輸入滿三秒後隱藏，下一次從隱藏位置重新出現。游標不攔截輸入、不製造滑鼠事件、不延遲點擊；滑鼠繼續使用原生CSS游標。系統減少動態效果時取消移動動畫。

Loading、關機及閒置黑屏沿用原本不顯示游標的設計。分頁隱藏及切頁會隱藏圖像，外層框架保留最後座標；同站iframe依實際縮放及安全區換算座標。

## 文件與設定資料

iOS主畫面App與Safari使用分開的網站儲存空間；既有Safari文件與設定不會自動移入安裝版。安裝前保留需要的文件及匯出設定；安裝功能不刪除或覆寫原瀏覽器資料。本版本不提供跨瀏覽器、跨安裝或跨裝置同步。

## 參考

- [Chrome安裝條件](https://web.dev/articles/install-criteria)
- [App顯示模式](https://web.dev/learn/pwa/app-design)
- [Apple主畫面App與儲存](https://developer.apple.com/videos/play/wwdc2023/10120/)
- [Fullscreen及視窗關閉限制](https://developer.mozilla.org/en-US/docs/Web/API/Window/close)
- [動態可見高度](https://developer.chrome.com/blog/whats-new-css-ui-2023/)
