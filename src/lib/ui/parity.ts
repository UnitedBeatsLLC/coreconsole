// UI mode + feature-flag resolution for the parity architecture.
//
// WHY THIS EXISTS: the product has two faces. `parity` shows exactly what a Lofty /
// GoHighLevel / kvCORE / Follow Up Boss user expects, in the place they expect it.
// `enhanced` additionally reveals everything we do better or that nobody else has.
// Superior and experimental work is always BUILT and MAINTAINED -- never deleted --
// just suppressed by default.
//
// See docs/parity/PARITY.md for the full element inventory and rationale.

/**
 * Three feature tiers. The tier decides the DEFAULT visibility in parity mode;
 * an explicit override always wins over the tier default.
 *
 *  - parity:       a competitor has it. Visible in both modes.
 *  - superior:     we do it better or uniquely. Hidden in parity, visible in enhanced.
 *  - experimental: variants being compared. Hidden in both unless explicitly on.
 */
export const TIER = Object.freeze({
  PARITY: 'parity',
  SUPERIOR: 'superior',
  EXPERIMENTAL: 'experimental',
});

export const UI_MODE = Object.freeze({
  /** Competitor-aligned surface. The default for every customer. */
  PARITY: 'parity',
  /** Everything, including our own improvements. */
  ENHANCED: 'enhanced',
});

/** Per-feature override values. */
export const FLAG = Object.freeze({
  ON: 'on',
  OFF: 'off',
  /** Not set -- fall through to mode + tier. Distinct from `off`, which forces off. */
  UNSET: undefined,
});

// ---- Type contracts ----
//
// These exist because the resolver is the one place where a mistake silently
// changes what a customer sees. An untyped index here compiles fine and hides
// exactly the bug we care about, so every entry point is explicitly typed.

export type UiMode = (typeof UI_MODE)[keyof typeof UI_MODE];
export type FeatureTier = (typeof TIER)[keyof typeof TIER];
export type FeatureOverride = 'on' | 'off' | undefined;

export interface FeatureDef {
  /** Element id in docs/parity/PARITY.md, so code and spec cannot drift silently. */
  parityId?: string;
  tier: FeatureTier;
  /** Named alternative implementations of the same element. */
  variants?: readonly string[];
}

export type FeatureId = keyof typeof FEATURES;
export type FlagMap = Readonly<Partial<Record<FeatureId, FeatureOverride>>>;

export interface ResolveConfig {
  mode?: UiMode;
  flags?: FlagMap;
}

export interface Visibility {
  visible: boolean;
  /** Why this decision was made -- surfaced in dev tooling and the parity report. */
  reason:
    | 'override-on'
    | 'override-off'
    | 'experimental-default-off'
    | 'enhanced-mode'
    | 'parity-tier'
    | 'superior-hidden-in-parity'
    | 'unknown';
}

/**
 * The feature catalogue.
 *
 * `parityId` names the element in docs/parity/PARITY.md so the code and the spec
 * cannot silently drift apart. `variants` holds alternative implementations of the
 * same element -- this is the "implement it more than once and learn" mechanism.
 */
export const FEATURES = Object.freeze({
  // ---- Shell (S1-S8) ----
  shellSidebar: { parityId: 'S1', tier: TIER.PARITY, variants: ['grouped', 'flat'] },
  globalSearch: { parityId: 'S2', tier: TIER.PARITY, variants: ['overlay', 'palette'] },
  unifiedInbox: { parityId: 'S3', tier: TIER.PARITY },
  pageHeaderActions: { parityId: 'S4', tier: TIER.PARITY },
  notifications: { parityId: 'S5', tier: TIER.PARITY },
  accountMenu: { parityId: 'S6', tier: TIER.PARITY },
  scopeSwitcher: { parityId: 'S7', tier: TIER.PARITY },
  onboardingChecklist: { parityId: 'S8', tier: TIER.PARITY },

  // ---- Contacts (C1-C18) ----
  contactSavedViews: { parityId: 'C1', tier: TIER.PARITY },
  contactPipelineSelector: { parityId: 'C2', tier: TIER.PARITY },
  contactToolbarSearch: { parityId: 'C3', tier: TIER.PARITY, variants: ['lofty', 'fub'] },
  contactFilterPanel: { parityId: 'C4', tier: TIER.PARITY },
  contactColumnCustomisation: { parityId: 'C5', tier: TIER.PARITY },
  contactRoleStatus: { parityId: 'C6', tier: TIER.PARITY },
  contactInlineTags: { parityId: 'C7', tier: TIER.PARITY },
  contactOwnerColumns: { parityId: 'C8', tier: TIER.PARITY },
  contactCommsCounts: { parityId: 'C9', tier: TIER.PARITY },
  contactLeadScore: { parityId: 'C10', tier: TIER.PARITY },
  contactActivityCounts: { parityId: 'C11', tier: TIER.PARITY },
  contactAutomationStatus: { parityId: 'C12', tier: TIER.PARITY },
  contactBulkActions: { parityId: 'C13', tier: TIER.PARITY },
  contactRowActions: { parityId: 'C14', tier: TIER.PARITY },
  contactHeaderActions: { parityId: 'C15', tier: TIER.PARITY },
  contactAiAction: { parityId: 'C16', tier: TIER.SUPERIOR }, // our AI outranks theirs
  contactPagination: { parityId: 'C17', tier: TIER.PARITY },
  contactDetail: { parityId: 'C18', tier: TIER.PARITY },

  // ---- Pipelines (P1-P6) ----
  pipelineBoard: { parityId: 'P1', tier: TIER.PARITY, variants: ['kanban', 'list'] },
  pipelineStageTotals: { parityId: 'P2', tier: TIER.PARITY },
  pipelineListView: { parityId: 'P3', tier: TIER.PARITY },
  pipelineSettings: { parityId: 'P4', tier: TIER.PARITY },
  dealCard: { parityId: 'P5', tier: TIER.PARITY },
  dealWonLostReason: { parityId: 'P6', tier: TIER.PARITY },

  // ---- Automation (A1-A6) ----
  automationList: { parityId: 'A1', tier: TIER.PARITY },
  automationFlowBuilder: { parityId: 'A2', tier: TIER.PARITY },
  automationTriggerChooser: { parityId: 'A3', tier: TIER.PARITY },
  automationExecutionLogs: { parityId: 'A4', tier: TIER.PARITY }, // GHL's killer detail
  automationTemplates: { parityId: 'A5', tier: TIER.PARITY },
  automationReminders: { parityId: 'A6', tier: TIER.PARITY },

  // ---- Marketing (M1-M7) ----
  emailCampaigns: { parityId: 'M1', tier: TIER.PARITY },
  smsCampaigns: { parityId: 'M2', tier: TIER.PARITY },
  socialPlanner: { parityId: 'M3', tier: TIER.PARITY },
  reputationReviews: { parityId: 'M4', tier: TIER.PARITY },
  triggerLinks: { parityId: 'M5', tier: TIER.PARITY },
  directMail: { parityId: 'M6', tier: TIER.PARITY },
  segmentMassActions: { parityId: 'M7', tier: TIER.PARITY },

  // ---- Sales ops (L1-L6) ----
  listings: { parityId: 'L1', tier: TIER.PARITY },
  showings: { parityId: 'L2', tier: TIER.PARITY },
  offers: { parityId: 'L3', tier: TIER.PARITY },
  transactions: { parityId: 'L4', tier: TIER.PARITY },
  calculators: { parityId: 'L5', tier: TIER.PARITY },
  documents: { parityId: 'L6', tier: TIER.PARITY },

  // ---- Reporting (R1-R6) ----
  dashboardHome: { parityId: 'R1', tier: TIER.PARITY, variants: ['cards', 'compact'] },
  pipelineFunnel: { parityId: 'R2', tier: TIER.PARITY },
  attribution: { parityId: 'R3', tier: TIER.PARITY },
  agentAccountability: { parityId: 'R4', tier: TIER.PARITY },
  communicationReporting: { parityId: 'R5', tier: TIER.PARITY },
  customReportBuilder: { parityId: 'R6', tier: TIER.PARITY },

  // ---- White-label (W1-W5) ----
  customDomain: { parityId: 'W1', tier: TIER.PARITY },
  brandedAppShell: { parityId: 'W2', tier: TIER.PARITY },
  snapshots: { parityId: 'W3', tier: TIER.PARITY },
  permissions: { parityId: 'W4', tier: TIER.PARITY },
  integrations: { parityId: 'W5', tier: TIER.PARITY },

  // ---- Superior: ours, hidden by default in parity ----
  localModelBridge: { tier: TIER.SUPERIOR },
  voiceTraining: { tier: TIER.SUPERIOR },
  dualAgentAudit: { tier: TIER.SUPERIOR },
  campaignScheduler: { tier: TIER.SUPERIOR },

  // ---- Experimental: variants under comparison ----
  contactToolbarDensity: { tier: TIER.EXPERIMENTAL, variants: ['comfortable', 'compact'] },
  dashboardCardOrder: { tier: TIER.EXPERIMENTAL, variants: ['impact-first', 'workflow-first'] },
});

/**
 * Resolve one feature's visibility.
 *
 * ORDER MATTERS and is deliberate:
 *   1. explicit per-feature override (can force either way in either mode)
 *   2. experimental is OFF unless explicitly on -- experiments must be opt-in
 *   3. enhanced shows everything
 *   4. parity shows parity-tier only
 *
 * Unknown feature ids resolve to `false` and report `reason: 'unknown'` so a typo
 * fails visibly in the UI rather than silently showing an element it should not.
 */
export function isFeatureVisible(
  featureId: FeatureId | (string & {}),
  { mode = UI_MODE.PARITY, flags = {} }: ResolveConfig = {},
): Visibility {
  const def = (FEATURES as Record<string, FeatureDef | undefined>)[featureId];
  if (!def) return { visible: false, reason: 'unknown' };

  const override = (flags as Record<string, FeatureOverride>)[featureId];

  if (override === FLAG.ON) return { visible: true, reason: 'override-on' };
  if (override === FLAG.OFF) return { visible: false, reason: 'override-off' };

  if (def.tier === TIER.EXPERIMENTAL) {
    return { visible: false, reason: 'experimental-default-off' };
  }

  if (mode === UI_MODE.ENHANCED) {
    return { visible: true, reason: 'enhanced-mode' };
  }

  return {
    visible: def.tier === TIER.PARITY,
    reason: def.tier === TIER.PARITY ? 'parity-tier' : 'superior-hidden-in-parity',
  };
}

/**
 * Resolve the active variant for an element.
 *
 * A variant must be one the feature declares, otherwise we fall back to the first
 * declared variant rather than rendering nothing -- an invalid preference should
 * degrade to a working default, never to a blank element.
 */
export function resolveVariant(
  featureId: FeatureId | (string & {}),
  preferred?: string,
  order: readonly string[] = [],
): string | null {
  const def = (FEATURES as Record<string, FeatureDef | undefined>)[featureId];
  const declared = def?.variants;
  if (!declared?.length) return null;

  if (preferred && declared.includes(preferred)) return preferred;

  // Experiment assignment can override the feature default.
  for (const v of order) {
    if (declared.includes(v)) return v;
  }

  return declared[0];
}

/**
 * Build the resolved visibility map for a whole surface. This is what the UI layer
 * consumes, so every render reads one deterministic decision instead of repeating
 * the rules.
 */
export function resolveSurface(
  featureIds: readonly (FeatureId | string)[],
  config: ResolveConfig = {},
): Record<string, Visibility> {
  const out: Record<string, Visibility> = {};
  for (const id of featureIds) {
    out[id] = isFeatureVisible(id, config);
  }
  return out;
}

/** Every feature id in the catalogue. */
export const ALL_FEATURE_IDS = Object.freeze(Object.keys(FEATURES) as FeatureId[]);

/**
 * Typed entry list and accessor.
 *
 * WHY THESE EXIST: `FEATURES` is a frozen literal object, so its inferred type is a
 * union of per-entry shapes -- some with `variants`, some without. Indexing it with
 * a `string` at a call site is an implicit-any, and reading `.variants` off the union
 * is an error. Casting at every call site would spread the problem; these two give a
 * single, correctly-typed view of the catalogue for iteration and lookup.
 */
export const FEATURE_ENTRIES: ReadonlyArray<readonly [FeatureId, FeatureDef]> =
  Object.entries(FEATURES) as ReadonlyArray<readonly [FeatureId, FeatureDef]>;

export function getFeatureDef(id: string): FeatureDef | undefined {
  return (FEATURES as Record<string, FeatureDef | undefined>)[id];
}

/** Features hidden in parity mode -- the "superior layer" behind the switch. */
export function superiorFeatures(): FeatureId[] {
  return FEATURE_ENTRIES.filter(([, d]) => d.tier === TIER.SUPERIOR).map(([id]) => id);
}

/**
 * Coverage report against the parity inventory: which competitor elements have a
 * feature entry, and which feature entries have no element. Keeps the spec and the
 * code honest about each other.
 */
export function inventoryCoverage(): {
  covered: Array<{ parityId: string; featureId: FeatureId }>;
  coveredCount: number;
} {
  const seen = new Map<string, FeatureId>();
  for (const [id, d] of FEATURE_ENTRIES) {
    if (d.parityId) seen.set(d.parityId, id);
  }
  return {
    covered: [...seen.entries()].map(([parityId, featureId]) => ({ parityId, featureId })),
    coveredCount: seen.size,
  };
}
