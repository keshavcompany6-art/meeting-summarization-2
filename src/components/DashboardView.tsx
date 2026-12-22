import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  FilePlus2,
  FolderOpen,
  AlertTriangle,
} from 'lucide-react';
import type { AppRoute, MeetingRecord, TaskRecord } from '../types';
import { formatShortDate, isTaskOverdue, isTaskUpcoming } from '../lib/storage';

interface DashboardViewProps {
  meetings: MeetingRecord[];
  tasks: TaskRecord[];
  upcomingDays: number;
  onNavigate: (route: AppRoute) => void;
  onOpenMeeting: (meetingId: string) => void;
  onLoadSample: (lang: 'english' | 'telugu') => void;
}

export function DashboardView({
  meetings,
  tasks,
  upcomingDays,
  onNavigate,
  onOpenMeeting,
  onLoadSample,
}: DashboardViewProps) {
  const activeTasks = useMemo(
    () => tasks.filter((t) => t.confirmationStatus !== 'rejected'),
    [tasks],
  );

  const stats = useMemo(() => {
    const totalMeetings = meetings.length;
    const totalTasks = activeTasks.length;
    const completed = activeTasks.filter((t) => t.status === 'Completed').length;
    const overdue = activeTasks.filter((t) => isTaskOverdue(t)).length;
    const pending = activeTasks.filter((t) => t.status !== 'Completed').length;
    const completionPct = totalTasks > 0 ? Math.round((completed / totalTasks) * 100) : 0;
    return { totalMeetings, totalTasks, completed, pending, overdue, completionPct };
  }, [meetings.length, activeTasks]);

  // Weekly productivity derived strictly from saved meeting dates & task created/completed dates.
  const weeklyData = useMemo(() => {
    const days: { date: string; label: string; meetings: number; created: number; completed: number }[] = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const dt = new Date(today);
      dt.setDate(today.getDate() - i);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
        dt.getDate(),
      ).padStart(2, '0')}`;
      days.push({
        date: iso,
        label: dt.toLocaleDateString('en-US', { weekday: 'short' }),
        meetings: meetings.filter((m) => m.date === iso).length,
        created: activeTasks.filter((t) => t.createdAt.slice(0, 10) === iso).length,
        completed: activeTasks.filter(
          (t) => t.status === 'Completed' && t.updatedAt.slice(0, 10) === iso,
        ).length,
      });
    }
    return days;
  }, [meetings, activeTasks]);

  const statusBreakdown = useMemo(() => {
    const inProgress = activeTasks.filter((t) => t.status === 'In Progress').length;
    const notStarted = activeTasks.filter((t) => t.status === 'Pending' && !isTaskOverdue(t)).length;
    return [
      { name: 'Completed', value: stats.completed, color: '#059669' },
      { name: 'In Progress', value: inProgress, color: '#6D28D9' },
      { name: 'Pending', value: notStarted, color: '#D97706' },
      { name: 'Overdue', value: stats.overdue, color: '#DC2626' },
    ].filter((s) => s.value > 0);
  }, [activeTasks, stats.completed, stats.overdue]);

  const recentMeetings = useMemo(
    () => [...meetings].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5),
    [meetings],
  );

  const upcomingDeadlines = useMemo(() => {
    return activeTasks
      .filter((t) => isTaskOverdue(t) || isTaskUpcoming(t, upcomingDays))
      .sort((a, b) => a.deadline.localeCompare(b.deadline))
      .slice(0, 6);
  }, [activeTasks, upcomingDays]);

  const hasData = meetings.length > 0 || activeTasks.length > 0;

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#171422]">Workspace Overview</h1>
          <p className="mt-1 text-sm text-[#5E5A6E]">
            Live metrics calculated directly from your saved meetings and action items.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('new-meeting')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#6D28D9] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#5B21B6] whitespace-nowrap"
          >
            <FilePlus2 className="h-4 w-4" />
            New Meeting
          </button>
          <button
            type="button"
            onClick={() => onNavigate('meetings')}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E8E5F0] bg-white px-4 py-2 text-sm font-medium text-[#171422] transition-colors hover:bg-[#F1EFF6] whitespace-nowrap"
          >
            <FolderOpen className="h-4 w-4" />
            View History
          </button>
        </div>
      </div>

      {/* Empty State Onboarding Banner (when workspace has no records yet) */}
      {!hasData && (
        <section className="rounded-xl border border-[#E8E5F0] bg-white p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-[#171422]">
            Start your first meeting analysis
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#5E5A6E]">
            Upload an audio recording (MP3, WAV, M4A, WebM, OGG, AAC, FLAC), paste a manual
            transcript, or load a clearly labeled IGNITE 2026 sample meeting to test structured AI
            summaries, bilingual English/Telugu support, and task tracking.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('new-meeting')}
              className="rounded-lg bg-[#6D28D9] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#5B21B6] whitespace-nowrap"
            >
              Create Meeting
            </button>
            <button
              type="button"
              onClick={() => onLoadSample('english')}
              className="rounded-lg border border-[#E8E5F0] bg-[#F7F6FA] px-4 py-2 text-sm font-medium text-[#171422] transition-colors hover:bg-[#F1EFF6] whitespace-nowrap"
            >
              Try English Sample
            </button>
            <button
              type="button"
              onClick={() => onLoadSample('telugu')}
              className="rounded-lg border border-[#E8E5F0] bg-[#F7F6FA] px-4 py-2 text-sm font-medium text-[#171422] transition-colors hover:bg-[#F1EFF6] whitespace-nowrap"
            >
              Try Telugu-English Sample
            </button>
          </div>
        </section>
      )}

      {/* KPI Strip — 5 Key Metrics */}
      <section className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        <div className="rounded-xl border border-[#E8E5F0] bg-white p-5">
          <p className="text-xs font-medium text-[#5E5A6E]">Total Meetings</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#171422] tabular-nums">
            {stats.totalMeetings}
          </p>
          <p className="mt-1 text-xs text-[#8A8599]">Saved locally</p>
        </div>

        <div className="rounded-xl border border-[#E8E5F0] bg-white p-5">
          <p className="text-xs font-medium text-[#5E5A6E]">Action Items</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#171422] tabular-nums">
            {stats.totalTasks}
          </p>
          <p className="mt-1 text-xs text-[#8A8599]">Active (excl. rejected)</p>
        </div>

        <div className="rounded-xl border border-[#E8E5F0] bg-white p-5">
          <p className="text-xs font-medium text-[#5E5A6E]">Completed Tasks</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#059669] tabular-nums">
            {stats.completed}
          </p>
          <p className="mt-1 text-xs text-[#8A8599] tabular-nums">
            {stats.completionPct}% completion rate
          </p>
        </div>

        <div className="rounded-xl border border-[#E8E5F0] bg-white p-5">
          <p className="text-xs font-medium text-[#5E5A6E]">Pending Tasks</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#D97706] tabular-nums">
            {stats.pending}
          </p>
          <p className="mt-1 text-xs text-[#8A8599]">Awaiting completion</p>
        </div>

        <div className="col-span-2 rounded-xl border border-[#E8E5F0] bg-white p-5 md:col-span-1">
          <p className="text-xs font-medium text-[#5E5A6E]">Overdue Tasks</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#DC2626] tabular-nums">
            {stats.overdue}
          </p>
          <p className="mt-1 text-xs text-[#8A8599]">Past deadline</p>
        </div>
      </section>

      {/* Completion Progress Strip */}
      <section className="rounded-xl border border-[#E8E5F0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#171422]">Task Completion Progress</h2>
            <p className="text-xs text-[#5E5A6E] tabular-nums">
              {stats.completed} of {stats.totalTasks} active action items completed
            </p>
          </div>
          <span className="font-mono text-lg font-semibold text-[#6D28D9] tabular-nums">
            {stats.completionPct}%
          </span>
        </div>
        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#F1EFF6]">
          <div
            className="h-full rounded-full bg-[#6D28D9] transition-all duration-300"
            style={{ width: `${stats.completionPct}%` }}
          />
        </div>
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-[#E8E5F0] bg-white p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#171422]">Weekly Activity</h2>
              <p className="text-xs text-[#5E5A6E]">
                Meetings recorded, tasks added, and tasks completed over the last 7 days
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8E5F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#5E5A6E', fontSize: 12 }}
                  axisLine={{ stroke: '#E8E5F0' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#5E5A6E', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E8E5F0',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="meetings" name="Meetings" fill="#6D28D9" radius={[4, 4, 0, 0]} />
                <Bar dataKey="created" name="Tasks Added" fill="#A78BFA" radius={[4, 4, 0, 0]} />
                <Bar dataKey="completed" name="Completed" fill="#059669" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-[#E8E5F0] bg-white p-5">
          <h2 className="text-base font-semibold text-[#171422]">Task Status Breakdown</h2>
          <p className="text-xs text-[#5E5A6E]">Distribution of active action items</p>
          {statusBreakdown.length === 0 ? (
            <div className="flex h-56 items-center justify-center text-center text-sm text-[#8A8599]">
              No active tasks yet.
            </div>
          ) : (
            <div className="mt-2 flex flex-col items-center">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusBreakdown}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={44}
                      outerRadius={70}
                      paddingAngle={2}
                    >
                      {statusBreakdown.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E8E5F0',
                        borderRadius: 10,
                        fontSize: 12,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 grid w-full grid-cols-2 gap-x-4 gap-y-2 text-xs">
                {statusBreakdown.map((entry) => (
                  <div key={entry.name} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-[#5E5A6E]">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-sm"
                        style={{ backgroundColor: entry.color }}
                      />
                      {entry.name}
                    </span>
                    <span className="font-mono font-medium text-[#171422] tabular-nums">
                      {entry.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Bottom Split: Recent Meetings & Upcoming Deadlines */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E8E5F0] bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#171422]">Recent Meeting Activity</h2>
            <button
              type="button"
              onClick={() => onNavigate('meetings')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#6D28D9] hover:text-[#5B21B6] whitespace-nowrap"
            >
              All meetings
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentMeetings.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#8A8599]">
              Your processed meetings will appear here.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[#E8E5F0]">
              {recentMeetings.map((m) => {
                const count = tasks.filter(
                  (t) => t.meetingId === m.id && t.confirmationStatus !== 'rejected',
                ).length;
                return (
                  <li key={m.id} className="py-3 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() => onOpenMeeting(m.id)}
                      className="flex w-full items-start justify-between gap-4 rounded-lg p-2 -mx-2 text-left transition-colors hover:bg-[#F7F6FA]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#171422]">{m.title}</p>
                        <p className="mt-0.5 text-xs text-[#5E5A6E]">
                          {formatShortDate(m.date)} · {m.language} · {count} task
                          {count === 1 ? '' : 's'}
                          {m.isSample ? ' · Sample Data' : ''}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-medium text-[#6D28D9]">
                        {m.report ? 'Report ready' : 'Transcript only'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-[#E8E5F0] bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#171422]">Upcoming & Overdue Deadlines</h2>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#6D28D9] hover:text-[#5B21B6] whitespace-nowrap"
            >
              Manage tasks
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {upcomingDeadlines.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <CheckCircle2 className="h-5 w-5 text-[#059669]" />
              <p className="mt-2 text-sm text-[#5E5A6E]">
                No overdue tasks or deadlines in the next {upcomingDays} days.
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-[#E8E5F0]">
              {upcomingDeadlines.map((t) => {
                const overdue = isTaskOverdue(t);
                return (
                  <li key={t.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#171422]">{t.description}</p>
                      <p className="mt-0.5 text-xs text-[#5E5A6E]">
                        {t.assignedTo} · {t.meetingTitle || 'Standalone'} · {t.priority} priority
                      </p>
                    </div>
                    <div
                      className={`flex shrink-0 items-center gap-1 font-mono text-xs font-medium tabular-nums ${
                        overdue ? 'text-[#DC2626]' : 'text-[#D97706]'
                      }`}
                    >
                      {overdue ? (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      ) : (
                        <CalendarClock className="h-3.5 w-3.5" />
                      )}
                      {overdue ? 'Overdue' : formatShortDate(t.deadline)}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {hasData && (
            <div className="mt-4 flex items-center gap-2 border-t border-[#E8E5F0] pt-3 text-xs text-[#8A8599]">
              <Clock className="h-3.5 w-3.5" />
              Window set to {upcomingDays} days (editable in Notifications).
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
