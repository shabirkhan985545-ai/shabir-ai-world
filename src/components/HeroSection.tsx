import { useState } from 'react';
import { ArrowRight, Building2 } from 'lucide-react';

interface HeroSectionProps {
  onOpenStudio: () => void;
  onViewCases: () => void;
}

const PROOF_METRICS = [
  {
    value: '3 Platforms',
    label: 'Android, iPhone & Desktop Browsers',
  },
  {
    value: '4 AI Modes',
    label: 'Chat, Research, Architecture & Copy',
  },
  {
    value: '1.4s Median',
    label: 'Server-Streamed First Token Speed',
  },
  {
    value: 'Zero Installs',
    label: 'Direct Public Web Access via HTTPS',
  },
];

export function HeroSection({ onOpenStudio, onViewCases }: HeroSectionProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <section id="top" className="border-b border-slate-200 dark:border-neutral-800">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch lg:gap-12">
          {/* Left column: Value proposition */}
          <div className="flex flex-col justify-between lg:col-span-6">
            <div>
              <p className="text-xs font-medium tracking-wide text-slate-500 dark:text-slate-400">
                Public Web Platform · Android, iPhone &amp; Desktop
              </p>

              <h1
                className="font-display mt-4 font-bold tracking-tight text-slate-950 dark:text-white"
                style={{
                  fontSize: 'clamp(2.25rem, 4vw, 3.75rem)',
                  lineHeight: 1.06,
                  textWrap: 'balance',
                }}
              >
                Applied AI tools built for every browser.
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
                SHABIR AI WORLD is an open web studio for research briefs, TypeScript system design,
                editorial drafting, and live AI conversation. Every workflow adapts cleanly to phones,
                tablets, and desktop screens with no app download required.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={onOpenStudio}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-700 px-6 py-3 text-sm font-medium text-white transition-colors duration-150 hover:bg-blue-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  Open AI Studio
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={onViewCases}
                  className="inline-flex min-h-[44px] items-center text-sm font-medium text-slate-700 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-slate-950 hover:decoration-slate-950 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700 dark:text-slate-300 dark:decoration-neutral-700 dark:hover:text-white dark:hover:decoration-white"
                >
                  Explore Case Studies
                </button>
              </div>
            </div>

            <div className="mt-10 border-t border-slate-200 pt-5 text-xs text-slate-500 dark:border-neutral-800 dark:text-slate-400">
              <span>Built with TypeScript &amp; Tailwind CSS</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>Server-side AI inference</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>Touch-verified mobile UI</span>
            </div>
          </div>

          {/* Right column: Dominant 16:9 studio showcase */}
          <div className="lg:col-span-6">
            <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 lg:aspect-auto lg:h-full lg:min-h-[420px] dark:border-neutral-800 dark:bg-neutral-900">
              {!imgError ? (
                <img
                  src="/src/assets/images/hero_ai_studio_1797089667775.jpg"
                  alt="Sunlit engineering studio inside SHABIR AI WORLD with minimalist aluminum desks and large architectural windows"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full min-h-[320px] w-full flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-slate-200 to-slate-100 p-8 text-center dark:from-neutral-900 dark:via-neutral-800 dark:to-neutral-900">
                  <Building2 className="h-10 w-10 text-slate-400 dark:text-neutral-500" aria-hidden="true" />
                  <p className="mt-3 font-display text-lg font-semibold text-slate-700 dark:text-slate-200">
                    SHABIR AI WORLD Studio
                  </p>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Browser-first engineering workspace
                  </p>
                </div>
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-5">
                <p className="text-xs font-medium text-white/90">
                  SHABIR AI WORLD Workspace · Live Public Web Environment
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width 4-column KPI strip below hero split */}
        <div className="mt-10 grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#121212]">
          {PROOF_METRICS.map((metric, idx) => (
            <div
              key={metric.value}
              className={`p-5 sm:p-6 ${idx >= 2 ? 'sm:border-t sm:border-slate-200 lg:border-t-0 dark:sm:border-neutral-800' : ''}`}
            >
              <div className="font-display text-xl font-semibold tracking-tight text-slate-950 tabular-nums dark:text-white">
                {metric.value}
              </div>
              <div className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {metric.label}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
