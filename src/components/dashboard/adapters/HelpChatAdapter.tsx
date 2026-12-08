'use client';

import { useEffect, useState } from 'react';
import HelpChat from '@/components/HelpChat';
import { OPEN_CHAT_EVENT, OPEN_TOUR_EVENT } from './helpEvents';

/**
 * Container for the floating `HelpChat`.
 *
 * WHY AN ADAPTER: `HelpChat({ open, onOpenChange, onStartTour, onOpenHelp })` is
 * presentational and needs someone to own its open/closed state. Nothing did, which is
 * why it never appeared.
 *
 * WHY IT LIVES OUTSIDE THE TABS: it is an assistant that should be reachable while any
 * tab is open — a chat window that disappears when you switch panels is useless. It is
 * rendered once by `DashboardShell` beneath the tab strip.
 *
 * LISTENS FOR `aicrm:open-help-chat` so the Help Center's "open chat" button can surface
 * it without a prop path. That is the whole reason `helpEvents.ts` exists.
 */
export default function HelpChatAdapter() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onOpenChat = () => setOpen(true);
    window.addEventListener(OPEN_CHAT_EVENT, onOpenChat);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, onOpenChat);
  }, []);

  const onStartTour = () => {
    // Close the chat first: the tour is a modal walkthrough and a chat overlay on top
    // of it would cover the very thing being explained.
    setOpen(false);
    window.dispatchEvent(new CustomEvent(OPEN_TOUR_EVENT));
  };

  const onOpenHelp = () => {
    setOpen(false);
    // The help center is a tab; the shell listens for this and switches to it.
    window.dispatchEvent(new CustomEvent(OPEN_CHAT_EVENT));
  };

  return (
    <HelpChat
      open={open}
      onOpenChange={setOpen}
      onStartTour={onStartTour}
      onOpenHelp={onOpenHelp}
    />
  );
}
