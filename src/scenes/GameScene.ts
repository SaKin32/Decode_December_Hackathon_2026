import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { playSfx, toggleMute } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { createPlayer } from '@/content/player';
import { Checkpoint } from '@/entities/Checkpoint';
import type { Coin } from '@/entities/Coin';
import { CrumblingIce } from '@/entities/CrumblingIce';
import type { Enemy } from '@/entities/Enemy';
import { FallingIcicle } from '@/entities/FallingIcicle';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { Player } from '@/entities/Player';
import type { Spring } from '@/entities/Spring';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { save } from '@/systems/SaveManager';
import { TuningPanel } from '@/ui/TuningPanel';
import type { LevelDef, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  icicles: Phaser.Physics.Arcade.Group;
  platforms: Phaser.Physics.Arcade.Group;
  checkpoints: Phaser.Physics.Arcade.StaticGroup;
}

/**
 * How the scene was entered:
 *  - `fresh`   from level select / next level (new attempt, new snapshot)
 *  - `retry`   the player pressed R (state already rolled back)
 *  - `respawn` after a death (back to the last checkpoint)
 */
export type EntryMode = 'fresh' | 'retry' | 'respawn';

interface GameSceneData {
  levelId?: string;
  mode?: EntryMode;
}

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, stomp, hurt, bounce, finish).
 *
 * Deliberately flat — you can read it top to bottom. Systems live in
 * `src/systems` so this file stays about *rules*, not plumbing.
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: Player;
  levelDef!: LevelDef;

  private finished = false;
  private dying = false;
  private tuning?: TuningPanel;
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    const levelId = data.levelId ?? gameState.currentLevelId;
    const def = getLevel(levelId);
    if (!def) {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.platformPrev.clear();
    const mode: EntryMode = data.mode ?? 'fresh';
    if (mode === 'fresh') gameState.beginLevel(def.id);
    input.clearTransient();

    this.physics.world.gravity.y = TUNING.gravity;

    const theme = resolveTheme(def.theme);
    createBackground(this, theme, (def.map[0]?.length ?? 0) * GAME.TILE_SIZE);

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      icicles: this.physics.add.group({ allowGravity: false }),
      platforms: this.physics.add.group({ allowGravity: false }),
      checkpoints: this.physics.add.staticGroup(),
    };

    this.level = new LevelManager(this, def);
    this.level.build();

    this.restoreClearedObjects();

    const checkpoint = mode === 'respawn' ? gameState.checkpoint : null;
    const spawn = checkpoint ?? this.level.tileToWorld(def.playerStart.x, def.playerStart.y);
    this.player = createPlayer(this, spawn.x, spawn.y);

    // Walls on the left and right edge of the level; the bottom stays open so
    // pits still kill. (Walking off the start of a level used to cost a life.)
    this.physics.world.setBoundsCollision(true, true, false, false);
    this.player.body.setCollideWorldBounds(true);
    if (mode === 'respawn') this.player.shield(1500, this.time.now);

    for (const child of this.groups.checkpoints.getChildren()) {
      const flag = child as Checkpoint;
      if (gameState.checkpoint?.id === flag.id) flag.activate(false);
    }

    this.setupCamera();
    this.setupCollisions();

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, { levelId: def.id, mode });
    this.scene.bringToTop(SCENES.HUD);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });

    this.bindKeys();

    this.events.once('shutdown', () => {
      this.scene.stop(SCENES.HUD);
      this.tuning?.destroy();
      this.tuning = undefined;
    });
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;
    this.followPlayer(0.14);

    if (this.finished) return;
    gameState.elapsedMs += delta;
    if (this.dying) return;

    this.player.update(time, delta);
    this.carryRiders();

    if (this.player.y > this.level.heightPx + 120) this.killPlayer();
  }

  /* ------------------------------------------------------------- setup */

  private setupCamera(): void {
    const cam = this.cameras.main;
    this.followPlayer(1);
    cam.fadeIn(220, 0, 0, 0);
  }

  /**
   * Camera follow with a deadzone, clamped to the level.
   *
   * Done by hand because the cameras are zoomed with a top-left origin for
   * sharp rendering (see `core/hiDpi.ts`), and Phaser's built-in follow and
   * bounds assume a centred origin. Works in logical 960x540 units.
   */
  private followPlayer(lerp: number): void {
    const cam = this.cameras.main;
    const viewW = GAME.WIDTH;
    const viewH = GAME.HEIGHT;
    const halfDeadW = 75;
    const halfDeadH = 45;

    let targetX = cam.scrollX;
    let targetY = cam.scrollY;
    const centerX = cam.scrollX + viewW / 2;
    const centerY = cam.scrollY + viewH / 2;
    const { x, y } = this.player;

    if (lerp >= 1) {
      targetX = x - viewW / 2;
      targetY = y - viewH / 2;
    } else {
      if (x > centerX + halfDeadW) targetX += x - (centerX + halfDeadW);
      else if (x < centerX - halfDeadW) targetX += x - (centerX - halfDeadW);
      if (y > centerY + halfDeadH) targetY += y - (centerY + halfDeadH);
      else if (y < centerY - halfDeadH) targetY += y - (centerY - halfDeadH);
    }

    const maxX = Math.max(0, this.level.widthPx - viewW);
    const maxY = Math.max(0, Math.max(this.level.heightPx, viewH) - viewH);
    const nextX = Phaser.Math.Clamp(cam.scrollX + (targetX - cam.scrollX) * lerp, 0, maxX);
    const nextY = Phaser.Math.Clamp(cam.scrollY + (targetY - cam.scrollY) * lerp, 0, maxY);
    cam.setScroll(nextX, nextY);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids);
    this.physics.add.collider(this.player, this.level.oneways);
    this.physics.add.collider(this.player, this.groups.platforms, (_p, object) => {
      if (
        object instanceof CrumblingIce &&
        this.player.body.blocked.down &&
        this.player.body.bottom <= object.body.top + 8
      ) {
        object.trigger();
      }
    });

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(this.groups.enemies, this.level.oneways);
    this.physics.add.collider(this.groups.enemies, this.groups.platforms);
    this.physics.add.collider(this.groups.enemies, this.groups.enemies);

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, this.groups.hazards, () => {
      this.killPlayer();
    });

    // Icicles break on anything they land on: ground, ice, platforms, ledges.
    const shatterIcicle = (object: unknown) => {
      if (object instanceof FallingIcicle) object.shatter();
    };
    this.physics.add.collider(this.groups.icicles, this.level.solids, shatterIcicle);
    this.physics.add.collider(this.groups.icicles, this.level.oneways, shatterIcicle);
    this.physics.add.collider(this.groups.icicles, this.groups.platforms, shatterIcicle);

    this.physics.add.overlap(this.player, this.groups.icicles, (_p, object) => {
      if (object instanceof FallingIcicle && object.isDangerous()) this.killPlayer();
    });

    this.physics.add.overlap(this.player, this.groups.checkpoints, (_p, object) => {
      this.reachCheckpoint(object as Checkpoint);
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, this.groups.npcs, (_p, object) => {
      (object as Npc).talk(this.time.now);
    });

    if (this.level.goal) {
      this.physics.add.overlap(this.player, this.level.goal, () => {
        this.completeLevel();
      });
    }
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown-ESC', () => this.pauseGame());
    this.input.keyboard?.on('keydown-P', () => this.pauseGame());
    this.input.keyboard?.on('keydown-R', () => {
      if (this.finished) return;
      gameState.retryLevel();
      this.scene.restart({ levelId: this.levelDef.id, mode: 'retry' });
    });
    this.input.keyboard?.on('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
    this.input.keyboard?.on('keydown-M', () => {
      const nowMuted = toggleMute();
      bus.emit('audio:muted', { muted: nowMuted });
      bus.emit('toast', { text: nowMuted ? 'Sound muted (M)' : 'Sound enabled (M)' });
    });
  }

  /* ------------------------------------------------------- interaction */

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    gameState.markCleared(String(coin.getData('spawnKey')));
    gameState.addCoin();
    playSfx('coin');
    this.burst(coin.x, coin.y, 0xffd166, 6);
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive) return;

    const player = this.player;
    const stomping = player.body.velocity.y > 40 && player.body.bottom <= enemy.body.top + 18;

    if (stomping) {
      gameState.markCleared(String(enemy.getData('spawnKey')));
      enemy.kill();
      player.bounce();
      gameState.addScore(enemy.points);
      playSfx('stomp');
      this.burst(enemy.x, enemy.y, 0x9a6cff, 8);
      this.cameras.main.shake(70, 0.0035);
      return;
    }

    if (!player.hurt(enemy.x, this.time.now)) return;
    playSfx('hurt');
    this.burst(player.x, player.y, 0xff6b6b, 5);
    if (!gameState.loseLife()) this.gameOver();
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    // Only launch when not already travelling upward: avoids re-triggering.
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    playSfx('spring');
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 6);
  }

  /* ------------------------------------------------------------- state */

  private killPlayer(): void {
    if (this.dying || this.finished) return;
    this.dying = true;

    this.player.kill();
    playSfx('hurt');
    const alive = gameState.loseLife();
    this.cameras.main.shake(140, 0.009);

    this.time.delayedCall(780, () => {
      if (alive) {
        gameState.respawn();
        this.scene.restart({ levelId: this.levelDef.id, mode: 'respawn' });
      } else {
        this.gameOver();
      }
    });
  }

  /** First touch of a checkpoint flag: respawn here from now on. */
  private reachCheckpoint(flag: Checkpoint): void {
    if (this.dying || this.finished || this.player.dead) return;
    if (!gameState.reachCheckpoint(flag.spawnX, flag.spawnY, flag.id)) return;

    flag.activate(true);
    playSfx('checkpoint');
    this.burst(flag.x, flag.y - 20, 0x7ae2ff, 12);
    bus.emit('toast', { text: flag.message ? `Checkpoint! ${flag.message}` : 'Checkpoint!' });
  }

  /**
   * Tag coins and enemies with a stable key, and remove the ones already
   * collected/stomped before the last checkpoint, so respawning cannot farm them.
   */
  private restoreClearedObjects(): void {
    const tag = (group: Phaser.Physics.Arcade.Group, kind: string) => {
      for (const child of [...group.getChildren()]) {
        const object = child as Phaser.GameObjects.GameObject & { x: number; y: number };
        const key = `${kind}@${Math.round(object.x)},${Math.round(object.y)}`;
        object.setData('spawnKey', key);
        if (gameState.isCleared(key)) object.destroy();
      }
    };
    tag(this.groups.coins, 'coin');
    tag(this.groups.enemies, 'enemy');
  }

  private gameOver(): void {
    if (this.finished) return;
    this.time.delayedCall(120, () => this.finishRun('gameover'));
  }

  private completeLevel(): void {
    if (this.finished || this.dying) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;

    save.recordBest(this.levelDef.id, {
      coins: gameState.levelCoins,
      score: gameState.score,
    });

    const next = nextLevel(this.levelDef.id);
    if (next) save.unlock(next.id);

    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });

    playSfx('win');
    this.burst(this.player.x, this.player.y - 24, 0x7ef2d0, 18);
    this.cameras.main.flash(180, 255, 255, 255);

    this.time.delayedCall(550, () => this.finishRun('complete'));
  }

  private finishRun(outcome: RunResult['outcome']): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;

    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      coins: gameState.coins,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
      timeMs: gameState.elapsedMs,
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  private pauseGame(): void {
    if (this.finished || this.dying) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  /* -------------------------------------------------------- platform ride */

  /**
   * Carry whoever stands on a moving platform by its per-frame motion.
   *
   * We cannot use `platform.body.deltaX()` here: Arcade resets its delta after
   * the physics step, so by the time the scene's `update` runs it is always 0.
   * Instead we remember where each platform was last frame and move the rider
   * by the difference.
   */
  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------ effects */

  private burst(x: number, y: number, tint: number, quantity: number): void {
    const emitter = this.add.particles(x, y, TEX.particle, {
      speed: { min: 60, max: 190 },
      angle: { min: 200, max: 340 },
      lifespan: 420,
      gravityY: 520,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}
