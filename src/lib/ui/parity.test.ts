// Tests for the parity/enhanced visibility rules.
//
// WHY THIS MATTERS: this module decides what a customer is allowed to see. A wrong
// answer here is not a compile error -- it is a competitor's element missing from the
// UI, or one of our improvements leaking into a parity-mode demo. Every rule the
// resolver claims to implement is pinned here.

import { describe, expect, it } from 'vitest';
import {
  ALL_FEATURE_IDS,
  FEATURE_ENTRIES,
  FLAG,
  TIER,
  UI_MODE,
  getFeatureDef,
  inventoryCoverage,
  isFeatureVisible,
  resolveSurface,
  resolveVariant,
  superiorFeatures,
} from './parity';

describe('parity inventory', () => {
  it('every feature has a valid tier', () => {
    for (const [id, def] of FEATURE_ENTRIES) {
      expect(
        [TIER.PARITY, TIER.SUPERIOR, TIER.EXPERIMENTAL],
        `feature ${id} has an invalid tier`,
      ).toContain(def.tier);
    }
  });

  it('declares every competitor element from PARITY.md', () => {
    // S1-S8 (8) + C1-C18 (18) + P1-P6 (6) + A1-A6 (6) + M1-M7 (7) + L1-L6 (6)
    // + R1-R6 (6) + W1-W5 (5) = 62 elements.
    // (An earlier version of this test asserted 56 -- arithmetic slip in the test,
    // not in the catalogue.)
    const { coveredCount, covered } = inventoryCoverage();
    expect(coveredCount).toBe(62);

    const ids = new Set(covered.map((c) => c.parityId));
    for (const expect_ of [
      'S1', 'S8', 'C1', 'C18', 'P1', 'P6', 'A1', 'A6',
      'M1', 'M7', 'L1', 'L6', 'R1', 'R6', 'W1', 'W5',
    ]) {
      expect(ids, `parity element ${expect_} has no feature entry`).toContain(expect_);
    }
  });

  it('every declared variant is a non-empty string list', () => {
    for (const [id, def] of FEATURE_ENTRIES) {
      if (!def.variants) continue;
      expect(def.variants.length, `${id} declares no variants`).toBeGreaterThan(0);
      for (const v of def.variants) expect(typeof v).toBe('string');
    }
  });
});

describe('isFeatureVisible', () => {
  it('shows parity-tier features in parity mode', () => {
    const r = isFeatureVisible('unifiedInbox', { mode: UI_MODE.PARITY });
    expect(r.visible).toBe(true);
    expect(r.reason).toBe('parity-tier');
  });

  it('hides superior features in parity mode -- the whole point of the switch', () => {
    const r = isFeatureVisible('voiceTraining', { mode: UI_MODE.PARITY });
    expect(r.visible).toBe(false);
    expect(r.reason).toBe('superior-hidden-in-parity');
  });

  it('shows superior features in enhanced mode', () => {
    const r = isFeatureVisible('voiceTraining', { mode: UI_MODE.ENHANCED });
    expect(r.visible).toBe(true);
    expect(r.reason).toBe('enhanced-mode');
  });

  it('keeps experimental features hidden in BOTH modes by default', () => {
    for (const mode of [UI_MODE.PARITY, UI_MODE.ENHANCED]) {
      const r = isFeatureVisible('contactToolbarDensity', { mode });
      expect(r.visible, `experimental leaked in ${mode}`).toBe(false);
      expect(r.reason).toBe('experimental-default-off');
    }
  });

  it('defaults to parity mode when no config is given', () => {
    expect(isFeatureVisible('voiceTraining').visible).toBe(false);
    expect(isFeatureVisible('unifiedInbox').visible).toBe(true);
  });

  it('an explicit ON override reveals a superior feature even in parity mode', () => {
    const r = isFeatureVisible('voiceTraining', {
      mode: UI_MODE.PARITY,
      flags: { voiceTraining: FLAG.ON },
    });
    expect(r.visible).toBe(true);
    expect(r.reason).toBe('override-on');
  });

  it('an explicit OFF override hides a parity feature even in enhanced mode', () => {
    const r = isFeatureVisible('unifiedInbox', {
      mode: UI_MODE.ENHANCED,
      flags: { unifiedInbox: FLAG.OFF },
    });
    expect(r.visible).toBe(false);
    expect(r.reason).toBe('override-off');
  });

  it('an override can turn an experimental variant on', () => {
    const r = isFeatureVisible('dashboardCardOrder', {
      mode: UI_MODE.PARITY,
      flags: { dashboardCardOrder: FLAG.ON },
    });
    expect(r.visible).toBe(true);
  });

  it('rejects unknown feature ids instead of silently showing them', () => {
    const r = isFeatureVisible('doesNotExist', { mode: UI_MODE.ENHANCED });
    expect(r.visible).toBe(false);
    expect(r.reason).toBe('unknown');
  });
});

describe('resolveVariant', () => {
  it('returns null for features with no variants', () => {
    expect(resolveVariant('unifiedInbox', 'anything')).toBeNull();
  });

  it('honours a valid preferred variant', () => {
    expect(resolveVariant('shellSidebar', 'flat')).toBe('flat');
  });

  it('falls back to the first declared variant for an invalid preference', () => {
    // A bad preference must degrade to a working default, never to a blank element.
    expect(resolveVariant('shellSidebar', 'nonexistent')).toBe('grouped');
  });

  it('lets experiment assignment override the feature default', () => {
    expect(resolveVariant('shellSidebar', undefined, ['flat'])).toBe('flat');
    // ...but not if the assigned variant is not declared.
    expect(resolveVariant('shellSidebar', undefined, ['bogus'])).toBe('grouped');
  });

  it('ignores an invalid preferred when the order list has a valid one', () => {
    expect(resolveVariant('shellSidebar', 'bogus', ['flat'])).toBe('flat');
  });
});

describe('resolveSurface', () => {
  it('resolves a whole surface deterministically', () => {
    const map = resolveSurface(
      ['unifiedInbox', 'voiceTraining'],
      { mode: UI_MODE.PARITY },
    );
    expect(map.unifiedInbox.visible).toBe(true);
    expect(map.voiceTraining.visible).toBe(false);
    // The reason is exposed so the UI/dev tools can explain itself.
    expect(map.voiceTraining.reason).toBe('superior-hidden-in-parity');
  });
});

describe('catalogue helpers', () => {
  it('superiorFeatures returns only superior-tier ids', () => {
    const sup = superiorFeatures();
    expect(sup.length).toBeGreaterThan(0);
    for (const id of sup) expect(getFeatureDef(id)?.tier).toBe(TIER.SUPERIOR);
    // Local model bridge and voice are ours and must be in the hidden layer.
    expect(sup).toContain('localModelBridge');
    expect(sup).toContain('voiceTraining');
  });

  it('ALL_FEATURE_IDS matches the catalogue exactly', () => {
    expect(ALL_FEATURE_IDS.length).toBe(FEATURE_ENTRIES.length);
    expect(new Set(ALL_FEATURE_IDS).size).toBe(ALL_FEATURE_IDS.length);
  });

  it('parity mode hides exactly the superior + experimental features', () => {
    const hidden = ALL_FEATURE_IDS.filter(
      (id) => !isFeatureVisible(id, { mode: UI_MODE.PARITY }).visible,
    );
    const expected = [
      ...superiorFeatures(),
      ...ALL_FEATURE_IDS.filter((id) => getFeatureDef(id)?.tier === TIER.EXPERIMENTAL),
    ];
    expect(new Set(hidden)).toEqual(new Set(expected));
  });

  it('enhanced mode hides exactly the experimental features', () => {
    const hidden = ALL_FEATURE_IDS.filter(
      (id) => !isFeatureVisible(id, { mode: UI_MODE.ENHANCED }).visible,
    );
    const expected = ALL_FEATURE_IDS.filter(
      (id) => getFeatureDef(id)?.tier === TIER.EXPERIMENTAL,
    );
    expect(new Set(hidden)).toEqual(new Set(expected));
  });
});
