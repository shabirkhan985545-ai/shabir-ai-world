import { FormEvent, useState } from 'react';
import { CheckCircle2, Loader2, Moon, Sun } from 'lucide-react';
import { apiUrl } from '../lib/api';

interface ContactAndFooterProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (id: string) => void;
}

const PROJECT_TYPES = [
  'Public Web Application',
  'Applied AI Workflow',
  'Mobile-Responsive Portal',
  'Technical Advisory',
];

export function ContactAndFooter({
  isDark,
  onToggleTheme,
  onNavigate,
}: ContactAndFooterProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [projectType, setProjectType] = useState(PROJECT_TYPES[0]);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    referenceId: string;
    message: string;
  } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Please enter your name (at least 2 characters).');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    if (message.trim().length < 10) {
      setError('Please add a brief project description (at least 10 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(apiUrl('/api/contact'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          projectType,
          message: message.trim(),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        referenceId?: string;
        message?: string;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not submit inquiry.');
      }

      setConfirmation({
        referenceId: data.referenceId || 'LOGGED',
        message: data.message || 'Your inquiry has been received.',
      });
      setName('');
      setEmail('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send inquiry right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <section id="contact" className="border-b border-slate-200 dark:border-neutral-800">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Start a Conversation
              </p>
              <h2
                className="font-display mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white"
                style={{ textWrap: 'balance' }}
              >
                Bring an applied AI web product to every screen.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Share what you are building and which browsers or workflows matter most. Inquiries
                go straight to our team with a confirmation reference ID.
              </p>

              <div className="mt-8 space-y-3 border-t border-slate-200 pt-6 text-sm text-slate-600 dark:border-neutral-800 dark:text-slate-300">
                <div>
                  <span className="font-medium text-slate-900 dark:text-white">Platform Focus:</span>{' '}
                  Public websites for iOS Safari, Android Chrome, and Desktop
                </div>
                <div>
                  <span className="font-medium text-slate-900 dark:text-white">Typical Timeline:</span>{' '}
                  2 to 6 weeks from architecture to launch
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-7 dark:border-neutral-800 dark:bg-[#121212]">
              {confirmation ? (
                <div className="py-6">
                  <div className="inline-flex items-center gap-2 text-blue-700 dark:text-blue-400">
                    <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                    <span className="text-sm font-semibold">Inquiry Confirmed</span>
                  </div>
                  <h3 className="font-display mt-3 text-xl font-bold text-slate-950 dark:text-white">
                    {confirmation.message}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                    Reference ID:{' '}
                    <span className="font-mono font-medium text-slate-900 tabular-nums dark:text-white">
                      {confirmation.referenceId}
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setConfirmation(null)}
                    className="mt-6 min-h-[40px] rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 dark:border-neutral-700 dark:text-slate-200 dark:hover:bg-neutral-800"
                  >
                    Send Another Note
                  </button>
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-5">
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="contact-name"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Full Name
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Amina Khan"
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-[#FAFAFA] px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-neutral-700 dark:bg-[#191919] dark:text-white"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="contact-email"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Email Address
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-[#FAFAFA] px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-neutral-700 dark:bg-[#191919] dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="contact-type"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Project Focus
                    </label>
                    <select
                      id="contact-type"
                      value={projectType}
                      onChange={(e) => setProjectType(e.target.value)}
                      className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-[#FAFAFA] px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none dark:border-neutral-700 dark:bg-[#191919] dark:text-white"
                    >
                      {PROJECT_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="contact-message"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Project Brief
                    </label>
                    <textarea
                      id="contact-message"
                      rows={4}
                      required
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Describe the website, user workflow, or AI capability you want to launch..."
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-[#FAFAFA] p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-neutral-700 dark:bg-[#191919] dark:text-white"
                    />
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
                    >
                      <strong className="font-semibold">Error: </strong>
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Submitting...</span>
                      </>
                    ) : (
                      <span>Submit Project Inquiry</span>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-[#FAFAFA] dark:bg-[#0A0A0A]">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div>
            <span className="font-display text-sm font-bold tracking-tight text-slate-950 dark:text-white">
              SHABIR AI WORLD
            </span>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Public AI Engineering Studio · Copyright {new Date().getFullYear()} SHABIR AI WORLD
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-600 dark:text-slate-400">
            <button
              type="button"
              onClick={() => onNavigate('studio')}
              className="hover:text-slate-950 dark:hover:text-white"
            >
              Studio
            </button>
            <button
              type="button"
              onClick={() => onNavigate('capabilities')}
              className="hover:text-slate-950 dark:hover:text-white"
            >
              Capabilities
            </button>
            <button
              type="button"
              onClick={() => onNavigate('case-studies')}
              className="hover:text-slate-950 dark:hover:text-white"
            >
              Case Studies
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 hover:text-slate-950 dark:hover:text-white"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{isDark ? 'Light Theme' : 'Dark Theme'}</span>
            </button>
          </div>
        </div>
      </footer>
    </>
  );
}
