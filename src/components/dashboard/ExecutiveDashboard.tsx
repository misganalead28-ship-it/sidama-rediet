import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Package,
  QrCode,
  Wallet,
} from 'lucide-react';
import { useHotel } from '../../context/HotelContext';
import { formatDisplayDate, formatETB, getTodayISO } from '../../utils/ethiopianCalendar';
import { QrMenuModal } from '../menu/PublicQrMenu';

const BRAND_LOGO_URL =
  '/assets/aistudio/Sidama_Rediet__Culinary_Heritage_Emblem_a04ee9a4.png';

interface ExecutiveDashboardProps {
  onOpenPublicMenu?: () => void;
}

export const ExecutiveDashboard: React.FC<ExecutiveDashboardProps> = ({ onOpenPublicMenu }) => {
  const { db, t, language, calendarMode, registerHeaderTasks, activeTaskId, setActiveTaskId } =
    useHotel();
  const [qrModalOpen, setQrModalOpen] = useState(false);

  const todayISO = getTodayISO();

  const todayStats = useMemo(() => {
    const todayTx = db.transactions.filter(
      (tx) => tx.date === todayISO && tx.status !== 'Rejected'
    );
    const todayIncome = todayTx
      .filter((tx) => tx.type === 'income')
      .reduce((s, tx) => s + tx.amount, 0);
    const todayExpense = todayTx
      .filter((tx) => tx.type === 'expense')
      .reduce((s, tx) => s + tx.amount, 0);
    const netBalance = todayIncome - todayExpense;
    const lowStockItems = db.inventory.filter(
      (item) => item.quantity <= item.minThreshold
    );

    return {
      todayIncome,
      todayExpense,
      netBalance,
      lowStockItems,
    };
  }, [db.transactions, db.inventory, todayISO]);

  useEffect(() => {
    registerHeaderTasks(
      'dashboard',
      [
        {
          id: 'summary',
          label: language === 'am' ? 'የዕለቱ ማጠቃለያ' : 'Daily Summary',
        },
        {
          id: 'low_stock',
          label: language === 'am' ? 'ዝቅተኛ ስቶክ' : 'Low Stock Watchlist',
          badge: todayStats.lowStockItems.length > 0 ? todayStats.lowStockItems.length : undefined,
        },
        {
          id: 'qr_menu',
          label: language === 'am' ? 'ዲጂታል QR ሜኑ' : 'Digital QR Menu',
        },
      ],
      'summary'
    );
  }, [registerHeaderTasks, language, todayStats.lowStockItems.length]);

  const currentTask = activeTaskId || 'summary';

  return (
    <div className="space-y-6">
      {currentTask === 'summary' && (
        <>
          <div className="bg-white border border-amber-200 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
            <div className="flex items-center gap-4">
              <img
                src={BRAND_LOGO_URL}
                alt="Sidama Rediet Hotel"
                referrerPolicy="no-referrer"
                className="hidden sm:block h-14 w-auto rounded-xl object-contain bg-amber-50 p-1.5 border border-amber-200 shrink-0"
              />
              <div>
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
                  {t.dashboard.title}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  ሲዳማ ረድኤት ሆቴል · Sidama Rediet Hotel · {formatDisplayDate(todayISO, calendarMode, language)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setQrModalOpen(true)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-[#D97706] hover:bg-amber-700 text-white transition-colors cursor-pointer shrink-0 shadow-xs"
              >
                <QrCode className="w-4 h-4 shrink-0" />
                <span>{language === 'am' ? 'ዲጂታል QR ሜኑ ክፈት' : 'Open QR Menu'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTaskId('low_stock')}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition-colors cursor-pointer shrink-0 ${
                  todayStats.lowStockItems.length > 0
                    ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-800'
                    : 'bg-[#ECFDF5] hover:bg-emerald-100 border-emerald-200 text-[#2E5A3D]'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{t.dashboard.openLowStock}</span>
                <span className="font-mono tabular-nums text-xs">
                  ({todayStats.lowStockItems.length})
                </span>
              </button>
            </div>
          </div>

          {/* 3 Core Financial KPIs */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="bg-white border border-emerald-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">
                  {t.dashboard.kpiIncome}
                </span>
                <div className="w-10 h-10 rounded-lg bg-[#ECFDF5] text-[#4D7C5B] flex items-center justify-center">
                  <ArrowUpRight className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-4 text-3xl font-bold text-slate-900 font-mono tabular-nums">
                {formatETB(todayStats.todayIncome, false)}
              </div>
              <div className="mt-1.5 text-xs text-[#2E5A3D] font-semibold">ETB</div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">
                  {t.dashboard.kpiExpense}
                </span>
                <div className="w-10 h-10 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center">
                  <ArrowDownRight className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-4 text-3xl font-bold text-slate-900 font-mono tabular-nums">
                {formatETB(todayStats.todayExpense, false)}
              </div>
              <div className="mt-1.5 text-xs text-slate-500 font-semibold">ETB</div>
            </div>

            <div className="bg-white border border-amber-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">
                  {t.dashboard.kpiNetProfit}
                </span>
                <div className="w-10 h-10 rounded-lg bg-amber-100 text-[#D97706] flex items-center justify-center">
                  <Wallet className="w-5 h-5" />
                </div>
              </div>
              <div
                className={`mt-4 text-3xl font-bold font-mono tabular-nums ${
                  todayStats.netBalance >= 0 ? 'text-[#2E5A3D]' : 'text-rose-700'
                }`}
              >
                {todayStats.netBalance >= 0 ? '+' : ''}
                {formatETB(todayStats.netBalance, false)}
              </div>
              <div className="mt-1.5 text-xs text-[#D97706] font-semibold">ETB</div>
            </div>
          </div>
        </>
      )}

      {currentTask === 'low_stock' && (
        <div className="bg-white border border-amber-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="px-6 py-4 border-b border-amber-100 bg-amber-50/70 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0" />
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {t.dashboard.lowStockWatchlist}
                </h2>
                <p className="text-xs text-slate-600 tabular-nums">
                  {todayStats.lowStockItems.length}{' '}
                  {language === 'am' ? 'ዝቅተኛ ስቶክ ያላቸው እቃዎች' : 'items at or below threshold'}
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {todayStats.lowStockItems.length === 0 ? (
              <div className="py-12 px-6 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-[#4D7C5B] mx-auto" />
                <p className="text-sm font-medium text-slate-700">
                  {language === 'am'
                    ? 'ሁሉም የስቶር እቃዎች በቂ ክምችት አላቸው።'
                    : 'All store inventory items are above minimum thresholds.'}
                </p>
              </div>
            ) : (
              todayStats.lowStockItems.map((item) => (
                <div
                  key={item.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-amber-50/40"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Package className="w-4 h-4 text-[#D97706] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {language === 'am' ? item.amharicName || item.name : item.name}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {item.sku} · Min {item.minThreshold} {item.unit}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div className="text-sm font-bold text-rose-700">
                      {item.quantity} {item.unit}
                    </div>
                    <div className="text-[11px] font-semibold text-rose-600">
                      {language === 'am' ? 'ዝቅተኛ ስቶክ' : 'Low Stock'}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {currentTask === 'qr_menu' && (
        <div className="bg-white border border-amber-200 rounded-xl p-6 sm:p-8 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <img
              src={BRAND_LOGO_URL}
              alt="Sidama Rediet Hotel"
              referrerPolicy="no-referrer"
              className="h-16 w-16 rounded-xl object-contain bg-amber-50 p-1.5 border border-amber-200 shrink-0"
            />
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-slate-900">
                {language === 'am'
                  ? 'የሲዳማ ረድኤት ሆቴል ዲጂታል QR ሜኑ'
                  : 'Sidama Rediet Hotel — Digital QR Menu'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 max-w-xl">
                {language === 'am'
                  ? 'ለእንግዶች በጠረጴዛ ላይ የሚቀመጥ ዲጂታል QR ኮድ እና ሙሉ የምግብ፣ የመጠጥ እና የጀበና ቡና ዝርዝር (ETB)።'
                  : 'Share or print the table QR code and preview the live guest menu in ETB (Fasting, Non-Fasting, Butchery, Bar Beverages & Jebena Buna Only).'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-bold bg-[#D97706] hover:bg-amber-700 text-white cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              <span>{language === 'am' ? 'QR ኮድ አሳይ / አትም' : 'View & Print QR Code'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (onOpenPublicMenu) {
                  onOpenPublicMenu();
                } else if (typeof window !== 'undefined') {
                  window.history.pushState({}, '', '/menu');
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }
              }}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-bold bg-[#ECFDF5] hover:bg-emerald-100 border border-emerald-200 text-[#2E5A3D] cursor-pointer"
            >
              <span>{language === 'am' ? 'የእንግዳ ሜኑ ክፈት' : 'Open Public Menu'}</span>
            </button>
          </div>
        </div>
      )}

      <QrMenuModal
        isOpen={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        language={language}
        onOpenPublicMenu={() => {
          if (onOpenPublicMenu) {
            onOpenPublicMenu();
          } else if (typeof window !== 'undefined') {
            window.history.pushState({}, '', '/menu');
            window.dispatchEvent(new PopStateEvent('popstate'));
          }
        }}
      />
    </div>
  );
};
