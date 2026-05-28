# Cocos Creator 測試與交付檢查指南

這份文件用來幫你在 Cocos Creator 裡打開、預覽、測試這個 Mario style game，並在交作業前確認必要交付項目。

## 1. 使用版本

- 建議使用 Cocos Creator 2.4.8。
- 專案根目錄是本資料夾：`assignment02_web_mario`。
- 這個專案沒有 `package.json`，一般測試不需要執行 `pnpm install`。

## 2. 在 Cocos Creator 開啟專案

1. 打開 Cocos Creator 2.4.8。
2. 在 Dashboard 選擇 `Open Project`。
3. 選取此專案根目錄：`assignment02_web_mario`。
4. 等待 Cocos 匯入 assets。
5. 在 Assets 面板打開 `assets/Scenes/main.fire`。
6. 確認 Hierarchy 裡有 `Canvas`，且場景內有 `GameMgr` 節點。

如果第一次打開時 Cocos 重新產生 Library 或 Temp，這是正常現象，這些資料夾通常不用上傳為原始碼。

## 3. Preview 測試遊戲

1. 點 Cocos Creator 上方的 `Preview`。
2. 遊戲會從主選單開始。
3. 在主選單點 `START` 可以開始 World 1-1。
4. 點 `LEVEL` 可以進入關卡選擇。
5. 在關卡選擇點 `WORLD 1-1` 或 `WORLD 1-2` 測試不同地圖。

操作鍵：

- `A` / `D` 或 `Left` / `Right`：左右移動。
- `W`、`Up` 或 `Space`：跳躍。
- `P`：暫停 / 繼續。

## 4. 功能驗收清單

### Game Process

- 進入遊戲時應先看到 start menu。
- 點 `LEVEL` 後應看到 level select。
- 開始遊戲後應進入 game view。
- 掉出地圖、生命歸零、時間歸零時應進入 game over 流程。
- 到達旗杆附近時應進入 level clear 流程並回到選單。

### World Map

- 玩家和敵人會受重力影響往下掉。
- 玩家會被地板、磚塊、問號磚擋住。
- 玩家往右走時，世界畫面會跟著玩家位置移動。
- World 1-1 和 World 1-2 都有地板、缺口、平台和終點旗杆。

### Player

- 玩家可以左右移動。
- 玩家站在地面或平台上時可以跳。
- 玩家碰到敵人側面會受傷。
- 小 Mario 受傷會扣生命並重生在初始位置。
- 大 Mario 受傷會先變小並短暫無敵。
- 玩家掉出畫面下方會扣生命並重生。

### Enemies

- Goomba 會左右巡邏。
- Goomba 會受重力影響，並會被地板或磚塊擋住。
- 玩家只有從上方踩到 Goomba 才能殺死它。
- 從側面碰到 Goomba 應該會受傷。

### Question Blocks

- 玩家從下方頂問號磚時，問號磚會變成已使用狀態。
- 問號磚會產生 mushroom。
- 玩家吃到 mushroom 後會變大並加分。

### Animations

- Mario 靜止、走路、跳躍時 sprite frame 會切換。
- Goomba 走路時會有 frame animation。
- 受傷無敵期間 Mario 會閃爍。
- 頂問號磚時磚塊會有向上 bump 的效果。

### Sound Effects

- 遊戲開始後 BGM 應持續播放。
- 跳躍時有 jump sound。
- 踩敵人時有 stomp sound。
- 吃 mushroom、受傷、死亡、過關時有對應音效。
- 音效播放時不應中斷 BGM。

### UI

- 左上方應顯示 `LIFE`。
- 中上方應顯示 `SCORE`。
- 右上方應顯示 `TIME`。
- 暫停時會顯示 `PAUSED`。

## 5. 建置 Web 版

1. 在 Cocos Creator 選 `Project > Build`。
2. Platform 選 Web 相關目標，例如 `Web Mobile` 或 `Web Desktop`。
3. Scene 勾選 `assets/Scenes/main.fire`。
4. 按 `Build`。
5. 建置完成後，可用 Cocos 的 Preview 或本機靜態伺服器確認 build 目錄能正常打開。

注意：直接雙擊 build 內的 HTML 有時會因瀏覽器檔案權限導致資源載入失敗，建議用 Cocos Preview 或靜態伺服器測。

## 6. Firebase Hosting 檢查

作業要求部署到 Firebase page。交作業前請確認：

- 已完成 `firebase login`。
- 已在 Firebase 建立 project。
- 已執行 Firebase Hosting 初始化。
- `firebase.json` 的 public 目錄指向 Cocos build 產物，例如 `build/web-mobile` 或你實際建置輸出的資料夾。
- 已執行 `firebase deploy`。
- 部署網址可以正常看到遊戲，不是 404。
- 部署後再測一次 start menu、level select、遊戲畫面、音效與 game over。

## 7. FTP、Zip 與 MD5 交付前檢查

交作業前請確認根目錄至少包含：

- `README.md`
- `AI_reference.pdf`
- `assets/`
- `settings/`
- `project.json`
- `creator.d.ts`
- `jsconfig.json`
- Cocos scene 與 script source files

建議不要把 `Library/`、`Temp/`、`local/` 這類 Cocos 暫存資料夾放進 zip。

產生 zip 後，檔名需符合課程格式，例如：

```bash
zip -r Assignment02_你的學號.zip . -x "Library/*" "Temp/*" "local/*" ".git/*" ".DS_Store"
```

產生 MD5：

```bash
md5 Assignment02_你的學號.zip
```

把 MD5 checksum 依課程要求填到指定位置。作業說明有寫沒做 MD5 會扣 10 分。

## 8. 目前專案已知風險

- Git 目前只有一個 commit，和「Commit regularly」的要求不完全吻合。雖然現在再補 commit 不能改變歷史開發過程，但交付前至少要確保目前版本已 commit。
- 目前資料夾內沒有看到 Firebase Hosting 設定檔或 build 產物。若尚未部署，請務必完成 Firebase deploy，否則會碰到作業要求中的 404 / 未部署風險。
- `AI_reference.pdf` 已存在，但若助教嚴格要求「每段 AI 輔助程式碼的 prompt、response、修改前後、截圖」，目前內容偏摘要，建議補上更完整的截圖或逐段說明。
