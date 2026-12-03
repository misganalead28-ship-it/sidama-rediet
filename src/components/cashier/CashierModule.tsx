import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Ban,
  CheckCircle2,
  ChefHat,
  CreditCard,
  Eye,
  EyeOff,
  Lock,
  Receipt,
  Wine,
  X,
} from 'lucide-react';
import { useHotel } from '../../context/HotelContext';
import { ExpenseCategory, IncomeCategory, PaymentMethod } from '../../types/hotel';
import { formatDisplayDate, formatETB, getTodayISO } from '../../utils/ethiopianCalendar';
import { exportToCSV } from '../../utils/exportUtils';
import { PrintHeader } from '../common/PrintHeader';
import { TableExportBar } from '../common/TableExportBar';
import { BonoHandoverPanel } from '../common/BonoHandoverPanel';

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Stock Purchase',
  'Utilities',
  'Maintenance',
  'Petty Cash',
  'Supplies',
];

const CREDIT_INCOME_CATEGORIES: IncomeCategory[] = [
  'Food Sales',
  'Bar Sales',
  'Catering',
  'Takeaway & Delivery',
];

const PAYMENT_METHODS: PaymentMethod[] = [
  'Cash',
  'Telebirr',
  'CBE Birr',
  'Bank Transfer',
  'POS',
];

type BonoStreamTab =
  | 'all_pending'
  | 'kitchen_ticket'
  | 'bar_bono'
  | 'butchery_bono'
  | 'jebena_buna'
  | 'voided';

interface UnifiedBonoRow {
  kind: 'kitchen_family' | 'bar';
  id: string;
  bonoNumber: string;
  stream: 'kitchen_ticket' | 'bar_bono' | 'butchery_bono' | 'jebena_buna';
  date: string;
  itemName: string;
  quantity: number;
  totalAmount: number;
  recordedBy: string;
  cashierStatus: string;
  isCredit?: boolean;
  creditParty?: string;
  voided?: boolean;
  voidReason?: string;
  voidedBy?: string;
}

export const CashierModule: React.FC = () => {
  const {
    activeUser,
    db,
    language,
    calendarMode,
    isDateLocked,
    registerHeaderTasks,
    activeTaskId,
    syncKitchenBonoCashier,
    syncBarBonoCashier,
    voidKitchenBono,
    voidBarSale,
    addTransaction,
    settleCreditTransaction,
    submitCashierHandover,
  } = useHotel();

  const todayISO = getTodayISO();
  const todayLocked = isDateLocked(todayISO);

  const [entryMode, setEntryMode] = useState<'expense' | 'credit_sale'>('expense');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Petty Cash');
  const [creditCategory, setCreditCategory] = useState<IncomeCategory>('Food Sales');
  const [creditParty, setCreditParty] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expMethod, setExpMethod] = useState<PaymentMethod>('Cash');
  const [expRef, setExpRef] = useState('');
  const [expDesc, setExpDesc] = useState('');

  const [bonoTab, setBonoTab] = useState<BonoStreamTab>('all_pending');
  const [bonoPaymentMethod, setBonoPaymentMethod] = useState<PaymentMethod>('Cash');
  const [bonoCollectCredit, setBonoCollectCredit] = useState(false);
  const [bonoCreditParty, setBonoCreditParty] = useState('');
  const [voidTarget, setVoidTarget] = useState<UnifiedBonoRow | null>(null);
  const [voidReason, setVoidReason] = useState('');

  const [creditSettleMethod, setCreditSettleMethod] = useState<PaymentMethod>('Cash');
  const [handoverNotes, setHandoverNotes] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const pendingAllocationsCount = useMemo(
    () =>
      (db.bonoHandoverEntries ?? []).filter(
        (entry) =>
          entry.eventType === 'allocation' &&
          entry.status === 'Pending Cashier Acceptance' &&
          entry.cashierId === activeUser.id
      ).length,
    [db.bonoHandoverEntries, activeUser.id]
  );

  const unifiedBonos = useMemo<UnifiedBonoRow[]>(() => {
    const kitchenFamily: UnifiedBonoRow[] = db.kitchenBonos.map((b) => ({
      kind: 'kitchen_family',
      id: b.id,
      bonoNumber: b.bonoNumber,
      stream: b.ticketType ?? 'kitchen_ticket',
      date: b.date,
      itemName: b.dishName,
      quantity: b.quantity,
      totalAmount: b.totalAmount,
      recordedBy: b.recordedBy,
      cashierStatus: b.cashierStatus,
      isCredit: b.isCredit,
      creditParty: b.creditParty,
      voided: b.voided || b.cashierStatus === 'Voided',
      voidReason: b.voidReason,
      voidedBy: b.voidedBy,
    }));

    const barRows: UnifiedBonoRow[] = db.barSales.map((b) => ({
      kind: 'bar',
      id: b.id,
      bonoNumber: b.bonoNumber || b.id.slice(-6).toUpperCase(),
      stream: 'bar_bono',
      date: b.date,
      itemName: b.itemName,
      quantity: b.quantity,
      totalAmount: b.totalAmount,
      recordedBy: b.recordedBy,
      cashierStatus: b.cashierStatus ?? 'Synced with Cashier',
      isCredit: b.isCredit,
      creditParty: b.creditParty,
      voided: b.voided || b.cashierStatus === 'Voided',
      voidReason: b.voidReason,
      voidedBy: b.voidedBy,
    }));

    return [...kitchenFamily, ...barRows];
  }, [db.kitchenBonos, db.barSales]);

  const pendingAllCount = useMemo(
    () =>
      unifiedBonos.filter(
        (b) => !b.voided && b.cashierStatus !== 'Synced with Cashier' && b.cashierStatus !== 'Voided'
      ).length,
    [unifiedBonos]
  );

  const voidedAllCount = useMemo(() => unifiedBonos.filter((b) => b.voided).length, [unifiedBonos]);

  const visibleBonos = useMemo(() => {
    if (bonoTab === 'voided') {
      return unifiedBonos.filter((b) => b.voided);
    }
    const pending = unifiedBonos.filter(
      (b) => !b.voided && b.cashierStatus !== 'Synced with Cashier' && b.cashierStatus !== 'Voided'
    );
    if (bonoTab === 'all_pending') return pending;
    return pending.filter((b) => b.stream === bonoTab);
  }, [unifiedBonos, bonoTab]);

  const unsettledCredits = useMemo(
    () =>
      db.transactions.filter(
        (tx) => tx.isCredit && !tx.creditSettled && tx.status !== 'Rejected'
      ),
    [db.transactions]
  );

  useEffect(() => {
    registerHeaderTasks(
      'cashier',
      [
        {
          id: 'accept_bono',
          label: language === 'am' ? 'መነሻ ቦኖ እና ጥሬ ምትክ' : 'Opening Float & Cash Replenish',
          badge: pendingAllocationsCount > 0 ? pendingAllocationsCount : undefined,
        },
        {
          id: 'waiter_float',
          label: language === 'am' ? 'መዝጊያ፣ ርክክብ እና 4-ክፍል' : 'Settle, Rollover & Tickets',
          badge: pendingAllCount > 0 ? pendingAllCount : undefined,
        },
        {
          id: 'transfer_credit',
          label: language === 'am' ? 'ትራንስፈር እና ዱቤ' : 'Transfers & Credit',
          badge: unsettledCredits.length > 0 ? unsettledCredits.length : undefined,
        },
        {
          id: 'handover',
          label: language === 'am' ? 'ወደ ፋይናንስ ርክክብ' : 'Finance Handover',
        },
      ],
      'accept_bono'
    );
  }, [
    registerHeaderTasks,
    language,
    pendingAllocationsCount,
    pendingAllCount,
    unsettledCredits.length,
  ]);

  const todaySummary = useMemo(() => {
    const todayTx = db.transactions.filter(
      (tx) => tx.date === todayISO && tx.status !== 'Rejected'
    );
    const totalIncome = todayTx
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const creditTotal = todayTx
      .filter((t) => t.type === 'income' && t.isCredit && !t.creditSettled)
      .reduce((s, t) => s + t.amount, 0);
    const cashDigitalTotal = todayTx
      .filter((t) => t.type === 'income' && (!t.isCredit || t.creditSettled))
      .reduce((s, t) => s + t.amount, 0);
    const totalExpense = todayTx
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    const barTotal = db.barSales
      .filter((b) => b.date === todayISO && !b.voided && b.cashierStatus !== 'Voided')
      .reduce((s, b) => s + b.totalAmount, 0);

    return {
      totalIncome,
      creditTotal,
      cashDigitalTotal,
      totalExpense,
      netBalance: cashDigitalTotal - totalExpense,
      barTotal,
      todayTx,
    };
  }, [db.transactions, db.barSales, todayISO]);

  const formatStreamLabel = (stream: UnifiedBonoRow['stream']) => {
    if (stream === 'bar_bono') return language === 'am' ? 'ባር ቦኖ' : 'Bar Bono';
    if (stream === 'butchery_bono') return language === 'am' ? 'ስጋ ቤት ቦኖ' : 'Butchery Bono';
    if (stream === 'jebena_buna') return language === 'am' ? 'የጀበና ቡና' : 'Jebena Buna';
    return language === 'am' ? 'ኪችን ቲኬት' : 'Kitchen Ticket';
  };

  const handleConfirmSync = (bono: UnifiedBonoRow) => {
    const useCredit = bonoCollectCredit || Boolean(bono.isCredit);
    const party = bonoCreditParty.trim() || bono.creditParty || '';
    if (useCredit && !party) {
      setFeedback({
        ok: false,
        text:
          language === 'am'
            ? 'ለዱቤ ክፍያ የደንበኛ / ድርጅት ስም ያስገቡ።'
            : 'Please enter the credit party name before confirming as Credit.',
      });
      return;
    }

    const res =
      bono.kind === 'bar'
        ? syncBarBonoCashier({
            bonoId: bono.id,
            paymentMethod: bonoPaymentMethod,
            isCredit: useCredit,
            creditParty: useCredit ? party : undefined,
          })
        : syncKitchenBonoCashier({
            bonoId: bono.id,
            paymentMethod: bonoPaymentMethod,
            isCredit: useCredit,
            creditParty: useCredit ? party : undefined,
          });

    setFeedback({
      ok: res.ok,
      text: res.ok
        ? language === 'am'
          ? `${formatStreamLabel(bono.stream)} ${bono.bonoNumber} (${formatETB(bono.totalAmount)}) ተረጋግጧል።`
          : `Reconciled ${formatStreamLabel(bono.stream)} ${bono.bonoNumber} (${formatETB(bono.totalAmount)}).`
        : res.error ?? 'Error',
    });
    if (res.ok && bonoCollectCredit) {
      setBonoCollectCredit(false);
      setBonoCreditParty('');
    }
  };

  const handleConfirmVoid = (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    const res =
      voidTarget.kind === 'bar'
        ? voidBarSale({ bonoId: voidTarget.id, reason: voidReason })
        : voidKitchenBono({ bonoId: voidTarget.id, reason: voidReason });
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error ?? 'Failed to void ticket.' });
      return;
    }
    setFeedback({
      ok: true,
      text:
        language === 'am'
          ? `${voidTarget.bonoNumber} ተሰርዟል (Voided) — ምክንያት: ${voidReason.trim()}`
          : `Voided ${voidTarget.bonoNumber} — Reason: ${voidReason.trim()}`,
    });
    setVoidTarget(null);
    setVoidReason('');
  };

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount);
    if (amt <= 0) return;

    if (entryMode === 'credit_sale') {
      if (!creditParty.trim()) {
        setFeedback({
          ok: false,
          text:
            language === 'am'
              ? 'የዱቤ ደንበኛ / ድርጅት ስም ያስገቡ።'
              : 'Please enter the customer or corporate credit party name.',
        });
        return;
      }
      const res = addTransaction({
        date: todayISO,
        type: 'income',
        category: creditCategory,
        description: expDesc.trim() || `Credit Sale — ${creditParty.trim()}`,
        amount: amt,
        paymentMethod: 'Cash',
        referenceNo: expRef.trim() || `CRD-${Date.now().toString().slice(-5)}`,
        isCredit: true,
        creditParty: creditParty.trim(),
        creditSettled: false,
      });
      if (!res.ok) {
        setFeedback({ ok: false, text: res.error ?? 'Failed to record credit sale.' });
        return;
      }
      setFeedback({
        ok: true,
        text:
          language === 'am'
            ? `${formatETB(amt)} የዱቤ ሽያጭ (${creditParty.trim()}) ተመዝግቧል።`
            : `Recorded ${formatETB(amt)} credit sale for ${creditParty.trim()}.`,
      });
      setCreditParty('');
      setExpAmount('');
      setExpRef('');
      setExpDesc('');
      return;
    }

    const res = addTransaction({
      date: todayISO,
      type: 'expense',
      category: expCategory,
      description: expDesc.trim() || `${expCategory} (${expMethod})`,
      amount: amt,
      paymentMethod: expMethod,
      referenceNo: expRef.trim() || `CSH-${Date.now().toString().slice(-5)}`,
    });
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error ?? 'Failed to record payment.' });
      return;
    }

    setFeedback({
      ok: true,
      text:
        language === 'am'
          ? `${formatETB(amt)} ክፍያ (${expCategory}) ተመዝግቧል።`
          : `Recorded ${formatETB(amt)} payment (${expCategory}).`,
    });
    setExpAmount('');
    setExpRef('');
    setExpDesc('');
  };

  const handleHandover = () => {
    const res = submitCashierHandover({
      date: todayISO,
      notes: handoverNotes.trim() || undefined,
    });
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error ?? 'Failed to submit handover.' });
      return;
    }
    setFeedback({
      ok: true,
      text:
        language === 'am'
          ? `የዕለቱ ባላንስ (${formatETB(todaySummary.netBalance)}) ወደ ፋይናንስ ተላልፏል።`
          : `Daily cash/digital net balance (${formatETB(todaySummary.netBalance)}) handed over to Finance.`,
    });
    setHandoverNotes('');
  };

  const currentTask = activeTaskId || 'accept_bono';

  return (
    <div className="space-y-6">
      <PrintHeader
        reportTitle="Sidama Rediet Hotel — Cashier Daily Shift & Handover"
        reportSubtitle={`Date: ${formatDisplayDate(todayISO, calendarMode, language)}`}
      />

      {todayLocked && (
        <div className="px-4 py-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 text-xs font-medium flex items-center gap-2.5 no-print">
          <Lock className="w-4 h-4 text-[#D97706] shrink-0" />
          <span>
            {language === 'am'
              ? `የዛሬ ቀን (${formatDisplayDate(todayISO, calendarMode, language)}) በፋይናንስ ተረክቦ ተዘግቷል (Day Locked)። ለማስተካከል ባለቤት/ኦዲት ቀኑን መክፈት አለባቸው።`
              : `Today (${formatDisplayDate(todayISO, calendarMode, language)}) is Day Locked after Finance handover acceptance. Owner or Audit must unlock the day before posting edits.`}
          </span>
        </div>
      )}

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 no-print ${
            feedback.ok
              ? 'bg-[#ECFDF5] border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {currentTask === 'accept_bono' && (
        <BonoHandoverPanel mode="cashier" section="issue_replenish" />
      )}

      {currentTask === 'waiter_float' && (
        <div className="space-y-6">
          <BonoHandoverPanel mode="cashier" section="settlement_rollover" />

          <div className="bg-white border border-amber-200 rounded-xl p-5 sm:p-6 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex items-center justify-between pb-3 border-b border-amber-100">
              <div className="flex items-center gap-2">
                <ChefHat className="w-5 h-5 text-[#D97706]" />
                <h2 className="text-base font-bold text-slate-900">
                  {language === 'am'
                    ? 'የ4-ክፍል ቦኖ እና ቲኬት ማተሳሰብ'
                    : '4-Stream Ticket & Bono Reconciliation'}
                </h2>
              </div>
              <span className="text-xs font-mono font-bold text-[#D97706] tabular-nums">
                {pendingAllCount} {language === 'am' ? 'በመጠባበቅ ላይ' : 'Pending'}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5 no-print">
              {(
                [
                  { id: 'all_pending', en: `All Pending (${pendingAllCount})`, am: `ሁሉም (${pendingAllCount})` },
                  { id: 'kitchen_ticket', en: 'Kitchen Tickets', am: 'ኪችን ቲኬት' },
                  { id: 'bar_bono', en: 'Bar Bonos', am: 'ባር ቦኖ' },
                  { id: 'butchery_bono', en: 'Butchery / Meat', am: 'ስጋ ቤት ቦኖ' },
                  { id: 'jebena_buna', en: 'Jebena Buna', am: 'የጀበና ቡና' },
                  { id: 'voided', en: `Voided (${voidedAllCount})`, am: `የተሰረዙ (${voidedAllCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBonoTab(tab.id)}
                  className={`px-2.5 py-1.5 text-[11px] font-bold rounded-lg border cursor-pointer transition-colors ${
                    bonoTab === tab.id
                      ? 'bg-[#D97706] text-white border-[#D97706]'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50'
                  }`}
                >
                  {language === 'am' ? tab.am : tab.en}
                </button>
              ))}
            </div>

            {bonoTab !== 'voided' && (
              <div className="space-y-2.5 no-print p-3 rounded-lg bg-[#F8FAFC] border border-slate-200">
                <div className="text-xs font-semibold text-slate-600">
                  {language === 'am' ? 'የክፍያ መንገድ ይምረጡ' : 'Payment Method for Sync'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PAYMENT_METHODS.map((pm) => (
                    <button
                      key={pm}
                      type="button"
                      onClick={() => setBonoPaymentMethod(pm)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                        bonoPaymentMethod === pm
                          ? 'bg-[#D97706] text-white border-[#D97706]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50'
                      }`}
                    >
                      {pm}
                    </button>
                  ))}
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={bonoCollectCredit}
                    onChange={(e) => setBonoCollectCredit(e.target.checked)}
                    className="rounded border-slate-300 text-[#D97706]"
                  />
                  <span>
                    {language === 'am' ? 'በዱቤ መዝግብ (Record as Credit)' : 'Confirm as Credit Sale'}
                  </span>
                </label>
                {bonoCollectCredit && (
                  <input
                    type="text"
                    value={bonoCreditParty}
                    onChange={(e) => setBonoCreditParty(e.target.value)}
                    placeholder={
                      language === 'am' ? 'የዱቤ ደንበኛ / ድርጅት ስም...' : 'Credit customer / party...'
                    }
                    className="w-full px-3 py-2 border border-amber-300 bg-white rounded-lg text-xs"
                  />
                )}
              </div>
            )}

            {visibleBonos.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 space-y-2">
                <CheckCircle2 className="w-7 h-7 text-[#4D7C5B] mx-auto" />
                <p>
                  {bonoTab === 'voided'
                    ? language === 'am'
                      ? 'ምንም የተሰረዘ ቲኬት / ቦኖ የለም።'
                      : 'No voided tickets or bonos recorded.'
                    : language === 'am'
                    ? 'በዚህ ክፍል የሚጠብቅ ቦኖ / ቲኬት የለም።'
                    : 'All tickets and bonos in this stream are reconciled.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {visibleBonos.map((bono) => (
                  <div
                    key={`${bono.kind}-${bono.id}`}
                    className={`p-3.5 rounded-lg border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                      bono.voided
                        ? 'bg-rose-50/50 border-rose-200'
                        : 'bg-amber-50/60 border-amber-200'
                    }`}
                  >
                    <div className="text-xs space-y-0.5">
                      <div className="font-bold text-slate-900">
                        {bono.bonoNumber} · {bono.quantity}x {bono.itemName}
                      </div>
                      <div className="text-slate-600 tabular-nums">
                        <strong className="font-mono text-slate-900">
                          {formatETB(bono.totalAmount)}
                        </strong>{' '}
                        · {formatStreamLabel(bono.stream)} · {bono.recordedBy}
                        {bono.isCredit ? ` · Credit (${bono.creditParty})` : ''}
                      </div>
                      {bono.voided && (
                        <div className="text-[11px] font-semibold text-rose-700">
                          Voided by {bono.voidedBy || 'Staff'} · Reason: {bono.voidReason || '—'}
                        </div>
                      )}
                    </div>
                    {!bono.voided && (
                      <div className="flex items-center gap-1.5 shrink-0 no-print">
                        <button
                          type="button"
                          disabled={todayLocked}
                          onClick={() => handleConfirmSync(bono)}
                          className="px-3.5 py-2 bg-[#4D7C5B] hover:bg-[#3B6448] text-white text-xs font-bold rounded-lg cursor-pointer disabled:opacity-50"
                        >
                          {language === 'am' ? 'ተቀበል / አናብብ' : 'Confirm & Sync'}
                        </button>
                        <button
                          type="button"
                          disabled={todayLocked}
                          onClick={() => {
                            setVoidTarget(bono);
                            setVoidReason('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-2 bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>{language === 'am' ? 'ሰርዝ' : 'Void'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {currentTask === 'transfer_credit' && (
        <div className="space-y-6">
          <BonoHandoverPanel mode="cashier" section="transfer_credit" />

          <div className="bg-white border border-amber-200 rounded-xl p-5 sm:p-6 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-amber-100">
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-[#D97706]" />
                <h2 className="text-base font-bold text-slate-900">
                  {language === 'am'
                    ? `ያልተከፈሉ የዱቤ ሂሳቦች (${unsettledCredits.length})`
                    : `Pending Credit Settlements (${unsettledCredits.length})`}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 no-print">
                <span className="text-xs font-semibold text-slate-500 mr-1">
                  {language === 'am' ? 'የክፍያ መንገድ' : 'Settle via'}:
                </span>
                {PAYMENT_METHODS.map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setCreditSettleMethod(pm)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-lg border cursor-pointer ${
                      creditSettleMethod === pm
                        ? 'bg-[#D97706] text-white border-[#D97706]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50'
                    }`}
                  >
                    {pm}
                  </button>
                ))}
              </div>
            </div>

            {unsettledCredits.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                {language === 'am' ? 'ያልተከፈለ የዱቤ ሂሳብ የለም።' : 'No unsettled credit receivables.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {unsettledCredits.map((tx) => (
                  <div
                    key={tx.id}
                    className="p-3.5 rounded-lg bg-amber-50/50 border border-amber-200 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5 tabular-nums">
                      <div className="font-bold text-slate-900">
                        {tx.creditParty || tx.description} ·{' '}
                        <span className="font-mono text-[#D97706]">{formatETB(tx.amount)}</span>
                      </div>
                      <div className="text-slate-600">
                        {formatDisplayDate(tx.date, calendarMode, language)} · {tx.category} ·{' '}
                        <span className="font-mono">{tx.referenceNo}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const res = settleCreditTransaction(tx.id, creditSettleMethod);
                        setFeedback({
                          ok: res.ok,
                          text: res.ok
                            ? language === 'am'
                              ? `የ${tx.creditParty || tx.referenceNo} ዱቤ (${formatETB(tx.amount)}) በ${creditSettleMethod} ተከፍሏል።`
                              : `Settled credit for ${tx.creditParty || tx.referenceNo} (${formatETB(tx.amount)}) via ${creditSettleMethod}.`
                            : res.error ?? 'Failed to settle credit.',
                        });
                      }}
                      className="px-3.5 py-2 bg-[#4D7C5B] hover:bg-[#3B6448] text-white font-bold rounded-lg cursor-pointer shrink-0 no-print"
                    >
                      {language === 'am' ? 'ተከፍሏል (Settle)' : 'Mark Settled'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {currentTask === 'handover' && (
        <div className="space-y-6">
          <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-5 sm:p-6 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <div className="text-xs font-bold text-[#D97706] uppercase tracking-wide">
                  {language === 'am'
                    ? 'የዕለቱ ገቢ ወጪ ባላንስ እና ወደ ፋይናንስ ማስረከቢያ'
                    : 'Daily Balance & Handover to Finance'}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm tabular-nums text-slate-800">
                  <span>
                    {language === 'am' ? 'ጥሬ/ዲጂታል ገቢ' : 'Cash/Digital'}:{' '}
                    <strong className="font-mono text-[#2E5A3D]">
                      {formatETB(todaySummary.cashDigitalTotal)}
                    </strong>
                  </span>
                  <span>
                    {language === 'am' ? 'ያልተከፈለ ዱቤ' : 'Credit (Unsettled)'}:{' '}
                    <strong className="font-mono text-[#D97706]">
                      {formatETB(todaySummary.creditTotal)}
                    </strong>
                  </span>
                  <span>
                    {language === 'am' ? 'ወጪ' : 'Expense'}:{' '}
                    <strong className="font-mono text-rose-700">
                      {formatETB(todaySummary.totalExpense)}
                    </strong>
                  </span>
                  <span>
                    {language === 'am' ? 'የተጣራ ርክክብ' : 'Net Handover'}:{' '}
                    <strong className="font-mono text-slate-900 text-base">
                      {formatETB(todaySummary.netBalance)}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-slate-600">
                    <Wine className="w-3.5 h-3.5 text-[#D97706]" />
                    Bar Today: <strong className="font-mono">{formatETB(todaySummary.barTotal)}</strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 no-print">
                <input
                  type="text"
                  value={handoverNotes}
                  onChange={(e) => setHandoverNotes(e.target.value)}
                  disabled={todayLocked}
                  placeholder={language === 'am' ? 'ማስታወሻ (አማራጭ)' : 'Handover note (optional)'}
                  className="px-3 py-2.5 bg-white border border-amber-300 rounded-lg text-xs text-slate-900 placeholder-slate-400 disabled:opacity-50"
                />
                <button
                  type="button"
                  disabled={todayLocked}
                  onClick={handleHandover}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#D97706] hover:bg-amber-700 text-white text-xs font-bold rounded-lg cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <ArrowRightLeft className="w-4 h-4" />
                  <span>
                    {language === 'am' ? 'ወደ ፋይናንስ አስረክብ' : 'Hand Over to Finance'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          <form
            onSubmit={handlePaymentSubmit}
            className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] no-print"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-[#D97706]" />
                <h2 className="text-base font-bold text-slate-900">
                  {entryMode === 'expense'
                    ? language === 'am'
                      ? 'ክፍያዎችን መፈፀም (Payments)'
                      : 'Record Payment / Expense'
                    : language === 'am'
                    ? 'የዱቤ / ኮርፖሬት ሽያጭ መመዝገብ'
                    : 'Record Credit / Corporate Sale'}
                </h2>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setEntryMode('expense')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg border cursor-pointer ${
                    entryMode === 'expense'
                      ? 'bg-[#D97706] text-white border-[#D97706]'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {language === 'am' ? 'ክፍያ/ወጪ' : 'Payment'}
                </button>
                <button
                  type="button"
                  onClick={() => setEntryMode('credit_sale')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg border cursor-pointer ${
                    entryMode === 'credit_sale'
                      ? 'bg-[#D97706] text-white border-[#D97706]'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {language === 'am' ? 'የዱቤ ሽያጭ' : 'Credit Sale'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-[#F8FAFC] border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  {showHistory ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{language === 'am' ? 'ታሪክ' : 'Log'}</span>
                </button>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              {entryMode === 'expense' ? (
                <>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {language === 'am' ? 'የክፍያ አይነት (LOV)' : 'Expense Category (LOV)'}
                    </label>
                    <select
                      value={expCategory}
                      onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                      className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-medium"
                    >
                      {EXPENSE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {language === 'am' ? 'የክፍያ መንገድ' : 'Payment Method'}
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {PAYMENT_METHODS.map((pm) => (
                        <button
                          key={pm}
                          type="button"
                          onClick={() => setExpMethod(pm)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                            expMethod === pm
                              ? 'bg-[#D97706] text-white border-[#D97706]'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50'
                          }`}
                        >
                          {pm}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {language === 'am' ? 'የሽያጭ አይነት (LOV)' : 'Sales Category (LOV)'}
                    </label>
                    <select
                      value={creditCategory}
                      onChange={(e) => setCreditCategory(e.target.value as IncomeCategory)}
                      className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-medium"
                    >
                      {CREDIT_INCOME_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {language === 'am' ? 'የደንበኛ / ድርጅት ስም' : 'Credit Party / Corporate Name'}
                    </label>
                    <input
                      type="text"
                      required
                      value={creditParty}
                      onChange={(e) => setCreditParty(e.target.value)}
                      placeholder={
                        language === 'am'
                          ? 'ለምሳሌ፡ ሲዳማ ልማት ባንክ / አቶ በቀለ'
                          : 'e.g., Hawassa Office / Corporate Guest'
                      }
                      className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'መጠን (ETB)' : 'Amount (ETB)'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-lg font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'ደረሰኝ ቁጥር' : 'Receipt / Ref #'}
                  </label>
                  <input
                    type="text"
                    value={expRef}
                    onChange={(e) => setExpRef(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'am' ? 'ማብራሪያ' : 'Description'}
                </label>
                <input
                  type="text"
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  placeholder={
                    entryMode === 'credit_sale'
                      ? language === 'am'
                        ? 'የዱቤ ትዕዛዝ ማስታወሻ...'
                        : 'Credit invoice or table note'
                      : language === 'am'
                      ? 'ለምሳሌ፡ የመብራት ክፍያ...'
                      : 'e.g., Utility bill or supplies'
                  }
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={todayLocked}
                className="w-full py-3 bg-[#4D7C5B] hover:bg-[#3B6448] text-white text-sm font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                {entryMode === 'credit_sale'
                  ? language === 'am'
                    ? 'የዱቤ ሽያጭ መዝግብ'
                    : 'Record Credit Sale'
                  : language === 'am'
                  ? 'ክፍያውን መዝግብ'
                  : 'Confirm Payment'}
              </button>
            </div>
          </form>

          {showHistory && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="px-5 py-3.5 border-b border-slate-200 bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm font-bold text-slate-900">
                  {language === 'am' ? 'ወደ ፋይናንስ የተላኩ ርክክቦች' : 'Cashier Handovers to Finance'}
                </span>
                <TableExportBar
                  onExportCsv={() =>
                    exportToCSV(
                      `cashier-handovers-${todayISO}`,
                      [
                        'Date',
                        'Cashier',
                        'Total Income (ETB)',
                        'Cash/Digital (ETB)',
                        'Credit (ETB)',
                        'Expense (ETB)',
                        'Net Handover (ETB)',
                        'Status',
                      ],
                      db.cashierHandovers.map((h) => [
                        h.date,
                        h.cashierName,
                        h.totalIncome,
                        h.cashDigitalTotal ?? h.totalIncome,
                        h.creditTotal ?? 0,
                        h.totalExpense,
                        h.netHandoverAmount,
                        h.status,
                      ])
                    )
                  }
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-[#F8FAFC] text-[11px] font-semibold text-slate-500 uppercase">
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4 text-right">Cash/Digital</th>
                      <th className="py-2.5 px-4 text-right">Credit</th>
                      <th className="py-2.5 px-4 text-right">Expense</th>
                      <th className="py-2.5 px-4 text-right">Net Handover</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {db.cashierHandovers.map((h) => (
                      <tr key={h.id}>
                        <td className="py-2.5 px-4 tabular-nums">
                          {formatDisplayDate(h.date, calendarMode, language)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#2E5A3D]">
                          {formatETB(h.cashDigitalTotal ?? h.totalIncome)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#D97706]">
                          {formatETB(h.creditTotal ?? 0)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-rose-700">
                          {formatETB(h.totalExpense)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold">
                          {formatETB(h.netHandoverAmount)}
                        </td>
                        <td className="py-2.5 px-4 font-semibold">
                          <span
                            className={
                              h.status === 'Received by Finance' ? 'text-[#2E5A3D]' : 'text-[#D97706]'
                            }
                          >
                            {h.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {voidTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 no-print">
          <div className="bg-white border border-amber-200 rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Ban className="w-5 h-5 text-rose-600" />
                <h3 className="text-base font-bold text-slate-900">
                  {language === 'am'
                    ? `ቦኖ መሰረዣ (${voidTarget.bonoNumber})`
                    : `Void ${formatStreamLabel(voidTarget.stream)} (${voidTarget.bonoNumber})`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-lg bg-[#F8FAFC] border border-slate-200 text-xs tabular-nums">
              <div className="font-bold text-slate-900">
                {voidTarget.quantity}x {voidTarget.itemName} · {formatETB(voidTarget.totalAmount)}
              </div>
              <div className="text-slate-500">
                {formatStreamLabel(voidTarget.stream)} · {voidTarget.recordedBy}
              </div>
            </div>
            <form onSubmit={handleConfirmVoid} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'am'
                    ? 'የመሰረዣ ምክንያት (ግዴታ)'
                    : 'Reason for Voiding (Required for Audit)'}
                </label>
                <input
                  type="text"
                  required
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  placeholder={
                    language === 'am'
                      ? 'ለምሳሌ፡ ደንበኛ ሰረዘ / የተሳሳተ ቦኖ...'
                      : 'e.g., Customer cancelled or duplicate ticket'
                  }
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setVoidTarget(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  {language === 'am' ? 'ተው' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white font-bold rounded-lg cursor-pointer"
                >
                  {language === 'am' ? 'ቦኖውን ሰርዝ' : 'Confirm Void'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
