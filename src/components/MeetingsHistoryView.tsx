import { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  Pencil,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { MeetingCategory, MeetingLanguage, MeetingRecord, TaskRecord } from '../types';
import { formatShortDate } from '../lib/storage';
import { exportMeetingReportPdf } from '../lib/exports';
import { ConfirmDialog } from './ConfirmDialog';

interface MeetingsHistoryViewProps {
  meetings: MeetingRecord[];
  tasks: TaskRecord[];
  onOpenMeeting: (meetingId: string) => void;
  onUpdateMeeting: (meeting: MeetingRecord) => void;
  onDeleteMeeting: (meetingId: string) => void;
  onNavigateNew: () => void;
}

export function MeetingsHistoryView({
  meetings,
  tasks,
  onOpenMeeting,
  onUpdateMeeting,
  onDeleteMeeting,
  onNavigateNew,
}: MeetingsHistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [participantFilter, setParticipantFilter] = useState('all');
  const [languageFilter, setLanguageFilter] = useState('all');

  const [editing, setEditing] = useState<MeetingRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editLanguage, setEditLanguage] = useState<MeetingLanguage>('English');
  const [editCategory, setEditCategory] = useState<MeetingCategory>('General');
  const [editParticipants, setEditParticipants] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<MeetingRecord | null>(null);

  const allParticipants = useMemo(() => {
    const set = new Set<string>();
    meetings.forEach((m) => m.participants.forEach((p) => set.add(p)));
    return Array.from(set).sort();
  }, [meetings]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...meetings]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .filter((m) => {
        if (q && !m.title.toLowerCase().includes(q) && !m.description.toLowerCase().includes(q)) {
          return false;
        }
        if (dateFilter && m.date !== dateFilter) return false;
        if (participantFilter !== 'all' && !m.participants.includes(participantFilter)) return false;
        if (languageFilter !== 'all' && m.language !== languageFilter) return false;
        return true;
      });
  }, [meetings, searchQuery, dateFilter, participantFilter, languageFilter]);

  const startEdit = (m: MeetingRecord) => {
    setEditing(m);
    setEditTitle(m.title);
    setEditDate(m.date);
    setEditDescription(m.description);
    setEditLanguage(m.language);
    setEditCategory(m.category);
    setEditParticipants(m.participants.join(', '));
  };

  const handleSaveEdit = () => {
    if (!editing || !editTitle.trim()) return;
    onUpdateMeeting({
      ...editing,
      title: editTitle.trim(),
      date: editDate || editing.date,
      description: editDescription.trim(),
      language: editLanguage,
      category: editCategory,
      participants: editParticipants
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean),
      updatedAt: new Date().toISOString(),
    });
    setEditing(null);
  };

  const clearFilters = () => {
    setSearchQuery('');
    setDateFilter('');
    setParticipantFilter('all');
    setLanguageFilter('all');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#171422]">Meeting History</h1>
          <p className="mt-1 text-sm text-[#5E5A6E]">
            {meetings.length} saved meeting{meetings.length === 1 ? '' : 's'} · Search, inspect
            reports, edit details, export PDF, or remove records cleanly.
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateNew}
          className="rounded-lg bg-[#6D28D9] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#5B21B6] whitespace-nowrap"
        >
          New Meeting
        </button>
      </div>

      {/* Filters Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E8E5F0] bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A8599]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by meeting title..."
            className="w-full rounded-lg border border-[#E8E5F0] bg-white py-2 pl-9 pr-3 text-sm text-[#171422] focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15"
          />
        </div>

        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          aria-label="Filter by date"
          className="rounded-lg border border-[#E8E5F0] bg-white px-3 py-2 font-mono text-sm text-[#171422] focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15"
        />

        <select
          value={participantFilter}
          onChange={(e) => setParticipantFilter(e.target.value)}
          aria-label="Filter by participant"
          className="rounded-lg border border-[#E8E5F0] bg-white px-3 py-2 text-sm text-[#171422] focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15"
        >
          <option value="all">All participants</option>
          {allParticipants.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-2">
          <select
            value={languageFilter}
            onChange={(e) => setLanguageFilter(e.target.value)}
            aria-label="Filter by language"
            className="min-w-0 flex-1 rounded-lg border border-[#E8E5F0] bg-white px-3 py-2 text-sm text-[#171422] focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15"
          >
            <option value="all">All languages</option>
            <option value="English">English</option>
            <option value="Telugu">Telugu</option>
            <option value="Telugu-English (Mixed)">Telugu-English</option>
          </select>
          {(searchQuery || dateFilter || participantFilter !== 'all' || languageFilter !== 'all') && (
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg border border-[#E8E5F0] px-2.5 py-2 text-xs font-medium text-[#5E5A6E] hover:bg-[#F7F6FA]"
              aria-label="Clear filters"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Results Table */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E8E5F0] bg-white p-12 text-center">
          <p className="text-sm font-medium text-[#171422]">
            {meetings.length === 0 ? 'No meetings saved yet.' : 'No meetings match your filters.'}
          </p>
          <p className="mt-1 text-xs text-[#5E5A6E]">
            {meetings.length === 0
              ? 'Create a meeting or load an English/Telugu sample from the New Meeting tab.'
              : 'Try clearing the search query or date filter.'}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#E8E5F0] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#E8E5F0] bg-[#F7F6FA] text-xs font-semibold text-[#5E5A6E]">
                  <th className="px-5 py-3">Meeting</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Language</th>
                  <th className="px-4 py-3">Tasks</th>
                  <th className="px-4 py-3">Report</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E5F0]">
                {filtered.map((m) => {
                  const relatedTasks = tasks.filter(
                    (t) => t.meetingId === m.id && t.confirmationStatus !== 'rejected',
                  );
                  const completedCount = relatedTasks.filter((t) => t.status === 'Completed').length;

                  return (
                    <tr key={m.id} className="transition-colors hover:bg-[#F7F6FA]/70">
                      <td className="px-5 py-3.5">
                        <button
                          type="button"
                          onClick={() => onOpenMeeting(m.id)}
                          className="text-left font-semibold text-[#171422] hover:text-[#6D28D9]"
                        >
                          {m.title}
                        </button>
                        <p className="mt-0.5 text-xs text-[#5E5A6E]">
                          {m.category}
                          {m.participants.length > 0 ? ` · ${m.participants.join(', ')}` : ''}
                          {m.isSample ? ' · Sample Data' : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#5E5A6E] tabular-nums whitespace-nowrap">
                        {formatShortDate(m.date)}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#5E5A6E] whitespace-nowrap">
                        {m.language}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#171422] tabular-nums whitespace-nowrap">
                        {completedCount}/{relatedTasks.length} done
                      </td>
                      <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                        <span
                          className={
                            m.report ? 'font-medium text-[#059669]' : 'font-medium text-[#D97706]'
                          }
                        >
                          {m.report ? 'Analyzed' : 'Transcript only'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenMeeting(m.id)}
                            className="rounded-lg p-1.5 text-[#5E5A6E] hover:bg-[#F1EFF6] hover:text-[#6D28D9]"
                            title="Open report"
                            aria-label={`Open ${m.title}`}
                          >
                            <ExternalLink className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(m)}
                            className="rounded-lg p-1.5 text-[#5E5A6E] hover:bg-[#F1EFF6] hover:text-[#171422]"
                            title="Edit details"
                            aria-label={`Edit ${m.title}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => exportMeetingReportPdf(m, relatedTasks)}
                            className="rounded-lg p-1.5 text-[#5E5A6E] hover:bg-[#F1EFF6] hover:text-[#6D28D9]"
                            title="Export PDF report"
                            aria-label={`Export PDF for ${m.title}`}
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(m)}
                            className="rounded-lg p-1.5 text-[#5E5A6E] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                            title="Delete meeting"
                            aria-label={`Delete ${m.title}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171422]/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditing(null)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-[#E8E5F0] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#171422]">Edit Meeting Details</h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1.5 text-[#5E5A6E] hover:bg-[#F1EFF6]"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#5E5A6E]">Title</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E8E5F0] px-3 py-2 text-sm focus:border-[#6D28D9] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5E5A6E]">Date</label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E8E5F0] px-3 py-2 font-mono text-sm focus:border-[#6D28D9] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5E5A6E]">Language</label>
                  <select
                    value={editLanguage}
                    onChange={(e) => setEditLanguage(e.target.value as MeetingLanguage)}
                    className="mt-1 w-full rounded-lg border border-[#E8E5F0] px-3 py-2 text-sm focus:border-[#6D28D9] focus:outline-none"
                  >
                    <option value="English">English</option>
                    <option value="Telugu">Telugu</option>
                    <option value="Telugu-English (Mixed)">Telugu-English (Mixed)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5E5A6E]">Category</label>
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as MeetingCategory)}
                  className="mt-1 w-full rounded-lg border border-[#E8E5F0] px-3 py-2 text-sm focus:border-[#6D28D9] focus:outline-none"
                >
                  {[
                    'Academic / IGNITE',
                    'Product',
                    'Engineering',
                    'Operations',
                    'Client',
                    'Strategy',
                    'General',
                  ].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5E5A6E]">
                  Participants (comma-separated)
                </label>
                <input
                  type="text"
                  value={editParticipants}
                  onChange={(e) => setEditParticipants(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E8E5F0] px-3 py-2 text-sm focus:border-[#6D28D9] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5E5A6E]">Description</label>
                <input
                  type="text"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E8E5F0] px-3 py-2 text-sm focus:border-[#6D28D9] focus:outline-none"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-[#E8E5F0] px-4 py-2 text-sm font-medium text-[#171422] hover:bg-[#F7F6FA]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                className="rounded-lg bg-[#6D28D9] px-4 py-2 text-sm font-medium text-white hover:bg-[#5B21B6]"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete meeting and linked tasks?"
        description={
          deleteTarget
            ? `Deleting "${deleteTarget.title}" will also remove ${
                tasks.filter((t) => t.meetingId === deleteTarget.id).length
              } associated task record(s) from local storage. This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Meeting"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteMeeting(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
