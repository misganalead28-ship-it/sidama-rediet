import React, { useState } from 'react';
import {
  BarChart3,
  Boxes,
  Calendar,
  FileSpreadsheet,
  Globe,
  LogOut,
  MapPin,
  Menu,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useHotel } from '../../context/HotelContext';
import { AppModule } from '../../types/hotel';
import { formatDisplayDate, getTodayISO } from '../../utils/ethiopianCalendar';

interface AppShellProps {
  children: React.ReactNode;
}

const BRAND_LOGO_URL = '/assets/aistudio/ChatGPT_Image_Nov_30__2026__08_02_46_AM_68c51c3d.png';

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const {
    db,
    firebaseUser,
    isAdminUser,
    signOutUser,
    t,
    language,
    setLanguage,
    calendarMode,
    setCalendarMode,
    activeUser,
    setActiveUserId,
    permissions,
    activeModule,
    setActiveModule,
  } = useHotel();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{
    id: AppModule;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: t.nav.dashboard, icon: BarChart3 },
    { id: 'inventory', label: t.nav.inventory, icon: Boxes },
    { id: 'payroll', label: t.nav.payroll, icon: Users },
    { id: 'finance', label: t.nav.finance, icon: FileSpreadsheet },
    { id: 'audit', label: t.nav.audit, icon: ShieldCheck },
  ];

  const allowedNavItems = navItems.filter((item) => permissions.modules.includes(item.id));
  const currentNavLabel =
    navItems.find((n) => n.id === activeModule)?.label ?? t.nav.dashboard;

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

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white text-neutral-900">
      {/* Brand Red Top Strip */}
      <div className="h-1 w-full bg-red-700" />

      {/* Brand Logo & Wordmark */}
      <div className="px-4 py-4 border-b border-neutral-200">
        <div className="flex items-center gap-3">
          <div className="w-14 h-11 rounded-lg bg-black border border-red-200 overflow-hidden flex items-center justify-center shrink-0">
            <img
              src={BRAND_LOGO_URL}
              alt="Sidama Rediet Hotel Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-neutral-950 truncate">
              {language === 'am' ? 'ሲዳማ ረድኤት ሆቴል' : 'Sidama Rediet Hotel'}
            </div>
            <div className="text-[11px] font-semibold text-red-700 truncate">
              {language === 'am' ? 'Sidama Rediet Hotel' : 'ሲዳማ ረድኤት ሆቴል'}
            </div>
            <div className="flex items-center gap-1 text-[10px] text-neutral-500 mt-0.5 truncate">
              <MapPin className="w-3 h-3 shrink-0 text-red-600" />
              <span className="truncate">
                {language === 'am' ? 'አለታ ወንዶ · ሲዳማ' : 'Aleta Wondo · Sidama'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Links */}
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
                  ? 'bg-red-700 text-white shadow-xs'
                  : 'text-neutral-700 hover:bg-red-50 hover:text-red-800'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-red-700/80'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}

        {activeUser.role === 'storekeeper' && (
          <div className="mt-6 mx-1 p-3 rounded-lg bg-red-50/70 border border-red-100 text-xs text-neutral-700 leading-relaxed">
            {language === 'am'
              ? 'የግምጃ ቤት ኃላፊ ሚና፡ የእቃ መጠየቂያዎችን ማጽደቅ፣ ገቢ/ወጪ እና ዝቅተኛ ክምችት መቆጣጠር።'
              : 'Store Keeper scope: Approve & issue Bar/Dept requisitions, record Stock-In (with Finance posting), and monitor low stock.'}
          </div>
        )}
        {activeUser.role === 'barman' && (
          <div className="mt-6 mx-1 p-3 rounded-lg bg-red-50/70 border border-red-100 text-xs text-neutral-700 leading-relaxed">
            {language === 'am'
              ? 'ባር ማን ሚና፡ የባር መጠጦችን መመልከት፣ ከስቶር ኪፐር እቃ መጠየቅ እና የባር ሽያጭ መመዝገብ።'
              : 'Bar Man scope: Request beverage stock from Store Keeper, log Bar Wastage, and record Bar / Beverage Sales.'}
          </div>
        )}
        {activeUser.role === 'cashier' && (
          <div className="mt-6 mx-1 p-3 rounded-lg bg-red-50/70 border border-red-100 text-xs text-neutral-700 leading-relaxed">
            {language === 'am'
              ? 'ገንዘብ ተቀባይ ሚና፡ ዕለታዊ ገቢ እና አነስተኛ የጥቃቅን ወጪ (Petty Cash) መመዝገብ ይችላሉ።'
              : 'Cashier scope: Access restricted to Daily Sales/Income entry and minor Petty Cash expenses.'}
          </div>
        )}
        {activeUser.role === 'itadmin' && (
          <div className="mt-6 mx-1 p-3 rounded-lg bg-red-50/70 border border-red-100 text-xs text-neutral-700 leading-relaxed">
            {language === 'am'
              ? 'የIT Admin ሚና፡ ወደ ተግባር ከመገባቱ በፊት የሙከራ መረጃዎችን ማጥፋት፣ ተጠቃሚዎችን እና የሲስተም መጠባበቂያ መቆጣጠር።'
              : 'IT Admin scope: Clear pre-launch test data, manage RBAC users, and oversee system backups.'}
          </div>
        )}
      </nav>

      {/* Active Role & Account Footer */}
      <div className="p-4 border-t border-neutral-200 bg-neutral-50/70 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-red-700 flex items-center justify-center text-xs font-bold text-white shrink-0">
              {userInitials}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-neutral-950 truncate">
                {language === 'am' ? activeUser.amharicName : activeUser.name}
              </div>
              <div className="text-[11px] font-medium text-red-700 truncate">
                {t.roles[activeUser.role]}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => signOutUser()}
            title={language === 'am' ? 'ውጣ (Sign Out)' : 'Sign Out'}
            className="p-1.5 text-neutral-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        {firebaseUser?.email && (
          <div className="text-[11px] text-neutral-500 truncate font-mono">
            {firebaseUser.email}
          </div>
        )}

        {isAdminUser && (
          <div>
            <label
              htmlFor="rbac-user-select"
              className="block text-[11px] font-medium text-neutral-600 mb-1"
            >
              {language === 'am' ? 'ተጠቃሚ / ሚና ቀይር' : 'Switch Active Role (RBAC)'}
            </label>
            <select
              id="rbac-user-select"
              value={activeUser.id}
              onChange={(e) => setActiveUserId(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-medium bg-white text-neutral-900 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600 cursor-pointer"
            >
              {db.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {language === 'am' ? u.amharicName : u.name} — {t.roles[u.role]}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-neutral-50 text-neutral-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-neutral-200 no-print">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-neutral-950/45 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-4 right-4 p-1.5 text-neutral-500 hover:text-red-700 rounded-md"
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
        {/* Bilingual Red & White Brand Header */}
        <header className="sticky top-0 z-30 bg-red-800 text-white border-b border-red-900 px-4 sm:px-6 h-16 flex items-center justify-between gap-4 no-print shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-red-100 hover:text-white rounded-md"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="h-10 w-12 rounded-md bg-black border border-white/25 overflow-hidden flex items-center justify-center shrink-0">
              <img
                src={BRAND_LOGO_URL}
                alt="Sidama Rediet Hotel"
                className="w-full h-full object-contain"
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-bold tracking-tight text-white">
                <span className="truncate">ሲዳማ ረድኤት ሆቴል</span>
                <span className="text-red-200" aria-hidden="true">|</span>
                <span className="text-white truncate">Sidama Rediet Hotel</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-red-100 truncate">
                <span className="font-medium truncate">{currentNavLabel}</span>
                <span className="hidden xl:inline text-red-300" aria-hidden="true">·</span>
                <span className="hidden xl:inline italic text-red-100/90 truncate">
                  A warm welcome, rooted in Sidama.
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Dual Calendar Date Display */}
            <div className="hidden md:flex items-center gap-1.5 text-xs text-red-50 tabular-nums whitespace-nowrap">
              <Calendar className="w-3.5 h-3.5 text-white" />
              <span>{formatDisplayDate(todayISO, calendarMode, language)}</span>
            </div>

            <span className="hidden md:inline text-red-400">|</span>

            {/* Calendar Mode Selector */}
            <select
              aria-label="Calendar Format"
              value={calendarMode}
              onChange={(e) => setCalendarMode(e.target.value as 'dual' | 'ethiopian' | 'gregorian')}
              className="px-2.5 py-1.5 text-xs font-medium text-neutral-900 bg-white border border-red-200 rounded-md hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-white cursor-pointer"
            >
              <option value="dual">{t.calendar.dual}</option>
              <option value="ethiopian">{t.calendar.ethiopian}</option>
              <option value="gregorian">{t.calendar.gregorian}</option>
            </select>

            {/* Language Switcher */}
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'am' : 'en')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-800 bg-white hover:bg-red-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <Globe className="w-3.5 h-3.5 text-red-700" />
              <span>{language === 'en' ? 'አማርኛ' : 'English'}</span>
            </button>
          </div>
        </header>

        {/* Viewport Container */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto print-container">
          {children}
        </main>
      </div>
    </div>
  );
};
