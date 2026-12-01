import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Package,
  QrCode,
  Wallet,
  X,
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
  const { db, t, language, calendarMode } = useHotel();
  const [lowStockModalOpen, setLowStockModalOpen] = useState(false);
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
        <div className="h-1 bg-amber-500" />
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src={BRAND_LOGO_URL}
              alt="Sidama Rediet Hotel"
              referrerPolicy="no-referrer"
              className="hidden sm:block h-14 w-auto rounded-lg object-contain bg-slate-900 p-1 border border-amber-500/40 shrink-0"
            />
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-950">
                {t.dashboard.title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                ሲዳማ ረድኤት ሆቴል · Sidama Rediet Hotel · {formatDisplayDate(todayISO, calendarMode, language)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 transition-colors cursor-pointer shrink-0 shadow-xs"
            >
              <QrCode className="w-4 h-4 shrink-0" />
              <span>{language === 'am' ? 'ዲጂታል QR ሜኑ' : 'Digital QR Menu'}</span>
            </button>
            <button
              type="button"
              onClick={() => setLowStockModalOpen(true)}
              className={`inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl text-sm font-bold transition-colors cursor-pointer shrink-0 shadow-xs ${
                todayStats.lowStockItems.length > 0
                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
            >
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
              <span>{t.dashboard.openLowStock}</span>
              <span className="font-mono tabular-nums text-xs opacity-90">
                ({todayStats.lowStockItems.length})
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 3 Core Financial KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {t.dashboard.kpiIncome}
            </span>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <ArrowUpRight className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-950 font-mono tabular-nums">
            {formatETB(todayStats.todayIncome, false)}
          </div>
          <div className="mt-1.5 text-xs text-emerald-700 font-semibold">ETB</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {t.dashboard.kpiExpense}
            </span>
            <div className="w-10 h-10 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center">
              <ArrowDownRight className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 text-3xl font-bold text-slate-950 font-mono tabular-nums">
            {formatETB(todayStats.todayExpense, false)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 font-semibold">ETB</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {t.dashboard.kpiNetProfit}
            </span>
            <div className="w-10 h-10 rounded-lg bg-slate-900 text-amber-400 flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </div>
          </div>
          <div
            className={`mt-4 text-3xl font-bold font-mono tabular-nums ${
              todayStats.netBalance >= 0 ? 'text-emerald-800' : 'text-rose-700'
            }`}
          >
            {todayStats.netBalance >= 0 ? '+' : ''}
            {formatETB(todayStats.netBalance, false)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 font-semibold">ETB</div>
        </div>
      </div>

      {/* Low Stock On-Demand Modal */}
      {lowStockModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-900 text-white">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                <h2 className="text-base font-bold">
                  {t.dashboard.lowStockWatchlist}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setLowStockModalOpen(false)}
                className="p-1.5 text-slate-300 hover:text-white rounded-lg cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto divide-y divide-slate-100">
              {todayStats.lowStockItems.length === 0 ? (
                <div className="py-12 px-6 text-center space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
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
                    className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-rose-50/40"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Package className="w-4 h-4 text-rose-600 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-950 truncate">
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

            <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setLowStockModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                {language === 'am' ? 'ዝጋ' : 'Close'}
              </button>
            </div>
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
