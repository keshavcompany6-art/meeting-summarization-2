import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const MAX_AUDIO_BYTES = 20 * 1024 * 1024; // 20 MB
const TRANSCRIPTION_MODEL = 'gemini-3.5-transcribe';
const ANALYSIS_MODEL = 'gemini-helium';

// Shared server-side Gemini client for text & structured analysis.
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for gemini-3.5-transcribe per SDK requirements.
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ALLOWED_AUDIO_MIME_MAP: Record<string, string> = {
  'audio/mpeg': 'audio/mp3',
  'audio/mp3': 'audio/mp3',
  'audio/wav': 'audio/wav',
  'audio/x-wav': 'audio/wav',
  'audio/wave': 'audio/wav',
  'audio/mp4': 'audio/mp4',
  'audio/m4a': 'audio/m4a',
  'audio/x-m4a': 'audio/m4a',
  'audio/aac': 'audio/aac',
  'audio/x-aac': 'audio/aac',
  'audio/webm': 'audio/webm',
  'video/webm': 'audio/webm',
  'audio/ogg': 'audio/ogg',
  'application/ogg': 'audio/ogg',
  'audio/flac': 'audio/flac',
  'audio/x-flac': 'audio/flac',
};

const EXT_TO_MIME: Record<string, string> = {
  '.mp3': 'audio/mp3',
  '.wav': 'audio/wav',
  '.m4a': 'audio/m4a',
  '.mp4': 'audio/mp4',
  '.webm': 'audio/webm',
  '.ogg': 'audio/ogg',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
};

function resolveAudioMime(file: Express.Multer.File): string | null {
  const rawMime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
  if (rawMime && ALLOWED_AUDIO_MIME_MAP[rawMime]) {
    return ALLOWED_AUDIO_MIME_MAP[rawMime];
  }
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (ext && EXT_TO_MIME[ext]) {
    return EXT_TO_MIME[ext];
  }
  return null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_AUDIO_BYTES,
    files: 1,
  },
});

// Simple sliding-window per-IP rate limiter for API routes.
interface RateBucket {
  timestamps: number[];
}
const rateBuckets = new Map<string, RateBucket>();

function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key) || { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);
    if (bucket.timestamps.length >= maxRequests) {
      res.status(429).json({
        error: 'Rate limit exceeded. Please wait a moment and try again.',
        code: 'RATE_LIMITED',
      });
      return;
    }
    bucket.timestamps.push(now);
    rateBuckets.set(key, bucket);
    next();
  };
}

// Periodic cleanup of expired rate limiter buckets.
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of rateBuckets.entries()) {
    bucket.timestamps = bucket.timestamps.filter((t) => now - t < 5 * 60 * 1000);
    if (bucket.timestamps.length === 0) {
      rateBuckets.delete(key);
    }
  }
}, 5 * 60 * 1000).unref();

function ensureGeminiConfigured(res: Response): boolean {
  if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_API_KEY.trim()) {
    res.status(503).json({
      error:
        'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets and retry.',
      code: 'GEMINI_KEY_MISSING',
    });
    return false;
  }
  return true;
}

function mapGeminiError(err: unknown): { status: number; message: string; code: string } {
  const rawMessage = err instanceof Error ? err.message : String(err || 'Unknown upstream error');
  const lower = rawMessage.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('api key not valid')) {
    return {
      status: 401,
      message: 'The configured Gemini API key appears invalid. Please verify GEMINI_API_KEY in Settings > Secrets.',
      code: 'API_KEY_INVALID',
    };
  }
  if (lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API denied this request (403). Check your API key permissions in Settings > Secrets.',
      code: 'PERMISSION_DENIED',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Gemini API quota or rate limit was reached (429). Please wait briefly and retry.',
      code: 'QUOTA_EXHAUSTED',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: `Requested Gemini model was not found on the endpoint (${rawMessage.slice(0, 180)}).`,
      code: 'MODEL_NOT_FOUND',
    };
  }
  if (lower.includes('timeout') || lower.includes('deadline')) {
    return {
      status: 504,
      message: 'The Gemini request timed out. Try a shorter audio clip or transcript and retry.',
      code: 'TIMEOUT',
    };
  }
  return {
    status: 502,
    message: `Gemini request failed: ${rawMessage.slice(0, 260)}`,
    code: 'UPSTREAM_ERROR',
  };
}

function extractJsonSafely(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('Empty response received from Gemini.');
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (fenced && fenced[1]) {
      return JSON.parse(fenced[1].trim());
    }
    const objStart = trimmed.indexOf('{');
    const objEnd = trimmed.lastIndexOf('}');
    if (objStart !== -1 && objEnd > objStart) {
      return JSON.parse(trimmed.slice(objStart, objEnd + 1));
    }
    throw new Error('Unable to parse structured JSON from model output.');
  }
}

function extractInteractionText(interaction: {
  output_text?: string;
  steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
}): string {
  if (typeof interaction.output_text === 'string' && interaction.output_text.trim().length > 0) {
    return interaction.output_text;
  }
  if (Array.isArray(interaction.steps)) {
    const chunks: string[] = [];
    for (const step of interaction.steps) {
      if (step.type === 'model_output' && Array.isArray(step.content)) {
        for (const item of step.content) {
          if (item.type === 'text' && typeof item.text === 'string') {
            chunks.push(item.text);
          }
        }
      }
    }
    return chunks.join('\n').trim();
  }
  return '';
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
      const retryable =
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('unavailable') ||
        msg.includes('temporar') ||
        msg.includes('econnreset');
      if (!retryable || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

const AnalyzeSchema = z.object({
  title: z.string().min(1).max(200),
  date: z.string().min(4).max(30),
  language: z.enum(['English', 'Telugu', 'Telugu-English (Mixed)']),
  participants: z.array(z.string().max(100)).max(50).optional().default([]),
  transcript: z.string().min(10).max(120000),
});

const SearchSchema = z.object({
  question: z.string().min(3).max(600),
  meetings: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        date: z.string(),
        language: z.string(),
        summary: z.array(z.string()).default([]),
        decisions: z.array(z.string()).default([]),
        unresolved: z.array(z.string()).default([]),
        transcriptSnippet: z.string().max(8000),
      }),
    )
    .min(1)
    .max(30),
});

const CompareSchema = z.object({
  meetingA: z.object({
    title: z.string(),
    date: z.string(),
    summary: z.array(z.string()).default([]),
    decisions: z.array(z.string()).default([]),
    tasks: z.array(z.string()).default([]),
    unresolved: z.array(z.string()).default([]),
    transcriptSnippet: z.string().max(12000),
  }),
  meetingB: z.object({
    title: z.string(),
    date: z.string(),
    summary: z.array(z.string()).default([]),
    decisions: z.array(z.string()).default([]),
    tasks: z.array(z.string()).default([]),
    unresolved: z.array(z.string()).default([]),
    transcriptSnippet: z.string().max(12000),
  }),
});

const FollowUpSchema = z.object({
  meetingTitle: z.string().min(1).max(200),
  meetingDate: z.string().min(4).max(30),
  language: z.string().max(40).default('English'),
  summary: z.array(z.string()).default([]),
  decisions: z.array(z.string()).default([]),
  tasks: z
    .array(
      z.object({
        description: z.string(),
        assignedTo: z.string(),
        deadline: z.string().optional(),
        priority: z.string(),
        status: z.string(),
      }),
    )
    .default([]),
  format: z.enum(['email', 'whatsapp', 'slack']).default('email'),
  tone: z.enum(['formal', 'concise', 'friendly']).default('concise'),
});

const InsightsSchema = z.object({
  meetings: z
    .array(
      z.object({
        title: z.string(),
        date: z.string(),
        themes: z.array(z.string()).default([]),
        unresolved: z.array(z.string()).default([]),
        summary: z.array(z.string()).default([]),
      }),
    )
    .min(1)
    .max(40),
  taskStats: z.object({
    total: z.number(),
    completed: z.number(),
    pending: z.number(),
    overdue: z.number(),
  }),
});

const AnalysisOutputSchema = z.object({
  executiveSummary: z.array(z.string()).min(1).max(8),
  discussionPoints: z
    .array(
      z.object({
        topic: z.string(),
        details: z.string(),
        uncertaintyNote: z.string().optional().default(''),
      }),
    )
    .default([]),
  finalDecisions: z
    .array(
      z.object({
        decision: z.string(),
        status: z.enum(['finalized', 'tentative_suggestion']).default('tentative_suggestion'),
        owner: z.string().optional().default(''),
        supportingSentence: z.string().default(''),
        needsReview: z.boolean().default(false),
      }),
    )
    .default([]),
  announcements: z
    .array(
      z.object({
        announcement: z.string(),
        supportingSentence: z.string().default(''),
      }),
    )
    .default([]),
  followUpRequirements: z
    .array(
      z.object({
        requirement: z.string(),
        owner: z.string().optional().default(''),
        supportingSentence: z.string().default(''),
        needsReview: z.boolean().default(false),
      }),
    )
    .default([]),
  speakers: z
    .array(
      z.object({
        label: z.string(),
        possibleName: z.string().optional().default(''),
        confidence: z.enum(['high', 'medium', 'low']).default('low'),
        note: z.string().optional().default(''),
      }),
    )
    .default([]),
  actionItems: z
    .array(
      z.object({
        description: z.string(),
        assignedTo: z.string().default('Unassigned (Needs Review)'),
        priority: z.enum(['High', 'Medium', 'Low']).default('Medium'),
        deadline: z.string().default(''),
        confidence: z.enum(['high', 'medium', 'low']).default('medium'),
        needsReview: z.boolean().default(false),
        supportingSentence: z.string().default(''),
      }),
    )
    .default([]),
  importantDates: z
    .array(
      z.object({
        dateText: z.string(),
        context: z.string(),
        supportingSentence: z.string().default(''),
      }),
    )
    .default([]),
  unresolvedQuestions: z
    .array(
      z.object({
        question: z.string(),
        context: z.string().optional().default(''),
        supportingSentence: z.string().default(''),
      }),
    )
    .default([]),
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '4mb' }));

  const aiRateLimit = createRateLimiter(30, 60 * 1000);
  const uploadRateLimit = createRateLimiter(12, 60 * 1000);

  // Health endpoint — never exposes secret values.
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
      transcriptionModel: TRANSCRIPTION_MODEL,
      analysisModel: ANALYSIS_MODEL,
      storageMode: 'local',
    });
  });

  // Audio transcription using gemini-3.5-transcribe via audioAi (v1beta).
  app.post('/api/transcribe', uploadRateLimit, (req: Request, res: Response) => {
    upload.single('audio')(req, res, async (uploadErr: unknown) => {
      if (uploadErr) {
        if (uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({
            error: `Audio file exceeds the ${Math.round(MAX_AUDIO_BYTES / (1024 * 1024))} MB upload limit.`,
            code: 'FILE_TOO_LARGE',
          });
          return;
        }
        res.status(400).json({
          error: 'Could not read the uploaded audio file. Please upload a valid audio recording.',
          code: 'UPLOAD_ERROR',
        });
        return;
      }

      if (!ensureGeminiConfigured(res)) return;

      const file = req.file;
      const consentConfirmed = req.body?.consentConfirmed === 'true' || req.body?.consentConfirmed === true;
      const language = typeof req.body?.language === 'string' ? req.body.language.slice(0, 40) : 'English';

      if (!consentConfirmed) {
        res.status(400).json({
          error: 'Recording consent must be confirmed before audio processing.',
          code: 'CONSENT_REQUIRED',
        });
        return;
      }

      if (!file || !file.buffer || file.buffer.length === 0) {
        res.status(400).json({
          error: 'No audio file was provided or the uploaded file is empty.',
          code: 'EMPTY_AUDIO',
        });
        return;
      }

      const mimeType = resolveAudioMime(file);
      if (!mimeType) {
        res.status(400).json({
          error: 'Unsupported audio format. Allowed formats: MP3, WAV, M4A, WebM, OGG, AAC, FLAC.',
          code: 'UNSUPPORTED_FORMAT',
        });
        return;
      }

      let base64Audio: string | null = null;
      try {
        base64Audio = file.buffer.toString('base64');

        const prompt = [
          `Transcribe this meeting audio accurately. Expected language setting: ${language}.`,
          'Rules:',
          '- Preserve English, Telugu, and mixed Telugu-English (code-switched) speech accurately in their natural script or exact spoken phrasing.',
          '- Preserve technical terminology, acronyms, product names, and proper nouns verbatim.',
          '- When distinct speakers are audible, separate turns onto new lines with speaker labels (e.g., "Speaker 1:", "Speaker 2:").',
          '- Never invent speaker names unless a speaker is clearly named in the recording; use neutral labels when identity is uncertain.',
          '- Do not summarize or omit spoken content. Do not invent words for inaudible segments—mark them as [inaudible].',
        ].join('\n');

        const interaction = await withRetry(() =>
          audioAi.interactions.create({
            model: TRANSCRIPTION_MODEL,
            input: [
              {
                type: 'audio',
                data: base64Audio as string,
                mime_type: mimeType,
              },
              {
                type: 'text',
                text: prompt,
              },
            ],
            store: false,
          }),
        );

        const transcript = extractInteractionText(interaction).trim();
        if (!transcript) {
          res.status(502).json({
            error: 'Transcription completed without returning text. Please verify the audio contains clear speech and retry.',
            code: 'EMPTY_TRANSCRIPT',
          });
          return;
        }

        res.json({
          transcript,
          language,
          mimeType,
          fileName: path.basename(file.originalname || 'recording'),
          sizeBytes: file.size,
          modelUsed: TRANSCRIPTION_MODEL,
          processingNote:
            'Audio was processed in server memory without saving to disk or database. Runtime memory is released after the response, though OS-level memory zeroization cannot be verified.',
        });
      } catch (err) {
        const mapped = mapGeminiError(err);
        res.status(mapped.status).json({
          error: mapped.message,
          code: mapped.code,
        });
      } finally {
        // Release references promptly (never claim cryptographic erasure).
        base64Audio = null;
        if (file && file.buffer) {
          file.buffer.fill(0);
        }
      }
    });
  });

  // Structured meeting analysis using gemini-helium with JSON Schema.
  app.post('/api/analyze', aiRateLimit, async (req: Request, res: Response) => {
    if (!ensureGeminiConfigured(res)) return;

    const parsed = AnalyzeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid meeting analysis request. Ensure a title, date, language, and transcript (at least 10 characters) are provided.',
        code: 'INVALID_INPUT',
      });
      return;
    }

    const { title, date, language, participants, transcript } = parsed.data;

    try {
      const systemInstruction = [
        'You are MEETMIND AI, a rigorous, factual meeting intelligence analyst.',
        'Analyze ONLY the provided transcript. Never invent decisions, names, deadlines, numbers, or responsibilities.',
        'Rules:',
        '1. executiveSummary: Provide EXACTLY 5 concise sentences summarizing the core meeting content grounded strictly in the transcript.',
        '2. finalDecisions: Clearly distinguish "finalized" decisions from "tentative_suggestion" items. Mark needsReview: true whenever agreement is unclear.',
        '3. actionItems: Extract ONLY real tasks grounded in the transcript. Include the exact verbatim supportingSentence from the transcript. If an owner is uncertain or unnamed, set assignedTo to "Unassigned (Needs Review)" and needsReview to true—NEVER invent a person. If no deadline is stated, leave deadline empty (""). Convert explicit relative dates only if unambiguous; otherwise keep the stated date phrasing or leave empty and set needsReview: true.',
        '4. speakers: List distinct speakers found in the transcript. Keep neutral labels (e.g., Speaker 1) when identity is uncertain and set confidence accurately ("high", "medium", or "low").',
        '5. Preserve English, Telugu, and mixed Telugu-English context accurately. Do not lose Telugu meaning.',
        '6. Mark any ambiguous or uncertain item with needsReview: true or an uncertaintyNote.',
      ].join('\n');

      const userPrompt = [
        `Meeting Title: ${title}`,
        `Meeting Date: ${date}`,
        `Language: ${language}`,
        `Known Participants: ${participants.length > 0 ? participants.join(', ') : 'None provided'}`,
        '',
        'TRANSCRIPT START',
        transcript,
        'TRANSCRIPT END',
      ].join('\n');

      const jsonSchema = {
        type: 'object',
        properties: {
          executiveSummary: {
            type: 'array',
            items: { type: 'string' },
            description: 'Exactly 5 concise summary sentences based only on the transcript.',
          },
          discussionPoints: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                topic: { type: 'string' },
                details: { type: 'string' },
                uncertaintyNote: { type: 'string' },
              },
              required: ['topic', 'details'],
            },
          },
          finalDecisions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                decision: { type: 'string' },
                status: { type: 'string', enum: ['finalized', 'tentative_suggestion'] },
                owner: { type: 'string' },
                supportingSentence: { type: 'string' },
                needsReview: { type: 'boolean' },
              },
              required: ['decision', 'status', 'supportingSentence', 'needsReview'],
            },
          },
          announcements: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                announcement: { type: 'string' },
                supportingSentence: { type: 'string' },
              },
              required: ['announcement', 'supportingSentence'],
            },
          },
          followUpRequirements: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                requirement: { type: 'string' },
                owner: { type: 'string' },
                supportingSentence: { type: 'string' },
                needsReview: { type: 'boolean' },
              },
              required: ['requirement', 'supportingSentence', 'needsReview'],
            },
          },
          speakers: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                possibleName: { type: 'string' },
                confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
                note: { type: 'string' },
              },
              required: ['label', 'confidence'],
            },
          },
          actionItems: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                description: { type: 'string' },
                assignedTo: { type: 'string' },
                priority: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                deadline: { type: 'string' },
                confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
                needsReview: { type: 'boolean' },
                supportingSentence: { type: 'string' },
              },
              required: ['description', 'assignedTo', 'priority', 'deadline', 'confidence', 'needsReview', 'supportingSentence'],
            },
          },
          importantDates: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                dateText: { type: 'string' },
                context: { type: 'string' },
                supportingSentence: { type: 'string' },
              },
              required: ['dateText', 'context', 'supportingSentence'],
            },
          },
          unresolvedQuestions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                context: { type: 'string' },
                supportingSentence: { type: 'string' },
              },
              required: ['question', 'supportingSentence'],
            },
          },
        },
        required: [
          'executiveSummary',
          'discussionPoints',
          'finalDecisions',
          'announcements',
          'followUpRequirements',
          'speakers',
          'actionItems',
          'importantDates',
          'unresolvedQuestions',
        ],
      };

      const interaction = await withRetry(() =>
        ai.interactions.create({
          model: ANALYSIS_MODEL,
          system_instruction: systemInstruction,
          input: userPrompt,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: jsonSchema,
          },
        }),
      );

      const rawText = extractInteractionText(interaction);
      const rawJson = extractJsonSafely(rawText);
      const validated = AnalysisOutputSchema.safeParse(rawJson);

      if (!validated.success) {
        res.status(502).json({
          error: 'The AI response did not match the required structured meeting schema. Please retry the analysis.',
          code: 'SCHEMA_VALIDATION_FAILED',
        });
        return;
      }

      const data = validated.data;
      const summaryLines = data.executiveSummary.slice(0, 5);

      res.json({
        report: {
          executiveSummary: summaryLines,
          discussionPoints: data.discussionPoints,
          finalDecisions: data.finalDecisions,
          announcements: data.announcements,
          followUpRequirements: data.followUpRequirements,
          speakers: data.speakers.map((s, idx) => ({
            id: `spk-${idx + 1}`,
            label: s.label,
            displayName: s.possibleName?.trim() && s.confidence === 'high' ? s.possibleName.trim() : s.label,
            possibleName: s.possibleName || undefined,
            confidence: s.confidence,
            note: s.note || undefined,
          })),
          importantDates: data.importantDates,
          unresolvedQuestions: data.unresolvedQuestions,
          modelUsed: ANALYSIS_MODEL,
          analyzedAt: new Date().toISOString(),
        },
        actionItems: data.actionItems,
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({
        error: mapped.message,
        code: mapped.code,
      });
    }
  });

  // Natural-language AI search across saved meetings.
  app.post('/api/search', aiRateLimit, async (req: Request, res: Response) => {
    if (!ensureGeminiConfigured(res)) return;
    const parsed = SearchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a search question and at least one meeting.', code: 'INVALID_INPUT' });
      return;
    }

    try {
      const { question, meetings } = parsed.data;
      const context = meetings
        .map(
          (m) =>
            `[ID: ${m.id}] Title: ${m.title} | Date: ${m.date} | Language: ${m.language}\n` +
            `Summary: ${m.summary.join(' ')}\n` +
            `Decisions: ${m.decisions.join('; ')}\n` +
            `Unresolved: ${m.unresolved.join('; ')}\n` +
            `Transcript Excerpt: ${m.transcriptSnippet}`,
        )
        .join('\n\n---\n\n');

      const interaction = await ai.interactions.create({
        model: ANALYSIS_MODEL,
        store: false,
        system_instruction:
          'Answer the user question strictly using ONLY the supplied meeting records. If the answer is not in the records, say so clearly. Cite exact meeting IDs, titles, dates, and verbatim excerpts.',
        input: `Question: ${question}\n\nMEETINGS:\n${context}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              answer: { type: 'string' },
              citations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    meetingId: { type: 'string' },
                    meetingTitle: { type: 'string' },
                    date: { type: 'string' },
                    excerpt: { type: 'string' },
                  },
                  required: ['meetingId', 'meetingTitle', 'date', 'excerpt'],
                },
              },
              caveat: { type: 'string' },
            },
            required: ['answer', 'citations'],
          },
        },
      });

      const result = extractJsonSafely(extractInteractionText(interaction));
      res.json(result);
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Compare two meetings.
  app.post('/api/compare', aiRateLimit, async (req: Request, res: Response) => {
    if (!ensureGeminiConfigured(res)) return;
    const parsed = CompareSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide two valid meetings to compare.', code: 'INVALID_INPUT' });
      return;
    }

    try {
      const { meetingA, meetingB } = parsed.data;
      const interaction = await ai.interactions.create({
        model: ANALYSIS_MODEL,
        store: false,
        system_instruction:
          'Compare Meeting A and Meeting B strictly based on the provided records. Never invent missing details. Identify shared themes, decision shifts, carried-over tasks, new commitments in Meeting B, resolved items, and persistent unresolved questions.',
        input:
          `MEETING A: ${meetingA.title} (${meetingA.date})\nSummary: ${meetingA.summary.join(' ')}\nDecisions: ${meetingA.decisions.join('; ')}\nTasks: ${meetingA.tasks.join('; ')}\nUnresolved: ${meetingA.unresolved.join('; ')}\nExcerpt: ${meetingA.transcriptSnippet}\n\n` +
          `MEETING B: ${meetingB.title} (${meetingB.date})\nSummary: ${meetingB.summary.join(' ')}\nDecisions: ${meetingB.decisions.join('; ')}\nTasks: ${meetingB.tasks.join('; ')}\nUnresolved: ${meetingB.unresolved.join('; ')}\nExcerpt: ${meetingB.transcriptSnippet}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              overview: { type: 'string' },
              sharedThemes: { type: 'array', items: { type: 'string' } },
              decisionChanges: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    topic: { type: 'string' },
                    meetingAState: { type: 'string' },
                    meetingBState: { type: 'string' },
                    note: { type: 'string' },
                  },
                  required: ['topic', 'meetingAState', 'meetingBState', 'note'],
                },
              },
              carriedOverOrRelatedTasks: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    item: { type: 'string' },
                    statusNote: { type: 'string' },
                  },
                  required: ['item', 'statusNote'],
                },
              },
              newCommitmentsInB: { type: 'array', items: { type: 'string' } },
              resolvedItems: { type: 'array', items: { type: 'string' } },
              persistentUnresolved: { type: 'array', items: { type: 'string' } },
            },
            required: [
              'overview',
              'sharedThemes',
              'decisionChanges',
              'carriedOverOrRelatedTasks',
              'newCommitmentsInB',
              'resolvedItems',
              'persistentUnresolved',
            ],
          },
        },
      });

      const result = extractJsonSafely(extractInteractionText(interaction));
      res.json(result);
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Generate follow-up message draft based strictly on confirmed decisions and tasks.
  app.post('/api/followup', aiRateLimit, async (req: Request, res: Response) => {
    if (!ensureGeminiConfigured(res)) return;
    const parsed = FollowUpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide meeting details to generate a follow-up draft.', code: 'INVALID_INPUT' });
      return;
    }

    try {
      const { meetingTitle, meetingDate, language, summary, decisions, tasks, format, tone } = parsed.data;
      const interaction = await ai.interactions.create({
        model: ANALYSIS_MODEL,
        store: false,
        system_instruction:
          'Draft a clear follow-up message strictly using the confirmed decisions and tasks supplied. Never invent owners, deadlines, or extra decisions. Match the requested format and tone.',
        input:
          `Format: ${format}\nTone: ${tone}\nLanguage context: ${language}\nMeeting: ${meetingTitle} (${meetingDate})\n` +
          `Summary: ${summary.join(' ')}\n` +
          `Confirmed Decisions: ${decisions.length > 0 ? decisions.join('; ') : 'None recorded'}\n` +
          `Tasks: ${tasks.length > 0 ? tasks.map((t) => `${t.description} — Owner: ${t.assignedTo} | Priority: ${t.priority} | Deadline: ${t.deadline || 'Not set'} | Status: ${t.status}`).join('\n') : 'None recorded'}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              subject: { type: 'string' },
              body: { type: 'string' },
              disclaimer: { type: 'string' },
            },
            required: ['subject', 'body', 'disclaimer'],
          },
        },
      });

      const result = extractJsonSafely(extractInteractionText(interaction));
      res.json(result);
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Cross-meeting recurring themes and unresolved topic insights.
  app.post('/api/insights', aiRateLimit, async (req: Request, res: Response) => {
    if (!ensureGeminiConfigured(res)) return;
    const parsed = InsightsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide at least one meeting to analyze insights.', code: 'INVALID_INPUT' });
      return;
    }

    try {
      const { meetings, taskStats } = parsed.data;
      const interaction = await ai.interactions.create({
        model: ANALYSIS_MODEL,
        store: false,
        system_instruction:
          'Analyze recurring discussion themes, repeated unresolved topics, and factual productivity observations across the provided meetings. Cite only real meeting titles and task numbers provided. Never fabricate trends or metrics.',
        input:
          `Task Totals: ${taskStats.total} total, ${taskStats.completed} completed, ${taskStats.pending} pending, ${taskStats.overdue} overdue.\n\n` +
          meetings
            .map(
              (m) =>
                `Meeting: ${m.title} (${m.date})\nSummary: ${m.summary.join(' ')}\nThemes: ${m.themes.join('; ')}\nUnresolved: ${m.unresolved.join('; ')}`,
            )
            .join('\n\n'),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              recurringThemes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    theme: { type: 'string' },
                    mentions: { type: 'number' },
                    meetingTitles: { type: 'array', items: { type: 'string' } },
                    detail: { type: 'string' },
                  },
                  required: ['theme', 'mentions', 'meetingTitles', 'detail'],
                },
              },
              repeatedUnresolvedTopics: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    topic: { type: 'string' },
                    meetingTitles: { type: 'array', items: { type: 'string' } },
                    riskNote: { type: 'string' },
                  },
                  required: ['topic', 'meetingTitles', 'riskNote'],
                },
              },
              productivityObservations: { type: 'array', items: { type: 'string' } },
            },
            required: ['summary', 'recurringThemes', 'repeatedUnresolvedTopics', 'productivityObservations'],
          },
        },
      });

      const result = extractJsonSafely(extractInteractionText(interaction));
      res.json(result);
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // Catch-all API 404
  app.use('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  // Mount Vite middleware in dev or serve built assets in production.
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve('dist/index.html'));
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve('dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Global Express error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Server error:', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'Internal server error.' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MEETMIND AI server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
