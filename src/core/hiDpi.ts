import Phaser from 'phaser';
import { GAME } from '@/config/game';

/**
 * Sharp rendering.
 *
 * The game is laid out in a 960x540 logical space (`GAME.WIDTH/HEIGHT`), but
 * the canvas is RENDER_SCALE times bigger. Every scene's main camera is zoomed
 * by the same factor (origin top-left), so all positions stay in logical
 * pixels while text and edges are drawn with RENDER_SCALE times more detail
 * instead of being stretched up by the browser.
 *
 * Call `installHiDpi()` once, before `new Phaser.Game(...)`.
 */
export function installHiDpi(): void {
  const scale = GAME.RENDER_SCALE;

  // Every new scene camera starts zoomed, anchored at the top-left corner.
  const cameraManager = Phaser.Cameras.Scene2D.CameraManager.prototype as unknown as {
    start: (this: Phaser.Cameras.Scene2D.CameraManager) => void;
  };
  const originalStart = cameraManager.start;
  cameraManager.start = function (this: Phaser.Cameras.Scene2D.CameraManager): void {
    originalStart.call(this);
    this.main.setOrigin(0, 0).setZoom(scale);
  };

  // Every `scene.add.text(...)` rasterises at the render scale.
  const factory = Phaser.GameObjects.GameObjectFactory.prototype as unknown as {
    text: (...args: unknown[]) => Phaser.GameObjects.Text;
  };
  const originalText = factory.text;
  factory.text = function (this: Phaser.GameObjects.GameObjectFactory, ...args: unknown[]) {
    return originalText.apply(this, args).setResolution(scale);
  };
}
