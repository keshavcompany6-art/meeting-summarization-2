import { useState } from 'react';
import { Download, HardDrive, Lock, ShieldCheck, Trash2 } from 'lucide-react';
import type { MeetingRecord, TaskRecord } from '../types';
import { exportFullBackupJson } from '../lib/exports';
import { ConfirmDialog } from './ConfirmDialog';

interface PrivacyViewProps {
  meetings: MeetingRecord[];
  tasks: TaskRecord[];
  geminiConfigured: boolean;
  onDeleteAll: () => void;
  onOpenMeetings: () => void;
}

export function PrivacyView({
  meetings,
  tasks,
  geminiConfigured,
  onDeleteAll,
  onOpenMeetings,
}: PrivacyViewProps) {
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#171422]">Privacy & Security</h1>
        <p className="mt-1 text-sm text-[#5E5A6E]">
          Transparent data storage, recording consent, and audio handling policies for MEETMIND AI.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section className="rounded-xl border border-[#E8E5F0] bg-white p-6">
          <div className="flex items-center gap-2 text-[#6D28D9]">
            <HardDrive className="h-4 w-4" />
            <h2 className="text-base font-semibold text-[#171422]">Storage Mode: Local Browser</h2>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[#5E5A6E]">
            Firebase cloud sync and Google Sign-In are not enabled in this workspace. All meetings,
            transcripts, AI reports, and tasks are stored strictly in this browser’s{' '}
            <span className="font-mono text-xs">localStorage</span>. Cloud synchronization is not
            active.
          </p>
          <p className="mt-3 text-xs text-[#8A8599]">
            Current local records: {meetings.length} meeting{meetings.length === 1 ? '' : 's'} ·{' '}
            {tasks.length} task{tasks.length === 1 ? '' : 's'}
          </p>
        </section>

        <section className="rounded-xl border border-[#E8E5F0] bg-white p-6">
          <div className="flex items-center gap-2 text-[#6D28D9]">
            <Lock className="h-4 w-4" />
            <h2 className="text-base font-semibold text-[#171422]">Server-Side AI & Key Security</h2>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[#5E5A6E]">
            All Gemini API calls execute exclusively on the Express backend using environment
            secrets. No API keys are exposed in browser code. Every Gemini request passes{' '}
            <span className="font-mono text-xs">store: false</span> to opt out of server-side
            interaction retention.
          </p>
          <p className="mt-3 text-xs text-[#5E5A6E]">
            Backend key status:{' '}
            <span className={geminiConfigured ? 'font-semibold text-[#059669]' : 'font-semibold text-[#D97706]'}>
              {geminiConfigured ? 'Configured on server' : 'Not configured yet'}
            </span>
          </p>
        </section>

        <section className="rounded-xl border border-[#E8E5F0] bg-white p-6 md:col-span-2">
          <div className="flex items-center gap-2 text-[#6D28D9]">
            <ShieldCheck className="h-4 w-4" />
            <h2 className="text-base font-semibold text-[#171422]">
              Temporary Audio Retention Policy
            </h2>
          </div>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-[#5E5A6E]">
            <li>
              1. Recording consent confirmation is required before every audio transcription or AI
              analysis request.
            </li>
            <li>
              2. Uploaded audio files (max 20 MB) are buffered in server memory only and are never
              written to disk or saved in your browser database.
            </li>
            <li>
              3. After transcription finishes, the server zeroes the upload buffer and releases
              references in a <span className="font-mono text-xs">finally</span> block. However,
              MEETMIND AI does not claim forensically verified erasure across OS or Node.js runtime
              memory layers.
            </li>
            <li>
              4. Private transcript content and audio bytes are never printed to server logs.
            </li>
          </ul>
        </section>
      </div>

      {/* Data Controls */}
      <section className="rounded-xl border border-[#E8E5F0] bg-white p-6">
        <h2 className="text-base font-semibold text-[#171422]">Manage Your Saved Data</h2>
        <p className="mt-1 text-sm text-[#5E5A6E]">
          Export a complete JSON backup anytime, manage individual meetings from History, or wipe
          all local workspace records.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => exportFullBackupJson({ exportedAt: new Date().toISOString(), meetings, tasks })}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E8E5F0] bg-white px-4 py-2 text-sm font-medium text-[#171422] hover:bg-[#F1EFF6]"
          >
            <Download className="h-4 w-4" />
            Export JSON Backup
          </button>
          <button
            type="button"
            onClick={onOpenMeetings}
            className="rounded-lg border border-[#E8E5F0] bg-white px-4 py-2 text-sm font-medium text-[#171422] hover:bg-[#F1EFF6]"
          >
            Delete Individual Meetings
          </button>
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            disabled={meetings.length === 0 && tasks.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-[#DC2626] px-4 py-2 text-sm font-medium text-white hover:bg-[#B91C1C] disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
            Delete All Local Records
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Delete all local meetings and tasks?"
        description="This permanently removes all saved meetings, transcripts, AI reports, tasks, and notifications from this browser's localStorage. Export a JSON backup first if you want to keep a copy."
        confirmLabel="Delete Everything"
        destructive
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          setConfirmClearOpen(false);
          onDeleteAll();
        }}
      />
    </div>
  );
}
