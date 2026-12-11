'use client';

import { Suspense, lazy, useState, type ComponentType, type LazyExoticComponent } from 'react';

/**
 * Unified dashboard shell.
 *
 * WHY THIS EXISTS: `src/components/` held 28 components, of which **23 had zero
 * imports anywhere in the app** — roughly 3,700 lines of finished UI (Vault,
 * TeamManager, CampaignManager, TaskManager, PipelineBoard, PropertyManager, …) that
 * a user could never reach. They compiled, they shipped in the bundle's dependency
 * graph as dead weight, and they were invisible.
 *
 * The root page mounted exactly five: ModelManager, ContactManager, WorkflowManager,
 * FunnelBuilder, SocialStudio — everything else was orphaned.
 *
 * DESIGN DECISIONS, and the trade-offs behind them:
 *
 * 1. ONE page, partitioned by tabs — not 23 separate routes.
 *    The brief is to consolidate onto a single unified page and only split where there
 *    is a genuine subproject boundary. Tabs keep the whole surface discoverable without
 *    turning navigation into a 23-item sidebar.
 *
 * 2. Tabs are RANKED BY VALUE, not alphabetically. CRM Core comes first because it is
 *    what the product is; Help comes last because it is supporting material. Section
 *    descriptions state why the group exists so the hierarchy is legible.
 *
 * 3. Only the ACTIVE tab renders its component (`display: none` is not enough, and a
 *    plain conditional would remount on every tab switch).
 *    - `lazy()` + `Suspense` so the 23 components are code-split and none of their
 *      bundles load until the tab is opened. Without this the unified page would pull
 *      every panel's code on first paint and the dashboard would be unusably slow.
 *    - Each tab body is kept mounted once visited (a `Set` of opened tabs), so switching
 *      back does not throw away scroll position or in-progress form state. Remounting on
 *      every switch would silently discard work the user was doing in, say, Vault.
 *
 * 4. Props-required panels are wrapped in small adapters in `./adapters` that OWN their
 *    state. The panels take props because they were written as dumb presentational
 *    components; the adapters are the missing container layer. This is deliberate wiring,
 *    not stubbing — a panel that needs `items` gets a real fetch, and shows an honest
 *    empty state rather than rendering `[]` as if the feature were absent.
 *
 * ACCESSIBILITY / UX: tabs are real `<button role="tab">` elements with
 * `aria-selected`, so they are keyboard reachable and screen-reader legible. Every
 * section carries a one-line description; the brief asks for labels and guidance, and a
 * tab name alone does not tell someone what a panel is for.
 */

/** Props every panel receives. See the render site for why `tenantId` is always sent. */
type PanelProps = { tenantId: string };

/**
 * Every panel here is code-split, so the slot holds a lazy component rather than a
 * plain component. `ComponentType<PanelProps>` alone is too narrow — `lazy()` returns
 * `LazyExoticComponent<...>`, which is a distinct (wider) wrapper type. Modelling that
 * explicitly is what keeps `<Panel tenantId={...} />` type-checked at the render site
 * instead of falling back to `any`.
 */
type LoadablePanel = LazyExoticComponent<ComponentType<PanelProps>>;

type TabDef = {
  id: string;
  label: string;
  /** One line: what this panel is FOR. Rendered as the tab body's header. */
  description: string;
  /** Loadable component. Code-split so unused tabs cost nothing to open the page. */
  component: LoadablePanel;
};

type Section = {
  id: string;
  title: string;
  /** Why this group exists — keeps the information architecture self-explaining. */
  rationale: string;
  tabs: TabDef[];
};

/* ---------------------------------------------------------------------------
 * Lazy imports. One place to see the whole surface at a glance.
 * ------------------------------------------------------------------------- */

// CRM Core
const ContactManager = lazy(() => import('@/components/ContactManager'));
const ContactList = lazy(() => import('@/components/ContactList'));
const PipelineBoard = lazy(() => import('@/components/PipelineBoard'));
const PropertyManager = lazy(() => import('@/components/PropertyManager'));
const SegmentsPage = lazy(() => import('@/components/SegmentsPage'));
const TaskManager = lazy(() => import('@/components/TaskManager'));

// Growth
const CampaignManager = lazy(() => import('@/components/CampaignManager'));
const FunnelBuilder = lazy(() => import('@/components/FunnelBuilder'));
const SocialStudio = lazy(() => import('@/components/SocialStudio'));
const ListingStatusPanel = lazy(() => import('@/components/ListingStatusPanel'));
const WorkflowBuilder = lazy(() => import('@/components/WorkflowBuilder'));
const WorkflowManager = lazy(() => import('@/components/WorkflowManager'));
const AutomationShareCard = lazy(() => import('@/components/AutomationShareCard'));

// AI & Automation
const ModelManager = lazy(() => import('@/components/ModelManager'));
const EngineSelector = lazy(() => import('@/components/EngineSelector'));
const AssistantPanel = lazy(() => import('@/components/AssistantPanel'));
const HyperNexusConsole = lazy(() => import('@/components/HyperNexusConsole'));
const HyperNexusDashboard = lazy(() => import('@/components/HyperNexusDashboard'));
const SwarmConsole = lazy(() => import('@/components/SwarmConsole'));
const ToolCatalog = lazy(() => import('@/components/ToolCatalog'));
const CoworkDashboard = lazy(() => import('@/components/CoworkDashboard'));

// Team & Security
const TeamManager = lazy(() => import('@/components/TeamManager'));
const Vault = lazy(() => import('@/components/Vault'));
const AgentAuditAdapter = lazy(() => import('./adapters/AgentAuditAdapter'));
const ApprovalQueueAdapter = lazy(() => import('./adapters/ApprovalQueueAdapter'));

// Help chat is a floating assistant rather than a page panel — it must stay reachable
// from any tab, so it renders outside the tab strip and owns its own open/closed state.
const HelpChatAdapter = lazy(() => import('./adapters/HelpChatAdapter'));
// Help & Onboarding
const HelpCenterAdapter = lazy(() => import('./adapters/HelpCenterAdapter'));
const UserGuide = lazy(() => import('@/components/UserGuide'));
const OnboardingTourAdapter = lazy(() => import('./adapters/OnboardingTourAdapter'));
const HyperNexusGuide = lazy(() => import('@/components/HyperNexusGuide'));

/* ---------------------------------------------------------------------------
 * Information architecture.
 * ------------------------------------------------------------------------- */

const SECTIONS: Section[] = [
  {
    id: 'crm',
    title: 'CRM Core',
    rationale:
      'The product itself — contacts, pipeline, properties and the work that moves deals forward. Highest-value surface, listed first.',
    tabs: [
      {
        id: 'contacts',
        label: 'Contacts',
        description:
          'Full contact records with lead stage, tags and activity. The system of record for everyone in the pipeline.',
        component: ContactManager,
      },
      {
        id: 'contact-list',
        label: 'Contact List',
        description:
          'Dense, scannable list view of contacts for quick review and bulk scanning, complementing the full record view.',
        component: ContactList,
      },
      {
        id: 'pipeline',
        label: 'Pipeline',
        description:
          'Visual board of lead stages. Drag deals between stages to see where revenue is stuck and what needs attention.',
        component: PipelineBoard,
      },
      {
        id: 'properties',
        label: 'Properties',
        description:
          'Listing inventory: address, price, status and the contacts attached to each property.',
        component: PropertyManager,
      },
      {
        id: 'segments',
        label: 'Segments',
        description:
          'Saved audience slices built from contact attributes, so outreach and reporting can target a defined group.',
        component: SegmentsPage,
      },
      {
        id: 'tasks',
        label: 'Tasks',
        description:
          'Follow-ups and to-dos tied to contacts and deals — what needs doing today, and what is overdue.',
        component: TaskManager,
      },
    ],
  },
  {
    id: 'growth',
    title: 'Growth',
    rationale:
      'Everything that generates and nurtures demand: campaigns, funnels, social and the automation that runs them.',
    tabs: [
      {
        id: 'automation-share',
        label: 'Automation Share',
        description:
          'One number: how much of your completed work the campaign scheduler finished versus work you did by hand.',
        component: AutomationShareCard,
      },
      {
        id: 'campaigns',
        label: 'Campaigns',
        description:
          'Create and track outreach campaigns across channels, with per-campaign results.',
        component: CampaignManager,
      },
      {
        id: 'funnels',
        label: 'Funnels',
        description:
          'Landing-page and conversion funnels that feed contacts into the pipeline.',
        component: FunnelBuilder,
      },
      {
        id: 'social',
        label: 'Social Studio',
        description:
          'Compose, schedule and publish social posts, and see what has gone out.',
        component: SocialStudio,
      },
      {
        id: 'listings',
        label: 'Listing Status',
        description:
          'Live MLS / Realcomp listing sync status: what is current, what failed, and what needs a re-sync.',
        component: ListingStatusPanel,
      },
      {
        id: 'workflow-builder',
        label: 'Workflow Builder',
        description:
          'Compose trigger → condition → action workflows visually.',
        component: WorkflowBuilder,
      },
      {
        id: 'workflows',
        label: 'Workflows',
        description:
          'Manage and run the saved automations, and see their run history.',
        component: WorkflowManager,
      },
    ],
  },
  {
    id: 'ai',
    title: 'AI & Automation',
    rationale:
      'Model routing, assistants and the HyperNexus control plane. Powerful but secondary — listed after the revenue work it supports.',
    tabs: [
      {
        id: 'models',
        label: 'Models',
        description:
          'Configure which LLM providers and models are available, with keys and cost per 1K tokens.',
        component: ModelManager,
      },
      {
        id: 'engines',
        label: 'Engines',
        description:
          'Choose the AI engine mode: native, control-plane or hybrid.',
        component: EngineSelector,
      },
      {
        id: 'assistant',
        label: 'Assistant',
        description:
          'In-app assistant for drafting, enrichment and next-best-action suggestions.',
        component: AssistantPanel,
      },
      {
        id: 'hn-console',
        label: 'HyperNexus Console',
        description:
          'Drive the HyperNexus kernel directly: memory, tools and routing.',
        component: HyperNexusConsole,
      },
      {
        id: 'hn-dashboard',
        label: 'HyperNexus Dashboard',
        description:
          'At-a-glance health of the control plane: memory tiers, sessions and kernel routes.',
        component: HyperNexusDashboard,
      },
      {
        id: 'swarm',
        label: 'Swarm',
        description:
          'Run multi-agent swarm tasks and watch the debate / consensus output.',
        component: SwarmConsole,
      },
      {
        id: 'tools',
        label: 'Tool Catalog',
        description:
          'Browse the MCP tool catalog and inspect what each tool accepts and returns.',
        component: ToolCatalog,
      },
      {
        id: 'cowork',
        label: 'Cowork',
        description:
          'Multi-agent cowork view: which agents are active and what they are doing.',
        component: CoworkDashboard,
      },
    ],
  },
  {
    id: 'team',
    title: 'Team & Security',
    rationale:
      'Who can do what, what secrets are stored, and what happened. Security surfaces grouped so they are auditable in one place.',
    tabs: [
      {
        id: 'team',
        label: 'Team',
        description: 'Brokerage members, roles and invitations.',
        component: TeamManager,
      },
      {
        id: 'vault',
        label: 'Vault',
        description:
          'Encrypted provider API keys. Keys are write-only — the UI shows which providers are configured, never the secret itself.',
        component: Vault,
      },
      {
        id: 'audit',
        label: 'Audit Log',
        description:
          'Who did what and when. Append-only record of security-relevant actions.',
        component: AgentAuditAdapter,
      },
      {
        id: 'approvals',
        label: 'Approval Queue',
        description:
          'Actions awaiting a human decision before they run.',
        component: ApprovalQueueAdapter,
      },
    ],
  },
  {
    id: 'help',
    title: 'Help & Onboarding',
    rationale:
      'Supporting material. Deliberately last — discoverable when needed, out of the way when not.',
    tabs: [
      {
        id: 'help-center',
        label: 'Help Center',
        description: 'Guided help, with entry points into the tour and live chat.',
        component: HelpCenterAdapter,
      },
      {
        id: 'guide',
        label: 'User Guide',
        description: 'The full written manual for the product.',
        component: UserGuide,
      },
      {
        id: 'tour',
        label: 'Onboarding Tour',
        description: 'Step-by-step walkthrough for a new user, replayable at any time.',
        component: OnboardingTourAdapter,
      },
      {
        id: 'hn-guide',
        label: 'HyperNexus Guide',
        description: 'How the HyperNexus integration works and how to drive it.',
        component: HyperNexusGuide,
      },
    ],
  },
];

/** Flatten for lookup + the initial tab (first tab of the first section). */
const ALL_TABS = SECTIONS.flatMap((s) => s.tabs.map((t) => ({ ...t, sectionId: s.id })));
const DEFAULT_TAB = ALL_TABS[0].id;

export default function DashboardShell({ tenantId }: { tenantId: string }) {
  const [active, setActive] = useState(DEFAULT_TAB);

  // Tabs the user has opened at least once. We keep those mounted so switching away
  // and back does not discard form state or scroll position — remounting would throw
  // away work in progress (an unsaved Vault key, a half-drafted workflow).
  const [visited, setVisited] = useState<Set<string>>(new Set([DEFAULT_TAB]));

  const open = (id: string) => {
    setActive(id);
    setVisited((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  };

  const activeTab = ALL_TABS.find((t) => t.id === active) ?? ALL_TABS[0];
  const activeSection = SECTIONS.find((s) => s.id === activeTab.sectionId) ?? SECTIONS[0];

  return (
    <div className="space-y-6">
      {/* Section grouping header — keeps the IA self-explaining. */}
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold text-gray-900">Dashboard</h1>
        <p className="text-sm text-gray-600">
          Every capability of the workspace in one place, grouped by what it is for.{' '}
          <span className="text-gray-500">
            Currently in <strong>{activeSection.title}</strong>.
          </span>
        </p>
      </header>

      {/* Section switcher */}
      <nav aria-label="Dashboard sections" className="flex flex-wrap gap-2">
        {SECTIONS.map((section) => {
          const isActive = section.id === activeSection.id;
          return (
            <button
              key={section.id}
              type="button"
              title={section.rationale}
              onClick={() => open(section.tabs[0].id)}
              aria-current={isActive ? 'true' : undefined}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-gray-900 text-white'
                  : 'bg-white text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50'
              }`}
            >
              {section.title}
            </button>
          );
        })}
      </nav>

      <p className="text-sm text-gray-600">{activeSection.rationale}</p>

      {/* Tab strip for the active section */}
      <div role="tablist" aria-label={activeSection.title} className="flex flex-wrap gap-2">
        {activeSection.tabs.map((tab) => {
          const isActive = tab.id === active;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={isActive}
              title={tab.description}
              onClick={() => open(tab.id)}
              className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                isActive
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Active tab body */}
      <section
        role="tabpanel"
        aria-label={activeTab.label}
        className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-gray-200"
      >
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-gray-900">{activeTab.label}</h2>
          <p className="text-sm text-gray-600">{activeTab.description}</p>
        </div>

        {/* Every visited tab stays mounted, hidden when inactive. See the note at the
            top of the file for why we do not unmount on switch. Tailwind's `hidden`
            keeps this in the stylesheet rather than as an inline style. */}
        {ALL_TABS.filter((t) => visited.has(t.id)).map((tab) => {
          const Panel = tab.component;
          return (
            <div
              key={tab.id}
              className={tab.id === active ? '' : 'hidden'}
              aria-hidden={tab.id === active ? undefined : true}
            >
              <Suspense
                fallback={
                  <div className="py-8 text-center text-sm text-gray-500">
                    Loading {tab.label}…
                  </div>
                }
              >
                {/* tenantId is passed to every panel. Components that do not accept a
                    prop simply ignore it; those that scope queries by tenant receive the
                    verified tenant from the server page, never a hardcoded placeholder. */}
                <Panel {...{ tenantId }} />
              </Suspense>
            </div>
          );
        })}
      </section>

      {/* Floating help chat: outside the tab strip so it stays reachable while any
          tab is open. It owns its own open/closed state inside the adapter. */}
      <Suspense fallback={null}>
        <HelpChatAdapter />
      </Suspense>
    </div>
  );
}
