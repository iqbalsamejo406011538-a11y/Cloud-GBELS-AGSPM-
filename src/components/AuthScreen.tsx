import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  UserCheck,
  AlertCircle,
  WifiOff,
  Cloud,
  Mail,
  LogOut,
  ShieldAlert,
  Loader2,
} from 'lucide-react';
import { AppUser, InstitutionalSettings } from '../types';
import { persistCloudUserSession, signOutUser } from '../lib/auth';
import {
  auth,
  logOut,
  signInCloudPortalWithEmailPassword,
  signInCloudPortalWithGoogle,
} from '../lib/firebase';
import { resolveCloudIdentityOnAuth } from '../lib/firestoreSync';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/cloudRbac';
import { SchoolLogo } from './SchoolLogo';

interface AuthScreenProps {
  settings: InstitutionalSettings;
  onAuthSuccess: (user: AppUser) => void;
  unauthorizedInfo?: {
    email: string;
    reason: 'not_authorized' | 'deactivated' | 'email_unverified';
  } | null;
  onClearUnauthorized?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  settings,
  onAuthSuccess,
  unauthorizedInfo,
  onClearUnauthorized,
}) => {
  const [authTab, setAuthTab] = useState<'google' | 'email'>('google');
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  // Email / Password optional sign-in state
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPass, setShowPass] = useState(false);

  // Feedback state
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localUnauthorized, setLocalUnauthorized] = useState<{
    email: string;
    reason: 'not_authorized' | 'deactivated' | 'email_unverified';
  } | null>(unauthorizedInfo || null);

  useEffect(() => {
    setLocalUnauthorized(unauthorizedInfo || null);
  }, [unauthorizedInfo]);

  useEffect(() => {
    const syncConnectivity = () => {
      setIsOffline(typeof navigator !== 'undefined' ? !navigator.onLine : false);
    };
    window.addEventListener('online', syncConnectivity);
    window.addEventListener('offline', syncConnectivity);
    return () => {
      window.removeEventListener('online', syncConnectivity);
      window.removeEventListener('offline', syncConnectivity);
    };
  }, []);

  const finishCloudLogin = async () => {
    const fbUser = auth.currentUser;
    if (!fbUser) {
      throw new Error('Authentication did not complete. Please try again.');
    }
    setStatusMsg('Verifying role & loading central school database permissions...');
    const resolution = await resolveCloudIdentityOnAuth(fbUser, settings);

    if (!resolution.authorized || !resolution.user) {
      setLocalUnauthorized({
        email: resolution.email || fbUser.email || 'Unknown',
        reason: resolution.reason || 'not_authorized',
      });
      setStatusMsg(null);
      return;
    }

    persistCloudUserSession(resolution.user);
    onAuthSuccess(resolution.user);
  };

  const handleGoogleSignIn = async () => {
    if (isOffline) {
      setErrorMsg(
        'Internet connection is required to verify your account for the first time on this device. Once signed in, you can continue working offline.'
      );
      return;
    }
    setErrorMsg(null);
    setStatusMsg(null);
    setLocalUnauthorized(null);
    onClearUnauthorized?.();
    setIsSubmitting(true);

    try {
      await signInCloudPortalWithGoogle();
      await finishCloudLogin();
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMsg('Google sign-in popup was closed. Please click Sign In with Google again.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg('Popup was blocked by the browser. Please allow popups for this site and try again.');
      } else {
        setErrorMsg(err?.message || 'Unable to sign in with Google. Please try again.');
      }
      setStatusMsg(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEmailSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isOffline) {
      setErrorMsg('Internet connection is required for initial cloud sign-in.');
      return;
    }
    if (!emailInput.trim() || !passwordInput) {
      setErrorMsg('Please enter both Email Address and Password.');
      return;
    }

    setErrorMsg(null);
    setStatusMsg(null);
    setLocalUnauthorized(null);
    onClearUnauthorized?.();
    setIsSubmitting(true);

    try {
      await signInCloudPortalWithEmailPassword(emailInput.trim(), passwordInput);
      await finishCloudLogin();
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'Email/Password sign-in is not enabled in Firebase Console yet. Please use "Sign In with Google" above, or enable Email/Password under Firebase Console → Authentication → Sign-in method.'
        );
      } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setErrorMsg('Invalid email or password. Teachers assigned a Google email should sign in using Google Sign-In above.');
      } else {
        setErrorMsg(err?.message || 'Sign-in failed. Please verify your credentials.');
      }
      setStatusMsg(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSwitchAccount = async () => {
    setIsSubmitting(true);
    try {
      signOutUser();
      await logOut();
      setLocalUnauthorized(null);
      onClearUnauthorized?.();
      setErrorMsg(null);
      setStatusMsg(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F1F5F9] text-slate-900 flex items-center justify-center p-4 sm:p-6 lg:p-10">
      <div className="w-full max-w-5xl bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left Institutional Identity Panel */}
        <div className="lg:col-span-5 bg-slate-900 text-white p-7 sm:p-9 flex flex-col justify-between gap-8">
          <div className="space-y-6">
            <div className="flex items-center gap-3.5">
              <div className="bg-white rounded-xl p-1.5 shrink-0">
                <SchoolLogo
                  size={52}
                  schoolNameText={settings.schoolName}
                  semisCodeText={`SEMIS ${settings.semisCode}`}
                  colorTheme={settings.logoColorTheme}
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-emerald-400 tracking-wide">
                  SEMIS {settings.semisCode} · Govt. of Sindh
                </p>
                <h1 className="text-lg sm:text-xl font-bold text-white leading-snug">
                  {settings.shortName || 'GBELS AGSPM'}
                </h1>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-800">
              <h2 className="text-xl sm:text-2xl font-bold text-white leading-tight [text-wrap:balance]">
                Cloud-Synchronized School Management System
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                {settings.schoolName}
              </p>
              <p className="text-xs text-slate-400">
                {settings.schoolAddress} · Session {settings.currentAcademicYear}
              </p>
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-slate-800 text-xs text-slate-300">
            <div className="flex items-start gap-2.5">
              <ShieldCheck size={16} className="text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-white">Verified Multi-User Roles</p>
                <p className="text-slate-400 mt-0.5">
                  Strict role access for School Admin (Principal), Teacher 1, Teacher 2, and Teacher 3 enforced by Firebase Security Rules.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Cloud size={16} className="text-sky-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-white">Real-Time Cloud &amp; Offline Sync</p>
                <p className="text-slate-400 mt-0.5">
                  Changes sync automatically across all authorized phones and computers. Signed-in sessions continue working offline too.
                </p>
              </div>
            </div>

            {isOffline && (
              <div className="flex items-center gap-2 pt-1 text-amber-300 font-medium">
                <WifiOff size={14} className="shrink-0" />
                <span>You are currently offline</span>
              </div>
            )}
          </div>
        </div>

        {/* Right Authentication Form Panel */}
        <div className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-center">
          <div className="max-w-md w-full mx-auto space-y-5">
            {localUnauthorized ? (
              <div className="space-y-4">
                <div className="p-5 rounded-2xl bg-rose-50 border border-rose-200 space-y-3">
                  <div className="flex items-start gap-3">
                    <ShieldAlert size={22} className="text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <h3 className="text-base font-bold text-rose-950">
                        {localUnauthorized.reason === 'deactivated'
                          ? 'Teacher Account Deactivated'
                          : 'Access Not Authorized Yet'}
                      </h3>
                      <p className="text-xs text-rose-900 mt-1 leading-relaxed">
                        Signed in as <strong className="font-mono">{localUnauthorized.email}</strong>.
                      </p>
                      <p className="text-xs text-rose-800 mt-2 leading-relaxed">
                        {localUnauthorized.reason === 'deactivated'
                          ? 'Your access to the school database has been deactivated by the School Admin.'
                          : localUnauthorized.reason === 'email_unverified'
                          ? 'Your account email must be verified before accessing school records.'
                          : `This email is not currently listed in the active Staff Accounts directory. Ask the School Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) to add your email under Settings → Staff Accounts as Teacher 1, Teacher 2, or Teacher 3.`}
                      </p>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSwitchAccount}
                  disabled={isSubmitting}
                  className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <LogOut size={16} />
                  <span>Sign Out &amp; Try Another Account</span>
                </button>
              </div>
            ) : (
              <>
                {/* Segmented Control */}
                <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('google');
                      setErrorMsg(null);
                    }}
                    className={`flex-1 py-2.5 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      authTab === 'google'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Google Cloud Login
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('email');
                      setErrorMsg(null);
                    }}
                    className={`flex-1 py-2.5 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      authTab === 'email'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Email &amp; Password
                  </button>
                </div>

                {/* Mode Header */}
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    Sign In to GBELS School Portal
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    Sign in with your authorized School Admin or Teacher account to synchronize with the central cloud database.
                  </p>
                </div>

                {/* Role Guide */}
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1.5">
                  <div className="flex items-center gap-2 font-bold">
                    <UserCheck size={15} className="text-emerald-700 shrink-0" />
                    <span>Authorized Roles (Admin · Teacher 1 · Teacher 2 · Teacher 3)</span>
                  </div>
                  <p className="text-[11px] text-emerald-900 leading-relaxed">
                    Principal / Admin signs in with <strong className="font-mono">{BOOTSTRAPPED_ADMIN_EMAIL}</strong>. Teachers sign in with the Google email activated by Admin in Staff Accounts.
                  </p>
                </div>

                {/* Status Banners */}
                {errorMsg && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2"
                  >
                    <AlertCircle size={15} className="text-rose-600 shrink-0 mt-0.5" />
                    <span className="font-medium leading-relaxed">{errorMsg}</span>
                  </div>
                )}

                {statusMsg && (
                  <div
                    role="status"
                    className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-950 flex items-center gap-2"
                  >
                    <Loader2 size={15} className="text-blue-600 shrink-0 animate-spin" />
                    <span className="font-medium">{statusMsg}</span>
                  </div>
                )}

                {authTab === 'google' ? (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={isSubmitting}
                      className="w-full py-3.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold flex items-center justify-center gap-3 shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      {isSubmitting ? (
                        <Loader2 size={18} className="animate-spin" />
                      ) : (
                        <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                          <path
                            fill="#4285F4"
                            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                          />
                          <path
                            fill="#34A853"
                            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                          />
                          <path
                            fill="#EA4335"
                            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                          />
                        </svg>
                      )}
                      <span>
                        {isSubmitting
                          ? 'Connecting to School Cloud...'
                          : 'Sign In with Google (Admin & Teachers)'}
                      </span>
                    </button>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1">
                      <p className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                        Stays Signed In Across Restarts &amp; Offline Work
                      </p>
                      <p>
                        Once verified online, your session and cached school records remain active even during internet outages until you click Sign Out.
                      </p>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleEmailSignInSubmit} className="space-y-3.5" noValidate>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="email"
                          required
                          value={emailInput}
                          onChange={(e) => setEmailInput(e.target.value)}
                          placeholder="teacher1@school.edu.pk"
                          autoComplete="email"
                          className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Password
                      </label>
                      <div className="relative">
                        <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type={showPass ? 'text' : 'password'}
                          required
                          value={passwordInput}
                          onChange={(e) => setPasswordInput(e.target.value)}
                          placeholder="Enter your password"
                          autoComplete="current-password"
                          className="w-full pl-9 pr-9 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPass((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                          aria-label={showPass ? 'Hide password' : 'Show password'}
                        >
                          {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      {isSubmitting ? 'Signing In...' : 'Sign In with Email'}
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
