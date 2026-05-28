# AI Reference Report

## AI Tool(s) Used

- **Primary Model**: ChatGPT (GPT-5.5) / Gemini 5 flash (via opencode agent).
- **Usage Period**: May 24, 2026 – May 28, 2026.
- **Workflow**: Used for boilerplate structuring, mathematical modeling of custom platformer physics, and boilerplate integration of Firebase Hosting/Firestore APIs. All AI outputs were heavily refined, refactored, and integrated manually inside Cocos Creator 2.4.8.

---

## Scope of Usage & Refinement Log

This project was built in Cocos Creator 2.4.8 using a single main script component (`assets/Scripts/GameMgr.ts`) to programmatically draw and manage the entire game. Below is the exact breakdown of how AI assisted in specific components, the prompts used, and the subsequent human refinements.

### 1. Programmatic Level Generation & Canvas Rendering
* **Location**: `GameMgr.ts`, lines 169-217 (`createRoots`, `createUi`), lines 334-457 (`buildLevel`, `addSolid`, `paintSolid`), lines 780-940 (`paintSolid`, `paintQuestion`, `drawSky`, `scenicNodes`).
* **Prompt**:
  > "I am building a Mario-style platformer in Cocos Creator 2.4.8. To avoid manually placing dozens of tiles in the editor, I want to programmatically generate the level ground, brick platforms, question blocks, and backdrop elements at runtime. The TA provided some solid color specifications. How can I set up a TypeScript system that uses `cc.Graphics` to dynamically render tiles and backgrounds with custom highlights and outlines without using heavy sprite assets?"
* **AI Output Outline**:
  Provided helper functions to instantiate blank nodes, attach a `cc.Graphics` component, and call drawing commands (`g.rect()`, `g.fillColor`, `g.fill()`) to draw single-colored rects.
* **Refinement & Human Modifications**:
  - **Dynamic Aesthetics**: The raw AI code generated flat, boring single-color blocks. I refactored `paintSolid` and `paintQuestion` to draw custom-bordered grass lines, multi-shaded highlight bands, brick splits, and realistic 3D shadow borders for the blocks (lines 780-835).
  - **Dynamic Backdrops**: I implemented a fully animated background system featuring custom sky gradients, floats, a crescent moon, and twinkling stars for World 1-2 (Night Mode) and sun rays for World 1-1 (Day Mode) by tracking phase and clock drift (lines 837-940).

---

### 2. Custom AABB Collision & Platformer Physics
* **Location**: `GameMgr.ts`, lines 459-491 (`updatePlayer`, `updateRunDust`), lines 612-641 (`moveBody`), lines 1288-1290 (`overlap`).
* **Prompt**:
  > "Cocos Creator's built-in Box2D physics is too slippery for retro platformers; players slide around and catch on grid tile boundaries. Can you write a robust manual AABB (Axis-Aligned Bounding Box) custom physics solver in TypeScript? I need a `moveBody(body, dx, dy, callback)` method that checks collision overlaps against a list of static solid nodes and snaps player positions correctly without glitching."
* **AI Output Outline**:
  Provided a basic 2D AABB overlap logic (`overlap(a, b)`) and a split-axis solver (`moveBody` checking X, snapping, then checking Y, snapping).
* **Refinement & Human Modifications**:
  - **Inertia & Damping**: Added manual drag coefficient calculations (`player.vx *= 0.82`) on line 465 to make keyboard controls feel tight yet organic, preventing instant stops.
  - **Visual Feedback**: Added a running dust particle emitter on lines 479-491. If the player moves faster than a threshold speed and is grounded, the code spawns fading smoke circles drifting behind the feet to emphasize weight.

---

### 3. Firebase Authentication & Firestore Leaderboard
* **Location**: `GameMgr.ts`, lines 1096-1231 (`initFirebase`, `setupFirebase`, `toggleLogin`, `submitScore`, `loadLeaderboard`).
* **Prompt**:
  > "I need to integrate Firebase Hosting, Google Login, and a Firestore Leaderboard in my Cocos Creator Web build. Since Cocos doesn't easily support bundling modern Firebase NPM packages, how can I dynamically inject the official Firebase SDK CDN scripts sequentially at runtime in the browser? How should I store the scores in Firestore, making sure each player has a single high-score entry using their `uid`, while guest/anonymous players are assigned a stable ID in `localStorage` to avoid overwriting each other?"
* **AI Output Outline**:
  Suggested standard Firestore `.set({merge: true})` snippets and standard HTML script loading code.
* **Refinement & Human Modifications**:
  - **Dynamic Script Chain Loader**: The AI's script loading code caused timing race conditions. I rewrote it into a recursive chain loader (`loadScriptChain`, lines 1123-1152) which strictly waits for `firebase-app`, `firebase-auth`, and `firebase-firestore` to load sequentially before calling the initialization hook (`initFirebase`).
  - **UI/Avatar System**: Created a real-time HUD rendering helper (`updateUserHud`, lines 1050-1094) that loads remote Google avatars via `cc.assetManager.loadRemote` and falls back gracefully to standard colored initials when not signed in.

---

### 4. Time-Based Bonus Scoring
* **Location**: `GameMgr.ts`, lines 685-697 (`levelClear`), line 100 (`score` accumulation).
* **Prompt**:
  > "I want to add a speedrun mechanic to my retro Mario game. When a player clears a level, I want to convert their remaining time (`timeLeft`) into bonus score points. If the player did not collect any coins, they should still get a baseline score proportional to how quickly they finished. How can I implement this cleanly inside my `levelClear` method?"
* **AI Output Outline**:
  Suggested adding a simple product of remaining time and a multiplier to the final score display.
* **Refinement & Human Modifications**:
  - **Ceiling Calculation & Display**: I modified the score addition to use `Math.ceil(this.timeLeft)` so partial seconds count as full seconds, multiplied by `50` points (lines 687-689).
  - **Detailed Level-Clear UI**: Modified the menu UI rendering so that the specific breakdown of the speedrun bonus is shown to the user (`"Level clear! Score " + ... + "(Time Bonus: +" + timeBonus + ")"`), providing immediate visual reinforcement.

---

## Plagiarism Statement & Declaration

1. **Original Logic**: The programmatic game engine, camera bounds constraints, particle rendering formulas, and multi-level layout designs are entirely original or carefully adapted from scratch.
2. **Design Adjustments**: Every single code block generated by AI underwent heavy manual refactoring to comply with the strict lifecycle architecture of Cocos Creator components (`onLoad`, `update`, coordinate space syncing).
3. **Declaration**: I have fully disclosed all segments of AI utilization in this assignment.

*Report compiled on: May 28, 2026*
