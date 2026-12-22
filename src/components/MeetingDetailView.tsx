import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Trash2,
  UserPen,
  X,
} from 'lucide-react';
import type { MeetingRecord, TaskRecord } from '../types';
import { analyzeTranscript } from '../lib/api';
import { createId, formatShortDate, isTaskOverdue } from '../lib/storage';
import { exportMeetingReportPdf, exportTasksToCsv } from '../lib/exports';
import { ConfirmDialog } from './ConfirmDialog';

interface MeetingDetailViewProps {
  meeting: MeetingRecord;
  tasks: TaskRecord[];
  onBack: () => void;
  onUpdateMeeting: (meeting: MeetingRecord) => void;
  onReplaceMeetingTasks: (meetingId: string, newTasks: TaskRecord[]) => void;
  onUpdateTask: (task: TaskRecord) => void;
  onDeleteMeeting: (meetingId: string) => void;
  onOpenFollowUp: (meetingId: string) => void;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

export function MeetingDetailView({
  meeting,
  tasks,
  onBack,
  onUpdateMeeting,
  onReplaceMeetingTasks,
  onUpdateTask,
  onDeleteMeeting,
  onOpenFollowUp,
  onNotify,
}: MeetingDetailViewProps) {
  const [activeTab, setActiveTab] = useState<'report' | 'tasks' | 'speakers' | 'transcript'>(
    meeting.report ? 'report' : 'transcript',
  );
  const [editableTranscript, setEditableTranscript] = useState(meeting.transcript);
  const [isReanalyzing, setIsReanalyzing] = useState(false);
  const [reanalyzeError, setReanalyzeError] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [speakerDrafts, setSpeakerDrafts] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    meeting.report?.speakers.forEach((s) => {
      map[s.label] = meeting.speakerMap[s.label] || s.displayName || s.label;
    });
    return map;
  });

  const handleSaveTranscriptOnly = () => {
    onUpdateMeeting({
      ...meeting,
      transcript: editableTranscript,
      updatedAt: new Date().toISOString(),
    });
    onNotify('success', 'Transcript updated', 'Saved to local browser storage.');
  };

  const handleRunAnalysis = async () => {
    setReanalyzeError('');
    if (editableTranscript.trim().length < 10) {
      setReanalyzeError('Transcript must be at least 10 characters long.');
      return;
    }

    setIsReanalyzing(true);
    try {
      const { report, actionItems } = await analyzeTranscript({
        title: meeting.title,
        date: meeting.date,
        language: meeting.language,
        participants: meeting.participants,
        transcript: editableTranscript.trim(),
      });

      const now = new Date().toISOString();
      const updatedMeeting: MeetingRecord = {
        ...meeting,
        transcript: editableTranscript.trim(),
        report,
        updatedAt: now,
      };
      onUpdateMeeting(updatedMeeting);

      const newTasks: TaskRecord[] = actionItems.map((item) => ({
        id: createId('tsk'),
        meetingId: meeting.id,
        meetingTitle: meeting.title,
        description: item.description,
        assignedTo: item.assignedTo?.trim() || 'Unassigned (Needs Review)',
        priority: item.priority,
        deadline: /^\d{4}-\d{2}-\d{2}$/.test(item.deadline) ? item.deadline : '',
        status: 'Pending',
        confidence: item.confidence,
        confirmationStatus:
          item.needsReview ||
          item.confidence === 'low' ||
          item.assignedTo.toLowerCase().includes('unassigned')
            ? 'needs_review'
            : 'confirmed',
        supportingSentence: item.supportingSentence,
        createdAt: now,
        updatedAt: now,
      }));
      onReplaceMeetingTasks(meeting.id, newTasks);

      const nextDrafts: Record<string, string> = {};
      report.speakers.forEach((s) => {
        nextDrafts[s.label] = s.displayName || s.label;
      });
      setSpeakerDrafts(nextDrafts);

      setActiveTab('report');
      onNotify(
        'success',
        'Structured report generated',
        `Extracted ${newTasks.length} action item(s) from the transcript.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Analysis failed.';
      setReanalyzeError(msg);
      onNotify('error', 'Analysis failed', msg);
    } finally {
      setIsReanalyzing(false);
    }
  };

  const handleSaveSpeakers = () => {
    if (!meeting.report) return;
    const nextSpeakerMap: Record<string, string> = { ...meeting.speakerMap };
    let updatedTranscript = editableTranscript;

    const updatedSpeakers = meeting.report.speakers.map((s) => {
      const nextName = (speakerDrafts[s.label] || s.displayName || s.label).trim();
      const prevName = meeting.speakerMap[s.label] || s.label;
      nextSpeakerMap[s.label] = nextName;
      if (nextName && nextName !== prevName && prevName.length >= 2) {
        const escaped = prevName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        updatedTranscript = updatedTranscript.replace(new RegExp(`^${escaped}:`, 'gm'), `${nextName}:`);
      }
      return { ...s, displayName: nextName };
    });

    setEditableTranscript(updatedTranscript);
    onUpdateMeeting({
      ...meeting,
      transcript: updatedTranscript,
      speakerMap: nextSpeakerMap,
      report: {
        ...meeting.report,
        speakers: updatedSpeakers,
      },
      updatedAt: new Date().toISOString(),
    });
    onNotify('success', 'Speaker labels updated', 'Applied across speaker notes and matching transcript lines.');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#5E5A6E] hover:text-[#6D28D9]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Meeting History
          </button>
          <h1 className="text-2xl font-bold tracking-tight text-[#171422]">{meeting.title}</h1>
          <p className="mt-1 text-xs text-[#5E5A6E]">
            {formatShortDate(meeting.date)} · {meeting.language} · {meeting.category}
            {meeting.isSample ? ' · Sample Demonstration Data' : ''}
            {meeting.report ? ` · Analyzed with ${meeting.report.modelUsed}` : ' · Not yet analyzed'}
          </p>
          {meeting.participants.length > 0 && (
            <p className="mt-1 text-xs text-[#8A8599]">
              Participants: {meeting.participants.join(', ')}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportMeetingReportPdf(meeting, tasks)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E5F0] bg-white px-3.5 py-2 text-xs font-medium text-[#171422] hover:bg-[#F1EFF6] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => exportTasksToCsv(tasks, `${meeting.title}_tasks`)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E5F0] bg-white px-3.5 py-2 text-xs font-medium text-[#171422] hover:bg-[#F1EFF6] whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => onOpenFollowUp(meeting.id)}
            className="rounded-lg bg-[#6D28D9] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#5B21B6] whitespace-nowrap"
          >
            Draft Follow-Up
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="rounded-lg border border-[#E8E5F0] bg-white p-2 text-[#5E5A6E] hover:border-[#DC2626]/30 hover:bg-[#FEF2F2] hover:text-[#DC2626]"
            aria-label="Delete meeting"
            title="Delete meeting"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="inline-flex flex-wrap rounded-lg bg-[#F1EFF6] p-1">
        {[
          { id: 'report' as const, label: 'Structured Report' },
          { id: 'tasks' as const, label: `Action Items (${tasks.length})` },
          { id: 'speakers' as const, label: 'Speakers' },
          { id: 'transcript' as const, label: 'Transcript' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-white text-[#171422] shadow-sm'
                : 'text-[#5E5A6E] hover:text-[#171422]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Report Tab */}
      {activeTab === 'report' && (
        <>
          {!meeting.report ? (
            <div className="rounded-xl border border-[#E8E5F0] bg-white p-8 text-center">
              <p className="text-sm font-medium text-[#171422]">
                This meeting has a saved transcript but no AI report yet.
              </p>
              <button
                type="button"
                onClick={handleRunAnalysis}
                disabled={isReanalyzing}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#6D28D9] px-4 py-2 text-sm font-medium text-white hover:bg-[#5B21B6] disabled:opacity-50"
              >
                {isReanalyzing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Generate Structured Report
              </button>
              {reanalyzeError && (
                <p className="mt-3 text-xs text-[#DC2626]">{reanalyzeError}</p>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {/* A. Five-Line Executive Summary */}
              <section className="rounded-xl border border-[#E8E5F0] bg-white p-6">
                <h2 className="text-base font-semibold text-[#171422]">
                  Five-Line Executive Summary
                </h2>
                <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#23202E]">
                  {meeting.report.executiveSummary.map((line, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="font-mono text-xs font-semibold text-[#6D28D9] pt-0.5 tabular-nums">
                        0{i + 1}
                      </span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ol>
              </section>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* B. Discussion Points */}
                <section className="rounded-xl border border-[#E8E5F0] bg-white p-6">
                  <h2 className="text-base font-semibold text-[#171422]">
                    Important Discussion Points
                  </h2>
                  {meeting.report.discussionPoints.length === 0 ? (
                    <p className="mt-3 text-sm text-[#8A8599]">None identified.</p>
                  ) : (
                    <ul className="mt-4 divide-y divide-[#E8E5F0]">
                      {meeting.report.discussionPoints.map((d, i) => (
                        <li key={i} className="py-3 first:pt-0 last:pb-0">
                          <p className="text-sm font-semibold text-[#171422]">{d.topic}</p>
                          <p className="mt-1 text-sm leading-relaxed text-[#5E5A6E]">{d.details}</p>
                          {d.uncertaintyNote && (
                            <p className="mt-1 text-xs font-medium text-[#D97706]">
                              Review note: {d.uncertaintyNote}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* C. Decisions vs Tentative Suggestions */}
                <section className="rounded-xl border border-[#E8E5F0] bg-white p-6">
                  <h2 className="text-base font-semibold text-[#171422]">
                    Final Decisions & Suggestions
                  </h2>
                  {meeting.report.finalDecisions.length === 0 ? (
                    <p className="mt-3 text-sm text-[#8A8599]">None explicitly recorded.</p>
                  ) : (
                    <ul className="mt-4 divide-y divide-[#E8E5F0]">
                      {meeting.report.finalDecisions.map((d, i) => (
                        <li key={i} className="py-3 first:pt-0 last:pb-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span
                              className={
                                d.status === 'finalized'
                                  ? 'font-semibold text-[#059669]'
                                  : 'font-semibold text-[#D97706]'
                              }
                            >
                              {d.status === 'finalized' ? 'Finalized decision' : 'Tentative suggestion'}
                            </span>
                            {d.needsReview && (
                              <span className="text-[#DC2626]">· Needs human review</span>
                            )}
                            {d.owner && <span className="text-[#5E5A6E]">· {d.owner}</span>}
                          </div>
                          <p className="mt-1 text-sm font-medium text-[#171422]">{d.decision}</p>
                          {d.supportingSentence && (
                            <p className="mt-1.5 text-xs italic text-[#5E5A6E]">
                              “{d.supportingSentence}”
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* D. Announcements */}
                <section className="rounded-xl border border-[#E8E5F0] bg-white p-6">
                  <h2 className="text-base font-semibold text-[#171422]">Important Announcements</h2>
                  {meeting.report.announcements.length === 0 ? (
                    <p className="mt-3 text-sm text-[#8A8599]">No announcements mentioned.</p>
                  ) : (
                    <ul className="mt-4 space-y-3">
                      {meeting.report.announcements.map((a, i) => (
                        <li key={i} className="border-b border-[#E8E5F0] pb-3 last:border-0 last:pb-0">
                          <p className="text-sm text-[#171422]">{a.announcement}</p>
                          {a.supportingSentence && (
                            <p className="mt-1 text-xs italic text-[#5E5A6E]">
                              “{a.supportingSentence}”
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* E. Follow-Up Requirements */}
                <section className="rounded-xl border border-[#E8E5F0] bg-white p-6">
                  <h2 className="text-base font-semibold text-[#171422]">Follow-Up Requirements</h2>
                  {meeting.report.followUpRequirements.length === 0 ? (
                    <p className="mt-3 text-sm text-[#8A8599]">No additional follow-ups listed.</p>
                  ) : (
                    <ul className="mt-4 space-y-3">
                      {meeting.report.followUpRequirements.map((f, i) => (
                        <li key={i} className="border-b border-[#E8E5F0] pb-3 last:border-0 last:pb-0">
                          <p className="text-sm text-[#171422]">{f.requirement}</p>
                          <p className="mt-0.5 text-xs text-[#5E5A6E]">
                            {f.owner || 'Owner not specified'}
                            {f.needsReview ? ' · Needs review' : ''}
                          </p>
                          {f.supportingSentence && (
                            <p className="mt-1 text-xs italic text-[#8A8599]">
                              “{f.supportingSentence}”
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* H. Important Dates */}
                <section className="rounded-xl border border-[#E8E5F0] bg-white p-6">
                  <h2 className="text-base font-semibold text-[#171422]">
                    Important Dates & Deadlines
                  </h2>
                  {meeting.report.importantDates.length === 0 ? (
                    <p className="mt-3 text-sm text-[#8A8599]">No explicit dates mentioned.</p>
                  ) : (
                    <ul className="mt-4 space-y-3">
                      {meeting.report.importantDates.map((d, i) => (
                        <li key={i} className="border-b border-[#E8E5F0] pb-3 last:border-0 last:pb-0">
                          <p className="font-mono text-xs font-semibold text-[#6D28D9]">{d.dateText}</p>
                          <p className="mt-0.5 text-sm text-[#171422]">{d.context}</p>
                          {d.supportingSentence && (
                            <p className="mt-1 text-xs italic text-[#8A8599]">
                              “{d.supportingSentence}”
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* I. Unresolved Questions */}
                <section className="rounded-xl border border-[#E8E5F0] bg-white p-6">
                  <h2 className="text-base font-semibold text-[#171422]">Unresolved Questions</h2>
                  {meeting.report.unresolvedQuestions.length === 0 ? (
                    <p className="mt-3 text-sm text-[#8A8599]">No unresolved questions flagged.</p>
                  ) : (
                    <ul className="mt-4 space-y-3">
                      {meeting.report.unresolvedQuestions.map((q, i) => (
                        <li key={i} className="border-b border-[#E8E5F0] pb-3 last:border-0 last:pb-0">
                          <p className="text-sm font-medium text-[#171422]">{q.question}</p>
                          {q.context && <p className="mt-0.5 text-xs text-[#5E5A6E]">{q.context}</p>}
                          {q.supportingSentence && (
                            <p className="mt-1 text-xs italic text-[#8A8599]">
                              “{q.supportingSentence}”
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          )}
        </>
      )}

      {/* Action Items Tab */}
      {activeTab === 'tasks' && (
        <section className="rounded-xl border border-[#E8E5F0] bg-white p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#171422]">Associated Action Items</h2>
            <p className="text-xs text-[#5E5A6E]">
              Review AI-extracted tasks and confirm or reject uncertain assignments.
            </p>
          </div>
          {tasks.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#8A8599]">
              No action items linked to this meeting yet.
            </p>
          ) : (
            <ul className="divide-y divide-[#E8E5F0]">
              {tasks.map((t) => {
                const overdue = isTaskOverdue(t);
                return (
                  <li key={t.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-semibold ${
                            t.status === 'Completed'
                              ? 'line-through text-[#8A8599]'
                              : t.confirmationStatus === 'rejected'
                                ? 'line-through text-[#B91C1C]'
                                : 'text-[#171422]'
                          }`}
                        >
                          {t.description}
                        </p>
                        <p className="mt-1 text-xs text-[#5E5A6E]">
                          Owner: {t.assignedTo} · {t.priority} priority · Deadline:{' '}
                          {t.deadline ? formatShortDate(t.deadline) : 'Not set'}
                          {overdue ? ' (Overdue)' : ''} · Confidence: {t.confidence} ·{' '}
                          {t.confirmationStatus === 'needs_review'
                            ? 'Needs Review'
                            : t.confirmationStatus === 'rejected'
                              ? 'Rejected'
                              : t.confirmationStatus === 'confirmed'
                                ? 'Confirmed'
                                : 'Manual'}
                        </p>
                        {t.supportingSentence && (
                          <p className="mt-1.5 text-xs italic text-[#8A8599]">
                            Evidence: “{t.supportingSentence}”
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {t.confirmationStatus === 'needs_review' && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateTask({
                                  ...t,
                                  confirmationStatus: 'confirmed',
                                  updatedAt: new Date().toISOString(),
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-[#059669]/40 px-2.5 py-1 text-xs font-medium text-[#059669] hover:bg-[#ECFDF5]"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateTask({
                                  ...t,
                                  confirmationStatus: 'rejected',
                                  updatedAt: new Date().toISOString(),
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-[#DC2626]/40 px-2.5 py-1 text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2]"
                            >
                              <X className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </>
                        )}
                        {t.confirmationStatus !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateTask({
                                ...t,
                                status: t.status === 'Completed' ? 'Pending' : 'Completed',
                                updatedAt: new Date().toISOString(),
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-[#E8E5F0] px-2.5 py-1 text-xs font-medium text-[#171422] hover:bg-[#F7F6FA]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {t.status === 'Completed' ? 'Reopen' : 'Mark Done'}
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Speakers Tab */}
      {activeTab === 'speakers' && (
        <section className="rounded-xl border border-[#E8E5F0] bg-white p-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#171422]">
                Speaker Identification & Label Correction
              </h2>
              <p className="text-xs text-[#5E5A6E]">
                Automated speaker labels may be uncertain. Rename neutral labels below to update
                matching transcript lines.
              </p>
            </div>
            {meeting.report && meeting.report.speakers.length > 0 && (
              <button
                type="button"
                onClick={handleSaveSpeakers}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#6D28D9] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#5B21B6] whitespace-nowrap"
              >
                <UserPen className="h-3.5 w-3.5" />
                Apply Speaker Names
              </button>
            )}
          </div>

          {!meeting.report || meeting.report.speakers.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#8A8599]">
              Run structured analysis to detect speaker labels from the transcript.
            </p>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              {meeting.report.speakers.map((s) => (
                <div key={s.id} className="rounded-lg border border-[#E8E5F0] bg-[#F7F6FA] p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-medium text-[#5E5A6E]">{s.label}</span>
                    <span className="text-[#8A8599]">Confidence: {s.confidence}</span>
                  </div>
                  <input
                    type="text"
                    value={speakerDrafts[s.label] ?? s.displayName}
                    onChange={(e) =>
                      setSpeakerDrafts((prev) => ({ ...prev, [s.label]: e.target.value }))
                    }
                    className="mt-2 w-full rounded-lg border border-[#E8E5F0] bg-white px-3 py-2 text-sm text-[#171422] focus:border-[#6D28D9] focus:outline-none"
                    placeholder="Assign real name or keep neutral label"
                  />
                  {s.note && <p className="mt-1.5 text-xs text-[#5E5A6E]">{s.note}</p>}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Transcript Tab */}
      {activeTab === 'transcript' && (
        <section className="rounded-xl border border-[#E8E5F0] bg-white p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#171422]">Editable Meeting Transcript</h2>
              <p className="text-xs text-[#5E5A6E]">
                Edit wording or speaker names and re-run analysis whenever needed.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveTranscriptOnly}
                className="rounded-lg border border-[#E8E5F0] px-3.5 py-2 text-xs font-medium text-[#171422] hover:bg-[#F7F6FA] whitespace-nowrap"
              >
                Save Edits
              </button>
              <button
                type="button"
                onClick={handleRunAnalysis}
                disabled={isReanalyzing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#6D28D9] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#5B21B6] disabled:opacity-50 whitespace-nowrap"
              >
                {isReanalyzing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                {meeting.report ? 'Re-Analyze' : 'Analyze Transcript'}
              </button>
            </div>
          </div>

          {reanalyzeError && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{reanalyzeError}</span>
            </div>
          )}

          <textarea
            rows={16}
            value={editableTranscript}
            onChange={(e) => setEditableTranscript(e.target.value)}
            className="mt-4 w-full rounded-lg border border-[#E8E5F0] bg-white p-4 text-sm leading-relaxed text-[#171422] focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15"
          />
        </section>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete this meeting?"
        description={`Deleting "${meeting.title}" will also remove ${tasks.length} linked task(s) from local browser storage. This action cannot be undone.`}
        confirmLabel="Delete Meeting"
        destructive
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          onDeleteMeeting(meeting.id);
        }}
      />
    </div>
  );
}
