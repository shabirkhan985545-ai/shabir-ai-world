import { useState } from 'react';
import { Menu, User, X } from 'lucide-react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import type { UserProfile } from '../types';

interface HeaderProps {
  onNavigate: (id: string) => void;
  user: SupabaseUser | null;
  profile: UserProfile | null;
  onOpenAuth: () => void;
}

const NAV_LINKS = [
  { label: 'Studio', target: 'studio' },
  { label: 'Capabilities', target: 'capabilities' },
  { label: 'Case Studies', target: 'case-studies' },
  { label: 'Contact', target: 'contact' },
];

export function Header({ onNavigate, user, profile, onOpenAuth }: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavClick = (target: string) => {
    setMobileMenuOpen(false);
    onNavigate(target);
  };

  const accountLabel = user
    ? profile?.full_name?.trim() || user.email || 'Account'
    : 'Sign In';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-[#FAFAFA]/95 backdrop-blur-sm dark:border-neutral-800 dark:bg-[#0A0A0A]/95">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick('top');
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700 dark:text-white"
        >
          SHABIR AI WORLD
        </a>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-7">
          {NAV_LINKS.map((item) => (
            <a
              key={item.target}
              href={`#${item.target}`}
              onClick={(e) => {
                e.preventDefault();
                handleNavClick(item.target);
              }}
              className="text-sm font-medium text-slate-600 transition-colors duration-150 hover:text-slate-950 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700 dark:text-slate-300 dark:hover:text-white"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Account + Primary CTA + Mobile drawer toggle */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenAuth}
            className="hidden sm:inline-flex min-h-[40px] max-w-[160px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 transition-colors duration-150 hover:bg-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-neutral-800 dark:bg-[#141414] dark:text-slate-200 dark:hover:bg-neutral-800"
          >
            {user && <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            <span className="truncate">{accountLabel}</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('studio')}
            className="hidden sm:inline-flex min-h-[40px] items-center justify-center rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-blue-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            Try AI Studio
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition-colors hover:bg-slate-100 md:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-neutral-800 dark:text-slate-200 dark:hover:bg-neutral-900"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Responsive mobile navigation drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-slate-200 bg-[#FAFAFA] px-4 py-4 md:hidden dark:border-neutral-800 dark:bg-[#0A0A0A]">
          <nav aria-label="Mobile Navigation" className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <a
                key={item.target}
                href={`#${item.target}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleNavClick(item.target);
                }}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-base font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-neutral-900"
              >
                {item.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenAuth();
              }}
              className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50 dark:border-neutral-700 dark:bg-[#161616] dark:text-white dark:hover:bg-neutral-800"
            >
              <User className="h-4 w-4" aria-hidden="true" />
              <span className="truncate">{accountLabel}</span>
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('studio')}
              className="mt-2 flex min-h-[44px] w-full items-center justify-center rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              Try AI Studio
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
