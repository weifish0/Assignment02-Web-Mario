const { ccclass } = cc._decorator;
declare const firebase: any;

type GameMode = "menu" | "select" | "playing" | "clear" | "over";
type SolidKind = "ground" | "brick" | "question";
type EnemyKind = "goomba" | "turtle";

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
    kind: EnemyKind;
    alive: boolean;
    originX: number;
    patrol: number;
    squashed: number;
}

interface Pickup extends Body {
    collected: boolean;
}

interface LeaderboardEntry {
    name: string;
    score: number;
    level: number;
    updatedAtMillis: number;
}

@ccclass
export default class GameMgr extends cc.Component {
    private canvas: cc.Node = null;
    private backgroundRoot: cc.Node = null;
    private worldRoot: cc.Node = null;
    private uiRoot: cc.Node = null;
    private menuRoot: cc.Node = null;
    private overlayRoot: cc.Node = null;

    private lifeLabel: cc.Label = null;
    private scoreLabel: cc.Label = null;
    private timeLabel: cc.Label = null;
    private worldLabel: cc.Label = null;
    private messageLabel: cc.Label = null;
    private authLabel: cc.Label = null;
    private userHud: cc.Node = null;
    private userAvatar: cc.Node = null;
    private userNameLabel: cc.Label = null;
    private userIdLabel: cc.Label = null;
    private helpTooltip: cc.Node = null;

    private smallAtlas: cc.SpriteAtlas = null;
    private bigAtlas: cc.SpriteAtlas = null;
    private goombaAtlas: cc.SpriteAtlas = null;
    private turtleAtlas: cc.SpriteAtlas = null;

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
    private scenicNodes: cc.Node[] = [];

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
    private runDustCooldown: number = 0;
    private paused: boolean = false;
    private leaderboardOpen: boolean = false;
    private menuMessage: string = "Move, jump, collect, and reach the flag.";

    private firebaseReady: boolean = false;
    private firebaseAuth: any = null;
    private firebaseDb: any = null;
    private firebaseUser: any = null;
    private firebaseMessage: string = "Firebase loading...";
    private firebaseScriptsLoading: boolean = false;
    private leaderboardEntries: LeaderboardEntry[] = [];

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
        this.initFirebase();
        this.showMainMenu("Move, jump, collect, and reach the flag.");
        this.buildLevel(1);
    }

    update(dt: number) {
        this.clock += dt;
        this.updateScenery(dt);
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
        this.overlayRoot = this.makeNode("Overlay", this.canvas);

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
        cc.loader.loadRes("enemies/Turtle", cc.SpriteAtlas, (err, atlas: cc.SpriteAtlas) => {
            if (!err) this.turtleAtlas = atlas;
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
        this.createUserHud();
        this.createHelpHud();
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
        if ((event.keyCode === cc.macro.KEY.m || event.keyCode === 77) && this.mode !== "menu") {
            this.openMenuFromGame();
        }
    }

    private onKeyUp(event: cc.Event.EventKeyboard) {
        this.keys[event.keyCode] = false;
    }

    private showMainMenu(message: string) {
        this.mode = "menu";
        this.paused = false;
        this.leaderboardOpen = false;
        this.menuMessage = message;
        this.menuRoot.removeAllChildren();
        this.menuRoot.active = true;
        this.drawMenuPanel(message);
        this.makeButton("LEADERBOARD", 0, 148, 210, 38, this.menuRoot, () => this.showLeaderboard());
        this.makeButton("START", -90, -34, 150, 46, this.menuRoot, () => this.startGame(1));
        this.makeButton("LEVEL", 90, -34, 150, 46, this.menuRoot, () => this.showLevelSelect());
        this.makeButton(this.firebaseUser ? "LOGOUT" : "GOOGLE LOGIN", 0, -88, 210, 42, this.menuRoot, () => this.toggleLogin());
        this.authLabel = this.makeLabel(this.getAuthStatusText(), 0, -130, 16, this.menuRoot);
        this.authLabel.node.zIndex = 3;
        this.makeLabel("A/D or arrows move - Space/W jump - P pause", 0, -164, 18, this.menuRoot);
    }

    private showLevelSelect() {
        this.mode = "select";
        this.leaderboardOpen = false;
        this.menuRoot.removeAllChildren();
        this.drawMenuPanel("Choose a world. World 1-2 is faster and has more gaps.");
        this.makeButton("WORLD 1-1", -110, -45, 170, 46, this.menuRoot, () => this.startGame(1));
        this.makeButton("WORLD 1-2", 110, -45, 170, 46, this.menuRoot, () => this.startGame(2));
        this.makeButton("BACK", 0, -106, 120, 42, this.menuRoot, () => this.showMainMenu("Move, jump, collect, and reach the flag."));
    }

    private drawMenuPanel(message: string) {
        const shade = this.makeRect("MenuShade", 0, 0, 960, 540, cc.color(6, 10, 18, 130), this.menuRoot);
        shade.zIndex = 1;
        const panel = this.makeRect("Panel", 0, 12, 540, 376, cc.color(20, 35, 58, 235), this.menuRoot);
        panel.zIndex = 2;
        this.makeLabel("WEB MARIO", 0, 98, 54, this.menuRoot).node.zIndex = 3;
        this.makeLabel(message, 0, 34, 20, this.menuRoot).node.zIndex = 3;
    }

    private showLeaderboard(message?: string, skipLoad?: boolean) {
        this.mode = "menu";
        this.paused = false;
        this.leaderboardOpen = true;
        this.menuRoot.removeAllChildren();
        this.menuRoot.active = true;
        this.drawLeaderboardPanel();

        this.makeLabel("RANK", -188, 96, 18, this.menuRoot).node.zIndex = 3;
        this.makeLabel("PLAYER", -68, 96, 18, this.menuRoot).node.zIndex = 3;
        this.makeLabel("SCORE", 94, 96, 18, this.menuRoot).node.zIndex = 3;
        this.makeLabel("WORLD", 198, 96, 18, this.menuRoot).node.zIndex = 3;

        if (message) {
            this.makeLabel(message, 0, 38, 18, this.menuRoot).node.zIndex = 3;
        } else if (this.leaderboardEntries.length === 0) {
            this.makeLabel("No scores yet. Sign in and clear a stage.", 0, 38, 18, this.menuRoot).node.zIndex = 3;
        } else {
            for (let i = 0; i < this.leaderboardEntries.length; i++) {
                const entry = this.leaderboardEntries[i];
                const y = 68 - i * 24;
                this.makeLabel((i + 1).toString(), -188, y, 17, this.menuRoot).node.zIndex = 3;
                this.makeLabel(this.truncateName(entry.name), -68, y, 17, this.menuRoot).node.zIndex = 3;
                this.makeLabel(this.padScore(entry.score), 94, y, 17, this.menuRoot).node.zIndex = 3;
                this.makeLabel("1-" + entry.level, 198, y, 17, this.menuRoot).node.zIndex = 3;
            }
        }

        this.makeButton("REFRESH", -125, -104, 150, 40, this.menuRoot, () => this.loadLeaderboard());
        this.makeButton(this.firebaseUser ? "LOGOUT" : "LOGIN", 45, -104, 120, 40, this.menuRoot, () => this.toggleLogin());
        this.makeButton("BACK", 188, -104, 110, 40, this.menuRoot, () => this.showMainMenu("Move, jump, collect, and reach the flag."));
        this.authLabel = this.makeLabel(this.getAuthStatusText(), 0, -142, 16, this.menuRoot);
        this.authLabel.node.zIndex = 3;

        if (!skipLoad) this.loadLeaderboard();
    }

    private drawLeaderboardPanel() {
        const shade = this.makeRect("MenuShade", 0, 0, 960, 540, cc.color(6, 10, 18, 135), this.menuRoot);
        shade.zIndex = 1;
        const panel = this.makeRect("LeaderboardPanel", 0, 54, 630, 380, cc.color(20, 35, 58, 235), this.menuRoot);
        panel.zIndex = 2;
        this.makeLabel("LEADERBOARD", 0, 166, 38, this.menuRoot).node.zIndex = 3;
    }

    private startGame(selectedLevel: number) {
        this.level = selectedLevel;
        this.buildLevel(selectedLevel);
        this.mode = "playing";
        this.paused = false;
        this.leaderboardOpen = false;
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
        this.runDustCooldown = 0;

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
        const enemies = selectedLevel === 1
            ? [
                { x: 680, kind: "goomba" as EnemyKind },
                { x: 1180, kind: "goomba" as EnemyKind },
                { x: 2240, kind: "goomba" as EnemyKind },
                { x: this.worldWidth - 420, kind: "turtle" as EnemyKind }
            ]
            : [
                { x: 650, kind: "goomba" as EnemyKind },
                { x: 1180, kind: "goomba" as EnemyKind },
                { x: 1860, kind: "goomba" as EnemyKind },
                { x: 2240, kind: "goomba" as EnemyKind },
                { x: 3140, kind: "goomba" as EnemyKind },
                { x: this.worldWidth - 440, kind: "turtle" as EnemyKind }
            ];
        for (let i = 0; i < enemies.length; i++) {
            this.addEnemy(enemies[i].x, enemyY, enemies[i].kind);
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
        this.paintSolid(solid);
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

    private addEnemy(x: number, y: number, kind: EnemyKind) {
        const node = this.makeNode(kind === "turtle" ? "Turtle" : "Goomba", this.worldRoot);
        node.width = kind === "turtle" ? 38 : 42;
        node.height = kind === "turtle" ? 52 : 38;
        node.addComponent(cc.Sprite);
        const enemy: Enemy = {
            node,
            x,
            y,
            w: node.width,
            h: node.height,
            vx: kind === "turtle" ? -82 : -62,
            vy: 0,
            grounded: false,
            kind,
            alive: true,
            originX: x,
            patrol: kind === "turtle" ? 230 : 170,
            squashed: 0
        };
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
        this.updateRunDust(dt);
        if (this.player.y < -420) this.fallOutOfBounds();
    }

    private updateRunDust(dt: number) {
        this.runDustCooldown = Math.max(0, this.runDustCooldown - dt);
        if (!this.player.grounded || Math.abs(this.player.vx) < 140 || this.runDustCooldown > 0) return;
        this.runDustCooldown = 0.07;
        const dustX = this.player.x + (this.direction > 0 ? 2 : this.player.w - 2);
        for (let i = 0; i < 2; i++) {
            const puff = this.makeCircle("RunDust", dustX, this.player.y + 8 + i * 2, 3 + Math.random() * 3, cc.color(238, 206, 147, 155), this.worldRoot);
            puff["vx"] = -this.direction * (45 + Math.random() * 50);
            puff["vy"] = 28 + Math.random() * 24;
            puff["life"] = 0.28;
            this.particles.push(puff);
        }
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
            const speedBeforeHit = enemy.vx || (enemy.kind === "turtle" ? -82 : -62);
            this.moveBody(enemy, enemy.vx * dt, 0, () => enemy.vx = -speedBeforeHit);
            this.moveBody(enemy, 0, enemy.vy * dt, null);
            this.syncBody(enemy);

            if (!this.overlap(this.player, enemy)) continue;
            const stomp = this.player.vy < -120 && this.player.y - enemy.y > 16;
            if (stomp) {
                this.defeatEnemy(enemy, enemy.kind === "turtle" ? 800 : 500);
                this.player.vy = 390;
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
            this.updatePickupEnemyHits(pickup);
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

    private updatePickupEnemyHits(pickup: Pickup) {
        for (let i = 0; i < this.enemies.length; i++) {
            const enemy = this.enemies[i];
            if (!enemy.alive || !this.overlap(pickup, enemy)) continue;
            this.defeatEnemy(enemy, 500);
            pickup.vx *= -1;
            pickup.vy = Math.max(pickup.vy, 220);
        }
    }

    private defeatEnemy(enemy: Enemy, points: number) {
        enemy.alive = false;
        enemy.squashed = 0.35;
        enemy.node.scaleY = 0.38;
        enemy.vx = 0;
        enemy.vy = 0;
        this.score += points;
        this.playEffect(this.stompSound);
        this.burst(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2);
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
        const remainingSeconds = Math.max(0, Math.ceil(this.timeLeft));
        const timeBonus = remainingSeconds * 50;
        this.score += timeBonus;
        this.updateHud();
        this.submitScore();
        this.menuRoot.active = true;
        this.showMainMenu("Level clear! Score " + this.padScore(this.score) + "\n(Time Bonus: +" + timeBonus + ")");
        this.playEffect(this.clearSound);
        if (this.bgm) cc.audioEngine.stopMusic();
    }

    private gameOver() {
        this.mode = "over";
        this.submitScore();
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
            const enemy = this.enemies[i];
            if (enemy.kind === "turtle") {
                if (!this.turtleAtlas) continue;
                const sprite = enemy.node.getComponent(cc.Sprite);
                const frame = Math.floor(this.clock * 8) % 6;
                sprite.spriteFrame = this.turtleAtlas.getSpriteFrame("turtle_" + frame);
                enemy.node.scaleX = enemy.vx > 0 ? -1 : 1;
                continue;
            }
            if (!this.goombaAtlas) continue;
            const sprite = enemy.node.getComponent(cc.Sprite);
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

    private paintSolid(solid: Solid) {
        const g = solid.node.getComponent(cc.Graphics);
        g.clear();
        if (solid.kind === "ground") {
            g.fillColor = cc.color(101, 62, 32, 255);
            g.rect(-solid.w / 2, -solid.h / 2, solid.w, solid.h);
            g.fill();
            g.fillColor = this.level === 2 ? cc.color(63, 145, 101, 255) : cc.color(73, 179, 79, 255);
            g.rect(-solid.w / 2, solid.h / 2 - 18, solid.w, 18);
            g.fill();
            g.fillColor = this.level === 2 ? cc.color(134, 88, 45, 255) : cc.color(151, 96, 45, 255);
            for (let x = -solid.w / 2 + 20; x < solid.w / 2; x += 42) {
                g.rect(x, -solid.h / 2 + 18, 18, 10);
                g.rect(x + 14, -solid.h / 2 + 44, 12, 8);
            }
            g.fill();
            g.fillColor = cc.color(48, 40, 31, 85);
            for (let x = -solid.w / 2 + 36; x < solid.w / 2; x += 72) {
                g.rect(x, -solid.h / 2, 3, solid.h - 18);
            }
            g.fill();
            return;
        }

        if (solid.kind === "question") return;
        g.fillColor = this.level === 2 ? cc.color(143, 72, 63, 255) : cc.color(187, 91, 48, 255);
        g.rect(-solid.w / 2, -solid.h / 2, solid.w, solid.h);
        g.fill();
        g.fillColor = this.level === 2 ? cc.color(203, 119, 88, 255) : cc.color(236, 140, 65, 255);
        g.rect(-solid.w / 2 + 4, solid.h / 2 - 9, solid.w - 8, 5);
        g.fill();
        g.fillColor = cc.color(85, 45, 35, 150);
        for (let x = -solid.w / 2 + this.tile; x < solid.w / 2; x += this.tile) {
            g.rect(x - 2, -solid.h / 2 + 4, 4, solid.h - 8);
        }
        g.rect(-solid.w / 2, -2, solid.w, 4);
        g.fill();
    }

    private paintQuestion(solid: Solid, used: boolean) {
        solid.node.removeAllChildren();
        const g = solid.node.getComponent(cc.Graphics);
        g.clear();
        g.fillColor = used ? cc.color(144, 108, 58, 255) : cc.color(235, 172, 40, 255);
        g.rect(-solid.w / 2, -solid.h / 2, solid.w, solid.h);
        g.fill();
        g.fillColor = used ? cc.color(173, 133, 77, 255) : cc.color(255, 210, 72, 255);
        g.rect(-solid.w / 2 + 4, solid.h / 2 - 8, solid.w - 8, 4);
        g.fill();
        g.fillColor = cc.color(91, 56, 29, 110);
        g.rect(-solid.w / 2, -solid.h / 2, solid.w, 4);
        g.rect(solid.w / 2 - 4, -solid.h / 2, 4, solid.h);
        g.fill();
        const mark = this.makeLabel(used ? "!" : "?", 0, -2, 28, solid.node);
        mark.node.color = used ? cc.color(90, 62, 30, 255) : cc.color(255, 242, 166, 255);
    }

    private drawSky(selectedLevel: number) {
        this.backgroundRoot.removeAllChildren();
        this.scenicNodes = [];
        if (selectedLevel === 2) {
            this.drawSkyBands([cc.color(10, 16, 39, 255), cc.color(15, 24, 54, 255), cc.color(23, 39, 78, 255), cc.color(37, 63, 93, 255)]);
            this.makeCircle("Moon", 315, 168, 34, cc.color(246, 238, 190, 255), this.backgroundRoot);
            this.makeCircle("MoonShade", 330, 178, 28, cc.color(14, 22, 48, 255), this.backgroundRoot);
            const stars = [[-430, 206], [-360, 132], [-278, 188], [-188, 222], [-96, 154], [42, 198], [164, 142], [260, 214], [398, 118], [430, 205]];
            for (let i = 0; i < stars.length; i++) {
                const star = this.makeRect("Star", stars[i][0], stars[i][1], 6, 6, cc.color(255, 244, 188, 230), this.backgroundRoot);
                star.angle = 45;
                this.addScenicMotion(star, "twinkle", 0, stars[i][1], 0, 0, 0.75 + i * 0.12, i * 0.9, 130);
            }
            this.makeCircle("HillA", -250, -248, 180, cc.color(31, 92, 72, 255), this.backgroundRoot);
            this.makeCircle("HillB", 118, -250, 220, cc.color(24, 75, 66, 255), this.backgroundRoot);
            this.makeCircle("HillC", 360, -260, 145, cc.color(45, 102, 82, 255), this.backgroundRoot);
            this.makeCloud("NightCloudA", -330, 156, 0.92, cc.color(159, 174, 205, 150), 14, 7, 0.8);
            this.makeCloud("NightCloudB", 205, 190, 1.12, cc.color(182, 193, 219, 150), -10, 8, 1.1);
            this.makeAmbientLights(true);
            return;
        }
        this.drawSkyBands([cc.color(75, 169, 238, 255), cc.color(105, 194, 241, 255), cc.color(141, 216, 240, 255), cc.color(172, 229, 229, 255)]);
        const sun = this.makeCircle("Sun", 318, 172, 38, cc.color(255, 214, 89, 255), this.backgroundRoot);
        this.addScenicMotion(sun, "float", 0, 172, 0, 3, 0.9, 0.3, 255);
        for (let i = 0; i < 8; i++) {
            const ray = this.makeRect("SunRay", 318, 172, 6, 88, cc.color(255, 220, 96, 88), this.backgroundRoot);
            ray.angle = i * 45;
            this.addScenicMotion(ray, "ray", 0, 172, 0, 0, 0.75, i * 0.4, 80);
        }
        this.makeCircle("HillA", -285, -245, 190, cc.color(64, 166, 84, 255), this.backgroundRoot);
        this.makeCircle("HillB", 120, -246, 230, cc.color(55, 148, 76, 255), this.backgroundRoot);
        this.makeCircle("HillC", 380, -265, 160, cc.color(89, 183, 91, 255), this.backgroundRoot);
        this.makeCloud("CloudA", -320, 162, 1, cc.color(255, 255, 246, 230), 18, 8, 0.8);
        this.makeCloud("CloudB", 205, 190, 1.18, cc.color(255, 252, 240, 235), -12, 7, 1.1);
        this.makeAmbientLights(false);
    }

    private drawSkyBands(colors: cc.Color[]) {
        const bandH = 540 / colors.length;
        for (let i = 0; i < colors.length; i++) {
            this.makeRect("SkyBand", 0, 270 - bandH / 2 - i * bandH, 960, bandH + 1, colors[i], this.backgroundRoot);
        }
    }

    private makeCloud(name: string, x: number, y: number, scale: number, color: cc.Color, vx: number, amp: number, speed: number) {
        const cloud = this.makeNode(name, this.backgroundRoot);
        cloud.setPosition(x, y);
        cloud.scale = scale;
        this.makeCircle(name + "A", -42, -4, 28, color, cloud);
        this.makeCircle(name + "B", -10, 10, 34, color, cloud);
        this.makeCircle(name + "C", 30, 0, 27, color, cloud);
        this.makeRect(name + "Base", -4, -18, 112, 30, color, cloud);
        this.addScenicMotion(cloud, "drift", vx, y, amp, 0, speed, x * 0.01, 220);
    }

    private makeAmbientLights(night: boolean) {
        for (let i = 0; i < 14; i++) {
            const x = -430 + i * 66;
            const y = night ? -40 + (i % 5) * 34 : -155 + (i % 4) * 28;
            const color = night ? cc.color(166, 236, 151, 145) : cc.color(255, 242, 154, 105);
            const light = this.makeCircle(night ? "Firefly" : "Dust", x, y, night ? 4 : 3, color, this.backgroundRoot);
            this.addScenicMotion(light, "float", 0, y, night ? 18 : 10, 0, 0.9 + (i % 4) * 0.17, i * 0.55, night ? 185 : 95);
        }
    }

    private addScenicMotion(node: cc.Node, kind: string, vx: number, baseY: number, amp: number, drift: number, speed: number, phase: number, baseOpacity: number) {
        node["motionKind"] = kind;
        node["vx"] = vx;
        node["baseY"] = baseY;
        node["amp"] = amp;
        node["drift"] = drift;
        node["speed"] = speed;
        node["phase"] = phase;
        node["baseOpacity"] = baseOpacity;
        node.opacity = baseOpacity;
        this.scenicNodes.push(node);
    }

    private updateScenery(dt: number) {
        for (let i = 0; i < this.scenicNodes.length; i++) {
            const node = this.scenicNodes[i];
            if (!node || !node.isValid) continue;
            const kind = node["motionKind"];
            const phase = node["phase"] || 0;
            const speed = node["speed"] || 1;
            const amp = node["amp"] || 0;
            const baseY = node["baseY"] || node.y;
            if (kind === "drift") {
                node.x += (node["vx"] || 0) * dt;
                if (node.x > 560) node.x = -560;
                if (node.x < -560) node.x = 560;
                node.y = baseY + Math.sin(this.clock * speed + phase) * amp;
            } else if (kind === "twinkle") {
                node.opacity = Math.max(70, Math.min(255, (node["baseOpacity"] || 160) + Math.sin(this.clock * speed + phase) * 95));
            } else if (kind === "float") {
                node.y = baseY + Math.sin(this.clock * speed + phase) * amp;
                node.x += Math.sin(this.clock * 0.4 + phase) * (node["drift"] || 0) * dt;
                node.opacity = Math.max(45, Math.min(255, (node["baseOpacity"] || 120) + Math.sin(this.clock * speed + phase) * 35));
            } else if (kind === "ray") {
                node.angle += 6 * dt;
                node.opacity = Math.max(35, Math.min(130, (node["baseOpacity"] || 80) + Math.sin(this.clock * speed + phase) * 35));
            }
        }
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

    private openMenuFromGame() {
        this.paused = false;
        this.messageLabel.string = "";
        if (this.bgm) cc.audioEngine.stopMusic();
        this.showMainMenu("Menu opened. Start again or choose a level.");
    }

    private createUserHud() {
        this.userHud = this.makeNode("UserHud", this.uiRoot);
        this.userHud.setPosition(-438, 195);
        this.userHud.zIndex = 10;
        this.userAvatar = this.makeCircle("UserAvatar", 0, 0, 17, cc.color(45, 68, 98, 215), this.userHud);
        this.userNameLabel = this.makeLabel("Guest", 42, 8, 15, this.userHud);
        this.userNameLabel.node.anchorX = 0;
        this.userNameLabel.node.width = 170;
        this.userNameLabel.horizontalAlign = cc.Label.HorizontalAlign.LEFT;
        this.userNameLabel.node.color = cc.color(255, 247, 214, 255);
        this.userIdLabel = this.makeLabel("not signed in", 42, -11, 12, this.userHud);
        this.userIdLabel.node.anchorX = 0;
        this.userIdLabel.node.width = 170;
        this.userIdLabel.horizontalAlign = cc.Label.HorizontalAlign.LEFT;
        this.userIdLabel.node.color = cc.color(205, 224, 243, 255);
        this.updateUserHud();
    }

    private createHelpHud() {
        const help = this.makeCircle("HelpButton", 440, 236, 17, cc.color(242, 193, 78, 245), this.overlayRoot);
        help.zIndex = 30;
        const mark = this.makeLabel("?", 0, -1, 22, help);
        mark.node.color = cc.color(33, 20, 7, 255);
        help.on(cc.Node.EventType.MOUSE_ENTER, () => this.setHelpTooltipVisible(true), this);
        help.on(cc.Node.EventType.MOUSE_LEAVE, () => this.setHelpTooltipVisible(false), this);
        help.on(cc.Node.EventType.TOUCH_START, () => this.setHelpTooltipVisible(!this.helpTooltip.active), this);

        this.helpTooltip = this.makeRect("HelpTooltip", 302, 150, 300, 178, cc.color(16, 26, 42, 238), this.overlayRoot);
        this.helpTooltip.zIndex = 29;
        this.helpTooltip.active = false;
        this.makeLabel("BASIC CONTROLS", 0, 65, 18, this.helpTooltip).node.color = cc.color(242, 193, 78, 255);
        this.makeHelpLine("A / D or Left / Right: Move", -58, 32);
        this.makeHelpLine("W / Up / Space: Jump", -58, 8);
        this.makeHelpLine("P: Pause / Resume", -58, -16);
        this.makeHelpLine("M: Open Menu", -58, -40);
        this.makeHelpLine("Leaderboard: View high scores", -58, -64);
    }

    private makeHelpLine(text: string, x: number, y: number) {
        const label = this.makeLabel(text, x, y, 15, this.helpTooltip);
        label.node.anchorX = 0;
        label.node.width = 250;
        label.horizontalAlign = cc.Label.HorizontalAlign.LEFT;
        label.node.color = cc.color(255, 247, 214, 255);
    }

    private setHelpTooltipVisible(visible: boolean) {
        if (this.helpTooltip && this.helpTooltip.isValid) this.helpTooltip.active = visible;
    }

    private updateUserHud() {
        if (!this.userHud || !this.userHud.isValid) return;
        if (!this.firebaseUser) {
            this.paintAvatarFallback("?", cc.color(45, 68, 98, 215));
            this.userNameLabel.string = "Guest";
            this.userIdLabel.string = "not signed in";
            return;
        }

        const name = this.getUserName(this.firebaseUser);
        this.userNameLabel.string = this.truncateName(name);
        this.userIdLabel.string = "id " + this.shortUserId(this.firebaseUser.uid);
        this.paintAvatarFallback(name.substr(0, 1).toUpperCase(), cc.color(242, 193, 78, 235));
        this.loadAvatarImage(this.firebaseUser.photoURL);
    }

    private paintAvatarFallback(text: string, color: cc.Color) {
        if (!this.userAvatar || !this.userAvatar.isValid) return;
        this.userAvatar.removeAllChildren();
        this.userAvatar.removeComponent(cc.Sprite);
        let graphics = this.userAvatar.getComponent(cc.Graphics);
        if (!graphics) graphics = this.userAvatar.addComponent(cc.Graphics);
        graphics.clear();
        graphics.fillColor = color;
        graphics.circle(0, 0, 17);
        graphics.fill();
        const initial = this.makeLabel(text || "?", 0, -1, 16, this.userAvatar);
        initial.node.color = cc.color(33, 20, 7, 255);
    }

    private loadAvatarImage(url: string) {
        if (!url || !this.userAvatar || !this.userAvatar.isValid) return;
        cc.assetManager.loadRemote(url, { ext: ".png" }, (err: Error, texture: cc.Texture2D) => {
            if (err || !texture || !this.userAvatar || !this.userAvatar.isValid) return;
            this.userAvatar.removeAllChildren();
            const graphics = this.userAvatar.getComponent(cc.Graphics);
            if (graphics) graphics.clear();
            let sprite = this.userAvatar.getComponent(cc.Sprite);
            if (!sprite) sprite = this.userAvatar.addComponent(cc.Sprite);
            sprite.spriteFrame = new cc.SpriteFrame(texture);
            sprite.type = cc.Sprite.Type.SIMPLE;
            this.userAvatar.width = 34;
            this.userAvatar.height = 34;
        });
    }

    private initFirebase() {
        const win = window as any;
        if (!win.firebase || !win.firebase.auth || !win.firebase.firestore) {
            this.loadFirebaseScripts();
            return;
        }
        this.setupFirebase(win.firebase);
    }

    private setupFirebase(fb: any) {
        if (this.firebaseReady || !fb || !fb.auth || !fb.firestore) return;
        this.firebaseReady = true;
        this.firebaseAuth = fb.auth();
        this.firebaseDb = fb.firestore();
        this.firebaseMessage = "Not signed in";

        this.firebaseAuth.onAuthStateChanged((user: any) => {
            this.firebaseUser = user;
            this.firebaseMessage = user ? "Signed in: " + this.getUserName(user) : "Not signed in";
            this.updateAuthStatusLabel();
            this.updateUserHud();
            if (user) this.loadLeaderboard();
            if (this.leaderboardOpen) this.showLeaderboard(null, true);
            else if (this.mode === "menu" && this.menuRoot.active) this.showMainMenu(this.menuMessage);
        });
    }

    private loadFirebaseScripts() {
        if (this.firebaseScriptsLoading) return;
        this.firebaseScriptsLoading = true;
        this.firebaseMessage = "Firebase loading...";
        this.updateAuthStatusLabel();
        const scripts = [
            "/__/firebase/12.13.0/firebase-app-compat.js",
            "/__/firebase/12.13.0/firebase-auth-compat.js",
            "/__/firebase/12.13.0/firebase-firestore-compat.js",
            "/__/firebase/init.js"
        ];
        this.loadScriptChain(scripts, 0);
    }

    private loadScriptChain(scripts: string[], index: number) {
        if (index >= scripts.length) {
            this.firebaseScriptsLoading = false;
            this.initFirebase();
            return;
        }
        const script = document.createElement("script");
        script.src = scripts[index];
        script.onload = () => this.loadScriptChain(scripts, index + 1);
        script.onerror = () => {
            this.firebaseScriptsLoading = false;
            this.firebaseMessage = "Firebase works after Firebase Hosting deploy";
            this.updateAuthStatusLabel();
        };
        document.head.appendChild(script);
    }

    private toggleLogin() {
        if (!this.firebaseReady || !this.firebaseAuth) {
            this.firebaseMessage = "Enable Firebase Auth and Firestore first";
            this.updateAuthStatusLabel();
            return;
        }
        if (this.firebaseUser) {
            this.firebaseAuth.signOut();
            return;
        }

        const fb = (window as any).firebase;
        const provider = new fb.auth.GoogleAuthProvider();
        this.firebaseAuth.signInWithPopup(provider).catch((err: any) => {
            const code = err && err.code ? err.code : "";
            if (code === "auth/popup-blocked" || code === "auth/popup-closed-by-user") {
                return this.firebaseAuth.signInWithRedirect(provider);
            }
            this.firebaseMessage = "Login failed: " + (err && err.message ? err.message : code);
            this.updateAuthStatusLabel();
        });
    }

    private submitScore() {
        if (!this.firebaseReady || !this.firebaseDb || this.score <= 0) return;
        const fb = (window as any).firebase;
        const uid = this.firebaseUser ? this.firebaseUser.uid : this.getAnonUserId();
        const name = this.firebaseUser ? this.getUserName(this.firebaseUser) : "anon";
        const ref = this.firebaseDb.collection("leaderboard").doc(uid);
        ref.get().then((doc: any) => {
            const previous = doc.exists && doc.data() ? Number(doc.data().score || 0) : 0;
            if (this.score <= previous) return;
            return ref.set({
                uid,
                name,
                score: Math.floor(this.score),
                level: this.level,
                updatedAtMillis: Date.now(),
                anonymous: !this.firebaseUser,
                updatedAt: fb.firestore.FieldValue.serverTimestamp()
            }, { merge: true });
        }).then(() => {
            this.loadLeaderboard();
        }).catch((err: any) => {
            this.firebaseMessage = "Score save failed: " + (err && err.message ? err.message : "check Firestore rules");
            this.updateAuthStatusLabel();
        });
    }

    private loadLeaderboard() {
        if (!this.firebaseReady || !this.firebaseDb) {
            this.showLeaderboard("Firebase is not ready.", true);
            return;
        }
        this.firebaseDb.collection("leaderboard")
            .orderBy("score", "desc")
            .limit(10)
            .get()
            .then((snapshot: any) => {
                const rows: LeaderboardEntry[] = [];
                snapshot.forEach((doc: any) => {
                    const data = doc.data() || {};
                    rows.push({
                        name: data.name || "Player",
                        score: Number(data.score || 0),
                        level: Number(data.level || 1),
                        updatedAtMillis: Number(data.updatedAtMillis || 0)
                    });
                });
                this.leaderboardEntries = rows;
                if (this.leaderboardOpen) this.showLeaderboard(null, true);
            })
            .catch((err: any) => {
                this.firebaseMessage = "Leaderboard failed: " + (err && err.message ? err.message : "check Firestore");
                if (this.leaderboardOpen) this.showLeaderboard(this.firebaseMessage, true);
                else this.updateAuthStatusLabel();
            });
    }

    private getAuthStatusText(): string {
        return this.firebaseMessage || (this.firebaseUser ? "Signed in: " + this.getUserName(this.firebaseUser) : "Not signed in");
    }

    private updateAuthStatusLabel() {
        if (this.authLabel && this.authLabel.isValid) this.authLabel.string = this.getAuthStatusText();
    }

    private getUserName(user: any): string {
        if (!user) return "Player";
        return user.displayName || user.email || "Player";
    }

    private getAnonUserId(): string {
        const key = "webMarioAnonLeaderboardId";
        let id = "";
        try {
            id = window.localStorage.getItem(key) || "";
            if (!id) {
                id = "anon-" + Math.random().toString(36).substr(2, 10);
                window.localStorage.setItem(key, id);
            }
        } catch (err) {
            id = "anon-session";
        }
        return id;
    }

    private truncateName(name: string): string {
        if (!name) return "Player";
        return name.length > 14 ? name.substr(0, 13) + "." : name;
    }

    private shortUserId(uid: string): string {
        if (!uid) return "guest";
        return uid.length > 8 ? uid.substr(0, 8) : uid;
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
