/**
 * Shared event names for cross-panel help interactions.
 *
 * WHY EVENTS AND NOT PROPS: the floating help chat is a sibling of the tab panels,
 * rendered by `DashboardShell`. There is no prop path from `HelpCenter` (a tab) to it
 * without threading callbacks through the generic tab renderer, which would make every
 * panel aware of every other panel.
 *
 * A namespaced DOM event keeps the coupling to a published contract instead: any panel
 * can ask the chat or the tour to open without knowing who is listening. The `aicrm:`
 * prefix is deliberate — page-level `CustomEvent`s share a global namespace, and an
 * unprefixed name like `open-chat` would eventually collide with a library.
 *
 * These strings are the single source of truth. Nothing else may hardcode them: a typo
 * in one place is a silent no-op rather than a build error, so they are defined once and
 * imported everywhere.
 */
export const OPEN_CHAT_EVENT = 'aicrm:open-help-chat';
export const OPEN_TOUR_EVENT = 'aicrm:open-help-tour';
