import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowRightLeft,
  ArrowUpFromLine,
  Banknote,
  CheckCircle2,
  Coins,
  CreditCard,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useHotel } from '../../context/HotelContext';
import { BonoHandoverEntry, BonoVarianceReason, PaymentMethod } from '../../types/hotel';
import {
  computeCashierBonoStockByDenom,
  computeWaiterBonoStockByDenom,
  computeWaiterFloatAccountability,
  formatDenominationSummary,
  getEntryDenominations,
  normalizeDenominationLines,
  roundBonoAmount,
  STANDARD_BONO_VALUES,
} from '../../utils/bonoUtils';
import { formatETB, getTodayISO } from '../../utils/ethiopianCalendar';

const VARIANCE_REASONS: BonoVarianceReason[] = [
  'Voided/Cancelled',
  'Shortage',
  'Over',
  'Pending Return',
];

const QUICK_QUANTITIES = [5, 10, 20, 50, 100];
const CUSTOM_BONO_VALUES_STORAGE_KEY = 'srh_custom_bono_values_v1';

type PanelMode = 'owner' | 'cashier';
type PanelSection =
  | 'allocation'
  | 'issue_replenish'
  | 'transfer_credit'
  | 'settlement_rollover'
  | 'all';

type TransferCreditChannel =
  | 'Bank Transfer'
  | 'Telebirr'
  | 'CBE Birr'
  | 'Approved Credit Voucher';

function loadSavedBonoValues(): number[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_BONO_VALUES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((val) => roundBonoAmount(Number(val)))
      .filter((val) => Number.isFinite(val) && val > 0);
  } catch {
    return [];
  }
}

function saveCustomBonoValues(values: number[]): void {
  try {
    window.localStorage.setItem(CUSTOM_BONO_VALUES_STORAGE_KEY, JSON.stringify(values));
  } catch {
    // Ignore storage quota errors
  }
}

export const BonoHandoverPanel: React.FC<{ mode: PanelMode; section?: PanelSection }> = ({
  mode,
  section = 'all',
}) => {
  const {
    activeUser,
    db,
    language,
    createBonoAllocation,
    acceptBonoAllocation,
    issueWaiterBonos,
    replenishWaiterBonos,
    rolloverWaiterBonos,
    settleWaiterBonos,
  } = useHotel();

  const today = getTodayISO();
  const cashiers = useMemo(
    () => db.users.filter((user) => user.active && user.role === 'cashier'),
    [db.users]
  );
  const waiters = useMemo(() => {
    const candidates = new Map<string, { id: string; name: string }>();
    db.users
      .filter((user) => user.active && user.role === 'waiter')
      .forEach((user) => candidates.set(user.id, { id: user.id, name: user.name }));
    db.employees
      .filter(
        (employee) =>
          employee.status === 'Active' &&
          /waiter|waitress|አስተናጋጅ/i.test(employee.roleTitle)
      )
      .forEach((employee) =>
        candidates.set(employee.id, { id: employee.id, name: employee.name })
      );
    return Array.from(candidates.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [db.users, db.employees]);
  const entries = db.bonoHandoverEntries ?? [];

  const [savedCustomValues, setSavedCustomValues] = useState<number[]>(loadSavedBonoValues);
  const configuredBonoValues = useMemo(() => {
    const set = new Set<number>([...STANDARD_BONO_VALUES, ...savedCustomValues]);
    for (const entry of entries) {
      for (const line of getEntryDenominations(entry)) {
        if (line.bonoValue > 0) set.add(line.bonoValue);
      }
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [entries, savedCustomValues]);

  // Owner / Manager allocation state
  const [cashierId, setCashierId] = useState('');
  const [allocValueChoice, setAllocValueChoice] = useState<string>('50');
  const [allocCustomValue, setAllocCustomValue] = useState('');
  const [allocQtyInput, setAllocQtyInput] = useState('');
  const [allocBatchLines, setAllocBatchLines] = useState<
    Array<{ bonoValue: number; quantity: number }>
  >([]);
  const [startingCash, setStartingCash] = useState('');

  // Cashier Opening Float issuance state
  const [issueWaiterId, setIssueWaiterId] = useState('');
  const [issueDenomChoice, setIssueDenomChoice] = useState<string>('');
  const [issueQtyInput, setIssueQtyInput] = useState('');
  const [issueBatchLines, setIssueBatchLines] = useState<
    Array<{ bonoValue: number; quantity: number }>
  >([]);

  // Cashier Cash Replenishment state
  const [cashRepWaiterId, setCashRepWaiterId] = useState('');
  const [cashRepDenomChoice, setCashRepDenomChoice] = useState<string>('50');
  const [cashRepQtyInput, setCashRepQtyInput] = useState('');
  const [cashRepBatchLines, setCashRepBatchLines] = useState<
    Array<{ bonoValue: number; quantity: number }>
  >([]);
  const [cashRepCollected, setCashRepCollected] = useState('');
  const [cashRepNotes, setCashRepNotes] = useState('');

  // Cashier Transfer / Telebirr / Approved Credit Voucher Replenishment state
  const [tcWaiterId, setTcWaiterId] = useState('');
  const [tcChannel, setTcChannel] = useState<TransferCreditChannel>('Telebirr');
  const [tcCreditParty, setTcCreditParty] = useState('');
  const [tcVoucherRef, setTcVoucherRef] = useState('');
  const [tcDenomChoice, setTcDenomChoice] = useState<string>('50');
  const [tcQtyInput, setTcQtyInput] = useState('');
  const [tcBatchLines, setTcBatchLines] = useState<
    Array<{ bonoValue: number; quantity: number }>
  >([]);
  const [tcCollected, setTcCollected] = useState('');
  const [tcNotes, setTcNotes] = useState('');

  // Shift Closing Rollover state
  const [rollFromWaiterId, setRollFromWaiterId] = useState('');
  const [rollToWaiterId, setRollToWaiterId] = useState('');
  const [rollDenomChoice, setRollDenomChoice] = useState<string>('');
  const [rollQtyInput, setRollQtyInput] = useState('');
  const [rollBatchLines, setRollBatchLines] = useState<
    Array<{ bonoValue: number; quantity: number }>
  >([]);
  const [rollNotes, setRollNotes] = useState('');

  // Cashier End-of-Shift Settlement state
  const [settleWaiterId, setSettleWaiterId] = useState('');
  const [returnedByDenom, setReturnedByDenom] = useState<Record<string, string>>({});
  const [collectedCash, setCollectedCash] = useState('');
  const [varianceReason, setVarianceReason] = useState<BonoVarianceReason | ''>('');

  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const label = (en: string, am: string) => (language === 'am' ? am : en);
  const feedback = (result: { ok: boolean; error?: string }, successText: string) => {
    setMessage({
      ok: result.ok,
      text: result.ok
        ? successText
        : result.error ?? label('Unable to complete handover.', 'ርክክቡን ማጠናቀቅ አልተቻለም።'),
    });
  };

  // Derived Cashier metrics
  const cashierEntries = useMemo(
    () => entries.filter((entry) => entry.cashierId === activeUser.id),
    [entries, activeUser.id]
  );
  const pendingAllocations = useMemo(
    () =>
      entries.filter(
        (entry) =>
          entry.eventType === 'allocation' &&
          entry.status === 'Pending Cashier Acceptance' &&
          entry.cashierId === activeUser.id
      ),
    [entries, activeUser.id]
  );
  const cashierStockByDenom = useMemo(
    () => computeCashierBonoStockByDenom(entries, activeUser.id),
    [entries, activeUser.id]
  );
  const availableStockDenoms = useMemo(
    () =>
      Array.from(cashierStockByDenom.entries()).map(([bonoValue, quantity]) => ({
        bonoValue,
        quantity,
      })),
    [cashierStockByDenom]
  );
  const totalCashierStockQty = useMemo(
    () => availableStockDenoms.reduce((sum, item) => sum + item.quantity, 0),
    [availableStockDenoms]
  );
  const totalCashierStockValue = useMemo(
    () =>
      roundBonoAmount(
        availableStockDenoms.reduce((sum, item) => sum + item.quantity * item.bonoValue, 0)
      ),
    [availableStockDenoms]
  );

  const shiftCashBalance = useMemo(
    () =>
      roundBonoAmount(
        cashierEntries
          .filter((entry) => entry.date === today)
          .reduce((sum, entry) => {
            if (entry.eventType === 'allocation' && entry.status === 'Accepted') {
              return sum + (entry.startingCash ?? 0);
            }
            if (entry.eventType === 'settlement') {
              return sum + (entry.collectedCash ?? 0);
            }
            if (entry.eventType === 'replenish_cash') {
              return sum + (entry.collectedCash ?? entry.expectedCash ?? 0);
            }
            if (entry.eventType === 'replenish_transfer_credit' && !entry.creditParty) {
              return sum + (entry.collectedCash ?? 0);
            }
            return sum;
          }, 0)
      ),
    [cashierEntries, today]
  );

  // Live Waiter Float Accountability summaries for today
  const waiterSummaries = useMemo(
    () =>
      waiters.map((w) => computeWaiterFloatAccountability(entries, w.id, w.name, today)),
    [waiters, entries, today]
  );

  const activeIssueDenomValue = useMemo(() => {
    const parsed = Number(issueDenomChoice);
    if (
      issueDenomChoice &&
      Number.isFinite(parsed) &&
      availableStockDenoms.some((d) => d.bonoValue === parsed)
    ) {
      return parsed;
    }
    return availableStockDenoms[0]?.bonoValue ?? 0;
  }, [issueDenomChoice, availableStockDenoms]);

  // Waiters with overall denomination-tracked held bonos (across shift)
  const waiterOptions = useMemo(
    () =>
      waiters.map((waiter) => {
        const heldMap = computeWaiterBonoStockByDenom(entries, activeUser.id, waiter.id);
        const heldLines = Array.from(heldMap.entries()).map(([bonoValue, quantity]) => ({
          bonoValue,
          quantity,
        }));
        const totalHeld = heldLines.reduce((sum, l) => sum + l.quantity, 0);
        const totalHeldValue = roundBonoAmount(
          heldLines.reduce((sum, l) => sum + l.quantity * l.bonoValue, 0)
        );
        return {
          ...waiter,
          heldMap,
          heldLines,
          held: totalHeld,
          heldValue: totalHeldValue,
        };
      }),
    [waiters, entries, activeUser.id]
  );

  const activeIssueWaiterId = issueWaiterId || waiters[0]?.id || '';
  const activeCashRepWaiterId =
    cashRepWaiterId || waiterOptions.find((w) => w.held > 0)?.id || waiters[0]?.id || '';
  const activeTcWaiterId =
    tcWaiterId || waiterOptions.find((w) => w.held > 0)?.id || waiters[0]?.id || '';

  const activeRollFromWaiter = useMemo(() => {
    if (rollFromWaiterId) {
      const found = waiterOptions.find((w) => w.id === rollFromWaiterId);
      if (found) return found;
    }
    return waiterOptions.find((w) => w.held > 0) ?? waiterOptions[0];
  }, [waiterOptions, rollFromWaiterId]);
  const activeRollFromId = activeRollFromWaiter?.id ?? '';
  const activeRollToId = useMemo(() => {
    if (rollToWaiterId && rollToWaiterId !== activeRollFromId) return rollToWaiterId;
    return waiters.find((w) => w.id !== activeRollFromId)?.id ?? '';
  }, [rollToWaiterId, waiters, activeRollFromId]);

  const rollHeldLines = activeRollFromWaiter?.heldLines ?? [];
  const activeRollDenomValue = useMemo(() => {
    const parsed = Number(rollDenomChoice);
    if (
      rollDenomChoice &&
      Number.isFinite(parsed) &&
      rollHeldLines.some((d) => d.bonoValue === parsed)
    ) {
      return parsed;
    }
    return rollHeldLines[0]?.bonoValue ?? 0;
  }, [rollDenomChoice, rollHeldLines]);

  const activeSettleWaiter = useMemo(() => {
    if (settleWaiterId) {
      const found = waiterOptions.find((w) => w.id === settleWaiterId);
      if (found) return found;
    }
    return waiterOptions.find((w) => w.held > 0) ?? waiterOptions[0];
  }, [waiterOptions, settleWaiterId]);

  const activeSettleWaiterId = activeSettleWaiter?.id ?? '';
  const settleHeldLines = activeSettleWaiter?.heldLines ?? [];

  useEffect(() => {
    const nextMap: Record<string, string> = {};
    for (const line of settleHeldLines) {
      nextMap[String(line.bonoValue)] = '0';
    }
    setReturnedByDenom(nextMap);
    setCollectedCash('');
    setVarianceReason('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSettleWaiterId]);

  useEffect(() => {
    setRollBatchLines([]);
    setRollQtyInput('');
  }, [activeRollFromId]);

  const settlementPreview = useMemo(() => {
    let hasValidationError = false;
    const rows = settleHeldLines.map((line) => {
      const key = String(line.bonoValue);
      const rawStr = returnedByDenom[key] ?? '0';
      const parsed = rawStr.trim() === '' ? 0 : Number(rawStr);
      const invalid = !Number.isInteger(parsed) || parsed < 0 || parsed > line.quantity;
      if (invalid) hasValidationError = true;
      const safeReturned = invalid
        ? Math.min(Math.max(0, Math.floor(parsed || 0)), line.quantity)
        : parsed;
      const usedBonos = line.quantity - safeReturned;
      const expectedCash = roundBonoAmount(usedBonos * line.bonoValue);
      return {
        bonoValue: line.bonoValue,
        issued: line.quantity,
        rawReturned: rawStr,
        invalid,
        returned: safeReturned,
        usedBonos,
        expectedCash,
      };
    });

    const totalIssued = rows.reduce((s, r) => s + r.issued, 0);
    const totalReturned = rows.reduce((s, r) => s + r.returned, 0);
    const totalUsed = rows.reduce((s, r) => s + r.usedBonos, 0);
    const totalExpectedCash = roundBonoAmount(rows.reduce((s, r) => s + r.expectedCash, 0));
    const collectedTrimmed = collectedCash.trim();
    const collectedNum = collectedTrimmed === '' ? null : Number(collectedTrimmed);
    const validCollected =
      collectedNum !== null && Number.isFinite(collectedNum) && collectedNum >= 0;
    const variance =
      validCollected && collectedNum !== null
        ? roundBonoAmount(collectedNum - totalExpectedCash)
        : null;

    return {
      rows,
      hasValidationError,
      totalIssued,
      totalReturned,
      totalUsed,
      totalExpectedCash,
      validCollected,
      variance,
    };
  }, [settleHeldLines, returnedByDenom, collectedCash]);

  const recentEntries = useMemo(() => entries.slice(0, 12), [entries]);

  // Helpers for Owner denomination builder
  const activeAllocValueNum =
    allocValueChoice === '__custom__'
      ? roundBonoAmount(Number(allocCustomValue || 0))
      : roundBonoAmount(Number(allocValueChoice || 0));

  const pendingAllocLines = useMemo(() => {
    const qty = Number(allocQtyInput);
    if (activeAllocValueNum > 0 && Number.isInteger(qty) && qty > 0) {
      return normalizeDenominationLines([
        ...allocBatchLines,
        { bonoValue: activeAllocValueNum, quantity: qty },
      ]);
    }
    return allocBatchLines;
  }, [allocBatchLines, activeAllocValueNum, allocQtyInput]);

  // Helpers for Cashier Issuance builder
  const pendingIssueLines = useMemo(() => {
    const qty = Number(issueQtyInput);
    if (activeIssueDenomValue > 0 && Number.isInteger(qty) && qty > 0) {
      return normalizeDenominationLines([
        ...issueBatchLines,
        { bonoValue: activeIssueDenomValue, quantity: qty },
      ]);
    }
    return issueBatchLines;
  }, [issueBatchLines, activeIssueDenomValue, issueQtyInput]);

  // Helpers for Cash Replenishment builder
  const cashRepValNum = roundBonoAmount(Number(cashRepDenomChoice || 0));
  const pendingCashRepLines = useMemo(() => {
    const qty = Number(cashRepQtyInput);
    if (cashRepValNum > 0 && Number.isInteger(qty) && qty > 0) {
      return normalizeDenominationLines([
        ...cashRepBatchLines,
        { bonoValue: cashRepValNum, quantity: qty },
      ]);
    }
    return cashRepBatchLines;
  }, [cashRepBatchLines, cashRepValNum, cashRepQtyInput]);
  const cashRepFaceValue = useMemo(
    () =>
      roundBonoAmount(
        pendingCashRepLines.reduce((s, l) => s + l.quantity * l.bonoValue, 0)
      ),
    [pendingCashRepLines]
  );

  // Helpers for Transfer / Credit Replenishment builder
  const tcValNum = roundBonoAmount(Number(tcDenomChoice || 0));
  const pendingTcLines = useMemo(() => {
    const qty = Number(tcQtyInput);
    if (tcValNum > 0 && Number.isInteger(qty) && qty > 0) {
      return normalizeDenominationLines([
        ...tcBatchLines,
        { bonoValue: tcValNum, quantity: qty },
      ]);
    }
    return tcBatchLines;
  }, [tcBatchLines, tcValNum, tcQtyInput]);
  const tcFaceValue = useMemo(
    () =>
      roundBonoAmount(pendingTcLines.reduce((s, l) => s + l.quantity * l.bonoValue, 0)),
    [pendingTcLines]
  );

  // Helpers for Shift Rollover builder
  const pendingRollLines = useMemo(() => {
    const qty = Number(rollQtyInput);
    if (activeRollDenomValue > 0 && Number.isInteger(qty) && qty > 0) {
      return normalizeDenominationLines([
        ...rollBatchLines,
        { bonoValue: activeRollDenomValue, quantity: qty },
      ]);
    }
    return rollBatchLines;
  }, [rollBatchLines, activeRollDenomValue, rollQtyInput]);

  if (mode === 'owner' && activeUser.role !== 'owner' && activeUser.role !== 'manager') return null;
  if (mode === 'cashier' && activeUser.role !== 'cashier') return null;

  const saveCustomPresetIfNeeded = (val: number) => {
    if (val > 0 && !configuredBonoValues.includes(val)) {
      const next = Array.from(new Set([...savedCustomValues, val])).sort((a, b) => a - b);
      setSavedCustomValues(next);
      saveCustomBonoValues(next);
    }
  };

  const handleAddAllocLine = () => {
    const val = activeAllocValueNum;
    const qty = Number(allocQtyInput);
    if (!Number.isFinite(val) || val <= 0) {
      setMessage({
        ok: false,
        text: label('Enter a valid bono value greater than zero ETB.', 'ከዜሮ በላይ የሆነ የቦኖ ዋጋ ያስገቡ።'),
      });
      return;
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      setMessage({
        ok: false,
        text: label('Enter a whole bono quantity greater than zero.', 'ከዜሮ በላይ ሙሉ የቦኖ ብዛት ያስገቡ።'),
      });
      return;
    }
    saveCustomPresetIfNeeded(val);
    setAllocBatchLines((prev) => normalizeDenominationLines([...prev, { bonoValue: val, quantity: qty }]));
    if (allocValueChoice === '__custom__') {
      setAllocValueChoice(String(val));
      setAllocCustomValue('');
    }
    setAllocQtyInput('');
    setMessage(null);
  };

  const allocTotalBonos = pendingAllocLines.reduce((s, l) => s + l.quantity, 0);
  const allocTotalFaceValue = roundBonoAmount(
    pendingAllocLines.reduce((s, l) => s + l.quantity * l.bonoValue, 0)
  );

  const submitAllocation = (event: React.FormEvent) => {
    event.preventDefault();
    const targetCashierId = cashierId || cashiers[0]?.id || '';
    const qtyInputNum = Number(allocQtyInput || 0);
    if (allocQtyInput.trim() !== '' && (!Number.isInteger(qtyInputNum) || qtyInputNum < 0)) {
      setMessage({
        ok: false,
        text: label('Bono quantity must be a whole number.', 'የቦኖ ብዛት ሙሉ ቁጥር መሆን አለበት።'),
      });
      return;
    }
    if (activeAllocValueNum > 0 && qtyInputNum > 0) {
      saveCustomPresetIfNeeded(activeAllocValueNum);
    }

    const result = createBonoAllocation({
      date: today,
      cashierId: targetCashierId,
      lines: pendingAllocLines,
      startingCash: Number(startingCash || 0),
    });

    feedback(
      result,
      label('Allocation sent to cashier for acceptance.', 'ምደባው ለካሸሩ ማረጋገጫ ተልኳል።')
    );
    if (result.ok) {
      setAllocBatchLines([]);
      setAllocQtyInput('');
      setAllocCustomValue('');
      setStartingCash('');
    }
  };

  const getStagedQtyForDenom = (denomVal: number) =>
    issueBatchLines.find((l) => l.bonoValue === denomVal)?.quantity ?? 0;
  const activeDenomTotalStock = cashierStockByDenom.get(activeIssueDenomValue) ?? 0;
  const activeDenomRemainingToAdd = Math.max(
    0,
    activeDenomTotalStock - getStagedQtyForDenom(activeIssueDenomValue)
  );

  const handleAddIssueLine = () => {
    const val = activeIssueDenomValue;
    const qty = Number(issueQtyInput);
    if (!val || val <= 0) {
      setMessage({
        ok: false,
        text: label('Select an available bono denomination.', 'ያለ የቦኖ ዋጋ ይምረጡ።'),
      });
      return;
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      setMessage({
        ok: false,
        text: label('Enter a whole quantity greater than zero.', 'ከዜሮ በላይ ሙሉ ብዛት ያስገቡ።'),
      });
      return;
    }
    if (getStagedQtyForDenom(val) + qty > activeDenomTotalStock) {
      setMessage({
        ok: false,
        text: label(
          `Only ${activeDenomRemainingToAdd} × ${val} ETB bonos remaining to issue.`,
          `${activeDenomRemainingToAdd} × ${val} ብር ቦኖዎች ብቻ ይገኛሉ።`
        ),
      });
      return;
    }
    setIssueBatchLines((prev) =>
      normalizeDenominationLines([...prev, { bonoValue: val, quantity: qty }])
    );
    setIssueQtyInput('');
    setMessage(null);
  };

  const submitIssue = (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeIssueWaiterId) {
      setMessage({ ok: false, text: label('Select an active waiter.', 'ንቁ አስተናጋጅ ይምረጡ።') });
      return;
    }
    const result = issueWaiterBonos({
      date: today,
      waiterId: activeIssueWaiterId,
      lines: pendingIssueLines,
    });
    feedback(result, label('Opening float bonos issued to waiter.', 'የመነሻ ቦኖ ለአስተናጋጁ ተሰጥቷል።'));
    if (result.ok) {
      setIssueBatchLines([]);
      setIssueQtyInput('');
    }
  };

  const handleAddCashRepLine = () => {
    const qty = Number(cashRepQtyInput);
    if (!cashRepValNum || cashRepValNum <= 0 || !Number.isInteger(qty) || qty <= 0) {
      setMessage({
        ok: false,
        text: label('Select a denomination and whole quantity > 0.', 'ትክክለኛ ዋጋ እና ብዛት ያስገቡ።'),
      });
      return;
    }
    setCashRepBatchLines((prev) =>
      normalizeDenominationLines([...prev, { bonoValue: cashRepValNum, quantity: qty }])
    );
    setCashRepQtyInput('');
    setMessage(null);
  };

  const submitCashReplenish = (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeCashRepWaiterId) {
      setMessage({ ok: false, text: label('Select an active waiter.', 'ንቁ አስተናጋጅ ይምረጡ።') });
      return;
    }
    const amt = cashRepCollected.trim() ? Number(cashRepCollected) : cashRepFaceValue;
    const result = replenishWaiterBonos({
      date: today,
      waiterId: activeCashRepWaiterId,
      paymentMethod: 'Cash',
      collectedAmount: amt,
      lines: pendingCashRepLines,
      notes: cashRepNotes.trim() || undefined,
    });
    feedback(
      result,
      label(
        `Cash replenishment (${formatETB(amt)}) completed and posted to revenue.`,
        `የጥሬ ገንዘብ ቦኖ ምትክ (${formatETB(amt)}) ተመዝግቦ ወደ ገቢ ገብቷል።`
      )
    );
    if (result.ok) {
      setCashRepBatchLines([]);
      setCashRepQtyInput('');
      setCashRepCollected('');
      setCashRepNotes('');
    }
  };

  const handleAddTcLine = () => {
    const qty = Number(tcQtyInput);
    if (!tcValNum || tcValNum <= 0 || !Number.isInteger(qty) || qty <= 0) {
      setMessage({
        ok: false,
        text: label('Select a denomination and whole quantity > 0.', 'ትክክለኛ ዋጋ እና ብዛት ያስገቡ።'),
      });
      return;
    }
    setTcBatchLines((prev) =>
      normalizeDenominationLines([...prev, { bonoValue: tcValNum, quantity: qty }])
    );
    setTcQtyInput('');
    setMessage(null);
  };

  const submitTransferCreditReplenish = (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeTcWaiterId) {
      setMessage({ ok: false, text: label('Select an active waiter.', 'ንቁ አስተናጋጅ ይምረጡ።') });
      return;
    }
    const isCredit = tcChannel === 'Approved Credit Voucher';
    const method: PaymentMethod = isCredit ? 'Bank Transfer' : tcChannel;
    const amt = tcCollected.trim() ? Number(tcCollected) : tcFaceValue;
    const result = replenishWaiterBonos({
      date: today,
      waiterId: activeTcWaiterId,
      paymentMethod: method,
      isCredit,
      creditParty: isCredit ? tcCreditParty.trim() : undefined,
      voucherRef: tcVoucherRef.trim() || undefined,
      collectedAmount: amt,
      lines: pendingTcLines,
      notes: tcNotes.trim() || undefined,
    });
    feedback(
      result,
      isCredit
        ? label(
            `Approved credit voucher (${formatETB(amt)}) replenished for waiter.`,
            `የተፈቀደ የዱቤ ቦኖ ምትክ (${formatETB(amt)}) ተመዝግቧል።`
          )
        : label(
            `${tcChannel} replenishment (${formatETB(amt)}) completed and posted.`,
            `በ${tcChannel} (${formatETB(amt)}) ቦኖ ምትክ ተመዝግቧል።`
          )
    );
    if (result.ok) {
      setTcBatchLines([]);
      setTcQtyInput('');
      setTcCollected('');
      setTcCreditParty('');
      setTcVoucherRef('');
      setTcNotes('');
    }
  };

  const rollAvailForActiveDenom = activeRollFromWaiter?.heldMap.get(activeRollDenomValue) ?? 0;
  const rollStagedForActiveDenom =
    rollBatchLines.find((l) => l.bonoValue === activeRollDenomValue)?.quantity ?? 0;
  const rollRemainingToAdd = Math.max(0, rollAvailForActiveDenom - rollStagedForActiveDenom);

  const handleAddRollLine = () => {
    const qty = Number(rollQtyInput);
    if (!activeRollDenomValue || !Number.isInteger(qty) || qty <= 0) {
      setMessage({
        ok: false,
        text: label('Enter a valid whole rollover quantity.', 'ትክክለኛ የርክክብ ብዛት ያስገቡ።'),
      });
      return;
    }
    if (rollStagedForActiveDenom + qty > rollAvailForActiveDenom) {
      setMessage({
        ok: false,
        text: label(
          `Only ${rollRemainingToAdd} × ${activeRollDenomValue} ETB bonos remaining to roll over.`,
          `${rollRemainingToAdd} × ${activeRollDenomValue} ብር ቦኖ ብቻ ይቀራል።`
        ),
      });
      return;
    }
    setRollBatchLines((prev) =>
      normalizeDenominationLines([
        ...prev,
        { bonoValue: activeRollDenomValue, quantity: qty },
      ])
    );
    setRollQtyInput('');
    setMessage(null);
  };

  const submitRollover = (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeRollFromId || !activeRollToId || activeRollFromId === activeRollToId) {
      setMessage({
        ok: false,
        text: label(
          'Select distinct outgoing and incoming shift waiters.',
          'የሚወጣ እና የሚገባ የተለያዩ አስተናጋጆችን ይምረጡ።'
        ),
      });
      return;
    }
    const result = rolloverWaiterBonos({
      date: today,
      fromWaiterId: activeRollFromId,
      toWaiterId: activeRollToId,
      lines: pendingRollLines,
      notes: rollNotes.trim() || undefined,
    });
    feedback(
      result,
      label(
        'Shift closing rollover recorded to incoming waiter.',
        'የፈረቃ መጨረሻ የቦኖ ርክክብ ለሚገባው አስተናጋጅ ተላልፏል።'
      )
    );
    if (result.ok) {
      setRollBatchLines([]);
      setRollQtyInput('');
      setRollNotes('');
    }
  };

  const handleAllSold = () => {
    const next: Record<string, string> = {};
    for (const line of settleHeldLines) {
      next[String(line.bonoValue)] = '0';
    }
    setReturnedByDenom(next);
  };

  const handleMatchExpectedCash = () => {
    setCollectedCash(settlementPreview.totalExpectedCash.toFixed(2));
    setVarianceReason('');
  };

  const submitSettlement = (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeSettleWaiterId) return;

    const returnedPayload: Record<string, number> = {};
    for (const line of settleHeldLines) {
      const raw = returnedByDenom[String(line.bonoValue)] ?? '0';
      const parsed = raw.trim() === '' ? 0 : Number(raw);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > line.quantity) {
        setMessage({
          ok: false,
          text: label(
            `Returned ${line.bonoValue} ETB bonos must be between 0 and ${line.quantity}.`,
            `የተመለሰው የ${line.bonoValue} ብር ቦኖ ከ 0 እስከ ${line.quantity} መሆን አለበት።`
          ),
        });
        return;
      }
      returnedPayload[String(line.bonoValue)] = parsed;
    }

    const result = settleWaiterBonos({
      date: today,
      waiterId: activeSettleWaiterId,
      returnedByDenomination: returnedPayload,
      collectedCash: Number(collectedCash || 0),
      varianceReason: varianceReason || undefined,
    });
    feedback(
      result,
      label(
        'Waiter shift settled, unused bonos returned, and cash added to daily balance.',
        'የአስተናጋጁ ሂሳብ ተዘግቷል፣ ያልተጠቀሙ ቦኖዎች ተመልሰዋል፣ ገንዘቡም ወደ ዕለታዊ ባላንስ ገብቷል።'
      )
    );
    if (result.ok) {
      const resetMap: Record<string, string> = {};
      for (const line of settleHeldLines) {
        resetMap[String(line.bonoValue)] = '0';
      }
      setReturnedByDenom(resetMap);
      setCollectedCash('');
      setVarianceReason('');
    }
  };

  const showIssueReplenish = section === 'issue_replenish' || section === 'all';
  const showTransferCredit = section === 'transfer_credit' || section === 'all';
  const showSettlementRollover = section === 'settlement_rollover' || section === 'all';

  const formatEntryEventTitle = (entry: BonoHandoverEntry) => {
    if (entry.eventType === 'allocation') return `${entry.createdBy} → ${entry.cashierName}`;
    if (entry.eventType === 'waiter_issue')
      return `${label('Opening Float', 'መነሻ ቦኖ')}: ${entry.cashierName} → ${entry.waiterName ?? 'Waiter'}`;
    if (entry.eventType === 'replenish_cash')
      return `${label('Cash Replenish', 'በጥሬ ገንዘብ ምትክ')}: ${entry.waiterName ?? 'Waiter'}`;
    if (entry.eventType === 'replenish_transfer_credit')
      return `${entry.creditParty ? label('Credit Voucher', 'ዱቤ ቦኖ') : entry.paymentMethod || 'Transfer'}: ${entry.waiterName ?? 'Waiter'}`;
    if (entry.eventType === 'shift_rollover')
      return `${label('Shift Rollover', 'የፈረቃ ርክክብ')}: ${entry.waiterName ?? 'Waiter'} → ${entry.targetWaiterName ?? 'Waiter'}`;
    if (entry.eventType === 'dropbox_count')
      return `${label('Drop Box', 'ድሮፕ ቦክስ')} (${entry.station ?? 'Station'})`;
    if (entry.eventType === 'bono_exception')
      return `${label('Exception', 'ልዩ ሁኔታ')}: ${entry.exceptionType ?? 'Flagged'}`;
    return `${label('Settlement', 'መዝጊያ')}: ${entry.waiterName ?? 'Waiter'} → ${entry.cashierName}`;
  };

  return (
    <section className="rounded-xl border border-amber-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex items-start gap-3 border-b border-amber-100 bg-amber-50/70 px-5 py-4 sm:px-6">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
          <Coins className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-base font-bold text-slate-900">
            {label('Bono & Cash Handover (Multi-Denomination)', 'የቦኖ እና ገንዘብ ርክክብ (በተለያዩ ዋጋዎች)')}
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            {mode === 'owner'
              ? label(
                  'Configure bono denominations (ETB), assign cashier float & bono stock, and track receipt.',
                  'የቦኖ ዋጋዎችን ይምረጡ ወይም ያስተካክሉ፣ ለካሸሩ መነሻ ገንዘብ እና ቦኖ ይመድቡ።'
                )
              : label(
                  'Accept float by denomination, issue opening float, execute Cash/Transfer/Credit replenishments, rollover & settle shifts.',
                  'ቦኖ በዋጋ ይቀበሉ፣ መነሻ እና ተደጋጋሚ ምትክ ቦኖ ይስጡ፣ የፈረቃ ርክክብ እና መዝጊያ ያከናውኑ።'
                )}
          </p>
        </div>
      </div>

      {message && (
        <div
          role="status"
          className={`mx-5 mt-4 rounded-lg border px-3 py-2 text-xs font-medium sm:mx-6 ${
            message.ok
              ? 'border-emerald-200 bg-[#ECFDF5] text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {message.text}
        </div>
      )}

      {mode === 'owner' ? (
        <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(260px,0.85fr)]">
          <form onSubmit={submitAllocation} className="space-y-4">
            <label className="block text-xs font-semibold text-slate-700">
              {label('Cashier (LOV)', 'ካሸር (LOV)')}
              <select
                value={cashierId || cashiers[0]?.id || ''}
                onChange={(event) => setCashierId(event.target.value)}
                required
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
              >
                <option value="" disabled>
                  {label('Select cashier', 'ካሸር ይምረጡ')}
                </option>
                {cashiers.map((cashier) => (
                  <option key={cashier.id} value={cashier.id}>
                    {cashier.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  {label('Bono Value (LOV) & Quantity', 'የቦኖ ዋጋ (LOV) እና ብዛት')}
                </span>
                <span className="font-mono text-[11px] font-semibold tabular-nums text-[#D97706]">
                  {allocTotalBonos} {label('bonos', 'ቦኖዎች')} · {formatETB(allocTotalFaceValue)}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {configuredBonoValues.map((val) => {
                  const selected = allocValueChoice === String(val);
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAllocValueChoice(String(val))}
                      aria-pressed={selected}
                      className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#D97706] bg-amber-100 text-amber-950'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {val} ETB
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setAllocValueChoice('__custom__')}
                  aria-pressed={allocValueChoice === '__custom__'}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    allocValueChoice === '__custom__'
                      ? 'border-[#D97706] bg-amber-100 text-amber-950'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {label('+ Custom ETB', '+ ሌላ ዋጋ')}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <label className="block text-xs font-semibold text-slate-700">
                  {label('Denomination (LOV)', 'የቦኖ ዋጋ (LOV)')}
                  <select
                    value={allocValueChoice}
                    onChange={(event) => setAllocValueChoice(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-sm"
                  >
                    {configuredBonoValues.map((val) => (
                      <option key={val} value={String(val)}>
                        {val} ETB
                      </option>
                    ))}
                    <option value="__custom__">{label('Custom value (ETB)...', 'ሌላ ዋጋ (ብር)...')}</option>
                  </select>
                </label>

                {allocValueChoice === '__custom__' ? (
                  <label className="block text-xs font-semibold text-slate-700">
                    {label('Custom Value (ETB)', 'ልዩ የቦኖ ዋጋ (ብር)')}
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      value={allocCustomValue}
                      onChange={(event) => setAllocCustomValue(event.target.value)}
                      inputMode="decimal"
                      placeholder="e.g. 250"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-sm"
                    />
                  </label>
                ) : (
                  <div className="flex flex-col justify-end">
                    <span className="text-[11px] font-semibold text-slate-600 mb-1">
                      {label('Quick Qty', 'ፈጣን ብዛት')}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {QUICK_QUANTITIES.slice(0, 4).map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => setAllocQtyInput(String(q))}
                          className={`rounded-md border px-2 py-1.5 font-mono text-xs font-semibold tabular-nums cursor-pointer ${
                            allocQtyInput === String(q)
                              ? 'border-[#4D7C5B] bg-[#ECFDF5] text-[#2E5A3D]'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-end gap-2">
                  <label className="min-w-0 flex-1 text-xs font-semibold text-slate-700">
                    {label('Quantity', 'ብዛት')}
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={allocQtyInput}
                      onChange={(event) => setAllocQtyInput(event.target.value)}
                      inputMode="numeric"
                      placeholder="0"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-sm"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleAddAllocLine}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    {label('Add', 'ጨምር')}
                  </button>
                </div>
              </div>

              {allocBatchLines.length > 0 && (
                <div className="space-y-1.5 border-t border-slate-200 pt-2.5">
                  <p className="text-[11px] font-semibold text-slate-600">
                    {label('Queued denominations', 'የተመረጡ ቦኖዎች')}
                  </p>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {allocBatchLines.map((line) => (
                      <div
                        key={line.bonoValue}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <span className="font-mono font-semibold tabular-nums text-slate-900">
                          {line.quantity} × {line.bonoValue} ETB = {formatETB(line.quantity * line.bonoValue)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setAllocBatchLines((prev) =>
                              prev.filter((l) => l.bonoValue !== line.bonoValue)
                            )
                          }
                          aria-label={`Remove ${line.bonoValue} ETB`}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <label className="block text-xs font-semibold text-slate-700">
              {label('Starting cash float (ETB)', 'የመነሻ ጥሬ ገንዘብ (ብር)')}
              <input
                type="number"
                min="0"
                step="0.01"
                value={startingCash}
                onChange={(event) => setStartingCash(event.target.value)}
                inputMode="decimal"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm"
                placeholder="0.00"
              />
            </label>

            <button
              type="submit"
              disabled={cashiers.length === 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#D97706] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              <ArrowUpFromLine className="h-4 w-4" aria-hidden="true" />
              {label('Confirm allocation', 'ምደባውን አረጋግጥ')}
            </button>
          </form>

          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              {label('Recent assignments', 'የቅርብ ምደባዎች')}
            </h3>
            {entries
              .filter((entry) => entry.eventType === 'allocation')
              .slice(0, 6)
              .map((entry) => {
                const denoms = getEntryDenominations(entry);
                const faceValue = roundBonoAmount(
                  denoms.reduce((s, l) => s + l.quantity * l.bonoValue, 0)
                );
                return (
                  <div
                    key={entry.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{entry.cashierName}</p>
                      <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-600">
                        {denoms.length > 0 ? formatDenominationSummary(denoms) : '0 bonos'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        {label('Bono', 'ቦኖ')}: {formatETB(faceValue)} · {label('Cash', 'ጥሬ ገንዘብ')}:{' '}
                        {formatETB(entry.startingCash ?? 0)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-bold ${
                        entry.status === 'Accepted'
                          ? 'bg-[#ECFDF5] text-[#2E5A3D] border border-emerald-200'
                          : 'bg-amber-50 text-amber-900 border border-amber-200'
                      }`}
                    >
                      {entry.status === 'Accepted'
                        ? label('Accepted', 'ተቀባይነት አግኝቷል')
                        : label('Awaiting', 'በመጠባበቅ ላይ')}
                    </span>
                  </div>
                );
              })}
            {entries.filter((entry) => entry.eventType === 'allocation').length === 0 && (
              <p className="rounded-lg bg-[#F8FAFC] px-3 py-4 text-xs text-slate-500">
                {label('No allocations yet.', 'ምንም ምደባ የለም።')}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5 p-5 sm:p-6">
          {/* Denomination-tracked Bono Stock & Shift Cash KPIs */}
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-emerald-200 bg-[#ECFDF5] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-semibold text-[#2E5A3D]">
                  <Coins className="h-4 w-4 text-[#4D7C5B]" aria-hidden="true" />
                  {label('Cashier Bono Stock by Value', 'የካሸር ቦኖ ክምችት በዋጋ')}
                </span>
                <span className="font-mono text-xs font-bold tabular-nums text-[#2E5A3D]">
                  {totalCashierStockQty} {label('pcs', 'ቁጥር')} · {formatETB(totalCashierStockValue)}
                </span>
              </div>
              {availableStockDenoms.length > 0 ? (
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {availableStockDenoms.map((item) => (
                    <div
                      key={item.bonoValue}
                      className="rounded-md border border-emerald-200 bg-white px-2.5 py-2"
                    >
                      <div className="font-mono text-[11px] font-semibold text-slate-500">
                        {item.bonoValue} ETB
                      </div>
                      <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900">
                        {item.quantity}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-600">
                  {label('No bonos currently in stock.', 'በአሁኑ ጊዜ ምንም ቦኖ የለም።')}
                </p>
              )}
            </div>

            <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-4 flex flex-col justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                <Banknote className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                {label("Today's Shift Bono & Float Cash", 'የዛሬ የቦኖ እና መነሻ ገንዘብ')}
              </div>
              <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
                {formatETB(shiftCashBalance)}
              </div>
              <p className="mt-1 text-[11px] text-slate-600">
                {label(
                  'Includes starting float, cash replenishments, transfer swaps, and settled bonos.',
                  'መነሻ ገንዘብ፣ የጥሬ ገንዘብ ምትክ፣ ትራንስፈር እና የተዘጋ ቦኖ ገቢን ያካትታል።'
                )}
              </p>
            </div>
          </div>

          {/* Pending Allocations */}
          {pendingAllocations.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                {label('Awaiting your receipt', 'ርክክብዎን የሚጠብቁ')}
              </h3>
              {pendingAllocations.map((entry) => {
                const denoms = getEntryDenominations(entry);
                return (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/70 p-3.5"
                  >
                    <div className="text-xs space-y-0.5">
                      <div className="font-bold text-slate-900">
                        {entry.createdBy} · {formatETB(entry.startingCash ?? 0)}{' '}
                        {label('starting cash', 'መነሻ ገንዘብ')}
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-slate-700">
                        {denoms.length > 0 ? formatDenominationSummary(denoms) : '0 bonos'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        feedback(
                          acceptBonoAllocation(entry.id),
                          label('Receipt accepted into denomination stock.', 'ርክክቡ ወደ ስቶክ ተቀብሏል።')
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#4D7C5B] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#3B6448] cursor-pointer"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      {label('Accept receipt', 'ርክክብ ተቀበል')}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* SECTION 1: Opening Float Issuance & Cash Replenishment */}
          {showIssueReplenish && (
            <div className="grid gap-5 lg:grid-cols-2">
              {/* Opening Float Issuance */}
              <form
                onSubmit={submitIssue}
                className="space-y-3.5 rounded-lg border border-slate-200 p-4"
              >
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <ArrowUpFromLine className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                  {label('Opening Float Issuance to Waiter', 'ለአስተናጋጅ የመነሻ ቦኖ መስጫ')}
                </h3>

                <label className="block text-xs font-semibold text-slate-700">
                  {label('Waiter (LOV)', 'አስተናጋጅ (LOV)')}
                  <select
                    value={activeIssueWaiterId}
                    onChange={(event) => setIssueWaiterId(event.target.value)}
                    required
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="" disabled>
                      {label('Select waiter', 'አስተናጋጅ ይምረጡ')}
                    </option>
                    {waiterOptions.map((waiter) => (
                      <option key={waiter.id} value={waiter.id}>
                        {waiter.name}
                        {waiter.held > 0 ? ` (${formatDenominationSummary(waiter.heldLines)})` : ''}
                      </option>
                    ))}
                  </select>
                  {waiters.length === 0 && (
                    <p className="mt-1.5 text-xs font-normal text-amber-800" role="status">
                      {label(
                        'No active waiter found in the staff roster. Add an active staff member with the Waiter role first.',
                        'በሰራተኞች ዝርዝር ውስጥ ንቁ አስተናጋጅ አልተገኘም። መጀመሪያ ንቁ ሰራተኛን በአስተናጋጅ ሚና ያክሉ።'
                      )}
                    </p>
                  )}
                </label>

                <div className="space-y-2 rounded-lg border border-slate-200 bg-[#F8FAFC] p-3">
                  <div className="text-xs font-semibold text-slate-700">
                    {label('Select Bono Value (LOV)', 'የቦኖ ዋጋ ይምረጡ (LOV)')}
                  </div>
                  {availableStockDenoms.length > 0 ? (
                    <>
                      <div className="flex flex-wrap gap-1.5">
                        {availableStockDenoms.map((item) => {
                          const selected = activeIssueDenomValue === item.bonoValue;
                          return (
                            <button
                              key={item.bonoValue}
                              type="button"
                              onClick={() => setIssueDenomChoice(String(item.bonoValue))}
                              aria-pressed={selected}
                              className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs font-bold tabular-nums cursor-pointer ${
                                selected
                                  ? 'border-[#D97706] bg-amber-100 text-amber-950'
                                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {item.bonoValue} ETB ({item.quantity})
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <label className="block text-xs font-semibold text-slate-700">
                          {label('Bono Value (LOV)', 'የቦኖ ዋጋ (LOV)')}
                          <select
                            value={String(activeIssueDenomValue || '')}
                            onChange={(event) => setIssueDenomChoice(event.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-sm"
                          >
                            {availableStockDenoms.map((item) => (
                              <option key={item.bonoValue} value={String(item.bonoValue)}>
                                {item.bonoValue} ETB ({item.quantity} {label('avail', 'ቀሪ')})
                              </option>
                            ))}
                          </select>
                        </label>

                        <div className="flex items-end gap-2">
                          <label className="min-w-0 flex-1 text-xs font-semibold text-slate-700">
                            {label('Qty', 'ብዛት')} ({label('max', 'ከፍተኛ')} {activeDenomRemainingToAdd})
                            <input
                              type="number"
                              min="0"
                              max={activeDenomRemainingToAdd}
                              step="1"
                              value={issueQtyInput}
                              onChange={(event) => setIssueQtyInput(event.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-sm"
                              placeholder="0"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={handleAddIssueLine}
                            disabled={activeDenomRemainingToAdd <= 0}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-50 disabled:opacity-40 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            {label('Add', 'ጨምር')}
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-500">
                          {label('Quick Qty:', 'ፈጣን ብዛት:')}
                        </span>
                        {QUICK_QUANTITIES.filter((q) => q <= activeDenomRemainingToAdd || q <= 20).map(
                          (q) => (
                            <button
                              key={q}
                              type="button"
                              disabled={q > activeDenomRemainingToAdd}
                              onClick={() => setIssueQtyInput(String(q))}
                              className="rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] font-semibold tabular-nums text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            >
                              {q}
                            </button>
                          )
                        )}
                        {activeDenomRemainingToAdd > 0 && (
                          <button
                            type="button"
                            onClick={() => setIssueQtyInput(String(activeDenomRemainingToAdd))}
                            className="rounded-md border border-emerald-300 bg-[#ECFDF5] px-2 py-1 font-mono text-[11px] font-semibold tabular-nums text-[#2E5A3D] hover:bg-emerald-100 cursor-pointer"
                          >
                            {label('All', 'ሁሉም')} ({activeDenomRemainingToAdd})
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-slate-500">
                      {label(
                        'Accept an owner allocation first to issue bonos.',
                        'ቦኖ ለመስጠት መጀመሪያ የባለቤት ምደባን ይቀበሉ።'
                      )}
                    </p>
                  )}

                  {issueBatchLines.length > 0 && (
                    <div className="space-y-1 border-t border-slate-200 pt-2">
                      {issueBatchLines.map((line) => (
                        <div
                          key={line.bonoValue}
                          className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs"
                        >
                          <span className="font-mono font-semibold tabular-nums text-slate-900">
                            {line.quantity} × {line.bonoValue} ETB
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setIssueBatchLines((prev) =>
                                prev.filter((l) => l.bonoValue !== line.bonoValue)
                              )
                            }
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={
                    waiters.length === 0 ||
                    totalCashierStockQty <= 0 ||
                    pendingIssueLines.length === 0
                  }
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#D97706] px-4 py-2.5 text-xs font-bold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  <ArrowUpFromLine className="h-4 w-4" aria-hidden="true" />
                  {label('Issue Opening Float to Waiter', 'መነሻ ቦኖ ለአስተናጋጅ ስጥ')}
                </button>
              </form>

              {/* Cash Replenishment (Par Swap) */}
              <form
                onSubmit={submitCashReplenish}
                className="space-y-3.5 rounded-lg border border-emerald-200 bg-[#ECFDF5]/40 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <RefreshCw className="h-4 w-4 text-[#4D7C5B]" aria-hidden="true" />
                    {label('Cash Replenishment (Par Swap)', 'በጥሬ ገንዘብ ቦኖ ምትክ (Cash Swap)')}
                  </h3>
                  <span className="font-mono text-[11px] font-bold tabular-nums text-[#2E5A3D]">
                    {formatETB(cashRepFaceValue)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">
                  {label(
                    'Collect cash from waiter against dropped bonos and issue matching fresh plastic bonos without altering total float.',
                    'አስተናጋጁ ከሸጠው ቦኖ ጥሬ ገንዘብ ተቀብለው ተመጣጣኝ ቦኖ ይመልሱ (ጠቅላላ መነሻ ቦኖ አይቀየርም)።'
                  )}
                </p>

                <label className="block text-xs font-semibold text-slate-700">
                  {label('Waiter (LOV)', 'አስተናጋጅ (LOV)')}
                  <select
                    value={activeCashRepWaiterId}
                    onChange={(event) => setCashRepWaiterId(event.target.value)}
                    required
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="" disabled>
                      {label('Select waiter', 'አስተናጋጅ ይምረጡ')}
                    </option>
                    {waiterOptions.map((waiter) => (
                      <option key={waiter.id} value={waiter.id}>
                        {waiter.name}
                        {waiter.held > 0 ? ` (${formatDenominationSummary(waiter.heldLines)})` : ''}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-2 rounded-lg border border-emerald-200 bg-white p-3">
                  <div className="flex flex-wrap gap-1.5">
                    {configuredBonoValues.map((val) => {
                      const selected = cashRepDenomChoice === String(val);
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setCashRepDenomChoice(String(val))}
                          className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs font-bold tabular-nums cursor-pointer ${
                            selected
                              ? 'border-[#4D7C5B] bg-[#ECFDF5] text-[#2E5A3D]'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {val} ETB
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      {label('Bono Value (LOV)', 'የቦኖ ዋጋ (LOV)')}
                      <select
                        value={cashRepDenomChoice}
                        onChange={(event) => setCashRepDenomChoice(event.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-sm"
                      >
                        {configuredBonoValues.map((val) => (
                          <option key={val} value={String(val)}>
                            {val} ETB
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="flex items-end gap-2">
                      <label className="min-w-0 flex-1 text-xs font-semibold text-slate-700">
                        {label('Replenish Qty', 'የሚተካ ብዛት')}
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={cashRepQtyInput}
                          onChange={(event) => setCashRepQtyInput(event.target.value)}
                          placeholder="0"
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-sm"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={handleAddCashRepLine}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-300 bg-[#ECFDF5] px-2.5 py-2 text-xs font-bold text-[#2E5A3D] hover:bg-emerald-100 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        {label('Add', 'ጨምር')}
                      </button>
                    </div>
                  </div>

                  {cashRepBatchLines.length > 0 && (
                    <div className="space-y-1 border-t border-slate-200 pt-2">
                      {cashRepBatchLines.map((line) => (
                        <div
                          key={line.bonoValue}
                          className="flex items-center justify-between rounded-md border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 text-xs"
                        >
                          <span className="font-mono font-semibold tabular-nums text-slate-900">
                            {line.quantity} × {line.bonoValue} ETB = {formatETB(line.quantity * line.bonoValue)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setCashRepBatchLines((prev) =>
                                prev.filter((l) => l.bonoValue !== line.bonoValue)
                              )
                            }
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    {label('Cash Collected (ETB)', 'የተሰበሰበ ጥሬ ገንዘብ (ብር)')}
                    <div className="mt-1 flex gap-1.5">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={cashRepCollected}
                        onChange={(event) => setCashRepCollected(event.target.value)}
                        placeholder={cashRepFaceValue > 0 ? cashRepFaceValue.toFixed(2) : '0.00'}
                        className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-sm"
                      />
                      {cashRepFaceValue > 0 && (
                        <button
                          type="button"
                          onClick={() => setCashRepCollected(cashRepFaceValue.toFixed(2))}
                          className="shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          {label('Match', 'እኩል')}
                        </button>
                      )}
                    </div>
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">
                    {label('Note (Optional)', 'ማስታወሻ (አማራጭ)')}
                    <input
                      type="text"
                      value={cashRepNotes}
                      onChange={(event) => setCashRepNotes(event.target.value)}
                      placeholder={label('e.g., Mid-shift swap', 'ለምሳሌ፡ የእኩለ ቀን ምትክ')}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={waiters.length === 0 || pendingCashRepLines.length === 0}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#4D7C5B] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#3B6448] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  {label('Accept Cash & Replenish Bonos', 'ጥሬ ገንዘብ ተቀብለህ ቦኖ ስጥ')}
                </button>
              </form>
            </div>
          )}

          {/* SECTION 2: Bank Transfer / Telebirr / Approved Credit Voucher Replenishment */}
          {showTransferCredit && (
            <form
              onSubmit={submitTransferCreditReplenish}
              className="space-y-4 rounded-xl border border-amber-200 bg-amber-50/35 p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-slate-900">
                    {label(
                      'Bank Transfer / Telebirr / Approved Credit Voucher Replenishment',
                      'በባንክ ትራንስፈር / ቴሌብር / የተፈቀደ የዱቤ ቫውቸር ቦኖ ምትክ'
                    )}
                  </h3>
                </div>
                <span className="font-mono text-xs font-bold tabular-nums text-[#D97706]">
                  {formatETB(tcFaceValue)}
                </span>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-700">
                  {label('Waiter (LOV)', 'አስተናጋጅ (LOV)')}
                  <select
                    value={activeTcWaiterId}
                    onChange={(event) => setTcWaiterId(event.target.value)}
                    required
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="" disabled>
                      {label('Select waiter', 'አስተናጋጅ ይምረጡ')}
                    </option>
                    {waiterOptions.map((waiter) => (
                      <option key={waiter.id} value={waiter.id}>
                        {waiter.name}
                        {waiter.held > 0 ? ` (${formatDenominationSummary(waiter.heldLines)})` : ''}
                      </option>
                    ))}
                  </select>
                </label>

                <div>
                  <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {label('Settlement Channel', 'የክፍያ / የቫውቸር መንገድ')}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        'Bank Transfer',
                        'Telebirr',
                        'CBE Birr',
                        'Approved Credit Voucher',
                      ] as const
                    ).map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => setTcChannel(ch)}
                        className={`rounded-lg border px-2.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
                          tcChannel === ch
                            ? 'border-[#D97706] bg-[#D97706] text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-amber-50'
                        }`}
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {tcChannel === 'Approved Credit Voucher' && (
                  <label className="block text-xs font-semibold text-slate-700">
                    {label('Approved Credit Party / Company (Required)', 'የተፈቀደ የዱቤ ደንበኛ / ድርጅት (ግዴታ)')}
                    <input
                      type="text"
                      required
                      value={tcCreditParty}
                      onChange={(event) => setTcCreditParty(event.target.value)}
                      placeholder={label('e.g., Sidama Development Corp', 'ለምሳሌ፡ ሲዳማ ልማት ቢሮ')}
                      className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
                    />
                  </label>
                )}
                <label className="block text-xs font-semibold text-slate-700">
                  {label('Transfer / Voucher Ref #', 'የትራንስፈር / ቫውቸር ቁጥር')}
                  <input
                    type="text"
                    value={tcVoucherRef}
                    onChange={(event) => setTcVoucherRef(event.target.value)}
                    placeholder={label('e.g., FT2603... or VCH-102', 'ለምሳሌ፡ FT2603...')}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  {label('Notes (Optional)', 'ማስታወሻ (አማራጭ)')}
                  <input
                    type="text"
                    value={tcNotes}
                    onChange={(event) => setTcNotes(event.target.value)}
                    placeholder={label('Table or shift reference', 'የጠረጴዛ ወይም የፈረቃ ማስታወሻ')}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <div className="space-y-2 rounded-lg border border-amber-200 bg-white p-3">
                <div className="flex flex-wrap gap-1.5">
                  {configuredBonoValues.map((val) => {
                    const selected = tcDenomChoice === String(val);
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setTcDenomChoice(String(val))}
                        className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs font-bold tabular-nums cursor-pointer ${
                          selected
                            ? 'border-[#D97706] bg-amber-100 text-amber-950'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {val} ETB
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <label className="block text-xs font-semibold text-slate-700">
                    {label('Bono Value (LOV)', 'የቦኖ ዋጋ (LOV)')}
                    <select
                      value={tcDenomChoice}
                      onChange={(event) => setTcDenomChoice(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-sm"
                    >
                      {configuredBonoValues.map((val) => (
                        <option key={val} value={String(val)}>
                          {val} ETB
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="flex items-end gap-2">
                    <label className="min-w-0 flex-1 text-xs font-semibold text-slate-700">
                      {label('Qty', 'ብዛት')}
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={tcQtyInput}
                        onChange={(event) => setTcQtyInput(event.target.value)}
                        placeholder="0"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-sm"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleAddTcLine}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      {label('Add', 'ጨምር')}
                    </button>
                  </div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {label('Transfer / Voucher Amount (ETB)', 'የተረጋገጠ መጠን (ብር)')}
                    <div className="mt-1 flex gap-1.5">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={tcCollected}
                        onChange={(event) => setTcCollected(event.target.value)}
                        placeholder={tcFaceValue > 0 ? tcFaceValue.toFixed(2) : '0.00'}
                        className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-sm"
                      />
                      {tcFaceValue > 0 && (
                        <button
                          type="button"
                          onClick={() => setTcCollected(tcFaceValue.toFixed(2))}
                          className="shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          {label('Match', 'እኩል')}
                        </button>
                      )}
                    </div>
                  </label>
                </div>

                {tcBatchLines.length > 0 && (
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 border-t border-slate-200 pt-2">
                    {tcBatchLines.map((line) => (
                      <div
                        key={line.bonoValue}
                        className="flex items-center justify-between rounded-md border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 text-xs"
                      >
                        <span className="font-mono font-semibold tabular-nums text-slate-900">
                          {line.quantity} × {line.bonoValue} ETB = {formatETB(line.quantity * line.bonoValue)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setTcBatchLines((prev) =>
                              prev.filter((l) => l.bonoValue !== line.bonoValue)
                            )
                          }
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={waiters.length === 0 || pendingTcLines.length === 0}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#D97706] px-4 py-2.5 text-xs font-bold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                <CreditCard className="h-4 w-4" aria-hidden="true" />
                {tcChannel === 'Approved Credit Voucher'
                  ? label('Record Approved Credit & Replenish Bonos', 'የተፈቀደ ዱቤ መዝግብ እና ቦኖ ስጥ')
                  : label(`Verify ${tcChannel} & Replenish Bonos`, `${tcChannel} አረጋግጥ እና ቦኖ ስጥ`)}
              </button>
            </form>
          )}

          {/* SECTION 3: End-of-Shift Settlement & Shift Closing Rollover */}
          {showSettlementRollover && (
            <div className="grid gap-5 lg:grid-cols-2">
              {/* End-of-Shift Settlement */}
              <form
                onSubmit={submitSettlement}
                className="space-y-3.5 rounded-lg border border-slate-200 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <RotateCcw className="h-4 w-4 text-[#4D7C5B]" aria-hidden="true" />
                    {label('End-of-shift settlement', 'የፈረቃ መጨረሻ ሂሳብ መዝጊያ')}
                  </h3>
                  {settleHeldLines.length > 0 && (
                    <button
                      type="button"
                      onClick={handleAllSold}
                      className="rounded-md border border-emerald-300 bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#2E5A3D] hover:bg-emerald-100 cursor-pointer"
                    >
                      {label('All Sold / 0 Returned', 'ሁሉም ተሽጧል / 0 ተመላሽ')}
                    </button>
                  )}
                </div>

                <label className="block text-xs font-semibold text-slate-700">
                  {label('Waiter (LOV)', 'አስተናጋጅ (LOV)')}
                  <select
                    value={activeSettleWaiterId}
                    onChange={(event) => setSettleWaiterId(event.target.value)}
                    required
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="" disabled>
                      {label('Select waiter', 'አስተናጋጅ ይምረጡ')}
                    </option>
                    {waiterOptions
                      .filter((waiter) => waiter.held > 0)
                      .map((waiter) => (
                        <option key={waiter.id} value={waiter.id}>
                          {waiter.name} · {formatDenominationSummary(waiter.heldLines)}
                        </option>
                      ))}
                    {waiterOptions
                      .filter((waiter) => waiter.held <= 0)
                      .map((waiter) => (
                        <option key={waiter.id} value={waiter.id} disabled>
                          {waiter.name} · 0 {label('held', 'በእጅ')}
                        </option>
                      ))}
                  </select>
                </label>

                {settleHeldLines.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-[#F8FAFC] text-[11px] font-bold text-slate-600">
                        <tr>
                          <th className="px-2.5 py-2">{label('Value', 'ዋጋ')}</th>
                          <th className="px-2 py-2 text-right">{label('Held', 'በእጅ')}</th>
                          <th className="px-2 py-2 text-right">{label('Returned', 'የተመለሰ')}</th>
                          <th className="px-2 py-2 text-right">{label('Used', 'የተሸጠ')}</th>
                          <th className="px-2.5 py-2 text-right">{label('Expected', 'የሚጠበቅ')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                        {settlementPreview.rows.map((row) => (
                          <tr key={row.bonoValue} className="bg-white">
                            <td className="px-2.5 py-2 font-bold text-slate-900">
                              {row.bonoValue} ETB
                            </td>
                            <td className="px-2 py-2 text-right text-slate-700">{row.issued}</td>
                            <td className="px-2 py-1.5 text-right">
                              <input
                                type="number"
                                min="0"
                                max={row.issued}
                                step="1"
                                value={row.rawReturned}
                                onChange={(event) =>
                                  setReturnedByDenom((prev) => ({
                                    ...prev,
                                    [String(row.bonoValue)]: event.target.value,
                                  }))
                                }
                                aria-label={`Returned ${row.bonoValue} ETB bonos`}
                                className={`w-16 rounded-md border px-2 py-1 text-right font-mono text-xs ${
                                  row.invalid
                                    ? 'border-rose-500 bg-rose-50 text-rose-900'
                                    : 'border-slate-300 bg-white text-slate-900'
                                }`}
                              />
                            </td>
                            <td className="px-2 py-2 text-right font-semibold text-slate-900">
                              {row.usedBonos}
                            </td>
                            <td className="px-2.5 py-2 text-right font-bold text-slate-900">
                              {formatETB(row.expectedCash)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="rounded-lg bg-[#F8FAFC] px-3 py-4 text-xs text-slate-500">
                    {label(
                      'No active bonos held by the selected waiter.',
                      'የተመረጠው አስተናጋጅ በእጁ ቦኖ የለውም።'
                    )}
                  </p>
                )}

                {settlementPreview.hasValidationError && (
                  <p className="text-xs font-semibold text-rose-700">
                    {label(
                      'Returned unused quantity must be a whole number and cannot exceed held quantity.',
                      'የተመለሰው ብዛት ሙሉ ቁጥር እና በእጅ ካለው ብዛት መብለጥ የለበትም።'
                    )}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#F8FAFC] p-3 text-[11px] sm:grid-cols-4">
                  <div>
                    <div className="text-slate-500">{label('Held', 'በእጅ')}</div>
                    <div className="mt-0.5 font-mono font-bold tabular-nums text-slate-900">
                      {settlementPreview.totalIssued}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">{label('Returned', 'ተመላሽ')}</div>
                    <div className="mt-0.5 font-mono font-bold tabular-nums text-slate-900">
                      {settlementPreview.totalReturned}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">{label('Used', 'የተሸጠ')}</div>
                    <div className="mt-0.5 font-mono font-bold tabular-nums text-slate-900">
                      {settlementPreview.totalUsed}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">{label('Total Expected', 'ጠቅላላ የሚጠበቅ')}</div>
                    <div className="mt-0.5 font-mono font-bold tabular-nums text-slate-950">
                      {formatETB(settlementPreview.totalExpectedCash)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                  <label className="block text-xs font-semibold text-slate-700">
                    {label('Actual Collected Cash (ETB)', 'የተሰበሰበ ትክክለኛ ገንዘብ (ብር)')}
                    <div className="mt-1.5 flex gap-2">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={collectedCash}
                        onChange={(event) => setCollectedCash(event.target.value)}
                        className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                        placeholder="0.00"
                      />
                      {settleHeldLines.length > 0 && (
                        <button
                          type="button"
                          onClick={handleMatchExpectedCash}
                          className="shrink-0 rounded-lg border border-slate-300 bg-[#F8FAFC] px-2.5 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          {label('Match', 'እኩል አድርግ')}
                        </button>
                      )}
                    </div>
                  </label>

                  <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-right">
                    <div className="text-[11px] font-semibold text-slate-500">
                      {label('Variance', 'ልዩነት')}
                    </div>
                    <div
                      className={`font-mono text-sm font-bold tabular-nums ${
                        settlementPreview.variance === null || settlementPreview.variance === 0
                          ? 'text-emerald-700'
                          : 'text-rose-700'
                      }`}
                    >
                      {settlementPreview.variance === null
                        ? '—'
                        : formatETB(settlementPreview.variance)}
                    </div>
                  </div>
                </div>

                {settlementPreview.variance !== null && settlementPreview.variance !== 0 && (
                  <fieldset className="space-y-2 rounded-lg border border-rose-200 bg-rose-50/50 p-3">
                    <legend className="px-1 text-xs font-bold text-rose-900">
                      {label('Variance reason (required LOV)', 'የልዩነት ምክንያት (ግዴታ LOV)')}
                    </legend>
                    <div className="flex flex-wrap gap-1.5">
                      {VARIANCE_REASONS.map((reason) => (
                        <button
                          key={reason}
                          type="button"
                          onClick={() => setVarianceReason(reason)}
                          aria-pressed={varianceReason === reason}
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                            varianceReason === reason
                              ? 'border-[#D97706] bg-amber-100 text-amber-950'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {reason}
                        </button>
                      ))}
                    </div>
                    <select
                      required
                      value={varianceReason}
                      onChange={(event) =>
                        setVarianceReason(event.target.value as BonoVarianceReason | '')
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    >
                      <option value="">{label('Select a reason', 'ምክንያት ይምረጡ')}</option>
                      {VARIANCE_REASONS.map((reason) => (
                        <option key={reason} value={reason}>
                          {reason}
                        </option>
                      ))}
                    </select>
                  </fieldset>
                )}

                <button
                  type="submit"
                  disabled={
                    !activeSettleWaiter ||
                    settleHeldLines.length === 0 ||
                    settlementPreview.hasValidationError ||
                    !settlementPreview.validCollected ||
                    (settlementPreview.variance !== 0 && !varianceReason)
                  }
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#4D7C5B] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#3B6448] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  <ArrowDownToLine className="h-4 w-4" aria-hidden="true" />
                  {label('Settle & Accept', 'ሂሳብ ዝጋ እና ተቀበል')}
                </button>
              </form>

              {/* Shift Closing Rollover */}
              <form
                onSubmit={submitRollover}
                className="space-y-3.5 rounded-lg border border-amber-200 bg-amber-50/35 p-4"
              >
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <ArrowRightLeft className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                  {label(
                    'Shift Closing Rollover (Outgoing → Incoming Waiter)',
                    'የፈረቃ መጨረሻ የቦኖ ርክክብ (ከሚወጣ → ለሚገባ አስተናጋጅ)'
                  )}
                </h3>
                <p className="text-[11px] text-slate-600">
                  {label(
                    'Transfer held bonos cleanly for open/unpaid customer tables when shifts change.',
                    'ፈረቃ ሲቀየር ያልተከፈሉ ጠረጴዛዎች ቦኖን በተመሳሳይ ዋጋ ለሚተካው አስተናጋጅ ያስተላልፉ።'
                  )}
                </p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    {label('Outgoing Waiter (LOV)', 'የሚወጣ አስተናጋጅ (LOV)')}
                    <select
                      value={activeRollFromId}
                      onChange={(event) => setRollFromWaiterId(event.target.value)}
                      required
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
                    >
                      {waiterOptions.map((waiter) => (
                        <option key={waiter.id} value={waiter.id} disabled={waiter.held <= 0}>
                          {waiter.name} ({waiter.held > 0 ? formatDenominationSummary(waiter.heldLines) : '0'})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-xs font-semibold text-slate-700">
                    {label('Incoming Waiter (LOV)', 'የሚገባ አስተናጋጅ (LOV)')}
                    <select
                      value={activeRollToId}
                      onChange={(event) => setRollToWaiterId(event.target.value)}
                      required
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
                    >
                      {waiters
                        .filter((w) => w.id !== activeRollFromId)
                        .map((waiter) => (
                          <option key={waiter.id} value={waiter.id}>
                            {waiter.name}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>

                {rollHeldLines.length > 0 ? (
                  <div className="space-y-2 rounded-lg border border-amber-200 bg-white p-3">
                    <div className="flex flex-wrap gap-1.5">
                      {rollHeldLines.map((line) => (
                        <button
                          key={line.bonoValue}
                          type="button"
                          onClick={() => setRollDenomChoice(String(line.bonoValue))}
                          className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs font-bold tabular-nums cursor-pointer ${
                            activeRollDenomValue === line.bonoValue
                              ? 'border-[#D97706] bg-amber-100 text-amber-950'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {line.bonoValue} ETB ({line.quantity})
                        </button>
                      ))}
                    </div>

                    <div className="flex items-end gap-2">
                      <label className="min-w-0 flex-1 text-xs font-semibold text-slate-700">
                        {label('Rollover Qty', 'የርክክብ ብዛት')} ({label('max', 'ከፍተኛ')} {rollRemainingToAdd})
                        <input
                          type="number"
                          min="0"
                          max={rollRemainingToAdd}
                          step="1"
                          value={rollQtyInput}
                          onChange={(event) => setRollQtyInput(event.target.value)}
                          placeholder="0"
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-sm"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={handleAddRollLine}
                        disabled={rollRemainingToAdd <= 0}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        {label('Add', 'ጨምር')}
                      </button>
                    </div>

                    {rollBatchLines.length > 0 && (
                      <div className="space-y-1 border-t border-slate-200 pt-2">
                        {rollBatchLines.map((line) => (
                          <div
                            key={line.bonoValue}
                            className="flex items-center justify-between rounded-md border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 text-xs"
                          >
                            <span className="font-mono font-semibold tabular-nums text-slate-900">
                              {line.quantity} × {line.bonoValue} ETB
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setRollBatchLines((prev) =>
                                  prev.filter((l) => l.bonoValue !== line.bonoValue)
                                )
                              }
                              className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="rounded-lg bg-white px-3 py-4 text-xs text-slate-500 border border-amber-100">
                    {label(
                      'No waiters currently hold bonos eligible for rollover.',
                      'ለርክክብ የሚተላለፍ ቦኖ በአስተናጋጅ እጅ የለም።'
                    )}
                  </p>
                )}

                <input
                  type="text"
                  value={rollNotes}
                  onChange={(event) => setRollNotes(event.target.value)}
                  placeholder={label('Open table / handover note', 'ያልተዘጋ ጠረጴዛ / ማስታወሻ')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />

                <button
                  type="submit"
                  disabled={!activeRollFromId || !activeRollToId || pendingRollLines.length === 0}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#D97706] px-4 py-2.5 text-xs font-bold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
                  {label('Execute Shift Rollover', 'የፈረቃ ርክክብ አከናውን')}
                </button>
              </form>
            </div>
          )}

          {/* Live Waiter Float Accountability Table */}
          {(showIssueReplenish || showTransferCredit || showSettlementRollover) && (
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <div className="border-b border-slate-200 bg-[#F8FAFC] px-4 py-2.5 text-xs font-bold text-slate-800 flex items-center justify-between">
                <span>
                  {label(
                    "Today's Waiter Float Accountability Summary",
                    'የዛሬ የአስተናጋጆች ቦኖ ተጠያቂነት ማጠቃለያ'
                  )}
                </span>
                <span className="font-mono text-[11px] text-[#4D7C5B]">ETB</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-[#F8FAFC] text-[11px] font-semibold text-slate-600 uppercase">
                      <th className="px-3.5 py-2">{label('Waiter', 'አስተናጋጅ')}</th>
                      <th className="px-3 py-2 text-right">{label('Opening', 'መነሻ')}</th>
                      <th className="px-3 py-2 text-right">{label('Cash Rep.', 'ጥሬ ምትክ')}</th>
                      <th className="px-3 py-2 text-right">{label('Transfer/Credit', 'ትራንስፈር/ዱቤ')}</th>
                      <th className="px-3 py-2 text-right">{label('Roll In/Out', 'ርክክብ')}</th>
                      <th className="px-3 py-2 text-right">{label('Held Now', 'አሁን በእጅ')}</th>
                      <th className="px-3.5 py-2 text-right">{label('Settled Cash', 'የተዘጋ ገንዘብ')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {waiterSummaries.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-4 text-center font-sans text-slate-500">
                          {label('No active waiters registered.', 'ምንም ንቁ አስተናጋጅ አልተመዘገበም።')}
                        </td>
                      </tr>
                    ) : (
                      waiterSummaries.map((ws) => (
                        <tr key={ws.waiterId} className="hover:bg-amber-50/40">
                          <td className="px-3.5 py-2 font-sans font-bold text-slate-900">
                            {ws.waiterName}
                          </td>
                          <td className="px-3 py-2 text-right">{formatETB(ws.openingFloatValue)}</td>
                          <td className="px-3 py-2 text-right text-[#2E5A3D] font-semibold">
                            {formatETB(ws.cashReplenishedValue)}
                          </td>
                          <td className="px-3 py-2 text-right text-[#D97706] font-semibold">
                            {formatETB(ws.transferCreditReplenishedValue)}
                          </td>
                          <td className="px-3 py-2 text-right text-slate-600">
                            +{formatETB(ws.rolledInValue, false)} / -{formatETB(ws.rolledOutValue, false)}
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-slate-900">
                            {formatETB(ws.currentHeldValue)}
                          </td>
                          <td className="px-3.5 py-2 text-right font-bold text-[#2E5A3D]">
                            {formatETB(ws.settledCollectedValue)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Recent Bono Handovers */}
          {showSettlementRollover && (
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <div className="border-b border-slate-200 bg-[#F8FAFC] px-4 py-2.5 text-xs font-bold text-slate-700">
                {label('Recent bono handovers & settlements', 'የቅርብ የቦኖ ርክክቦች እና መዝጊያዎች')}
              </div>
              {recentEntries.length === 0 ? (
                <p className="px-4 py-4 text-xs text-slate-500">
                  {label('No handover activity yet.', 'የርክክብ እንቅስቃሴ የለም።')}
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {recentEntries.map((entry: BonoHandoverEntry) => {
                    const denoms = getEntryDenominations(entry);
                    const settlementUsedSummary = denoms
                      .filter((l) => (l.usedBonos ?? 0) > 0)
                      .map((l) => `${l.usedBonos}×${l.bonoValue}`)
                      .join(' · ');
                    const settlementReturnedSummary = denoms
                      .filter((l) => (l.returnedUnusedQuantity ?? 0) > 0)
                      .map((l) => `${l.returnedUnusedQuantity}×${l.bonoValue}`)
                      .join(' · ');

                    return (
                      <li
                        key={entry.id}
                        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-800">
                            {formatEntryEventTitle(entry)}
                          </span>
                          <span className="ml-2 font-mono text-[11px] tabular-nums text-slate-600">
                            {entry.eventType === 'settlement'
                              ? `${label('Used', 'የተሸጠ')}: ${settlementUsedSummary || '0'} · ${label('Returned', 'ተመላሽ')}: ${settlementReturnedSummary || '0'}`
                              : formatDenominationSummary(denoms)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 font-mono tabular-nums">
                          <span
                            className={
                              entry.variance && entry.variance !== 0
                                ? 'text-rose-700 font-semibold'
                                : 'text-slate-700'
                            }
                          >
                            {entry.eventType === 'settlement' ||
                            entry.eventType === 'replenish_cash' ||
                            entry.eventType === 'replenish_transfer_credit'
                              ? `${formatETB(entry.collectedCash ?? entry.expectedCash ?? 0)}${
                                  entry.variance ? ` · Δ ${formatETB(entry.variance)}` : ''
                                }`
                              : entry.status}
                          </span>
                          {entry.varianceReason && (
                            <span className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 font-sans text-[10px] font-semibold text-rose-800">
                              {entry.varianceReason}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
