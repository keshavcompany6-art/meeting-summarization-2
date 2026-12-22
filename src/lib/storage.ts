import type {
  MeetingRecord,
  NotificationItem,
  ReminderPreferences,
  TaskRecord,
} from '../types';

const KEYS = {
  meetings: 'meetmind_ai_meetings_v1',
  tasks: 'meetmind_ai_tasks_v1',
  notifications: 'meetmind_ai_notifications_v1',
  prefs: 'meetmind_ai_prefs_v1',
} as const;

export const DEFAULT_PREFS: ReminderPreferences = {
  upcomingDeadlineDays: 3,
  notifyNewTasks: true,
  notifyOverdue: true,
  notifyCompleted: true,
  notifyAiEvents: true,
  retentionPolicyNoteAcknowledged: false,
};

export function createId(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadMeetings(): MeetingRecord[] {
  const list = safeRead<MeetingRecord[]>(KEYS.meetings, []);
  return Array.isArray(list) ? list : [];
}

export function saveMeetings(meetings: MeetingRecord[]): boolean {
  return safeWrite(KEYS.meetings, meetings);
}

export function loadTasks(): TaskRecord[] {
  const list = safeRead<TaskRecord[]>(KEYS.tasks, []);
  return Array.isArray(list) ? list : [];
}

export function saveTasks(tasks: TaskRecord[]): boolean {
  return safeWrite(KEYS.tasks, tasks);
}

export function loadNotifications(): NotificationItem[] {
  const list = safeRead<NotificationItem[]>(KEYS.notifications, []);
  return Array.isArray(list) ? list : [];
}

export function saveNotifications(items: NotificationItem[]): boolean {
  return safeWrite(KEYS.notifications, items.slice(0, 100));
}

export function loadPreferences(): ReminderPreferences {
  const raw = safeRead<Partial<ReminderPreferences>>(KEYS.prefs, {});
  return { ...DEFAULT_PREFS, ...raw };
}

export function savePreferences(prefs: ReminderPreferences): boolean {
  return safeWrite(KEYS.prefs, prefs);
}

export function clearAllLocalData(): void {
  Object.values(KEYS).forEach((key) => {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage access errors
    }
  });
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isTaskOverdue(task: TaskRecord): boolean {
  if (task.status === 'Completed' || task.confirmationStatus === 'rejected') return false;
  if (!task.deadline || !/^\d{4}-\d{2}-\d{2}$/.test(task.deadline)) return false;
  return task.deadline < getTodayIso();
}

export function isTaskUpcoming(task: TaskRecord, withinDays: number): boolean {
  if (task.status === 'Completed' || task.confirmationStatus === 'rejected') return false;
  if (!task.deadline || !/^\d{4}-\d{2}-\d{2}$/.test(task.deadline)) return false;
  const today = new Date(`${getTodayIso()}T00:00:00`);
  const due = new Date(`${task.deadline}T00:00:00`);
  const diffDays = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  return diffDays >= 0 && diffDays <= withinDays;
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return 'Not set';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const dt = new Date(`${dateStr}T00:00:00`);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
  }
  return dateStr;
}

export function getSampleTranscripts() {
  return {
    english: {
      title: '[SAMPLE] IGNITE 2026 Sprint Review & Demo Readiness',
      date: getTodayIso(),
      description:
        'Sample demonstration transcript covering final UI polish, bilingual transcription testing, PDF export QA, and presentation rehearsal.',
      language: 'English' as const,
      category: 'Academic / IGNITE' as const,
      participants: ['Ananya Rao', 'Karthik Nair', 'Priya Menon', 'Rohan Verma'],
      transcript: `Speaker 1 (Ananya Rao): Welcome everyone to our IGNITE 2026 sprint review. Our goal today is to lock down the final demo scope for MeetMind AI before Friday's dry run.
Speaker 2 (Karthik Nair): The Express backend now handles audio uploads in memory up to 20 MB and sends them directly to Gemini transcription without writing files to disk. I still need to test long M4A files from mobile recorders.
Speaker 1 (Ananya Rao): Great. Let's decide that MP3, WAV, M4A, WebM, OGG, AAC, and FLAC remain our officially supported formats. Everyone okay with that? Yes, agreed—let's finalize that list.
Speaker 3 (Priya Menon): On the frontend, the dashboard analytics now read strictly from saved records. One announcement: the judges requested a live comparison between two meetings during our 8-minute pitch, so we should prepare two clean sample meetings.
Speaker 4 (Rohan Verma): I can finish the Telugu-English mixed sample transcript validation by 2026-12-26. Also, someone mentioned adding automated email reminders—are we committing to that or keeping reminders in-app only for this showcase?
Speaker 1 (Ananya Rao): Let's keep reminders strictly in-app for IGNITE 2026. Email delivery is just a tentative suggestion for a future release after SMTP or a transactional provider is configured.
Speaker 2 (Karthik Nair): I will run full M4A and FLAC upload tests by 2026-12-25 and share the error-handling report with Ananya.
Speaker 3 (Priya Menon): I will prepare the final exported PDF sample report and verify readability on projector resolution before 2026-12-27.
Speaker 4 (Rohan Verma): Wait—who is owning the updated architecture diagram slide for the pitch deck? We haven't confirmed that yet.
Speaker 1 (Ananya Rao): Good catch. Let's leave the pitch deck diagram assignment open to confirm during tomorrow's standup. Meeting adjourned.`,
    },
    telugu: {
      title: '[SAMPLE] IGNITE 2026 తెలుగు-ఇంగ్లీష్ ప్రాజెక్ట్ రివ్యూ',
      date: getTodayIso(),
      description:
        'Sample mixed Telugu-English demonstration transcript testing bilingual context preservation, speaker attribution, and action-item extraction.',
      language: 'Telugu-English (Mixed)' as const,
      category: 'Academic / IGNITE' as const,
      participants: ['శ్రావ్య రెడ్డి (Sravya)', 'వంశీ కృష్ణ (Vamsi)', 'దీపిక (Deepika)'],
      transcript: `Speaker 1 (Sravya): అందరికీ నమస్కారం. ఈ రోజు మీటింగ్‌లో మనం IGNITE 2026 డెమో కోసం MeetMind AI ప్రాజెక్ట్ ప్రోగ్రెస్‌ని రివ్యూ చేద్దాం.
Speaker 2 (Vamsi): బ్యాకెండ్‌లో audio transcription ఇప్పుడు Gemini API ద్వారా memory-only గా నడుస్తోంది. తెలుగు మరియు English mixed audio test చేయడం చాలా బాగా పనిచేస్తోంది, కానీ noisy classroom recordings ఇంకా చెక్ చేయాలి.
Speaker 3 (Deepika): Dashboard లో మొత్తం statistics real saved data నుండే వస్తున్నాయి. ఒక ముఖ్యమైన ప్రకటన: డిపార్ట్‌మెంట్ రివ్యూ మీటింగ్ డిసెంబర్ 28న ఉదయం 10 గంటలకు ఫిక్స్ అయింది.
Speaker 1 (Sravya): సరే, మనమందరం ఒక్క విషయం ఫైనలైజ్ చేద్దాం — ప్రాజెక్ట్ డెమోలో కచ్చితంగా ఒక Telugu-English sample transcript మరియు ఒక English sample transcript రెండూ చూపిద్దాం.
Speaker 2 (Vamsi): నేను 2026-12-25 లోపు noisy classroom audio sample పరీక్షించి, error messages స్పష్టంగా ఉన్నాయో లేదో చెక్ చేస్తాను.
Speaker 3 (Deepika): PDF export లో తెలుగు అక్షరాలు మరియు English action items సరిగ్గా render అవుతున్నాయో లేదో నేను 2026-12-26 నాటికి verify చేస్తాను.
Speaker 1 (Sravya): Cloud Firestore sync గురించి అడిగారు కదా — ప్రస్తుతానికి Firebase decline చేసినప్పుడు Local Mode స్పష్టంగా లేబుల్ చేసి చూపించడం మంచిది. Future లో కావాలంటే enable చేయవచ్చు.
Speaker 2 (Vamsi): Presentation లో speaker labels rename చేసే ఫీచర్ ఎవరు demo చేస్తారో ఇంకా decide కాలేదు.
Speaker 1 (Sravya): అవును, అది రేపు standup లో finalize చేద్దాం. అలాగే ఒక suggestion — live recording option భవిష్యత్తులో add చేయవచ్చు, కానీ ఇప్పటికీ upload మరియు manual paste పైనే ఫోకస్ చేద్దాం.`,
    },
  };
}
