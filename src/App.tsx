import { useEffect, useState } from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { AIStudioSection } from './components/AIStudioSection';
import { CapabilitiesSection } from './components/CapabilitiesSection';
import { CaseStudiesSection } from './components/CaseStudiesSection';
import { ContactAndFooter } from './components/ContactAndFooter';
import { AuthModal } from './components/AuthModal';
import {
  ensureSupabaseClient,
  getSupabaseStatus,
  type SupabaseConnectionStatus,
} from './lib/supabase';
import {
  listUserGenerationHistory,
  loadOrCreateProfile,
} from './lib/supabaseService';
import type { GenerationHistoryRecord, UserProfile } from './types';

const THEME_STORAGE_KEY = 'shabir_ai_world_theme';

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [supabaseStatus, setSupabaseStatus] = useState<SupabaseConnectionStatus>(() =>
    getSupabaseStatus(),
  );
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [historyItems, setHistoryItems] = useState<GenerationHistoryRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | null = null;

    const syncUserData = async (currentUser: SupabaseUser | null) => {
      if (!active) return;
      setUser(currentUser);

      if (!currentUser) {
        setProfile(null);
        setProfileError(null);
        setProfileLoading(false);
        setHistoryItems([]);
        setHistoryError(null);
        setHistoryLoading(false);
        return;
      }

      setProfileLoading(true);
      setProfileError(null);
      setHistoryLoading(true);
      setHistoryError(null);

      try {
        const loadedProfile = await loadOrCreateProfile(currentUser);
        if (active) setProfile(loadedProfile);
      } catch (err) {
        if (active) {
          setProfileError(
            err instanceof Error ? err.message : 'Unable to load user profile.',
          );
        }
      } finally {
        if (active) setProfileLoading(false);
      }

      try {
        const records = await listUserGenerationHistory(currentUser.id);
        if (active) setHistoryItems(records);
      } catch (err) {
        if (active) {
          setHistoryError(
            err instanceof Error ? err.message : 'Unable to load generation history.',
          );
        }
      } finally {
        if (active) setHistoryLoading(false);
      }
    };

    void ensureSupabaseClient().then(({ client, status }) => {
      if (!active) return;
      setSupabaseStatus(status);

      if (!client) return;

      void client.auth.getSession().then(({ data }) => {
        void syncUserData(data.session?.user ?? null);
      });

      const {
        data: { subscription },
      } = client.auth.onAuthStateChange((_event, session) => {
        void syncUserData(session?.user ?? null);
      });

      unsubscribe = () => subscription.unsubscribe();
    });

    return () => {
      active = false;
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const scrollToSection = (id: string) => {
    if (id === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-slate-900 dark:bg-[#0A0A0A] dark:text-slate-100">
      <Header
        onNavigate={scrollToSection}
        user={user}
        profile={profile}
        onOpenAuth={() => setAuthModalOpen(true)}
      />
      <main>
        <HeroSection
          onOpenStudio={() => scrollToSection('studio')}
          onViewCases={() => scrollToSection('case-studies')}
        />
        <AIStudioSection
          isDark={isDark}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          user={user}
          profile={profile}
          historyItems={historyItems}
          historyLoading={historyLoading}
          historyError={historyError}
          onHistoryCreated={(record) =>
            setHistoryItems((prev) => [record, ...prev.filter((item) => item.id !== record.id)])
          }
          onHistoryDeleted={(recordId) =>
            setHistoryItems((prev) => prev.filter((item) => item.id !== recordId))
          }
          onOpenAuth={() => setAuthModalOpen(true)}
        />
        <CapabilitiesSection />
        <CaseStudiesSection />
        <ContactAndFooter
          isDark={isDark}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          onNavigate={scrollToSection}
        />
      </main>
      <AuthModal
        open={authModalOpen}
        supabaseStatus={supabaseStatus}
        user={user}
        profile={profile}
        profileLoading={profileLoading}
        profileError={profileError}
        onClose={() => setAuthModalOpen(false)}
        onProfileUpdated={(updated) => setProfile(updated)}
      />
    </div>
  );
}
