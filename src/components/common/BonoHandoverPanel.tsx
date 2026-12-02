import React, { useMemo, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, Banknote, CheckCircle2, Coins, RotateCcw } from 'lucide-react';
import { useHotel } from '../../context/HotelContext';
import { BonoHandoverEntry, BonoVarianceReason } from '../../types/hotel';
import { formatETB, getTodayISO } from '../../utils/ethiopianCalendar';

const VARIANCE_REASONS: BonoVarianceReason[] = [
  'Voided/Cancelled',
  'Shortage',
  'Over',
  'Pending Return',
];

type PanelMode = 'owner' | 'cashier';

export const BonoHandoverPanel: React.FC<{ mode: PanelMode }> = ({ mode }) => {
  const {
    activeUser,
    db,
    language,
    createBonoAllocation,
    acceptBonoAllocation,
    issueWaiterBonos,
    settleWaiterBonos,
  } = useHotel();
  const today = getTodayISO();
  const cashiers = db.users.filter((user) => user.active && user.role === 'cashier');
  const waiters = db.users.filter((user) => user.active && user.role === 'waiter');
  const [cashierId, setCashierId] = useState('');
  const [bonoQuantity, setBonoQuantity] = useState('');
  const [bonoValue, setBonoValue] = useState('');
  const [startingCash, setStartingCash] = useState('');
  const [waiterId, setWaiterId] = useState('');
  const [issueQuantity, setIssueQuantity] = useState('');
  const [returnedQuantity, setReturnedQuantity] = useState('0');
  const [collectedCash, setCollectedCash] = useState('');
  const [varianceReason, setVarianceReason] = useState<BonoVarianceReason | ''>('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const entries = db.bonoHandoverEntries ?? [];
  const cashierEntries = entries.filter((entry) => entry.cashierId === activeUser.id);
  const pendingAllocations = entries.filter(
    (entry) => entry.eventType === 'allocation' && entry.status === 'Pending Cashier Acceptance' && entry.cashierId === activeUser.id
  );
  const cashierAllocations = cashierEntries.filter(
    (entry) => entry.eventType === 'allocation' && entry.status === 'Accepted'
  );
  const cashierIssues = cashierEntries.filter((entry) => entry.eventType === 'waiter_issue');
  const cashierSettlements = cashierEntries.filter((entry) => entry.eventType === 'settlement');
  const cashierStock = cashierAllocations.reduce((sum, entry) => sum + entry.bonoQuantity, 0)
    + cashierSettlements.reduce((sum, entry) => sum + (entry.returnedUnusedQuantity ?? 0), 0)
    - cashierIssues.reduce((sum, entry) => sum + entry.bonoQuantity, 0);
  const shiftCashBalance = cashierEntries
    .filter((entry) => entry.date === today)
    .reduce((sum, entry) => {
      if (entry.eventType === 'allocation' && entry.status === 'Accepted') return sum + (entry.startingCash ?? 0);
      if (entry.eventType === 'settlement') return sum + (entry.collectedCash ?? 0);
      return sum;
    }, 0);

  const waiterOptions = waiters.map((waiter) => {
    const waiterEntries = cashierEntries.filter((entry) => entry.waiterId === waiter.id);
    const issued = waiterEntries.filter((entry) => entry.eventType === 'waiter_issue');
    const settled = waiterEntries.filter((entry) => entry.eventType === 'settlement');
    return {
      ...waiter,
      held: issued.reduce((sum, entry) => sum + entry.bonoQuantity, 0)
        - settled.reduce((sum, entry) => sum + entry.bonoQuantity, 0),
      heldValue: issued.reduce((sum, entry) => sum + entry.bonoQuantity * entry.bonoValue, 0)
        - settled.reduce((sum, entry) => sum + entry.bonoQuantity * entry.bonoValue, 0),
    };
  });
  const selectedWaiter = waiterOptions.find((waiter) => waiter.id === waiterId) ?? waiterOptions[0];
  const heldBonos = Math.max(0, selectedWaiter?.held ?? 0);
  const unitValue = heldBonos > 0 ? (selectedWaiter?.heldValue ?? 0) / heldBonos : 0;
  const usedBonos = Math.max(0, heldBonos - (Number(returnedQuantity) || 0));
  const expectedCash = Math.round(usedBonos * unitValue * 100) / 100;
  const settlementVariance = collectedCash.trim() === ''
    ? null
    : Math.round(((Number(collectedCash) || 0) - expectedCash) * 100) / 100;

  const recentEntries = useMemo(() => entries.slice(0, 10), [entries]);
  if (mode === 'owner' && activeUser.role !== 'owner' && activeUser.role !== 'manager') return null;
  if (mode === 'cashier' && activeUser.role !== 'cashier') return null;

  const label = (en: string, am: string) => (language === 'am' ? am : en);
  const feedback = (result: { ok: boolean; error?: string }, successText: string) => {
    setMessage({ ok: result.ok, text: result.ok ? successText : result.error ?? 'Unable to complete handover.' });
  };

  const submitAllocation = (event: React.FormEvent) => {
    event.preventDefault();
    const result = createBonoAllocation({
      date: today,
      cashierId: cashierId || cashiers[0]?.id || '',
      bonoQuantity: Number(bonoQuantity || 0),
      bonoValue: Number(bonoValue || 0),
      startingCash: Number(startingCash || 0),
    });
    feedback(result, label('Allocation sent to cashier for acceptance.', 'ለካሸሩ ማረጋገጫ ተልኳል።'));
    if (result.ok) {
      setBonoQuantity('');
      setBonoValue('');
      setStartingCash('');
    }
  };

  const submitIssue = (event: React.FormEvent) => {
    event.preventDefault();
    const result = issueWaiterBonos({ date: today, waiterId: waiterId || waiters[0]?.id || '', quantity: Number(issueQuantity) });
    feedback(result, label('Bonos issued to waiter.', 'ቦኖ ለአስተናጋጁ ተሰጥቷል።'));
    if (result.ok) setIssueQuantity('');
  };

  const submitSettlement = (event: React.FormEvent) => {
    event.preventDefault();
    const result = settleWaiterBonos({
      date: today,
      waiterId: waiterId || waiters[0]?.id || '',
      returnedUnusedQuantity: Number(returnedQuantity || 0),
      collectedCash: Number(collectedCash || 0),
      varianceReason: varianceReason || undefined,
    });
    feedback(result, label('Waiter shift settled and accepted.', 'የአስተናጋጁ ፈረቃ ሂሳብ ተዘግቷል።'));
    if (result.ok) {
      setReturnedQuantity('0');
      setCollectedCash('');
      setVarianceReason('');
    }
  };

  return (
    <section className="rounded-xl border border-amber-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex items-start gap-3 border-b border-amber-100 bg-amber-50/70 px-5 py-4 sm:px-6">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
          <Coins className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-base font-bold text-slate-950">{label('Bono & Cash Handover', 'የቦኖ እና ገንዘብ ርክክብ')}</h2>
          <p className="mt-1 text-xs text-slate-600">
            {mode === 'owner'
              ? label('Issue the shift float to a cashier. They accept it at the cash desk.', 'ለካሸሩ የፈረቃ መነሻ ገንዘብ እና ቦኖ ይመድቡ።')
              : label('Accept your float, issue waiter bonos, then close each waiter shift.', 'የመነሻ ገንዘብን ይቀበሉ፣ ቦኖ ለአስተናጋጅ ይስጡ፣ ፈረቃውንም ይዝጉ።')}
          </p>
        </div>
      </div>

      {message && (
        <div role="status" className={`mx-5 mt-4 rounded-lg border px-3 py-2 text-xs sm:mx-6 ${message.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-900'}`}>
          {message.text}
        </div>
      )}

      {mode === 'owner' ? (
        <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.8fr)]">
          <form onSubmit={submitAllocation} className="space-y-3">
            <label className="block text-xs font-semibold text-slate-700">
              {label('Cashier (LOV)', 'ካሸር (LOV)')}
              <select value={cashierId || cashiers[0]?.id || ''} onChange={(event) => setCashierId(event.target.value)} required className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400">
                <option value="" disabled>{label('Select cashier', 'ካሸር ይምረጡ')}</option>
                {cashiers.map((cashier) => <option key={cashier.id} value={cashier.id}>{cashier.name}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-slate-700">
                {label('Bono quantity', 'የቦኖ ብዛት')}
                <input type="number" min="0" step="1" value={bonoQuantity} onChange={(event) => setBonoQuantity(event.target.value)} inputMode="numeric" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm" placeholder="0" />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                {label('Value per bono (ETB)', 'የአንድ ቦኖ ዋጋ (ብር)')}
                <input type="number" min="0" step="0.01" value={bonoValue} onChange={(event) => setBonoValue(event.target.value)} inputMode="decimal" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm" placeholder="0.00" />
              </label>
            </div>
            <label className="block text-xs font-semibold text-slate-700">
              {label('Starting cash (ETB)', 'የመነሻ ጥሬ ገንዘብ (ብር)')}
              <input type="number" min="0" step="0.01" value={startingCash} onChange={(event) => setStartingCash(event.target.value)} inputMode="decimal" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm" placeholder="0.00" />
            </label>
            <button type="submit" disabled={cashiers.length === 0} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-amber-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50">
              <ArrowUpFromLine className="h-4 w-4" aria-hidden="true" />{label('Confirm allocation', 'ምደባውን አረጋግጥ')}
            </button>
          </form>
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">{label('Recent assignments', 'የቅርብ ምደባዎች')}</h3>
            {entries.filter((entry) => entry.eventType === 'allocation').slice(0, 5).map((entry) => (
              <div key={entry.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">{entry.cashierName}</p>
                  <p className="mt-0.5 text-slate-500">{entry.bonoQuantity} bonos · {formatETB(entry.startingCash ?? 0)} cash</p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${entry.status === 'Accepted' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>{entry.status === 'Accepted' ? label('Accepted', 'ተቀባይነት አግኝቷል') : label('Awaiting', 'በመጠባበቅ ላይ')}</span>
              </div>
            ))}
            {entries.filter((entry) => entry.eventType === 'allocation').length === 0 && <p className="rounded-lg bg-slate-50 px-3 py-4 text-xs text-slate-500">{label('No allocations yet.', 'ምንም ምደባ የለም።')}</p>}
          </div>
        </div>
      ) : (
        <div className="space-y-5 p-5 sm:p-6">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600"><Coins className="h-4 w-4 text-emerald-700" aria-hidden="true" />{label('Bono stock', 'የቦኖ ክምችት')}</div>
              <div className="mt-1.5 font-mono text-xl font-bold tabular-nums text-slate-950">{Math.max(0, cashierStock)}</div>
            </div>
            <div className="rounded-lg border border-sky-200 bg-sky-50 p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600"><Banknote className="h-4 w-4 text-sky-700" aria-hidden="true" />{label('Shift cash balance', 'የፈረቃ ገንዘብ ባላንስ')}</div>
              <div className="mt-1.5 font-mono text-xl font-bold tabular-nums text-slate-950">{formatETB(shiftCashBalance)}</div>
            </div>
          </div>

          {pendingAllocations.length > 0 && <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">{label('Awaiting your receipt', 'ርክክብዎን የሚጠብቁ')}</h3>
            {pendingAllocations.map((entry) => <div key={entry.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
              <div className="text-xs"><span className="font-bold text-slate-900">{entry.createdBy}</span><span className="ml-2 text-slate-600">{entry.bonoQuantity} bonos · {formatETB(entry.startingCash ?? 0)} starting cash</span></div>
              <button type="button" onClick={() => feedback(acceptBonoAllocation(entry.id), label('Receipt accepted.', 'ርክክቡ ተቀብሏል።'))} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800"><CheckCircle2 className="h-4 w-4" aria-hidden="true" />{label('Accept receipt', 'ርክክብ ተቀበል')}</button>
            </div>)}
          </div>}

          <div className="grid gap-5 lg:grid-cols-2">
            <form onSubmit={submitIssue} className="space-y-3 rounded-lg border border-slate-200 p-4">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900"><ArrowUpFromLine className="h-4 w-4 text-amber-700" aria-hidden="true" />{label('Issue bonos to waiter', 'ለአስተናጋጅ ቦኖ ስጥ')}</h3>
              <label className="block text-xs font-semibold text-slate-700">{label('Waiter (LOV)', 'አስተናጋጅ (LOV)')}
                <select value={waiterId || waiters[0]?.id || ''} onChange={(event) => setWaiterId(event.target.value)} required className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm">
                  <option value="" disabled>{label('Select waiter', 'አስተናጋጅ ይምረጡ')}</option>
                  {waiters.map((waiter) => <option key={waiter.id} value={waiter.id}>{waiter.name}</option>)}
                </select>
              </label>
              <div className="flex gap-3">
                <label className="min-w-0 flex-1 text-xs font-semibold text-slate-700">{label('Quantity', 'ብዛት')}
                  <input type="number" min="1" step="1" required value={issueQuantity} onChange={(event) => setIssueQuantity(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm" placeholder="0" />
                </label>
                <button type="submit" disabled={waiters.length === 0 || cashierStock <= 0} className="mt-5 inline-flex shrink-0 items-center gap-2 rounded-lg bg-amber-500 px-3 py-2.5 text-xs font-bold text-amber-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"><ArrowUpFromLine className="h-4 w-4" aria-hidden="true" />{label('Issue', 'ስጥ')}</button>
              </div>
              <div className="flex flex-wrap gap-2">
                {waiterOptions.filter((waiter) => waiter.held > 0).map((waiter) => <span key={waiter.id} className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">{waiter.name}: {waiter.held} {label('held', 'በእጅ')}</span>)}
                {waiterOptions.every((waiter) => waiter.held <= 0) && <span className="text-[11px] text-slate-500">{label('No waiter bonos currently held.', 'በአስተናጋጅ እጅ ያለ ቦኖ የለም።')}</span>}
              </div>
            </form>

            <form onSubmit={submitSettlement} className="space-y-3 rounded-lg border border-slate-200 p-4">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900"><RotateCcw className="h-4 w-4 text-sky-700" aria-hidden="true" />{label('End-of-shift settlement', 'የፈረቃ መጨረሻ ሂሳብ')}</h3>
              <label className="block text-xs font-semibold text-slate-700">{label('Waiter (LOV)', 'አስተናጋጅ (LOV)')}
                <select value={waiterId || waiters[0]?.id || ''} onChange={(event) => setWaiterId(event.target.value)} required className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm">
                  <option value="" disabled>{label('Select waiter', 'አስተናጋጅ ይምረጡ')}</option>
                  {waiterOptions.filter((waiter) => waiter.held > 0).map((waiter) => <option key={waiter.id} value={waiter.id}>{waiter.name} · {waiter.held} held</option>)}
                  {waiterOptions.filter((waiter) => waiter.held <= 0).map((waiter) => <option key={waiter.id} value={waiter.id} disabled>{waiter.name} · 0 held</option>)}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-semibold text-slate-700">{label('Returned unused', 'ያልተጠቀሙ የተመለሱ')}
                  <input type="number" min="0" max={heldBonos} step="1" value={returnedQuantity} onChange={(event) => setReturnedQuantity(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm" />
                </label>
                <label className="block text-xs font-semibold text-slate-700">{label('Collected cash (ETB)', 'የተሰበሰበ ገንዘብ (ብር)')}
                  <input type="number" min="0" step="0.01" required value={collectedCash} onChange={(event) => setCollectedCash(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm" placeholder="0.00" />
                </label>
              </div>
              <div className="grid grid-cols-4 gap-2 rounded-lg bg-slate-50 p-3 text-[11px]">
                <div><div className="text-slate-500">{label('Issued bonos', 'የተሰጡ ቦኖዎች')}</div><div className="mt-1 font-mono font-bold text-slate-900">{heldBonos}</div></div>
                <div><div className="text-slate-500">{label('Used bonos', 'የተጠቀሙ')}</div><div className="mt-1 font-mono font-bold text-slate-900">{usedBonos}</div></div>
                <div><div className="text-slate-500">{label('Expected cash', 'የሚጠበቅ')}</div><div className="mt-1 font-mono font-bold text-slate-900">{formatETB(expectedCash)}</div></div>
                <div><div className="text-slate-500">{label('Variance', 'ልዩነት')}</div><div className={`mt-1 font-mono font-bold ${settlementVariance === null || settlementVariance === 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{settlementVariance === null ? '—' : formatETB(settlementVariance)}</div></div>
              </div>
              {settlementVariance !== null && settlementVariance !== 0 && <fieldset className="space-y-2">
                <legend className="text-xs font-semibold text-slate-700">{label('Variance reason (required)', 'የልዩነት ምክንያት (ግዴታ)')}</legend>
                <div className="flex flex-wrap gap-1.5">
                  {VARIANCE_REASONS.map((reason) => <button key={reason} type="button" onClick={() => setVarianceReason(reason)} aria-pressed={varianceReason === reason} className={`rounded-full border px-2.5 py-1.5 text-[10px] font-semibold ${varianceReason === reason ? 'border-amber-500 bg-amber-100 text-amber-950' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>{reason}</button>)}
                </div>
                <select required value={varianceReason} onChange={(event) => setVarianceReason(event.target.value as BonoVarianceReason | '')} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">
                  <option value="">{label('Select a reason', 'ምክንያት ይምረጡ')}</option>
                  {VARIANCE_REASONS.map((reason) => <option key={reason} value={reason}>{reason}</option>)}
                </select>
              </fieldset>}
              <button type="submit" disabled={!selectedWaiter || heldBonos <= 0 || Number(returnedQuantity) > heldBonos} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"><ArrowDownToLine className="h-4 w-4" aria-hidden="true" />{label('Settle & Accept', 'ሂሳብ ዝጋ እና ተቀበል')}</button>
            </form>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700">{label('Recent bono handovers', 'የቅርብ የቦኖ ርክክቦች')}</div>
            {recentEntries.length === 0 ? <p className="px-4 py-4 text-xs text-slate-500">{label('No handover activity yet.', 'የርክክብ እንቅስቃሴ የለም።')}</p> : <ul className="divide-y divide-slate-100">
              {recentEntries.map((entry: BonoHandoverEntry) => <li key={entry.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-xs">
                <div><span className="font-semibold text-slate-800">{entry.eventType === 'allocation' ? `${entry.createdBy} → ${entry.cashierName}` : `${entry.cashierName} → ${entry.waiterName ?? 'Waiter'}`}</span><span className="ml-2 text-slate-500">{entry.eventType === 'settlement' ? `${entry.usedBonos ?? 0} used · ${entry.returnedUnusedQuantity ?? 0} returned` : `${entry.bonoQuantity} bonos`}</span></div>
                <div className="flex items-center gap-2 font-mono tabular-nums"><span className={entry.variance && entry.variance !== 0 ? 'text-rose-700' : 'text-slate-600'}>{entry.eventType === 'settlement' ? `${formatETB(entry.collectedCash ?? 0)}${entry.variance ? ` · Δ ${formatETB(entry.variance)}` : ''}` : entry.status}</span>{entry.varianceReason && <span className="rounded-full bg-rose-50 px-2 py-1 font-sans text-[10px] text-rose-800">{entry.varianceReason}</span>}</div>
              </li>)}
            </ul>}
          </div>
        </div>
      )}
    </section>
  );
};
