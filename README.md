# Assignment 02 - Web Mario

Student project for CS2410 Software Studio Assignment 02. This is a Cocos Creator 2.4.8 project using the TA-provided Mario-style assets.

## How to Run

1. Open this folder with Cocos Creator 2.4.8.
2. Open `assets/Scenes/main.fire`.
3. Press Preview to test the game.
4. To deploy, use Cocos Creator `Project > Build`, choose a Web target, then deploy the generated build folder to Firebase Hosting.

Controls:

- `A / D` or `Left / Right`: move
- `W`, `Up`, or `Space`: jump
- `P`: pause / resume

## Completed Scoring Items

### Complete Game Process

- Start menu is implemented.
- Level select is implemented with World 1-1 and World 1-2.
- Game view supports playing, pause, level clear, game over, and restart flow.
- Game state changes according to player life, timer, falling out of bounds, and reaching the flag.

### Basic Rules

- World map uses gravity, velocity, collision detection, solid blocks, gaps, platforms, and scrolling camera.
- Background and world camera movement follow the player.
- The scene includes static ground, brick platforms, and question blocks.
- Player has gravity, horizontal movement, jumping, rebirth, life loss, and invulnerability after damage.
- Falling out of bounds costs one life and respawns the player.
- At least one enemy type is implemented: Goomba.
- Goombas patrol, fall with gravity, collide with blocks, and can only be defeated by stomping from above.
- Question blocks can be hit from below. They spawn a mushroom power-up.
- Mushroom power-up makes Mario bigger. When big Mario is hit, he shrinks before losing a life.

### Animations

- Mario switches between idle, walk, and jump sprite frames.
- Goomba alternates walking sprite frames.
- Damage invulnerability uses blinking opacity.
- Question blocks bump upward when hit.
- Stomp / power-up effects spawn small particles.

### Sound Effects

- BGM loops during gameplay.
- Jump, stomp, coin, power-up, hurt, death, and level-clear sound effects are implemented with `cc.audioEngine.playEffect`, so they do not stop the BGM.

### UI

- Life counter
- Score counter
- Timer
- Pause message
- Menu and level selection buttons

### Appearance

- Uses provided Mario, Goomba, audio, and UI assets.
- Uses custom Cocos nodes for sky, hills, blocks, flag, menu panel, and effects.

## Source Structure

- `assets/Scenes/main.fire`: Cocos scene entry point.
- `assets/Scripts/GameMgr.ts`: main game manager, level builder, physics/collision, UI flow, enemy logic, power-up logic, and audio logic.
- `assets/resources/`: TA-provided sprites, sprite atlases, fonts, pictures, and audio loaded through Cocos resources.

## Notes

This project intentionally builds the level and UI from `GameMgr.ts` at runtime. The Cocos scene stays small, which makes the assignment easier to inspect and keeps the gameplay logic in one readable file.
