# AICRM — Muse Runs The Office

Prototype for the plan in [BUSINESS_PLAN.md](BUSINESS_PLAN.md): an AI CRM
for **any business** — same principles, specialised industry pack — with
24/7 role-clone agents (owner → ops → sales → support → finance →
growth/lead-gen → social media), plug-in workflows for lead generation
& handling and social media, a coordination task queue, and human
approval gates for anything that spends money or talks price.

**Free Growth Plan tab:** generates a customised, downloadable plan a
lead can take anywhere (build it themselves, hand it to anyone, or have
us build it). Full data export on the Dashboard — no lock-in.

Pricing in the plan (2026→27 market-checked): Free Plan $0 · Own It
$149/mo DIY · Grow $749/mo done-with-you · Scale $1,499/mo done-for-you.
Ecosystem line: built to work with Meta, Google Gemini/Ads, OpenAI and
Muse — partner badges only once officially enrolled.

## Run it

```powershell
cd aicrm
npm start
```

Open http://localhost:4173 in your browser.

## Try the demo (2 minutes)

1. **Dashboard** → *Simulate new lead (missed call)*, then *Run agent
   cycle now* — watch Sales contact the lead, add it to the pipeline,
   and the activity feed log every step.
2. **Pipeline** → move a deal to *Won* — Finance queues an invoice
   approval instead of sending it silently.
3. **Tasks & Approvals** → approve or reject it. Then pause the Sales
   agent on **Agent Team** and run a cycle again — its workflows skip.
4. **Workflows** → toggle plug-ins on/off, run one manually.
5. Header → *Pause all agents* is the owner kill switch.

Data is saved in your browser (localStorage). Refresh keeps it;
clearing browser storage resets the demo.

## Honest limits of this prototype

Agents act on the demo data in the page — no real SMS, email, phone or
accounting connection yet. Those plug in at client onboarding
(see BUSINESS_PLAN.md §8) behind the same approval gates shown here.
