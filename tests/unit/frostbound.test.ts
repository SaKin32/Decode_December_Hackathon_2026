import { describe, expect, it } from 'vitest';
import { resolveTheme, THEMES } from '@/config/theme';
import { isMuted, playSfx, setMuted, toggleMute } from '@/core/sfx';
import { getLevel, nextLevel, WORLDS } from '@/levels/worlds';
import { validateLevel } from '@/utils/validateLevel';

describe('Frostbound Castle expansion', () => {
  it('registers World 2 (Frostbound Castle) with 2-1 and 2-2', () => {
    const world2 = WORLDS.find((w) => w.id === 2);
    expect(world2).toBeDefined();
    expect(world2?.name).toBe('Frostbound Castle');
    expect(world2?.levels.map((l) => l.id)).toEqual(['2-1', '2-2']);
    expect(getLevel('2-1')?.theme).toBe('frost');
    expect(getLevel('2-2')?.theme).toBe('frost');
    expect(nextLevel('1-2')?.id).toBe('2-1');
    expect(nextLevel('2-1')?.id).toBe('2-2');
    expect(nextLevel('2-2')).toBeUndefined();
  });

  it('validates both Frostbound Castle levels with zero errors or warnings', () => {
    for (const id of ['2-1', '2-2']) {
      const def = getLevel(id);
      expect(def).toBeDefined();
      const result = validateLevel(def, `${id}.json`);
      expect(result.errors).toEqual([]);
      expect(result.warnings).toEqual([]);
    }
  });

  it('resolves the frost theme with snow enabled', () => {
    const frost = resolveTheme('frost');
    expect(frost).toEqual(THEMES.frost);
    expect(frost.snow).toBe(true);
  });

  it('handles synth sfx and mute toggling safely without AudioContext', () => {
    setMuted(false);
    expect(isMuted()).toBe(false);
    expect(() => playSfx('jump')).not.toThrow();
    expect(() => playSfx('iceShatter')).not.toThrow();

    expect(toggleMute()).toBe(true);
    expect(isMuted()).toBe(true);
    expect(() => playSfx('coin')).not.toThrow();

    setMuted(false);
  });
});
