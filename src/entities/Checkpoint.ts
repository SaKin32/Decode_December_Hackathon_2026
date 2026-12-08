import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Checkpoint flag.
 *
 * Touch it and the banner lights up: after a death you respawn here instead of
 * at the start of the level. Coins and score roll back to the moment you
 * touched it, so dying can never be used to farm points.
 *
 * Level JSON: `{ "type": "checkpoint", "x": 26, "y": 13, "message": "Past the ice bridge" }`
 * where y is the tile the player stands in.
 */
export class Checkpoint extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  /** Stable id for this flag within its level. */
  readonly id: string;
  readonly message: string;
  /** Where the player respawns (feet on the same ground as the flag). */
  readonly spawnX: number;
  readonly spawnY: number;
  private lit = false;

  constructor(scene: GameScene, x: number, y: number, message: string, levelId: string) {
    // The flag is 2 tiles tall; anchor its base to the bottom of the tile.
    super(scene, x, y - 16, TEX.flagOff);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.items);
    this.body.setSize(24, 60);
    this.body.updateFromGameObject();

    this.spawnX = x;
    this.spawnY = y;
    this.message = message;
    this.id = `${levelId}@${Math.round(x)},${Math.round(y)}`;

    scene.groups.checkpoints.add(this);
  }

  get isLit(): boolean {
    return this.lit;
  }

  /** Raise the glowing banner. Visual only; the scene handles state. */
  activate(animate: boolean): void {
    if (this.lit) return;
    this.lit = true;
    this.setTexture(TEX.flagOn);
    if (!animate) return;

    this.scene.tweens.add({
      targets: this,
      scaleX: 1.18,
      scaleY: 0.92,
      duration: 110,
      yoyo: true,
      ease: 'Sine.easeOut',
    });

    // A soft ring of light so the moment reads clearly.
    const ring = this.scene.add
      .circle(this.x, this.y - 14, 10, 0x7ae2ff, 0.35)
      .setDepth(DEPTH.effects);
    this.scene.tweens.add({
      targets: ring,
      scale: 4,
      alpha: 0,
      duration: 520,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }
}
