'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Sparkles,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  normalizeOtpCode,
  sanitizeNextPath,
  validateNewPassword,
  validateOtpCode,
} from '@/lib/auth-redirect';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode = searchParams.get('mode') === 'reset' ? 'reset' : 'signin';
  const nextPath = sanitizeNextPath(searchParams.get('next'), '/');

  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>(initialMode);
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);
  const [resetDone, setResetDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams.get('mode') === 'reset') {
      setMode('reset');
      setResetStep('request');
    }
  }, [searchParams]);

  useEffect(() => {
    if (resendCooldownSec <= 0) return;
    const timer = setTimeout(() => {
      setResendCooldownSec((sec) => Math.max(0, sec - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [resendCooldownSec]);

  async function handleSendResetCode() {
    if (!email.trim()) {
      setError('Enter your account email first.');
      return;
    }
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim()
      );
      if (resetError) throw resetError;
      setResetStep('verify');
      setResendCooldownSec(60);
      setNotice(
        'Reset code sent from Supabase! Enter the 6-digit code from your email right here—no need to open any link.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset code');
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (mode === 'reset') {
      if (resetStep === 'request') {
        await handleSendResetCode();
        return;
      }

      const codeError = validateOtpCode(otpCode);
      if (codeError) {
        setError(codeError);
        return;
      }
      const cleanedCode = normalizeOtpCode(otpCode);

      const passwordError = validateNewPassword(newPassword, confirmPassword);
      if (passwordError) {
        setError(passwordError);
        return;
      }

      setLoading(true);
      try {
        const supabase = createClient();
        const { error: verifyError } = await supabase.auth.verifyOtp({
          email: email.trim(),
          token: cleanedCode,
          type: 'recovery',
        });
        if (verifyError) throw verifyError;

        const { error: updateError } = await supabase.auth.updateUser({
          password: newPassword,
        });
        if (updateError) throw updateError;

        setResetDone(true);
        setTimeout(() => {
          router.push(nextPath);
          router.refresh();
        }, 1000);
      } catch (err) {
        const rawMsg =
          err instanceof Error
            ? err.message
            : 'Invalid or expired recovery code.';
        setError(
          `${rawMsg} Request a fresh code—or if your email only shows a link instead of a 6-digit code, update the Supabase Reset Password template to include {{ .Token }}.`
        );
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      if (mode === 'signin') {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) throw signInError;
        router.push(nextPath);
        router.refresh();
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signUpError) throw signUpError;
        if (data.session) {
          router.push('/onboarding');
          router.refresh();
        } else {
          setNotice('Check your email to confirm your account, then sign in right here!');
          setMode('signin');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-[var(--app-vh)] bg-[var(--mochi-bg)] flex flex-col items-center justify-center safe-area-page py-8">
      <div className="w-full max-w-sm">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-3xl bg-[#FFFDF9] border border-[#EAE2D6] shadow-sm text-3xl mb-3">
            🍡
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#2D2926]">Mochi</h1>
          <p className="text-sm text-[#7C726A] mt-1">
            {mode === 'reset'
              ? resetStep === 'request'
                ? 'Stay right here in Mochi—we will email you a 6-digit Supabase code.'
                : 'Check your email for the numeric code from Supabase—no need to leave the app.'
              : 'A cozy little corner on your home screen—just for the two of you.'}
          </p>
        </div>

        <div className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-3xl p-5 shadow-[0_12px_30px_-14px_rgba(45,41,38,0.14)]">
          {resetDone ? (
            <div className="text-center py-6 space-y-2">
              <CheckCircle2 className="w-10 h-10 text-[#4D8B6F] mx-auto" />
              <p className="text-sm font-bold text-[#2D2926]">
                Password saved! Opening Mochi...
              </p>
              <p className="text-xs text-[#7C726A]">
                You are signed in with your new password.
              </p>
            </div>
          ) : (
            <>
              {mode === 'reset' ? (
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-bold text-[#2D2926]">Reset Password</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setResetStep('request');
                      setError(null);
                      setNotice(null);
                    }}
                    className="text-xs font-semibold text-[#7C726A] hover:text-[#2D2926] flex items-center gap-1"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Sign In
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#F3ECE2] mb-5">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setError(null);
                      setNotice(null);
                    }}
                    className={`min-h-[38px] py-2 text-xs font-semibold rounded-xl transition ${
                      mode === 'signin'
                        ? 'bg-[#FFFDF9] text-[#2D2926] shadow-xs'
                        : 'text-[#7C726A]'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setError(null);
                      setNotice(null);
                    }}
                    className={`min-h-[38px] py-2 text-xs font-semibold rounded-xl transition ${
                      mode === 'signup'
                        ? 'bg-[#FFFDF9] text-[#2D2926] shadow-xs'
                        : 'text-[#7C726A]'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#7C726A] mb-1.5">
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#7C726A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE]"
                    />
                  </div>
                </div>

                {mode === 'reset' && resetStep === 'verify' && (
                  <>
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-semibold text-[#7C726A]">
                          Recovery Code
                        </label>
                        <button
                          type="button"
                          disabled={loading || !email.trim() || resendCooldownSec > 0}
                          onClick={handleSendResetCode}
                          className="text-xs font-semibold text-[#B84A5B] hover:underline disabled:opacity-50"
                        >
                          {resendCooldownSec > 0
                            ? `Resend in ${resendCooldownSec}s`
                            : 'Resend code'}
                        </button>
                      </div>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-[#7C726A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          required
                          maxLength={12}
                          value={otpCode}
                          onChange={(e) => setOtpCode(normalizeOtpCode(e.target.value))}
                          placeholder="Enter 6-digit code from email"
                          className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm font-mono tracking-[0.2em] rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#7C726A] mb-1.5">
                        New Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#7C726A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="At least 6 characters"
                          className="w-full min-h-[44px] pl-10 pr-10 py-2.5 text-sm rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7C726A] hover:text-[#2D2926]"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#7C726A] mb-1.5">
                        Confirm New Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#7C726A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter your new password"
                          className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE]"
                        />
                      </div>
                    </div>
                  </>
                )}

                {mode !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-[#7C726A]">
                        Password
                      </label>
                      {mode === 'signin' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('reset');
                            setResetStep('request');
                            setError(null);
                            setNotice(null);
                          }}
                          className="text-xs font-semibold text-[#B84A5B] hover:underline"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#7C726A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        className="w-full min-h-[44px] pl-10 pr-10 py-2.5 text-sm rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7C726A] hover:text-[#2D2926]"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {error && (
                  <p className="text-xs text-[#C74B5B] bg-[#FFF0F2] border border-[#F8CFD5] rounded-xl px-3 py-2 leading-snug">
                    {error}
                  </p>
                )}

                {notice && (
                  <p className="text-xs text-[#2F6F54] bg-[#F0FAF5] border border-[#CBEAD9] rounded-xl px-3 py-2 leading-snug">
                    {notice}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[46px] py-3 rounded-2xl bg-[#2D2926] text-[#FAF7F2] text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.99] transition disabled:opacity-60"
                >
                  {loading
                    ? 'One moment...'
                    : mode === 'reset'
                    ? resetStep === 'request'
                      ? 'Send Reset Code'
                      : 'Reset Password & Sign In'
                    : mode === 'signin'
                    ? 'Open Our Mochi'
                    : 'Sign Up & Pair'}
                  <ArrowRight className="w-4 h-4" />
                </button>

                {mode === 'reset' && resetStep === 'request' && (
                  <button
                    type="button"
                    onClick={() => {
                      setResetStep('verify');
                      setError(null);
                    }}
                    className="w-full text-center text-xs font-semibold text-[#7C726A] hover:text-[#2D2926] pt-1"
                  >
                    Already have a 6-digit code? Enter it here
                  </button>
                )}
              </form>
            </>
          )}
        </div>

        <div className="mt-4 text-center">
          <Link
            href="/?demo=1"
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-[#FFFDF9] border border-[#EAE2D6] text-xs font-semibold text-[#2D2926] hover:border-[#F4A5AE] transition shadow-2xs"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#E46E7D]" />
            Try Interactive Demo (No Account Needed)
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-[var(--app-vh)] bg-[var(--mochi-bg)] flex items-center justify-center safe-area-page">
          <p className="text-xs text-[#7C726A]">Loading...</p>
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
