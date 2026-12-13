import { FormEvent, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, LogOut, User, X } from 'lucide-react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import {
  getSupabaseClient,
  type SupabaseConnectionStatus,
} from '../lib/supabase';
import { updateProfileName } from '../lib/supabaseService';
import type { UserProfile } from '../types';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'signup';
  supabaseStatus: SupabaseConnectionStatus;
  user: SupabaseUser | null;
  profile: UserProfile | null;
  profileLoading: boolean;
  profileError: string | null;
  onClose: () => void;
  onProfileUpdated: (updated: UserProfile) => void;
}

export function AuthModal({
  open,
  initialMode = 'login',
  supabaseStatus,
  user,
  profile,
  profileLoading,
  profileError,
  onClose,
  onProfileUpdated,
}: AuthModalProps) {
  const [authTab, setAuthTab] = useState<'login' | 'signup'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editName, setEditName] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setAuthTab(initialMode);
    setError(null);
    setNotice(null);
  }, [initialMode, open]);

  useEffect(() => {
    setEditName(profile?.full_name ?? '');
    setProfileSavedMsg(null);
  }, [profile]);

  if (!open) return null;

  const client = getSupabaseClient();

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!client) return;

    setError(null);
    setNotice(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: authError } = await client.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (authError) {
        throw new Error(authError.message);
      }

      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUp = async (e: FormEvent) => {
    e.preventDefault();
    if (!client) return;

    setError(null);
    setNotice(null);

    const cleanEmail = email.trim();
    const cleanName = fullName.trim();

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error: signUpError } = await client.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            full_name: cleanName || undefined,
          },
        },
      });

      if (signUpError) {
        throw new Error(signUpError.message);
      }

      if (data.session) {
        setPassword('');
        onClose();
      } else {
        setNotice(
          `Account created for ${data.user?.email ?? cleanEmail}. Check your email inbox to confirm your address before signing in.`,
        );
        setPassword('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setProfileSavedMsg(null);
    setSavingProfile(true);
    try {
      const updated = await updateProfileName(user.id, editName);
      onProfileUpdated(updated);
      setProfileSavedMsg('Profile updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLogout = async () => {
    if (!client) return;
    setSubmitting(true);
    setError(null);
    try {
      const { error: signOutError } = await client.auth.signOut();
      if (signOutError) {
        throw new Error(signOutError.message);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign out.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl sm:p-7 dark:border-neutral-800 dark:bg-[#141414]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-neutral-800">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              SHABIR AI WORLD Account
            </p>
            <h2
              id="auth-modal-title"
              className="font-display mt-1 text-xl font-bold text-slate-950 dark:text-white"
            >
              {user ? 'Your Profile & Session' : authTab === 'login' ? 'Sign In with Email' : 'Create Account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account dialog"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-neutral-700 dark:text-slate-300 dark:hover:bg-neutral-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!supabaseStatus.configured || !client ? (
          <div className="mt-5 space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <p className="font-medium text-slate-950 dark:text-white">
              {supabaseStatus.reason === 'secret_key_blocked'
                ? 'Blocked a Supabase secret key on the frontend.'
                : supabaseStatus.reason === 'swapped_url_and_key'
                  ? 'Your Supabase URL and Publishable Key appear to be swapped.'
                  : supabaseStatus.reason === 'project_ref_only'
                    ? 'Your Supabase URL looks like a project ID instead of a full HTTPS URL.'
                    : supabaseStatus.reason === 'invalid_url'
                      ? 'The configured Supabase Project URL is invalid.'
                      : 'Supabase environment variables are not configured yet.'}
            </p>
            <p>
              {supabaseStatus.reason === 'secret_key_blocked' ? (
                <>
                  Replace the key in <code className="font-mono text-xs">VITE_SUPABASE_PUBLISHABLE_KEY</code>{' '}
                  with your public Publishable/Anon key (<code className="font-mono text-xs">sb_publishable_...</code>).
                </>
              ) : supabaseStatus.reason === 'swapped_url_and_key' ? (
                <>
                  Put your <code className="font-mono text-xs">https://...supabase.co</code> URL in{' '}
                  <code className="font-mono text-xs">VITE_SUPABASE_URL</code> and your publishable key in{' '}
                  <code className="font-mono text-xs">VITE_SUPABASE_PUBLISHABLE_KEY</code>.
                </>
              ) : supabaseStatus.reason === 'project_ref_only' ? (
                <>
                  Update <code className="font-mono text-xs">VITE_SUPABASE_URL</code> in{' '}
                  <strong>Settings &gt; Secrets</strong> to the full URL format{' '}
                  <code className="font-mono text-xs">https://&lt;project-ref&gt;.supabase.co</code>.
                </>
              ) : (
                <>
                  Add <code className="font-mono text-xs">VITE_SUPABASE_URL</code> and{' '}
                  <code className="font-mono text-xs">VITE_SUPABASE_PUBLISHABLE_KEY</code> in{' '}
                  <strong>Settings &gt; Secrets</strong> to activate email Sign Up, Login, and Logout.
                </>
              )}
            </p>
          </div>
        ) : user ? (
          <div className="mt-5 space-y-5">
            <div className="rounded-lg border border-slate-200 bg-[#FAFAFA] p-4 dark:border-neutral-800 dark:bg-[#1B1B1B]">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-700 text-white shrink-0 dark:bg-blue-600">
                  <User className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-950 dark:text-white">
                    {profileLoading
                      ? 'Loading profile...'
                      : profile?.full_name || user.email || 'Authenticated User'}
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {profile?.email || user.email}
                  </p>
                </div>
              </div>
              {profile?.created_at && (
                <p className="mt-3 border-t border-slate-200 pt-2.5 text-xs text-slate-500 dark:border-neutral-800 dark:text-slate-400">
                  Profile record active since{' '}
                  {new Date(profile.created_at).toLocaleDateString()}
                </p>
              )}
            </div>

            {profileError && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
              >
                <strong className="font-semibold">Profile Error: </strong>
                {profileError}
              </div>
            )}

            <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-3">
              <div>
                <label
                  htmlFor="profile-full-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Display Name (profiles table)
                </label>
                <input
                  id="profile-full-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Enter your name"
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-[#FAFAFA] px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none dark:border-neutral-700 dark:bg-[#191919] dark:text-white"
                />
              </div>

              {profileSavedMsg && (
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{profileSavedMsg}</span>
                </p>
              )}

              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-neutral-700 dark:bg-[#202020] dark:text-white dark:hover:bg-neutral-800"
              >
                {savingProfile ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Saving Profile...</span>
                  </>
                ) : (
                  <span>Update Profile</span>
                )}
              </button>
            </form>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
              >
                {error}
              </div>
            )}

            <div className="border-t border-slate-200 pt-4 dark:border-neutral-800">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleLogout()}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Log Out</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5">
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-[#F3F4F6] p-1 dark:border-neutral-800 dark:bg-[#1B1B1B]">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('login');
                  setError(null);
                  setNotice(null);
                }}
                className={`min-h-[40px] flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  authTab === 'login'
                    ? 'bg-white text-slate-950 shadow-sm dark:bg-[#262626] dark:text-white'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('signup');
                  setError(null);
                  setNotice(null);
                }}
                className={`min-h-[40px] flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  authTab === 'signup'
                    ? 'bg-white text-slate-950 shadow-sm dark:bg-[#262626] dark:text-white'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Sign Up
              </button>
            </div>

            <form
              onSubmit={(e) => void (authTab === 'login' ? handleLogin(e) : handleSignUp(e))}
              className="mt-5 space-y-4"
            >
              {authTab === 'signup' && (
                <div>
                  <label
                    htmlFor="auth-full-name"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Full Name
                  </label>
                  <input
                    id="auth-full-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Shabir Khan"
                    autoComplete="name"
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-[#FAFAFA] px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-neutral-700 dark:bg-[#191919] dark:text-white"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-[#FAFAFA] px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-neutral-700 dark:bg-[#191919] dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={authTab === 'signup' ? 'At least 6 characters' : 'Enter password'}
                  autoComplete={authTab === 'login' ? 'current-password' : 'new-password'}
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-[#FAFAFA] px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-neutral-700 dark:bg-[#191919] dark:text-white"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
                >
                  {error}
                </div>
              )}

              {notice && (
                <div
                  role="status"
                  className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200"
                >
                  {notice}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>{authTab === 'login' ? 'Signing In...' : 'Creating Account...'}</span>
                  </>
                ) : (
                  <span>{authTab === 'login' ? 'Sign In' : 'Create Account'}</span>
                )}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
