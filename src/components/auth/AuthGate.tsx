import React, { useState } from 'react';
import {
  Globe,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  QrCode,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { Language, UserRole } from '../../types/hotel';
import { QrMenuModal } from '../menu/PublicQrMenu';

interface AuthGateProps {
  language: Language;
  onToggleLanguage: () => void;
  externalError?: string | null;
  pendingUserEmail?: string | null;
  onRetryWorkspace?: () => void;
  onSignOut?: () => Promise<void>;
  needsAdminSetup?: boolean;
  onPasswordLogin: (
    username: string,
    password: string,
    role: UserRole
  ) => Promise<{ ok: boolean; error?: string }>;
  onGoogleSignIn: () => Promise<{ ok: boolean; error?: string }>;
  onSetupAdmin: (payload: {
    username: string;
    password: string;
    name?: string;
    createStarterStaff?: boolean;
    staffPassword?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onOpenPublicMenu?: () => void;
}

const BRAND_LOGO_URL =
  '/assets/aistudio/Sidama_Rediet__Culinary_Heritage_Emblem_a04ee9a4.png';

const LOGIN_ROLES: Array<{ value: UserRole; en: string; am: string }> = [
  { value: 'owner', en: 'Owner', am: 'ባለቤት' },
  { value: 'manager', en: 'Manager', am: 'ማኔጀር' },
  { value: 'finance', en: 'Finance', am: 'ፋይናንስ' },
  { value: 'storekeeper', en: 'Storekeeper', am: 'የስቶር ኃላፊ' },
  { value: 'cashier', en: 'Cashier', am: 'ካሸር' },
  { value: 'waiter', en: 'Waiter', am: 'አስተናጋጅ' },
  { value: 'kitchen', en: 'Kitchen', am: 'ኪችን' },
  { value: 'barman', en: 'Barman', am: 'ባርማን' },
  { value: 'itadmin', en: 'IT Admin', am: 'IT አስተዳዳሪ' },
];

export const AuthGate: React.FC<AuthGateProps> = ({
  language,
  onToggleLanguage,
  externalError,
  pendingUserEmail,
  onRetryWorkspace,
  onSignOut,
  needsAdminSetup = false,
  onPasswordLogin,
  onGoogleSignIn,
  onSetupAdmin,
  onOpenPublicMenu,
}) => {
  const [username, setUsername] = useState('Hotel');
  const [loginRole, setLoginRole] = useState<UserRole>('owner');
  const [password, setPassword] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [qrModalOpen, setQrModalOpen] = useState(false);

  // First-run Admin Setup state
  const setupUsername = 'Hotel';
  const [setupFullName, setSetupFullName] = useState('System Administrator');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [createStarterStaff, setCreateStarterStaff] = useState(true);
  const [staffPassword, setStaffPassword] = useState('');

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!username.trim() || !password) {
      setErrorMsg(
        language === 'am'
          ? 'እባክዎ የተጠቃሚ ስም እና ፓስወርድ ያስገቡ።'
          : 'Please enter both username and password.'
      );
      return;
    }
    setSigningIn(true);
    const res = await onPasswordLogin(username.trim(), password, loginRole);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Invalid username or password.');
    }
    setSigningIn(false);
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setSigningIn(true);
    try {
      const result = await onGoogleSignIn();
      if (!result.ok) setErrorMsg(result.error ?? 'Unable to sign in with Google.');
    } catch {
      setErrorMsg('Unable to sign in with Google. Please try again.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleAdminSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (setupUsername.trim().length < 3) {
      setErrorMsg(
        language === 'am'
          ? 'የአድሚን የተጠቃሚ ስም ቢያንስ 3 ፊደላት መሆን አለበት።'
          : 'Admin username must be at least 3 characters.'
      );
      return;
    }
    if (setupPassword.length < 6) {
      setErrorMsg(
        language === 'am'
          ? 'የአድሚን ፓስወርድ ቢያንስ 6 ቁምፊዎች መሆን አለበት።'
          : 'Admin password must be at least 6 characters.'
      );
      return;
    }
    if (setupPassword !== setupConfirmPassword) {
      setErrorMsg(
        language === 'am' ? 'ፓስወርዶቹ አይመሳሰሉም።' : 'Admin passwords do not match.'
      );
      return;
    }
    if (createStarterStaff && staffPassword.trim().length < 4) {
      setErrorMsg(
        language === 'am'
          ? 'ለሰራተኞች የሚሰጠው መነሻ ፓስወርድ ቢያንስ 4 ቁምፊዎች መሆን አለበት።'
          : 'Starter password for staff roles must be at least 4 characters.'
      );
      return;
    }

    setSigningIn(true);
    const res = await onSetupAdmin({
      username: setupUsername.trim().toLowerCase(),
      name: setupFullName.trim() || 'System Administrator',
      password: setupPassword,
      createStarterStaff,
      staffPassword: createStarterStaff ? staffPassword.trim() : undefined,
    });
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Failed to initialize admin account.');
    }
    setSigningIn(false);
  };

  const activeError = errorMsg ?? externalError ?? null;

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-between p-4 sm:p-8 text-slate-900">
      <div className="flex items-center justify-between max-w-5xl w-full mx-auto gap-3">
        <div className="text-xs sm:text-sm font-bold tracking-wide text-sky-300 truncate">
          ሲዳማ ረድኤት ሆቴል · Sidama Rediet Hotel
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onOpenPublicMenu && (
            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5 text-sky-300" />
              <span>{language === 'am' ? 'ዲጂታል QR ሜኑ' : 'Digital QR Menu'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleLanguage}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-950 bg-sky-300 hover:bg-sky-200 rounded-md transition-colors whitespace-nowrap cursor-pointer shadow-xs"
          >
            <Globe className="w-3.5 h-3.5 text-slate-950" />
            <span>{language === 'en' ? 'አማርኛ' : 'English'}</span>
          </button>
        </div>
      </div>

      <div className="max-w-md w-full mx-auto bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xl my-6">
        <div className="h-1.5 w-full bg-sky-300" />
        <div className="bg-slate-900 px-6 pt-5 pb-4 flex flex-col items-center border-b border-slate-800">
          <img
            src={BRAND_LOGO_URL}
            alt="Sidama Rediet Hotel"
            referrerPolicy="no-referrer"
            className="w-44 h-24 object-contain"
          />
        </div>

        <div className="p-6 sm:p-7 space-y-5 bg-white text-slate-900">
          <div className="space-y-1 text-center">
            <div className="text-xs font-bold tracking-wider text-sky-700 uppercase">
              ሲዳማ ረድኤት ሆቴል · Sidama Rediet Hotel
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-950">
              {needsAdminSetup
                ? language === 'am'
                  ? 'የአድሚን ፓስወርድ ማዋቀሪያ'
                  : 'Initial Admin Setup'
                : language === 'am'
                ? 'የሰራተኞች መግቢያ'
                : 'Staff Sign In'}
            </h1>
            <p className="text-xs text-slate-500 flex items-center justify-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-sky-500 shrink-0" />
              <span>
                {language === 'am'
                  ? 'አለታ ወንዶ፣ ሲዳማ · የሆቴል አስተዳደር ስርዓት'
                  : 'Aleta Wondo, Sidama · Hotel Management System'}
              </span>
            </p>
          </div>

          {activeError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 break-words leading-relaxed">
              {activeError}
            </div>
          )}

          {!(pendingUserEmail && onRetryWorkspace) && (
            <div>
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={signingIn}
                className="flex min-h-11 w-full items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
              >
                <span aria-hidden="true" className="text-lg font-bold text-blue-600">G</span>
                <span>
                  {signingIn
                    ? language === 'am' ? 'በመግባት ላይ...' : 'Signing in...'
                    : language === 'am' ? 'በGoogle ይግቡ' : 'Continue with Google'}
                </span>
              </button>
              <div className="mt-4 flex items-center gap-3 text-[11px] text-slate-400" aria-hidden="true">
                <span className="h-px flex-1 bg-slate-200" />
                <span>{language === 'am' ? 'ወይም' : 'or'}</span>
                <span className="h-px flex-1 bg-slate-200" />
              </div>
            </div>
          )}

          {pendingUserEmail && onRetryWorkspace ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={onRetryWorkspace}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 text-sky-300" />
                <span>{language === 'am' ? 'እንደገና ሞክር' : 'Retry Connection'}</span>
              </button>
              {onSignOut && (
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{language === 'am' ? 'ውጣ' : 'Sign Out'}</span>
                </button>
              )}
            </div>
          ) : needsAdminSetup ? (
            <form onSubmit={handleAdminSetupSubmit} className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 leading-relaxed flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  {language === 'am'
                    ? 'የመጀመሪያውን የአድሚን ፓስወርድ ያዘጋጁ። ከገቡ በኋላ ለሰራተኞች መግቢያ መስጠት ይችላሉ።'
                    : 'Set your Owner / Admin password. Once signed in, you can create or manage staff usernames and passwords.'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'የአድሚን Username' : 'Admin Username'}
                  </label>
                  <input
                    type="text"
                    required
                    value={setupUsername}
                    readOnly
                    aria-label="Hotel username"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 font-mono focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'ሙሉ ስም' : 'Full Name'}
                  </label>
                  <input
                    type="text"
                    required
                    value={setupFullName}
                    onChange={(e) => setSetupFullName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'ፓስወርድ (ቢያንስ 6)' : 'Admin Password'}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'ፓስወርድ አረጋግጥ' : 'Confirm Password'}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={setupConfirmPassword}
                    onChange={(e) => setSetupConfirmPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <label className="flex items-start gap-2 font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createStarterStaff}
                    onChange={(e) => setCreateStarterStaff(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-sky-500"
                  />
                  <span>
                    {language === 'am'
                      ? 'ለ Manager, Storekeeper (store), Cashier, Waiter, Kitchen እና Barman አካውንት ፍጠር'
                      : 'Create starter accounts for Manager, Storekeeper (store), Cashier, Waiter, Kitchen & Barman'}
                  </span>
                </label>
                {createStarterStaff && (
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">
                      {language === 'am'
                        ? 'የሰራተኞች መነሻ ፓስወርድ (ቢያንስ 4)'
                        : 'Staff Starter Password (min 4 chars)'}
                    </label>
                    <input
                      type="password"
                      required={createStarterStaff}
                      minLength={4}
                      value={staffPassword}
                      onChange={(e) => setStaffPassword(e.target.value)}
                      placeholder="Set initial staff password"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={signingIn}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer shadow-xs"
              >
                <KeyRound className="w-4 h-4 text-sky-300" />
                <span>
                  {signingIn
                    ? language === 'am'
                      ? 'በማዘጋጀት ላይ...'
                      : 'Setting up...'
                    : language === 'am'
                    ? 'አድሚን አስጀምር እና ግባ'
                    : 'Initialize Admin & Enter'}
                </span>
              </button>
            </form>
          ) : (
            <form onSubmit={handlePasswordSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  {language === 'am' ? 'የሆቴል መግቢያ ስም' : 'Hotel username'}
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    autoFocus
                    autoComplete="username"
                    value={username}
                    readOnly
                    aria-label="Hotel username"
                    className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-role" className="block font-semibold text-slate-700 mb-1.5">
                  {language === 'am' ? 'የሰራተኛ ሚና' : 'Staff role'}
                </label>
                <select
                  id="login-role"
                  value={loginRole}
                  onChange={(event) => setLoginRole(event.target.value as UserRole)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  {LOGIN_ROLES.map((role) => (
                    <option key={role.value} value={role.value}>{language === 'am' ? role.am : role.en}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  {language === 'am' ? 'ፓስወርድ (Password)' : 'Password'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={signingIn}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer shadow-xs"
              >
                <KeyRound className="w-4 h-4 text-sky-300" />
                <span>
                  {signingIn
                    ? language === 'am'
                      ? 'በመግባት ላይ...'
                      : 'Signing in...'
                    : language === 'am'
                    ? 'ግባ (Sign In)'
                    : 'Sign In'}
                </span>
              </button>
            </form>
          )}

        </div>
      </div>

      <div className="text-center text-[11px] text-slate-400">
        {language === 'am'
          ? 'ሲዳማ ረድኤት ሆቴል · አለታ ወንዶ'
          : 'Sidama Rediet Hotel · Aleta Wondo'}
      </div>

      {onOpenPublicMenu && (
        <QrMenuModal
          isOpen={qrModalOpen}
          onClose={() => setQrModalOpen(false)}
          language={language}
          onOpenPublicMenu={onOpenPublicMenu}
        />
      )}
    </div>
  );
};
