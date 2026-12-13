import { useState } from 'react';
import { MonitorSmartphone } from 'lucide-react';

export function CapabilitiesSection() {
  const [imgError, setImgError] = useState(false);

  return (
    <section id="capabilities" className="border-b border-slate-200 dark:border-neutral-800">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Engineering &amp; Design Capabilities
          </p>
          <h2
            className="font-display mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white"
            style={{ textWrap: 'balance' }}
          >
            One responsive web codebase across desktop, iPhone, and Android.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-300">
            We build public-facing web platforms that avoid native app-store friction while giving
            mobile and desktop visitors immediate access to applied AI workflows.
          </p>
        </div>

        {/* Asymmetric Bento Grid */}
        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Marquee col-span-2 card */}
          <article className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-2 dark:border-neutral-800 dark:bg-[#121212]">
            <div className="grid grid-cols-1 md:grid-cols-12 md:items-stretch">
              <div className="flex flex-col justify-between p-6 sm:p-8 md:col-span-7">
                <div>
                  <h3 className="font-display text-xl font-semibold text-slate-950 dark:text-white">
                    01. Cross-Device Public Web Architecture
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Every layout adapts fluidly from a 375px smartphone screen in Safari or Chrome
                    up to a 1440px desktop display. Touch targets meet 44px minimums and navigation
                    collapses cleanly without overlapping content.
                  </p>
                </div>

                <div className="mt-6 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-neutral-800 dark:text-slate-400">
                  <span>iOS Safari &amp; Android Chrome</span>
                  <span className="mx-2" aria-hidden="true">·</span>
                  <span>Zero APK or App Store installs</span>
                </div>
              </div>

              <div className="relative aspect-[4/3] w-full bg-slate-100 md:col-span-5 md:aspect-auto dark:bg-neutral-900">
                {!imgError ? (
                  <img
                    src="/src/assets/images/mobile_web_showcase_1797089669051.jpg"
                    alt="Smartphone and tablet on a pale stone desk demonstrating cross-device public web access"
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full min-h-[220px] w-full flex-col items-center justify-center p-6 text-center">
                    <MonitorSmartphone className="h-8 w-8 text-slate-400" aria-hidden="true" />
                    <span className="mt-2 text-xs text-slate-500">Mobile &amp; Tablet Ready</span>
                  </div>
                )}
              </div>
            </div>
          </article>

          {/* Secondary col-span-1 card */}
          <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-neutral-800 dark:bg-[#121212]">
            <div>
              <h3 className="font-display text-xl font-semibold text-slate-950 dark:text-white">
                02. Server-Side AI Endpoints
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                All model inference, structured JSON schema validation, and streaming SSE responses
                execute securely in our TypeScript backend—keeping credentials off the browser.
              </p>
            </div>
            <div className="mt-6 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-neutral-800 dark:text-slate-400">
              <span>Typed API routes</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>Real-time SSE streams</span>
            </div>
          </article>

          {/* Bottom row: col-span-1 + col-span-2 */}
          <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-neutral-800 dark:bg-[#121212]">
            <div>
              <h3 className="font-display text-xl font-semibold text-slate-950 dark:text-white">
                03. Structured Data Outputs
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Turn open-ended requests into predictable research summaries, engineering specs, and
                copy blocks ready to paste into your team workflow.
              </p>
            </div>
            <div className="mt-6 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-neutral-800 dark:text-slate-400">
              <span>Schema-enforced JSON</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>One-click clipboard copy</span>
            </div>
          </article>

          <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-2 dark:border-neutral-800 dark:bg-[#121212]">
            <div>
              <h3 className="font-display text-xl font-semibold text-slate-950 dark:text-white">
                04. Browser-Native Persistence &amp; Accessibility
              </h3>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Saved notes persist locally in your browser without mandatory sign-up gates. High
                WCAG AA contrast, keyboard focus indicators, and reduced-motion support are built
                into every screen from day one.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-neutral-800 dark:text-slate-400">
              <span>WCAG AA Contrast</span>
              <span aria-hidden="true">·</span>
              <span>Keyboard &amp; Screen-Reader Ready</span>
              <span aria-hidden="true">·</span>
              <span>Zero Sign-Up Friction</span>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
