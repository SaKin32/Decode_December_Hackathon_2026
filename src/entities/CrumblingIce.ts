import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { playSfx } from '@/core/sfx';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

export interface CrumblingIceOptions {
  /** Milliseconds from first step until the ice breaks. */
  crumbleMs?: number;
  /** Milliseconds until the ice reforms after breaking. */
  respawnMs?: number;
}

type IceState = 'intact' | 'shaking' | 'broken';

/**
 * A fragile ice platform that cracks under the player's weight, shatters
 * after a short telegraph, and reforms after a cooldown.
 */
export class CrumblingIce extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  private iceState: IceState = 'intact';
  private readonly crumbleMs: number;
  private readonly respawnMs: number;
  private shakeTween?: Phaser.Tweens.Tween;

  constructor(scene: GameScene, x: number, y: number, options: CrumblingIceOptions = {}) {
    super(scene, x, y, TEX.crumblingIce);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.platforms);

    this.crumbleMs = Math.max(150, options.crumbleMs ?? 520);
    this.respawnMs = Math.max(500, options.respawnMs ?? 2500);

    // Join the platforms group before configuring immovable/gravity.
    scene.groups.platforms.add(this);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(30, 22);
    this.body.setOffset(1, 2);
  }

  get currentState(): IceState {
    return this.iceState;
  }

  /** Called when the player lands on top of this ice block. */
  trigger(): void {
    if (this.iceState !== 'intact') return;
    this.iceState = 'shaking';
    playSfx('iceCrack');
    this.setTint(0xdff7ff);

    this.shakeTween = this.scene.tweens.add({
      targets: this,
      angle: { from: -4, to: 4 },
      duration: 55,
      yoyo: true,
      repeat: -1,
    });

    this.scene.time.delayedCall(this.crumbleMs, () => this.breakApart());
  }

  private breakApart(): void {
    if (!this.scene || this.iceState !== 'shaking') return;
    this.iceState = 'broken';
    this.shakeTween?.stop();
    this.shakeTween = undefined;
    this.setAngle(0);
    this.clearTint();

    this.body.enable = false;
    this.setAlpha(0.16);
    playSfx('iceShatter');
    this.emitShards(8);

    this.scene.time.delayedCall(this.respawnMs, () => this.tryRespawn());
  }

  private tryRespawn(): void {
    if (!this.scene || this.iceState !== 'broken') return;
    const gameScene = this.scene as GameScene;
    const player = gameScene.player;
    if (player && !player.dead && player.body) {
      const iceBounds = new Phaser.Geom.Rectangle(this.x - 15, this.y - 11, 30, 22);
      const playerBounds = new Phaser.Geom.Rectangle(
        player.body.x,
        player.body.y,
        player.body.width,
        player.body.height,
      );
      if (Phaser.Geom.Intersects.RectangleToRectangle(iceBounds, playerBounds)) {
        this.scene.time.delayedCall(150, () => this.tryRespawn());
        return;
      }
    }

    this.iceState = 'intact';
    this.body.enable = true;
    this.scene.tweens.add({
      targets: this,
      alpha: 1,
      duration: 180,
    });
  }

  private emitShards(count: number): void {
    const emitter = this.scene.add.particles(this.x, this.y, TEX.particle, {
      speed: { min: 45, max: 140 },
      angle: { min: 190, max: 350 },
      lifespan: 380,
      gravityY: 480,
      scale: { start: 0.85, end: 0 },
      tint: 0x9ee4ff,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(count);
    this.scene.time.delayedCall(500, () => emitter.destroy());
  }
}
