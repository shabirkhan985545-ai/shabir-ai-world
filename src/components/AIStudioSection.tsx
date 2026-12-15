import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Loader2,
  Moon,
  RotateCcw,
  Send,
  Sun,
  Trash2,
} from 'lucide-react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { apiUrl } from '../lib/api';
import {
  deleteGenerationHistory,
  insertGenerationHistory,
} from '../lib/supabaseService';
import type {
  ChatMessage,
  GenerationHistoryRecord,
  SavedNotebookItem,
  StructuredStudioResult,
  StudioMode,
  UserProfile,
} from '../types';

interface AIStudioSectionProps {
  isDark: boolean;
  onToggleTheme: () => void;
  user: SupabaseUser | null;
  profile: UserProfile | null;
  historyItems: GenerationHistoryRecord[];
  historyLoading: boolean;
  historyError: string | null;
  onHistoryCreated: (record: GenerationHistoryRecord) => void;
  onHistoryDeleted: (recordId: string) => void;
  onOpenAuth: () => void;
}

const STORAGE_KEY = 'shabir_ai_world_saved_runs';

const STUDIO_MODES: { id: StudioMode; label: string; description: string }[] = [
  {
    id: 'chat',
    label: 'Ask Shabir AI',
    description: 'Live conversational guidance streamed directly from our server.',
  },
  {
    id: 'research',
    label: 'Research Brief',
    description: 'Turn a product question or market topic into structured findings.',
  },
  {
    id: 'architect',
    label: 'Web Architect',
    description: 'Draft TypeScript API contracts, code patterns, and mobile checks.',
  },
  {
    id: 'editorial',
    label: 'Editorial Copy',
    description: 'Write clear landing headlines, value statements, and launch notes.',
  },
];

const CHAT_STARTERS = [
  'How do I make a web dashboard feel fast on iPhone and Android?',
  'Outline a clean REST API contract for a public booking website.',
  'What are three practical ways to use AI in small-business operations?',
];

const TOOL_OPTIONS: Record<Exclude<StudioMode, 'chat'>, string[]> = {
  research: ['Product Leaders', 'Small Business Owners', 'Software Engineers'],
  architect: ['TypeScript & React', 'Full-Stack Express API', 'Mobile-First Web UI'],
  editorial: ['Direct & Plain-English', 'Editorial & Measured', 'Technical & Concise'],
};

const TOOL_SAMPLES: Record<Exclude<StudioMode, 'chat'>, string> = {
  research:
    'Evaluating browser-first web apps versus native mobile apps for customer service portals in 2026.',
  architect:
    'A public quote request workflow with client validation, Express rate-safe handling, and email confirmation.',
  editorial:
    'Launching a browser-based inventory tracker built for independent retail stores on phones and tablets.',
};

function formatStructuredAsText(result: StructuredStudioResult): string {
  if (result.tool === 'research') {
    const d = result.data;
    return [
      `# ${d.title}`,
      '',
      d.summary,
      '',
      `Audience Fit: ${d.audienceFit}`,
      '',
      'Key Insights:',
      ...d.keyInsights.map((i) => `- ${i}`),
      '',
      'Next Steps:',
      ...d.actionSteps.map((s, idx) => `${idx + 1}. ${s}`),
    ].join('\n');
  }
  if (result.tool === 'architect') {
    const d = result.data;
    return [
      `# ${d.architectureTitle}`,
      '',
      d.overview,
      '',
      'API Endpoints:',
      ...d.endpoints.map((e) => `- ${e}`),
      '',
      'TypeScript Example:',
      d.codeSnippet,
      '',
      'Edge Cases:',
      ...d.edgeCases.map((c) => `- ${c}`),
    ].join('\n');
  }
  const d = result.data;
  return [
    `Headline: ${d.headline}`,
    `Subheadline: ${d.subheadline}`,
    '',
    d.valueProposition,
    '',
    `Post Draft:\n${d.shortPost}`,
    '',
    `Button Label: ${d.callToAction}`,
  ].join('\n');
}

function getStructuredTitle(result: StructuredStudioResult): string {
  if (result.tool === 'research') return result.data.title;
  if (result.tool === 'architect') return result.data.architectureTitle;
  return result.data.headline;
}

function formatStudioClientError(status?: number, serverMessage?: string): string {
  if (serverMessage && serverMessage.trim()) {
    return serverMessage.trim();
  }
  if (status === 503) {
    return 'AI सर्वर पर अभी बहुत अधिक ट्रैफ़िक है (Error 503)। कृपया कुछ सेकंड बाद फिर से प्रयास करें।';
  }
  if (status === 429) {
    return 'अभी AI अनुरोधों की सीमा पूरी हो गई है (Error 429)। कृपया थोड़ी देर रुककर फिर कोशिश करें।';
  }
  if (status === 401 || status === 403) {
    return 'Gemini API की अनुमति मान्य नहीं है। कृपया सर्वर की GEMINI_API_KEY जांचें।';
  }
  if (status === 404) {
    return 'AI सेवा का मार्ग या मॉडल उपलब्ध नहीं मिला (Error 404)।';
  }
  if (status === 504) {
    return 'AI सर्वर से जवाब मिलने में समय सीमा पूरी हो गई (Error 504)। कृपया फिर से प्रयास करें।';
  }
  if (status && status >= 500) {
    return `AI सर्वर अभी अस्थायी रूप से व्यस्त है (Error ${status})। कृपया कुछ देर बाद दोबारा प्रयास करें।`;
  }
  return 'AI से जवाब प्राप्त करने में समस्या आई। कृपया कुछ देर बाद फिर से कोशिश करें।';
}

function normalizeCatchError(err: unknown): string {
  const raw = err instanceof Error ? err.message : '';
  const lower = raw.toLowerCase();
  if (
    !raw ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('load failed')
  ) {
    return 'Shabir AI सर्वर से संपर्क नहीं हो पा रहा है। कृपया अपना इंटरनेट जांचें और फिर से कोशिश करें।';
  }
  return raw;
}

export function AIStudioSection({
  isDark,
  onToggleTheme,
  user,
  profile,
  historyItems,
  historyLoading,
  historyError,
  onHistoryCreated,
  onHistoryDeleted,
  onOpenAuth,
}: AIStudioSectionProps) {
  const [mode, setMode] = useState<StudioMode>('chat');

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: 'Welcome to SHABIR AI WORLD. Ask a question about web engineering, responsive mobile design, or applied AI workflows to begin.',
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Structured tool state
  const [toolPrompt, setToolPrompt] = useState('');
  const [selectedOption, setSelectedOption] = useState<string>(TOOL_OPTIONS.research[0]);
  const [toolLoading, setToolLoading] = useState(false);
  const [toolError, setToolError] = useState<string | null>(null);
  const [structuredResult, setStructuredResult] = useState<StructuredStudioResult | null>(null);

  // Local browser notebook state (used when signed out)
  const [localSavedItems, setLocalSavedItems] = useState<SavedNotebookItem[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SavedNotebookItem[]) : [];
    } catch {
      return [];
    }
  });
  const [showNotebook, setShowNotebook] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(localSavedItems));
    } catch {
      // Ignore storage quota errors
    }
  }, [localSavedItems]);

  useEffect(() => {
    if (mode !== 'chat') {
      setSelectedOption(TOOL_OPTIONS[mode][0]);
      setToolError(null);
    }
  }, [mode]);

  useEffect(() => {
    if (messages.length > 1) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const persistToSupabaseOrLocal = async (entry: {
    mode: StudioMode;
    optionLabel?: string;
    prompt: string;
    title: string;
    content: string;
    outputJson?: Record<string, unknown> | null;
  }) => {
    if (user) {
      try {
        setSyncNotice(null);
        const inserted = await insertGenerationHistory({
          userId: user.id,
          mode: entry.mode,
          optionLabel: entry.optionLabel,
          prompt: entry.prompt,
          title: entry.title,
          outputContent: entry.content,
          outputJson: entry.outputJson,
        });
        onHistoryCreated(inserted);
      } catch (err) {
        setSyncNotice(
          err instanceof Error ? err.message : 'Could not save to generation history.',
        );
      }
      return;
    }

    const item: SavedNotebookItem = {
      id: `note-${Date.now()}`,
      mode: entry.mode,
      prompt: entry.prompt,
      title: entry.title,
      content: entry.content,
      savedAt: new Date().toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    setLocalSavedItems((prev) => [item, ...prev].slice(0, 20));
  };

  const handleDeleteLocalItem = (id: string) => {
    setLocalSavedItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleDeleteRemoteItem = async (recordId: string) => {
    if (!user) return;
    setDeletingId(recordId);
    setSyncNotice(null);
    try {
      await deleteGenerationHistory(user.id, recordId);
      onHistoryDeleted(recordId);
    } catch (err) {
      setSyncNotice(
        err instanceof Error ? err.message : 'Could not delete history entry.',
      );
    } finally {
      setDeletingId(null);
    }
  };

  const sendChatMessage = async (overrideText?: string) => {
    const text = (overrideText ?? chatInput).trim();
    if (!text || chatLoading) return;

    setChatError(null);
    setSyncNotice(null);
    const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text,
      createdAt: nowLabel,
    };

    const assistantId = `model-${Date.now() + 1}`;
    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [
      ...prev,
      userMessage,
      { id: assistantId, role: 'model', text: '', createdAt: nowLabel },
    ]);
    if (!overrideText) {
      setChatInput('');
    }
    setChatLoading(true);

    let fullAssistantReply = '';

    try {
      const response = await fetch(apiUrl('/api/studio/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, history: historyPayload }),
      });

      if (!response.ok) {
        const errBody = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(formatStudioClientError(response.status, errBody.error));
      }

      if (!response.body) {
        throw new Error('इस ब्राउज़र में लाइव स्ट्रीमिंग उपलब्ध नहीं है। कृपया नया ब्राउज़र उपयोग करें।');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const evt of events) {
          const line = evt.trim();
          if (!line.startsWith('data:')) continue;
          const jsonText = line.slice(5).trim();
          if (!jsonText) continue;
          const payload = JSON.parse(jsonText) as { text?: string; error?: string; done?: boolean };
          if (payload.error) {
            throw new Error(payload.error);
          }
          if (payload.text) {
            fullAssistantReply += payload.text;
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, text: m.text + payload.text } : m)),
            );
          }
        }
      }

      if (user && fullAssistantReply.trim().length > 0) {
        await persistToSupabaseOrLocal({
          mode: 'chat',
          optionLabel: 'Streaming Chat',
          prompt: text,
          title: text.slice(0, 72),
          content: fullAssistantReply.trim(),
        });
      }
    } catch (err) {
      setChatError(normalizeCatchError(err));
      setMessages((prev) => prev.filter((m) => !(m.id === assistantId && m.text === '')));
    } finally {
      setChatLoading(false);
    }
  };

  const resetChat = () => {
    setChatError(null);
    setMessages([
      {
        id: 'welcome',
        role: 'model',
        text: 'Welcome to SHABIR AI WORLD. Ask a question about web engineering, responsive mobile design, or applied AI workflows to begin.',
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  };

  const runStructuredTool = async () => {
    if (mode === 'chat') return;
    const trimmed = toolPrompt.trim();
    if (trimmed.length < 4) {
      setToolError('कृपया कम से कम 4 अक्षरों में लिखें कि आप क्या जनरेट करना चाहते हैं।');
      return;
    }

    setToolLoading(true);
    setToolError(null);
    setSyncNotice(null);

    try {
      const res = await fetch(apiUrl('/api/studio/run'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tool: mode,
          prompt: trimmed,
          option: selectedOption,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as StructuredStudioResult & {
        error?: string;
      };

      if (!res.ok) {
        throw new Error(formatStudioClientError(res.status, payload.error));
      }

      setStructuredResult(payload);

      if (user) {
        await persistToSupabaseOrLocal({
          mode: payload.tool,
          optionLabel: selectedOption,
          prompt: trimmed,
          title: getStructuredTitle(payload),
          content: formatStructuredAsText(payload),
          outputJson: payload.data as unknown as Record<string, unknown>,
        });
      }
    } catch (err) {
      setToolError(normalizeCatchError(err));
    } finally {
      setToolLoading(false);
    }
  };

  const activeModeMeta = STUDIO_MODES.find((m) => m.id === mode) ?? STUDIO_MODES[0];
  const savedCount = user ? historyItems.length : localSavedItems.length;

  return (
    <section id="studio" className="border-b border-slate-200 bg-white dark:border-neutral-800 dark:bg-[#111111]">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        {/* Section header + utility controls */}
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end md:justify-between dark:border-neutral-800">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Interactive Browser Workspace
            </p>
            <h2 className="font-display mt-1.5 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white">
              SHABIR AI Studio
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {activeModeMeta.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowNotebook((prev) => !prev)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-[#FAFAFA] px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-neutral-800 dark:bg-[#1A1A1A] dark:text-slate-200 dark:hover:bg-neutral-800"
            >
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {user ? `History (${savedCount})` : `Saved Notes (${savedCount})`}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light appearance' : 'Switch to dark appearance'}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-[#FAFAFA] px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-neutral-800 dark:bg-[#1A1A1A] dark:text-slate-200 dark:hover:bg-neutral-800"
            >
              {isDark ? (
                <>
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Light Mode</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Dark Mode</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Mode selector bar (scrollable horizontally on narrow phones) */}
        <div className="mt-6 flex items-center gap-1.5 overflow-x-auto rounded-xl border border-slate-200 bg-[#F3F4F6] p-1.5 dark:border-neutral-800 dark:bg-[#181818]">
          {STUDIO_MODES.map((item) => {
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id)}
                className={`min-h-[40px] flex-1 rounded-lg px-4 py-2 text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                  active
                    ? 'bg-white text-slate-950 shadow-sm dark:bg-[#242424] dark:text-white'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Saved Notebook / Supabase Generation History Drawer */}
        {showNotebook && (
          <div className="mt-6 rounded-xl border border-slate-200 bg-[#FAFAFA] p-5 dark:border-neutral-800 dark:bg-[#161616]">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3 dark:border-neutral-800">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                  {user ? 'Your Generation History' : 'Saved Browser Notebook'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {user
                    ? `Private history for ${profile?.full_name?.trim() || user.email}`
                    : 'Stored locally in this browser. Sign in to save generation history to your account.'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                {!user && (
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                  >
                    Sign In
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowNotebook(false)}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                  Hide
                </button>
              </div>
            </div>

            {(historyError || syncNotice) && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
              >
                {historyError || syncNotice}
              </div>
            )}

            {user ? (
              historyLoading ? (
                <div className="flex items-center gap-2 py-6 text-sm text-slate-500 dark:text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Loading your generation history...</span>
                </div>
              ) : historyItems.length === 0 ? (
                <p className="py-6 text-sm text-slate-500 dark:text-slate-400">
                  No generations recorded for your account yet. Run any studio tool or ask Shabir AI
                  to record your history here.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-slate-200 dark:divide-neutral-800">
                  {historyItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          <span>{item.mode.toUpperCase()}</span>
                          {item.option_label && (
                            <>
                              <span className="mx-1.5" aria-hidden="true">·</span>
                              <span>{item.option_label}</span>
                            </>
                          )}
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>
                            {new Date(item.created_at).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {item.title}
                        </p>
                        <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                          {item.output_content}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopy(item.id, item.output_content)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-slate-200"
                        >
                          {copiedId === item.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          onClick={() => void handleDeleteRemoteItem(item.id)}
                          aria-label={`Delete history item ${item.title}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-red-600 disabled:opacity-50 dark:border-neutral-700 dark:text-slate-400 dark:hover:bg-neutral-800"
                        >
                          {deletingId === item.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : localSavedItems.length === 0 ? (
              <p className="py-6 text-sm text-slate-500 dark:text-slate-400">
                No outputs saved yet. Run any studio mode and select Save to keep outputs in this
                browser, or sign in to sync across sessions.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-200 dark:divide-neutral-800">
                {localSavedItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        <span>{item.mode.toUpperCase()}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{item.savedAt}</span>
                      </div>
                      <p className="mt-0.5 truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {item.title}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                        {item.content}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopy(item.id, item.content)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-slate-200"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLocalItem(item.id)}
                        aria-label={`Delete saved item ${item.title}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-red-600 dark:border-neutral-700 dark:text-slate-400 dark:hover:bg-neutral-800"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Active Workspace Content */}
        {mode === 'chat' ? (
          <div className="mt-6 rounded-xl border border-slate-200 bg-[#FAFAFA] dark:border-neutral-800 dark:bg-[#161616]">
            {/* Chat toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 dark:border-neutral-800">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Shabir AI Conversation · Live Server Streaming
              </span>
              <button
                type="button"
                onClick={resetChat}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-950 whitespace-nowrap shrink-0 dark:text-slate-400 dark:hover:bg-neutral-800 dark:hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear Thread</span>
              </button>
            </div>

            {/* Conversation history */}
            <div className="max-h-[420px] space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div className="mb-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {msg.role === 'user' ? 'You' : 'Shabir AI'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{msg.createdAt}</span>
                  </div>

                  <div
                    className={`max-w-2xl rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-blue-700 text-white dark:bg-blue-600'
                        : 'border border-slate-200 bg-white text-slate-800 dark:border-neutral-800 dark:bg-[#1F1F1F] dark:text-slate-100'
                    }`}
                  >
                    {msg.text || (
                      <span className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400">
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Thinking...</span>
                      </span>
                    )}
                  </div>

                  {msg.role === 'model' && msg.id !== 'welcome' && msg.text && (
                    <div className="mt-1.5 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.text)}
                        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                      >
                        {copiedId === msg.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                      </button>
                      {!user && (
                        <button
                          type="button"
                          onClick={() =>
                            void persistToSupabaseOrLocal({
                              mode: 'chat',
                              prompt: 'Conversation note',
                              title: msg.text.slice(0, 56),
                              content: msg.text,
                            })
                          }
                          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                        >
                          <Bookmark className="h-3 w-3" />
                          <span>Save</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            {/* Starter prompts */}
            <div className="border-t border-slate-200 px-4 py-3 sm:px-6 dark:border-neutral-800">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Try a question:
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {CHAT_STARTERS.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    disabled={chatLoading}
                    onClick={() => void sendChatMessage(starter)}
                    className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-left text-xs text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50 dark:border-neutral-700 dark:bg-[#222222] dark:text-slate-200 dark:hover:bg-neutral-800"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>

            {chatError && (
              <div
                role="alert"
                className="mx-4 mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 sm:mx-6 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
              >
                <strong className="font-semibold">Error: </strong>
                {chatError}
              </div>
            )}

            {/* Chat composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendChatMessage();
              }}
              className="flex flex-col gap-3 border-t border-slate-200 p-4 sm:flex-row sm:items-center sm:px-6 dark:border-neutral-800"
            >
              <label htmlFor="shabir-chat-input" className="sr-only">
                Ask Shabir AI
              </label>
              <input
                id="shabir-chat-input"
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask about web design, TypeScript APIs, or AI product strategy..."
                className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-neutral-700 dark:bg-[#121212] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {chatLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Sending</span>
                  </>
                ) : (
                  <>
                    <span>Send Message</span>
                    <Send className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Input Panel */}
            <div className="rounded-xl border border-slate-200 bg-[#FAFAFA] p-5 sm:p-6 lg:col-span-5 dark:border-neutral-800 dark:bg-[#161616]">
              <div>
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {mode === 'research'
                    ? 'Target Audience'
                    : mode === 'architect'
                      ? 'Architecture Focus'
                      : 'Editorial Tone'}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {TOOL_OPTIONS[mode].map((opt) => {
                    const active = selectedOption === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setSelectedOption(opt)}
                        className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'border-blue-700 bg-blue-700 text-white dark:border-blue-500 dark:bg-blue-600'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-neutral-700 dark:bg-[#202020] dark:text-slate-200'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="studio-tool-prompt"
                    className="text-xs font-medium text-slate-600 dark:text-slate-300"
                  >
                    Prompt Brief
                  </label>
                  <button
                    type="button"
                    onClick={() => setToolPrompt(TOOL_SAMPLES[mode])}
                    className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                  >
                    Insert Example
                  </button>
                </div>
                <textarea
                  id="studio-tool-prompt"
                  rows={5}
                  value={toolPrompt}
                  onChange={(e) => setToolPrompt(e.target.value)}
                  placeholder={TOOL_SAMPLES[mode]}
                  className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-neutral-700 dark:bg-[#121212] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-blue-500"
                />
              </div>

              {toolError && (
                <div
                  role="alert"
                  className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
                >
                  <strong className="font-semibold">Error: </strong>
                  {toolError}
                </div>
              )}

              <button
                type="button"
                disabled={toolLoading}
                onClick={() => void runStructuredTool()}
                className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {toolLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Generating Output...</span>
                  </>
                ) : (
                  <span>Generate Output</span>
                )}
              </button>
            </div>

            {/* Output Panel */}
            <div className="rounded-xl border border-slate-200 bg-[#FAFAFA] p-5 sm:p-6 lg:col-span-7 dark:border-neutral-800 dark:bg-[#161616]">
              {toolLoading ? (
                <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 text-center">
                  <Loader2 className="h-6 w-6 animate-spin text-blue-700 dark:text-blue-400" />
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    Preparing structured studio output...
                  </p>
                </div>
              ) : structuredResult && structuredResult.tool === mode ? (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-neutral-800">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Generated Result · {selectedOption}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy('structured-output', formatStructuredAsText(structuredResult))
                        }
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-slate-200"
                      >
                        {copiedId === 'structured-output' ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      {!user && (
                        <button
                          type="button"
                          onClick={() =>
                            void persistToSupabaseOrLocal({
                              mode: structuredResult.tool,
                              optionLabel: selectedOption,
                              prompt: toolPrompt,
                              title: getStructuredTitle(structuredResult),
                              content: formatStructuredAsText(structuredResult),
                              outputJson: structuredResult.data as unknown as Record<string, unknown>,
                            })
                          }
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-slate-200"
                        >
                          <Bookmark className="h-3.5 w-3.5" />
                          <span>Save Note</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {structuredResult.tool === 'research' && (
                    <div className="mt-5 space-y-5">
                      <div>
                        <h3 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                          {structuredResult.data.title}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                          {structuredResult.data.summary}
                        </p>
                      </div>
                      <div className="border-t border-slate-200 pt-4 dark:border-neutral-800">
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Audience Fit
                        </p>
                        <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                          {structuredResult.data.audienceFit}
                        </p>
                      </div>
                      <div className="border-t border-slate-200 pt-4 dark:border-neutral-800">
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Key Insights
                        </p>
                        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-700 dark:text-slate-300">
                          {structuredResult.data.keyInsights.map((insight) => (
                            <li key={insight}>{insight}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="border-t border-slate-200 pt-4 dark:border-neutral-800">
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Recommended Next Steps
                        </p>
                        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-slate-700 dark:text-slate-300">
                          {structuredResult.data.actionSteps.map((step) => (
                            <li key={step}>{step}</li>
                          ))}
                        </ol>
                      </div>
                    </div>
                  )}

                  {structuredResult.tool === 'architect' && (
                    <div className="mt-5 space-y-5">
                      <div>
                        <h3 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                          {structuredResult.data.architectureTitle}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                          {structuredResult.data.overview}
                        </p>
                      </div>
                      <div className="border-t border-slate-200 pt-4 dark:border-neutral-800">
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Recommended Endpoints
                        </p>
                        <ul className="mt-2 space-y-1.5 font-mono text-xs text-slate-800 dark:text-slate-200">
                          {structuredResult.data.endpoints.map((ep) => (
                            <li key={ep}>{ep}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="border-t border-slate-200 pt-4 dark:border-neutral-800">
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          TypeScript Reference
                        </p>
                        <pre className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-white p-3.5 font-mono text-xs leading-relaxed text-slate-800 dark:border-neutral-800 dark:bg-[#101010] dark:text-slate-200">
                          <code>{structuredResult.data.codeSnippet}</code>
                        </pre>
                      </div>
                      <div className="border-t border-slate-200 pt-4 dark:border-neutral-800">
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Mobile &amp; Browser Edge Cases
                        </p>
                        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-700 dark:text-slate-300">
                          {structuredResult.data.edgeCases.map((edge) => (
                            <li key={edge}>{edge}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}

                  {structuredResult.tool === 'editorial' && (
                    <div className="mt-5 space-y-5">
                      <div>
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Primary Headline
                        </p>
                        <h3 className="font-display mt-1 text-2xl font-bold text-slate-950 dark:text-white">
                          {structuredResult.data.headline}
                        </h3>
                        <p className="mt-2 text-base text-slate-700 dark:text-slate-300">
                          {structuredResult.data.subheadline}
                        </p>
                      </div>
                      <div className="border-t border-slate-200 pt-4 dark:border-neutral-800">
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Value Proposition
                        </p>
                        <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                          {structuredResult.data.valueProposition}
                        </p>
                      </div>
                      <div className="border-t border-slate-200 pt-4 dark:border-neutral-800">
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Launch Announcement Draft
                        </p>
                        <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                          {structuredResult.data.shortPost}
                        </p>
                      </div>
                      <div className="border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-neutral-800 dark:text-slate-400">
                        Suggested Button Text:{' '}
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {structuredResult.data.callToAction}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex min-h-[280px] flex-col items-center justify-center text-center">
                  <p className="font-display text-lg font-semibold text-slate-800 dark:text-slate-200">
                    Ready when you are
                  </p>
                  <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
                    Enter a prompt or insert an example on the left, then select Generate Output to
                    create a structured brief you can copy or save.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
