import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { playSfx } from '@/core/sfx';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

export interface FallingIcicleOptions {
  /** Horizontal detection distance in pixels. */
  triggerRangeX?: number;
  /** Vertical detection distance below the icicle in pixels. */
  triggerRangeY?: number;
  /** Milliseconds before the icicle regrows at its ceiling anchor. */
  respawnMs?: number;
}

type IcicleState = 'hanging' | 'shaking' | 'falling' | 'broken';

/**
 * Ceiling icicle hazard. Telegraphs with a brief rattle when the player passes
 * underneath, then drops with gravity and shatters on solid ground.
 */
export class FallingIcicle extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  private icicleState: IcicleState = 'hanging';
  private readonly homeX: number;
  private readonly homeY: number;
  private readonly triggerRangeX: number;
  private readonly triggerRangeY: number;
  private readonly respawnMs: number;
  private shakeTween?: Phaser.Tweens.Tween;

  constructor(scene: GameScene, x: number, y: number, options: FallingIcicleOptions = {}) {
    super(scene, x, y, TEX.icicle);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.hazards);

    this.homeX = x;
    this.homeY = y;
    this.triggerRangeX = options.triggerRangeX ?? 68;
    this.triggerRangeY = options.triggerRangeY ?? 260;
    this.respawnMs = Math.max(800, options.respawnMs ?? 3000);

    scene.groups.icicles.add(this);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(14, 24);
    this.body.setOffset(9, 4);
  }

  isDangerous(): boolean {
    return this.icicleState === 'hanging' || this.icicleState === 'shaking' || this.icicleState === 'falling';
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    // Fell past the bottom of the level (e.g. into a pit): break and regrow.
    if (this.icicleState === 'falling' && this.y > this.scene.physics.world.bounds.bottom + 64) {
      this.shatter();
      return;
    }
    if (this.icicleState !== 'hanging') return;

    const gameScene = this.scene as GameScene;
    const player = gameScene.player;
    if (!player || player.dead) return;

    const dx = Math.abs(player.x - this.x);
    const dy = player.y - this.y;
    if (dx <= this.triggerRangeX && dy > 0 && dy <= this.triggerRangeY) {
      this.startTelegraph();
    }
  }

  private startTelegraph(): void {
    if (this.icicleState !== 'hanging') return;
    this.icicleState = 'shaking';
    playSfx('icicleFall');

    this.shakeTween = this.scene.tweens.add({
      targets: this,
      angle: { from: -6, to: 6 },
      duration: 45,
      yoyo: true,
      repeat: -1,
    });

    this.scene.time.delayedCall(280, () => this.drop());
  }

  private drop(): void {
    if (!this.scene || this.icicleState !== 'shaking') return;
    this.icicleState = 'falling';
    this.shakeTween?.stop();
    this.shakeTween = undefined;
    this.setAngle(0);

    this.body.setImmovable(false);
    this.body.setAllowGravity(true);
    this.body.setVelocityY(80);
  }

  shatter(): void {
    if (!this.scene || this.icicleState === 'broken') return;
    this.icicleState = 'broken';
    this.shakeTween?.stop();
    this.shakeTween = undefined;

    this.body.enable = false;
    this.body.setAllowGravity(false);
    this.body.setVelocity(0, 0);
    this.setVisible(false);
    playSfx('iceShatter');

    const emitter = this.scene.add.particles(this.x, this.y + 8, TEX.particle, {
      speed: { min: 50, max: 150 },
      angle: { min: 200, max: 340 },
      lifespan: 360,
      gravityY: 500,
      scale: { start: 0.85, end: 0 },
      tint: 0xc8f1ff,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(7);
    this.scene.time.delayedCall(480, () => emitter.destroy());

    this.scene.time.delayedCall(this.respawnMs, () => this.regrow());
  }

  private regrow(): void {
    if (!this.scene || this.icicleState !== 'broken') return;
    this.icicleState = 'hanging';
    this.setPosition(this.homeX, this.homeY);
    this.setAngle(0);
    this.setAlpha(0);
    this.setVisible(true);
    this.body.setImmovable(true);
    this.body.setAllowGravity(false);
    this.body.enable = true;

    this.scene.tweens.add({
      targets: this,
      alpha: 1,
      duration: 240,
    });
  }
}
