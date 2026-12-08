"use strict";
const KEY = "aicrm-v2";
const $ = (id) => document.getElementById(id);
const money = (n) => "$" + Number(n || 0).toLocaleString();
const now = () => new Date().toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const AGENTS = [
  { id: "ceo", name: "CEO Agent", clones: "The owner — priorities & voice", mission: "Sets the daily plan, watches KPIs, escalates what matters, writes the weekly owner report.", tone: "Direct, plain-spoken, numbers first", kpi: "Owner hours saved / week", limit: "$0 — approves nothing alone" },
  { id: "ops", name: "Ops Manager Agent", clones: "Office manager", mission: "Scheduling, job coordination, supplier follow-up, assigning every task to an owner.", tone: "Organised, courteous, precise on times", kpi: "Jobs booked & completed on time", limit: "Cannot change prices or cancel jobs" },
  { id: "sales", name: "Sales Agent", clones: "Your best salesperson", mission: "Replies to every lead in under 2 minutes, follows up quotes day 2 & 5, revives cold leads.", tone: "Warm, quick, never pushy", kpi: "Lead → quote conversion", limit: "Discounts over 10% need approval" },
  { id: "support", name: "Support Agent", clones: "Front desk", mission: "Answers FAQs, books and reschedules, requests reviews, triages complaints to a human.", tone: "Friendly, calm, local", kpi: "Response time & reviews won", limit: "Refunds & complaints need approval" },
  { id: "finance", name: "Finance/Admin Agent", clones: "Bookkeeper / admin", mission: "Sends invoices same-day, chases overdue at day 3/7/14, files receipts, keeps CRM data clean.", tone: "Polite, firm on dates & amounts", kpi: "Days-to-paid", limit: "Payments out & write-offs need approval" },
  { id: "growth", name: "Growth / Lead-Gen Agent", clones: "Marketing lead", mission: "Runs lead magnets, Meta/Google campaigns and reactivation; scores every lead hot/warm/cold and routes hot leads to Sales in <2 minutes.", tone: "Clear offers, no hype, proof first", kpi: "Cost per qualified lead", limit: "Ad spend & offer changes need approval" },
  { id: "social", name: "Social Media Agent", clones: "Social media manager", mission: "Drafts the content calendar, schedules approved posts, answers comments & DMs, turns social interest into pipeline leads.", tone: "On-brand, helpful, never argues in public", kpi: "Social leads & response time", limit: "Posts publish only after approval" },
];

const WORKFLOWS = [
  { id: "w1", name: "Missed-call text-back", agent: "sales", trigger: "Missed call or new web lead", action: "Texts back in 60 seconds, qualifies with 3 questions, offers a booking time." },
  { id: "w2", name: "Quote follow-up", agent: "sales", trigger: "Quote sent, no reply", action: "Follow-up day 2 and day 5; summarises objections for the owner." },
  { id: "w3", name: "Appointment reminders", agent: "ops", trigger: "Job booked", action: "Reminds customer day-before and morning-of; flags clashes to Ops." },
  { id: "w4", name: "No-show rebook", agent: "support", trigger: "Customer does not show", action: "Offers 3 new times within 1 hour, backfills slot from waitlist." },
  { id: "w5", name: "Invoice chase", agent: "finance", trigger: "Invoice unpaid", action: "Sends invoice same-day, polite chase day 3/7, firmer day 14, then escalates." },
  { id: "w6", name: "Review & referral", agent: "support", trigger: "Job paid", action: "Asks for a review; happy customers get the referral offer." },
  { id: "w7", name: "Lead generation campaign", agent: "growth", trigger: "Campaign / lead magnet live (Meta, Google, social)", action: "Captures and scores leads, delivers the magnet instantly, starts day 1/3/7 nurture, routes hot leads to Sales." },
  { id: "w8", name: "Social DM & comment handling", agent: "social", trigger: "New Instagram/Facebook/TikTok comment or DM", action: "Replies in brand tone, creates a lead on buying intent, escalates complaints to a human." },
  { id: "w9", name: "Social content calendar", agent: "social", trigger: "Weekly schedule", action: "Drafts the week's posts for one-tap approval, schedules approved posts, reports what brought leads." },
];

function seed() {
  return {
    biz: { name: "Northside Plumbing", trade: "Plumbing" }, paused: false,
    leads: [
      { id: 1, name: "Sarah Lee", phone: "0400 111 222", need: "Burst pipe under sink", value: 450, status: "New" },
      { id: 2, name: "Mike Chen", phone: "0400 333 444", need: "Hot water system quote", value: 2400, status: "Contacted" },
      { id: 3, name: "Priya Nair", phone: "0400 555 666", need: "Bathroom reno plumbing", value: 6800, status: "Quoted" },
    ],
    deals: [
      { id: 1, title: "Lee — burst pipe repair", value: 450, stage: "Lead" },
      { id: 2, title: "Chen — hot water install", value: 2400, stage: "Quoted" },
      { id: 3, title: "Nair — bathroom reno", value: 6800, stage: "Contacted" },
      { id: 4, title: "Smith — annual servicing x12", value: 3600, stage: "Won" },
    ],
    agentsOn: { ceo: true, ops: true, sales: true, support: true, finance: true, growth: true, social: true },
    workflowsOn: { w1: true, w2: true, w3: true, w4: false, w5: true, w6: false, w7: true, w8: true, w9: false },
    tasks: [
      { id: 1, title: "Quote Chen hot-water install", assignee: "sales", done: false },
      { id: 2, title: "Order parts for Nair reno", assignee: "ops", done: false },
      { id: 3, title: "Chase Smith invoice #1042 (7 days)", assignee: "finance", done: false },
    ],
    approvals: [
      { id: 1, agent: "sales", text: "Offer Mike Chen 12% discount ($288 off) to close the hot-water install today.", value: 288 },
      { id: 2, agent: "finance", text: "Write off $60 late fee for a long-term customer who complained.", value: 60 },
    ],
    activity: [
      { t: "Today, 6:02 AM", agent: "ceo", text: "Daily plan set: 3 quotes to chase, 1 invoice overdue, 2 jobs booked." },
      { t: "Today, 7:41 AM", agent: "sales", text: "Texted back a missed call in 48 seconds — booked 9 AM tomorrow." },
      { t: "Today, 8:15 AM", agent: "finance", text: "Sent invoice #1047 ($450) for the Lee repair, payment link attached." },
    ],
    tasksDone: 17, seq: 100,
  };
}

let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || seed(); }
catch { S = seed(); }

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); $("saveWarning").hidden = true; }
  catch { $("saveWarning").hidden = false; }
}
function log(agent, text) { S.activity.unshift({ t: now(), agent, text }); S.activity = S.activity.slice(0, 60); }
function agentName(id) { const a = AGENTS.find((x) => x.id === id); return a ? a.name : id; }
function activeAgent(id) { return !S.paused && S.agentsOn[id]; }

const STAGES = ["Lead", "Contacted", "Quoted", "Won"];

function render() {
  $("bizName").value = S.biz.name; $("bizTrade").value = S.biz.trade;
  $("pauseAll").textContent = S.paused ? "Resume all agents" : "Pause all agents";
  $("pauseAll").classList.toggle("paused", S.paused);
  $("kLeads").textContent = S.leads.length;
  $("kDeals").textContent = S.deals.filter((d) => d.stage !== "Won").length;
  $("kValue").textContent = money(S.deals.reduce((a, d) => a + d.value, 0));
  $("kTasks").textContent = S.tasksDone;
  $("activity").innerHTML = S.activity.map((a) =>
    `<li><time>${a.t}</time><span class="tag">${agentName(a.agent)}</span><span>${a.text}</span></li>`).join("");
  $("leadRows").innerHTML = S.leads.map((l) =>
    `<tr><td><b>${l.name}</b></td><td>${l.phone || "—"}</td><td>${l.need}</td><td>${money(l.value)}</td><td>${l.status}</td>
     <td><button data-contact="${l.id}">Mark contacted</button></td></tr>`).join("");
  $("board").innerHTML = STAGES.map((stage) => `<div class="column"><h3>${stage}</h3>` +
    S.deals.filter((d) => d.stage === stage).map((d) =>
      `<div class="deal"><b>${d.title}</b><small>${money(d.value)}</small><br>
       ${stage !== "Won" ? `<button data-advance="${d.id}">Move to next stage →</button>` : `<small>Closed ✓</small>`}</div>`).join("") +
    `</div>`).join("");
  $("agentCards").innerHTML = AGENTS.map((a) => `<article class="agent ${activeAgent(a.id) ? "" : "off"}">
    <h3>${a.name}</h3><p><b>Clones:</b> ${a.clones}</p><p>${a.mission}</p>
    <p class="meta">Tone: ${a.tone}<br>KPI: ${a.kpi}<br>Approval limit: ${a.limit}<br>Status: ${S.paused ? "All agents paused" : S.agentsOn[a.id] ? "Working 24/7" : "Paused"}</p>
    <button data-agent="${a.id}">${S.agentsOn[a.id] ? "Pause agent" : "Activate agent"}</button></article>`).join("");
  $("taskAssignee").innerHTML = AGENTS.map((a) => `<option value="${a.id}">${a.name}</option>`).join("") + `<option value="human">Human (owner)</option>`;
  $("workflowRows").innerHTML = WORKFLOWS.map((w) => `<div class="workflow ${S.workflowsOn[w.id] ? "" : "off"}">
    <div><b>${w.name}</b> <span class="tag">${agentName(w.agent)}</span><p><b>When:</b> ${w.trigger}</p><p><b>Does:</b> ${w.action}</p></div>
    <div><button data-wftoggle="${w.id}">${S.workflowsOn[w.id] ? "On — turn off" : "Off — turn on"}</button> <button data-wfrun="${w.id}">Run now</button></div></div>`).join("");
  $("approvals").innerHTML = S.approvals.length ? S.approvals.map((a) =>
    `<div class="approval"><b>${agentName(a.agent)}</b> wants approval (${money(a.value)}):<p>${a.text}</p>
     <button class="primary" data-approve="${a.id}">Approve</button> <button data-reject="${a.id}">Reject</button></div>`).join("")
    : `<p>No pending approvals. Agents stop here for quotes, discounts, refunds and payments out.</p>`;
  $("approvalBadge").hidden = !S.approvals.length; $("approvalBadge").textContent = S.approvals.length;
  $("taskList").innerHTML = S.tasks.map((t) => `<li><span class="tag">${t.assignee === "human" ? "Human" : agentName(t.assignee)}</span>
    <span style="${t.done ? "text-decoration:line-through" : ""}">${t.title}</span>
    ${t.done ? `<small>Done ✓</small>` : `<button data-task="${t.id}">Mark done</button>`}</li>`).join("");
  save();
}

function runWorkflow(w) {
  if (!activeAgent(w.agent)) { log("ceo", `${w.name} skipped — ${agentName(w.agent)} is paused.`); return; }
  const msgs = {
    w1: "Checked for missed calls/new leads — replied to the newest in under 2 minutes and offered 2 booking times.",
    w2: "Sent day-2 quote follow-ups to open quotes and summarised objections for the owner.",
    w3: "Sent tomorrow's appointment reminders and flagged any scheduling clashes.",
    w4: "Checked no-shows — sent rebook offers with 3 new times.",
    w5: "Sent due invoices and chased overdue ones (day 3/7/14 sequence).",
    w6: "Asked recently-paid customers for a review and sent the referral offer to happy ones.",
    w7: "Checked Meta/Google/social campaigns — scored new leads, delivered the lead magnet, routed hot leads to Sales.",
    w8: "Answered new social comments & DMs in brand tone; created leads from buying intent, escalated 0 complaints.",
    w9: "Drafted this week's social posts and queued them for owner approval — nothing publishes unapproved.",
  };
  if (w.id === "w9") S.approvals.push({ id: ++S.seq, agent: "social", text: "Publish this week's 3 drafted social posts (product tip, customer story, offer)?", value: 0 });
  log(w.agent, `${w.name}: ${msgs[w.id]}`);
  S.tasksDone++;
}

function agentCycle() {
  if (S.paused) { log("ceo", "Agent cycle skipped — all agents are paused by the owner."); render(); return; }
  WORKFLOWS.filter((w) => S.workflowsOn[w.id]).forEach(runWorkflow);
  const open = S.tasks.find((t) => !t.done && t.assignee !== "human" && activeAgent(t.assignee));
  if (open) { open.done = true; S.tasksDone++; log(open.assignee, `Completed task: ${open.title}`); }
  const newLead = S.leads.find((l) => l.status === "New");
  if (newLead && activeAgent("sales")) {
    newLead.status = "Contacted";
    S.deals.push({ id: ++S.seq, title: `${newLead.name.split(" ")[0]} — ${newLead.need}`, value: newLead.value, stage: "Lead" });
    log("sales", `New lead ${newLead.name} contacted and added to the pipeline (${money(newLead.value)}).`);
  }
  log("ceo", `Cycle complete for ${S.biz.name}: leads checked, tasks coordinated, approvals waiting: ${S.approvals.length}.`);
  render();
}

// Tabs
document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => {
  document.querySelectorAll(".tab,.panel").forEach((x) => x.classList.remove("active"));
  b.classList.add("active"); $(b.dataset.tab).classList.add("active");
}));

// Header
$("bizName").addEventListener("change", (e) => { S.biz.name = e.target.value.trim() || S.biz.name; log("ceo", `Business renamed to ${S.biz.name}.`); render(); });
$("bizTrade").addEventListener("change", (e) => { S.biz.trade = e.target.value; log("ceo", `Trade set to ${S.biz.trade} — workflow templates adjusted.`); render(); });
$("pauseAll").addEventListener("click", () => { S.paused = !S.paused; log("ceo", S.paused ? "All agents paused by owner (kill switch)." : "All agents resumed — back to 24/7."); render(); });

// Dashboard
$("runCycle").addEventListener("click", agentCycle);
$("simulateLead").addEventListener("click", () => {
  const names = [["Alex Rivera", "Leaking tap + low pressure", 380], ["Jordan Fox", "Blocked drain", 520], ["Sam Patel", "New hot water quote", 2100]];
  const [name, need, value] = names[Math.floor(Math.random() * names.length)];
  S.leads.unshift({ id: ++S.seq, name, phone: "0400 000 000", need, value, status: "New" });
  log("sales", `Missed call from ${name} (${need}) — text-back sent, waiting on agent cycle to qualify.`);
  render();
});

// Growth Plan generator — free, portable, take it anywhere
let planText = "";
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); URL.revokeObjectURL(a.href);
}
$("planForm").addEventListener("submit", (e) => {
  e.preventDefault(); const f = new FormData(e.target);
  const type = f.get("type"), goal = f.get("goal"), vol = f.get("volume"), ch = f.get("channels");
  planText = `# Growth & Automation Plan — ${type}\nGoal: ${goal} · ~${vol} leads/month · Channels: ${ch}\n\nYOUR PIPELINE (same principles, your words)\nNew lead -> Contacted (<2 min) -> Qualified -> Quoted/Booked -> Delivered -> Paid -> Review/Referral\n\nYOUR 24/7 AGENT TEAM (role clones, owner down)\nCEO (daily plan & report) · Ops (scheduling) · Sales (speed-to-lead & follow-up) · Support (FAQs & booking) · Finance (invoices & chasing) · Growth (lead generation & scoring) · Social (content, comments & DMs)\nApproval gates: quotes, discounts, refunds, ad spend and social posts need your tap. Pause any agent anytime.\n\nSPECIALISED WORKFLOWS TO SWITCH ON FIRST\n1. Instant lead reply + qualify on: ${ch}\n2. Quote/booking follow-up day 2 & 5\n3. Social DM & comment handling -> leads into pipeline\n4. Review & referral after payment\n5. 90-day reactivation of past customers\n\nLEAD GENERATION\nFree lead magnet -> capture -> instant delivery -> nurture day 1/3/7 -> booked call. Meta/Google campaigns scored hot/warm/cold; hot leads answered in <2 minutes.\n\nSOCIAL MEDIA\nWeekly content calendar drafted for approval; every comment/DM answered or escalated; social interest becomes a tracked lead.\n\n90-DAY ROLLOUT\nDays 1-7: CRM + 3 workflows in shadow mode, then live. Month 1: add social engine. Month 2: add lead generation. Month 3: review numbers, add one workflow, re-plan.\n\nYOURS TO KEEP\nThis plan is free and portable: build it yourself in any CRM, hand it to another provider, or have us build & run it (Own It $149/mo DIY · Grow $749/mo done-with-you · Scale $1,499/mo done-for-you; setup $990-$2,990, waived on annual). Your data exports anytime. No lock-in.\nEcosystem: built to work with Meta, Google Gemini/Google Ads, OpenAI and Muse.`;
  $("planOut").textContent = planText;
  $("downloadPlan").disabled = false; $("copyPlan").disabled = false;
  $("planMsg").textContent = "Plan ready — download it, it's yours.";
  S.leads.unshift({ id: ++S.seq, name: `${type} (plan lead)`, phone: "", need: `Free Growth Plan — ${goal}`, value: 0, status: "New" });
  log("growth", `Free portable Growth Plan generated for a ${type} — lead captured (goal: ${goal}). They can take it anywhere.`);
  render();
});
$("downloadPlan").addEventListener("click", () => { if (planText) download("growth-plan.md", planText, "text/markdown"); });
$("copyPlan").addEventListener("click", async () => { if (planText) { try { await navigator.clipboard.writeText(planText); $("planMsg").textContent = "Copied — paste it anywhere."; } catch { $("planMsg").textContent = "Copy blocked by browser — use Download instead."; } } });
$("exportData").addEventListener("click", () => { download("aicrm-export.json", JSON.stringify(S, null, 2), "application/json"); log("ceo", "Full data export downloaded by owner — portable, no lock-in."); render(); });

// Forms
$("leadForm").addEventListener("submit", (e) => {
  e.preventDefault(); const f = new FormData(e.target);
  S.leads.unshift({ id: ++S.seq, name: f.get("name"), phone: f.get("phone"), need: f.get("need"), value: Number(f.get("value") || 0), status: "New" });
  log("support", `New lead added: ${f.get("name")} — ${f.get("need")}. Sales Agent notified.`);
  e.target.reset(); render();
});
$("taskForm").addEventListener("submit", (e) => {
  e.preventDefault(); const f = new FormData(e.target);
  S.tasks.unshift({ id: ++S.seq, title: f.get("title"), assignee: f.get("assignee"), done: false });
  log("ops", `Task created and assigned: ${f.get("title")}.`); e.target.reset(); render();
});

// Delegated actions
document.addEventListener("click", (e) => {
  const el = e.target.closest("button"); if (!el) return;
  const d = el.dataset;
  if (d.contact) { const l = S.leads.find((x) => x.id == d.contact); if (l) { l.status = "Contacted"; log("sales", `Lead ${l.name} marked contacted.`); } }
  if (d.advance) { const deal = S.deals.find((x) => x.id == d.advance); if (deal) { deal.stage = STAGES[Math.min(STAGES.indexOf(deal.stage) + 1, 3)]; log("ops", `Deal moved: ${deal.title} → ${deal.stage}.`); if (deal.stage === "Won") { S.approvals.push({ id: ++S.seq, agent: "finance", text: `Send invoice for won job “${deal.title}” (${money(deal.value)})?`, value: deal.value }); log("finance", `Won job queued for invoice approval: ${deal.title}.`); } } }
  if (d.agent) { S.agentsOn[d.agent] = !S.agentsOn[d.agent]; log("ceo", `${agentName(d.agent)} ${S.agentsOn[d.agent] ? "activated — working 24/7" : "paused by owner"}.`); }
  if (d.wftoggle) { S.workflowsOn[d.wftoggle] = !S.workflowsOn[d.wftoggle]; const w = WORKFLOWS.find((x) => x.id === d.wftoggle); log(w.agent, `Workflow ${w.name} turned ${S.workflowsOn[d.wftoggle] ? "ON" : "OFF"}.`); }
  if (d.wfrun) { runWorkflow(WORKFLOWS.find((x) => x.id === d.wfrun)); }
  if (d.task) { const t = S.tasks.find((x) => x.id == d.task); if (t) { t.done = true; S.tasksDone++; log(t.assignee === "human" ? "ceo" : t.assignee, `Task done: ${t.title}`); } }
  if (d.approve) { const a = S.approvals.find((x) => x.id == d.approve); S.approvals = S.approvals.filter((x) => x.id != d.approve); if (a) log(a.agent, `Approved by owner and actioned: ${a.text}`); }
  if (d.reject) { const a = S.approvals.find((x) => x.id == d.reject); S.approvals = S.approvals.filter((x) => x.id != d.reject); if (a) log(a.agent, `Rejected by owner — agent stood down: ${a.text}`); }
  render();
});

// Round-the-clock ticker: while this page is open, agents run a light cycle every 60s.
setInterval(() => { $("clock").textContent = "Agents on duty · " + new Date().toLocaleTimeString(); }, 1000);
setInterval(() => { if (!S.paused) { log("ceo", "Hourly check: inboxes, calendar and overdue invoices scanned — nothing needs a human."); render(); } }, 60000);

render();
