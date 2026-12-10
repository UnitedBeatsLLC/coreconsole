import { describe, it, expect } from 'vitest';
import {
  diagnoseCampaignExecution,
  deliveryIsMock,
  type ExecutionSummary,
} from './execution-diagnosis';

const baseSummary = (over: Partial<ExecutionSummary> = {}): ExecutionSummary => ({
  total: 0,
  queued: 0,
  processing: 0,
  completed: 0,
  failed: 0,
  enrolledLeads: 0,
  ...over,
});

describe('diagnoseCampaignExecution', () => {
  it('names a non-ACTIVE campaign as the blocker (why the queue is parked)', () => {
    const reasons = diagnoseCampaignExecution({
      campaignStatus: 'PAUSED',
      stepCount: 2,
      summary: baseSummary({ total: 2, queued: 2 }),
      deliveryIsMock: false,
    });
    expect(reasons[0].code).toBe('CAMPAIGN_NOT_ACTIVE');
    expect(reasons[0].severity).toBe('blocker');
    expect(reasons[0].message).toMatch(/PAUSED/);
  });

  it('explains an empty queue as missing enrollments, not a scheduler failure', () => {
    const reasons = diagnoseCampaignExecution({
      campaignStatus: 'ACTIVE',
      stepCount: 3,
      summary: baseSummary(),
      deliveryIsMock: false,
    });
    expect(reasons.some((r) => r.code === 'NO_ENROLLMENTS')).toBe(true);
  });

  it('flags a campaign with zero steps', () => {
    const reasons = diagnoseCampaignExecution({
      campaignStatus: 'ACTIVE',
      stepCount: 0,
      summary: baseSummary(),
      deliveryIsMock: false,
    });
    expect(reasons.some((r) => r.code === 'NO_STEPS')).toBe(true);
  });

  it('says queued work is waiting on the hourly tick, not stuck', () => {
    const reasons = diagnoseCampaignExecution({
      campaignStatus: 'ACTIVE',
      stepCount: 1,
      summary: baseSummary({ total: 4, queued: 4, enrolledLeads: 1 }),
      deliveryIsMock: false,
    });
    const waiting = reasons.find((r) => r.code === 'WAITING_SCHEDULER');
    expect(waiting).toBeTruthy();
    expect(waiting!.message).toMatch(/hourly/);
  });

  it('surfaces failures as a warning and points at the rows', () => {
    const reasons = diagnoseCampaignExecution({
      campaignStatus: 'ACTIVE',
      stepCount: 1,
      summary: baseSummary({ total: 3, completed: 2, failed: 1, enrolledLeads: 1 }),
      deliveryIsMock: false,
    });
    expect(reasons.some((r) => r.code === 'RECENT_FAILURES' && r.severity === 'warning')).toBe(true);
  });

  it('warns when delivery is console-mock even if rows look complete', () => {
    const reasons = diagnoseCampaignExecution({
      campaignStatus: 'ACTIVE',
      stepCount: 1,
      summary: baseSummary({ total: 1, completed: 1, enrolledLeads: 1 }),
      deliveryIsMock: true,
    });
    const mock = reasons.find((r) => r.code === 'DELIVERY_MOCK');
    expect(mock).toBeTruthy();
    expect(mock!.message).toMatch(/console-mock/);
  });

  it('reports ALL_CLEAR only when nothing else is wrong', () => {
    const reasons = diagnoseCampaignExecution({
      campaignStatus: 'ACTIVE',
      stepCount: 1,
      summary: baseSummary({ total: 1, completed: 1, enrolledLeads: 1 }),
      deliveryIsMock: false,
    });
    expect(reasons).toHaveLength(1);
    expect(reasons[0].code).toBe('ALL_CLEAR');
    expect(reasons[0].severity).toBe('ok');
  });
});

describe('deliveryIsMock', () => {
  it('is mock when no provider credentials are set', () => {
    expect(deliveryIsMock({})).toBe(true);
  });

  it('is live only when BOTH channels have credentials', () => {
    expect(
      deliveryIsMock({
        RESEND_API_KEY: 're_x',
        TWILIO_ACCOUNT_SID: 'AC_x',
        TWILIO_AUTH_TOKEN: 't',
        TWILIO_FROM_NUMBER: '+15551234567',
      })
    ).toBe(false);
  });

  it('stays mock when only one channel is configured', () => {
    expect(deliveryIsMock({ RESEND_API_KEY: 're_x' })).toBe(true);
  });
});
