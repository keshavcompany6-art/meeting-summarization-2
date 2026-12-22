import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Copy,
  GitCompare,
  Lightbulb,
  Loader2,
  Mail,
  Search,
  Sparkles,
} from 'lucide-react';
import type {
  ComparisonResult,
  FollowUpResult,
  InsightsResult,
  MeetingRecord,
  SearchResult,
  TaskRecord,
} from '../types';
import {
  generateFollowUpDraft,
  runAiMeetingSearch,
  runCrossMeetingInsights,
  runMeetingComparison,
} from '../lib/api';
import { formatShortDate, isTaskOverdue } from '../lib/storage';

interface AiToolsViewProps {
  meetings: MeetingRecord[];
  tasks: TaskRecord[];
  initialTab?: 'search' | 'compare' | 'followup' | 'insights';
  initialMeetingId?: string | null;
  onOpenMeeting: (meetingId: string) => void;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

export function AiToolsView({
  meetings,
  tasks,
  initialTab = 'search',
  initialMeetingId = null,
  onOpenMeeting,
  onNotify,
}: AiToolsViewProps) {
  const [tab, setTab] = useState<'search' | 'compare' | 'followup' | 'insights'>(initialTab);

  // Search state
  const [question, setQuestion] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);

  // Compare state
  const [meetingAId, setMeetingAId] = useState(meetings[0]?.id || '');
  const [meetingBId, setMeetingBId] = useState(meetings[1]?.id || meetings[0]?.id || '');
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState('');
  const [compareResult, setCompareResult] = useState<ComparisonResult | null>(null);

  // Follow-up state
  const [followMeetingId, setFollowMeetingId] = useState(initialMeetingId || meetings[0]?.id || '');
  const [followFormat, setFollowFormat] = useState<'email' | 'whatsapp' | 'slack'>('email');
  const [followTone, setFollowTone] = useState<'formal' | 'concise' | 'friendly'>('concise');
  const [followLoading, setFollowLoading] = useState(false);
  const [followError, setFollowError] = useState('');
  const [followResult, setFollowResult] = useState<FollowUpResult | null>(null);

  // Insights state
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState('');
  const [insightsResult, setInsightsResult] = useState<InsightsResult | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialMeetingId) {
      setFollowMeetingId(initialMeetingId);
    }
  }, [initialMeetingId]);

  const taskStats = useMemo(() => {
    const active = tasks.filter((t) => t.confirmationStatus !== 'rejected');
    const completed = active.filter((t) => t.status === 'Completed').length;
    const overdue = active.filter((t) => isTaskOverdue(t)).length;
    return {
      total: active.length,
      completed,
      pending: active.length - completed,
      overdue,
    };
  }, [tasks]);

  const handleSearch = async () => {
    setSearchError('');
    if (!question.trim() || meetings.length === 0) return;
    setSearchLoading(true);
    try {
      const res = await runAiMeetingSearch(question.trim(), meetings);
      setSearchResult(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Search failed.';
      setSearchError(msg);
      onNotify('error', 'AI search failed', msg);
    } finally {
      setSearchLoading(false);
    }
  };

  const handleCompare = async () => {
    setCompareError('');
    const a = meetings.find((m) => m.id === meetingAId);
    const b = meetings.find((m) => m.id === meetingBId);
    if (!a || !b) {
      setCompareError('Select two meetings to compare.');
      return;
    }
    if (a.id === b.id) {
      setCompareError('Choose two different meetings for comparison.');
      return;
    }

    setCompareLoading(true);
    try {
      const res = await runMeetingComparison(
        a,
        tasks.filter((t) => t.meetingId === a.id),
        b,
        tasks.filter((t) => t.meetingId === b.id),
      );
      setCompareResult(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Comparison failed.';
      setCompareError(msg);
      onNotify('error', 'Comparison failed', msg);
    } finally {
      setCompareLoading(false);
    }
  };

  const handleFollowUp = async () => {
    setFollowError('');
    const m = meetings.find((item) => item.id === followMeetingId);
    if (!m) {
      setFollowError('Select a meeting first.');
      return;
    }
    setFollowLoading(true);
    try {
      const res = await generateFollowUpDraft({
        meeting: m,
        tasks: tasks.filter((t) => t.meetingId === m.id),
        format: followFormat,
        tone: followTone,
      });
      setFollowResult(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Draft generation failed.';
      setFollowError(msg);
      onNotify('error', 'Follow-up draft failed', msg);
    } finally {
      setFollowLoading(false);
    }
  };

  const handleInsights = async () => {
    setInsightsError('');
    if (meetings.length === 0) return;
    setInsightsLoading(true);
    try {
      const res = await runCrossMeetingInsights(meetings, taskStats);
      setInsightsResult(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Insights analysis failed.';
      setInsightsError(msg);
      onNotify('error', 'Insights generation failed', msg);
    } finally {
      setInsightsLoading(false);
    }
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify('success', 'Copied to clipboard');
    } catch {
      onNotify('error', 'Could not copy text', 'Please select and copy manually.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#171422]">AI Intelligence Tools</h1>
        <p className="mt-1 text-sm text-[#5E5A6E]">
          Search across meetings, compare decisions, draft follow-ups, and uncover recurring themes.
        </p>
      </div>

      {/* Tool Tabs */}
      <div className="inline-flex flex-wrap rounded-lg bg-[#F1EFF6] p-1">
        {[
          { id: 'search' as const, label: 'AI Meeting Search', icon: Search },
          { id: 'compare' as const, label: 'Meeting Comparison', icon: GitCompare },
          { id: 'followup' as const, label: 'Follow-Up Assistant', icon: Mail },
          { id: 'insights' as const, label: 'Recurring Insights', icon: Lightbulb },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white text-[#171422] shadow-sm'
                  : 'text-[#5E5A6E] hover:text-[#171422]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {meetings.length === 0 && (
        <div className="rounded-xl border border-[#E8E5F0] bg-white p-8 text-center">
          <p className="text-sm font-medium text-[#171422]">No saved meetings to analyze yet.</p>
          <p className="mt-1 text-xs text-[#5E5A6E]">
            Create a meeting or load a sample transcript first to unlock AI search, comparison,
            follow-up drafts, and cross-meeting insights.
          </p>
        </div>
      )}

      {/* Search Tab */}
      {tab === 'search' && meetings.length > 0 && (
        <section className="rounded-xl border border-[#E8E5F0] bg-white p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-[#171422]">
              Ask questions across your saved meetings
            </h2>
            <p className="mt-0.5 text-xs text-[#5E5A6E]">
              Answers are grounded exclusively in your saved transcripts and reports with citations.
            </p>
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder="e.g., What decisions were finalized about audio formats or reminders?"
              className="flex-1 rounded-lg border border-[#E8E5F0] px-3.5 py-2.5 text-sm focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15"
            />
            <button
              type="button"
              onClick={handleSearch}
              disabled={searchLoading || !question.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#6D28D9] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#5B21B6] disabled:opacity-50 whitespace-nowrap"
            >
              {searchLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Search Meetings
            </button>
          </div>

          {searchError && (
            <div className="flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{searchError}</span>
            </div>
          )}

          {searchResult && (
            <div className="space-y-4 border-t border-[#E8E5F0] pt-5">
              <div>
                <h3 className="text-xs font-semibold text-[#6D28D9]">Answer</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#171422]">{searchResult.answer}</p>
                {searchResult.caveat && (
                  <p className="mt-2 text-xs text-[#D97706]">{searchResult.caveat}</p>
                )}
              </div>

              {searchResult.citations.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-[#5E5A6E]">Supporting Citations</h3>
                  <ul className="mt-2 space-y-2.5">
                    {searchResult.citations.map((c, idx) => (
                      <li key={idx} className="rounded-lg border border-[#E8E5F0] bg-[#F7F6FA] p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenMeeting(c.meetingId)}
                            className="text-xs font-semibold text-[#6D28D9] hover:underline"
                          >
                            {c.meetingTitle}
                          </button>
                          <span className="font-mono text-xs text-[#8A8599]">
                            {formatShortDate(c.date)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs italic text-[#5E5A6E]">“{c.excerpt}”</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Comparison Tab */}
      {tab === 'compare' && meetings.length > 0 && (
        <section className="rounded-xl border border-[#E8E5F0] bg-white p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-[#171422]">Compare Two Meetings</h2>
            <p className="mt-0.5 text-xs text-[#5E5A6E]">
              Track decision shifts, carried-over tasks, and persistent unresolved questions.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#5E5A6E]">Meeting A</label>
              <select
                value={meetingAId}
                onChange={(e) => setMeetingAId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E8E5F0] bg-white px-3 py-2 text-sm focus:border-[#6D28D9] focus:outline-none"
              >
                {meetings.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} ({formatShortDate(m.date)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5E5A6E]">Meeting B</label>
              <select
                value={meetingBId}
                onChange={(e) => setMeetingBId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E8E5F0] bg-white px-3 py-2 text-sm focus:border-[#6D28D9] focus:outline-none"
              >
                {meetings.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} ({formatShortDate(m.date)})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCompare}
            disabled={compareLoading || meetings.length < 2}
            className="inline-flex items-center gap-2 rounded-lg bg-[#6D28D9] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#5B21B6] disabled:opacity-50"
          >
            {compareLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <GitCompare className="h-4 w-4" />
            )}
            Compare Selected Meetings
          </button>

          {meetings.length < 2 && (
            <p className="text-xs text-[#D97706]">
              Save at least two meetings to run a side-by-side comparison.
            </p>
          )}

          {compareError && (
            <div className="flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{compareError}</span>
            </div>
          )}

          {compareResult && (
            <div className="space-y-5 border-t border-[#E8E5F0] pt-5 text-sm">
              <p className="leading-relaxed text-[#171422]">{compareResult.overview}</p>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-[#E8E5F0] bg-[#F7F6FA] p-4">
                  <h3 className="text-xs font-semibold text-[#6D28D9]">Shared Themes</h3>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#171422]">
                    {compareResult.sharedThemes.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-lg border border-[#E8E5F0] bg-[#F7F6FA] p-4">
                  <h3 className="text-xs font-semibold text-[#059669]">New Commitments (Meeting B)</h3>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#171422]">
                    {compareResult.newCommitmentsInB.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {compareResult.decisionChanges.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-[#5E5A6E]">Decision Shifts</h3>
                  <div className="mt-2 divide-y divide-[#E8E5F0] rounded-lg border border-[#E8E5F0]">
                    {compareResult.decisionChanges.map((d, i) => (
                      <div key={i} className="p-3.5 text-xs">
                        <p className="font-semibold text-[#171422]">{d.topic}</p>
                        <p className="mt-1 text-[#5E5A6E]">A: {d.meetingAState}</p>
                        <p className="mt-0.5 text-[#5E5A6E]">B: {d.meetingBState}</p>
                        <p className="mt-1 text-[#6D28D9]">{d.note}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-[#E8E5F0] p-4">
                  <h3 className="text-xs font-semibold text-[#059669]">Resolved Items</h3>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#171422]">
                    {compareResult.resolvedItems.length === 0 ? (
                      <li className="list-none -ml-4 text-[#8A8599]">None noted</li>
                    ) : (
                      compareResult.resolvedItems.map((s, i) => <li key={i}>{s}</li>)
                    )}
                  </ul>
                </div>
                <div className="rounded-lg border border-[#E8E5F0] p-4">
                  <h3 className="text-xs font-semibold text-[#DC2626]">Persistent Unresolved</h3>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#171422]">
                    {compareResult.persistentUnresolved.length === 0 ? (
                      <li className="list-none -ml-4 text-[#8A8599]">None noted</li>
                    ) : (
                      compareResult.persistentUnresolved.map((s, i) => <li key={i}>{s}</li>)
                    )}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Follow-Up Assistant Tab */}
      {tab === 'followup' && meetings.length > 0 && (
        <section className="rounded-xl border border-[#E8E5F0] bg-white p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-[#171422]">Follow-Up Message Assistant</h2>
            <p className="mt-0.5 text-xs text-[#5E5A6E]">
              Generate a ready-to-send recap strictly from confirmed decisions and tasks (never
              sends emails automatically).
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#5E5A6E]">Meeting</label>
              <select
                value={followMeetingId}
                onChange={(e) => setFollowMeetingId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E8E5F0] bg-white px-3 py-2 text-sm focus:border-[#6D28D9] focus:outline-none"
              >
                {meetings.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5E5A6E]">Format</label>
              <select
                value={followFormat}
                onChange={(e) => setFollowFormat(e.target.value as 'email' | 'whatsapp' | 'slack')}
                className="mt-1 w-full rounded-lg border border-[#E8E5F0] bg-white px-3 py-2 text-sm focus:border-[#6D28D9] focus:outline-none"
              >
                <option value="email">Email</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="slack">Slack / Chat</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5E5A6E]">Tone</label>
              <select
                value={followTone}
                onChange={(e) => setFollowTone(e.target.value as 'formal' | 'concise' | 'friendly')}
                className="mt-1 w-full rounded-lg border border-[#E8E5F0] bg-white px-3 py-2 text-sm focus:border-[#6D28D9] focus:outline-none"
              >
                <option value="concise">Concise</option>
                <option value="formal">Formal</option>
                <option value="friendly">Friendly</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={handleFollowUp}
            disabled={followLoading}
            className="inline-flex items-center gap-2 rounded-lg bg-[#6D28D9] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#5B21B6] disabled:opacity-50"
          >
            {followLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Mail className="h-4 w-4" />
            )}
            Generate Follow-Up Draft
          </button>

          {followError && (
            <div className="flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{followError}</span>
            </div>
          )}

          {followResult && (
            <div className="space-y-3 rounded-lg border border-[#E8E5F0] bg-[#F7F6FA] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#171422]">{followResult.subject}</p>
                <button
                  type="button"
                  onClick={() => copyText(`${followResult.subject}\n\n${followResult.body}`)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E8E5F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#171422] hover:bg-[#F1EFF6]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </button>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-[#23202E]">
                {followResult.body}
              </pre>
              <p className="text-xs text-[#8A8599]">{followResult.disclaimer}</p>
            </div>
          )}
        </section>
      )}

      {/* Insights Tab */}
      {tab === 'insights' && meetings.length > 0 && (
        <section className="rounded-xl border border-[#E8E5F0] bg-white p-6 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#171422]">
                Cross-Meeting Themes & Unresolved Topics
              </h2>
              <p className="mt-0.5 text-xs text-[#5E5A6E]">
                Analyzes {meetings.length} saved meeting{meetings.length === 1 ? '' : 's'} and{' '}
                {taskStats.total} active task{taskStats.total === 1 ? '' : 's'}.
              </p>
            </div>
            <button
              type="button"
              onClick={handleInsights}
              disabled={insightsLoading}
              className="inline-flex items-center gap-2 rounded-lg bg-[#6D28D9] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#5B21B6] disabled:opacity-50 whitespace-nowrap"
            >
              {insightsLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Lightbulb className="h-4 w-4" />
              )}
              Analyze Patterns
            </button>
          </div>

          {insightsError && (
            <div className="flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{insightsError}</span>
            </div>
          )}

          {insightsResult && (
            <div className="space-y-5 border-t border-[#E8E5F0] pt-5">
              <p className="text-sm leading-relaxed text-[#171422]">{insightsResult.summary}</p>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-lg border border-[#E8E5F0] p-4">
                  <h3 className="text-xs font-semibold text-[#6D28D9]">Recurring Themes</h3>
                  <ul className="mt-3 space-y-3">
                    {insightsResult.recurringThemes.map((t, i) => (
                      <li key={i} className="border-b border-[#E8E5F0] pb-2.5 last:border-0 last:pb-0 text-xs">
                        <p className="font-semibold text-[#171422]">
                          {t.theme} · <span className="font-mono text-[#6D28D9]">{t.mentions}</span>
                        </p>
                        <p className="mt-0.5 text-[#5E5A6E]">{t.detail}</p>
                        <p className="mt-0.5 text-[#8A8599]">{t.meetingTitles.join(', ')}</p>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg border border-[#E8E5F0] p-4">
                  <h3 className="text-xs font-semibold text-[#DC2626]">Repeated Unresolved Topics</h3>
                  <ul className="mt-3 space-y-3">
                    {insightsResult.repeatedUnresolvedTopics.length === 0 ? (
                      <li className="text-xs text-[#8A8599]">None detected across saved records.</li>
                    ) : (
                      insightsResult.repeatedUnresolvedTopics.map((u, i) => (
                        <li key={i} className="border-b border-[#E8E5F0] pb-2.5 last:border-0 last:pb-0 text-xs">
                          <p className="font-semibold text-[#171422]">{u.topic}</p>
                          <p className="mt-0.5 text-[#5E5A6E]">{u.riskNote}</p>
                          <p className="mt-0.5 text-[#8A8599]">{u.meetingTitles.join(', ')}</p>
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              </div>

              {insightsResult.productivityObservations.length > 0 && (
                <div className="rounded-lg border border-[#E8E5F0] bg-[#F7F6FA] p-4">
                  <h3 className="text-xs font-semibold text-[#171422]">Productivity Observations</h3>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#5E5A6E]">
                    {insightsResult.productivityObservations.map((o, i) => (
                      <li key={i}>{o}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
