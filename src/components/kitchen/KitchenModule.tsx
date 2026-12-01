import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  ChefHat,
  Coffee,
  Eye,
  EyeOff,
  Flame,
  Lock,
  Minus,
  PackageCheck,
  Plus,
  ReceiptText,
  Send,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useHotel } from '../../context/HotelContext';
import { BonoTicketType, KitchenBonoOrder, MenuCategory } from '../../types/hotel';
import { isExcludedCatalogItem, isExcludedMenuItem } from '../../utils/catalogLoader';
import { formatDisplayDate, formatETB, getTodayISO } from '../../utils/ethiopianCalendar';
import { exportToCSV } from '../../utils/exportUtils';
import { PrintHeader } from '../common/PrintHeader';
import { TableExportBar } from '../common/TableExportBar';

const KITCHEN_CATEGORIES: Array<{ id: 'All' | MenuCategory; labelEn: string; labelAm: string }> = [
  { id: 'All', labelEn: 'All Dishes', labelAm: 'ሁሉም ምግቦች' },
  {
    id: 'Non-Fasting & Meat Dishes',
    labelEn: 'Non-Fasting & Meat Dishes',
    labelAm: 'የፍስክ እና የስጋ ምግቦች',
  },
  { id: 'Fasting Dishes', labelEn: 'Fasting Dishes', labelAm: 'የፆም ምግቦች' },
];

const FLOW_PREFIX: Record<BonoTicketType, string> = {
  kitchen_ticket: 'BN',
  butchery_bono: 'BT',
  jebena_buna: 'JB',
};

const KITCHEN_WASTAGE_REASONS = ['Spoilage', 'Burnt', 'Spilled', 'Expired', 'Other'];

export const KitchenModule: React.FC = () => {
  const {
    db,
    language,
    calendarMode,
    isDateLocked,
    confirmRequisitionReceipt,
    createRequisition,
    recordKitchenBono,
    voidKitchenBono,
    recordWastage,
  } = useHotel();

  const todayISO = getTodayISO();
  const todayLocked = isDateLocked(todayISO);

  // 3-Stream Flow Switcher inside Kitchen (Kitchen Tickets / Butchery Bonos / Standalone Jebena Buna)
  const [activeFlow, setActiveFlow] = useState<BonoTicketType>('kitchen_ticket');
  const [selectedCategory, setSelectedCategory] = useState<'All' | MenuCategory>('All');
  const [selectedMenuId, setSelectedMenuId] = useState<string>('');
  const [bonoNumber, setBonoNumber] = useState<string>(
    () => `BN-${String(db.kitchenBonos.length + 101).padStart(3, '0')}`
  );
  const [bonoQty, setBonoQty] = useState<number>(1);
  const [bonoIsCredit, setBonoIsCredit] = useState(false);
  const [bonoCreditParty, setBonoCreditParty] = useState('');

  // Void Bono Modal (mandatory reason)
  const [voidTarget, setVoidTarget] = useState<KitchenBonoOrder | null>(null);
  const [voidReason, setVoidReason] = useState('');

  // Request ingredients from Store Modal
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [reqItemId, setReqItemId] = useState<string>('');
  const [reqQty, setReqQty] = useState<string>('1');
  const [reqNotes, setReqNotes] = useState<string>('');

  // Kitchen / Jebena Wastage Modal
  const [showWastageModal, setShowWastageModal] = useState(false);
  const [wasteItemId, setWasteItemId] = useState<string>('');
  const [wasteQty, setWasteQty] = useState<string>('1');
  const [wasteReason, setWasteReason] = useState<string>(KITCHEN_WASTAGE_REASONS[0]);
  const [wasteNotes, setWasteNotes] = useState<string>('');

  // Hidden detail toggles
  const [showKitchenStock, setShowKitchenStock] = useState(false);
  const [showBonoLog, setShowBonoLog] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Pending Store deliveries to Kitchen & Standalone Jebena Buna
  const pendingDeliveries = useMemo(
    () =>
      db.requisitions.filter(
        (r) =>
          (r.department === 'Kitchen' || r.department === 'Jebena Buna') &&
          r.status === 'Issued'
      ),
    [db.requisitions]
  );

  // Kitchen & Coffee inventory ingredients
  const kitchenIngredients = useMemo(
    () =>
      db.inventory.filter(
        (i) =>
          i.category === 'food_kitchen' &&
          !isExcludedCatalogItem(i.name, i.subCategory, i.brandOrLocation)
      ),
    [db.inventory]
  );

  const jebenaIngredients = useMemo(() => {
    const coffeeMatches = kitchenIngredients.filter((i) =>
      `${i.name} ${i.amharicName} ${i.subCategory ?? ''}`.toLowerCase().match(/coffee|buna|jebena|ቡና|ጀበና/)
    );
    return coffeeMatches.length > 0 ? coffeeMatches : kitchenIngredients;
  }, [kitchenIngredients]);

  const activeIngredients = activeFlow === 'jebena_buna' ? jebenaIngredients : kitchenIngredients;

  // Menu items per active flow (strictly excluding juices & non-Jebena hot drinks)
  const flowMenuItems = useMemo(() => {
    const valid = db.menuItems.filter(
      (m) => m.available && !isExcludedMenuItem(m.name, m.amharicName, m.category)
    );
    if (activeFlow === 'butchery_bono') {
      return valid.filter((m) => m.category === 'Butchery & Meat');
    }
    if (activeFlow === 'jebena_buna') {
      return valid.filter((m) => m.station === 'jebena_buna' || m.category === 'Coffee Only');
    }
    return valid.filter((m) => m.station === 'kitchen' && m.category !== 'Butchery & Meat');
  }, [db.menuItems, activeFlow]);

  const filteredDishes = useMemo(() => {
    if (activeFlow !== 'kitchen_ticket' || selectedCategory === 'All') {
      return flowMenuItems;
    }
    return flowMenuItems.filter((m) => m.category === selectedCategory);
  }, [flowMenuItems, activeFlow, selectedCategory]);

  const activeDish = useMemo(
    () =>
      filteredDishes.find((m) => m.id === selectedMenuId) ??
      flowMenuItems.find((m) => m.id === selectedMenuId) ??
      filteredDishes[0] ??
      flowMenuItems[0],
    [filteredDishes, flowMenuItems, selectedMenuId]
  );

  const bonoStats = useMemo(() => {
    const pending = db.kitchenBonos.filter(
      (b) => !b.voided && b.cashierStatus === 'Pending Cashier'
    );
    const syncedToday = db.kitchenBonos.filter(
      (b) => !b.voided && b.cashierStatus === 'Synced with Cashier' && b.date === todayISO
    );
    const voidedCount = db.kitchenBonos.filter(
      (b) => b.voided || b.cashierStatus === 'Voided'
    ).length;
    return { pending, syncedToday, voidedCount };
  }, [db.kitchenBonos, todayISO]);

  const switchFlow = (flow: BonoTicketType) => {
    setActiveFlow(flow);
    setSelectedMenuId('');
    setSelectedCategory('All');
    setBonoNumber(`${FLOW_PREFIX[flow]}-${String(db.kitchenBonos.length + 101).padStart(3, '0')}`);
  };

  const formatStreamLabel = (ticketType?: BonoTicketType) => {
    if (ticketType === 'butchery_bono') {
      return language === 'am' ? 'የስጋ ቤት / ቁርጥ ቦኖ' : 'Butchery Bono';
    }
    if (ticketType === 'jebena_buna') {
      return language === 'am' ? 'የጀበና ቡና (ራሱን የቻለ)' : 'Jebena Buna';
    }
    return language === 'am' ? 'ኪችን ቲኬት' : 'Kitchen Ticket';
  };

  const handleOpenRequestModal = () => {
    setReqItemId(activeIngredients[0]?.id ?? '');
    setReqQty('1');
    setReqNotes('');
    setShowRequestModal(true);
  };

  const handleOpenWastageModal = () => {
    setWasteItemId(activeIngredients[0]?.id ?? '');
    setWasteQty('1');
    setWasteReason(KITCHEN_WASTAGE_REASONS[0]);
    setWasteNotes('');
    setShowWastageModal(true);
  };

  const handleSubmitRequisition = (e: React.FormEvent) => {
    e.preventDefault();
    const q = Number(reqQty);
    if (!reqItemId || q <= 0) return;
    const dept = activeFlow === 'jebena_buna' ? 'Jebena Buna' : 'Kitchen';
    createRequisition({
      itemId: reqItemId,
      quantity: q,
      department: dept,
      requestTarget: 'storekeeper',
      date: todayISO,
      notes: reqNotes.trim() || undefined,
    });
    setShowRequestModal(false);
    setFeedback({
      ok: true,
      text:
        language === 'am'
          ? `የ${dept === 'Jebena Buna' ? 'ጀበና ቡና' : 'ኪችን'} ግብዓት ጥያቄ ወደ ስቶር ኪፐር ተልኳል።`
          : `${dept} ingredient request sent to Storekeeper.`,
    });
  };

  const handleSubmitWastage = (e: React.FormEvent) => {
    e.preventDefault();
    const q = Number(wasteQty);
    if (!wasteItemId || q <= 0) return;
    const dept = activeFlow === 'jebena_buna' ? 'Jebena Buna' : 'Kitchen';
    const res = recordWastage({
      itemId: wasteItemId,
      quantity: q,
      wastageReason: wasteReason,
      date: todayISO,
      department: dept,
      notes: wasteNotes.trim() || undefined,
    });
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error ?? 'Failed to record wastage.' });
      return;
    }
    setShowWastageModal(false);
    setFeedback({
      ok: true,
      text:
        language === 'am'
          ? `የ${dept === 'Jebena Buna' ? 'ጀበና ቡና' : 'ኪችን'} ብክነት (${q}) ተመዝግቦ ከስቶክ ተቀንሷል።`
          : `Recorded ${dept} wastage (${q} · ${wasteReason}) and deducted stock.`,
    });
  };

  const handleRecordBono = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDish || bonoQty <= 0) return;
    if (bonoIsCredit && !bonoCreditParty.trim()) {
      setFeedback({
        ok: false,
        text:
          language === 'am'
            ? 'ለዱቤ ሽያጭ የደንበኛ / ድርጅት ስም ያስገቡ።'
            : 'Please enter the credit customer or corporate party name.',
      });
      return;
    }
    const prefix = FLOW_PREFIX[activeFlow];
    const nextNum = `${prefix}-${String(db.kitchenBonos.length + 102).padStart(3, '0')}`;
    const usedBono = bonoNumber.trim() || nextNum;

    const res = recordKitchenBono({
      bonoNumber: usedBono,
      menuItemId: activeDish.id,
      quantity: bonoQty,
      ticketType: activeFlow,
      date: todayISO,
      isCredit: bonoIsCredit,
      creditParty: bonoIsCredit ? bonoCreditParty.trim() : undefined,
    });
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error ?? 'Failed to record ticket/bono.' });
      return;
    }

    setFeedback({
      ok: true,
      text:
        language === 'am'
          ? `${formatStreamLabel(activeFlow)} ${usedBono} (${bonoQty}x ${activeDish.amharicName || activeDish.name}) ተመዝግቦ ወደ ካሸር ተልኳል።`
          : `Recorded ${formatStreamLabel(activeFlow)} ${usedBono} (${bonoQty}x ${activeDish.name}) and sent to Cashier queue.`,
    });
    setBonoQty(1);
    setBonoIsCredit(false);
    setBonoCreditParty('');
    setBonoNumber(nextNum);
  };

  const handleConfirmVoid = (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    const res = voidKitchenBono({ bonoId: voidTarget.id, reason: voidReason });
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

  return (
    <div className="space-y-6">
      <PrintHeader
        reportTitle="Sidama Rediet Hotel — Kitchen, Butchery & Jebena Buna Operations"
        reportSubtitle={`Date: ${formatDisplayDate(todayISO, calendarMode, language)}`}
      />

      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)] no-print">
        <div className="h-1 bg-amber-500" />
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
                {activeFlow === 'jebena_buna' ? (
                  <Coffee className="w-5 h-5" />
                ) : activeFlow === 'butchery_bono' ? (
                  <Flame className="w-5 h-5" />
                ) : (
                  <ChefHat className="w-5 h-5" />
                )}
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-950">
                  {language === 'am'
                    ? 'ኪችን፣ ስጋ ቤት እና የጀበና ቡና'
                    : 'Kitchen, Butchery & Jebena Buna'}
                </h1>
                <p className="text-xs text-slate-500">
                  {language === 'am'
                    ? 'ኪችን ቲኬት፣ የስጋ ቤት ቦኖ እና ራሱን የቻለ የጀበና ቡና አገልግሎት · ከስቶር መረከብ እና ወደ ካሸር ማስተላለፍ'
                    : 'Kitchen Tickets, Butchery/Meat Bonos & Standalone Jebena Buna · Receive Store stock & sync to Cashier'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleOpenRequestModal}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>
                  {activeFlow === 'jebena_buna'
                    ? language === 'am'
                      ? 'ከስቶር ቡና ጠይቅ'
                      : 'Request Coffee from Store'
                    : language === 'am'
                    ? 'ከስቶር ግብዓት ጠይቅ'
                    : 'Request Stock from Store'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleOpenWastageModal}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-lg cursor-pointer"
              >
                <AlertTriangle className="w-4 h-4" />
                <span>{language === 'am' ? 'ብክነት / ብልሽት' : 'Wastage'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowKitchenStock((v) => !v)}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                {showKitchenStock ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                <span>{language === 'am' ? 'ስቶክ ክምችት' : 'Dept Stock'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowBonoLog((v) => !v)}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                {showBonoLog ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                <span>
                  {language === 'am'
                    ? `የቦኖ ዝርዝር (${db.kitchenBonos.length})`
                    : `Ticket / Bono Log (${db.kitchenBonos.length})`}
                </span>
              </button>
            </div>
          </div>

          {/* 3-Stream Segmented Switcher (Standalone Jebena Buna separated from Bar) */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
            {(
              [
                {
                  id: 'kitchen_ticket',
                  en: 'Kitchen Tickets (BN-)',
                  am: 'ኪችን ቲኬት (BN-)',
                  icon: ChefHat,
                },
                {
                  id: 'butchery_bono',
                  en: 'Butchery / Meat Bonos (BT-)',
                  am: 'የስጋ ቤት / ቁርጥ ቦኖ (BT-)',
                  icon: Flame,
                },
                {
                  id: 'jebena_buna',
                  en: 'Jebena Buna — Standalone (JB-)',
                  am: 'የጀበና ቡና — ራሱን የቻለ (JB-)',
                  icon: Coffee,
                },
              ] as const
            ).map((flow) => {
              const Icon = flow.icon;
              const active = activeFlow === flow.id;
              return (
                <button
                  key={flow.id}
                  type="button"
                  onClick={() => switchFlow(flow.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg border cursor-pointer transition-colors ${
                    active
                      ? 'bg-slate-900 text-amber-400 border-slate-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{language === 'am' ? flow.am : flow.en}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {todayLocked && (
        <div className="px-4 py-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 text-xs font-medium flex items-center gap-2.5 no-print">
          <Lock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            {language === 'am'
              ? `የዛሬ ቀን (${formatDisplayDate(todayISO, calendarMode, language)}) በፋይናንስ ተዘግቷል (Day Locked)። አዲስ ቦኖ ለመመዝገብ ባለቤት ወይም ኦዲት ቀኑን መክፈት አለባቸው።`
              : `Today (${formatDisplayDate(todayISO, calendarMode, language)}) is Day Locked after Finance handover. Owner or Audit must unlock the day before recording new tickets/bonos.`}
          </span>
        </div>
      )}

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 no-print ${
            feedback.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Pending Store Handovers to Kitchen & Jebena Buna */}
      {pendingDeliveries.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-950">
              <PackageCheck className="w-5 h-5 text-amber-700" />
              <span>
                {language === 'am'
                  ? 'ከስቶር የመጡ ግብዓቶችን መረከብ (ኪችን እና ጀበና ቡና)'
                  : 'Incoming Store Deliveries (Kitchen & Jebena Buna)'}
              </span>
            </div>
            <span className="text-xs font-mono font-bold text-amber-900">
              {pendingDeliveries.length}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingDeliveries.map((req) => (
              <div
                key={req.id}
                className="p-3.5 bg-white border border-amber-200 rounded-lg flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-bold text-slate-950">
                    {req.department} · {req.quantity} {req.unit} · {req.itemName}
                  </div>
                  <div className="text-slate-500">
                    {formatDisplayDate(req.date, calendarMode, language)} ·{' '}
                    {req.handledBy || 'Storekeeper'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const r = confirmRequisitionReceipt(req.id);
                    setFeedback({
                      ok: r.ok,
                      text: r.ok
                        ? language === 'am'
                          ? `${req.quantity} ${req.unit} ${req.itemName} በ${req.department} ተረክቧል።`
                          : `Confirmed receipt of ${req.quantity} ${req.unit} ${req.itemName} in ${req.department}.`
                        : r.error ?? 'Error',
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg cursor-pointer shrink-0 no-print"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{language === 'am' ? 'ተረክቤያለሁ' : 'Confirm Receipt'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Bono / Ticket Recording Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 no-print">
        {/* Left 2 Cols: Item Selection */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <UtensilsCrossed className="w-5 h-5 text-amber-600" />
              <h2 className="text-base font-bold text-slate-950">
                {activeFlow === 'butchery_bono'
                  ? language === 'am'
                    ? 'የስጋ ቤት / ቁርጥ ምርጫ'
                    : 'Select Butchery / Meat Item'
                  : activeFlow === 'jebena_buna'
                  ? language === 'am'
                    ? 'የጀበና ቡና አገልግሎት (የጀበና ቡና ብቻ)'
                    : 'Jebena Buna Service (Coffee Only — Separated from Bar)'
                  : language === 'am'
                  ? 'የምግብ ዝርዝር (የፍስክ እና የፆም)'
                  : 'Select Dish (Non-Fasting & Fasting)'}
              </h2>
            </div>
            <div className="text-xs font-medium text-slate-600 tabular-nums">
              {language === 'am' ? 'ካሸር የሚጠብቁ' : 'Pending'}:{' '}
              <strong className="font-mono text-amber-700">{bonoStats.pending.length}</strong> ·{' '}
              {language === 'am' ? 'ዛሬ የተናበቡ' : 'Synced'}:{' '}
              <strong className="font-mono text-emerald-700">{bonoStats.syncedToday.length}</strong>
              {bonoStats.voidedCount > 0 && (
                <>
                  {' '}
                  · {language === 'am' ? 'የተሰረዙ' : 'Voided'}:{' '}
                  <strong className="font-mono text-rose-700">{bonoStats.voidedCount}</strong>
                </>
              )}
            </div>
          </div>

          {activeFlow === 'kitchen_ticket' && (
            <div className="flex flex-wrap gap-1.5">
              {KITCHEN_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                    selectedCategory === cat.id
                      ? 'bg-slate-900 text-amber-400 border-slate-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {language === 'am' ? cat.labelAm : cat.labelEn}
                </button>
              ))}
            </div>
          )}

          {activeFlow === 'jebena_buna' && (
            <div className="p-3 rounded-lg bg-amber-50/60 border border-amber-200 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-amber-950">
                {language === 'am'
                  ? 'የጀበና ቡና ከባር ተለይቶ ይሰራል (የጀበና ቡና ብቻ)'
                  : 'Standalone Jebena Buna Station (Jebena Buna Only · Separated from Bar)'}
              </span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {jebenaIngredients
                  .slice(0, 2)
                  .map(
                    (i) =>
                      `${language === 'am' ? i.amharicName || i.name : i.name}: ${
                        i.jebenaQty ?? 0
                      } ${i.unit}`
                  )
                  .join(' · ')}
              </span>
            </div>
          )}

          {/* Item Quick Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-96 overflow-y-auto pr-1">
            {filteredDishes.map((dish) => {
              const isSelected = activeDish?.id === dish.id;
              return (
                <button
                  key={dish.id}
                  type="button"
                  onClick={() => setSelectedMenuId(dish.id)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                      : 'bg-slate-50/70 hover:bg-amber-50/60 border-slate-200 text-slate-900'
                  }`}
                >
                  <div className="text-xs font-bold leading-snug line-clamp-2">
                    {language === 'am' ? dish.amharicName || dish.name : dish.name}
                  </div>
                  <div
                    className={`mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums ${
                      isSelected ? 'text-amber-300' : 'text-slate-600'
                    }`}
                  >
                    <span>
                      {dish.category === 'Fasting Dishes'
                        ? language === 'am'
                          ? 'ፆም'
                          : 'Fasting'
                        : dish.category === 'Butchery & Meat'
                        ? language === 'am'
                          ? 'ስጋ ቤት'
                          : 'Butchery'
                        : dish.category === 'Coffee Only'
                        ? language === 'am'
                          ? 'ጀበና ቡና'
                          : 'Jebena'
                        : language === 'am'
                        ? 'ፍስክ'
                        : 'Non-Fasting'}
                    </span>
                    <strong className={isSelected ? 'text-amber-400' : 'text-slate-950'}>
                      {formatETB(dish.price)}
                    </strong>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Col: Bono / Ticket Entry Form */}
        <form
          onSubmit={handleRecordBono}
          className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <ReceiptText className="w-5 h-5 text-amber-600" />
            <div>
              <h2 className="text-base font-bold text-slate-950">
                {activeFlow === 'butchery_bono'
                  ? language === 'am'
                    ? 'የስጋ ቤት ቦኖ መመዝገቢያ'
                    : 'Record Butchery Bono'
                  : activeFlow === 'jebena_buna'
                  ? language === 'am'
                    ? 'የጀበና ቡና ቲኬት / ቦኖ'
                    : 'Record Jebena Buna Ticket'
                  : language === 'am'
                  ? 'የኪችን ቲኬት መመዝገቢያ'
                  : 'Record Kitchen Ticket'}
              </h2>
              <p className="text-[11px] text-slate-500">
                {activeFlow === 'jebena_buna'
                  ? language === 'am'
                    ? 'ወደ ካሸር ይላካል እና የጀበና ቡና ስቶክ ይቀንሳል'
                    : 'Syncs to Cashier & deducts standalone Jebena Buna stock'
                  : language === 'am'
                  ? 'ወደ ካሸር በቀጥታ ይላካል እና የኪችን ግብዓት ይቀንሳል'
                  : 'Syncs to Cashier queue & deducts kitchen ingredients'}
              </p>
            </div>
          </div>

          <div className="space-y-3.5 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {language === 'am' ? 'ቦኖ / ቲኬት ቁጥር' : 'Ticket / Bono Number'}
              </label>
              <input
                type="text"
                required
                value={bonoNumber}
                onChange={(e) => setBonoNumber(e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-300 rounded-lg font-mono text-sm font-bold"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {language === 'am' ? 'ዝርዝር ይምረጡ (LOV)' : 'Select Item (LOV)'}
              </label>
              <select
                value={activeDish?.id ?? ''}
                onChange={(e) => setSelectedMenuId(e.target.value)}
                className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-medium"
              >
                {flowMenuItems.map((d) => (
                  <option key={d.id} value={d.id}>
                    {language === 'am' ? d.amharicName || d.name : d.name} — {formatETB(d.price)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {language === 'am' ? 'ብዛት (Quantity)' : 'Quantity'}
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBonoQty((q) => Math.max(1, q - 1))}
                  className="w-10 h-10 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={bonoQty}
                  onChange={(e) => setBonoQty(Math.max(1, Number(e.target.value) || 1))}
                  className="flex-1 h-10 px-3 text-center border border-slate-300 rounded-lg font-mono text-base font-bold tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setBonoQty((q) => q + 1)}
                  className="w-10 h-10 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="pt-1 space-y-2">
              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bonoIsCredit}
                  onChange={(e) => setBonoIsCredit(e.target.checked)}
                  className="rounded border-slate-300 text-slate-900"
                />
                <span>
                  {language === 'am' ? 'በዱቤ ትዕዛዝ (Credit Order)' : 'Credit Sale (Unpaid)'}
                </span>
              </label>
              {bonoIsCredit && (
                <input
                  type="text"
                  required
                  value={bonoCreditParty}
                  onChange={(e) => setBonoCreditParty(e.target.value)}
                  placeholder={
                    language === 'am'
                      ? 'የደንበኛ / ድርጅት ስም...'
                      : 'Customer or Corporate name...'
                  }
                  className="w-full px-3 py-2 border border-amber-300 bg-amber-50/40 rounded-lg text-sm"
                />
              )}
            </div>

            {activeDish && (
              <div className="p-3.5 rounded-xl bg-slate-900 text-white flex items-center justify-between tabular-nums">
                <span className="text-slate-300">
                  {language === 'am' ? 'የቦኖ ጠቅላላ' : 'Ticket Total'}
                </span>
                <span className="text-lg font-mono font-bold text-amber-400">
                  {formatETB(activeDish.price * bonoQty)}
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={!activeDish || todayLocked}
              className="w-full py-3 bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              {language === 'am' ? 'መዝግብ እና ወደ ካሸር ላክ' : 'Record & Send to Cashier'}
            </button>
          </div>
        </form>
      </div>

      {/* Live Cashier Sync Queue Preview (Compact, with Void Action) */}
      {bonoStats.pending.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-950">
              {language === 'am'
                ? 'ካሸር ማረጋገጫ የሚጠብቁ ቲኬቶች / ቦኖዎች'
                : 'Tickets & Bonos Awaiting Cashier Sync'}
            </h3>
            <span className="text-xs font-mono font-bold text-amber-700">
              {bonoStats.pending.length}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {bonoStats.pending.map((b) => (
              <div
                key={b.id}
                className="p-3 rounded-lg bg-amber-50/50 border border-amber-200 text-xs flex items-center justify-between gap-2 tabular-nums"
              >
                <div className="space-y-0.5">
                  <div className="font-bold text-slate-950">
                    {b.bonoNumber} · {b.quantity}x {b.dishName}
                  </div>
                  <div className="text-slate-600">
                    <strong className="font-mono text-slate-900">{formatETB(b.totalAmount)}</strong>{' '}
                    · {formatStreamLabel(b.ticketType)}
                    {b.isCredit ? ` · Credit (${b.creditParty})` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={todayLocked}
                  onClick={() => {
                    setVoidTarget(b);
                    setVoidReason('');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 font-semibold rounded-lg cursor-pointer shrink-0 no-print disabled:opacity-50"
                >
                  <Ban className="w-3 h-3" />
                  <span>{language === 'am' ? 'ሰርዝ' : 'Void'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Toggleable Kitchen & Jebena Buna Stock Balance */}
      {showKitchenStock && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-bold text-slate-900">
              {language === 'am'
                ? 'የኪችን እና የጀበና ቡና ስቶክ ክምችት'
                : 'Kitchen & Jebena Buna Stock Balance'}
            </span>
            <TableExportBar
              onExportCsv={() =>
                exportToCSV(
                  `kitchen-jebena-stock-${todayISO}`,
                  ['Ingredient', 'Unit', 'Kitchen Bal', 'Jebena Buna Bal', 'Main Store'],
                  kitchenIngredients.map((item) => [
                    item.name,
                    item.unit,
                    item.kitchenQty ?? 0,
                    item.jebenaQty ?? 0,
                    item.quantity,
                  ])
                )
              }
            />
          </div>
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="py-2.5 px-4">Ingredient</th>
                  <th className="py-2.5 px-4 text-right">Kitchen Bal</th>
                  <th className="py-2.5 px-4 text-right">Jebena Buna Bal</th>
                  <th className="py-2.5 px-4 text-right">Main Store</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {kitchenIngredients.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-semibold text-slate-900">
                      {language === 'am' ? item.amharicName || item.name : item.name}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-slate-950">
                      {item.kitchenQty ?? 0} {item.unit}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-amber-800">
                      {item.jebenaQty ?? 0} {item.unit}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                      {item.quantity} {item.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Toggleable Full Bono / Ticket Log */}
      {showBonoLog && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-bold text-slate-900">
              {language === 'am'
                ? 'የኪችን፣ የስጋ ቤት እና የጀበና ቡና ቦኖ ታሪክ'
                : 'Kitchen, Butchery & Jebena Buna Ticket Log'}
            </span>
            <TableExportBar
              onExportCsv={() =>
                exportToCSV(
                  `kitchen-bonos-${todayISO}`,
                  [
                    'Bono #',
                    'Stream',
                    'Date',
                    'Item',
                    'Qty',
                    'Total (ETB)',
                    'Cashier Status',
                    'Void Reason',
                  ],
                  db.kitchenBonos.map((b) => [
                    b.bonoNumber,
                    b.ticketType ?? 'kitchen_ticket',
                    b.date,
                    b.dishName,
                    b.quantity,
                    b.totalAmount,
                    b.cashierStatus,
                    b.voidReason ?? '',
                  ])
                )
              }
            />
          </div>
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="py-2.5 px-4">Bono # & Stream</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Item</th>
                  <th className="py-2.5 px-4 text-right">Qty</th>
                  <th className="py-2.5 px-4 text-right">Amount (ETB)</th>
                  <th className="py-2.5 px-4">Status / Void Reason</th>
                  <th className="py-2.5 px-4 text-right no-print">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.kitchenBonos.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      {language === 'am' ? 'ምንም ቦኖ አልተመዘገበም።' : 'No Bono orders recorded yet.'}
                    </td>
                  </tr>
                ) : (
                  db.kitchenBonos.slice(0, 60).map((b) => {
                    const isVoided = b.voided || b.cashierStatus === 'Voided';
                    return (
                      <tr key={b.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4">
                          <div className="font-mono font-bold text-slate-900">{b.bonoNumber}</div>
                          <div className="text-[11px] text-slate-500">
                            {formatStreamLabel(b.ticketType)}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 tabular-nums">
                          {formatDisplayDate(b.date, calendarMode, language)}
                        </td>
                        <td className="py-2.5 px-4 font-semibold text-slate-900">
                          {b.dishName}
                          {b.isCredit && (
                            <span className="ml-1.5 text-[11px] font-normal text-amber-800">
                              · Credit ({b.creditParty})
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {b.quantity}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold">
                          {formatETB(b.totalAmount)}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`font-semibold ${
                              isVoided
                                ? 'text-rose-700'
                                : b.cashierStatus === 'Synced with Cashier'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {b.cashierStatus}
                          </span>
                          {b.voidReason && (
                            <div className="text-[11px] text-rose-700">{b.voidReason}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right no-print">
                          {!isVoided ? (
                            <button
                              type="button"
                              disabled={todayLocked}
                              onClick={() => {
                                setVoidTarget(b);
                                setVoidReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-rose-200 text-rose-700 hover:bg-rose-50 font-semibold rounded cursor-pointer disabled:opacity-45"
                            >
                              <Ban className="w-3 h-3" />
                              <span>{language === 'am' ? 'ሰርዝ' : 'Void'}</span>
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Void Bono Modal (Mandatory Reason) */}
      {voidTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Ban className="w-5 h-5 text-rose-600" />
                <h3 className="text-base font-bold text-slate-950">
                  {language === 'am'
                    ? `ቦኖ መሰረዣ (${voidTarget.bonoNumber})`
                    : `Void Ticket (${voidTarget.bonoNumber})`}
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
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs tabular-nums">
              <div className="font-bold text-slate-900">
                {voidTarget.quantity}x {voidTarget.dishName} · {formatETB(voidTarget.totalAmount)}
              </div>
              <div className="text-slate-500">
                {formatStreamLabel(voidTarget.ticketType)} · {voidTarget.cashierStatus}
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
                      ? 'ለምሳሌ፡ ደንበኛ ትዕዛዝ ሰረዘ / የተሳሳተ ብዛት...'
                      : 'e.g., Customer cancelled order or wrong item entry'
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

      {/* Request Ingredients from Store Modal */}
      {showRequestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-950">
                {activeFlow === 'jebena_buna'
                  ? language === 'am'
                    ? 'ለጀበና ቡና ከስቶር ቡና መጠየቂያ'
                    : 'Request Coffee Stock for Jebena Buna'
                  : language === 'am'
                  ? 'ከስቶር ግብዓት መጠየቂያ'
                  : 'Request Ingredients from Store'}
              </h3>
              <button
                type="button"
                onClick={() => setShowRequestModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitRequisition} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'am' ? 'ግብዓት ይምረጡ (LOV)' : 'Select Ingredient (LOV)'}
                </label>
                <select
                  value={reqItemId}
                  onChange={(e) => setReqItemId(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm"
                >
                  {activeIngredients.map((i) => (
                    <option key={i.id} value={i.id}>
                      {language === 'am' ? i.amharicName || i.name : i.name} (Store: {i.quantity}{' '}
                      {i.unit})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'am' ? 'ብዛት' : 'Quantity'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={reqQty}
                  onChange={(e) => setReqQty(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'am' ? 'ማስታወሻ' : 'Notes (Optional)'}
                </label>
                <input
                  type="text"
                  value={reqNotes}
                  onChange={(e) => setReqNotes(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRequestModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  {language === 'am' ? 'ተው' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 text-amber-400 font-bold rounded-lg cursor-pointer"
                >
                  {language === 'am' ? 'ጥያቄ ላክ' : 'Send to Storekeeper'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Kitchen / Jebena Wastage Modal */}
      {showWastageModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-950">
                {activeFlow === 'jebena_buna'
                  ? language === 'am'
                    ? 'የጀበና ቡና ብክነት መመዝገቢያ'
                    : 'Record Jebena Buna Wastage'
                  : language === 'am'
                  ? 'የኪችን ብክነት / ብልሽት መመዝገቢያ'
                  : 'Record Kitchen Wastage / Spoilage'}
              </h3>
              <button
                type="button"
                onClick={() => setShowWastageModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitWastage} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'am' ? 'ግብዓት (LOV)' : 'Ingredient (LOV)'}
                </label>
                <select
                  value={wasteItemId}
                  onChange={(e) => setWasteItemId(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm"
                >
                  {activeIngredients.map((i) => (
                    <option key={i.id} value={i.id}>
                      {language === 'am' ? i.amharicName || i.name : i.name} (
                      {activeFlow === 'jebena_buna'
                        ? `Jebena: ${i.jebenaQty ?? 0}`
                        : `Kitchen: ${i.kitchenQty ?? 0}`}{' '}
                      {i.unit})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'am' ? 'ምክንያት' : 'Reason'}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {KITCHEN_WASTAGE_REASONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setWasteReason(r)}
                      className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                        wasteReason === r
                          ? 'bg-slate-900 text-amber-400 border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'am' ? 'ብዛት' : 'Quantity'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={wasteQty}
                  onChange={(e) => setWasteQty(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'am' ? 'ማስታወሻ' : 'Notes (Optional)'}
                </label>
                <input
                  type="text"
                  value={wasteNotes}
                  onChange={(e) => setWasteNotes(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowWastageModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  {language === 'am' ? 'ተው' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white font-bold rounded-lg cursor-pointer"
                >
                  {language === 'am' ? 'ብክነት መዝግብ' : 'Record Wastage'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
