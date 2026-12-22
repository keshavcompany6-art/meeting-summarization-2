import type {
  ComparisonResult,
  ExtractedActionItem,
  FollowUpResult,
  InsightsResult,
  MeetingLanguage,
  MeetingRecord,
  MeetingReport,
  SearchResult,
  ServerHealth,
  TaskRecord,
} from '../types';

async function parseErrorResponse(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (data && typeof data.error === 'string' && data.error.trim()) {
      return data.error;
    }
  } catch {
    // Fallback to HTTP status message
  }
  return `Request failed with status ${res.status}.`;
}

export async function fetchHealth(): Promise<ServerHealth> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new Error(await parseErrorResponse(res));
  }
  return res.json();
}

export async function transcribeAudioFile(params: {
  file: File;
  language: MeetingLanguage;
  consentConfirmed: boolean;
}): Promise<{
  transcript: string;
  language: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  modelUsed: string;
  processingNote: string;
}> {
  const formData = new FormData();
  formData.append('audio', params.file);
  formData.append('language', params.language);
  formData.append('consentConfirmed', String(params.consentConfirmed));

  const res = await fetch('/api/transcribe', {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    throw new Error(await parseErrorResponse(res));
  }
  return res.json();
}

export async function analyzeTranscript(params: {
  title: string;
  date: string;
  language: MeetingLanguage;
  participants: string[];
  transcript: string;
}): Promise<{ report: MeetingReport; actionItems: ExtractedActionItem[] }> {
  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  if (!res.ok) {
    throw new Error(await parseErrorResponse(res));
  }
  return res.json();
}

export async function runAiMeetingSearch(
  question: string,
  meetings: MeetingRecord[],
): Promise<SearchResult> {
  const res = await fetch('/api/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question,
      meetings: meetings.slice(0, 30).map((m) => ({
        id: m.id,
        title: m.title,
        date: m.date,
        language: m.language,
        summary: m.report?.executiveSummary ?? [],
        decisions: m.report?.finalDecisions.map((d) => `${d.status}: ${d.decision}`) ?? [],
        unresolved: m.report?.unresolvedQuestions.map((u) => u.question) ?? [],
        transcriptSnippet: m.transcript.slice(0, 7000),
      })),
    }),
  });

  if (!res.ok) {
    throw new Error(await parseErrorResponse(res));
  }
  return res.json();
}

export async function runMeetingComparison(
  meetingA: MeetingRecord,
  tasksA: TaskRecord[],
  meetingB: MeetingRecord,
  tasksB: TaskRecord[],
): Promise<ComparisonResult> {
  const mapMeeting = (m: MeetingRecord, tasks: TaskRecord[]) => ({
    title: m.title,
    date: m.date,
    summary: m.report?.executiveSummary ?? [],
    decisions: m.report?.finalDecisions.map((d) => `[${d.status}] ${d.decision}`) ?? [],
    tasks: tasks.map((t) => `${t.description} (${t.assignedTo}, ${t.status})`),
    unresolved: m.report?.unresolvedQuestions.map((u) => u.question) ?? [],
    transcriptSnippet: m.transcript.slice(0, 10000),
  });

  const res = await fetch('/api/compare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      meetingA: mapMeeting(meetingA, tasksA),
      meetingB: mapMeeting(meetingB, tasksB),
    }),
  });

  if (!res.ok) {
    throw new Error(await parseErrorResponse(res));
  }
  return res.json();
}

export async function generateFollowUpDraft(params: {
  meeting: MeetingRecord;
  tasks: TaskRecord[];
  format: 'email' | 'whatsapp' | 'slack';
  tone: 'formal' | 'concise' | 'friendly';
}): Promise<FollowUpResult> {
  const res = await fetch('/api/followup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      meetingTitle: params.meeting.title,
      meetingDate: params.meeting.date,
      language: params.meeting.language,
      summary: params.meeting.report?.executiveSummary ?? [],
      decisions:
        params.meeting.report?.finalDecisions
          .filter((d) => d.status === 'finalized')
          .map((d) => d.decision) ?? [],
      tasks: params.tasks
        .filter((t) => t.confirmationStatus !== 'rejected')
        .map((t) => ({
          description: t.description,
          assignedTo: t.assignedTo,
          deadline: t.deadline,
          priority: t.priority,
          status: t.status,
        })),
      format: params.format,
      tone: params.tone,
    }),
  });

  if (!res.ok) {
    throw new Error(await parseErrorResponse(res));
  }
  return res.json();
}

export async function runCrossMeetingInsights(
  meetings: MeetingRecord[],
  taskStats: { total: number; completed: number; pending: number; overdue: number },
): Promise<InsightsResult> {
  const res = await fetch('/api/insights', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      meetings: meetings.slice(0, 40).map((m) => ({
        title: m.title,
        date: m.date,
        themes: m.report?.discussionPoints.map((d) => d.topic) ?? [],
        unresolved: m.report?.unresolvedQuestions.map((u) => u.question) ?? [],
        summary: m.report?.executiveSummary ?? [],
      })),
      taskStats,
    }),
  });

  if (!res.ok) {
    throw new Error(await parseErrorResponse(res));
  }
  return res.json();
}
