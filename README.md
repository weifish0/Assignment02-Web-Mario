# Assignment 02 - Web Mario

這是 CS2410 Software Studio Assignment 02 的 Cocos Creator Mario style game。專案使用 Cocos Creator 2.4.8 製作，並使用 TA 提供的 Mario 風格素材、音效與 UI 圖檔。

## 執行方式

1. 使用 Cocos Creator 2.4.8 開啟此專案資料夾。
2. 打開 `assets/Scenes/main.fire`。
3. 點擊 Cocos Creator 上方的 Preview 測試遊戲。
4. 若要部署到 Firebase Hosting，請使用 Cocos Creator 的 `Project > Build`，選擇 Web 平台後，將產生的 build 資料夾部署到 Firebase Hosting。

## 操作方式

- `A / D` 或 `Left / Right`：左右移動。
- `W`、`Up` 或 `Space`：跳躍。
- `P`：暫停 / 繼續。

## 已完成評分項目

### Complete Game Process

- 已實作 Start menu。
- 已實作 Level select，包含 World 1-1 與 World 1-2。
- 已實作 Game view，支援遊玩、暫停、過關、Game over 與重新開始流程。
- 遊戲流程會依照玩家生命、剩餘時間、掉出地圖與抵達旗杆等狀態切換。

### Basic Rules

- World map 具有重力、速度、碰撞偵測、實體地板、缺口、平台與捲動畫面。
- 背景與世界畫面會依照玩家位置移動。
- 場景包含 static ground、brick platforms 與 question blocks。
- 玩家具有重力、水平移動、跳躍、重生、扣血與受傷後短暫無敵機制。
- 玩家掉出地圖邊界時會扣 1 命並回到初始位置重生。
- 至少實作一種敵人：Goomba。
- Goomba 會巡邏、受重力影響、與方塊碰撞，且只有玩家從上方踩到時才能擊殺。
- 問號磚可以被玩家從下方頂開，並產生 mushroom power-up。
- Mushroom power-up 會讓 Mario 變大；大 Mario 被敵人攻擊時會先變小，再次受傷才扣生命。

### Animations

- Mario 會依照狀態切換 idle、walk 與 jump sprite frames。
- Goomba 具有走路動畫。
- 玩家受傷後的無敵時間會有閃爍效果。
- 問號磚被頂到時會有向上彈起的動畫。
- 踩敵人與吃 power-up 時會產生簡單粒子效果。

### Sound Effects

- 遊戲中 BGM 會循環播放。
- 已實作 jump、stomp、coin、power-up、hurt、death 與 level-clear 音效。
- 音效使用 `cc.audioEngine.playEffect` 播放，因此不會中斷 BGM。

### UI

- 玩家生命數顯示。
- 玩家分數顯示。
- 倒數計時器顯示。
- 暫停訊息顯示。
- 主選單與關卡選擇按鈕。

### Appearance

- 使用 Mario、Goomba、音效與 UI 圖片素材美化遊戲外觀。
- 使用 Cocos nodes 建立天空、山丘、雲、磚塊、問號磚、旗杆、選單面板與效果。
- World 1-1 使用白天背景，World 1-2 使用夜晚背景，包含深色天空、月亮、星星與暗色山丘。

## 專案結構

- `assets/Scenes/main.fire`：Cocos Creator 場景入口。
- `assets/Scripts/GameMgr.ts`：主要遊戲管理程式，包含關卡建立、物理與碰撞、UI 流程、敵人邏輯、power-up 邏輯與音效播放。
- `assets/resources/`：遊戲使用的 sprites、sprite atlases、fonts、pictures 與 audio resources。
- `AI_reference.pdf`：AI 使用說明文件。
- `COCOS_TESTING_GUIDE.md`：Cocos Creator 測試與交付檢查指南。

## 補充說明

本專案的地圖與 UI 主要由 `GameMgr.ts` 在遊戲執行時動態產生。`main.fire` 場景本身保持簡潔，主要放置 `Canvas`、`Main Camera` 與掛載 `GameMgr.ts` 的節點。按下 Preview 後，程式會自動建立背景、地圖、玩家、敵人、問號磚、UI 與選單。

這樣做可以讓遊戲流程與規則集中在同一個 TypeScript 檔案中，方便檢查與維護。
