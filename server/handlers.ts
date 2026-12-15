import type { IncomingMessage, ServerResponse } from 'http';
import {
  formatGeminiError,
  getGeminiConfigSummary,
  runStructuredInteraction,
  streamChatInteraction,
} from './gemini';

export interface ServerRequest extends IncomingMessage {
  body?: unknown;
}

interface StudioRunBody {
  tool?: 'research' | 'architect' | 'editorial';
  prompt?: string;
  option?: string;
}

interface ChatHistoryTurn {
  role: 'user' | 'model';
  text: string;
}

interface StudioChatBody {
  message?: string;
  history?: ChatHistoryTurn[];
}

interface ContactBody {
  name?: string;
  email?: string;
  projectType?: string;
  message?: string;
}

export function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export async function readJsonBody<T = Record<string, unknown>>(req: ServerRequest): Promise<T> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      return (req.body.trim() ? JSON.parse(req.body) : {}) as T;
    }
    return req.body as T;
  }

  const MAX_BYTES = 1024 * 1024;
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_BYTES) {
      throw new Error('Request payload too large.');
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    return {} as T;
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error('Invalid JSON request body.');
  }
}

function enforceMethod(req: ServerRequest, res: ServerResponse, method: 'GET' | 'POST'): boolean {
  if ((req.method || 'GET').toUpperCase() !== method) {
    res.setHeader('Allow', method);
    sendJson(res, 405, { error: `Method ${req.method || 'UNKNOWN'} not allowed.` });
    return false;
  }
  return true;
}

export async function handleHealth(req: ServerRequest, res: ServerResponse): Promise<void> {
  if (!enforceMethod(req, res, 'GET')) return;
  sendJson(res, 200, {
    ok: true,
    service: 'shabir-ai-world',
    runtime: process.env.VERCEL ? 'vercel-serverless' : 'node-server',
    gemini: getGeminiConfigSummary(),
  });
}

export async function handlePublicConfig(req: ServerRequest, res: ServerResponse): Promise<void> {
  if (!enforceMethod(req, res, 'GET')) return;

  const cleanEnv = (val: string | undefined): string =>
    (val || '').trim().replace(/^['"]+|['"]+$/g, '').trim();

  let rawUrl = cleanEnv(
    process.env.VITE_SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.SUPABASE_URL,
  );

  const rawKey = cleanEnv(
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.SUPABASE_ANON_KEY,
  );

  if (!rawUrl || !rawKey) {
    sendJson(res, 200, {
      configured: false,
      reason: 'missing',
      hasUrl: Boolean(rawUrl),
      hasKey: Boolean(rawKey),
      supabaseUrl: '',
      supabasePublishableKey: '',
    });
    return;
  }

  if (
    (rawUrl.startsWith('sb_') || rawUrl.startsWith('eyJ')) &&
    (rawKey.includes('http://') || rawKey.includes('https://') || rawKey.includes('.supabase.'))
  ) {
    sendJson(res, 200, {
      configured: false,
      reason: 'swapped_url_and_key',
      hasUrl: true,
      hasKey: true,
      supabaseUrl: '',
      supabasePublishableKey: '',
    });
    return;
  }

  if (/^[a-z0-9-]+\.supabase\.(co|in|net)$/i.test(rawUrl)) {
    rawUrl = `https://${rawUrl}`;
  }

  let derivedFromProjectRef = false;
  if (/^[a-z0-9]{15,30}$/i.test(rawUrl)) {
    rawUrl = `https://${rawUrl.toLowerCase()}.supabase.co`;
    derivedFromProjectRef = true;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      throw new Error('Invalid protocol');
    }
    const host = parsedUrl.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      throw new Error('Disallowed host');
    }
  } catch {
    sendJson(res, 200, {
      configured: false,
      reason: 'invalid_url',
      hasUrl: true,
      hasKey: true,
      supabaseUrl: '',
      supabasePublishableKey: '',
    });
    return;
  }

  const isSecretKey = (() => {
    if (rawKey.startsWith('sb_secret_')) return true;
    const parts = rawKey.split('.');
    if (parts.length === 3) {
      try {
        const decoded = JSON.parse(
          Buffer.from(parts[1], 'base64url').toString('utf8'),
        ) as { role?: string };
        if (decoded.role === 'service_role') return true;
      } catch {
        // Non-JWT publishable key format
      }
    }
    return false;
  })();

  if (isSecretKey) {
    sendJson(res, 200, {
      configured: false,
      reason: 'secret_key_blocked',
      hasUrl: true,
      hasKey: false,
      supabaseUrl: '',
      supabasePublishableKey: '',
    });
    return;
  }

  let authReachable = false;
  let authStatusCode: number | null = null;
  try {
    const checkRes = await fetch(`${parsedUrl.origin}/auth/v1/settings`, {
      headers: {
        apikey: rawKey,
      },
      signal: AbortSignal.timeout(4000),
    });
    authStatusCode = checkRes.status;
    authReachable = checkRes.ok;
  } catch {
    authReachable = false;
  }

  if (derivedFromProjectRef && !authReachable) {
    sendJson(res, 200, {
      configured: false,
      reason: 'project_ref_only',
      authReachable: false,
      authStatusCode,
      hasUrl: true,
      hasKey: true,
      supabaseUrl: '',
      supabasePublishableKey: '',
    });
    return;
  }

  sendJson(res, 200, {
    configured: true,
    reason: authReachable ? 'verified' : 'configured_unverified',
    authReachable,
    authStatusCode,
    derivedFromProjectRef,
    hasUrl: true,
    hasKey: true,
    supabaseUrl: parsedUrl.origin,
    supabasePublishableKey: rawKey,
  });
}

export async function handleStudioRun(req: ServerRequest, res: ServerResponse): Promise<void> {
  if (!enforceMethod(req, res, 'POST')) return;

  let body: StudioRunBody;
  try {
    body = await readJsonBody<StudioRunBody>(req);
  } catch (err) {
    sendJson(res, 400, { error: err instanceof Error ? err.message : 'अनुरोध डेटा सही नहीं है।' });
    return;
  }

  const tool = body.tool;
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  const option = typeof body.option === 'string' ? body.option.trim() : '';

  if (!tool || !['research', 'architect', 'editorial'].includes(tool)) {
    sendJson(res, 400, { error: 'कृपया एक मान्य स्टूडियो टूल चुनें।' });
    return;
  }

  if (!prompt || prompt.length < 4 || prompt.length > 2500) {
    sendJson(res, 400, { error: 'कृपया 4 से 2,500 अक्षरों के बीच प्रॉम्प्ट दर्ज करें।' });
    return;
  }

  try {
    if (tool === 'research') {
      const audience = option || 'Product & Engineering Leaders';
      const { data } = await runStructuredInteraction<Record<string, unknown>>({
        input: `Topic: ${prompt}\nTarget Audience: ${audience}`,
        systemInstruction:
          'You are a senior applied AI researcher at SHABIR AI WORLD. Produce a clear, concrete research brief with zero marketing fluff. Keep insights practical and specific.',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'Concise title for the research brief' },
            summary: { type: 'string', description: 'Two to three sentence executive summary' },
            audienceFit: { type: 'string', description: 'Why this matters to the specified audience' },
            keyInsights: {
              type: 'array',
              items: { type: 'string' },
              description: 'Three to four concrete research findings',
            },
            actionSteps: {
              type: 'array',
              items: { type: 'string' },
              description: 'Three prioritized next steps to implement',
            },
          },
          required: ['title', 'summary', 'audienceFit', 'keyInsights', 'actionSteps'],
        },
      });

      sendJson(res, 200, { tool: 'research', data });
      return;
    }

    if (tool === 'architect') {
      const stack = option || 'TypeScript, React & Express';
      const { data } = await runStructuredInteraction<Record<string, unknown>>({
        input: `Feature or System Request: ${prompt}\nPreferred Stack: ${stack}`,
        systemInstruction:
          'You are a principal full-stack web architect at SHABIR AI WORLD. Provide clean browser-first web architecture using TypeScript, responsive UI principles, and secure server endpoints.',
        schema: {
          type: 'object',
          properties: {
            architectureTitle: { type: 'string', description: 'Name of the web architecture' },
            overview: { type: 'string', description: 'Concise technical summary of the approach' },
            endpoints: {
              type: 'array',
              items: { type: 'string' },
              description: 'Three recommended API routes or data contracts',
            },
            codeSnippet: {
              type: 'string',
              description: 'Clean TypeScript example (10-20 lines) illustrating the core handler or hook',
            },
            edgeCases: {
              type: 'array',
              items: { type: 'string' },
              description: 'Three browser, mobile, or security edge cases to verify',
            },
          },
          required: ['architectureTitle', 'overview', 'endpoints', 'codeSnippet', 'edgeCases'],
        },
      });

      sendJson(res, 200, { tool: 'architect', data });
      return;
    }

    const tone = option || 'Direct & Plain-English';
    const { data } = await runStructuredInteraction<Record<string, unknown>>({
      input: `Product or Announcement: ${prompt}\nEditorial Tone: ${tone}`,
      systemInstruction:
        'You are an editorial copy director at SHABIR AI WORLD. Write crisp, concrete copy without hype or generic buzzwords like unlock, empower, or supercharge.',
      schema: {
        type: 'object',
        properties: {
          headline: { type: 'string', description: 'Primary landing page headline under 10 words' },
          subheadline: { type: 'string', description: 'One clear supporting sentence' },
          valueProposition: { type: 'string', description: 'Short paragraph explaining concrete user value' },
          shortPost: { type: 'string', description: 'Ready-to-publish announcement post for web or social' },
          callToAction: { type: 'string', description: 'Short 2-4 word button label' },
        },
        required: ['headline', 'subheadline', 'valueProposition', 'shortPost', 'callToAction'],
      },
    });

    sendJson(res, 200, { tool: 'editorial', data });
  } catch (err) {
    const formatted = formatGeminiError(err);
    sendJson(res, formatted.status, {
      error: formatted.message,
      code: formatted.code,
      reason: formatted.reason,
    });
  }
}

export async function handleStudioChat(req: ServerRequest, res: ServerResponse): Promise<void> {
  if (!enforceMethod(req, res, 'POST')) return;

  let body: StudioChatBody;
  try {
    body = await readJsonBody<StudioChatBody>(req);
  } catch (err) {
    sendJson(res, 400, { error: err instanceof Error ? err.message : 'अनुरोध डेटा सही नहीं है।' });
    return;
  }

  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const rawHistory = Array.isArray(body.history) ? body.history : [];

  if (!message || message.length > 2500) {
    sendJson(res, 400, { error: 'कृपया 1 से 2,500 अक्षरों के बीच संदेश लिखें।' });
    return;
  }

  const sanitizedHistory = rawHistory
    .filter(
      (turn): turn is ChatHistoryTurn =>
        Boolean(turn) &&
        (turn.role === 'user' || turn.role === 'model') &&
        typeof turn.text === 'string' &&
        turn.text.trim().length > 0,
    )
    .slice(-12)
    .map((turn) => ({
      role: turn.role,
      text: turn.text.trim(),
    }));

  let headersFlushed = false;

  try {
    await streamChatInteraction({
      message,
      history: sanitizedHistory,
      systemInstruction:
        'You are Shabir AI, the interactive assistant on the SHABIR AI WORLD public website. Answer clearly, concisely, and practically about web engineering, applied AI workflows, mobile-responsive browser apps, and product design. Use clean Markdown formatting when helpful.',
      onFirstChunk: () => {
        if (!headersFlushed && !res.headersSent) {
          headersFlushed = true;
          res.writeHead(200, {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
          });
        }
      },
      onDelta: (text) => {
        res.write(`data: ${JSON.stringify({ text })}\n\n`);
      },
    });

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    const formatted = formatGeminiError(err);
    if (!res.headersSent && !headersFlushed) {
      sendJson(res, formatted.status, {
        error: formatted.message,
        code: formatted.code,
        reason: formatted.reason,
      });
    } else {
      res.write(
        `data: ${JSON.stringify({
          error: formatted.message,
          code: formatted.code,
          reason: formatted.reason,
        })}\n\n`,
      );
      res.end();
    }
  }
}

export async function handleContact(req: ServerRequest, res: ServerResponse): Promise<void> {
  if (!enforceMethod(req, res, 'POST')) return;

  let body: ContactBody;
  try {
    body = await readJsonBody<ContactBody>(req);
  } catch (err) {
    sendJson(res, 400, { error: err instanceof Error ? err.message : 'Invalid request body.' });
    return;
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const projectType =
    typeof body.projectType === 'string' && body.projectType.trim()
      ? body.projectType.trim()
      : 'Web Application';
  const message = typeof body.message === 'string' ? body.message.trim() : '';

  if (name.length < 2 || name.length > 100) {
    sendJson(res, 400, { error: 'Please enter your name (2 to 100 characters).' });
    return;
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(email) || email.length > 160) {
    sendJson(res, 400, { error: 'Please provide a valid email address.' });
    return;
  }

  if (message.length < 10 || message.length > 2000) {
    sendJson(res, 400, { error: 'Please include a short project note (at least 10 characters).' });
    return;
  }

  const referenceId = `SAW-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const receivedAt = new Date().toISOString();

  sendJson(res, 201, {
    ok: true,
    referenceId,
    projectType,
    receivedAt,
    message: `Thank you, ${name}. Your inquiry has been logged for review.`,
  });
}
