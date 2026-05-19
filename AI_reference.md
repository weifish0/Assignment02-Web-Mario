# AI Reference

## AI Tool(s) Used

- OpenAI Codex / GPT-5 inside the Codex desktop app.

## Scope of Usage

### Location

- `assets/Scripts/GameMgr.ts`, lines 1-668
- `assets/Scenes/main.fire`, lines 1-317
- `project.json`, `settings/project.json`, and Cocos metadata files
- `README.md`

### Prompt

User prompt:

> 請幫我完成這個任務

After the first implementation direction was corrected:

> 不行要用cocos creator做

The assignment slides required a Cocos Creator Mario-style game with game process, basic rules, animations, sound effects, UI, appearance, README, deployment-ready source files, and AI usage documentation.

### AI Output Summary

The AI created a Cocos Creator 2.4.8 project structure, moved provided assets into `assets/resources`, and implemented the main gameplay logic in `assets/Scripts/GameMgr.ts`.

Implemented features include:

- Start menu and level select.
- Runtime level construction.
- Player movement and jump control.
- Gravity, velocity, collision, platforms, gaps, and camera follow.
- Life, score, timer, pause, game over, and level clear UI.
- Goomba enemy patrol and stomp-only defeat logic.
- Question block interaction and mushroom power-up.
- Mario and Goomba sprite-frame animation.
- BGM and multiple sound effects through Cocos audio APIs.
- README and AI usage documentation.

## Refinement & Explanation

The implementation was adjusted after the user clarified that the assignment must use Cocos Creator. The initial direct-web Canvas files were removed, and the project was rebuilt as a Cocos Creator project using:

- `project.json` and `settings/project.json` for Cocos Creator 2.4.8 project configuration.
- `assets/Scenes/main.fire` as the Cocos scene entry.
- `assets/Scripts/GameMgr.ts` as a Cocos TypeScript component attached to the scene.
- `assets/resources` so sprites and audio can be loaded with `cc.loader.loadRes`.

The game logic uses custom Cocos nodes and collision rectangles so the level can be generated programmatically. BGM uses `cc.audioEngine.playMusic`, while effects use `cc.audioEngine.playEffect`, preventing effects from stopping the music.

## Statement

AI tools were used in this assignment and are documented above.
