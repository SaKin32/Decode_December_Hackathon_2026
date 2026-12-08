import { bus } from '@/core/EventBus';

/** Everything that must roll back together when you respawn. */
interface Snapshot {
  coins: number;
  score: number;
  levelCoins: number;
  /** Spawn keys of coins collected / enemies stomped, so they stay gone. */
  cleared: string[];
}

/** A reached checkpoint: where to respawn and what to restore. */
export interface Checkpoint {
  x: number;
  y: number;
  id: string;
  snapshot: Snapshot;
}

/**
 * Run state that outlives a single GameScene instance (lives, score, coins).
 *
 * The scene is restarted on every death, so anything that must survive a
 * respawn — checkpoint, timer, collected coins — lives here. Restarts always
 * roll the score back to a snapshot, so re-collecting coins after a restart
 * can never farm points.
 */
class GameState {
  lives = 3;
  coins = 0;
  score = 0;
  levelCoins = 0;
  currentLevelId = '';

  /** Level timer. Keeps running across respawns; only a fresh attempt resets it. */
  elapsedMs = 0;
  checkpoint: Checkpoint | null = null;
  cleared = new Set<string>();

  private levelEntry: Snapshot = emptySnapshot();

  startRun(levelId: string): void {
    this.lives = 3;
    this.coins = 0;
    this.score = 0;
    this.startLevel(levelId);
  }

  /** Mark the start of a level visit (from level select or "next level"). */
  startLevel(levelId: string): void {
    this.currentLevelId = levelId;
    this.levelCoins = 0;
    this.beginLevel(levelId);
  }

  /** A fresh attempt: snapshot the score so a retry rolls back to here. */
  beginLevel(levelId: string): void {
    this.currentLevelId = levelId;
    this.levelCoins = 0;
    this.levelEntry = this.snapshot([]);
    this.cleared = new Set();
    this.checkpoint = null;
    this.elapsedMs = 0;
  }

  /** `R`: start the level over. Score goes back to what it was on entry. */
  retryLevel(): void {
    this.restore(this.levelEntry);
    this.checkpoint = null;
    this.elapsedMs = 0;
  }

  /** After a death: back to the last checkpoint, or the level start. */
  respawn(): void {
    this.restore(this.checkpoint?.snapshot ?? this.levelEntry);
  }

  /** Record a checkpoint. Returns false when it was already the active one. */
  reachCheckpoint(x: number, y: number, id: string): boolean {
    if (this.checkpoint?.id === id) return false;
    this.checkpoint = { x, y, id, snapshot: this.snapshot([...this.cleared]) };
    return true;
  }

  markCleared(key: string): void {
    this.cleared.add(key);
  }

  isCleared(key: string): boolean {
    return this.cleared.has(key);
  }

  addCoin(): void {
    this.coins += 1;
    this.levelCoins += 1;
    this.addScore(10);
    bus.emit('coins:changed', { coins: this.coins });
  }

  addScore(points: number): void {
    this.score += points;
    bus.emit('score:changed', { score: this.score });
  }

  loseLife(): boolean {
    this.lives = Math.max(0, this.lives - 1);
    bus.emit('lives:changed', { lives: this.lives });
    return this.lives > 0;
  }

  reset(): void {
    this.lives = 3;
    this.coins = 0;
    this.score = 0;
    this.levelCoins = 0;
    this.currentLevelId = '';
    this.levelEntry = emptySnapshot();
    this.cleared = new Set();
    this.checkpoint = null;
    this.elapsedMs = 0;
  }

  private snapshot(cleared: string[]): Snapshot {
    return { coins: this.coins, score: this.score, levelCoins: this.levelCoins, cleared };
  }

  private restore(snapshot: Snapshot): void {
    this.coins = snapshot.coins;
    this.score = snapshot.score;
    this.levelCoins = snapshot.levelCoins;
    this.cleared = new Set(snapshot.cleared);
    bus.emit('coins:changed', { coins: this.coins });
    bus.emit('score:changed', { score: this.score });
  }
}

function emptySnapshot(): Snapshot {
  return { coins: 0, score: 0, levelCoins: 0, cleared: [] };
}

export const gameState = new GameState();
