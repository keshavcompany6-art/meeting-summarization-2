export type MeetingLanguage = 'English' | 'Telugu' | 'Telugu-English (Mixed)';

export type MeetingCategory =
  | 'Product'
  | 'Engineering'
  | 'Academic / IGNITE'
  | 'Operations'
  | 'Client'
  | 'Strategy'
  | 'General';

export type TaskPriority = 'High' | 'Medium' | 'Low';
export type TaskStatus = 'Pending' | 'In Progress' | 'Completed';
export type ConfidenceLevel = 'high' | 'medium' | 'low';
export type ConfirmationStatus = 'confirmed' | 'needs_review' | 'rejected' | 'manual';

export interface DiscussionPoint {
  topic: string;
  details: string;
  uncertaintyNote?: string;
}

export interface MeetingDecision {
  decision: string;
  status: 'finalized' | 'tentative_suggestion';
  owner?: string;
  supportingSentence: string;
  needsReview: boolean;
}

export interface MeetingAnnouncement {
  announcement: string;
  supportingSentence: string;
}

export interface FollowUpRequirement {
  requirement: string;
  owner?: string;
  supportingSentence: string;
  needsReview: boolean;
}

export interface SpeakerInfo {
  id: string;
  label: string;
  displayName: string;
  possibleName?: string;
  confidence: ConfidenceLevel;
  note?: string;
}

export interface ImportantDateItem {
  dateText: string;
  context: string;
  supportingSentence: string;
}

export interface UnresolvedQuestion {
  question: string;
  context?: string;
  supportingSentence: string;
}

export interface ExtractedActionItem {
  description: string;
  assignedTo: string;
  priority: TaskPriority;
  deadline: string;
  confidence: ConfidenceLevel;
  needsReview: boolean;
  supportingSentence: string;
}

export interface MeetingReport {
  executiveSummary: string[];
  discussionPoints: DiscussionPoint[];
  finalDecisions: MeetingDecision[];
  announcements: MeetingAnnouncement[];
  followUpRequirements: FollowUpRequirement[];
  speakers: SpeakerInfo[];
  importantDates: ImportantDateItem[];
  unresolvedQuestions: UnresolvedQuestion[];
  modelUsed: string;
  analyzedAt: string;
}

export interface MeetingRecord {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  description: string;
  language: MeetingLanguage;
  category: MeetingCategory;
  participants: string[];
  transcript: string;
  sourceType: 'audio' | 'manual' | 'sample_en' | 'sample_te';
  isSample: boolean;
  consentConfirmed: boolean;
  audioMeta?: {
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    processedInMemoryOnly: boolean;
  };
  report: MeetingReport | null;
  speakerMap: Record<string, string>; // original label -> renamed label
  createdAt: string;
  updatedAt: string;
}

export interface TaskRecord {
  id: string;
  meetingId: string | null;
  meetingTitle: string;
  description: string;
  assignedTo: string;
  priority: TaskPriority;
  deadline: string; // YYYY-MM-DD or empty
  status: TaskStatus;
  confidence: ConfidenceLevel;
  confirmationStatus: ConfirmationStatus;
  supportingSentence: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  type: 'task_new' | 'deadline_upcoming' | 'task_overdue' | 'task_completed' | 'ai_error' | 'report_ready';
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  targetRoute?: AppRoute;
  meetingId?: string;
}

export interface ReminderPreferences {
  upcomingDeadlineDays: number;
  notifyNewTasks: boolean;
  notifyOverdue: boolean;
  notifyCompleted: boolean;
  notifyAiEvents: boolean;
  retentionPolicyNoteAcknowledged: boolean;
}

export type AppRoute =
  | 'dashboard'
  | 'new-meeting'
  | 'meetings'
  | 'meeting-detail'
  | 'tasks'
  | 'ai-tools'
  | 'notifications'
  | 'privacy';

export interface ServerHealth {
  ok: boolean;
  geminiConfigured: boolean;
  transcriptionModel: string;
  analysisModel: string;
  storageMode: 'local';
}

export interface SearchResult {
  answer: string;
  citations: {
    meetingId: string;
    meetingTitle: string;
    date: string;
    excerpt: string;
  }[];
  caveat?: string;
}

export interface ComparisonResult {
  overview: string;
  sharedThemes: string[];
  decisionChanges: {
    topic: string;
    meetingAState: string;
    meetingBState: string;
    note: string;
  }[];
  carriedOverOrRelatedTasks: {
    item: string;
    statusNote: string;
  }[];
  newCommitmentsInB: string[];
  resolvedItems: string[];
  persistentUnresolved: string[];
}

export interface InsightsResult {
  summary: string;
  recurringThemes: {
    theme: string;
    mentions: number;
    meetingTitles: string[];
    detail: string;
  }[];
  repeatedUnresolvedTopics: {
    topic: string;
    meetingTitles: string[];
    riskNote: string;
  }[];
  productivityObservations: string[];
}

export interface FollowUpResult {
  subject: string;
  body: string;
  disclaimer: string;
}
