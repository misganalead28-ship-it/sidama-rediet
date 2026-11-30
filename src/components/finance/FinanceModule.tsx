import React, { useEffect, useMemo, useState } from 'react';
import { Check, Plus, Receipt, Search, Trash2, X } from 'lucide-react';
import { useHotel } from '../../context/HotelContext';
import {
  ExpenseCategory,
  IncomeCategory,
  PaymentMethod,
} from '../../types/hotel';
import { formatDisplayDate, formatETB, getTodayISO } from '../../utils/ethiopianCalendar';
import { exportToCSV } from '../../utils/exportUtils';
import { PrintHeader } from '../common/PrintHeader';
import { TableExportBar } from '../common/TableExportBar';

type FinanceTab = 'income' | 'expense' | 'pl';
type DateRangeMode = 'today' | 'week' | 'month' | 'custom';

const INCOME_CATEGORIES: IncomeCategory[] = [
  'Restaurant / Food Sales',
  'Bar / Beverage Sales',
  'Catering',
  'Takeaway & Delivery',
];

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Raw Material Purchases',
  'Utilities (Electric, Water, Wi-Fi)',
  'Maintenance & Repairs',
  'Marketing',
  'Taxes & Licenses',
  'Petty Cash',
  'Payroll & Benefits',
];

const PAYMENT_METHODS: PaymentMethod[] = [
  'Cash',
  'Telebirr',
  'CBE Birr',
  'Bank Transfer',
  'POS',
];

export const FinanceModule: React.FC = () => {
  const {
    db,
    t,
    language,
    calendarMode,
    permissions,
    quickActionModal,
    setQuickActionModal,
    addTransaction,
    updateTransactionStatus,
    deleteTransaction,
  } = useHotel();

  const [activeTab, setActiveTab] = useState<FinanceTab>('income');
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentMethod>('all');

  // P&L Date Range
  const todayISO = getTodayISO();
  const [rangeMode, setRangeMode] = useState<DateRangeMode>('month');
  const [customStart, setCustomStart] = useState(todayISO.slice(0, 7) + '-01');
  const [customEnd, setCustomEnd] = useState(todayISO);

  // Modal state
  const [modalType, setModalType] = useState<'income' | 'expense' | null>(null);
  const [txDate, setTxDate] = useState(todayISO);
  const [txIncomeCat, setTxIncomeCat] = useState<IncomeCategory>(
    permissions.canRecordBarSalesOnly ? 'Bar / Beverage Sales' : 'Restaurant / Food Sales'
  );
  const [txExpenseCat, setTxExpenseCat] = useState<ExpenseCategory>(
    permissions.canRecordFullExpenses ? 'Raw Material Purchases' : 'Petty Cash'
  );
  const [txAmount, setTxAmount] = useState('');
  const [txMethod, setTxMethod] = useState<PaymentMethod>('Telebirr');
  const [txRef, setTxRef] = useState('');
  const [txDesc, setTxDesc] = useState('');

  useEffect(() => {
    if (quickActionModal === 'sale') {
      setActiveTab('income');
      setTxIncomeCat(
        permissions.canRecordBarSalesOnly ? 'Bar / Beverage Sales' : 'Restaurant / Food Sales'
      );
      setModalType('income');
      setQuickActionModal(null);
    } else if (quickActionModal === 'expense') {
      setActiveTab('expense');
      setTxExpenseCat(permissions.canRecordFullExpenses ? 'Raw Material Purchases' : 'Petty Cash');
      setModalType('expense');
      setQuickActionModal(null);
    }
  }, [
    quickActionModal,
    setQuickActionModal,
    permissions.canRecordFullExpenses,
    permissions.canRecordBarSalesOnly,
  ]);

  const inDateRange = (dateStr: string): boolean => {
    if (rangeMode === 'today') return dateStr === todayISO;
    if (rangeMode === 'week') {
      const target = new Date(dateStr + 'T00:00:00');
      const now = new Date(todayISO + 'T00:00:00');
      const diff = (now.getTime() - target.getTime()) / 86400000;
      return diff >= 0 && diff <= 7;
    }
    if (rangeMode === 'month') {
      return dateStr.startsWith(todayISO.slice(0, 7));
    }
    return dateStr >= customStart && dateStr <= customEnd;
  };

  const filteredIncome = useMemo(() => {
    return db.transactions
      .filter((tx) => tx.type === 'income')
      .filter((tx) => (paymentFilter === 'all' ? true : tx.paymentMethod === paymentFilter))
      .filter((tx) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          tx.description.toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q) ||
          tx.referenceNo.toLowerCase().includes(q)
        );
      });
  }, [db.transactions, paymentFilter, searchQuery]);

  const filteredExpenses = useMemo(() => {
    return db.transactions
      .filter((tx) => tx.type === 'expense')
      .filter((tx) => (paymentFilter === 'all' ? true : tx.paymentMethod === paymentFilter))
      .filter((tx) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          tx.description.toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q) ||
          tx.referenceNo.toLowerCase().includes(q)
        );
      });
  }, [db.transactions, paymentFilter, searchQuery]);

  // P&L Calculation
  const plData = useMemo(() => {
    const periodTx = db.transactions.filter(
      (tx) => inDateRange(tx.date) && tx.status !== 'Rejected'
    );

    const revenueByStream = INCOME_CATEGORIES.map((cat) => ({
      category: cat,
      amount: periodTx
        .filter((tx) => tx.type === 'income' && tx.category === cat)
        .reduce((s, tx) => s + tx.amount, 0),
    }));
    const grossRevenue = revenueByStream.reduce((s, r) => s + r.amount, 0);

    // COGS: Raw Material Purchases + Inventory Wastage Loss in same period
    const rawMaterials = periodTx
      .filter((tx) => tx.type === 'expense' && tx.category === 'Raw Material Purchases')
      .reduce((s, tx) => s + tx.amount, 0);
    const wastageLoss = db.movements
      .filter((m) => m.type === 'wastage' && inDateRange(m.date))
      .reduce((s, m) => s + m.totalValue, 0);
    const totalCOGS = rawMaterials + wastageLoss;
    const grossProfit = grossRevenue - totalCOGS;

    const opexCategories: ExpenseCategory[] = [
      'Utilities (Electric, Water, Wi-Fi)',
      'Maintenance & Repairs',
      'Marketing',
      'Taxes & Licenses',
      'Petty Cash',
    ];
    const opexBreakdown = opexCategories.map((cat) => ({
      category: cat,
      amount: periodTx
        .filter((tx) => tx.type === 'expense' && tx.category === cat)
        .reduce((s, tx) => s + tx.amount, 0),
    }));
    const totalOpex = opexBreakdown.reduce((s, o) => s + o.amount, 0);

    const payrollCost = periodTx
      .filter((tx) => tx.type === 'expense' && tx.category === 'Payroll & Benefits')
      .reduce((s, tx) => s + tx.amount, 0);

    const netProfit = grossProfit - totalOpex - payrollCost;

    return {
      revenueByStream,
      grossRevenue,
      rawMaterials,
      wastageLoss,
      totalCOGS,
      grossProfit,
      opexBreakdown,
      totalOpex,
      payrollCost,
      netProfit,
    };
  }, [db.transactions, db.movements, rangeMode, customStart, customEnd, todayISO]);

  const handleOpenModal = (type: 'income' | 'expense') => {
    setTxDate(todayISO);
    setTxAmount('');
    setTxRef('');
    setTxDesc('');
    setTxIncomeCat(
      permissions.canRecordBarSalesOnly ? 'Bar / Beverage Sales' : 'Restaurant / Food Sales'
    );
    setTxExpenseCat(permissions.canRecordFullExpenses ? 'Raw Material Purchases' : 'Petty Cash');
    setTxMethod(type === 'income' ? 'Telebirr' : 'Cash');
    setModalType(type);
  };

  const handleTxSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Number(txAmount);
    if (amountNum <= 0 || !txDesc.trim()) return;

    addTransaction({
      date: txDate,
      type: modalType!,
      category: modalType === 'income' ? txIncomeCat : txExpenseCat,
      description: txDesc.trim(),
      amount: amountNum,
      paymentMethod: txMethod,
      referenceNo: txRef.trim() || `REF-${Date.now().toString().slice(-5)}`,
    });
    setModalType(null);
  };

  const handleExportCsv = () => {
    if (activeTab === 'income') {
      exportToCSV(
        'sidama-rediet-income-ledger',
        ['Date', 'Category', 'Description', 'Payment Method', 'Reference No', 'Amount (ETB)', 'Recorded By'],
        filteredIncome.map((tx) => [
          tx.date,
          tx.category,
          tx.description,
          tx.paymentMethod,
          tx.referenceNo,
          tx.amount,
          tx.recordedBy,
        ])
      );
    } else if (activeTab === 'expense') {
      exportToCSV(
        'sidama-rediet-expense-ledger',
        ['Date', 'Category', 'Description', 'Payment Method', 'Receipt Ref', 'Status', 'Amount (ETB)', 'Recorded By', 'Approved By'],
        filteredExpenses.map((tx) => [
          tx.date,
          tx.category,
          tx.description,
          tx.paymentMethod,
          tx.referenceNo,
          tx.status,
          tx.amount,
          tx.recordedBy,
          tx.approvedBy ?? '',
        ])
      );
    } else {
      exportToCSV(
        `sidama-rediet-profit-loss-${rangeMode}`,
        ['Line Item', 'Section', 'Amount (ETB)'],
        [
          ...plData.revenueByStream.map((r) => [r.category, 'Revenue', r.amount]),
          ['Gross Revenue', 'Summary', plData.grossRevenue],
          ['Raw Material Purchases', 'COGS', -plData.rawMaterials],
          ['Inventory Wastage / Spoilage', 'COGS', -plData.wastageLoss],
          ['Gross Profit', 'Summary', plData.grossProfit],
          ...plData.opexBreakdown.map((o) => [o.category, 'Operating Expense', -o.amount]),
          ['Payroll & Benefits', 'Payroll Cost', -plData.payrollCost],
          ['Net Profit / (Loss)', 'Net Result', plData.netProfit],
        ]
      );
    }
  };

  return (
    <div className="space-y-6">
      <PrintHeader
        reportTitle={
          activeTab === 'pl'
            ? 'Profit & Loss Statement (P&L)'
            : activeTab === 'income'
            ? 'Hotel Income & Sales Ledger'
            : 'Hotel Expense & Voucher Ledger'
        }
        reportSubtitle={`Period Scope: ${rangeMode.toUpperCase()} (${customStart} to ${customEnd})`}
      />

      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {t.finance.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">{t.finance.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {permissions.canRecordSales && (
            <button
              type="button"
              onClick={() => handleOpenModal('income')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-white" />
              <span>{t.finance.btnRecordSale}</span>
            </button>
          )}
          {(permissions.canRecordFullExpenses || permissions.canRecordPettyCash) && (
            <button
              type="button"
              onClick={() => handleOpenModal('expense')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5 text-slate-500" />
              <span>
                {permissions.canRecordFullExpenses
                  ? t.finance.btnAddExpense
                  : 'Add Petty Cash Expense'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Main Container */}
      <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md self-start">
            <button
              type="button"
              onClick={() => setActiveTab('income')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'income'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.finance.tabIncome}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('expense')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'expense'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.finance.tabExpense}
            </button>
            {permissions.canViewFullPL && (
              <button
                type="button"
                onClick={() => setActiveTab('pl')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'pl'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.finance.tabPL}
              </button>
            )}
          </div>

          <TableExportBar onExportCsv={handleExportCsv} />
        </div>

        {/* Search & Channel Filters for Income/Expense */}
        {activeTab !== 'pl' && (
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center gap-2 no-print">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.common.search}
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md w-56"
              />
            </div>
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value as 'all' | PaymentMethod)}
              className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md cursor-pointer"
            >
              <option value="all">All Payment Channels</option>
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm} value={pm}>
                  {pm}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Tab 1: Income Ledger */}
        {activeTab === 'income' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">{t.common.date}</th>
                  <th className="py-3 px-4">{t.common.category}</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Channel & Ref</th>
                  <th className="py-3 px-4 text-right">{t.common.amount}</th>
                  <th className="py-3 px-4">{t.common.recordedBy}</th>
                  {permissions.canDeleteFinancial && (
                    <th className="py-3 px-4 text-right no-print">{t.common.actions}</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredIncome.length === 0 ? (
                  <tr>
                    <td
                      colSpan={permissions.canDeleteFinancial ? 7 : 6}
                      className="py-10 text-center text-slate-500"
                    >
                      {t.common.noData}
                    </td>
                  </tr>
                ) : (
                  filteredIncome.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDisplayDate(tx.date, calendarMode, language)}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-medium text-slate-800 whitespace-nowrap">
                      {tx.category}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700 max-w-sm">
                      {tx.description}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      <span className="font-medium text-slate-800">{tx.paymentMethod}</span>
                      <span className="mx-1 text-slate-300">·</span>
                      <span className="font-mono">{tx.referenceNo}</span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                      +{formatETB(tx.amount)}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {tx.recordedBy}
                    </td>
                    {permissions.canDeleteFinancial && (
                      <td className="py-2.5 px-4 text-right no-print">
                        <button
                          type="button"
                          onClick={() => deleteTransaction(tx.id)}
                          title={t.common.delete}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 2: Expense Ledger */}
        {activeTab === 'expense' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">{t.common.date}</th>
                  <th className="py-3 px-4">{t.common.category}</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Channel & Receipt</th>
                  <th className="py-3 px-4">{t.common.status}</th>
                  <th className="py-3 px-4 text-right">{t.common.amount}</th>
                  <th className="py-3 px-4 text-right no-print">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      {t.common.noData}
                    </td>
                  </tr>
                ) : (
                  filteredExpenses.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDisplayDate(tx.date, calendarMode, language)}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-medium text-slate-800 whitespace-nowrap">
                      {tx.category}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700 max-w-sm">
                      <div>{tx.description}</div>
                      <div className="text-[11px] text-slate-400">By {tx.recordedBy}</div>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      <span>{tx.paymentMethod}</span>
                      <span className="mx-1 text-slate-300">·</span>
                      <span className="font-mono">{tx.referenceNo}</span>
                    </td>
                    <td className="py-2.5 px-4 text-xs font-semibold whitespace-nowrap">
                      {tx.status === 'Approved' && (
                        <span className="text-emerald-700">Approved</span>
                      )}
                      {tx.status === 'Pending' && (
                        <span className="text-amber-700">Pending Approval</span>
                      )}
                      {tx.status === 'Rejected' && (
                        <span className="text-rose-700">Rejected</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatETB(tx.amount)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap no-print">
                      <div className="inline-flex items-center gap-1">
                        {tx.status === 'Pending' && permissions.canApproveExpenses && (
                          <>
                            <button
                              type="button"
                              onClick={() => updateTransactionStatus(tx.id, 'Approved')}
                              title={t.common.approve}
                              className="p-1.5 text-emerald-700 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => updateTransactionStatus(tx.id, 'Rejected')}
                              title={t.common.reject}
                              className="p-1.5 text-rose-700 bg-rose-50 border border-rose-200 rounded hover:bg-rose-100 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {permissions.canDeleteFinancial && (
                          <button
                            type="button"
                            onClick={() => deleteTransaction(tx.id)}
                            title={t.common.delete}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 3: Profit & Loss Statement (P&L) */}
        {activeTab === 'pl' && permissions.canViewFullPL && (
          <div className="p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 no-print">
              <div className="inline-flex items-center p-1 bg-slate-100 rounded-md">
                {(
                  [
                    { key: 'today', label: 'Today' },
                    { key: 'week', label: 'This Week' },
                    { key: 'month', label: 'This Month' },
                    { key: 'custom', label: 'Custom Range' },
                  ] as const
                ).map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => setRangeMode(r.key)}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                      rangeMode === r.key
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>

              {rangeMode === 'custom' && (
                <div className="flex items-center gap-2 text-xs">
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="px-2.5 py-1.5 border border-slate-200 rounded-md"
                  />
                  <span className="text-slate-400">to</span>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="px-2.5 py-1.5 border border-slate-200 rounded-md"
                  />
                </div>
              )}
            </div>

            {/* P&L Ledger Statement */}
            <div className="max-w-3xl mx-auto">
              <h3 className="text-base font-bold text-slate-900 mb-4">
                {t.finance.plTitle} — Sidama Rediet Hotel
              </h3>

              <div className="border border-slate-200 rounded-md divide-y divide-slate-200 text-sm">
                {/* Revenue Section */}
                <div className="p-4">
                  <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5">
                    1. Operating Revenue (ገቢ)
                  </div>
                  <div className="space-y-1.5">
                    {plData.revenueByStream.map((row) => (
                      <div key={row.category} className="flex justify-between text-xs">
                        <span className="text-slate-700">{row.category}</span>
                        <span className="font-mono tabular-nums text-slate-900">
                          {formatETB(row.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-2 mt-3 text-sm">
                    <span>Total Gross Revenue</span>
                    <span className="font-mono tabular-nums">{formatETB(plData.grossRevenue)}</span>
                  </div>
                </div>

                {/* COGS Section */}
                <div className="p-4">
                  <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5">
                    2. Cost of Goods Sold (COGS)
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-700">Raw Material & Beverage Purchases</span>
                      <span className="font-mono tabular-nums text-rose-700">
                        ({formatETB(plData.rawMaterials)})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-700">Inventory Wastage & Spoilage Loss</span>
                      <span className="font-mono tabular-nums text-rose-700">
                        ({formatETB(plData.wastageLoss)})
                      </span>
                    </div>
                  </div>
                  <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-2 mt-3 text-sm">
                    <span>Gross Profit</span>
                    <span className="font-mono tabular-nums text-emerald-800">
                      {formatETB(plData.grossProfit)}
                    </span>
                  </div>
                </div>

                {/* Operating Expenses & Payroll */}
                <div className="p-4">
                  <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5">
                    3. Operating Expenses & Payroll Cost
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {plData.opexBreakdown.map((opex) => (
                      <div key={opex.category} className="flex justify-between">
                        <span className="text-slate-700">{opex.category}</span>
                        <span className="font-mono tabular-nums text-slate-800">
                          ({formatETB(opex.amount)})
                        </span>
                      </div>
                    ))}
                    <div className="flex justify-between">
                      <span className="text-slate-700">Payroll & Employer Benefits</span>
                      <span className="font-mono tabular-nums text-slate-800">
                        ({formatETB(plData.payrollCost)})
                      </span>
                    </div>
                  </div>
                </div>

                {/* Net Profit */}
                <div
                  className={`p-4 flex items-center justify-between font-bold text-base ${
                    plData.netProfit >= 0
                      ? 'bg-red-50 text-red-950 border-t border-red-200'
                      : 'bg-rose-50 text-rose-900'
                  }`}
                >
                  <span>Net Operating Profit / (Loss)</span>
                  <span className="font-mono tabular-nums text-red-800">
                    {formatETB(plData.netProfit)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal: Record Income / Expense */}
      {modalType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-slate-900 mb-4">
              {modalType === 'income' ? t.finance.btnRecordSale : t.finance.btnAddExpense}
            </h3>
            <form onSubmit={handleTxSubmit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Amount (ETB)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">{t.common.category}</label>
                {modalType === 'income' ? (
                  <select
                    value={txIncomeCat}
                    onChange={(e) => setTxIncomeCat(e.target.value as IncomeCategory)}
                    disabled={permissions.canRecordBarSalesOnly}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md disabled:bg-slate-100"
                  >
                    {(permissions.canRecordBarSalesOnly
                      ? (['Bar / Beverage Sales'] as IncomeCategory[])
                      : INCOME_CATEGORIES
                    ).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    value={txExpenseCat}
                    onChange={(e) => setTxExpenseCat(e.target.value as ExpenseCategory)}
                    disabled={!permissions.canRecordFullExpenses}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md disabled:bg-slate-100"
                  >
                    {(permissions.canRecordFullExpenses
                      ? EXPENSE_CATEGORIES
                      : (['Petty Cash'] as ExpenseCategory[])
                    ).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Payment Method</label>
                  <select
                    value={txMethod}
                    onChange={(e) => setTxMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Receipt / Ref No.
                  </label>
                  <input
                    type="text"
                    value={txRef}
                    onChange={(e) => setTxRef(e.target.value)}
                    placeholder="e.g. TB-99210"
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  required
                  value={txDesc}
                  onChange={(e) => setTxDesc(e.target.value)}
                  placeholder="Enter details of sale or voucher"
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md cursor-pointer"
                >
                  {t.common.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
