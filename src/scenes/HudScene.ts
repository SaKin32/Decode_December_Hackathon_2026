import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { isMuted, toggleMute } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { TouchControls } from '@/ui/TouchControls';

/**
 * Heads-up display, running as a parallel scene above the game.
 *
 * It listens to the event bus rather than reaching into GameScene. That keeps
 * the HUD replaceable: delete this file and the game still runs.
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private muteText!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Container;
  private toastText!: Phaser.GameObjects.Text;
  private toastPanel!: Phaser.GameObjects.Graphics;
  private toastTimer?: Phaser.Time.TimerEvent;
  private timerActive = true;
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string; mode?: 'fresh' | 'retry' | 'respawn' }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId;
    const level = getLevel(this.levelId);

    this.add
      .rectangle(0, 0, GAME.WIDTH, 54, 0x0b1220, 0.5)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    this.add.image(30, 27, TEX.coin).setScrollFactor(0).setDepth(DEPTH.hud);

    this.coinsText = this.add
      .text(48, 27, '', { fontFamily: GAME.FONT, fontSize: '18px', color: '#ffe9a8' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.scoreText = this.add
      .text(136, 27, '', { fontFamily: GAME.FONT, fontSize: '16px', fontStyle: 'bold', color: '#dbe7ff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.timerActive = true;

    this.add
      .text(GAME.WIDTH / 2, 12, `${level?.id ?? ''} · ${level?.name ?? ''}`, {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000088', 3);

    this.timerText = this.add
      .text(GAME.WIDTH / 2, 34, '00:00.0', {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        color: '#9ee4ff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud);

    this.livesText = this.add
      .text(GAME.WIDTH - 122, 27, '', { fontFamily: GAME.FONT, fontSize: '20px', color: '#ff8ba5' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.muteText = this.add
      .text(GAME.WIDTH - 78, 27, isMuted() ? 'Sound off' : 'Sound on', {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        color: isMuted() ? '#9fb4cc' : '#7ef2d0',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        const nowMuted = toggleMute();
        bus.emit('audio:muted', { muted: nowMuted });
      });

    this.add
      .text(GAME.WIDTH - 24, 27, '❚❚', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    // Notifications: a soft frosted pill near the bottom of the screen.
    this.toastPanel = this.add.graphics();
    this.toastText = this.add
      .text(0, 0, '', {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        color: '#f4fbff',
        align: 'center',
        wordWrap: { width: 600 },
      })
      .setOrigin(0.5)
      .setShadow(0, 1, '#00000080', 2);
    this.toast = this.add
      .container(GAME.WIDTH / 2, GAME.HEIGHT - 70, [this.toastPanel, this.toastText])
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.refreshStats();

    this.unsubscribers.push(
      bus.on('coins:changed', () => this.refreshStats()),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('audio:muted', ({ muted }) => this.refreshMute(muted)),
      bus.on('level:complete', () => {
        this.timerActive = false;
      }),
      bus.on('toast', ({ text }) => this.showToast(text)),
    );

    // The level hint only on a fresh start; after a death, say where you are.
    if (data.mode === 'respawn' && gameState.checkpoint) {
      this.time.delayedCall(250, () => this.showToast('Back at your last checkpoint'));
    } else if (data.mode !== 'respawn' && level?.hint) {
      this.time.delayedCall(400, () => this.showToast(level.hint ?? ''));
    }

    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      this.touch = new TouchControls(this);
    }

    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  override update(): void {
    if (!this.timerActive) return;
    // The game scene owns the clock (it survives respawns); we just show it.
    const totalTenths = Math.floor(gameState.elapsedMs / 100);
    const tenths = totalTenths % 10;
    const totalSecs = Math.floor(totalTenths / 10);
    const secs = totalSecs % 60;
    const mins = Math.floor(totalSecs / 60);
    const mm = String(mins).padStart(2, '0');
    const ss = String(secs).padStart(2, '0');
    this.timerText.setText(`${mm}:${ss}.${tenths}`);
  }

  private refreshMute(muted: boolean): void {
    this.muteText.setText(muted ? 'Sound off' : 'Sound on');
    this.muteText.setColor(muted ? '#9fb4cc' : '#7ef2d0');
  }

  private refreshStats(): void {
    this.coinsText.setText(`${gameState.coins}`);
    this.scoreText.setText(`Score ${gameState.score}`);
    const filled = '♥'.repeat(gameState.lives);
    const empty = '♡'.repeat(Math.max(0, 3 - gameState.lives));
    this.livesText.setText(filled + empty);
  }

  private showToast(text: string): void {
    this.tweens.killTweensOf(this.toast);
    // A newer message must not be faded out by the previous one's timer.
    this.toastTimer?.remove();
    this.toastText.setText(text);
    this.drawToastPanel();
    this.toast.setAlpha(0).setY(GAME.HEIGHT - 58);
    if (!text) return;

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      y: GAME.HEIGHT - 70,
      duration: 220,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.toastTimer = this.time.delayedCall(3600, () => {
          this.tweens.add({ targets: this.toast, alpha: 0, duration: 400 });
        });
      },
    });
  }

  private drawToastPanel(): void {
    const w = this.toastText.width + 44;
    const h = this.toastText.height + 22;
    const g = this.toastPanel;
    g.clear();
    g.fillStyle(0x0e1a2b, 0.82);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2 > 20 ? 18 : h / 2);
    g.lineStyle(1.5, 0x9ee4ff, 0.55);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2 > 20 ? 18 : h / 2);
    // a thin highlight along the top edge, like frost on glass
    g.lineStyle(1, 0xffffff, 0.18);
    g.lineBetween(-w / 2 + 18, -h / 2 + 3, w / 2 - 18, -h / 2 + 3);
  }

  private pauseGame(): void {
    if (this.scene.isPaused(SCENES.GAME)) return;
    this.scene.pause(SCENES.GAME);
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelId });
  }
}
