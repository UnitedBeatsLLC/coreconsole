import { describe, it, expect } from 'vitest';
import { computeAutomationShare } from './automation-share';

describe('computeAutomationShare', () => {
  it('returns null share when nothing has completed', () => {
    const r = computeAutomationShare({ automatedCompleted: 0, manualCompleted: 0 });
    expect(r.share).toBeNull();
    expect(r.percent).toBeNull();
    expect(r.totalCompleted).toBe(0);
  });

  it('is 100% when only automation completed work', () => {
    const r = computeAutomationShare({ automatedCompleted: 7, manualCompleted: 0 });
    expect(r.share).toBe(1);
    expect(r.percent).toBe(100);
    expect(r.totalCompleted).toBe(7);
  });

  it('is 0% when only humans completed work', () => {
    const r = computeAutomationShare({ automatedCompleted: 0, manualCompleted: 4 });
    expect(r.share).toBe(0);
    expect(r.percent).toBe(0);
  });

  it('computes a mixed share', () => {
    const r = computeAutomationShare({ automatedCompleted: 3, manualCompleted: 1 });
    expect(r.share).toBeCloseTo(0.75);
    expect(r.percent).toBe(75);
    expect(r.totalCompleted).toBe(4);
  });

  it('rounds percent half-up (1 of 3 -> 33)', () => {
    const r = computeAutomationShare({ automatedCompleted: 1, manualCompleted: 2 });
    expect(r.percent).toBe(33);
    expect(r.share).toBeCloseTo(1 / 3);
  });

  it('ignores queued/failed in the ratio but reports them', () => {
    const r = computeAutomationShare({
      automatedCompleted: 1,
      manualCompleted: 1,
      automatedQueued: 9,
      automatedFailed: 2,
    });
    expect(r.share).toBe(0.5);
    expect(r.percent).toBe(50);
    expect(r.automatedQueued).toBe(9);
    expect(r.automatedFailed).toBe(2);
  });

  it('clamps negative counts to zero rather than going out of range', () => {
    const r = computeAutomationShare({ automatedCompleted: -5, manualCompleted: -1 });
    expect(r.totalCompleted).toBe(0);
    expect(r.share).toBeNull();
  });

  it('truncates fractional counts', () => {
    const r = computeAutomationShare({ automatedCompleted: 2.9, manualCompleted: 0.1 });
    expect(r.automatedCompleted).toBe(2);
    expect(r.manualCompleted).toBe(0);
    expect(r.percent).toBe(100);
  });
});
