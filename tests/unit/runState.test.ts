import { beforeEach, describe, expect, it } from 'vitest';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';

/** Restarts, deaths and checkpoints must never let a player farm score. */
describe('run state', () => {
  beforeEach(() => {
    gameState.reset();
    gameState.startRun('2-1');
  });

  it('R (retryLevel) rolls coins and score back to the level entry', () => {
    gameState.addCoin();
    gameState.addCoin();
    gameState.markCleared('coin@10,10');
    gameState.retryLevel();
    expect(gameState.coins).toBe(0);
    expect(gameState.score).toBe(0);
    expect(gameState.isCleared('coin@10,10')).toBe(false);

    // Collecting the same coins again only ever gets you back to 2.
    gameState.addCoin();
    gameState.addCoin();
    expect(gameState.coins).toBe(2);
  });

  it('a death restores the last checkpoint and keeps earlier pickups gone', () => {
    gameState.addCoin();
    gameState.markCleared('coin@1,1');
    expect(gameState.reachCheckpoint(100, 200, '2-1@100,200')).toBe(true);
    expect(gameState.reachCheckpoint(100, 200, '2-1@100,200')).toBe(false);

    gameState.addCoin();
    gameState.markCleared('coin@2,2');
    gameState.respawn();

    expect(gameState.coins).toBe(1);
    expect(gameState.isCleared('coin@1,1')).toBe(true);
    expect(gameState.isCleared('coin@2,2')).toBe(false);
    expect(gameState.checkpoint?.x).toBe(100);
  });

  it('without a checkpoint, a death rolls back to the level entry', () => {
    gameState.addCoin();
    gameState.respawn();
    expect(gameState.coins).toBe(0);
    expect(gameState.checkpoint).toBeNull();
  });

  it('the level timer survives a death but not a retry', () => {
    gameState.elapsedMs = 5000;
    gameState.respawn();
    expect(gameState.elapsedMs).toBe(5000);
    gameState.retryLevel();
    expect(gameState.elapsedMs).toBe(0);
  });
});

describe('Frostbound levels', () => {
  it('each has at least one checkpoint flag', () => {
    for (const id of ['2-1', '2-2']) {
      const types = (getLevel(id)?.objects ?? []).map((o) => o.type);
      expect(types, id).toContain('checkpoint');
    }
  });
});
