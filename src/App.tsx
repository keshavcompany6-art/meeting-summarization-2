import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CheckSquare,
  FilePlus2,
  FolderOpen,
  LayoutDashboard,
  Menu,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AppRoute,
  MeetingRecord,
  NotificationItem,
  ReminderPreferences,
  ServerHealth,
  TaskRecord,
} from './types';
import {
  clearAllLocalData,
  createId,
  getSampleTranscripts,
  isTaskOverdue,
  isTaskUpcoming,
  loadMeetings,
  loadNotifications,
  loadPreferences,
  loadTasks,
  saveMeetings,
  saveNotifications,
  savePreferences,
  saveTasks,
} from './lib/storage';
import { fetchHealth } from './lib/api';
import { DashboardView } from './components/DashboardView';
import { NewMeetingView } from './components/NewMeetingView';
import { MeetingsHistoryView } from './components/MeetingsHistoryView';
import { MeetingDetailView } from './components/MeetingDetailView';
import { TasksView } from './components/TasksView';
import { AiToolsView } from './components/AiToolsView';
import { NotificationsView } from './components/NotificationsView';
import { PrivacyView } from './components/PrivacyView';
import { ToastStack, type ToastMessage } from './components/Toast';

export default function App() {
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null);
  const [aiInitialTab, setAiInitialTab] = useState<'search' | 'compare' | 'followup' | 'insights'>('search');
  const [followUpMeetingId, setFollowUpMeetingId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [meetings, setMeetings] = useState<MeetingRecord[]>(() => loadMeetings());
  const [tasks, setTasks] = useState<TaskRecord[]>(() => loadTasks());
  const [notifications, setNotifications] = useState<NotificationItem[]>(() => loadNotifications());
  const [prefs, setPrefs] = useState<ReminderPreferences>(() => loadPreferences());
  const [health, setHealth] = useState<ServerHealth | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = (kind: ToastMessage['kind'], title: string, detail?: string) => {
    const id = createId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, kind, title, detail }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const pushNotification = (item: Omit<NotificationItem, 'id' | 'createdAt' | 'read'>) => {
    setNotifications((prev) => [
      {
        ...item,
        id: createId('ntf'),
        createdAt: new Date().toISOString(),
        read: false,
      },
      ...prev.slice(0, 99),
    ]);
  };

  // Persist every change automatically to localStorage.
  useEffect(() => {
    saveMeetings(meetings);
  }, [meetings]);

  useEffect(() => {
    saveTasks(tasks);
  }, [tasks]);

  useEffect(() => {
    saveNotifications(notifications);
  }, [notifications]);

  useEffect(() => {
    savePreferences(prefs);
  }, [prefs]);

  // Check backend health once on mount.
  useEffect(() => {
    fetchHealth()
      .then((h) => setHealth(h))
      .catch(() => setHealth(null));
  }, []);

  // Automatically create overdue/upcoming reminders when deadlines apply.
  useEffect(() => {
    if (!prefs.notifyOverdue) return;
    setNotifications((prev) => {
      const additions: NotificationItem[] = [];
      for (const task of tasks) {
        if (task.status === 'Completed' || task.confirmationStatus === 'rejected') continue;
        if (isTaskOverdue(task)) {
          const exists = prev.some(
            (n) => n.type === 'task_overdue' && n.message.includes(task.description.slice(0, 32)),
          );
          if (!exists) {
            additions.push({
              id: createId('ntf'),
              type: 'task_overdue',
              title: 'Overdue task detected',
              message: `${task.description} (Assigned to ${task.assignedTo})`,
              createdAt: new Date().toISOString(),
              read: false,
              meetingId: task.meetingId || undefined,
            });
          }
        } else if (isTaskUpcoming(task, prefs.upcomingDeadlineDays)) {
          const exists = prev.some(
            (n) => n.type === 'deadline_upcoming' && n.message.includes(task.description.slice(0, 32)),
          );
          if (!exists) {
            additions.push({
              id: createId('ntf'),
              type: 'deadline_upcoming',
              title: 'Upcoming deadline',
              message: `${task.description} is due on ${task.deadline}.`,
              createdAt: new Date().toISOString(),
              read: false,
              meetingId: task.meetingId || undefined,
            });
          }
        }
      }
      return additions.length > 0 ? [...additions, ...prev].slice(0, 100) : prev;
    });
  }, [tasks, prefs.notifyOverdue, prefs.upcomingDeadlineDays]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const selectedMeeting = useMemo(
    () => meetings.find((m) => m.id === selectedMeetingId) || null,
    [meetings, selectedMeetingId],
  );

  const handleNavigate = (next: AppRoute) => {
    setRoute(next);
    setMobileMenuOpen(false);
  };

  const handleOpenMeeting = (id: string) => {
    setSelectedMeetingId(id);
    setRoute('meeting-detail');
    setMobileMenuOpen(false);
  };

  const handleMeetingCreated = (meeting: MeetingRecord, extractedTasks: TaskRecord[]) => {
    setMeetings((prev) => [meeting, ...prev]);
    if (extractedTasks.length > 0) {
      setTasks((prev) => [...extractedTasks, ...prev]);
      if (prefs.notifyNewTasks) {
        pushNotification({
          type: 'task_new',
          title: `${extractedTasks.length} action item(s) added`,
          message: `Extracted from "${meeting.title}".`,
          meetingId: meeting.id,
        });
      }
    }
    if (meeting.report && prefs.notifyAiEvents) {
      pushNotification({
        type: 'report_ready',
        title: 'Meeting report ready',
        message: `"${meeting.title}" has been analyzed and saved.`,
        meetingId: meeting.id,
      });
    }
    setSelectedMeetingId(meeting.id);
    setRoute('meeting-detail');
    pushToast(
      'success',
      meeting.report ? 'Meeting analyzed & saved' : 'Transcript saved',
      `${meeting.title}`,
    );
  };

  const handleLoadSampleFromDashboard = (lang: 'english' | 'telugu') => {
    const sample = getSampleTranscripts()[lang];
    const now = new Date().toISOString();
    const record: MeetingRecord = {
      id: createId('mtg'),
      title: sample.title,
      date: sample.date,
      description: sample.description,
      language: sample.language,
      category: sample.category,
      participants: sample.participants,
      transcript: sample.transcript,
      sourceType: lang === 'english' ? 'sample_en' : 'sample_te',
      isSample: true,
      consentConfirmed: true,
      report: null,
      speakerMap: {},
      createdAt: now,
      updatedAt: now,
    };
    setMeetings((prev) => [record, ...prev]);
    setSelectedMeetingId(record.id);
    setRoute('meeting-detail');
    pushToast(
      'info',
      'Sample meeting loaded',
      'Clearly marked as sample data. Click "Analyze Transcript" to run real Gemini analysis.',
    );
  };

  const handleUpdateMeeting = (updated: MeetingRecord) => {
    setMeetings((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    // Keep linked task titles synchronized when meeting title changes.
    setTasks((prev) =>
      prev.map((t) =>
        t.meetingId === updated.id && t.meetingTitle !== updated.title
          ? { ...t, meetingTitle: updated.title }
          : t,
      ),
    );
  };

  const handleDeleteMeeting = (meetingId: string) => {
    const target = meetings.find((m) => m.id === meetingId);
    setMeetings((prev) => prev.filter((m) => m.id !== meetingId));
    setTasks((prev) => prev.filter((t) => t.meetingId !== meetingId));
    setNotifications((prev) => prev.filter((n) => n.meetingId !== meetingId));
    if (selectedMeetingId === meetingId) {
      setSelectedMeetingId(null);
      setRoute('meetings');
    }
    pushToast('success', 'Meeting deleted', target ? `Removed "${target.title}" and linked tasks.` : undefined);
  };

  const handleReplaceMeetingTasks = (meetingId: string, newTasks: TaskRecord[]) => {
    setTasks((prev) => [...newTasks, ...prev.filter((t) => t.meetingId !== meetingId)]);
  };

  const handleCreateTask = (task: TaskRecord) => {
    setTasks((prev) => [task, ...prev]);
    if (prefs.notifyNewTasks) {
      pushNotification({
        type: 'task_new',
        title: 'Task created',
        message: `${task.description} (${task.assignedTo})`,
        meetingId: task.meetingId || undefined,
      });
    }
    pushToast('success', 'Task added');
  };

  const handleUpdateTask = (updated: TaskRecord) => {
    const previous = tasks.find((t) => t.id === updated.id);
    setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    if (previous && previous.status !== 'Completed' && updated.status === 'Completed' && prefs.notifyCompleted) {
      pushNotification({
        type: 'task_completed',
        title: 'Task completed',
        message: `${updated.description}`,
        meetingId: updated.meetingId || undefined,
      });
    }
  };

  const handleDeleteTask = (taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    pushToast('success', 'Task deleted');
  };

  const handleDeleteAll = () => {
    clearAllLocalData();
    setMeetings([]);
    setTasks([]);
    setNotifications([]);
    setSelectedMeetingId(null);
    setRoute('dashboard');
    pushToast('success', 'All local records deleted');
  };

  const navItems: { id: AppRoute; label: string; icon: typeof LayoutDashboard; badge?: number }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'new-meeting', label: 'New Meeting', icon: FilePlus2 },
    { id: 'meetings', label: 'Meeting History', icon: FolderOpen },
    { id: 'tasks', label: 'Tasks', icon: CheckSquare },
    { id: 'ai-tools', label: 'AI Tools', icon: Sparkles },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    { id: 'privacy', label: 'Privacy & Security', icon: Shield },
  ];

  return (
    <div className="flex min-h-screen bg-[#F7F6FA] text-[#171422]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#E8E5F0] bg-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-[#E8E5F0] px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#6D28D9] text-sm font-bold text-white">
            M
          </div>
          <span className="text-base font-bold tracking-tight text-[#171422] whitespace-nowrap">
            MEETMIND AI
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              route === item.id || (route === 'meeting-detail' && item.id === 'meetings');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#F3EEFD] text-[#4C1D95]'
                    : 'text-[#5E5A6E] hover:bg-[#F7F6FA] hover:text-[#171422]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`h-4 w-4 ${active ? 'text-[#6D28D9]' : 'text-[#8A8599]'}`} />
                  {item.label}
                </span>
                {item.badge && item.badge > 0 ? (
                  <span className="font-mono text-xs font-semibold text-[#6D28D9] tabular-nums">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#E8E5F0] p-4 text-xs leading-relaxed text-[#5E5A6E]">
          <p className="font-semibold text-[#171422]">Local Mode Active</p>
          <p className="mt-0.5">
            Saved in this browser. Cloud sync and Google Sign-In are not enabled.
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#171422]/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-16 items-center justify-between border-b border-[#E8E5F0] px-5">
              <span className="text-base font-bold tracking-tight text-[#171422]">MEETMIND AI</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-[#5E5A6E] hover:bg-[#F1EFF6]"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  route === item.id || (route === 'meeting-detail' && item.id === 'meetings');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active
                        ? 'bg-[#F3EEFD] text-[#4C1D95]'
                        : 'text-[#5E5A6E] hover:bg-[#F7F6FA] hover:text-[#171422]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </span>
                    {item.badge && item.badge > 0 ? (
                      <span className="font-mono text-xs font-semibold text-[#6D28D9]">
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-[#E8E5F0] p-4 text-xs text-[#5E5A6E]">
              Local Mode · Saved in this browser
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#E8E5F0] bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-[#5E5A6E] hover:bg-[#F1EFF6] lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="truncate text-sm font-medium text-[#5E5A6E]">
              MEETMIND AI /{' '}
              <span className="font-semibold text-[#171422]">
                {route === 'dashboard'
                  ? 'Dashboard'
                  : route === 'new-meeting'
                    ? 'New Meeting'
                    : route === 'meetings'
                      ? 'Meeting History'
                      : route === 'meeting-detail'
                        ? 'Meeting Report'
                        : route === 'tasks'
                          ? 'Tasks'
                          : route === 'ai-tools'
                            ? 'AI Tools'
                            : route === 'notifications'
                              ? 'Notifications'
                              : 'Privacy & Security'}
              </span>
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <span className="hidden text-xs text-[#5E5A6E] sm:inline whitespace-nowrap">
              Local browser storage
            </span>
            <button
              type="button"
              onClick={() => handleNavigate('new-meeting')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#6D28D9] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#5B21B6] whitespace-nowrap"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              New Meeting
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {route === 'dashboard' && (
            <DashboardView
              meetings={meetings}
              tasks={tasks}
              upcomingDays={prefs.upcomingDeadlineDays}
              onNavigate={handleNavigate}
              onOpenMeeting={handleOpenMeeting}
              onLoadSample={handleLoadSampleFromDashboard}
            />
          )}

          {route === 'new-meeting' && (
            <NewMeetingView
              geminiConfigured={health ? health.geminiConfigured : true}
              onMeetingCreated={handleMeetingCreated}
              onNotifyError={(title, message) => {
                pushToast('error', title, message);
                if (prefs.notifyAiEvents) {
                  pushNotification({
                    type: 'ai_error',
                    title,
                    message,
                  });
                }
              }}
            />
          )}

          {route === 'meetings' && (
            <MeetingsHistoryView
              meetings={meetings}
              tasks={tasks}
              onOpenMeeting={handleOpenMeeting}
              onUpdateMeeting={handleUpdateMeeting}
              onDeleteMeeting={handleDeleteMeeting}
              onNavigateNew={() => handleNavigate('new-meeting')}
            />
          )}

          {route === 'meeting-detail' && selectedMeeting && (
            <MeetingDetailView
              meeting={selectedMeeting}
              tasks={tasks.filter((t) => t.meetingId === selectedMeeting.id)}
              onBack={() => handleNavigate('meetings')}
              onUpdateMeeting={handleUpdateMeeting}
              onReplaceMeetingTasks={handleReplaceMeetingTasks}
              onUpdateTask={handleUpdateTask}
              onDeleteMeeting={handleDeleteMeeting}
              onOpenFollowUp={(id) => {
                setFollowUpMeetingId(id);
                setAiInitialTab('followup');
                handleNavigate('ai-tools');
              }}
              onNotify={pushToast}
            />
          )}

          {route === 'meeting-detail' && !selectedMeeting && (
            <div className="rounded-xl border border-[#E8E5F0] bg-white p-10 text-center">
              <p className="text-sm text-[#5E5A6E]">Meeting not found.</p>
              <button
                type="button"
                onClick={() => handleNavigate('meetings')}
                className="mt-3 rounded-lg bg-[#6D28D9] px-4 py-2 text-xs font-medium text-white"
              >
                Back to History
              </button>
            </div>
          )}

          {route === 'tasks' && (
            <TasksView
              tasks={tasks}
              meetings={meetings}
              onCreateTask={handleCreateTask}
              onUpdateTask={handleUpdateTask}
              onDeleteTask={handleDeleteTask}
            />
          )}

          {route === 'ai-tools' && (
            <AiToolsView
              meetings={meetings}
              tasks={tasks}
              initialTab={aiInitialTab}
              initialMeetingId={followUpMeetingId}
              onOpenMeeting={handleOpenMeeting}
              onNotify={pushToast}
            />
          )}

          {route === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              prefs={prefs}
              onUpdatePrefs={setPrefs}
              onMarkAllRead={() =>
                setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
              }
              onClearAll={() => setNotifications([])}
              onOpenMeeting={handleOpenMeeting}
            />
          )}

          {route === 'privacy' && (
            <PrivacyView
              meetings={meetings}
              tasks={tasks}
              geminiConfigured={health ? health.geminiConfigured : true}
              onDeleteAll={handleDeleteAll}
              onOpenMeetings={() => handleNavigate('meetings')}
            />
          )}
        </main>
      </div>

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
