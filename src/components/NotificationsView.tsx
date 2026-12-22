import { Bell, CheckCheck, Info, Trash2 } from 'lucide-react';
import type { NotificationItem, ReminderPreferences } from '../types';

interface NotificationsViewProps {
  notifications: NotificationItem[];
  prefs: ReminderPreferences;
  onUpdatePrefs: (prefs: ReminderPreferences) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onOpenMeeting: (meetingId: string) => void;
}

export function NotificationsView({
  notifications,
  prefs,
  onUpdatePrefs,
  onMarkAllRead,
  onClearAll,
  onOpenMeeting,
}: NotificationsViewProps) {
  const typeLabel = (type: NotificationItem['type']) => {
    switch (type) {
      case 'task_new':
        return { text: 'New Task', cls: 'text-[#6D28D9]' };
      case 'deadline_upcoming':
        return { text: 'Upcoming Deadline', cls: 'text-[#D97706]' };
      case 'task_overdue':
        return { text: 'Overdue Task', cls: 'text-[#DC2626]' };
      case 'task_completed':
        return { text: 'Completed', cls: 'text-[#059669]' };
      case 'ai_error':
        return { text: 'AI Error', cls: 'text-[#DC2626]' };
      case 'report_ready':
        return { text: 'Report Ready', cls: 'text-[#059669]' };
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#171422]">
            Notifications & Reminders
          </h1>
          <p className="mt-1 text-sm text-[#5E5A6E]">
            In-app alerts for tasks, deadlines, completed work, and AI processing updates.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E5F0] bg-white px-3 py-2 text-xs font-medium text-[#171422] hover:bg-[#F1EFF6]"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark all read
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E5F0] bg-white px-3 py-2 text-xs font-medium text-[#5E5A6E] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear feed
          </button>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-[#E8E5F0] bg-[#F3EEFD]/60 p-4 text-xs leading-relaxed text-[#4C1D95]">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          <strong>In-app reminders only:</strong> Email and push notifications are not configured in
          this environment. You can draft shareable messages anytime from AI Intelligence Tools.
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Feed */}
        <section className="rounded-xl border border-[#E8E5F0] bg-white p-5 lg:col-span-2">
          <h2 className="text-base font-semibold text-[#171422]">Recent Activity Alerts</h2>
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Bell className="h-5 w-5 text-[#8A8599]" />
              <p className="mt-2 text-sm text-[#5E5A6E]">No notifications yet.</p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-[#E8E5F0]">
              {notifications.map((n) => {
                const meta = typeLabel(n.type);
                return (
                  <li key={n.id} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold">
                          <span className={meta.cls}>{meta.text}</span>
                          {!n.read && <span className="ml-2 text-[#6D28D9]">· Unread</span>}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-[#171422]">{n.title}</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#5E5A6E]">{n.message}</p>
                        {n.meetingId && (
                          <button
                            type="button"
                            onClick={() => onOpenMeeting(n.meetingId as string)}
                            className="mt-1.5 text-xs font-medium text-[#6D28D9] hover:underline"
                          >
                            Open meeting
                          </button>
                        )}
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-[#8A8599] tabular-nums">
                        {new Date(n.createdAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Preferences */}
        <section className="rounded-xl border border-[#E8E5F0] bg-white p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#171422]">Reminder Preferences</h2>
          <div>
            <label className="block text-xs font-medium text-[#5E5A6E]">
              Upcoming deadline window (days)
            </label>
            <input
              type="number"
              min={1}
              max={30}
              value={prefs.upcomingDeadlineDays}
              onChange={(e) =>
                onUpdatePrefs({
                  ...prefs,
                  upcomingDeadlineDays: Math.min(30, Math.max(1, Number(e.target.value) || 3)),
                })
              }
              className="mt-1.5 w-full rounded-lg border border-[#E8E5F0] px-3 py-2 font-mono text-sm tabular-nums focus:border-[#6D28D9] focus:outline-none"
            />
          </div>

          <div className="space-y-3 pt-2 text-sm">
            {[
              { key: 'notifyNewTasks' as const, label: 'New extracted tasks' },
              { key: 'notifyOverdue' as const, label: 'Overdue deadline alerts' },
              { key: 'notifyCompleted' as const, label: 'Completed task alerts' },
              { key: 'notifyAiEvents' as const, label: 'AI report & error updates' },
            ].map((item) => (
              <label key={item.key} className="flex cursor-pointer items-center justify-between gap-3">
                <span className="text-xs text-[#171422]">{item.label}</span>
                <input
                  type="checkbox"
                  checked={prefs[item.key]}
                  onChange={(e) =>
                    onUpdatePrefs({ ...prefs, [item.key]: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-[#D5D0E3] accent-[#6D28D9]"
                />
              </label>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
