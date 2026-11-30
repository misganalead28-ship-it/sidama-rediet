import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  Check,
  ClipboardList,
  Crown,
  MapPin,
  PackageCheck,
  PackageMinus,
  PlusCircle,
  Receipt,
  TrendingUp,
  UserCheck,
  UserPlus,
  UtensilsCrossed,
  Wallet,
  Wine,
  X,
} from 'lucide-react';
import { getItemValuation, useHotel } from '../../context/HotelContext';
import { InventoryCategory } from '../../types/hotel';
import {
  formatDisplayDate,
  formatETB,
  formatMonthLabel,
  getTodayISO,
} from '../../utils/ethiopianCalendar';
import { computePayrollLine } from '../../utils/payrollTax';

const BRAND_LOGO_URL =
  '/assets/aistudio/ChatGPT_Image_Nov_30__2026__08_02_46_AM_68c51c3d.png';

export const ExecutiveDashboard: React.FC = () => {
  const {
    db,
    t,
    language,
    calendarMode,
    permissions,
    setActiveModule,
    setQuickActionModal,
    updateTransactionStatus,
  } = useHotel();

  const [period, setPeriod] = useState<'today' | 'week' | 'month'>('month');
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  const todayISO = getTodayISO();
  const currentMonthKey = todayISO.slice(0, 7);

  const isWithinPeriod = (dateStr: string): boolean => {
    if (period === 'today') return dateStr === todayISO;
    if (period === 'week') {
      const target = new Date(dateStr + 'T00:00:00');
      const now = new Date(todayISO + 'T00:00:00');
      const diffDays = (now.getTime() - target.getTime()) / 86400000;
      return diffDays >= 0 && diffDays <= 7;
    }
    return dateStr.startsWith(currentMonthKey);
  };

  const kpis = useMemo(() => {
    const periodTx = db.transactions.filter(
      (tx) => isWithinPeriod(tx.date) && tx.status !== 'Rejected'
    );
    const totalIncome = periodTx
      .filter((tx) => tx.type === 'income')
      .reduce((s, tx) => s + tx.amount, 0);
    const totalExpense = periodTx
      .filter((tx) => tx.type === 'expense')
      .reduce((s, tx) => s + tx.amount, 0);

    const netProfit = totalIncome - totalExpense;

    const activeStaff = db.employees.filter((e) => e.status === 'Active');
    const payrollLiability = activeStaff.reduce((sum, emp) => {
      const line = computePayrollLine(emp, db.loans, undefined, true);
      return sum + line.grossSalary + line.employerPension;
    }, 0);

    const lowStockItems = db.inventory.filter((item) => item.quantity <= item.minThreshold);

    return {
      totalIncome,
      totalExpense,
      netProfit,
      payrollLiability,
      lowStockItems,
    };
  }, [db.transactions, db.employees, db.loans, db.inventory, period, todayISO]);

  const monthlySeries = useMemo(() => {
    const months: string[] = [];
    const base = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      months.push(`${y}-${m}`);
    }

    return months.map((mKey) => {
      const monthTx = db.transactions.filter(
        (tx) => tx.date.startsWith(mKey) && tx.status !== 'Rejected'
      );
      const income = monthTx
        .filter((tx) => tx.type === 'income')
        .reduce((s, tx) => s + tx.amount, 0);
      const expense = monthTx
        .filter((tx) => tx.type === 'expense')
        .reduce((s, tx) => s + tx.amount, 0);
      return {
        monthKey: mKey,
        label: formatMonthLabel(mKey, calendarMode === 'ethiopian' ? 'ethiopian' : 'gregorian', language),
        income,
        expense,
      };
    });
  }, [db.transactions, calendarMode, language]);

  const maxChartVal = Math.max(
    1,
    ...monthlySeries.flatMap((m) => [m.income, m.expense])
  );

  const expenseBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    db.transactions
      .filter(
        (tx) =>
          tx.type === 'expense' &&
          tx.status !== 'Rejected' &&
          tx.date.startsWith(currentMonthKey)
      )
      .forEach((tx) => {
        map.set(tx.category, (map.get(tx.category) ?? 0) + tx.amount);
      });
    const entries = Array.from(map.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);
    const total = entries.reduce((s, e) => s + e.amount, 0) || 1;
    return entries.map((e) => ({ ...e, pct: Math.round((e.amount / total) * 100) }));
  }, [db.transactions, currentMonthKey]);

  const topConsumed = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; unit: string; value: number }>();
    db.movements
      .filter((m) => m.type === 'stock_out')
      .forEach((m) => {
        const prev = map.get(m.itemId) ?? {
          name: m.itemName,
          qty: 0,
          unit: m.unit,
          value: 0,
        };
        map.set(m.itemId, {
          ...prev,
          qty: prev.qty + m.quantity,
          value: prev.value + m.totalValue,
        });
      });
    const list = Array.from(map.values()).sort((a, b) => b.value - a.value).slice(0, 5);
    const maxVal = Math.max(1, ...list.map((i) => i.value));
    return list.map((item) => ({ ...item, pct: Math.round((item.value / maxVal) * 100) }));
  }, [db.movements]);

  const pendingExpenses = db.transactions.filter(
    (tx) => tx.type === 'expense' && tx.status === 'Pending'
  );

  const categoryValuation = useMemo(() => {
    const defs: Array<{
      key: InventoryCategory;
      en: string;
      am: string;
      barColor: string;
    }> = [
      {
        key: 'food_kitchen',
        en: 'Food & Kitchen',
        am: 'ምግብ ነክ',
        barColor: 'bg-red-700',
      },
      {
        key: 'beverages_bar',
        en: 'Beverages & Bar',
        am: 'መጠጦች',
        barColor: 'bg-red-500',
      },
      {
        key: 'housekeeping',
        en: 'Consumables & Cleaning',
        am: 'አላቂ እና ጽዳት',
        barColor: 'bg-neutral-800',
      },
      {
        key: 'fixed_assets',
        en: 'Fixed Assets',
        am: 'ቋሚ ንብረቶች',
        barColor: 'bg-neutral-400',
      },
    ];

    const rows = defs.map((d) => {
      const items = db.inventory.filter((i) => i.category === d.key);
      const value = items.reduce((s, i) => s + getItemValuation(i, 'wac'), 0);
      const lowCount = items.filter((i) => i.quantity <= i.minThreshold).length;
      return {
        ...d,
        skuCount: items.length,
        value,
        lowCount,
      };
    });

    const grandTotal = rows.reduce((s, r) => s + r.value, 0);
    return {
      grandTotal,
      rows: rows.map((r) => ({
        ...r,
        pct: grandTotal > 0 ? Math.round((r.value / grandTotal) * 100) : 0,
      })),
    };
  }, [db.inventory]);

  const workflowStats = useMemo(() => {
    const pendingReqs = db.requisitions.filter((r) => r.status === 'Pending');
    const barPendingReqs = pendingReqs.filter((r) => r.department === 'Bar').length;
    const issuedReqs = db.requisitions.filter((r) => r.status === 'Issued').length;
    const activeLoans = db.loans.filter((l) => l.status === 'Active').length;
    const barSalesMonth = db.transactions
      .filter(
        (tx) =>
          tx.type === 'income' &&
          tx.category === 'Bar / Beverage Sales' &&
          tx.date.startsWith(currentMonthKey) &&
          tx.status !== 'Rejected'
      )
      .reduce((s, tx) => s + tx.amount, 0);
    const activeStaff = db.employees.filter((e) => e.status === 'Active').length;
    return {
      pendingReqsCount: pendingReqs.length,
      barPendingReqs,
      issuedReqs,
      activeLoans,
      barSalesMonth,
      activeStaff,
    };
  }, [db.requisitions, db.loans, db.transactions, db.employees, currentMonthKey]);

  const triggerQuickAction = (
    mod: 'finance' | 'inventory' | 'payroll',
    action: 'sale' | 'expense' | 'stock_out' | 'loan' | 'requisition'
  ) => {
    setActiveModule(mod);
    setQuickActionModal(action);
  };

  return (
    <div className="space-y-6">
      {/* Property Executive Banner */}
      <div className="bg-white border border-red-200 rounded-xl overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
        <div className="h-1 bg-red-700" />
        <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <img
              src={BRAND_LOGO_URL}
              alt="Sidama Rediet Hotel"
              className="hidden sm:block h-16 w-auto rounded-lg object-contain bg-black p-1 border border-red-200 shrink-0"
            />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-600">
                <span className="font-semibold text-red-700">
                  ሲዳማ ረድኤት ሆቴል · Sidama Rediet Hotel
                </span>
                <span aria-hidden="true" className="text-neutral-300">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-red-600" />
                  {t.hotelLocation}
                </span>
                <span aria-hidden="true" className="text-neutral-300">·</span>
                <span className="inline-flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-neutral-500" />
                  {language === 'am' ? `ባለቤት፡ ${t.hotelOwner}` : `Owner: ${t.hotelOwner} (ቅድስት ዘነበ)`}
                </span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-neutral-950">
                {t.dashboard.title}
              </h1>
              <p className="text-xs sm:text-sm text-neutral-500">
                <span className="italic text-red-700 font-medium">A warm welcome, rooted in Sidama.</span> — {t.dashboard.subtitle}
              </p>
            </div>
          </div>

          {/* Segmented Period Filter */}
          <div className="inline-flex items-center p-1 bg-red-50 border border-red-100 rounded-lg self-start lg:self-center shrink-0">
            {(
              [
                { key: 'today', label: t.dashboard.periodToday },
                { key: 'week', label: t.dashboard.periodWeek },
                { key: 'month', label: t.dashboard.periodMonth },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setPeriod(tab.key)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
                  period === tab.key
                    ? 'bg-red-700 text-white shadow-xs'
                    : 'text-red-900 hover:bg-white/70'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Actions Bar */}
      <div className="bg-white border border-neutral-200/90 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
        <span className="text-xs font-semibold text-neutral-600">
          {t.dashboard.quickActions}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {permissions.canRecordSales && (
            <button
              type="button"
              onClick={() => triggerQuickAction('finance', 'sale')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer shadow-xs"
            >
              <PlusCircle className="w-3.5 h-3.5 text-white" />
              <span>{t.dashboard.recordSale}</span>
            </button>
          )}
          {permissions.canRecordFullExpenses && (
            <button
              type="button"
              onClick={() => triggerQuickAction('finance', 'expense')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-800 bg-white border border-neutral-200 hover:bg-red-50 hover:border-red-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5 text-red-700" />
              <span>{t.dashboard.addExpense}</span>
            </button>
          )}
          {permissions.canRequestStock && (
            <button
              type="button"
              onClick={() => triggerQuickAction('inventory', 'requisition')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-800 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <ClipboardList className="w-3.5 h-3.5 text-red-700" />
              <span>{t.inventory.btnRequestStock}</span>
            </button>
          )}
          {permissions.canManageInventory && (
            <button
              type="button"
              onClick={() => triggerQuickAction('inventory', 'stock_out')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-800 bg-white border border-neutral-200 hover:bg-red-50 hover:border-red-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <PackageMinus className="w-3.5 h-3.5 text-red-700" />
              <span>{t.dashboard.issueStock}</span>
            </button>
          )}
          {permissions.canRunPayroll && (
            <button
              type="button"
              onClick={() => triggerQuickAction('payroll', 'loan')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-800 bg-white border border-neutral-200 hover:bg-red-50 hover:border-red-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5 text-red-700" />
              <span>{t.dashboard.staffAdvance}</span>
            </button>
          )}
        </div>
      </div>

      {/* 5 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300/80 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">{t.dashboard.kpiIncome}</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-xl font-bold text-slate-900 font-mono tabular-nums">
            {formatETB(kpis.totalIncome, false)}
          </div>
          <div className="mt-1 text-xs text-emerald-700 font-medium">
            {period === 'today'
              ? t.dashboard.periodToday
              : period === 'week'
              ? t.dashboard.periodWeek
              : t.dashboard.periodMonth}
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-rose-300/80 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">{t.dashboard.kpiExpense}</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center">
              <ArrowDownRight className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-xl font-bold text-slate-900 font-mono tabular-nums">
            {formatETB(kpis.totalExpense, false)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {pendingExpenses.length} pending approval
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-teal-300/80 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">{t.dashboard.kpiNetProfit}</span>
            <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div
            className={`mt-3 text-xl font-bold font-mono tabular-nums ${
              kpis.netProfit >= 0 ? 'text-emerald-800' : 'text-rose-700'
            }`}
          >
            {kpis.netProfit >= 0 ? '+' : ''}
            {formatETB(kpis.netProfit, false)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {kpis.totalIncome > 0
              ? `${Math.round((kpis.netProfit / kpis.totalIncome) * 100)}% operating margin`
              : 'No revenue logged in period'}
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">{t.dashboard.kpiPayrollLiability}</span>
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-xl font-bold text-slate-900 font-mono tabular-nums">
            {formatETB(kpis.payrollLiability, false)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {db.employees.filter((e) => e.status === 'Active').length} active staff · incl. 11% pension
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-amber-300/80 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">{t.dashboard.kpiLowStock}</span>
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                kpis.lowStockItems.length > 0
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div
            className={`mt-3 text-xl font-bold font-mono tabular-nums ${
              kpis.lowStockItems.length > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {kpis.lowStockItems.length} SKUs
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {kpis.lowStockItems.length > 0 ? 'Below minimum threshold' : 'All stock healthy'}
          </div>
        </div>
      </div>

      {/* Connected Department Workflow + Category Stock Valuation */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* 5-Role Connected Operational Workflow */}
        <div className="xl:col-span-2 bg-white border border-slate-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {t.dashboard.workflowTitle}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">{t.dashboard.workflowSubtitle}</p>
            </div>
            <span className="text-xs font-mono tabular-nums text-red-700 font-semibold">
              {workflowStats.pendingReqsCount} Pending Reqs · {pendingExpenses.length} Pending Vouchers
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {/* Step 1: Bar Man */}
            <button
              type="button"
              onClick={() => triggerQuickAction('inventory', 'requisition')}
              className="text-left p-3.5 rounded-lg border border-neutral-200 bg-neutral-50/70 hover:border-red-300 hover:bg-red-50/40 transition-colors cursor-pointer flex flex-col justify-between gap-2"
            >
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-red-700">
                  <span className="inline-flex items-center gap-1">
                    <Wine className="w-3.5 h-3.5" />
                    1. Bar Man
                  </span>
                  <ArrowRight className="w-3 h-3 text-neutral-400" />
                </div>
                <div className="text-xs font-semibold text-neutral-900 mt-1">
                  {language === 'am' ? 'ባር ማን' : 'Requisition & Bar Sales'}
                </div>
                <p className="text-[11px] text-neutral-500 mt-0.5 leading-snug">
                  {language === 'am'
                    ? 'መጠጥ ይጠይቃል፣ የባር ሽያጭ ይመዘግባል'
                    : 'Requests bar stock & logs beverage sales'}
                </p>
              </div>
              <div className="pt-2 border-t border-neutral-200/80 text-[11px] font-mono tabular-nums text-neutral-700">
                <div>{workflowStats.barPendingReqs} pending reqs</div>
                <div className="text-emerald-700 font-semibold">
                  {formatETB(workflowStats.barSalesMonth, false)}
                </div>
              </div>
            </button>

            {/* Step 2: Store Keeper */}
            <button
              type="button"
              onClick={() => setActiveModule('inventory')}
              className="text-left p-3.5 rounded-lg border border-neutral-200 bg-neutral-50/70 hover:border-red-300 hover:bg-red-50/40 transition-colors cursor-pointer flex flex-col justify-between gap-2"
            >
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-red-700">
                  <span className="inline-flex items-center gap-1">
                    <PackageCheck className="w-3.5 h-3.5" />
                    2. Store Keeper
                  </span>
                  <ArrowRight className="w-3 h-3 text-neutral-400" />
                </div>
                <div className="text-xs font-semibold text-neutral-900 mt-1">
                  {language === 'am' ? 'የግምጃ ቤት ኃላፊ' : 'Issue & Stock-In'}
                </div>
                <p className="text-[11px] text-neutral-500 mt-0.5 leading-snug">
                  {language === 'am'
                    ? 'የተጠየቀ እቃ ያወጣል፣ ግዢ ወደ ፋይናንስ ይልካል'
                    : 'Fulfills requisitions & posts Stock-In invoices'}
                </p>
              </div>
              <div className="pt-2 border-t border-neutral-200/80 text-[11px] font-mono tabular-nums text-neutral-700">
                <div className={workflowStats.pendingReqsCount > 0 ? 'text-red-700 font-semibold' : ''}>
                  {workflowStats.pendingReqsCount} to issue
                </div>
                <div>{workflowStats.issuedReqs} issued total</div>
              </div>
            </button>

            {/* Step 3: Finance */}
            <button
              type="button"
              onClick={() => setActiveModule('finance')}
              className="text-left p-3.5 rounded-lg border border-neutral-200 bg-neutral-50/70 hover:border-red-300 hover:bg-red-50/40 transition-colors cursor-pointer flex flex-col justify-between gap-2"
            >
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-red-700">
                  <span className="inline-flex items-center gap-1">
                    <Receipt className="w-3.5 h-3.5" />
                    3. Finance
                  </span>
                  <ArrowRight className="w-3 h-3 text-neutral-400" />
                </div>
                <div className="text-xs font-semibold text-neutral-900 mt-1">
                  {language === 'am' ? 'ፋይናንስ' : 'Ledgers & Payroll'}
                </div>
                <p className="text-[11px] text-neutral-500 mt-0.5 leading-snug">
                  {language === 'am'
                    ? 'ደረሰኝ ያጸድቃል፣ ደሞዝና ብድር ይከፍላል'
                    : 'Reconciles invoices, payroll & P&L'}
                </p>
              </div>
              <div className="pt-2 border-t border-neutral-200/80 text-[11px] font-mono tabular-nums text-neutral-700">
                <div>{pendingExpenses.length} vouchers pending</div>
                <div>{workflowStats.activeLoans} active loans</div>
              </div>
            </button>

            {/* Step 4: Manager */}
            <button
              type="button"
              onClick={() => setActiveModule('payroll')}
              className="text-left p-3.5 rounded-lg border border-neutral-200 bg-neutral-50/70 hover:border-red-300 hover:bg-red-50/40 transition-colors cursor-pointer flex flex-col justify-between gap-2"
            >
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-neutral-800">
                  <span className="inline-flex items-center gap-1">
                    <UtensilsCrossed className="w-3.5 h-3.5 text-red-700" />
                    4. Manager
                  </span>
                  <ArrowRight className="w-3 h-3 text-neutral-400" />
                </div>
                <div className="text-xs font-semibold text-neutral-900 mt-1">
                  {language === 'am' ? 'ሥራ አስኪያጅ' : 'Operations Control'}
                </div>
                <p className="text-[11px] text-neutral-500 mt-0.5 leading-snug">
                  {language === 'am'
                    ? 'ሰራተኛ፣ ክምችት እና ወጪዎችን ይቆጣጠራል'
                    : 'Oversees staff, stock & expense approvals'}
                </p>
              </div>
              <div className="pt-2 border-t border-neutral-200/80 text-[11px] font-mono tabular-nums text-neutral-700">
                <div>{workflowStats.activeStaff} active staff</div>
                <div>{kpis.lowStockItems.length} low-stock SKUs</div>
              </div>
            </button>

            {/* Step 5: Owner */}
            <button
              type="button"
              onClick={() =>
                setActiveModule(permissions.modules.includes('audit') ? 'audit' : 'dashboard')
              }
              className="text-left p-3.5 rounded-lg border border-red-900 bg-red-800 hover:bg-red-900 text-white transition-colors cursor-pointer flex flex-col justify-between gap-2"
            >
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-red-100">
                  <span className="inline-flex items-center gap-1">
                    <Crown className="w-3.5 h-3.5 text-white" />
                    5. Owner
                  </span>
                </div>
                <div className="text-xs font-semibold text-white mt-1">
                  {language === 'am' ? 'ቅድስት ዘነበ (ባለቤት)' : 'Kidist Zenebe'}
                </div>
                <p className="text-[11px] text-red-100/85 mt-0.5 leading-snug">
                  {language === 'am'
                    ? 'አጠቃላይ ቁጥጥር፣ ኦዲት እና የስርዓት ባለቤትነት'
                    : 'Full P&L, RBAC governance & audit oversight'}
                </p>
              </div>
              <div className="pt-2 border-t border-red-700 text-[11px] font-mono tabular-nums text-white">
                <div className="font-semibold">
                  {kpis.netProfit >= 0 ? '+' : ''}
                  {formatETB(kpis.netProfit, false)}
                </div>
                <div className="text-red-100">{db.auditLogs.length} audit logs</div>
              </div>
            </button>
          </div>
        </div>

        {/* Category Stock Valuation Breakdown (ETB) */}
        <div className="bg-white border border-neutral-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-base font-semibold text-neutral-900 flex items-center gap-1.5">
                  <Boxes className="w-4 h-4 text-red-700" />
                  <span>
                    {language === 'am'
                      ? 'የእስቶኮች ጠቅላላ ዋጋ በየካታጎሪው'
                      : 'Stock Valuation by Category'}
                  </span>
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {language === 'am'
                    ? 'በእያንዳንዱ ምድብ ያለ የክምችት ዋጋ (ETB)'
                    : 'Real-time WAC inventory value per category'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule('inventory')}
                className="text-xs font-semibold text-red-700 hover:underline whitespace-nowrap cursor-pointer"
              >
                {language === 'am' ? 'ዝርዝር እይ' : 'Open Stock'}
              </button>
            </div>

            <div className="mb-4 p-3 rounded-lg bg-red-50/80 border border-red-200 flex items-center justify-between">
              <span className="text-xs font-medium text-red-900">
                {t.inventory.totalValuation}
              </span>
              <span className="text-base font-bold font-mono tabular-nums text-red-800">
                {formatETB(categoryValuation.grandTotal, false)}
              </span>
            </div>

            <div className="space-y-3">
              {categoryValuation.rows.map((cat) => (
                <div key={cat.key}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700 truncate pr-2">
                      {language === 'am' ? cat.am : cat.en}{' '}
                      <span className="text-slate-400 font-normal">({cat.skuCount})</span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                      {formatETB(cat.value, false)}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${cat.pct > 0 ? Math.max(2, cat.pct) : 0}%` }}
                      className={`h-full ${cat.barColor} rounded-full`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly Income vs Expense Trend */}
        <div className="lg:col-span-2 bg-white border border-slate-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {t.dashboard.incomeVsExpense}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">6-Month Financial Performance (ETB)</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-neutral-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-red-700 inline-block" />
                Income
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-neutral-400 inline-block" />
                Expense
              </span>
            </div>
          </div>

          <div className="relative h-64 pt-4">
            {/* Subtle Horizontal Gridlines */}
            <div className="absolute inset-x-0 top-4 bottom-8 flex flex-col justify-between pointer-events-none">
              <div className="border-t border-dashed border-neutral-200/80 w-full" />
              <div className="border-t border-dashed border-neutral-200/80 w-full" />
              <div className="border-t border-dashed border-neutral-200/80 w-full" />
              <div className="border-t border-neutral-200 w-full" />
            </div>

            <div className="relative grid grid-cols-6 gap-4 h-52 items-end pb-2">
              {monthlySeries.map((m) => {
                const incPct = Math.max(4, Math.round((m.income / maxChartVal) * 100));
                const expPct = Math.max(4, Math.round((m.expense / maxChartVal) * 100));
                const isHovered = hoveredMonth === m.monthKey;

                return (
                  <div
                    key={m.monthKey}
                    onMouseEnter={() => setHoveredMonth(m.monthKey)}
                    onMouseLeave={() => setHoveredMonth(null)}
                    className="relative flex flex-col items-center justify-end h-full group cursor-pointer"
                  >
                    {isHovered && (
                      <div className="absolute -top-2 z-10 bg-red-950 border border-red-800 text-white text-[11px] rounded-lg px-3 py-2 shadow-xl whitespace-nowrap pointer-events-none tabular-nums">
                        <div className="font-semibold text-white mb-0.5">{m.label}</div>
                        <div className="text-red-200">In: {formatETB(m.income, false)}</div>
                        <div className="text-neutral-300">Out: {formatETB(m.expense, false)}</div>
                      </div>
                    )}
                    <div className="w-full flex items-end justify-center gap-1.5 h-full px-1">
                      <div
                        style={{ height: `${incPct}%` }}
                        className="w-1/2 max-w-[26px] bg-gradient-to-t from-red-800 to-red-600 group-hover:from-red-700 group-hover:to-red-500 rounded-t-md transition-all duration-150"
                      />
                      <div
                        style={{ height: `${expPct}%` }}
                        className="w-1/2 max-w-[26px] bg-gradient-to-t from-neutral-500 to-neutral-300 group-hover:from-neutral-600 group-hover:to-neutral-400 rounded-t-md transition-all duration-150"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-6 gap-4 mt-2 text-center">
              {monthlySeries.map((m) => (
                <div key={m.monthKey} className="text-[11px] font-medium text-neutral-600 truncate">
                  {m.label}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Expense Breakdown by Category */}
        <div className="bg-white border border-neutral-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <h2 className="text-base font-semibold text-neutral-900 mb-4">
            {t.dashboard.expenseBreakdown}
          </h2>
          {expenseBreakdown.length === 0 ? (
            <p className="text-sm text-neutral-500 py-8 text-center">{t.common.noData}</p>
          ) : (
            <div className="space-y-4">
              {expenseBreakdown.map((item) => (
                <div key={item.category}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-neutral-700 truncate pr-2">
                      {item.category}
                    </span>
                    <span className="font-mono tabular-nums text-neutral-900 shrink-0">
                      {formatETB(item.amount, false)} ({item.pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-red-50 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${item.pct}%` }}
                      className="h-full bg-red-700 rounded-full"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Top Consumed Inventory Items */}
        <div className="bg-white border border-neutral-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-neutral-900">
              {t.dashboard.topConsumedItems}
            </h2>
            <button
              type="button"
              onClick={() => setActiveModule('inventory')}
              className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
            >
              View Stock
            </button>
          </div>
          {topConsumed.length === 0 ? (
            <p className="text-sm text-neutral-500 py-8 text-center">{t.common.noData}</p>
          ) : (
            <div className="space-y-3.5">
              {topConsumed.map((item) => (
                <div key={item.name}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-slate-800 truncate pr-2">{item.name}</span>
                    <span className="font-mono tabular-nums text-slate-600 shrink-0">
                      {item.qty} {item.unit} · {formatETB(item.value, false)}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-red-50 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${item.pct}%` }}
                      className="h-full bg-red-600 rounded-full"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Low-Stock Watchlist */}
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              {t.dashboard.lowStockWatchlist}
            </h2>
            <span className="text-xs font-mono tabular-nums text-amber-700 font-semibold">
              {kpis.lowStockItems.length} Alerts
            </span>
          </div>
          {kpis.lowStockItems.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              All inventory items are above minimum thresholds.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {kpis.lowStockItems.slice(0, 5).map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {item.name}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {item.amharicName} · Min {item.minThreshold}
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div className="text-sm font-semibold text-rose-700">
                      {item.quantity} {item.unit}
                    </div>
                    <div className="text-[11px] text-amber-700">Reorder</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pending Expense Approvals */}
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              {t.dashboard.pendingApprovals}
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {pendingExpenses.length} Pending
            </span>
          </div>
          {pendingExpenses.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              All expense vouchers have been reviewed.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingExpenses.map((tx) => (
                <div key={tx.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {tx.description}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {formatDisplayDate(tx.date, calendarMode, language)} · Ref {tx.referenceNo}
                    </div>
                    <div className="text-xs font-mono font-semibold text-slate-800 mt-1 tabular-nums">
                      {formatETB(tx.amount)}
                    </div>
                  </div>
                  {permissions.canApproveExpenses && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateTransactionStatus(tx.id, 'Approved')}
                        title={t.common.approve}
                        className="p-1.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateTransactionStatus(tx.id, 'Rejected')}
                        title={t.common.reject}
                        className="p-1.5 text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
