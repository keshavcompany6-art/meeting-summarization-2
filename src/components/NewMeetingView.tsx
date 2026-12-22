import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileAudio,
  FileText,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  MeetingCategory,
  MeetingLanguage,
  MeetingRecord,
  TaskRecord,
} from '../types';
import { analyzeTranscript, transcribeAudioFile } from '../lib/api';
import { createId, getSampleTranscripts, getTodayIso } from '../lib/storage';

interface NewMeetingViewProps {
  geminiConfigured: boolean;
  onMeetingCreated: (meeting: MeetingRecord, extractedTasks: TaskRecord[]) => void;
  onNotifyError: (title: string, message: string) => void;
}

const ACCEPTED_EXTENSIONS = ['.mp3', '.wav', '.m4a', '.webm', '.ogg', '.aac', '.flac'];
const MAX_AUDIO_MB = 20;

const CATEGORIES: MeetingCategory[] = [
  'Academic / IGNITE',
  'Product',
  'Engineering',
  'Operations',
  'Client',
  'Strategy',
  'General',
];

const LANGUAGES: MeetingLanguage[] = ['English', 'Telugu', 'Telugu-English (Mixed)'];

export function NewMeetingView({
  geminiConfigured,
  onMeetingCreated,
  onNotifyError,
}: NewMeetingViewProps) {
  const [inputMode, setInputMode] = useState<'audio' | 'manual' | 'sample'>('audio');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [description, setDescription] = useState('');
  const [language, setLanguage] = useState<MeetingLanguage>('English');
  const [category, setCategory] = useState<MeetingCategory>('Academic / IGNITE');
  const [participantsText, setParticipantsText] = useState('');
  const [consentConfirmed, setConsentConfirmed] = useState(false);

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioMetaNote, setAudioMetaNote] = useState('');
  const [audioError, setAudioError] = useState('');

  const [transcript, setTranscript] = useState('');
  const [sourceType, setSourceType] = useState<'audio' | 'manual' | 'sample_en' | 'sample_te'>('manual');
  const [isSample, setIsSample] = useState(false);

  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcribeError, setTranscribeError] = useState('');

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const validateAndSelectFile = (file: File | null) => {
    setAudioError('');
    setTranscribeError('');
    setAudioMetaNote('');
    if (!file) return;

    const ext = `.${(file.name.split('.').pop() || '').toLowerCase()}`;
    const isAllowedExt = ACCEPTED_EXTENSIONS.includes(ext);
    const isAllowedMime =
      file.type.startsWith('audio/') || file.type === 'video/webm' || file.type === 'application/ogg';

    if (!isAllowedExt && !isAllowedMime) {
      setAudioError('Unsupported file format. Please choose MP3, WAV, M4A, WebM, OGG, AAC, or FLAC.');
      return;
    }

    if (file.size === 0) {
      setAudioError('The selected file is empty.');
      return;
    }

    if (file.size > MAX_AUDIO_MB * 1024 * 1024) {
      setAudioError(`File is larger than the ${MAX_AUDIO_MB} MB upload limit.`);
      return;
    }

    setAudioFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '));
    }
  };

  const handleTranscribe = async () => {
    setTranscribeError('');
    if (!audioFile) {
      setAudioError('Please select an audio file first.');
      return;
    }
    if (!consentConfirmed) {
      setTranscribeError('Please confirm recording permission before transcribing audio.');
      return;
    }

    setIsTranscribing(true);
    try {
      const result = await transcribeAudioFile({
        file: audioFile,
        language,
        consentConfirmed,
      });
      setTranscript(result.transcript);
      setSourceType('audio');
      setIsSample(false);
      setAudioMetaNote(result.processingNote);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Transcription failed.';
      setTranscribeError(msg);
      onNotifyError('Audio transcription failed', msg);
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleLoadSample = (kind: 'english' | 'telugu') => {
    const sample = getSampleTranscripts()[kind];
    setTitle(sample.title);
    setDate(sample.date);
    setDescription(sample.description);
    setLanguage(sample.language);
    setCategory(sample.category);
    setParticipantsText(sample.participants.join(', '));
    setTranscript(sample.transcript);
    setSourceType(kind === 'english' ? 'sample_en' : 'sample_te');
    setIsSample(true);
    setConsentConfirmed(true);
    setAudioFile(null);
    setAudioMetaNote('');
    setTranscribeError('');
    setAnalyzeError('');
  };

  const parseParticipants = (): string[] =>
    participantsText
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);

  const handleSaveWithoutAi = () => {
    setAnalyzeError('');
    if (!title.trim()) {
      setAnalyzeError('Please enter a meeting title.');
      return;
    }
    if (transcript.trim().length < 10) {
      setAnalyzeError('Please enter or transcribe meeting text (at least 10 characters).');
      return;
    }
    if (!consentConfirmed) {
      setAnalyzeError('Please confirm that you have permission to process this meeting.');
      return;
    }

    const now = new Date().toISOString();
    const record: MeetingRecord = {
      id: createId('mtg'),
      title: title.trim(),
      date: date || getTodayIso(),
      description: description.trim(),
      language,
      category,
      participants: parseParticipants(),
      transcript: transcript.trim(),
      sourceType,
      isSample,
      consentConfirmed: true,
      audioMeta: audioFile
        ? {
            fileName: audioFile.name,
            mimeType: audioFile.type || 'audio/unknown',
            sizeBytes: audioFile.size,
            processedInMemoryOnly: true,
          }
        : undefined,
      report: null,
      speakerMap: {},
      createdAt: now,
      updatedAt: now,
    };

    onMeetingCreated(record, []);
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setAnalyzeError('');

    if (!title.trim()) {
      setAnalyzeError('Please enter a meeting title.');
      return;
    }
    if (transcript.trim().length < 10) {
      setAnalyzeError(
        'Please transcribe your audio or paste a transcript (at least 10 characters) before analyzing.',
      );
      return;
    }
    if (!consentConfirmed) {
      setAnalyzeError('Please confirm that you have permission to process this meeting content.');
      return;
    }

    setIsAnalyzing(true);
    try {
      const participants = parseParticipants();
      const { report, actionItems } = await analyzeTranscript({
        title: title.trim(),
        date: date || getTodayIso(),
        language,
        participants,
        transcript: transcript.trim(),
      });

      const now = new Date().toISOString();
      const meetingId = createId('mtg');

      const record: MeetingRecord = {
        id: meetingId,
        title: title.trim(),
        date: date || getTodayIso(),
        description: description.trim(),
        language,
        category,
        participants,
        transcript: transcript.trim(),
        sourceType,
        isSample,
        consentConfirmed: true,
        audioMeta: audioFile
          ? {
              fileName: audioFile.name,
              mimeType: audioFile.type || 'audio/unknown',
              sizeBytes: audioFile.size,
              processedInMemoryOnly: true,
            }
          : undefined,
        report,
        speakerMap: {},
        createdAt: now,
        updatedAt: now,
      };

      const extractedTasks: TaskRecord[] = actionItems.map((item) => ({
        id: createId('tsk'),
        meetingId,
        meetingTitle: record.title,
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

      onMeetingCreated(record, extractedTasks);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Structured AI analysis failed.';
      setAnalyzeError(msg);
      onNotifyError('Meeting analysis failed', msg);
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#171422]">New Meeting</h1>
        <p className="mt-1 text-sm text-[#5E5A6E]">
          Upload an audio file, paste a manual transcript, or test with an English / Telugu sample.
        </p>
      </div>

      {!geminiConfigured && (
        <div className="flex items-start gap-3 rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] p-4 text-sm text-[#92400E]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            The server reported that <span className="font-mono font-medium">GEMINI_API_KEY</span>{' '}
            is not currently configured. You can still save transcripts manually, and AI
            transcription/analysis will work once the key is added in Settings &gt; Secrets.
          </p>
        </div>
      )}

      <form onSubmit={handleAnalyze} className="space-y-6">
        {/* Step 1: Meeting Metadata */}
        <section className="rounded-xl border border-[#E8E5F0] bg-white p-6">
          <h2 className="text-base font-semibold text-[#171422]">1. Meeting Details</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <label htmlFor="mtg-title" className="block text-xs font-medium text-[#5E5A6E]">
                Meeting Title *
              </label>
              <input
                id="mtg-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Weekly Product Sync or IGNITE 2026 Review"
                className="mt-1.5 w-full rounded-lg border border-[#E8E5F0] bg-white px-3.5 py-2.5 text-sm text-[#171422] focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15"
              />
            </div>

            <div>
              <label htmlFor="mtg-date" className="block text-xs font-medium text-[#5E5A6E]">
                Meeting Date *
              </label>
              <input
                id="mtg-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E8E5F0] bg-white px-3.5 py-2.5 font-mono text-sm text-[#171422] focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15"
              />
            </div>

            <div>
              <label htmlFor="mtg-lang" className="block text-xs font-medium text-[#5E5A6E]">
                Meeting Language
              </label>
              <select
                id="mtg-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value as MeetingLanguage)}
                className="mt-1.5 w-full rounded-lg border border-[#E8E5F0] bg-white px-3.5 py-2.5 text-sm text-[#171422] focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="mtg-cat" className="block text-xs font-medium text-[#5E5A6E]">
                Category (Optional)
              </label>
              <select
                id="mtg-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as MeetingCategory)}
                className="mt-1.5 w-full rounded-lg border border-[#E8E5F0] bg-white px-3.5 py-2.5 text-sm text-[#171422] focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="mtg-participants" className="block text-xs font-medium text-[#5E5A6E]">
                Participants (comma-separated)
              </label>
              <input
                id="mtg-participants"
                type="text"
                value={participantsText}
                onChange={(e) => setParticipantsText(e.target.value)}
                placeholder="e.g., Ananya Rao, Karthik Nair, Priya Menon"
                className="mt-1.5 w-full rounded-lg border border-[#E8E5F0] bg-white px-3.5 py-2.5 text-sm text-[#171422] focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15"
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="mtg-desc" className="block text-xs font-medium text-[#5E5A6E]">
                Description / Agenda (Optional)
              </label>
              <input
                id="mtg-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief context or meeting agenda"
                className="mt-1.5 w-full rounded-lg border border-[#E8E5F0] bg-white px-3.5 py-2.5 text-sm text-[#171422] focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15"
              />
            </div>
          </div>
        </section>

        {/* Step 2: Content Input */}
        <section className="rounded-xl border border-[#E8E5F0] bg-white p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-semibold text-[#171422]">2. Meeting Content</h2>
            <div className="inline-flex rounded-lg bg-[#F1EFF6] p-1">
              {[
                { id: 'audio' as const, label: 'Audio Upload' },
                { id: 'manual' as const, label: 'Manual Transcript' },
                { id: 'sample' as const, label: 'Sample Demo' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setInputMode(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    inputMode === tab.id
                      ? 'bg-white text-[#171422] shadow-sm'
                      : 'text-[#5E5A6E] hover:text-[#171422]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Consent Checkbox */}
          <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-lg border border-[#E8E5F0] bg-[#F7F6FA] p-3.5 text-xs leading-relaxed text-[#5E5A6E]">
            <input
              type="checkbox"
              checked={consentConfirmed}
              onChange={(e) => setConsentConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#D5D0E3] accent-[#6D28D9]"
            />
            <span>
              <strong className="font-semibold text-[#171422]">Recording permission required:</strong>{' '}
              I confirm that I have permission from all participants to process this meeting
              recording or transcript using server-side Gemini AI.
            </span>
          </label>

          {/* Audio Upload Mode */}
          {inputMode === 'audio' && (
            <div className="mt-5 space-y-4">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  validateAndSelectFile(e.dataTransfer.files?.[0] || null);
                }}
                onClick={() => fileInputRef.current?.click()}
                className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#D5D0E3] bg-[#F7F6FA]/60 px-6 py-8 text-center transition-colors hover:border-[#6D28D9] hover:bg-[#F3EEFD]/40"
              >
                <Upload className="h-6 w-6 text-[#6D28D9]" />
                <p className="mt-2 text-sm font-medium text-[#171422]">
                  {audioFile ? audioFile.name : 'Click to upload or drag & drop meeting audio'}
                </p>
                <p className="mt-1 text-xs text-[#5E5A6E]">
                  MP3, WAV, M4A, WebM, OGG, AAC, FLAC · Max {MAX_AUDIO_MB} MB · Memory-only processing
                </p>
                {audioFile && (
                  <p className="mt-2 font-mono text-xs text-[#6D28D9] tabular-nums">
                    {(audioFile.size / (1024 * 1024)).toFixed(2)} MB · {audioFile.type || 'audio'}
                  </p>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,.mp3,.wav,.m4a,.webm,.ogg,.aac,.flac"
                  className="sr-only"
                  onChange={(e) => validateAndSelectFile(e.target.files?.[0] || null)}
                />
              </div>

              {audioError && (
                <div className="flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{audioError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={!audioFile || isTranscribing || !consentConfirmed}
                  onClick={handleTranscribe}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#6D28D9] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#5B21B6] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                >
                  {isTranscribing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Transcribing Audio...
                    </>
                  ) : (
                    <>
                      <FileAudio className="h-4 w-4" />
                      Transcribe with Gemini
                    </>
                  )}
                </button>
                {audioFile && !isTranscribing && (
                  <button
                    type="button"
                    onClick={() => {
                      setAudioFile(null);
                      setAudioError('');
                      setTranscribeError('');
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="rounded-lg border border-[#E8E5F0] px-3 py-2 text-xs font-medium text-[#5E5A6E] hover:bg-[#F7F6FA]"
                  >
                    Clear file
                  </button>
                )}
              </div>

              {transcribeError && (
                <div className="flex flex-col gap-2 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] p-3.5 text-xs text-[#B91C1C] sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{transcribeError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleTranscribe}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[#DC2626]/40 bg-white px-3 py-1.5 font-medium text-[#B91C1C] hover:bg-[#FEF2F2] whitespace-nowrap"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry
                  </button>
                </div>
              )}

              {audioMetaNote && (
                <div className="flex items-start gap-2 rounded-lg border border-[#059669]/30 bg-[#ECFDF5] p-3 text-xs text-[#065F46]">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{audioMetaNote}</span>
                </div>
              )}
            </div>
          )}

          {/* Sample Demo Mode */}
          {inputMode === 'sample' && (
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[#E8E5F0] bg-[#F7F6FA] p-4">
                <p className="text-xs font-medium text-[#6D28D9]">Sample Demonstration Data</p>
                <h3 className="mt-1 text-sm font-semibold text-[#171422]">
                  English Sprint Review Transcript
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#5E5A6E]">
                  Multi-speaker IGNITE 2026 review featuring finalized decisions, a tentative
                  suggestion, explicit deadlines, and an unresolved ownership question.
                </p>
                <button
                  type="button"
                  onClick={() => handleLoadSample('english')}
                  className="mt-3 rounded-lg border border-[#E8E5F0] bg-white px-3.5 py-2 text-xs font-medium text-[#171422] transition-colors hover:bg-[#F3EEFD] hover:text-[#4C1D95]"
                >
                  Load English Sample
                </button>
              </div>

              <div className="rounded-xl border border-[#E8E5F0] bg-[#F7F6FA] p-4">
                <p className="text-xs font-medium text-[#6D28D9]">Sample Demonstration Data</p>
                <h3 className="mt-1 text-sm font-semibold text-[#171422]">
                  Telugu-English Mixed Review Transcript
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#5E5A6E]">
                  Code-switched Telugu and English project discussion testing script fidelity,
                  speaker attribution, dates, and action-item extraction.
                </p>
                <button
                  type="button"
                  onClick={() => handleLoadSample('telugu')}
                  className="mt-3 rounded-lg border border-[#E8E5F0] bg-white px-3.5 py-2 text-xs font-medium text-[#171422] transition-colors hover:bg-[#F3EEFD] hover:text-[#4C1D95]"
                >
                  Load Telugu-English Sample
                </button>
              </div>
            </div>
          )}

          {/* Editable Transcript Review Box (always visible so users can review/edit before analysis) */}
          <div className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="mtg-transcript" className="text-xs font-medium text-[#5E5A6E]">
                Editable Transcript (Review & edit before running AI analysis)
                {isSample && (
                  <span className="ml-2 font-semibold text-[#6D28D9]">· Sample Data</span>
                )}
              </label>
              <span className="font-mono text-xs text-[#8A8599] tabular-nums">
                {transcript.trim().split(/\s+/).filter(Boolean).length} words
              </span>
            </div>
            <textarea
              id="mtg-transcript"
              rows={11}
              value={transcript}
              onChange={(e) => {
                setTranscript(e.target.value);
                if (sourceType === 'audio' && !transcript) setSourceType('manual');
              }}
              placeholder="Paste your meeting transcript here (English, Telugu, or mixed), or transcribe an uploaded audio file above..."
              className="mt-1.5 w-full rounded-lg border border-[#E8E5F0] bg-white p-3.5 text-sm leading-relaxed text-[#171422] focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15"
            />
          </div>
        </section>

        {analyzeError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] p-4 text-sm text-[#B91C1C]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{analyzeError}</span>
          </div>
        )}

        {/* Submit Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#5E5A6E]">
            <CheckCircle2 className="h-4 w-4 text-[#059669]" />
            <span>Gemini requests run server-side with storage disabled.</span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isAnalyzing || isTranscribing}
              onClick={handleSaveWithoutAi}
              className="inline-flex items-center gap-2 rounded-lg border border-[#E8E5F0] bg-white px-4 py-2.5 text-sm font-medium text-[#171422] transition-colors hover:bg-[#F1EFF6] disabled:opacity-50 whitespace-nowrap"
            >
              <FileText className="h-4 w-4" />
              Save Transcript Only
            </button>
            <button
              type="submit"
              disabled={isAnalyzing || isTranscribing}
              className="inline-flex items-center gap-2 rounded-lg bg-[#6D28D9] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#5B21B6] disabled:opacity-50 whitespace-nowrap"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Analyzing Transcript...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Analyze & Create Report
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
