import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel, GenerateContentResponse } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Add a valid key in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return { status: 500, message: raw };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403') || raw.includes('400')) {
    return {
      status: 400,
      message: 'The configured Gemini API key could not be validated. Please check your key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Rate limit reached for the current API quota. Please wait a moment or check your billing tier.',
    };
  }
  return {
    status: 500,
    message: raw || 'Unable to process the AI request right now.',
  };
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

interface StoredInquiry {
  referenceId: string;
  name: string;
  email: string;
  projectType: string;
  message: string;
  receivedAt: string;
}

const recentInquiries: StoredInquiry[] = [];

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'shabir-ai-world' });
  });

  app.get('/api/public-config', async (_req: Request, res: Response) => {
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
      res.json({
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
      res.json({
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
      res.json({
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
      res.json({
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
      res.json({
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

    res.json({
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
  });

  app.post('/api/studio/run', async (req: Request, res: Response) => {
    const body = (req.body || {}) as StudioRunBody;
    const tool = body.tool;
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const option = typeof body.option === 'string' ? body.option.trim() : '';

    if (!tool || !['research', 'architect', 'editorial'].includes(tool)) {
      res.status(400).json({ error: 'Please select a valid studio tool.' });
      return;
    }

    if (!prompt || prompt.length < 4 || prompt.length > 2500) {
      res.status(400).json({ error: 'Please enter a prompt between 4 and 2,500 characters.' });
      return;
    }

    try {
      const ai = getGeminiClient();

      if (tool === 'research') {
        const audience = option || 'Product & Engineering Leaders';
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Topic: ${prompt}\nTarget Audience: ${audience}`,
          config: {
            systemInstruction:
              'You are a senior applied AI researcher at SHABIR AI WORLD. Produce a clear, concrete research brief with zero marketing fluff. Keep insights practical and specific.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING, description: 'Concise title for the research brief' },
                summary: { type: Type.STRING, description: 'Two to three sentence executive summary' },
                audienceFit: { type: Type.STRING, description: 'Why this matters to the specified audience' },
                keyInsights: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Three to four concrete research findings',
                },
                actionSteps: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Three prioritized next steps to implement',
                },
              },
              required: ['title', 'summary', 'audienceFit', 'keyInsights', 'actionSteps'],
            },
          },
        });

        const parsed = JSON.parse((response.text ?? '{}').trim());
        res.json({ tool: 'research', data: parsed });
        return;
      }

      if (tool === 'architect') {
        const stack = option || 'TypeScript, React & Express';
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Feature or System Request: ${prompt}\nPreferred Stack: ${stack}`,
          config: {
            systemInstruction:
              'You are a principal full-stack web architect at SHABIR AI WORLD. Provide clean browser-first web architecture using TypeScript, responsive UI principles, and secure server endpoints.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                architectureTitle: { type: Type.STRING, description: 'Name of the web architecture' },
                overview: { type: Type.STRING, description: 'Concise technical summary of the approach' },
                endpoints: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Three recommended API routes or data contracts',
                },
                codeSnippet: {
                  type: Type.STRING,
                  description: 'Clean TypeScript example (10-20 lines) illustrating the core handler or hook',
                },
                edgeCases: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Three browser, mobile, or security edge cases to verify',
                },
              },
              required: ['architectureTitle', 'overview', 'endpoints', 'codeSnippet', 'edgeCases'],
            },
          },
        });

        const parsed = JSON.parse((response.text ?? '{}').trim());
        res.json({ tool: 'architect', data: parsed });
        return;
      }

      const tone = option || 'Direct & Plain-English';
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Product or Announcement: ${prompt}\nEditorial Tone: ${tone}`,
        config: {
          systemInstruction:
            'You are an editorial copy director at SHABIR AI WORLD. Write crisp, concrete copy without hype or generic buzzwords like unlock, empower, or supercharge.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING, description: 'Primary landing page headline under 10 words' },
              subheadline: { type: Type.STRING, description: 'One clear supporting sentence' },
              valueProposition: { type: Type.STRING, description: 'Short paragraph explaining concrete user value' },
              shortPost: { type: Type.STRING, description: 'Ready-to-publish announcement post for web or social' },
              callToAction: { type: Type.STRING, description: 'Short 2-4 word button label' },
            },
            required: ['headline', 'subheadline', 'valueProposition', 'shortPost', 'callToAction'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ tool: 'editorial', data: parsed });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/studio/chat', async (req: Request, res: Response) => {
    const body = (req.body || {}) as StudioChatBody;
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const rawHistory = Array.isArray(body.history) ? body.history : [];

    if (!message || message.length > 2500) {
      res.status(400).json({ error: 'Please enter a message between 1 and 2,500 characters.' });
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
        parts: [{ text: turn.text.trim() }],
      }));

    try {
      const ai = getGeminiClient();
      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        history: sanitizedHistory,
        config: {
          systemInstruction:
            'You are Shabir AI, the interactive assistant on the SHABIR AI WORLD public website. Answer clearly, concisely, and practically about web engineering, applied AI workflows, mobile-responsive browser apps, and product design. Use clean Markdown formatting when helpful.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();

      const stream = await chat.sendMessageStream({ message });
      for await (const chunk of stream) {
        const c = chunk as GenerateContentResponse;
        if (c.text) {
          res.write(`data: ${JSON.stringify({ text: c.text })}\n\n`);
        }
      }
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (err) {
      const formatted = formatGeminiError(err);
      if (!res.headersSent) {
        res.status(formatted.status).json({ error: formatted.message });
      } else {
        res.write(`data: ${JSON.stringify({ error: formatted.message })}\n\n`);
        res.end();
      }
    }
  });

  app.post('/api/contact', (req: Request, res: Response) => {
    const body = (req.body || {}) as ContactBody;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const projectType = typeof body.projectType === 'string' ? body.projectType.trim() : 'Web Application';
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (name.length < 2 || name.length > 100) {
      res.status(400).json({ error: 'Please enter your name (2 to 100 characters).' });
      return;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(email) || email.length > 160) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }

    if (message.length < 10 || message.length > 2000) {
      res.status(400).json({ error: 'Please include a short project note (at least 10 characters).' });
      return;
    }

    const referenceId = `SAW-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const inquiry: StoredInquiry = {
      referenceId,
      name,
      email,
      projectType,
      message,
      receivedAt: new Date().toISOString(),
    };

    recentInquiries.unshift(inquiry);
    if (recentInquiries.length > 50) {
      recentInquiries.pop();
    }

    res.status(201).json({
      ok: true,
      referenceId: inquiry.referenceId,
      receivedAt: inquiry.receivedAt,
      message: `Thank you, ${inquiry.name}. Your inquiry has been logged for review.`,
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SHABIR AI WORLD server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
