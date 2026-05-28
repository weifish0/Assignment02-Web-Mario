const { ccclass } = cc._decorator;

type GameMode = "menu" | "select" | "playing" | "clear" | "over";
type SolidKind = "ground" | "brick" | "question";

interface Body {
    node: cc.Node;
    x: number;
    y: number;
    w: number;
    h: number;
    vx: number;
    vy: number;
    grounded: boolean;
}

interface Solid {
    node: cc.Node;
    x: number;
    y: number;
    w: number;
    h: number;
    kind: SolidKind;
    used: boolean;
    bump: number;
}

interface Enemy extends Body {
    alive: boolean;
    originX: number;
    patrol: number;
    squashed: number;
}

interface Pickup extends Body {
    collected: boolean;
}

@ccclass
export default class GameMgr extends cc.Component {
    private canvas: cc.Node = null;
    private backgroundRoot: cc.Node = null;
    private worldRoot: cc.Node = null;
    private uiRoot: cc.Node = null;
    private menuRoot: cc.Node = null;

    private lifeLabel: cc.Label = null;
    private scoreLabel: cc.Label = null;
    private timeLabel: cc.Label = null;
    private worldLabel: cc.Label = null;
    private messageLabel: cc.Label = null;

    private smallAtlas: cc.SpriteAtlas = null;
    private bigAtlas: cc.SpriteAtlas = null;
    private goombaAtlas: cc.SpriteAtlas = null;

    private bgm: cc.AudioClip = null;
    private jumpSound: cc.AudioClip = null;
    private stompSound: cc.AudioClip = null;
    private coinSound: cc.AudioClip = null;
    private powerSound: cc.AudioClip = null;
    private hurtSound: cc.AudioClip = null;
    private dieSound: cc.AudioClip = null;
    private clearSound: cc.AudioClip = null;

    private mode: GameMode = "menu";
    private keys: { [name: string]: boolean } = {};
    private solids: Solid[] = [];
    private enemies: Enemy[] = [];
    private pickups: Pickup[] = [];
    private particles: cc.Node[] = [];

    private player: Body = null;
    private playerBig: boolean = false;
    private direction: number = 1;
    private invulnerable: number = 0;
    private respawnInputLock: number = 0;

    private level: number = 1;
    private lives: number = 3;
    private score: number = 0;
    private timeLeft: number = 300;
    private worldWidth: number = 3200;
    private cameraX: number = 0;
    private clock: number = 0;
    private paused: boolean = false;

    private readonly gravity: number = -1850;
    private readonly moveSpeed: number = 255;
    private readonly jumpSpeed: number = 650;
    private readonly maxFall: number = -920;
    private readonly tile: number = 36;
    private readonly viewWidth: number = 960;

    onLoad() {
        const physics = cc.director.getPhysicsManager();
        physics.enabled = true;
        physics.gravity = cc.v2(0, this.gravity);

        this.canvas = cc.find("Canvas");
        this.createRoots();
        this.loadAssets();
        this.createUi();
        this.bindInput();
        this.showMainMenu("Move, jump, collect, and reach the flag.");
        this.buildLevel(1);
    }

    update(dt: number) {
        this.clock += dt;
        if (this.mode !== "playing" || this.paused) {
            this.animateSprites();
            return;
        }

        this.timeLeft -= dt;
        if (this.timeLeft <= 0) {
            this.lives = 0;
            this.gameOver();
            return;
        }

        this.updatePlayer(dt);
        this.updateEnemies(dt);
        this.updatePickups(dt);
        this.updateBlocks(dt);
        this.updateParticleNodes(dt);
        this.updateCamera();
        this.animateSprites();
        this.updateHud();

        if (this.player.x > this.worldWidth - 170) {
            this.levelClear();
        }
    }

    private createRoots() {
        this.backgroundRoot = this.makeNode("Background", this.canvas);
        this.worldRoot = this.makeNode("World", this.canvas);
        this.uiRoot = this.makeNode("UI", this.canvas);
        this.menuRoot = this.makeNode("Menu", this.canvas);

        this.drawSky(1);
    }

    private loadAssets() {
        cc.loader.loadRes("player/mario_small", cc.SpriteAtlas, (err, atlas: cc.SpriteAtlas) => {
            if (!err) this.smallAtlas = atlas;
        });
        cc.loader.loadRes("player/mario_big", cc.SpriteAtlas, (err, atlas: cc.SpriteAtlas) => {
            if (!err) this.bigAtlas = atlas;
        });
        cc.loader.loadRes("enemies/Goomba", cc.SpriteAtlas, (err, atlas: cc.SpriteAtlas) => {
            if (!err) this.goombaAtlas = atlas;
        });
        this.loadAudio("audio/bgm_1", (clip) => this.bgm = clip);
        this.loadAudio("audio/jump", (clip) => this.jumpSound = clip);
        this.loadAudio("audio/stomp", (clip) => this.stompSound = clip);
        this.loadAudio("audio/coin", (clip) => this.coinSound = clip);
        this.loadAudio("audio/PowerUp", (clip) => this.powerSound = clip);
        this.loadAudio("audio/powerDown", (clip) => this.hurtSound = clip);
        this.loadAudio("audio/loseOneLife", (clip) => this.dieSound = clip);
        this.loadAudio("audio/levelClear", (clip) => this.clearSound = clip);
    }

    private loadAudio(path: string, done: (clip: cc.AudioClip) => void) {
        cc.loader.loadRes(path, cc.AudioClip, (err, clip: cc.AudioClip) => {
            if (!err) done(clip);
        });
    }

    private createUi() {
        this.lifeLabel = this.makeLabel("LIFE 3", -405, 235, 24, this.uiRoot);
        this.scoreLabel = this.makeLabel("SCORE 000000", 0, 235, 24, this.uiRoot);
        this.timeLabel = this.makeLabel("TIME 300", 365, 235, 24, this.uiRoot);
        this.worldLabel = this.makeLabel("WORLD 1-1", 0, 205, 22, this.uiRoot);
        this.messageLabel = this.makeLabel("", 0, 168, 38, this.uiRoot);
        this.updateHud();
    }

    private bindInput() {
        cc.systemEvent.on(cc.SystemEvent.EventType.KEY_DOWN, this.onKeyDown, this);
        cc.systemEvent.on(cc.SystemEvent.EventType.KEY_UP, this.onKeyUp, this);
    }

    private onKeyDown(event: cc.Event.EventKeyboard) {
        this.keys[event.keyCode] = true;
        if (event.keyCode === cc.macro.KEY.space || event.keyCode === cc.macro.KEY.w || event.keyCode === cc.macro.KEY.up) {
            this.jump();
        }
        if (event.keyCode === cc.macro.KEY.p && this.mode === "playing") {
            this.paused = !this.paused;
            this.messageLabel.string = this.paused ? "PAUSED" : "";
        }
    }

    private onKeyUp(event: cc.Event.EventKeyboard) {
        this.keys[event.keyCode] = false;
    }

    private showMainMenu(message: string) {
        this.mode = "menu";
        this.paused = false;
        this.menuRoot.removeAllChildren();
        this.menuRoot.active = true;
        this.drawMenuPanel(message);
        this.makeButton("START", -90, -45, 150, 46, this.menuRoot, () => this.startGame(1));
        this.makeButton("LEVEL", 90, -45, 150, 46, this.menuRoot, () => this.showLevelSelect());
        this.makeLabel("A/D or arrows move - Space/W jump - P pause", 0, -116, 18, this.menuRoot);
    }

    private showLevelSelect() {
        this.mode = "select";
        this.menuRoot.removeAllChildren();
        this.drawMenuPanel("Choose a world. World 1-2 is faster and has more gaps.");
        this.makeButton("WORLD 1-1", -110, -45, 170, 46, this.menuRoot, () => this.startGame(1));
        this.makeButton("WORLD 1-2", 110, -45, 170, 46, this.menuRoot, () => this.startGame(2));
        this.makeButton("BACK", 0, -106, 120, 42, this.menuRoot, () => this.showMainMenu("Move, jump, collect, and reach the flag."));
    }

    private drawMenuPanel(message: string) {
        const shade = this.makeRect("MenuShade", 0, 0, 960, 540, cc.color(6, 10, 18, 130), this.menuRoot);
        shade.zIndex = 1;
        const panel = this.makeRect("Panel", 0, 12, 500, 292, cc.color(20, 35, 58, 235), this.menuRoot);
        panel.zIndex = 2;
        this.makeLabel("WEB MARIO", 0, 98, 54, this.menuRoot).node.zIndex = 3;
        this.makeLabel(message, 0, 34, 20, this.menuRoot).node.zIndex = 3;
    }

    private startGame(selectedLevel: number) {
        this.level = selectedLevel;
        this.buildLevel(selectedLevel);
        this.mode = "playing";
        this.paused = false;
        this.menuRoot.active = false;
        this.messageLabel.string = "";
        if (this.bgm) cc.audioEngine.playMusic(this.bgm, true);
    }

    private buildLevel(selectedLevel: number) {
        this.worldRoot.removeAllChildren();
        this.solids = [];
        this.enemies = [];
        this.pickups = [];
        this.particles = [];
        this.worldWidth = selectedLevel === 1 ? 3200 : 3800;
        this.lives = 3;
        this.score = 0;
        this.timeLeft = selectedLevel === 1 ? 300 : 240;
        this.cameraX = 0;
        this.playerBig = false;
        this.invulnerable = 0;
        this.respawnInputLock = 0;

        this.drawSky(selectedLevel);
        this.addGroundSegments(selectedLevel);
        this.addSolid(440, -104, this.tile * 4, this.tile, "brick");
        this.addQuestion(584, -104);
        this.addSolid(764, 48, this.tile * 5, this.tile, "brick");
        this.addQuestion(908, -44);
        this.addSolid(1260, -94, this.tile * 4, this.tile, "brick");
        this.addQuestion(1368, 14);
        this.addSolid(1760, 48, this.tile * 5, this.tile, "brick");
        this.addQuestion(2050, -66);
        this.addSolid(2360, -6, this.tile * 4, this.tile, "brick");
        this.addSolid(2520, -114, this.tile * 3, this.tile, "brick");
        if (selectedLevel === 2) {
            this.addQuestion(2960, -30);
            this.addSolid(3060, -82, this.tile * 4, this.tile, "brick");
            this.addSolid(3350, -130, this.tile * 3, this.tile, "brick");
        }

        this.createFlag();
        this.createPlayer();
        this.addEnemiesForLevel(selectedLevel);
        this.updateCamera();
        this.updateHud();
    }

    private addEnemiesForLevel(selectedLevel: number) {
        const enemyY = -144;
        const positions = selectedLevel === 1 ? [680, 1180, 1630, 2240] : [650, 1180, 1860, 2240, 2920, 3140];
        for (let i = 0; i < positions.length; i++) {
            this.addEnemy(positions[i], enemyY);
        }
    }

    private addGroundSegments(selectedLevel: number) {
        const gaps = selectedLevel === 1 ? [[1040, 1160], [1880, 2025]] : [[780, 900], [1590, 1740], [2680, 2810]];
        let cursor = -180;
        for (let i = 0; i < gaps.length; i++) {
            this.addSolid(cursor, -230, gaps[i][0] - cursor, 86, "ground");
            cursor = gaps[i][1];
        }
        this.addSolid(cursor, -230, this.worldWidth + 320 - cursor, 86, "ground");
    }

    private addSolid(x: number, y: number, w: number, h: number, kind: SolidKind): Solid {
        const color = kind === "ground" ? cc.color(123, 80, 38, 255) : cc.color(181, 97, 46, 255);
        const node = this.makeRect(kind, x + w / 2, y + h / 2, w, h, color, this.worldRoot);
        const solid: Solid = { node, x, y, w, h, kind, used: false, bump: 0 };
        this.solids.push(solid);
        return solid;
    }

    private addQuestion(x: number, y: number) {
        const solid = this.addSolid(x, y, this.tile, this.tile, "question");
        this.paintQuestion(solid, false);
    }

    private createPlayer() {
        const node = this.makeNode("Player", this.worldRoot);
        node.width = 34;
        node.height = 42;
        node.addComponent(cc.Sprite);
        this.player = { node, x: 72, y: -170, w: 34, h: 42, vx: 0, vy: 0, grounded: false };
        this.syncBody(this.player);
    }

    private addEnemy(x: number, y: number) {
        const node = this.makeNode("Goomba", this.worldRoot);
        node.width = 42;
        node.height = 38;
        node.addComponent(cc.Sprite);
        const enemy: Enemy = { node, x, y, w: 42, h: 38, vx: -62, vy: 0, grounded: false, alive: true, originX: x, patrol: 170, squashed: 0 };
        this.enemies.push(enemy);
        this.syncBody(enemy);
    }

    private createFlag() {
        this.makeRect("FlagPole", this.worldWidth - 120, -66, 8, 318, cc.color(245, 244, 220, 255), this.worldRoot);
        this.makeRect("Flag", this.worldWidth - 80, 86, 80, 42, cc.color(221, 64, 47, 255), this.worldRoot);
    }

    private updatePlayer(dt: number) {
        this.respawnInputLock = Math.max(0, this.respawnInputLock - dt);
        const canMove = this.respawnInputLock <= 0;
        const left = canMove && !!(this.keys[cc.macro.KEY.left] || this.keys[cc.macro.KEY.a]);
        const right = canMove && !!(this.keys[cc.macro.KEY.right] || this.keys[cc.macro.KEY.d]);
        if (left === right) {
            this.player.vx *= 0.82;
        } else {
            this.player.vx = left ? -this.moveSpeed : this.moveSpeed;
            this.direction = left ? -1 : 1;
        }
        this.player.vy = Math.max(this.maxFall, this.player.vy + this.gravity * dt);
        this.moveBody(this.player, this.player.vx * dt, 0, null);
        this.moveBody(this.player, 0, this.player.vy * dt, (solid, vertical) => this.onPlayerBlockHit(solid, vertical));
        this.invulnerable = Math.max(0, this.invulnerable - dt);
        this.syncBody(this.player);
        if (this.player.y < -420) this.fallOutOfBounds();
    }

    private jump() {
        if (this.mode !== "playing" || this.paused || !this.player.grounded) return;
        this.player.vy = this.jumpSpeed;
        this.player.grounded = false;
        this.playEffect(this.jumpSound);
    }

    private onPlayerBlockHit(solid: Solid, vertical: number) {
        if (vertical > 0 && solid.kind === "question" && !solid.used) {
            solid.used = true;
            solid.bump = 0.18;
            this.paintQuestion(solid, true);
            this.spawnMushroom(solid.x + 2, solid.y + solid.h + 6);
            this.score += 200;
            this.playEffect(this.coinSound);
        }
    }

    private updateEnemies(dt: number) {
        for (let i = 0; i < this.enemies.length; i++) {
            const enemy = this.enemies[i];
            if (!enemy.alive) {
                enemy.squashed -= dt;
                continue;
            }
            enemy.vy = Math.max(this.maxFall, enemy.vy + this.gravity * dt);
            if (Math.abs(enemy.x - enemy.originX) > enemy.patrol) enemy.vx *= -1;
            this.moveBody(enemy, enemy.vx * dt, 0, () => enemy.vx *= -1);
            this.moveBody(enemy, 0, enemy.vy * dt, null);
            this.syncBody(enemy);

            if (!this.overlap(this.player, enemy)) continue;
            const stomp = this.player.vy < -120 && this.player.y - enemy.y > 16;
            if (stomp) {
                enemy.alive = false;
                enemy.squashed = 0.35;
                enemy.node.scaleY = 0.38;
                this.player.vy = 390;
                this.score += 500;
                this.playEffect(this.stompSound);
                this.burst(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2);
            } else {
                this.hurtPlayer();
            }
        }
        for (let i = this.enemies.length - 1; i >= 0; i--) {
            if (!this.enemies[i].alive && this.enemies[i].squashed <= 0) {
                this.enemies[i].node.destroy();
                this.enemies.splice(i, 1);
            }
        }
    }

    private spawnMushroom(x: number, y: number) {
        const node = this.makeMushroomNode();
        const pickup: Pickup = { node, x, y, w: 34, h: 34, vx: 92, vy: 180, grounded: false, collected: false };
        this.pickups.push(pickup);
        this.syncBody(pickup);
        this.playEffect(this.powerSound);
    }

    private updatePickups(dt: number) {
        for (let i = 0; i < this.pickups.length; i++) {
            const pickup = this.pickups[i];
            pickup.vy = Math.max(this.maxFall, pickup.vy + this.gravity * dt);
            this.moveBody(pickup, pickup.vx * dt, 0, () => pickup.vx *= -1);
            this.moveBody(pickup, 0, pickup.vy * dt, null);
            this.syncBody(pickup);
            if (this.overlap(this.player, pickup)) {
                pickup.collected = true;
                this.playerBig = true;
                this.player.w = 40;
                this.player.h = 58;
                this.score += 1000;
                this.playEffect(this.powerSound);
                this.burst(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2);
            }
        }
        for (let i = this.pickups.length - 1; i >= 0; i--) {
            if (this.pickups[i].collected || this.pickups[i].y < -460) {
                this.pickups[i].node.destroy();
                this.pickups.splice(i, 1);
            }
        }
    }

    private updateBlocks(dt: number) {
        for (let i = 0; i < this.solids.length; i++) {
            const solid = this.solids[i];
            if (solid.bump > 0) {
                solid.bump = Math.max(0, solid.bump - dt);
                solid.node.y = solid.y + solid.h / 2 + Math.sin((solid.bump / 0.18) * Math.PI) * 10;
            }
        }
    }

    private updateCamera() {
        this.cameraX = this.clamp(this.player.x - 365, 0, Math.max(0, this.worldWidth - this.viewWidth));
        this.worldRoot.x = -this.cameraX - this.viewWidth / 2;
    }

    private moveBody(body: Body, dx: number, dy: number, hit: (solid: Solid, vertical: number) => void) {
        if (dx !== 0) {
            body.x += dx;
            for (let i = 0; i < this.solids.length; i++) {
                const solid = this.solids[i];
                if (!this.overlap(body, solid)) continue;
                if (dx > 0) body.x = solid.x - body.w;
                else body.x = solid.x + solid.w;
                body.vx = 0;
                if (hit) hit(solid, 0);
            }
        }
        if (dy !== 0) {
            body.y += dy;
            body.grounded = false;
            for (let i = 0; i < this.solids.length; i++) {
                const solid = this.solids[i];
                if (!this.overlap(body, solid)) continue;
                if (dy < 0) {
                    body.y = solid.y + solid.h;
                    body.grounded = true;
                    if (hit) hit(solid, -1);
                } else {
                    body.y = solid.y - body.h;
                    if (hit) hit(solid, 1);
                }
                body.vy = 0;
            }
        }
    }

    private hurtPlayer() {
        if (this.invulnerable > 0 || this.mode !== "playing") return;
        if (this.playerBig) {
            this.playerBig = false;
            this.player.w = 34;
            this.player.h = 42;
            this.invulnerable = 1.4;
            this.playEffect(this.hurtSound);
            return;
        }
        this.loseLifeAndRespawn();
    }

    private fallOutOfBounds() {
        if (this.mode !== "playing") return;
        this.playerBig = false;
        this.loseLifeAndRespawn();
    }

    private loseLifeAndRespawn() {
        this.lives -= 1;
        this.playEffect(this.dieSound);
        if (this.lives <= 0) {
            this.gameOver();
            return;
        }
        this.respawnPlayer();
    }

    private respawnPlayer() {
        this.player.x = 72;
        this.player.y = -170;
        this.player.vx = 0;
        this.player.vy = 0;
        this.player.w = 34;
        this.player.h = 42;
        this.player.grounded = false;
        this.invulnerable = 1.8;
        this.respawnInputLock = 0.35;
        this.syncBody(this.player);
    }

    private levelClear() {
        this.mode = "clear";
        this.menuRoot.active = true;
        this.showMainMenu("Level clear! Score " + this.padScore(this.score));
        this.playEffect(this.clearSound);
        if (this.bgm) cc.audioEngine.stopMusic();
    }

    private gameOver() {
        this.mode = "over";
        this.menuRoot.active = true;
        this.showMainMenu("Game over. Try again from the start menu.");
        this.playEffect(this.dieSound);
        if (this.bgm) cc.audioEngine.stopMusic();
    }

    private animateSprites() {
        if (!this.player) return;
        const playerSprite = this.player.node.getComponent(cc.Sprite);
        const running = Math.abs(this.player.vx) > 20 && this.player.grounded;
        const playerFrame = this.player.grounded ? (running ? Math.floor(this.clock * 10) % 3 : 0) : 2;
        if (this.playerBig && this.bigAtlas) {
            playerSprite.spriteFrame = this.bigAtlas.getSpriteFrame("mario_big_" + playerFrame);
        } else if (this.smallAtlas) {
            playerSprite.spriteFrame = this.smallAtlas.getSpriteFrame("mario_small_" + playerFrame);
        }
        this.player.node.scaleX = this.direction < 0 ? -1 : 1;
        this.player.node.opacity = this.invulnerable > 0 && Math.floor(this.clock * 18) % 2 === 0 ? 90 : 255;

        for (let i = 0; i < this.enemies.length; i++) {
            if (!this.goombaAtlas) continue;
            const sprite = this.enemies[i].node.getComponent(cc.Sprite);
            sprite.spriteFrame = this.goombaAtlas.getSpriteFrame("Goomba_" + (Math.floor(this.clock * 8) % 2));
        }
    }

    private makeMushroomNode(): cc.Node {
        const node = this.makeNode("Mushroom", this.worldRoot);
        node.width = 34;
        node.height = 34;
        const top = this.makeRect("Cap", 0, 6, 34, 22, cc.color(234, 65, 44, 255), node);
        const stem = this.makeRect("Stem", 0, -9, 20, 12, cc.color(239, 205, 151, 255), node);
        top.zIndex = 2;
        stem.zIndex = 1;
        this.makeRect("SpotA", -9, 8, 7, 7, cc.color(255, 246, 222, 255), node);
        this.makeRect("SpotB", 9, 8, 7, 7, cc.color(255, 246, 222, 255), node);
        return node;
    }

    private burst(x: number, y: number) {
        for (let i = 0; i < 10; i++) {
            const p = this.makeRect("Spark", x, y, 6, 6, cc.color(247, 215, 116, 255), this.worldRoot);
            const angle = Math.random() * Math.PI * 2;
            const speed = 90 + Math.random() * 150;
            p["vx"] = Math.cos(angle) * speed;
            p["vy"] = Math.sin(angle) * speed;
            p["life"] = 0.45;
            this.particles.push(p);
        }
    }

    private updateParticleNodes(dt: number) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            if (!p.isValid) {
                this.particles.splice(i, 1);
                continue;
            }
            p["life"] -= dt;
            p["vy"] -= 650 * dt;
            p.x += p["vx"] * dt;
            p.y += p["vy"] * dt;
            p.opacity = Math.max(0, p["life"] / 0.45 * 255);
            if (p["life"] <= 0) {
                p.destroy();
                this.particles.splice(i, 1);
            }
        }
    }

    private paintQuestion(solid: Solid, used: boolean) {
        solid.node.removeAllChildren();
        const g = solid.node.getComponent(cc.Graphics);
        g.clear();
        g.fillColor = used ? cc.color(144, 108, 58, 255) : cc.color(229, 168, 50, 255);
        g.rect(-solid.w / 2, -solid.h / 2, solid.w, solid.h);
        g.fill();
        const mark = this.makeLabel(used ? "!" : "?", 0, -2, 28, solid.node);
        mark.node.color = used ? cc.color(90, 62, 30, 255) : cc.color(255, 242, 166, 255);
    }

    private drawSky(selectedLevel: number) {
        this.backgroundRoot.removeAllChildren();
        if (selectedLevel === 2) {
            this.makeRect("NightSky", 0, 0, 960, 540, cc.color(14, 22, 48, 255), this.backgroundRoot);
            this.makeCircle("Moon", 315, 168, 34, cc.color(246, 238, 190, 255), this.backgroundRoot);
            this.makeCircle("MoonShade", 330, 178, 28, cc.color(14, 22, 48, 255), this.backgroundRoot);
            const stars = [[-410, 188], [-330, 132], [-215, 206], [-96, 154], [42, 198], [164, 142], [260, 214], [398, 118]];
            for (let i = 0; i < stars.length; i++) {
                this.makeRect("Star", stars[i][0], stars[i][1], 6, 6, cc.color(255, 244, 188, 230), this.backgroundRoot);
            }
            this.makeRect("HillA", -250, -190, 280, 110, cc.color(35, 96, 78, 255), this.backgroundRoot);
            this.makeRect("HillB", 130, -180, 360, 130, cc.color(27, 83, 72, 255), this.backgroundRoot);
            this.makeRect("CloudA", -300, 160, 120, 42, cc.color(166, 178, 204, 135), this.backgroundRoot);
            this.makeRect("CloudB", 185, 185, 150, 48, cc.color(181, 192, 216, 145), this.backgroundRoot);
            return;
        }
        this.makeRect("Sky", 0, 0, 960, 540, cc.color(105, 184, 238, 255), this.backgroundRoot);
        this.makeRect("HillA", -250, -190, 280, 110, cc.color(79, 170, 86, 255), this.backgroundRoot);
        this.makeRect("HillB", 130, -180, 360, 130, cc.color(69, 154, 78, 255), this.backgroundRoot);
        this.makeRect("CloudA", -300, 160, 120, 42, cc.color(255, 255, 255, 220), this.backgroundRoot);
        this.makeRect("CloudB", 185, 185, 150, 48, cc.color(255, 255, 255, 230), this.backgroundRoot);
    }

    private makeNode(name: string, parent: cc.Node): cc.Node {
        const node = new cc.Node(name);
        if (parent) parent.addChild(node);
        return node;
    }

    private makeRect(name: string, x: number, y: number, w: number, h: number, color: cc.Color, parent: cc.Node): cc.Node {
        const node = this.makeNode(name, parent);
        node.setPosition(x, y);
        node.width = w;
        node.height = h;
        const g = node.addComponent(cc.Graphics);
        g.fillColor = color;
        g.rect(-w / 2, -h / 2, w, h);
        g.fill();
        return node;
    }

    private makeCircle(name: string, x: number, y: number, radius: number, color: cc.Color, parent: cc.Node): cc.Node {
        const node = this.makeNode(name, parent);
        node.setPosition(x, y);
        node.width = radius * 2;
        node.height = radius * 2;
        const g = node.addComponent(cc.Graphics);
        g.fillColor = color;
        g.circle(0, 0, radius);
        g.fill();
        return node;
    }

    private makeLabel(text: string, x: number, y: number, size: number, parent: cc.Node): cc.Label {
        const node = this.makeNode("Label", parent);
        node.setPosition(x, y);
        node.color = cc.color(255, 247, 214, 255);
        const label = node.addComponent(cc.Label);
        label.string = text;
        label.fontSize = size;
        label.lineHeight = size + 6;
        label.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
        label.verticalAlign = cc.Label.VerticalAlign.CENTER;
        return label;
    }

    private makeButton(text: string, x: number, y: number, w: number, h: number, parent: cc.Node, callback: () => void) {
        const node = this.makeRect("Button", x, y, w, h, cc.color(242, 193, 78, 255), parent);
        node.zIndex = 4;
        const label = this.makeLabel(text, 0, 0, 22, node);
        label.node.color = cc.color(33, 20, 7, 255);
        node.on(cc.Node.EventType.TOUCH_END, callback, this);
    }

    private syncBody(body: Body) {
        body.node.setPosition(body.x + body.w / 2, body.y + body.h / 2);
        body.node.width = body.w;
        body.node.height = body.h;
    }

    private updateHud() {
        this.lifeLabel.string = "LIFE " + this.lives;
        this.scoreLabel.string = "SCORE " + this.padScore(this.score);
        this.timeLabel.string = "TIME " + Math.max(0, Math.ceil(this.timeLeft));
        this.worldLabel.string = "WORLD 1-" + this.level;
    }

    private playEffect(clip: cc.AudioClip) {
        if (clip) cc.audioEngine.playEffect(clip, false);
    }

    private overlap(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean {
        return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    }

    private clamp(value: number, min: number, max: number): number {
        return Math.max(min, Math.min(max, value));
    }

    private padScore(value: number): string {
        const raw = "000000" + Math.max(0, Math.floor(value)).toString();
        return raw.substr(raw.length - 6);
    }
}
