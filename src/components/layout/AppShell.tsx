import React, { useState } from 'react';
import {
  Banknote,
  Boxes,
  Calendar,
  ChefHat,
  Crown,
  Globe,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  Menu,
  ShieldCheck,
  Wine,
  X,
} from 'lucide-react';
import { useHotel } from '../../context/HotelContext';
import { AppModule } from '../../types/hotel';
import { formatDisplayDate, getTodayISO } from '../../utils/ethiopianCalendar';

interface AppShellProps {
  children: React.ReactNode;
}

const BRAND_LOGO_URL = '/assets/aistudio/Sidama_Rediet__Culinary_Heritage_Emblem_a04ee9a4.png';

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const {
    db,
    firebaseUser,
    isAdminUser,
    isAdminAccount,
    isTerminalRoleLocked,
    signOutUser,
    changePassword,
    isPasswordSession,
    t,
    language,
    setLanguage,
    calendarMode,
    setCalendarMode,
    activeUser,
    setActiveUserId,
    signInWithStaffPin,
    clearTerminalRoleLock,
    permissions,
    activeModule,
    setActiveModule,
  } = useHotel();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [roleLoginModal, setRoleLoginModal] = useState<'staff' | 'unlock_admin' | null>(null);
  const [selectedStaffId, setSelectedStaffId] = useState<string>(activeUser.id);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordBusy, setPasswordBusy] = useState(false);

  const openStaffSignInModal = () => {
    setSelectedStaffId(db.users.find((u) => u.active)?.id ?? activeUser.id);
    setPinInput('');
    setPinError(null);
    setRoleLoginModal('staff');
  };

  const openAdminUnlockModal = () => {
    setPinInput('');
    setPinError(null);
    setRoleLoginModal('unlock_admin');
  };

  const handleStaffPinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (roleLoginModal === 'unlock_admin') {
      const res = clearTerminalRoleLock(pinInput);
      if (!res.ok) {
        setPinError(res.error ?? 'Invalid Admin PIN');
        return;
      }
      setRoleLoginModal(null);
      setPinInput('');
      return;
    }

    const res = signInWithStaffPin(selectedStaffId, pinInput);
    if (!res.ok) {
      setPinError(res.error ?? 'Incorrect PIN');
      return;
    }
    setRoleLoginModal(null);
    setPinInput('');
    setMobileMenuOpen(false);
  };

  const navItems: Array<{
    id: AppModule;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'owner_manager', label: t.nav.owner_manager, icon: Crown },
    { id: 'cashier', label: t.nav.cashier, icon: Banknote },
    { id: 'store', label: t.nav.store, icon: Boxes },
    { id: 'bar', label: t.nav.bar, icon: Wine },
    { id: 'kitchen', label: t.nav.kitchen, icon: ChefHat },
    { id: 'finance', label: t.nav.finance, icon: Landmark },
    { id: 'audit', label: t.nav.audit, icon: ShieldCheck },
  ];

  const allowedNavItems = navItems.filter((item) => permissions.modules.includes(item.id));
  const currentNavLabel =
    navItems.find((n) => n.id === activeModule)?.label ??
    allowedNavItems[0]?.label ??
    t.nav.dashboard;

  const todayISO = getTodayISO();

  const handleSelectModule = (mod: AppModule) => {
    setActiveModule(mod);
    setMobileMenuOpen(false);
  };

  const userInitials = activeUser.name
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const submitPasswordChange = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordMessage(null);
    if (newPassword.length < 8) {
      setPasswordMessage(language === 'am' ? 'የይለፍ ቃሉ ቢያንስ 8 ቁምፊ መሆን አለበት።' : 'Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage(language === 'am' ? 'አዲሱ የይለፍ ቃል አይዛመድም።' : 'New passwords do not match.');
      return;
    }
    setPasswordBusy(true);
    const result = await changePassword(currentPassword, newPassword);
    setPasswordBusy(false);
    if (!result.ok) {
      setPasswordMessage(result.error || (language === 'am' ? 'የይለፍ ቃል መቀየር አልተቻለም።' : 'Could not change password.'));
      return;
    }
    setPasswordMessage(language === 'am' ? 'የይለፍ ቃል ተቀይሯል።' : 'Password changed successfully.');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100">
      <div className="h-1 w-full bg-amber-500" />

      {/* Brand Logo & Wordmark */}
      <div className="px-4 py-4 border-b border-slate-800/90">
        <div className="flex items-center gap-3">
          <div className="w-14 h-11 rounded-lg bg-slate-900 border border-amber-500/40 overflow-hidden flex items-center justify-center shrink-0">
            <img
              src={BRAND_LOGO_URL}
              alt="Sidama Rediet Hotel Logo"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-white truncate">
              {language === 'am' ? 'ሲዳማ ረድኤት ሆቴል' : 'Sidama Rediet Hotel'}
            </div>
            <div className="text-[11px] font-semibold text-amber-400 truncate">
              {language === 'am' ? 'Sidama Rediet Hotel' : 'ሲዳማ ረድኤት ሆቴል'}
            </div>
            <div className="flex items-center gap-1 text-[10px] text-slate-400 mt-0.5 truncate">
              <MapPin className="w-3 h-3 shrink-0 text-amber-400" />
              <span className="truncate">
                {language === 'am' ? 'አለታ ወንዶ · ሲዳማ' : 'Aleta Wondo · Sidama'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Links (Strict 8 Modules) */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main Navigation">
        {allowedNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectModule(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-all duration-150 text-left cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-amber-500 text-slate-950 font-semibold shadow-xs'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-amber-300'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive ? 'text-slate-950' : 'text-amber-400/90'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Active Role & Account Footer */}
      <div className="p-4 border-t border-slate-800 bg-slate-900/90 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-500 flex items-center justify-center text-xs font-bold text-slate-950 shrink-0">
              {userInitials}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {language === 'am' ? activeUser.amharicName : activeUser.name}
              </div>
              <div className="text-[11px] font-medium text-amber-400 truncate">
                {t.roles[activeUser.role]}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => signOutUser()}
            title={language === 'am' ? 'ውጣ (Sign Out)' : 'Sign Out'}
            className="p-1.5 text-slate-400 hover:text-amber-300 hover:bg-slate-800 rounded-md transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        {isPasswordSession && !isTerminalRoleLocked && (
          <button
            type="button"
            onClick={() => { setPasswordDialogOpen(true); setPasswordMessage(null); }}
            className="w-full px-2.5 py-2 text-xs font-medium text-slate-200 bg-slate-800 border border-slate-700 hover:bg-slate-700 rounded-lg transition-colors"
          >
            {language === 'am' ? 'የይለፍ ቃል ቀይር' : 'Change password'}
          </button>
        )}

        {(activeUser.username || firebaseUser?.email) && (
          <div className="text-[11px] text-slate-400 truncate font-mono">
            {activeUser.username ? `@${activeUser.username}` : firebaseUser?.email}
          </div>
        )}

        {isAdminUser && (
          <div>
            <label
              htmlFor="rbac-user-select"
              className="block text-[11px] font-medium text-slate-400 mb-1"
            >
              {language === 'am' ? 'ተጠቃሚ / ሚና ቀይር' : 'Switch Active Role (RBAC)'}
            </label>
            <select
              id="rbac-user-select"
              value={activeUser.id}
              onChange={(e) => setActiveUserId(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-medium bg-slate-800 text-white border border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer"
            >
              {db.users
                .filter((u) => u.active)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {language === 'am' ? u.amharicName : u.name} — {t.roles[u.role]}
                  </option>
                ))}
            </select>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          {isAdminAccount && (
            <button
              type="button"
              onClick={openStaffSignInModal}
              className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-amber-300 bg-slate-800 border border-slate-700 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {language === 'am' ? 'በሰራተኛ PIN ቀይር' : 'Terminal Staff Switch (PIN)'}
              </span>
            </button>
          )}
          {isTerminalRoleLocked && (
            <button
              type="button"
              onClick={openAdminUnlockModal}
              className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 bg-slate-800 border border-slate-700 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              <Lock className="w-3 h-3 text-amber-400" />
              <span>{language === 'am' ? 'ወደ Admin ተመለስ' : 'Unlock Admin Session'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-800 no-print">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-300 hover:text-amber-400 rounded-md"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Bilingual Deep Navy & Gold Brand Header */}
        <header className="sticky top-0 z-30 bg-slate-900 text-white border-b border-slate-800 px-4 sm:px-6 h-16 flex items-center justify-between gap-4 no-print shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-300 hover:text-amber-400 rounded-md"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="h-10 w-12 rounded-md bg-slate-950 border border-amber-500/40 overflow-hidden flex items-center justify-center shrink-0">
              <img
                src={BRAND_LOGO_URL}
                alt="Sidama Rediet Hotel"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-bold tracking-tight text-white">
                <span className="truncate">ሲዳማ ረድኤት ሆቴል</span>
                <span className="text-amber-400" aria-hidden="true">|</span>
                <span className="text-amber-300 truncate">Sidama Rediet Hotel</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-300 truncate">
                <span className="font-medium truncate">{currentNavLabel}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-200 tabular-nums whitespace-nowrap">
              <Calendar className="w-3.5 h-3.5 text-amber-400" />
              <span>{formatDisplayDate(todayISO, calendarMode, language)}</span>
            </div>

            <span className="hidden md:inline text-slate-700">|</span>

            <select
              aria-label="Calendar Format"
              value={calendarMode}
              onChange={(e) => setCalendarMode(e.target.value as 'dual' | 'ethiopian' | 'gregorian')}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-md hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer"
            >
              <option value="dual">{t.calendar.dual}</option>
              <option value="ethiopian">{t.calendar.ethiopian}</option>
              <option value="gregorian">{t.calendar.gregorian}</option>
            </select>

            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'am' : 'en')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <Globe className="w-3.5 h-3.5 text-slate-950" />
              <span>{language === 'en' ? 'አማርኛ' : 'English'}</span>
            </button>
          </div>
        </header>

        {/* Viewport Container */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto print-container">
          {children}
        </main>
      </div>

      {passwordDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 no-print">
          <section role="dialog" aria-modal="true" aria-labelledby="change-password-title" className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="change-password-title" className="text-lg font-bold text-slate-950">{language === 'am' ? 'የይለፍ ቃል ቀይር' : 'Change your password'}</h2>
                <p className="text-sm text-slate-600">{language === 'am' ? 'የአሁኑን የይለፍ ቃል ያረጋግጡ።' : 'Confirm your current password to continue.'}</p>
              </div>
              <button type="button" aria-label={language === 'am' ? 'ዝጋ' : 'Close'} onClick={() => setPasswordDialogOpen(false)} className="p-1 text-slate-500 hover:text-slate-900 rounded"><X className="w-5 h-5" /></button>
            </div>
            {passwordMessage && <p role="status" className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3">{passwordMessage}</p>}
            <form onSubmit={submitPasswordChange} className="space-y-3">
              <label className="block text-sm font-medium text-slate-700">{language === 'am' ? 'የአሁኑ የይለፍ ቃል' : 'Current password'}<input required type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg" /></label>
              <label className="block text-sm font-medium text-slate-700">{language === 'am' ? 'አዲስ የይለፍ ቃል (8+)' : 'New password (8+ characters)'}<input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg" /></label>
              <label className="block text-sm font-medium text-slate-700">{language === 'am' ? 'አዲሱን ደግመው ያስገቡ' : 'Confirm new password'}<input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg" /></label>
              <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setPasswordDialogOpen(false)} className="px-4 py-2 text-sm text-slate-700 border border-slate-300 rounded-lg">{t.common.cancel}</button><button disabled={passwordBusy} type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg">{passwordBusy ? (language === 'am' ? 'በመቀየር ላይ...' : 'Updating...') : (language === 'am' ? 'ቀይር' : 'Update password')}</button></div>
            </form>
          </section>
        </div>
      )}

      {/* Staff Role PIN Sign-In / Admin Unlock Modal */}
      {roleLoginModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-950">
                    {roleLoginModal === 'unlock_admin'
                      ? language === 'am'
                        ? 'ወደ አስተዳዳሪ (Admin) መመለሻ'
                        : 'Return to Admin Session'
                      : language === 'am'
                      ? 'በሰራተኛ ሚና እና PIN መግቢያ'
                      : 'Staff Role Sign-In (PIN)'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {roleLoginModal === 'unlock_admin'
                      ? language === 'am'
                        ? 'የባለቤት ወይም የIT Admin ሚስጥር ቁጥር (PIN) ያስገቡ'
                        : 'Enter Owner or IT Admin PIN to unlock full controls'
                      : language === 'am'
                      ? 'ሚናዎን ይምረጡና በአስተዳዳሪ የተሰጠዎትን PIN ያስገቡ'
                      : 'Select your staff profile and enter your Admin-issued PIN'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRoleLoginModal(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pinError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {pinError}
              </div>
            )}

            <form onSubmit={handleStaffPinSubmit} className="space-y-3 text-xs">
              {roleLoginModal === 'staff' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'የሰራተኛ ስም እና ሚና' : 'Select Staff User & Role'}
                  </label>
                  <select
                    value={selectedStaffId}
                    onChange={(e) => {
                      setSelectedStaffId(e.target.value);
                      setPinError(null);
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                  >
                    {db.users
                      .filter((u) => u.active)
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {language === 'am' ? u.amharicName : u.name} — {t.roles[u.role]}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'am' ? 'የPIN ቁጥር' : 'Staff PIN Code'}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  autoFocus
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="****"
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg font-mono text-sm tracking-widest"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRoleLoginModal(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  {language === 'am' ? 'ግባ (Sign In)' : 'Sign In to Role'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
