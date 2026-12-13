'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, CheckCircle2, KeyRound, Lock } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { validateNewPassword } from '@/lib/auth-redirect';

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const expiredFromQuery = searchParams.get('error') === 'expired';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [checkingSession, setCheckingSession] = useState(!expiredFromQuery);
  const [hasSession, setHasSession] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(
    expiredFromQuery
      ? 'This reset link has expired or was already used. Request a fresh link from Sign In.'
      : null
  );
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (expiredFromQuery) return;
    let active = true;
    const supabase = createClient();

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY' || session) {
        setHasSession(true);
        setCheckingSession(false);
        setError(null);
      }
    });

    supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      if (data.user) {
        setHasSession(true);
      } else {
        setError(
          'Your reset session is missing or expired. Open the latest link from your email or request a new one.'
        );
      }
      setCheckingSession(false);
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, [expiredFromQuery]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const validationError = validateNewPassword(password, confirmPassword);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });
      if (updateError) throw updateError;
      setDone(true);
      setTimeout(() => {
        router.push('/');
        router.refresh();
      }, 1400);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update password');
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-[var(--app-vh)] bg-[var(--mochi-bg)] flex flex-col items-center justify-center safe-area-page py-8">
      <div className="w-full max-w-sm">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-3xl bg-[#FFFDF9] border border-[#EAE2D6] shadow-sm text-3xl mb-3">
            🍡
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#2D2926]">
            Reset Password
          </h1>
          <p className="text-sm text-[#7C726A] mt-1">
            Choose a fresh password for your Mochi account.
          </p>
        </div>

        <div className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-3xl p-5 shadow-[0_12px_30px_-14px_rgba(45,41,38,0.14)]">
          {done ? (
            <div className="text-center py-4 space-y-2.5">
              <CheckCircle2 className="w-10 h-10 text-[#4D8B6F] mx-auto" />
              <p className="text-sm font-bold text-[#2D2926]">Password updated!</p>
              <p className="text-xs text-[#7C726A]">
                Opening your Mochi board now...
              </p>
            </div>
          ) : checkingSession ? (
            <div className="text-center py-6 space-y-2">
              <KeyRound className="w-6 h-6 text-[#E46E7D] mx-auto animate-pulse" />
              <p className="text-xs text-[#7C726A]">Verifying your reset link...</p>
            </div>
          ) : !hasSession ? (
            <div className="space-y-4 text-center py-2">
              {error && (
                <p className="text-xs text-[#C74B5B] bg-[#FFF0F2] border border-[#F8CFD5] rounded-xl px-3 py-2.5 text-left">
                  {error}
                </p>
              )}
              <Link
                href="/login?mode=reset"
                className="w-full min-h-[46px] py-3 rounded-2xl bg-[#2D2926] text-[#FAF7F2] text-sm font-semibold flex items-center justify-center gap-2"
              >
                Request a New Reset Link
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7C726A] hover:text-[#2D2926]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Sign In
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#7C726A] mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#7C726A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#7C726A] mb-1.5">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#7C726A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE]"
                  />
                </div>
              </div>

              {error && (
                <p className="text-xs text-[#C74B5B] bg-[#FFF0F2] border border-[#F8CFD5] rounded-xl px-3 py-2">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[46px] py-3 rounded-2xl bg-[#2D2926] text-[#FAF7F2] text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.99] transition disabled:opacity-60"
              >
                {saving ? 'Updating password...' : 'Save New Password'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-[var(--app-vh)] bg-[var(--mochi-bg)] flex items-center justify-center safe-area-page">
          <p className="text-xs text-[#7C726A]">Loading...</p>
        </main>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}