'use client';

import React, { useState } from 'react';
import useSWR from 'swr';
import {
  Plus,
  Megaphone,
  Mail,
  MessageSquare,
  Trash2,
  Play,
  Pause,
  Activity,
  ChevronDown,
  ChevronRight,
  UserPlus,
  ListChecks,
} from 'lucide-react';

/**
 * Campaign manager + execution-log surface (parity gap A4 — "why did nothing
 * happen?").
 *
 * Contract note: the Prisma shape is the contract. Campaign has
 * `status: DRAFT | ACTIVE | PAUSED` and steps have
 * `type | content | delayHours | orderIndex`. Earlier versions of this file
 * asked for `name/order/channel/subject/body` and sent lowercase
 * `active`/`paused`, so every step row rendered blank and Activate wrote a
 * status the scheduler (`campaign.status === "ACTIVE"`) never matched. The UI
 * now speaks the schema.
 */

interface CampaignStep {
  id: string;
  type: string;
  content: string | null;
  delayHours: number;
  orderIndex: number;
}

interface Campaign {
  id: string;
  name: string;
  status: string;
  steps: CampaignStep[];
}

interface LeadOption {
  id: string;
  label: string;
  status: string;
}

interface ExecutionRow {
  id: string;
  status: string;
  error: string | null;
  executedAt: string | null;
  createdAt: string;
  step: { id: string; type: string; orderIndex: number; delayHours: number } | null;
  lead: {
    id: string;
    contact: { firstName: string; lastName: string | null; email: string | null };
  } | null;
}

interface DiagnosisReason {
  code: string;
  severity: 'blocker' | 'warning' | 'info' | 'ok';
  message: string;
  remedy?: string;
}

interface ExecutionsResponse {
  summary: {
    total: number;
    queued: number;
    processing: number;
    completed: number;
    failed: number;
    enrolledLeads: number;
  };
  reasons: DiagnosisReason[];
  executions: ExecutionRow[];
}

const fetcher = (url: string) => fetch(url).then((r) => r.json());

const STATUS_ACTIVE = 'ACTIVE';
const STATUS_PAUSED = 'PAUSED';

const statusChip = (status: string) => {
  const s = status.toUpperCase();
  if (s === STATUS_ACTIVE) return 'bg-green-100 text-green-700';
  if (s === STATUS_PAUSED) return 'bg-yellow-100 text-yellow-700';
  return 'bg-gray-100 text-gray-600';
};

const executionChip = (status: string) => {
  switch (status) {
    case 'completed':
      return 'bg-green-100 text-green-700';
    case 'failed':
      return 'bg-red-100 text-red-700';
    case 'processing':
      return 'bg-blue-100 text-blue-700';
    default:
      return 'bg-gray-100 text-gray-600';
  }
};

const severityStyle = (severity: DiagnosisReason['severity']) => {
  switch (severity) {
    case 'blocker':
      return 'border-red-200 bg-red-50 text-red-800';
    case 'warning':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'info':
      return 'border-blue-200 bg-blue-50 text-blue-800';
    default:
      return 'border-green-200 bg-green-50 text-green-800';
  }
};

export default function CampaignManager() {
  const { data, isLoading, mutate } = useSWR<{ campaigns: Campaign[] }>(
    '/api/campaigns',
    fetcher
  );
  const { data: leadsData } = useSWR<{ leads: LeadOption[] }>('/api/leads', fetcher);

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [stepType, setStepType] = useState('EMAIL');
  const [stepContent, setStepContent] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  const campaigns = data?.campaigns ?? [];
  const leads = leadsData?.leads ?? [];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const steps = stepContent.trim()
        ? [{ type: stepType, content: stepContent.trim(), delayHours: 0 }]
        : [];
      await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, status: 'DRAFT', steps }),
      });
      setName('');
      setStepContent('');
      setShowForm(false);
      mutate();
    } catch (err) {
      console.error('Failed to create campaign', err);
    }
  };

  const handleToggleStatus = async (campaign: Campaign) => {
    // Schema/scheduler expect uppercase DRAFT | ACTIVE | PAUSED. Lowercase here
    // used to write a status the hourly scheduler never drained.
    const next = campaign.status === STATUS_ACTIVE ? STATUS_PAUSED : STATUS_ACTIVE;
    try {
      await fetch(`/api/campaigns/${campaign.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: next }),
      });
      mutate();
    } catch (err) {
      console.error('Failed to update campaign', err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this campaign?')) return;
    try {
      await fetch(`/api/campaigns/${id}`, { method: 'DELETE' });
      mutate();
    } catch (err) {
      console.error('Failed to delete campaign', err);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
          <Megaphone className="w-5 h-5" /> Campaigns
        </h2>
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-1 px-3 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700"
        >
          <Plus className="w-4 h-4" /> New Campaign
        </button>
      </div>

      {showForm && (
        <div className="bg-surface border border-gray-200 rounded-xl p-4">
          <form onSubmit={handleCreate} className="space-y-3">
            <input
              type="text"
              placeholder="Campaign name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              required
            />
            <div className="space-y-2">
              <p className="text-xs font-medium text-gray-500">Optional first step</p>
              <div className="flex gap-3">
                <select
                  value={stepType}
                  onChange={(e) => setStepType(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  title="Step type the scheduler will execute"
                >
                  <option value="EMAIL">Email</option>
                  <option value="SMS">SMS</option>
                  <option value="TASK">Task (human to-do)</option>
                </select>
                <input
                  type="text"
                  placeholder="Step content (message body)"
                  value={stepContent}
                  onChange={(e) => setStepContent(e.target.value)}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {isLoading ? (
        <div className="text-center text-gray-400 py-8">Loading campaigns...</div>
      ) : campaigns.length === 0 ? (
        <div className="bg-surface rounded-xl border border-gray-200 p-8 text-center text-gray-400">
          No campaigns yet. Create a drip campaign to nurture leads automatically.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {campaigns.map((campaign) => (
            <div
              key={campaign.id}
              className="bg-surface border border-gray-200 rounded-xl p-4"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-semibold text-gray-900">{campaign.name}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {campaign.steps.length} step{campaign.steps.length === 1 ? '' : 's'}
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs ${statusChip(campaign.status)}`}
                  title="Scheduler only drains campaigns with status ACTIVE"
                >
                  {campaign.status}
                </span>
              </div>

              <div className="mt-3 space-y-1">
                <p className="text-xs font-medium text-gray-500">Steps</p>
                {campaign.steps.length === 0 ? (
                  <p className="text-xs text-gray-400">
                    No steps yet. Add steps to define the drip sequence.
                  </p>
                ) : (
                  campaign.steps.map((step) => (
                    <div
                      key={step.id}
                      className="text-xs text-gray-600 flex items-center gap-1"
                    >
                      {step.type === 'SMS' ? (
                        <MessageSquare className="w-3 h-3" />
                      ) : step.type === 'TASK' ? (
                        <ListChecks className="w-3 h-3" />
                      ) : (
                        <Mail className="w-3 h-3" />
                      )}
                      <span className="truncate">
                        {step.orderIndex + 1}. {step.type}
                        {step.content ? ` — ${step.content}` : ''}
                      </span>
                      <span className="text-gray-400">(+{step.delayHours}h)</span>
                    </div>
                  ))
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  onClick={() => handleToggleStatus(campaign)}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs border border-gray-300 rounded-lg hover:bg-gray-50"
                  title={
                    campaign.status === STATUS_ACTIVE
                      ? 'Pause stops the scheduler from draining this campaign queue'
                      : 'Activate lets the hourly scheduler drain queued steps'
                  }
                >
                  {campaign.status === STATUS_ACTIVE ? (
                    <>
                      <Pause className="w-3 h-3" /> Pause
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3" /> Activate
                    </>
                  )}
                </button>
                <button
                  onClick={() => setExpanded(expanded === campaign.id ? null : campaign.id)}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs border border-gray-300 rounded-lg hover:bg-gray-50"
                  title="View execution log and why steps did or did not run"
                >
                  <Activity className="w-3 h-3" />
                  {expanded === campaign.id ? (
                    <ChevronDown className="w-3 h-3" />
                  ) : (
                    <ChevronRight className="w-3 h-3" />
                  )}
                  Activity
                </button>
                <button
                  onClick={() => handleDelete(campaign.id)}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs text-red-600 border border-red-200 rounded-lg hover:bg-red-50"
                >
                  <Trash2 className="w-3 h-3" /> Delete
                </button>
              </div>

              {expanded === campaign.id && (
                <CampaignActivity
                  campaignId={campaign.id}
                  leads={leads}
                  onEnrolled={() => mutate()}
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CampaignActivity({
  campaignId,
  leads,
  onEnrolled,
}: {
  campaignId: string;
  leads: LeadOption[];
  onEnrolled: () => void;
}) {
  const { data, isLoading, mutate } = useSWR<ExecutionsResponse>(
    `/api/campaigns/${campaignId}/executions?limit=25`,
    fetcher
  );
  const [enrollLeadId, setEnrollLeadId] = useState('');
  const [enrollBusy, setEnrollBusy] = useState(false);
  const [enrollNote, setEnrollNote] = useState<string | null>(null);

  const handleEnroll = async () => {
    if (!enrollLeadId) return;
    setEnrollBusy(true);
    setEnrollNote(null);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/enroll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId: enrollLeadId }),
      });
      const body = await res.json();
      if (!res.ok) {
        setEnrollNote(body.error || 'Enroll failed');
      } else {
        setEnrollNote(body.message || 'Enrolled');
        setEnrollLeadId('');
        mutate();
        onEnrolled();
      }
    } catch {
      setEnrollNote('Enroll failed');
    } finally {
      setEnrollBusy(false);
    }
  };

  return (
    <div className="mt-4 border-t border-gray-100 pt-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <UserPlus className="w-4 h-4 text-gray-500" />
        <select
          value={enrollLeadId}
          onChange={(e) => setEnrollLeadId(e.target.value)}
          className="px-2 py-1.5 border border-gray-300 rounded-lg text-xs min-w-[12rem]"
          title="Lead to enqueue onto every step of this campaign"
        >
          <option value="">Select a lead…</option>
          {leads.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
        <button
          onClick={handleEnroll}
          disabled={!enrollLeadId || enrollBusy}
          className="px-3 py-1.5 text-xs bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          title={
            enrollLeadId
              ? 'Create queued execution rows for each step'
              : 'Pick a lead first — enrollment writes the queue the scheduler drains'
          }
        >
          {enrollBusy ? 'Enrolling…' : 'Enroll lead'}
        </button>
        {enrollNote && <span className="text-xs text-gray-600">{enrollNote}</span>}
      </div>

      {isLoading ? (
        <p className="text-xs text-gray-400">Loading execution log…</p>
      ) : !data ? (
        <p className="text-xs text-gray-400">Could not load execution log.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 text-xs text-gray-600">
            <span className="px-2 py-0.5 rounded-full bg-gray-100">
              {data.summary.enrolledLeads} lead{data.summary.enrolledLeads === 1 ? '' : 's'} enrolled
            </span>
            <span className="px-2 py-0.5 rounded-full bg-gray-100">{data.summary.queued} queued</span>
            <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-700">
              {data.summary.completed} completed
            </span>
            <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700">
              {data.summary.failed} failed
            </span>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-gray-500">Why did nothing happen?</p>
            {data.reasons.map((r) => (
              <div
                key={r.code}
                className={`border rounded-lg px-3 py-2 text-xs ${severityStyle(r.severity)}`}
              >
                <p>{r.message}</p>
                {r.remedy && <p className="mt-1 opacity-80">Next: {r.remedy}</p>}
              </div>
            ))}
          </div>

          {data.executions.length === 0 ? (
            <p className="text-xs text-gray-400">No execution rows yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-gray-500 border-b border-gray-100">
                    <th className="py-1.5 pr-2">Lead</th>
                    <th className="py-1.5 pr-2">Step</th>
                    <th className="py-1.5 pr-2">Status</th>
                    <th className="py-1.5 pr-2">Detail</th>
                    <th className="py-1.5">When</th>
                  </tr>
                </thead>
                <tbody>
                  {data.executions.map((row) => {
                    const name = row.lead
                      ? `${row.lead.contact.firstName} ${row.lead.contact.lastName ?? ''}`.trim()
                      : row.id;
                    return (
                      <tr key={row.id} className="border-b border-gray-50">
                        <td className="py-1.5 pr-2 text-gray-800">{name}</td>
                        <td className="py-1.5 pr-2 text-gray-600">
                          {row.step ? `${row.step.orderIndex + 1}. ${row.step.type}` : '—'}
                        </td>
                        <td className="py-1.5 pr-2">
                          <span
                            className={`px-1.5 py-0.5 rounded-full ${executionChip(row.status)}`}
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="py-1.5 pr-2 text-gray-600">
                          {row.error || (row.status === 'completed' ? 'ok' : '—')}
                        </td>
                        <td className="py-1.5 text-gray-500">
                          {row.executedAt
                            ? new Date(row.executedAt).toLocaleString()
                            : `queued ${new Date(row.createdAt).toLocaleString()}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
