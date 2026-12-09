# Agentic CRM Vision

## The Ultimate Goal
> [!IMPORTANT]
> **Competitor set (owner directive 2026-12-09, canonical in `aicrm/docs/PARITY.md`):**
> **Follow Up Boss, kvCORE, GoHighLevel, HubSpot, BoomTown, Wise Agent, LionDesk** — seven.
> **Lofty is NOT in the set.** An earlier revision of this file named Lofty as the
> primary benchmark, and that stale framing produced a whole parallel spec built against
> the wrong competitors (see `docs/parity/PARITY.md`, marked SUPERSEDED). Do not rebuild
> on Lofty. GoHighLevel remains valid — it is competitor #3.
>
> **The parity doctrine is already implemented and tested in `workspace/aicrm/`**
> (package `real-estate-crm`, deployed at `excellegacyrealtygroup.site`) —
> `src/lib/featureParity.ts` + `src/lib/ui-mode.ts` + `FeatureModeContext` /
> `FeatureModeToggle`, 7/7 tests passing. That repo is the source of truth. The
> implementation in this repo (`src/lib/ui/parity.ts`) is a third parallel lane and is
> marked SUPERSEDED. See `HANDOFF.md` Session 9.

To build a multi-tenant, agentic Customer Relationship Management (CRM) platform specifically tailored for real estate professionals. The CRM matches the deep, industry-specific functionalities of platforms like **Follow Up Boss** and **kvCORE** with the elite marketing automation of **GoHighLevel**—delivered through a simplified, natural-language interface.

## Core Foundational Concepts
1. **HyperNexus (The Orchestration Layer):** A central nervous system powered natively by the Model Context Protocol (MCP). It replaces visual node graphs with NLP-driven workflows, allowing AI agents to securely interact with the database and execute workflows autonomously.
2. **Tiered Routing Architecture & BYOK:** We do not lock users into a single AI provider. Users bring their own API keys (BYOK), which are securely stored in an encrypted vault. The system automatically assigns fast, low-cost models (Tier 1: Gemini Flash, Qwen) to basic tasks and escalates complex reasoning tasks to frontier models (Tier 2: GPT-4o, Claude 3.5).
3. **Real-Estate Core (vs. Follow Up Boss / kvCORE):** A robust, compliant real estate database with Smart Contact Management, dynamic "Smart Filter" segments, MLS compliance fields, and a background web-scrubbing agent for automatic enrichment.
4. **GoHighLevel Parity (Agentic Automation & Marketing):** An omnichannel Marketing & Social Studio with landing page builders, unified drip campaigns, and an Agentic Content Creator for autonomous social media scheduling.
   *GoHighLevel is competitor #3 in the seven-product set; it is the right benchmark for this pillar.*
5. **Future-Proofing for LEADG:** Telephony and WebRTC hooks pre-built to support a future AI-automated voice dialing agent.

## User-Satisfaction Design
*   **Plain-English Tutorials:** Clear explanations of API keys and how the tiered routing saves users money are embedded directly into the UI.
*   **Total UI Representation:** Every backend feature must be comprehensively wired to the frontend via explicit interactive forms, clear labels, distinct descriptions, and detailed tooltips.
*   **Autonomy without Friction:** Users describe their automations in plain English, and the platform handles the complex backend hooks and triggers invisibly.