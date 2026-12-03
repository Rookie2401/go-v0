/**
 * The content script's only way out of the page: messages to the background worker. It makes no network call and holds
 * no token, no learner id and no storage; each call has a timeout, and a missing or silent background becomes
 * `undefined`, which the controller turns into an honest partial card.
 */
import type { GoEvent } from '../../../repository-contract/src';
import type { MetricsRow } from '../metrics';
import { MSG, type ContentChromeApi } from '../platform';
import type {
  ActiveReply, ConfirmFormsReply, ConfirmFormsRequest, LexiconFileReply, CorrectReply, CorrectRequest, EntryReply, EntryRequest, ExplainReply, ExplainRequest, GlossReply, GlossRequest, PronounceInfoReply, ProfileReply, ProfileRequest, PublicStatus, RecordReply,
} from '../protocol';
import type { WriteResult } from '../store';
import type { LocalSentenceTranslationReply, LocalSentenceTranslationRequest } from '../translation/localProtocol';
import type { SpeechMessage, SpeechReply } from '../speechProtocol';
import type { ReadingKnowledgeReply, ReadingKnowledgeRequest } from '../reading/protocol';

/** Where the controller writes events: the background (identity replaced there), or a test store. */
export interface EventSink { append(event: GoEvent): Promise<WriteResult> }
export interface MetricSink { append(row: MetricsRow): Promise<void> }

export interface ContentServices {
  status(): Promise<PublicStatus | undefined>;
  profile(req: ProfileRequest): Promise<ProfileReply | undefined>;
  gloss(req: GlossRequest): Promise<GlossReply | undefined>;
  explain(req: ExplainRequest): Promise<ExplainReply | undefined>;
  correct(req: CorrectRequest): Promise<CorrectReply | undefined>;
  pronounceInfo(languageId: string): Promise<PronounceInfoReply | undefined>;
  speech?(req: SpeechMessage): Promise<SpeechReply | undefined>;
  /** Level 2: the dictionary's full record of a lemma (paradigm table, etymology, IPA, audio, relations). Optional: fakes without it mean "no deeper sections". */
  entry?(req: EntryRequest): Promise<EntryReply | undefined>;
  /** The GoLearn Active switches (read only: a content script cannot set them). Optional: test fakes without it mean "never asked". */
  active?(): Promise<ActiveReply | undefined>;
  /** The scan's learner-model question (the words on screen): the worker answers from the device's own Repository, only while Active is on. */
  activeProfile?(req: ProfileRequest): Promise<ProfileReply | undefined>;
  /** The scan's dictionary question (2026-10-27): which of these normalised forms does the language's forms index have? Public dictionary data only. */
  confirmForms?(req: ConfirmFormsRequest): Promise<ConfirmFormsReply | undefined>;
  /** One file of a word chart (`el/ancient/manifest.json`): the worker reads it from the Language Store and answers with its bytes as base64 (2026-12-02). */
  lexiconFile?(path: string): Promise<LexiconFileReply | undefined>;
  /** Calls the background's local model bridge only after an explicit sentence-translation action. */
  translateSentence?(req: LocalSentenceTranslationRequest): Promise<LocalSentenceTranslationReply | undefined>;
  /**
   * Reading Analysis: the snapshot of the learner's knowledge and the verdict on each batch of words (unit ids only; src/reading/protocol.ts).
   * One attempt, with a long wait: the snapshot may bring the device level with the account first. The caller decides about a second attempt.
   */
  readingKnowledge?(req: Omit<Extract<ReadingKnowledgeRequest, { op: 'snapshot' | 'classify' }>, 'type'>): Promise<ReadingKnowledgeReply | undefined>;
  /** Keep-warm: any message resets the browser's idle timer for the worker. False = the send threw (the extension was reloaded: this script is orphaned). Optional for fakes. */
  keepWarm?(): Promise<boolean>;
}

export interface Bridge extends ContentServices { events: EventSink; metrics: MetricSink }

const isReply = (v: unknown): v is { ok: boolean } => !!v && typeof v === 'object' && typeof (v as { ok?: unknown }).ok === 'boolean';

/** How long a recording may take before the card says it was not recorded, and how long the status may take while the worker wakes. */
export const RECORD_TIMEOUT_MS = 20_000;
export const WAKE_TIMEOUT_MS = 10_000;

/**
 * READ requests that find the worker still waking (a timeout or a thrown send) are asked again after these waits, each attempt with its own
 * timeout: at most 3 attempts, so a read is bounded by 3 x its timeout + 1.6 s (default 13.6 s). Writes are never retried here.
 */
export const READ_RETRY_WAITS_MS = [400, 1200] as const;

export function createBridge(api: ContentChromeApi, timeoutMs = 4_000): Bridge {
  async function call<T>(type: string, payload: Record<string, unknown> = {}, timeout = timeoutMs, retry = false): Promise<T | undefined> {
    for (let i = 0; ; i++) {
      const r = await once<T>(type, payload, timeout);
      if (r !== undefined || !retry || i >= READ_RETRY_WAITS_MS.length) return r;
      await new Promise<void>((resolve) => setTimeout(resolve, READ_RETRY_WAITS_MS[i]));
    }
  }
  async function once<T>(type: string, payload: Record<string, unknown>, timeout: number): Promise<T | undefined> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const reply = await Promise.race([
        api.runtime.sendMessage({ type, ...payload }),
        new Promise<undefined>((resolve) => { timer = setTimeout(() => resolve(undefined), timeout); }),
      ]);
      return isReply(reply) ? (reply as unknown as T) : undefined;
    } catch {
      return undefined; // the background is not there (extension reloaded, worker starting): no reply
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  return {
    // the status and a recording may wait while the worker wakes and opens the device history (seconds with a large one, 2026-11-09): a recording
    // that times out is reported as not recorded although the worker goes on to store it, so these two wait longer than a card's question
    status: () => call<PublicStatus>(MSG.status, {}, WAKE_TIMEOUT_MS),
    profile: (req) => call<ProfileReply>(MSG.profile, { ...req }, timeoutMs, true),
    gloss: (req) => call<GlossReply>(MSG.gloss, { ...req }, timeoutMs, true),
    explain: (req) => call<ExplainReply>(MSG.explain, { ...req }, timeoutMs, true),
    correct: (req) => call<CorrectReply>(MSG.correct, { ...req }),
    pronounceInfo: (languageId) => call<PronounceInfoReply>(MSG.pronounceInfo, { languageId }, timeoutMs, true),
    speech: (req) => call<SpeechReply>(MSG.speech, { ...req }, 30_000),
    active: () => call<ActiveReply>(MSG.active, { op: 'get' }, timeoutMs, true),
    keepWarm: async () => { try { await api.runtime.sendMessage({ type: MSG.keepWarm }); return true; } catch { return false; } },
    entry: (req) => call<EntryReply>(MSG.entry, { ...req }, timeoutMs, true),
    activeProfile: (req) => call<ProfileReply>(MSG.activeProfile, { ...req }, timeoutMs, true),
    readingKnowledge: (req) => call<ReadingKnowledgeReply>(MSG.readingKnowledge, { ...req }, req.op === 'snapshot' ? 45_000 : 30_000),
    // the first question of a page may make the worker locate the dictionary and fetch several shards: more time than a profile row
    confirmForms: (req) => call<ConfirmFormsReply>(MSG.confirmForms, { ...req }, 20_000),
    // a chart file may be fetched from the Store on its first use (the worker allows a request 15 s); a worker still waking is asked again
    lexiconFile: (path) => call<LexiconFileReply>(MSG.lexiconFile, { path }, 20_000, true),
    // The worker allows a cold local model up to 60 seconds; include time for its private config read and message round-trip.
    translateSentence: (req) => call<LocalSentenceTranslationReply>(MSG.translateSentence, { ...req }, 125_000),
    events: {
      async append(event): Promise<WriteResult> {
        const r = await call<RecordReply>(MSG.record, { event }, RECORD_TIMEOUT_MS);
        if (!r) return { ok: false, error: 'the background did not answer' };
        return r.ok ? { ok: true, id: event.id, duplicate: r.duplicate === true } : { ok: false, error: r.error ?? 'refused' };
      },
    },
    metrics: { async append(row) { await call(MSG.metrics, { row }); } },
  };
}
