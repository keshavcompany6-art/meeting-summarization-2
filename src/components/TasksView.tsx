import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  MeetingRecord,
  TaskPriority,
  TaskRecord,
  TaskStatus,
} from '../types';
import { createId, formatShortDate, isTaskOverdue } from '../lib/storage';
import { exportTaskListPdf, exportTasksToCsv } from '../lib/exports';
import { ConfirmDialog } from './ConfirmDialog';

interface TasksViewProps {
  tasks: TaskRecord[];
  meetings: MeetingRecord[];
  onCreateTask: (task: TaskRecord) => void;
  onUpdateTask: (task: TaskRecord) => void;
  onDeleteTask: (taskId: string) => void;
}

export function TasksView({
  tasks,
  meetings,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
}: TasksViewProps) {
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [meetingFilter, setMeetingFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskRecord | null>(null);
  const [description, setDescription] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [meetingId, setMeetingId] = useState<string>('');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [deadline, setDeadline] = useState('');
  const [status, setStatus] = useState<TaskStatus>('Pending');

  const [deleteTarget, setDeleteTarget] = useState<TaskRecord | null>(null);

  const assignees = useMemo(() => {
    const s = new Set<string>();
    tasks.forEach((t) => s.add(t.assignedTo));
    return Array.from(s).sort();
  }, [tasks]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (
        q &&
        !t.description.toLowerCase().includes(q) &&
        !t.assignedTo.toLowerCase().includes(q) &&
        !t.meetingTitle.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (assigneeFilter !== 'all' && t.assignedTo !== assigneeFilter) return false;
      if (meetingFilter !== 'all' && (t.meetingId || 'standalone') !== meetingFilter) return false;
      if (statusFilter === 'Overdue') {
        if (!isTaskOverdue(t)) return false;
      } else if (statusFilter === 'Needs Review') {
        if (t.confirmationStatus !== 'needs_review') return false;
      } else if (statusFilter === 'Rejected') {
        if (t.confirmationStatus !== 'rejected') return false;
      } else if (statusFilter !== 'all') {
        if (t.status !== statusFilter || t.confirmationStatus === 'rejected') return false;
      }
      return true;
    });
  }, [tasks, searchQuery, priorityFilter, assigneeFilter, meetingFilter, statusFilter]);

  const openCreateModal = () => {
    setEditingTask(null);
    setDescription('');
    setAssignedTo('');
    setMeetingId(meetings[0]?.id || '');
    setPriority('Medium');
    setDeadline('');
    setStatus('Pending');
    setModalOpen(true);
  };

  const openEditModal = (t: TaskRecord) => {
    setEditingTask(t);
    setDescription(t.description);
    setAssignedTo(t.assignedTo);
    setMeetingId(t.meetingId || '');
    setPriority(t.priority);
    setDeadline(t.deadline);
    setStatus(t.status);
    setModalOpen(true);
  };

  const handleSaveTask = () => {
    if (!description.trim()) return;
    const now = new Date().toISOString();
    const linkedMeeting = meetings.find((m) => m.id === meetingId) || null;

    if (editingTask) {
      onUpdateTask({
        ...editingTask,
        description: description.trim(),
        assignedTo: assignedTo.trim() || 'Unassigned (Needs Review)',
        meetingId: linkedMeeting ? linkedMeeting.id : null,
        meetingTitle: linkedMeeting ? linkedMeeting.title : 'Standalone Task',
        priority,
        deadline,
        status,
        confirmationStatus:
          editingTask.confirmationStatus === 'needs_review' && assignedTo.trim()
            ? 'confirmed'
            : editingTask.confirmationStatus,
        updatedAt: now,
      });
    } else {
      onCreateTask({
        id: createId('tsk'),
        meetingId: linkedMeeting ? linkedMeeting.id : null,
        meetingTitle: linkedMeeting ? linkedMeeting.title : 'Standalone Task',
        description: description.trim(),
        assignedTo: assignedTo.trim() || 'Unassigned (Needs Review)',
        priority,
        deadline,
        status,
        confidence: 'high',
        confirmationStatus: 'manual',
        supportingSentence: '',
        createdAt: now,
        updatedAt: now,
      });
    }
    setModalOpen(false);
  };

  const columns: { id: TaskStatus; label: string }[] = [
    { id: 'Pending', label: 'Pending' },
    { id: 'In Progress', label: 'In Progress' },
    { id: 'Completed', label: 'Completed' },
  ];

  const priorityColor = (p: TaskPriority) =>
    p === 'High' ? 'text-[#DC2626]' : p === 'Medium' ? 'text-[#D97706]' : 'text-[#5E5A6E]';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#171422]">Task Management</h1>
          <p className="mt-1 text-sm text-[#5E5A6E]">
            Review AI-extracted action items, assign owners, track deadlines, and switch between
            list and Kanban views.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-[#F1EFF6] p-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
                viewMode === 'list' ? 'bg-white text-[#171422] shadow-sm' : 'text-[#5E5A6E]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
                viewMode === 'kanban' ? 'bg-white text-[#171422] shadow-sm' : 'text-[#5E5A6E]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Kanban
            </button>
          </div>
          <button
            type="button"
            onClick={() => exportTasksToCsv(filtered, 'meetmind_tasks')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E5F0] bg-white px-3 py-2 text-xs font-medium text-[#171422] hover:bg-[#F1EFF6] whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => exportTaskListPdf(filtered)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E5F0] bg-white px-3 py-2 text-xs font-medium text-[#171422] hover:bg-[#F1EFF6] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            PDF
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#6D28D9] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#5B21B6] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Task
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E8E5F0] bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A8599]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tasks..."
            className="w-full rounded-lg border border-[#E8E5F0] bg-white py-2 pl-9 pr-3 text-sm focus:border-[#6D28D9] focus:outline-none"
          />
        </div>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          aria-label="Filter by priority"
          className="rounded-lg border border-[#E8E5F0] bg-white px-3 py-2 text-sm focus:border-[#6D28D9] focus:outline-none"
        >
          <option value="all">All priorities</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>

        <select
          value={assigneeFilter}
          onChange={(e) => setAssigneeFilter(e.target.value)}
          aria-label="Filter by responsible person"
          className="rounded-lg border border-[#E8E5F0] bg-white px-3 py-2 text-sm focus:border-[#6D28D9] focus:outline-none"
        >
          <option value="all">All assignees</option>
          {assignees.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>

        <select
          value={meetingFilter}
          onChange={(e) => setMeetingFilter(e.target.value)}
          aria-label="Filter by meeting"
          className="rounded-lg border border-[#E8E5F0] bg-white px-3 py-2 text-sm focus:border-[#6D28D9] focus:outline-none"
        >
          <option value="all">All meetings</option>
          <option value="standalone">Standalone tasks</option>
          {meetings.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="rounded-lg border border-[#E8E5F0] bg-white px-3 py-2 text-sm focus:border-[#6D28D9] focus:outline-none"
        >
          <option value="all">All statuses</option>
          <option value="Pending">Pending</option>
          <option value="In Progress">In Progress</option>
          <option value="Completed">Completed</option>
          <option value="Overdue">Overdue</option>
          <option value="Needs Review">Needs Review</option>
          <option value="Rejected">Rejected</option>
        </select>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E8E5F0] bg-white p-12 text-center">
          <p className="text-sm font-medium text-[#171422]">No tasks match your current view.</p>
          <p className="mt-1 text-xs text-[#5E5A6E]">
            Add a manual task or analyze a meeting transcript to extract action items.
          </p>
        </div>
      ) : viewMode === 'list' ? (
        <div className="overflow-hidden rounded-xl border border-[#E8E5F0] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#E8E5F0] bg-[#F7F6FA] text-xs font-semibold text-[#5E5A6E]">
                  <th className="px-5 py-3">Task & Evidence</th>
                  <th className="px-4 py-3">Assigned To</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Deadline</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E5F0]">
                {filtered.map((t) => {
                  const overdue = isTaskOverdue(t);
                  return (
                    <tr key={t.id} className="align-top transition-colors hover:bg-[#F7F6FA]/70">
                      <td className="px-5 py-3.5 max-w-md">
                        <p
                          className={`font-medium ${
                            t.status === 'Completed'
                              ? 'line-through text-[#8A8599]'
                              : t.confirmationStatus === 'rejected'
                                ? 'line-through text-[#B91C1C]'
                                : 'text-[#171422]'
                          }`}
                        >
                          {t.description}
                        </p>
                        <p className="mt-0.5 text-xs text-[#5E5A6E]">
                          {t.meetingTitle || 'Standalone Task'} ·{' '}
                          {t.confirmationStatus === 'needs_review'
                            ? 'Needs Review'
                            : t.confirmationStatus === 'rejected'
                              ? 'Rejected'
                              : t.confirmationStatus === 'confirmed'
                                ? 'AI Confirmed'
                                : 'Manual'}
                        </p>
                        {t.supportingSentence && (
                          <p className="mt-1 text-xs italic text-[#8A8599]">
                            “{t.supportingSentence}”
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#171422]">{t.assignedTo}</td>
                      <td className={`px-4 py-3.5 text-xs font-semibold ${priorityColor(t.priority)}`}>
                        {t.priority}
                      </td>
                      <td
                        className={`px-4 py-3.5 font-mono text-xs tabular-nums whitespace-nowrap ${
                          overdue ? 'font-semibold text-[#DC2626]' : 'text-[#5E5A6E]'
                        }`}
                      >
                        {t.deadline ? formatShortDate(t.deadline) : 'Not set'}
                        {overdue ? ' (Overdue)' : ''}
                      </td>
                      <td className="px-4 py-3.5">
                        <select
                          value={t.status}
                          disabled={t.confirmationStatus === 'rejected'}
                          onChange={(e) =>
                            onUpdateTask({
                              ...t,
                              status: e.target.value as TaskStatus,
                              updatedAt: new Date().toISOString(),
                            })
                          }
                          aria-label={`Status for ${t.description}`}
                          className="rounded-md border border-[#E8E5F0] bg-white px-2 py-1 text-xs text-[#171422] focus:border-[#6D28D9] focus:outline-none disabled:opacity-50"
                        >
                          <option value="Pending">Pending</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Completed">Completed</option>
                        </select>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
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
                                className="rounded-md p-1.5 text-[#059669] hover:bg-[#ECFDF5]"
                                title="Confirm AI task"
                              >
                                <Check className="h-4 w-4" />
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
                                className="rounded-md p-1.5 text-[#DC2626] hover:bg-[#FEF2F2]"
                                title="Reject AI task"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(t)}
                            className="rounded-md p-1.5 text-[#5E5A6E] hover:bg-[#F1EFF6]"
                            title="Edit task"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(t)}
                            className="rounded-md p-1.5 text-[#5E5A6E] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                            title="Delete task"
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
      ) : (
        /* Kanban View */
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {columns.map((col) => {
            const colTasks = filtered.filter(
              (t) => t.status === col.id && t.confirmationStatus !== 'rejected',
            );
            return (
              <div key={col.id} className="rounded-xl border border-[#E8E5F0] bg-[#F1EFF6]/60 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#171422]">{col.label}</h2>
                  <span className="font-mono text-xs text-[#5E5A6E] tabular-nums">
                    {colTasks.length}
                  </span>
                </div>
                <div className="space-y-3">
                  {colTasks.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-[#D5D0E3] py-6 text-center text-xs text-[#8A8599]">
                      No tasks
                    </p>
                  ) : (
                    colTasks.map((t) => {
                      const overdue = isTaskOverdue(t);
                      return (
                        <div key={t.id} className="rounded-lg border border-[#E8E5F0] bg-white p-3.5">
                          <p className="text-sm font-medium text-[#171422]">{t.description}</p>
                          <p className="mt-1.5 text-xs text-[#5E5A6E]">
                            {t.assignedTo} ·{' '}
                            <span className={priorityColor(t.priority)}>{t.priority}</span>
                          </p>
                          <p
                            className={`mt-0.5 font-mono text-xs tabular-nums ${
                              overdue ? 'font-semibold text-[#DC2626]' : 'text-[#8A8599]'
                            }`}
                          >
                            {t.deadline ? formatShortDate(t.deadline) : 'No deadline'}
                            {overdue ? ' · Overdue' : ''}
                          </p>
                          <div className="mt-3 flex items-center justify-between border-t border-[#E8E5F0] pt-2.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(t)}
                              className="text-xs font-medium text-[#5E5A6E] hover:text-[#6D28D9]"
                            >
                              Edit
                            </button>
                            <div className="flex items-center gap-1.5">
                              {col.id !== 'Completed' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateTask({
                                      ...t,
                                      status: col.id === 'Pending' ? 'In Progress' : 'Completed',
                                      updatedAt: new Date().toISOString(),
                                    })
                                  }
                                  className="inline-flex items-center gap-1 text-xs font-medium text-[#6D28D9] hover:text-[#5B21B6]"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  {col.id === 'Pending' ? 'Start' : 'Complete'}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171422]/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-[#E8E5F0] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#171422]">
                {editingTask ? 'Edit Task' : 'Create Manual Task'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-[#5E5A6E] hover:bg-[#F1EFF6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#5E5A6E]">Description *</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E8E5F0] px-3 py-2 text-sm focus:border-[#6D28D9] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5E5A6E]">Assigned Person</label>
                  <input
                    type="text"
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    placeholder="Leave blank if unassigned"
                    className="mt-1 w-full rounded-lg border border-[#E8E5F0] px-3 py-2 text-sm focus:border-[#6D28D9] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5E5A6E]">Deadline</label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E8E5F0] px-3 py-2 font-mono text-sm focus:border-[#6D28D9] focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5E5A6E]">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TaskPriority)}
                    className="mt-1 w-full rounded-lg border border-[#E8E5F0] px-3 py-2 text-sm focus:border-[#6D28D9] focus:outline-none"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5E5A6E]">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TaskStatus)}
                    className="mt-1 w-full rounded-lg border border-[#E8E5F0] px-3 py-2 text-sm focus:border-[#6D28D9] focus:outline-none"
                  >
                    <option value="Pending">Pending</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5E5A6E]">Related Meeting</label>
                <select
                  value={meetingId}
                  onChange={(e) => setMeetingId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E8E5F0] px-3 py-2 text-sm focus:border-[#6D28D9] focus:outline-none"
                >
                  <option value="">Standalone Task</option>
                  {meetings.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-[#E8E5F0] px-4 py-2 text-sm font-medium text-[#171422] hover:bg-[#F7F6FA]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveTask}
                className="rounded-lg bg-[#6D28D9] px-4 py-2 text-sm font-medium text-white hover:bg-[#5B21B6]"
              >
                Save Task
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this task?"
        description={
          deleteTarget ? `Remove "${deleteTarget.description}" from your workspace?` : ''
        }
        confirmLabel="Delete Task"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteTask(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
