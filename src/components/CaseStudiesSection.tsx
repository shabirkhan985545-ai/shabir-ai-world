import { useState } from 'react';
import { ArrowUpRight, Layers, X } from 'lucide-react';
import type { CaseStudyItem } from '../types';

const CASE_STUDIES: CaseStudyItem[] = [
  {
    id: 'retail-ops-assistant',
    title: 'Multi-Store Operations & Inventory Briefs',
    domain: 'Retail Systems',
    year: 'Deployed 2026',
    timeframe: '6-Week Build',
    image: '/src/assets/images/case_commerce_engine_1797089668794.jpg',
    imageAlt: 'Software architect reviewing structured grid layouts on a laptop beside a sunny window',
    metricHeadline: '42% Faster Daily Store Audits across 18 Locations',
    summary:
      'Replaced fragmented spreadsheet reports with a browser-accessible AI briefing portal used by store managers on Android tablets and iPhones.',
    challenge:
      'Regional store leads spent 90 minutes each morning assembling stock notes from three separate systems before floor opening.',
    solution:
      'Built a unified TypeScript web portal with server-side summarization endpoints and single-tap mobile checklists.',
    outcomes: [
      '42% reduction in morning reporting time within 30 days of launch',
      '96% weekly adoption across iOS and Android browsers without native app installation',
      '1.4s median response latency on 4G mobile connections',
    ],
  },
  {
    id: 'research-synthesis-hub',
    title: 'Applied Technical Research & Architecture Portal',
    domain: 'Engineering Knowledge',
    year: 'Deployed 2026',
    timeframe: '4-Week Build',
    image: '/src/assets/images/case_research_lab_1797089668602.jpg',
    imageAlt: 'Studio monitor displaying geometric data analysis and architectural specifications on an oak desk',
    metricHeadline: '3.1x Faster Specification Reviews for Distributed Teams',
    summary:
      'Delivered a clean public and internal technical workspace where engineers draft API contracts, edge-case checklists, and launch briefs in one place.',
    challenge:
      'Product specs lived across scattered chat threads and inconsistent document templates, slowing handoffs between frontend and backend engineers.',
    solution:
      'Implemented schema-constrained AI drafting tools backed by Express endpoints and instant Markdown export.',
    outcomes: [
      '3.1x faster transition from initial product prompt to reviewed API specification',
      '100% consistent endpoint documentation format across 14 shipped web modules',
      'Zero external plugin dependencies on client devices',
    ],
  },
];

export function CaseStudiesSection() {
  const [selectedCase, setSelectedCase] = useState<CaseStudyItem | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  return (
    <section id="case-studies" className="border-b border-slate-200 bg-white dark:border-neutral-800 dark:bg-[#111111]">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Proof of Impact
          </p>
          <h2
            className="font-display mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white"
            style={{ textWrap: 'balance' }}
          >
            Measured outcomes from deployed browser systems.
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-2">
          {CASE_STUDIES.map((study) => (
            <article
              key={study.id}
              className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-[#FAFAFA] dark:border-neutral-800 dark:bg-[#161616]"
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-neutral-900">
                {!brokenImages[study.id] ? (
                  <img
                    src={study.image}
                    alt={study.imageAlt}
                    referrerPolicy="no-referrer"
                    onError={() => setBrokenImages((prev) => ({ ...prev, [study.id]: true }))}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center">
                    <Layers className="h-8 w-8 text-slate-400" aria-hidden="true" />
                    <span className="mt-2 text-xs text-slate-500">{study.domain}</span>
                  </div>
                )}
              </div>

              <div className="flex flex-1 flex-col justify-between p-6 sm:p-8">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    <span>{study.domain}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{study.year}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{study.timeframe}</span>
                  </div>

                  <h3 className="font-display mt-2.5 text-xl font-bold text-slate-950 dark:text-white">
                    {study.title}
                  </h3>

                  <p className="mt-2 text-sm font-semibold text-blue-700 tabular-nums dark:text-blue-400">
                    {study.metricHeadline}
                  </p>

                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {study.summary}
                  </p>
                </div>

                <div className="mt-6 border-t border-slate-200 pt-4 dark:border-neutral-800">
                  <button
                    type="button"
                    onClick={() => setSelectedCase(study)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-slate-900 transition-colors hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700 dark:text-white dark:hover:text-blue-400"
                  >
                    <span>View Technical Breakdown</span>
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* Case study detail modal */}
      {selectedCase && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="case-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setSelectedCase(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8 dark:border-neutral-800 dark:bg-[#141414]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-neutral-800">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedCase.domain} · {selectedCase.year} · {selectedCase.timeframe}
                </p>
                <h3
                  id="case-modal-title"
                  className="font-display mt-1 text-2xl font-bold text-slate-950 dark:text-white"
                >
                  {selectedCase.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCase(null)}
                aria-label="Close technical breakdown"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-neutral-700 dark:text-slate-300 dark:hover:bg-neutral-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Challenge
                </p>
                <p className="mt-1">{selectedCase.challenge}</p>
              </div>
              <div className="border-t border-slate-200 pt-4 dark:border-neutral-800">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Web Architecture
                </p>
                <p className="mt-1">{selectedCase.solution}</p>
              </div>
              <div className="border-t border-slate-200 pt-4 dark:border-neutral-800">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Verified Outcomes
                </p>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 tabular-nums">
                  {selectedCase.outcomes.map((outcome) => (
                    <li key={outcome}>{outcome}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-6 flex justify-end border-t border-slate-200 pt-4 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => setSelectedCase(null)}
                className="min-h-[40px] rounded-lg bg-slate-900 px-5 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
              >
                Close Breakdown
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
