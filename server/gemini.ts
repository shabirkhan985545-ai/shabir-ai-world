import { GoogleGenAI } from '@google/genai';

export interface StructuredInteractionParams {
  input: string;
  systemInstruction: string;
  schema: Record<string, unknown>;
}

export interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

export interface StreamChatParams {
  message: string;
  history: ChatTurnInput[];
  systemInstruction: string;
  onFirstChunk?: () => void;
  onDelta: (text: string) => void;
}

export interface FormattedGeminiError {
  status: number;
  message: string;
  code: string;
  reason: string;
}

export interface GeminiConfigSummary {
  configured: boolean;
  apiVersion: 'v1beta' | 'v1';
  primaryModel: string;
  fallbackModel: string | null;
}

const DEPRECATED_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
  'gemini-2.5-flash-lite',
]);

const SUPPORTED_FREE_TIER_MODELS = new Set([
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
]);

export const DEFAULT_PRIMARY_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_FALLBACK_MODEL = 'gemini-4-hydrogen';
export const DEFAULT_API_VERSION: 'v1beta' | 'v1' = 'v1beta';

// Maximum 3 retries after initial attempt (up to 4 total attempts on primary)
export const MAX_RETRIES = 3;
const BASE_BACKOFF_MS = 700;
const MAX_BACKOFF_MS = 5000;
const ATTEMPT_TIMEOUT_MS = 22000;
const TOTAL_BUDGET_MS = 50000;

class GeminiConfigError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 500, code = 'GEMINI_CONFIG_ERROR') {
    super(message);
    this.name = 'GeminiConfigError';
    this.status = status;
    this.code = code;
  }
}

export function sanitizeLogText(text: string): string {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  let safe = text;

  if (apiKey && apiKey.length >= 6) {
    safe = safe.split(apiKey).join('[REDACTED_GEMINI_API_KEY]');
  }

  return safe
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/__AIST[0-9A-Za-z\-_]+/g, '[REDACTED_API_KEY]')
    .replace(/(x-goog-api-key|apiKey|api_key|key)=([^\s&"']+)/gi, '$1=[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]');
}

function getApiVersion(): 'v1beta' | 'v1' {
  const raw = process.env.GEMINI_API_VERSION?.trim().toLowerCase();
  if (raw === 'v1') return 'v1';
  return DEFAULT_API_VERSION;
}

function validateModelName(model: string, roleLabel: 'primary' | 'fallback'): string {
  const normalized = model.trim().replace(/^models\//i, '');
  if (!normalized) {
    throw new GeminiConfigError(
      `Gemini ${roleLabel} मॉडल नाम खाली है।`,
      500,
      'INVALID_MODEL_CONFIG',
    );
  }
  if (DEPRECATED_MODELS.has(normalized.toLowerCase())) {
    throw new GeminiConfigError(
      `कॉन्फ़िगर किया गया मॉडल "${normalized}" बंद (deprecated) है और समर्थित नहीं है।`,
      400,
      'UNSUPPORTED_MODEL',
    );
  }
  return normalized;
}

export function getGeminiConfigSummary(): GeminiConfigSummary {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const configured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
  const apiVersion = getApiVersion();

  const rawPrimary = process.env.GEMINI_MODEL?.trim() || DEFAULT_PRIMARY_MODEL;
  const primaryModel = rawPrimary.replace(/^models\//i, '');

  const rawFallbackEnv = process.env.GEMINI_FALLBACK_MODEL;
  let fallbackModel: string | null = null;
  if (rawFallbackEnv !== undefined) {
    const cleaned = rawFallbackEnv.trim().replace(/^models\//i, '');
    if (cleaned && cleaned.toLowerCase() !== 'none' && cleaned !== primaryModel) {
      fallbackModel = cleaned;
    }
  } else if (primaryModel !== DEFAULT_FALLBACK_MODEL) {
    fallbackModel = DEFAULT_FALLBACK_MODEL;
  }

  return {
    configured,
    apiVersion,
    primaryModel,
    fallbackModel,
  };
}

export function getGeminiClient(): { ai: GoogleGenAI; apiVersion: 'v1beta' | 'v1' } {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiConfigError(
      'सर्वर पर Gemini API key सेट नहीं है। कृपया Environment Variables में GEMINI_API_KEY जोड़ें।',
      500,
      'MISSING_API_KEY',
    );
  }

  const apiVersion = getApiVersion();
  const ai = new GoogleGenAI({
    apiKey,
    apiVersion,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  return { ai, apiVersion };
}

export function getConfiguredModels(): Array<{ model: string; isFallback: boolean }> {
  const primaryRaw = process.env.GEMINI_MODEL?.trim() || DEFAULT_PRIMARY_MODEL;
  const primaryModel = validateModelName(primaryRaw, 'primary');

  if (!process.env.GEMINI_MODEL && !SUPPORTED_FREE_TIER_MODELS.has(primaryModel)) {
    throw new GeminiConfigError(
      `प्राइमरी मॉडल "${primaryModel}" समर्थित सूची में नहीं है।`,
      500,
      'UNSUPPORTED_MODEL',
    );
  }

  const models: Array<{ model: string; isFallback: boolean }> = [
    { model: primaryModel, isFallback: false },
  ];

  const fallbackEnv = process.env.GEMINI_FALLBACK_MODEL;
  let fallbackCandidate: string | null = null;

  if (fallbackEnv !== undefined) {
    const trimmed = fallbackEnv.trim();
    if (trimmed && trimmed.toLowerCase() !== 'none') {
      fallbackCandidate = validateModelName(trimmed, 'fallback');
    }
  } else if (primaryModel !== DEFAULT_FALLBACK_MODEL) {
    fallbackCandidate = DEFAULT_FALLBACK_MODEL;
  }

  if (
    fallbackCandidate &&
    fallbackCandidate !== primaryModel &&
    SUPPORTED_FREE_TIER_MODELS.has(fallbackCandidate)
  ) {
    models.push({ model: fallbackCandidate, isFallback: true });
  } else if (
    fallbackCandidate &&
    fallbackCandidate !== primaryModel &&
    process.env.GEMINI_FALLBACK_MODEL
  ) {
    // Allow user-explicitly-configured non-deprecated fallback model
    models.push({ model: fallbackCandidate, isFallback: true });
  }

  return models;
}

interface ParsedErrorDetails {
  status?: number;
  reason: string;
  rawMessage: string;
  isQuotaExhausted: boolean;
  isRateLimited: boolean;
  isServiceUnavailable: boolean;
  isTimeout: boolean;
  isAuthError: boolean;
  isNotFound: boolean;
}

function parseGeminiErrorDetails(err: unknown): ParsedErrorDetails {
  const rawMessage = err instanceof Error ? err.message : String(err);
  let status: number | undefined;
  let reason = '';

  if (err && typeof err === 'object') {
    const obj = err as Record<string, unknown>;
    for (const key of ['status', 'statusCode', 'httpStatus']) {
      const val = obj[key];
      if (typeof val === 'number' && Number.isFinite(val)) {
        status = val;
        break;
      }
    }
    if (typeof obj.code === 'string') {
      reason = obj.code;
    }
  }

  // Extract nested JSON error payload often embedded in SDK error messages
  const jsonStart = rawMessage.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(rawMessage.slice(jsonStart)) as {
        error?: { code?: number; status?: string; message?: string };
      };
      if (typeof parsed.error?.code === 'number' && !status) {
        status = parsed.error.code;
      }
      if (typeof parsed.error?.status === 'string' && !reason) {
        reason = parsed.error.status;
      }
    } catch {
      // Ignore partial JSON in message string
    }
  }

  if (!status) {
    const match = rawMessage.match(/\b(400|401|403|404|408|429|500|502|503|504)\b/);
    if (match) {
      status = Number(match[1]);
    }
  }

  const upper = `${reason} ${rawMessage}`.toUpperCase();

  const isAuthError =
    status === 401 ||
    status === 403 ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('INVALID_API_KEY') ||
    upper.includes('API KEY NOT VALID');

  const isQuotaExhausted =
    upper.includes('QUOTA') ||
    upper.includes('QUOTAFAILURE') ||
    upper.includes('BILLING') ||
    upper.includes('EXCEEDED YOUR CURRENT QUOTA') ||
    upper.includes('FREE_TIER');

  const isRateLimited =
    status === 429 ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('RATE_LIMIT') ||
    upper.includes('TOO MANY REQUESTS');

  const isServiceUnavailable =
    status === 503 ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('OVERLOADED') ||
    upper.includes('MODEL IS CURRENTLY EXPERIENCING HIGH DEMAND');

  const isTimeout =
    status === 408 ||
    status === 504 ||
    upper.includes('TIMEOUT') ||
    upper.includes('TIMED OUT') ||
    upper.includes('DEADLINE_EXCEEDED') ||
    upper.includes('ABORTERROR');

  const isNotFound =
    status === 404 ||
    upper.includes('NOT_FOUND') ||
    upper.includes('NO LONGER AVAILABLE');

  if (!reason) {
    if (isServiceUnavailable) reason = 'UNAVAILABLE';
    else if (isQuotaExhausted) reason = 'QUOTA_EXCEEDED';
    else if (isRateLimited) reason = 'RESOURCE_EXHAUSTED';
    else if (isTimeout) reason = 'DEADLINE_EXCEEDED';
    else if (isAuthError) reason = 'PERMISSION_DENIED';
    else if (isNotFound) reason = 'NOT_FOUND';
    else if (status) reason = `HTTP_${status}`;
    else reason = 'UNKNOWN_ERROR';
  }

  return {
    status,
    reason,
    rawMessage,
    isQuotaExhausted,
    isRateLimited,
    isServiceUnavailable,
    isTimeout,
    isAuthError,
    isNotFound,
  };
}

function extractRetryAfterMs(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const obj = err as Record<string, unknown>;
  const headers = obj.headers as Record<string, string | undefined> | undefined;
  const retryAfter = headers?.['retry-after'] ?? headers?.['Retry-After'];
  if (!retryAfter) return null;

  const seconds = Number(retryAfter);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(seconds * 1000, MAX_BACKOFF_MS);
  }
  return null;
}

function isRetryableTransientError(details: ParsedErrorDetails, err: unknown): boolean {
  if (err instanceof GeminiConfigError) return false;
  if (details.isAuthError || details.isNotFound) return false;

  // Hard billing/plan quota exhaustion generally cannot recover in 1-2s retries,
  // though transient rate limits (429 RPM/TPM) do recover with backoff.
  if (details.isRateLimited && details.isQuotaExhausted && details.rawMessage.toUpperCase().includes('BILLING')) {
    return false;
  }

  if (details.isServiceUnavailable || details.isRateLimited || details.isTimeout) {
    return true;
  }

  if (details.status && [500, 502, 503, 504].includes(details.status)) {
    return true;
  }

  const upper = details.rawMessage.toUpperCase();
  return (
    upper.includes('INTERNAL') ||
    upper.includes('ECONNRESET') ||
    upper.includes('ETIMEDOUT') ||
    upper.includes('FETCH FAILED') ||
    upper.includes('EMPTY_RESPONSE')
  );
}

function canSwitchToFallbackModel(details: ParsedErrorDetails, err: unknown): boolean {
  if (err instanceof GeminiConfigError) return false;
  if (details.isAuthError) return false;

  // Switch to configured supported fallback model only when primary is unavailable,
  // rate-limited, timing out, or returning 404/5xx.
  return (
    details.isServiceUnavailable ||
    details.isRateLimited ||
    details.isTimeout ||
    details.isNotFound ||
    Boolean(details.status && details.status >= 500)
  );
}

function computeBackoffMs(retryNumber: number, err: unknown): number {
  const retryAfter = extractRetryAfterMs(err);
  if (retryAfter !== null) {
    return retryAfter;
  }
  const exponential = Math.min(BASE_BACKOFF_MS * Math.pow(2, retryNumber), MAX_BACKOFF_MS);
  const jitter = Math.floor(Math.random() * 250);
  return Math.min(exponential + jitter, MAX_BACKOFF_MS);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function logGeminiFailure(context: {
  operation: 'studio.run' | 'studio.chat';
  model: string;
  isFallback: boolean;
  apiVersion: string;
  attempt: number;
  maxAttempts: number;
  durationMs: number;
  details: ParsedErrorDetails;
  nextAction: string;
}): void {
  console.error(
    '[SHABIR_AI_GEMINI_ERROR]',
    JSON.stringify({
      operation: context.operation,
      model: context.model,
      isFallback: context.isFallback,
      apiVersion: context.apiVersion,
      attempt: context.attempt,
      maxAttempts: context.maxAttempts,
      durationMs: context.durationMs,
      httpStatus: context.details.status ?? null,
      reason: context.details.reason,
      isQuotaExhausted: context.details.isQuotaExhausted,
      isRateLimited: context.details.isRateLimited,
      isServiceUnavailable: context.details.isServiceUnavailable,
      nextAction: context.nextAction,
      errorDetail: sanitizeLogText(context.details.rawMessage).slice(0, 600),
    }),
  );
}

async function withTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      operation(controller.signal),
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error(`${label} TIMEOUT after ${timeoutMs}ms`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function formatGeminiError(err: unknown): FormattedGeminiError {
  if (err instanceof GeminiConfigError) {
    return {
      status: err.status,
      message: err.message,
      code: err.code,
      reason: err.code,
    };
  }

  const details = parseGeminiErrorDetails(err);

  if (details.isAuthError) {
    return {
      status: details.status === 403 ? 403 : 401,
      message:
        'Gemini API key मान्य नहीं है या इसे अनुमति नहीं मिली है। कृपया सर्वर की GEMINI_API_KEY जांचें।',
      code: 'API_KEY_INVALID',
      reason: details.reason,
    };
  }

  if (details.isQuotaExhausted && details.isRateLimited) {
    return {
      status: 429,
      message:
        'Gemini API का कोटा (Quota) समाप्त हो गया है (Error 429)। कृपया कुछ समय बाद कोशिश करें या अपना API प्लान/कोटा जांचें।',
      code: 'QUOTA_EXCEEDED',
      reason: details.reason,
    };
  }

  if (details.isRateLimited) {
    return {
      status: 429,
      message:
        'अभी AI अनुरोधों की रफ़्तार सीमा (Rate Limit 429) पूरी हो गई है। कृपया कुछ सेकंड रुकें और फिर प्रयास करें।',
      code: 'RATE_LIMITED',
      reason: details.reason,
    };
  }

  if (details.isServiceUnavailable) {
    return {
      status: 503,
      message:
        'Gemini AI मॉडल पर अभी बहुत अधिक लोड है (Error 503)। रीट्राई और फ़ॉलबैक के बाद भी सेवा अभी व्यस्त है—कृपया कुछ सेकंड बाद फिर प्रयास करें।',
      code: 'SERVICE_UNAVAILABLE',
      reason: details.reason,
    };
  }

  if (details.isNotFound) {
    return {
      status: 404,
      message:
        'कॉन्फ़िगर किया गया Gemini मॉडल वर्तमान API वर्ज़न या API key पर उपलब्ध नहीं है (Error 404)।',
      code: 'MODEL_NOT_FOUND',
      reason: details.reason,
    };
  }

  if (details.isTimeout) {
    return {
      status: 504,
      message:
        'AI सर्वर से जवाब मिलने में समय सीमा से अधिक देरी हुई (Timeout)। कृपया कुछ क्षण बाद दोबारा प्रयास करें।',
      code: 'UPSTREAM_TIMEOUT',
      reason: details.reason,
    };
  }

  if (details.status && details.status >= 500) {
    return {
      status: 502,
      message: `AI सर्वर से अस्थायी त्रुटि (${details.status}) प्राप्त हुई। कृपया थोड़ी देर बाद फिर प्रयास करें।`,
      code: 'UPSTREAM_ERROR',
      reason: details.reason,
    };
  }

  if (details.status === 400) {
    return {
      status: 400,
      message: 'अनुरोध का प्रारूप सही नहीं है। कृपया अपना संदेश या प्रॉम्प्ट बदलकर फिर प्रयास करें।',
      code: 'BAD_REQUEST',
      reason: details.reason,
    };
  }

  return {
    status: 500,
    message: 'AI जवाब तैयार करने में समस्या आई है। कृपया कुछ देर बाद फिर से कोशिश करें।',
    code: 'GEMINI_ERROR',
    reason: details.reason,
  };
}

export async function runStructuredInteraction<T>(
  params: StructuredInteractionParams,
): Promise<{ data: T; model: string }> {
  const { ai, apiVersion } = getGeminiClient();
  const models = getConfiguredModels();
  const startedAt = Date.now();
  let lastError: unknown;

  for (let mIdx = 0; mIdx < models.length; mIdx += 1) {
    const { model, isFallback } = models[mIdx];
    const maxAttempts = isFallback ? 2 : MAX_RETRIES + 1;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const elapsed = Date.now() - startedAt;
      const remainingBudget = TOTAL_BUDGET_MS - elapsed;
      if (remainingBudget < 3000) {
        break;
      }

      const attemptStart = Date.now();
      const timeoutMs = Math.min(ATTEMPT_TIMEOUT_MS, remainingBudget);

      try {
        const interaction = await withTimeout(
          (signal) =>
            ai.interactions.create(
              {
                model,
                input: params.input,
                system_instruction: params.systemInstruction,
                generation_config: { thinking_level: 'low' },
                store: false,
                response_format: {
                  type: 'text',
                  mime_type: 'application/json',
                  schema: params.schema,
                },
              },
              { signal },
            ),
          timeoutMs,
          `interactions.create(${model})`,
        );

        const text = interaction.output_text?.trim();
        if (!text) {
          throw new Error('EMPTY_RESPONSE from Gemini interaction.');
        }

        const parsed = JSON.parse(text) as T;
        return { data: parsed, model };
      } catch (err) {
        lastError = err;
        const details = parseGeminiErrorDetails(err);
        const retryable = isRetryableTransientError(details, err);
        const hasMoreRetries = attempt < maxAttempts - 1;
        const backoffMs = computeBackoffMs(attempt, err);
        const enoughBudgetForRetry =
          Date.now() - startedAt + backoffMs + 3000 < TOTAL_BUDGET_MS;

        if (retryable && hasMoreRetries && enoughBudgetForRetry) {
          logGeminiFailure({
            operation: 'studio.run',
            model,
            isFallback,
            apiVersion,
            attempt: attempt + 1,
            maxAttempts,
            durationMs: Date.now() - attemptStart,
            details,
            nextAction: `retry_in_${backoffMs}ms`,
          });
          await sleep(backoffMs);
          continue;
        }

        const hasFallbackNext = mIdx < models.length - 1;
        const canSwitch = hasFallbackNext && canSwitchToFallbackModel(details, err);
        logGeminiFailure({
          operation: 'studio.run',
          model,
          isFallback,
          apiVersion,
          attempt: attempt + 1,
          maxAttempts,
          durationMs: Date.now() - attemptStart,
          details,
          nextAction: canSwitch ? `switch_to_fallback_${models[mIdx + 1].model}` : 'abort_and_report',
        });

        if (!canSwitch) {
          throw err;
        }
        break;
      }
    }
  }

  throw lastError ?? new Error('Unable to complete Gemini interaction.');
}

export async function streamChatInteraction(params: StreamChatParams): Promise<{ model: string }> {
  const { ai, apiVersion } = getGeminiClient();
  const models = getConfiguredModels();
  const startedAt = Date.now();
  let lastError: unknown;

  const steps = [
    ...params.history.slice(-12).map((turn) => ({
      type: turn.role === 'user' ? ('user_input' as const) : ('model_output' as const),
      content: [{ type: 'text' as const, text: turn.text.trim() }],
    })),
    {
      type: 'user_input' as const,
      content: [{ type: 'text' as const, text: params.message.trim() }],
    },
  ];

  for (let mIdx = 0; mIdx < models.length; mIdx += 1) {
    const { model, isFallback } = models[mIdx];
    const maxAttempts = isFallback ? 2 : MAX_RETRIES + 1;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const elapsed = Date.now() - startedAt;
      const remainingBudget = TOTAL_BUDGET_MS - elapsed;
      if (remainingBudget < 3000) {
        break;
      }

      const attemptStart = Date.now();
      const timeoutMs = Math.min(ATTEMPT_TIMEOUT_MS, remainingBudget);
      let emittedFirstChunk = false;
      const streamAbort = new AbortController();
      let firstChunkTimer: ReturnType<typeof setTimeout> | undefined;
      let iterator: AsyncIterator<unknown> | undefined;

      try {
        const openTimeout = new Promise<never>((_, reject) => {
          firstChunkTimer = setTimeout(() => {
            streamAbort.abort();
            reject(new Error(`interactions.stream(${model}) TIMEOUT after ${timeoutMs}ms`));
          }, timeoutMs);
        });

        const stream = await Promise.race([
          ai.interactions.create(
            {
              model,
              input: steps,
              system_instruction: params.systemInstruction,
              generation_config: { thinking_level: 'low' },
              stream: true,
              store: false,
            },
            { signal: streamAbort.signal },
          ),
          openTimeout,
        ]);

        iterator = stream[Symbol.asyncIterator]();

        while (true) {
          const nextStep = emittedFirstChunk
            ? await iterator.next()
            : await Promise.race([iterator.next(), openTimeout]);

          if (nextStep.done) {
            break;
          }

          const event = nextStep.value as {
            event_type?: string;
            error?: { code?: string; message?: string };
            delta?: { type?: string; text?: string };
          };

          if (event.event_type === 'error') {
            const errMsg = event.error?.message || event.error?.code || 'Stream error';
            const streamErr = new Error(errMsg) as Error & { status?: number; code?: string };
            if (event.error?.code) {
              const codeStr = String(event.error.code).toUpperCase();
              streamErr.code = codeStr;
              if (codeStr.includes('UNAVAILABLE')) streamErr.status = 503;
              else if (codeStr.includes('RESOURCE_EXHAUSTED')) streamErr.status = 429;
              else if (codeStr.includes('PERMISSION_DENIED')) streamErr.status = 403;
              else if (codeStr.includes('NOT_FOUND')) streamErr.status = 404;
            }
            throw streamErr;
          }

          if (
            event.event_type === 'step.delta' &&
            event.delta?.type === 'text' &&
            event.delta.text
          ) {
            if (!emittedFirstChunk) {
              emittedFirstChunk = true;
              if (firstChunkTimer) {
                clearTimeout(firstChunkTimer);
                firstChunkTimer = undefined;
              }
              params.onFirstChunk?.();
            }
            params.onDelta(event.delta.text);
          }
        }

        if (!emittedFirstChunk) {
          throw new Error('EMPTY_RESPONSE from Gemini stream.');
        }

        return { model };
      } catch (err) {
        if (firstChunkTimer) {
          clearTimeout(firstChunkTimer);
          firstChunkTimer = undefined;
        }
        streamAbort.abort();
        await iterator?.return?.().catch(() => undefined);
        lastError = err;

        const details = parseGeminiErrorDetails(err);

        if (emittedFirstChunk) {
          logGeminiFailure({
            operation: 'studio.chat',
            model,
            isFallback,
            apiVersion,
            attempt: attempt + 1,
            maxAttempts,
            durationMs: Date.now() - attemptStart,
            details,
            nextAction: 'abort_mid_stream',
          });
          throw err;
        }

        const retryable = isRetryableTransientError(details, err);
        const hasMoreRetries = attempt < maxAttempts - 1;
        const backoffMs = computeBackoffMs(attempt, err);
        const enoughBudgetForRetry =
          Date.now() - startedAt + backoffMs + 3000 < TOTAL_BUDGET_MS;

        if (retryable && hasMoreRetries && enoughBudgetForRetry) {
          logGeminiFailure({
            operation: 'studio.chat',
            model,
            isFallback,
            apiVersion,
            attempt: attempt + 1,
            maxAttempts,
            durationMs: Date.now() - attemptStart,
            details,
            nextAction: `retry_in_${backoffMs}ms`,
          });
          await sleep(backoffMs);
          continue;
        }

        const hasFallbackNext = mIdx < models.length - 1;
        const canSwitch = hasFallbackNext && canSwitchToFallbackModel(details, err);
        logGeminiFailure({
          operation: 'studio.chat',
          model,
          isFallback,
          apiVersion,
          attempt: attempt + 1,
          maxAttempts,
          durationMs: Date.now() - attemptStart,
          details,
          nextAction: canSwitch ? `switch_to_fallback_${models[mIdx + 1].model}` : 'abort_and_report',
        });

        if (!canSwitch) {
          throw err;
        }
        break;
      }
    }
  }

  throw lastError ?? new Error('Unable to complete Gemini chat stream.');
}
