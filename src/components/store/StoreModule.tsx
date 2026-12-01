import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Boxes,
  Check,
  ClipboardCheck,
  Eye,
  EyeOff,
  PackageCheck,
  Pencil,
  Plus,
  Repeat,
  Search,
  Send,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import { useHotel } from '../../context/HotelContext';
import {
  BottleReturnDirection,
  BottleReturnPartyType,
  InventoryCategory,
  InventoryItem,
  IssueDepartment,
} from '../../types/hotel';
import { formatDisplayDate, formatETB, getTodayISO } from '../../utils/ethiopianCalendar';
import { exportToCSV } from '../../utils/exportUtils';
import { PrintHeader } from '../common/PrintHeader';
import { TableExportBar } from '../common/TableExportBar';

type StoreTab = 'stock' | 'crates' | 'assets';

const TARGET_DEPARTMENTS: IssueDepartment[] = [
  'Bar',
  'Kitchen',
  'Jebena Buna',
  'Cleaning & Facility',
];

const BOTTLE_SIDES: Array<{
  type: BottleReturnPartyType;
  labelEn: string;
  labelAm: string;
  defaultDirection: BottleReturnDirection;
  placeholderEn: string;
  placeholderAm: string;
}> = [
  {
    type: 'Customer',
    labelEn: 'Given to Customer',
    labelAm: 'ለደንበኛ የተሰጠ',
    defaultDirection: 'Issued Out',
    placeholderEn: 'Customer Name / Table',
    placeholderAm: 'የደንበኛ ስም',
  },
  {
    type: 'Beer Distributor',
    labelEn: 'From Beer Distributors',
    labelAm: 'ከቢራ አከፋፋዮች የመጣ',
    defaultDirection: 'Owed',
    placeholderEn: 'Distributor Name (e.g., BGI / Heineken / Habesha)',
    placeholderAm: 'የአከፋፋይ ስም (ለምሳሌ BGI / ሐበሻ)',
  },
];

const ASSET_CATEGORIES = [
  'Kitchen Equipment',
  'Bar Equipment',
  'Store Racks & Fixtures',
  'POS & Electronics',
  'Power & Safety',
  'Dining Furniture',
];

const ASSET_LOCATIONS = [
  'Main Store',
  'Kitchen',
  'Bar',
  'Cashier',
  'Jebena Buna',
  'Dining',
  'Cleaning & Facility',
];

const ASSET_LIFESPANS = ['2-3 Years', '3-5 Years', '5-8 Years', '8-10 Years', '10+ Years'];

const ASSET_STATUSES = ['Active', 'In Store', 'Under Repair', 'Damaged / Retired'] as const;

export const StoreModule: React.FC = () => {
  const {
    db,
    language,
    calendarMode,
    receiveStorePurchase,
    fulfillRequisition,
    rejectRequisition,
    recordStockOut,
    createRequisition,
    submitStoreReconciliation,
    recordBottleReturn,
    confirmBottleReturn,
    updateBottleReturnProgress,
    addInventoryItem,
    updateFixedAsset,
  } = useHotel();

  const todayISO = getTodayISO();

  // Active Storekeeper tab (Stock | Empty Crates | Fixed Assets Register)
  const [activeTab, setActiveTab] = useState<StoreTab>('stock');

  // Consumable items vs Fixed Assets separation
  const consumableInventory = useMemo(
    () => db.inventory.filter((i) => i.category !== 'fixed_assets'),
    [db.inventory]
  );

  const fixedAssets = useMemo(
    () => db.inventory.filter((i) => i.category === 'fixed_assets'),
    [db.inventory]
  );

  // Direct Issue LOV state
  const [issueDept, setIssueDept] = useState<IssueDepartment>('Bar');
  const [issueItemId, setIssueItemId] = useState(consumableInventory[0]?.id ?? '');
  const [issueQty, setIssueQty] = useState('1');
  const [issueStaff, setIssueStaff] = useState('');

  // Request to Owner modal state
  const [showRequestOwner, setShowRequestOwner] = useState(false);
  const [reqItemId, setReqItemId] = useState(consumableInventory[0]?.id ?? '');
  const [reqQty, setReqQty] = useState('5');
  const [reqNote, setReqNote] = useState('');

  // Reconciliation note + physical count
  const [recPeriod, setRecPeriod] = useState(`Store Settlement (${todayISO})`);
  const [recPhysicalVal, setRecPhysicalVal] = useState('');
  const [recNote, setRecNote] = useState('');

  // Stock Balance & Movements controls
  const [stockCategoryFilter, setStockCategoryFilter] = useState<
    'ALL' | Exclude<InventoryCategory, 'fixed_assets'>
  >('ALL');
  const [showMovementLog, setShowMovementLog] = useState(false);
  const [stockSearch, setStockSearch] = useState('');

  // Empty Crates & Bottle Return Ledger state (Defaults to 'Crate' for Storekeeper)
  const beverageItems = useMemo(
    () =>
      db.inventory.filter(
        (i) =>
          i.category === 'beverages_bar' &&
          i.id !== 'inv-coffee' &&
          !i.name.toLowerCase().includes('coffee')
      ),
    [db.inventory]
  );
  const [bottleItemId, setBottleItemId] = useState('');
  const [bottlePartyType, setBottlePartyType] = useState<BottleReturnPartyType>('Beer Distributor');
  const [bottlePartyName, setBottlePartyName] = useState('');
  const [bottleDirection, setBottleDirection] = useState<BottleReturnDirection>('Owed');
  const [bottleQty, setBottleQty] = useState('1');
  const [bottleUnit, setBottleUnit] = useState<'Crate' | 'Bottle'>('Crate');
  const [bottleNotes, setBottleNotes] = useState('');
  const [bottleSideFilter, setBottleSideFilter] = useState<
    'ALL' | 'Customer' | 'Beer Distributor'
  >('ALL');
  const [bottleStatusFilter, setBottleStatusFilter] = useState<'ALL' | 'OPEN' | 'COMPLETED'>('ALL');

  // Fixed Assets Register filter & modals
  const [assetLocationFilter, setAssetLocationFilter] = useState<string>('ALL');
  const [assetStatusFilter, setAssetStatusFilter] = useState<string>('ALL');
  const [assetSearch, setAssetSearch] = useState('');
  const [showAddAssetModal, setShowAddAssetModal] = useState(false);
  const [newAssetSku, setNewAssetSku] = useState('');
  const [newAssetName, setNewAssetName] = useState('');
  const [newAssetAmName, setNewAssetAmName] = useState('');
  const [newAssetCategory, setNewAssetCategory] = useState(ASSET_CATEGORIES[0]);
  const [newAssetLocation, setNewAssetLocation] = useState(ASSET_LOCATIONS[0]);
  const [newAssetUnit, setNewAssetUnit] = useState<'Piece' | 'Set'>('Piece');
  const [newAssetLifespan, setNewAssetLifespan] = useState(ASSET_LIFESPANS[2]);
  const [newAssetStatus, setNewAssetStatus] = useState<string>('Active');
  const [newAssetQty, setNewAssetQty] = useState('1');
  const [newAssetCost, setNewAssetCost] = useState('15000');

  // Edit Fixed Asset modal state
  const [editingAsset, setEditingAsset] = useState<InventoryItem | null>(null);
  const [editAssetStatus, setEditAssetStatus] = useState('Active');
  const [editAssetLocation, setEditAssetLocation] = useState('Main Store');
  const [editAssetLifespan, setEditAssetLifespan] = useState('5-8 Years');
  const [editAssetQty, setEditAssetQty] = useState('1');

  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const pendingPurchases = useMemo(
    () => db.storePurchases.filter((p) => p.status === 'Pending Store Receipt'),
    [db.storePurchases]
  );

  const pendingDeptRequests = useMemo(
    () =>
      db.requisitions.filter(
        (r) =>
          r.status === 'Pending' &&
          r.requestTarget !== 'owner' &&
          r.department !== 'Main Store'
      ),
    [db.requisitions]
  );

  const pendingBottleConfirmations = useMemo(
    () => db.bottleReturns.filter((b) => b.status === 'Pending Store Confirmation'),
    [db.bottleReturns]
  );

  const issueCandidates = useMemo(() => {
    if (issueDept === 'Bar') {
      return db.inventory.filter(
        (i) =>
          i.category === 'beverages_bar' &&
          i.id !== 'inv-coffee' &&
          !i.name.toLowerCase().includes('coffee')
      );
    }
    if (issueDept === 'Jebena Buna') {
      const coffeeItems = db.inventory.filter(
        (i) =>
          i.id === 'inv-coffee' ||
          i.name.toLowerCase().includes('coffee') ||
          i.name.toLowerCase().includes('buna') ||
          (i.subCategory ?? '').toLowerCase().includes('coffee')
      );
      return coffeeItems.length > 0
        ? coffeeItems
        : db.inventory.filter((i) => i.category === 'food_kitchen');
    }
    if (issueDept === 'Kitchen') {
      return db.inventory.filter((i) => i.category === 'food_kitchen' && i.id !== 'inv-coffee');
    }
    return db.inventory.filter(
      (i) => i.category === 'housekeeping' || i.category === 'fixed_assets'
    );
  }, [db.inventory, issueDept]);

  const selectedIssueItem = useMemo(
    () =>
      issueCandidates.find((i) => i.id === issueItemId) ??
      issueCandidates[0] ??
      consumableInventory[0],
    [issueCandidates, issueItemId, consumableInventory]
  );

  const selectedBottleItem = useMemo(
    () =>
      beverageItems.find((i) => i.id === bottleItemId) ??
      beverageItems[0] ??
      consumableInventory[0],
    [beverageItems, bottleItemId, consumableInventory]
  );

  const storeTotals = useMemo(() => {
    const inVal = db.movements
      .filter((m) => m.type === 'stock_in')
      .reduce((s, m) => s + m.totalValue, 0);
    const outVal = db.movements
      .filter((m) => m.type === 'stock_out')
      .reduce((s, m) => s + m.totalValue, 0);
    const remVal = consumableInventory.reduce((s, i) => s + i.quantity * i.wacCost, 0);
    const lowStockCount = consumableInventory.filter((i) => i.quantity <= i.minThreshold).length;
    return { inVal, outVal, remVal, lowStockCount };
  }, [db.movements, consumableInventory]);

  // Empty Crates & Bottles summary stats
  const crateSummary = useMemo(() => {
    let customerOpenCrates = 0;
    let customerOpenBottles = 0;
    let distributorOpenCrates = 0;
    let distributorOpenBottles = 0;
    let completedCount = 0;

    db.bottleReturns.forEach((b) => {
      const returned = b.returnedQty ?? 0;
      const rem = Math.max(0, b.quantity - returned);
      if (b.returnStatus === 'Full Return' || rem === 0) {
        completedCount += 1;
        return;
      }
      if (b.partyType === 'Customer') {
        if (b.unit === 'Crate') customerOpenCrates += rem;
        else customerOpenBottles += rem;
      } else if (b.partyType === 'Beer Distributor' || b.partyType === 'Supplier') {
        if (b.unit === 'Crate') distributorOpenCrates += rem;
        else distributorOpenBottles += rem;
      }
    });

    return {
      customerOpenCrates,
      customerOpenBottles,
      distributorOpenCrates,
      distributorOpenBottles,
      totalOpenCrates: customerOpenCrates + distributorOpenCrates,
      totalOpenBottles: customerOpenBottles + distributorOpenBottles,
      completedCount,
    };
  }, [db.bottleReturns]);

  // Fixed Assets summary & filtered list
  const assetSummary = useMemo(() => {
    const totalUnits = fixedAssets.reduce((s, a) => s + a.quantity, 0);
    const totalValue = fixedAssets.reduce((s, a) => s + a.quantity * a.wacCost, 0);
    const activeCount = fixedAssets
      .filter((a) => (a.assetStatus ?? 'Active') === 'Active')
      .reduce((s, a) => s + a.quantity, 0);
    const repairCount = fixedAssets
      .filter((a) => (a.assetStatus ?? 'Active') === 'Under Repair')
      .reduce((s, a) => s + a.quantity, 0);
    return { totalTypes: fixedAssets.length, totalUnits, totalValue, activeCount, repairCount };
  }, [fixedAssets]);

  const filteredStock = useMemo(() => {
    return consumableInventory.filter((i) => {
      if (stockCategoryFilter !== 'ALL' && i.category !== stockCategoryFilter) return false;
      if (!stockSearch.trim()) return true;
      const q = stockSearch.toLowerCase();
      return (
        i.name.toLowerCase().includes(q) ||
        i.amharicName.toLowerCase().includes(q) ||
        i.sku.toLowerCase().includes(q)
      );
    });
  }, [consumableInventory, stockCategoryFilter, stockSearch]);

  const filteredAssets = useMemo(() => {
    return fixedAssets.filter((asset) => {
      const loc = asset.brandOrLocation || 'Main Store';
      const st = asset.assetStatus || 'Active';
      if (assetLocationFilter !== 'ALL' && !loc.toLowerCase().includes(assetLocationFilter.toLowerCase())) {
        return false;
      }
      if (assetStatusFilter !== 'ALL' && st !== assetStatusFilter) return false;
      if (!assetSearch.trim()) return true;
      const q = assetSearch.toLowerCase();
      return (
        asset.name.toLowerCase().includes(q) ||
        asset.amharicName.toLowerCase().includes(q) ||
        asset.sku.toLowerCase().includes(q) ||
        (asset.subCategory ?? '').toLowerCase().includes(q)
      );
    });
  }, [fixedAssets, assetLocationFilter, assetStatusFilter, assetSearch]);

  const filteredBottles = useMemo(() => {
    return db.bottleReturns.filter((b) => {
      if (bottleSideFilter === 'Beer Distributor') {
        if (b.partyType !== 'Beer Distributor' && b.partyType !== 'Supplier') return false;
      } else if (bottleSideFilter !== 'ALL' && b.partyType !== bottleSideFilter) {
        return false;
      }
      const isDone = (b.returnStatus ?? 'Pending') === 'Full Return';
      if (bottleStatusFilter === 'OPEN' && isDone) return false;
      if (bottleStatusFilter === 'COMPLETED' && !isDone) return false;
      return true;
    });
  }, [db.bottleReturns, bottleSideFilter, bottleStatusFilter]);

  const physicalCountPreview = useMemo(() => {
    if (recPhysicalVal.trim() === '') return null;
    const num = Number(recPhysicalVal);
    if (!Number.isFinite(num) || num < 0) return null;
    return {
      physical: num,
      variance: num - storeTotals.remVal,
    };
  }, [recPhysicalVal, storeTotals.remVal]);

  const handleDirectIssue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIssueItem) return;
    const q = Number(issueQty);
    const res = recordStockOut({
      itemId: selectedIssueItem.id,
      quantity: q,
      department: issueDept,
      staffName: issueStaff.trim() || `${issueDept} Staff`,
      date: todayISO,
    });
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error ?? 'Failed to issue stock.' });
      return;
    }
    const needsDeptConfirm =
      issueDept === 'Bar' || issueDept === 'Kitchen' || issueDept === 'Jebena Buna';
    setFeedback({
      ok: true,
      text: needsDeptConfirm
        ? language === 'am'
          ? `${q} ${selectedIssueItem.unit} ${selectedIssueItem.amharicName || selectedIssueItem.name} ለ${issueDept} ተልኳል — የመቀበያ ማረጋገጫ በመጠባበቅ ላይ።`
          : `Issued ${q} ${selectedIssueItem.unit} of ${selectedIssueItem.name} to ${issueDept} — awaiting ${issueDept} receipt confirmation.`
        : language === 'am'
        ? `${q} ${selectedIssueItem.unit} ${selectedIssueItem.amharicName || selectedIssueItem.name} ለ${issueDept} ተሰጥቷል።`
        : `Issued ${q} ${selectedIssueItem.unit} of ${selectedIssueItem.name} to ${issueDept}.`,
    });
    setIssueQty('1');
  };

  const handleRequestOwnerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = reqItemId || consumableInventory[0]?.id;
    const q = Number(reqQty);
    if (!targetId || q <= 0) return;
    createRequisition({
      itemId: targetId,
      quantity: q,
      department: 'Main Store',
      requestTarget: 'owner',
      date: todayISO,
      notes: reqNote.trim() || undefined,
    });
    setShowRequestOwner(false);
    setReqNote('');
    setFeedback({
      ok: true,
      text:
        language === 'am'
          ? 'የእቃ መሙያ ጥያቄ ለባለቤቱ ተልኳል።'
          : 'Replenishment request sent to Owner/Manager.',
    });
  };

  const handleBottleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBottleItem) return;
    const q = Number(bottleQty);
    if (q <= 0 || !bottlePartyName.trim()) return;
    const res = recordBottleReturn({
      date: todayISO,
      itemId: selectedBottleItem.id,
      partyType: bottlePartyType,
      partyName: bottlePartyName.trim(),
      direction: bottleDirection,
      quantity: q,
      unit: bottleUnit,
      notes: bottleNotes.trim() || undefined,
    });
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error ?? 'Failed to record crate/bottle entry.' });
      return;
    }
    setFeedback({
      ok: true,
      text:
        language === 'am'
          ? `${q} ${bottleUnit} ${selectedBottleItem.amharicName || selectedBottleItem.name} በባዶ ሳጥኖች እና ጠርሙሶች መዝገብ ተመዝግቧል።`
          : `Recorded ${q} ${bottleUnit} (${bottleDirection}) for ${selectedBottleItem.name} · ${bottlePartyName.trim()}.`,
    });
    setBottleQty('1');
    setBottleNotes('');
    setBottlePartyName('');
  };

  const handleAddFixedAssetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = Math.max(1, Number(newAssetQty) || 1);
    const cost = Math.max(0, Number(newAssetCost) || 0);
    if (!newAssetName.trim()) return;

    const generatedSku =
      newAssetSku.trim() || `FA-${String(fixedAssets.length + 101).padStart(3, '0')}`;

    addInventoryItem({
      sku: generatedSku,
      name: newAssetName.trim(),
      amharicName: newAssetAmName.trim() || newAssetName.trim(),
      category: 'fixed_assets',
      subCategory: newAssetCategory,
      brandOrLocation: newAssetLocation,
      unit: newAssetUnit,
      lifespan: newAssetLifespan,
      assetStatus: newAssetStatus,
      quantity: q,
      minThreshold: 1,
      unitCost: cost,
    });

    setShowAddAssetModal(false);
    setNewAssetSku('');
    setNewAssetName('');
    setNewAssetAmName('');
    setNewAssetQty('1');
    setFeedback({
      ok: true,
      text:
        language === 'am'
          ? `ቋሚ ንብረት ${newAssetAmName.trim() || newAssetName.trim()} (${generatedSku}) ተመዝግቧል።`
          : `Registered fixed asset ${newAssetName.trim()} (${generatedSku}) in ${newAssetLocation}.`,
    });
  };

  const handleOpenEditAsset = (asset: InventoryItem) => {
    setEditingAsset(asset);
    setEditAssetStatus(asset.assetStatus || 'Active');
    setEditAssetLocation(asset.brandOrLocation || 'Main Store');
    setEditAssetLifespan(asset.lifespan || '5-8 Years');
    setEditAssetQty(String(asset.quantity));
  };

  const handleSaveEditAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAsset) return;
    updateFixedAsset(editingAsset.id, {
      assetStatus: editAssetStatus,
      brandOrLocation: editAssetLocation,
      lifespan: editAssetLifespan,
      quantity: Math.max(0, Number(editAssetQty) || 0),
    });
    setFeedback({
      ok: true,
      text:
        language === 'am'
          ? `የ${editingAsset.amharicName || editingAsset.name} ሁኔታ (${editAssetStatus}) ተዘምኗል።`
          : `Updated ${editingAsset.name} status to ${editAssetStatus} (${editAssetLocation}).`,
    });
    setEditingAsset(null);
  };

  return (
    <div className="space-y-6">
      <PrintHeader
        reportTitle="Sidama Rediet Hotel — Store, Empty Crates & Fixed Assets Register"
        reportSubtitle={`As of ${formatDisplayDate(todayISO, calendarMode, language)}`}
      />

      {/* Header + 3-Register Switch */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)] no-print">
        <div className="h-1 bg-amber-500" />
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
                <Boxes className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-950">
                  {language === 'am'
                    ? 'ስቶር ኪፐር — ስቶክ፣ ባዶ ሳጥኖች እና ቋሚ ንብረቶች'
                    : 'Main Store — Stock, Empty Crates & Fixed Assets'}
                </h1>
                <p className="text-xs text-slate-500">
                  {language === 'am'
                    ? 'የዕለት ተዕለት ስቶክ፣ ባዶ ሳጥኖች/ጠርሙሶች እና የሆቴሉ ቋሚ ንብረቶች መዝገብ'
                    : 'Consumable stock receipts & issues, empty crates/bottles ledger & fixed assets register'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowRequestOwner(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                <span>{language === 'am' ? 'ከባለቤቱ እቃ ጠይቅ' : 'Request Stock from Owner'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddAssetModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4 text-amber-400" />
                <span>{language === 'am' ? 'ቋሚ ንብረት መዝግብ' : 'Register Fixed Asset'}</span>
              </button>
            </div>
          </div>

          {/* 3-Register Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setActiveTab('stock')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'stock'
                  ? 'bg-slate-900 text-amber-400 border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Boxes className="w-4 h-4" />
              <span>
                {language === 'am'
                  ? `ስቶክ እና እንቅስቃሴ (${consumableInventory.length})`
                  : `Store Stock (${consumableInventory.length})`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('crates')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'crates'
                  ? 'bg-slate-900 text-amber-400 border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Repeat className="w-4 h-4" />
              <span>
                {language === 'am'
                  ? `ባዶ ሳጥኖች እና ጠርሙሶች (${crateSummary.totalOpenCrates} ሳጥን · ${crateSummary.totalOpenBottles} ጠርሙስ)`
                  : `Empty Crates & Bottles (${crateSummary.totalOpenCrates} Crates)`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('assets')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'assets'
                  ? 'bg-slate-900 text-amber-400 border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {language === 'am'
                  ? `ቋሚ ንብረቶች መዝገብ (${fixedAssets.length})`
                  : `Fixed Assets Register (${fixedAssets.length})`}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Storekeeper KPI Overview Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            {language === 'am' ? 'የስቶር ስቶክ ዋጋ' : 'Consumable Stock Value'}
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-950">
            {formatETB(storeTotals.remVal)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {consumableInventory.length} {language === 'am' ? 'እቃዎች' : 'items'} ·{' '}
            <span className={storeTotals.lowStockCount > 0 ? 'text-rose-700 font-semibold' : ''}>
              {storeTotals.lowStockCount} {language === 'am' ? 'ዝቅተኛ' : 'low stock'}
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            {language === 'am' ? 'ያልተመለሱ ባዶ ሳጥኖች' : 'Open Empty Crates'}
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-amber-700">
            {crateSummary.totalOpenCrates} {language === 'am' ? 'ሳጥን' : 'Crates'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {language === 'am' ? 'ለደንበኛ' : 'Cust'}: {crateSummary.customerOpenCrates} ·{' '}
            {language === 'am' ? 'ከአከፋፋይ' : 'Dist'}: {crateSummary.distributorOpenCrates} ·{' '}
            {crateSummary.totalOpenBottles} {language === 'am' ? 'ጠርሙስ' : 'Bottles'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            {language === 'am' ? 'የቋሚ ንብረቶች መዝገብ' : 'Fixed Assets Value'}
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-950">
            {formatETB(assetSummary.totalValue)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {assetSummary.totalUnits} {language === 'am' ? 'ቁጥር' : 'units'} ·{' '}
            <span className={assetSummary.repairCount > 0 ? 'text-amber-700 font-semibold' : ''}>
              {assetSummary.repairCount} {language === 'am' ? 'በጥገና' : 'under repair'}
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            {language === 'am' ? 'የሚጠብቁ ርክክቦች' : 'Pending Handovers'}
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-950">
            {pendingPurchases.length + pendingDeptRequests.length + pendingBottleConfirmations.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {pendingPurchases.length} {language === 'am' ? 'ግዢ' : 'in'} · {pendingDeptRequests.length}{' '}
            {language === 'am' ? 'ጥያቄ' : 'req'} · {pendingBottleConfirmations.length}{' '}
            {language === 'am' ? 'ጠርሙስ' : 'bar ret'}
          </div>
        </div>
      </div>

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

      {/* =================================================================== */}
      {/* TAB 1: STORE STOCK & OPERATIONS (ስቶክ እና እንቅስቃሴ)                 */}
      {/* =================================================================== */}
      {activeTab === 'stock' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Column 1: Receive Purchased Stock + Owner Reconciliation */}
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <PackageCheck className="w-5 h-5 text-emerald-700" />
                    <h2 className="text-base font-bold text-slate-950">
                      {language === 'am'
                        ? 'ከባለቤቱ የገባ እቃ መቀበል'
                        : 'Receive Purchased Stock'}
                    </h2>
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-500 tabular-nums">
                    {pendingPurchases.length}
                  </span>
                </div>

                {pendingPurchases.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">
                    {language === 'am'
                      ? 'መቀበል የሚጠብቅ አዲስ ግዢ የለም።'
                      : 'No pending purchases waiting for store receipt.'}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {pendingPurchases.map((p) => (
                      <div
                        key={p.id}
                        className="p-3.5 rounded-lg bg-amber-50/60 border border-amber-200 flex items-center justify-between gap-3"
                      >
                        <div className="text-xs space-y-0.5">
                          <div className="font-bold text-slate-950">
                            {p.quantity} {p.unit} · {p.itemName}
                          </div>
                          <div className="text-slate-600 tabular-nums">
                            {p.supplierName} · {formatETB(p.totalCost)} · By {p.recordedBy}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const r = receiveStorePurchase(p.id);
                            setFeedback({
                              ok: r.ok,
                              text: r.ok
                                ? language === 'am'
                                  ? `${p.quantity} ${p.unit} ${p.itemName} ወደ ስቶር ገብቷል።`
                                  : `Received ${p.quantity} ${p.unit} of ${p.itemName} into Main Store.`
                                : r.error ?? 'Error',
                            });
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg cursor-pointer shrink-0 no-print"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{language === 'am' ? 'ተቀበል' : 'Receive into Store'}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Storekeeper -> Owner Reconciliation with Physical Count Variance */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                  <ClipboardCheck className="w-5 h-5 text-amber-600" />
                  <h2 className="text-base font-bold text-slate-950">
                    {language === 'am'
                      ? 'ከባለቤቱ ጋር ሂሳብ መተሳሰብ'
                      : 'Reconcile Accounts with Owner'}
                  </h2>
                </div>

                <div className="grid grid-cols-3 gap-3 text-xs tabular-nums">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">Stock-In</div>
                    <div className="mt-1 font-mono font-bold text-emerald-700">
                      {formatETB(storeTotals.inVal)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">Stock-Out</div>
                    <div className="mt-1 font-mono font-bold text-rose-700">
                      {formatETB(storeTotals.outVal)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">System Bal</div>
                    <div className="mt-1 font-mono font-bold text-slate-950">
                      {formatETB(storeTotals.remVal)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs no-print">
                  <input
                    type="text"
                    value={recPeriod}
                    onChange={(e) => setRecPeriod(e.target.value)}
                    placeholder="Period label"
                    className="px-3 py-2 border border-slate-300 rounded-lg"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={recPhysicalVal}
                    onChange={(e) => setRecPhysicalVal(e.target.value)}
                    placeholder={
                      language === 'am' ? 'የተቆጠረ ዋጋ (ETB)' : 'Physical Count Value (ETB)'
                    }
                    className="px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                  <input
                    type="text"
                    value={recNote}
                    onChange={(e) => setRecNote(e.target.value)}
                    placeholder={language === 'am' ? 'ማብራሪያ (አማራጭ)' : 'Variance note (optional)'}
                    className="px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                {physicalCountPreview && (
                  <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs flex items-center justify-between tabular-nums">
                    <span className="text-slate-600">
                      {language === 'am'
                        ? 'የቆጠራ ልዩነት (Physical - System)'
                        : 'Physical Variance'}
                      :
                    </span>
                    <strong
                      className={`font-mono ${
                        physicalCountPreview.variance >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {physicalCountPreview.variance > 0
                        ? `+${formatETB(physicalCountPreview.variance)}`
                        : formatETB(physicalCountPreview.variance)}
                    </strong>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const parsedPhysical =
                      recPhysicalVal.trim() !== '' ? Number(recPhysicalVal) : undefined;
                    const r = submitStoreReconciliation({
                      periodLabel: recPeriod,
                      physicalStockValue:
                        parsedPhysical !== undefined && Number.isFinite(parsedPhysical)
                          ? parsedPhysical
                          : undefined,
                      varianceNote: recNote,
                    });
                    setFeedback({
                      ok: r.ok,
                      text: r.ok
                        ? language === 'am'
                          ? 'የስቶር ማተሳሰቢያ ለባለቤቱ ተልኳል።'
                          : 'Store reconciliation submitted to Owner.'
                        : r.error ?? 'Error',
                    });
                    if (r.ok) {
                      setRecNote('');
                      setRecPhysicalVal('');
                    }
                  }}
                  className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold rounded-lg cursor-pointer no-print"
                >
                  {language === 'am' ? 'ሂሳብ ለባለቤቱ አቅርብ' : 'Submit Reconciliation to Owner'}
                </button>
              </div>
            </div>

            {/* Column 2: Issue to Bar, Kitchen & Jebena Buna */}
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <h2 className="text-base font-bold text-slate-950">
                    {language === 'am'
                      ? 'የባር፣ የኪችን እና የጀበና ቡና የእቃ ጥያቄዎች'
                      : 'Department Stock Requests'}
                  </h2>
                  <span className="text-xs font-mono font-bold text-slate-500 tabular-nums">
                    {pendingDeptRequests.length}
                  </span>
                </div>

                {pendingDeptRequests.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    {language === 'am'
                      ? 'ምንም የሚጠብቅ የክፍል ጥያቄ የለም።'
                      : 'No pending Bar, Kitchen or Jebena Buna requisitions.'}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {pendingDeptRequests.map((req) => (
                      <div
                        key={req.id}
                        className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="font-bold text-slate-950">
                            {req.department} · {req.quantity} {req.unit} {req.itemName}
                          </div>
                          <div className="text-slate-500">
                            {req.requestedBy} · {formatDisplayDate(req.date, calendarMode, language)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 no-print">
                          <button
                            type="button"
                            onClick={() => {
                              const r = fulfillRequisition(req.id);
                              const isTwoStep =
                                req.department === 'Bar' ||
                                req.department === 'Kitchen' ||
                                req.department === 'Jebena Buna';
                              setFeedback({
                                ok: r.ok,
                                text: r.ok
                                  ? isTwoStep
                                    ? language === 'am'
                                      ? `${req.quantity} ${req.unit} ${req.itemName} ለ${req.department} ተልኳል — የመቀበያ ማረጋገጫ በመጠባበቅ ላይ።`
                                      : `Issued ${req.quantity} ${req.unit} of ${req.itemName} to ${req.department} — awaiting receipt confirmation.`
                                    : language === 'am'
                                    ? `${req.quantity} ${req.unit} ${req.itemName} ለ${req.department} ተሰጥቷል።`
                                    : `Issued ${req.quantity} ${req.unit} of ${req.itemName} to ${req.department}.`
                                  : r.error ?? 'Error',
                              });
                            }}
                            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold rounded-lg cursor-pointer"
                          >
                            {language === 'am' ? 'ስጥ (Issue)' : 'Issue'}
                          </button>
                          <button
                            type="button"
                            onClick={() => rejectRequisition(req.id)}
                            className="px-2.5 py-2 bg-white border border-slate-300 text-rose-700 font-semibold rounded-lg cursor-pointer"
                          >
                            {language === 'am' ? 'ተው' : 'Reject'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Direct Issue to Department (LOV) */}
              <form
                onSubmit={handleDirectIssue}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] no-print"
              >
                <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                  <ArrowRight className="w-5 h-5 text-amber-600" />
                  <div>
                    <h2 className="text-base font-bold text-slate-950">
                      {language === 'am'
                        ? 'ለባር፣ ለኪችን እና ለጀበና ቡና ቀጥታ እቃ ማውጣት'
                        : 'Direct Issue to Bar / Kitchen / Jebena Buna'}
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      {language === 'am'
                        ? 'ባር፣ ኪችን ወይም ጀበና ቡና [ተረክቤያለሁ] እስኪሉ ድረስ በመንገድ ላይ (Issued) ይቆያል።'
                        : 'Bar, Kitchen & Jebena Buna transfers remain Issued until confirmed by the receiving team.'}
                    </p>
                  </div>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="flex flex-wrap gap-2">
                    {TARGET_DEPARTMENTS.map((dept) => (
                      <button
                        key={dept}
                        type="button"
                        onClick={() => {
                          setIssueDept(dept);
                          setIssueItemId('');
                        }}
                        className={`px-3.5 py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                          issueDept === dept
                            ? 'bg-slate-900 text-amber-400 border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {dept}
                      </button>
                    ))}
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {language === 'am' ? 'እቃ ይምረጡ (LOV)' : 'Select Item (LOV)'}
                    </label>
                    <select
                      value={selectedIssueItem?.id ?? ''}
                      onChange={(e) => setIssueItemId(e.target.value)}
                      className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-medium"
                    >
                      {(issueCandidates.length > 0 ? issueCandidates : consumableInventory).map(
                        (item) => (
                          <option key={item.id} value={item.id}>
                            {language === 'am' ? item.amharicName || item.name : item.name} (
                            {item.quantity} {item.unit})
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {language === 'am' ? 'ብዛት' : 'Quantity'}
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={issueQty}
                        onChange={(e) => setIssueQty(e.target.value)}
                        className="w-full px-3 py-2.5 border border-slate-300 rounded-lg font-mono text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {language === 'am' ? 'ተቀባይ ስም' : 'Staff Receiver'}
                      </label>
                      <input
                        type="text"
                        value={issueStaff}
                        onChange={(e) => setIssueStaff(e.target.value)}
                        placeholder={`${issueDept} Staff`}
                        className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold rounded-xl cursor-pointer"
                  >
                    {language === 'am' ? `ወደ ${issueDept} አውጣ` : `Issue Stock to ${issueDept}`}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Main Store Consumable Stock Balance (Category LOV + Search + CSV) */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-sm font-bold text-slate-900">
                  {language === 'am'
                    ? 'የዋና ስቶር ስቶክ ክምችት (Consumable Stock)'
                    : 'Main Store Consumable Stock Balance'}
                </span>
                <p className="text-[11px] text-slate-500">
                  {language === 'am'
                    ? 'ቋሚ ንብረቶች በተለየ "ቋሚ ንብረቶች መዝገብ" ውስጥ ይገኛሉ'
                    : 'Fixed assets are managed separately under Fixed Assets Register'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={stockCategoryFilter}
                  onChange={(e) =>
                    setStockCategoryFilter(
                      e.target.value as 'ALL' | Exclude<InventoryCategory, 'fixed_assets'>
                    )
                  }
                  className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg no-print"
                >
                  <option value="ALL">
                    {language === 'am' ? 'ሁሉም ስቶክ (All Categories)' : 'All Consumables (LOV)'}
                  </option>
                  <option value="food_kitchen">
                    {language === 'am' ? 'ምግብ እና ወጥ ቤት' : 'Food & Kitchen'}
                  </option>
                  <option value="beverages_bar">
                    {language === 'am' ? 'መጠጦች እና ባር' : 'Beverages & Bar'}
                  </option>
                  <option value="housekeeping">
                    {language === 'am' ? 'ጽዳት እና ዕቃዎች' : 'Cleaning & Supplies'}
                  </option>
                </select>
                <div className="relative no-print">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={stockSearch}
                    onChange={(e) => setStockSearch(e.target.value)}
                    placeholder={language === 'am' ? 'እቃ ፈልግ...' : 'Search item...'}
                    className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowMovementLog((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer no-print"
                >
                  {showMovementLog ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{language === 'am' ? 'የእንቅስቃሴ ታሪክ' : 'Movements Log'}</span>
                </button>
                <TableExportBar
                  onExportCsv={() =>
                    exportToCSV(
                      `store-stock-balance-${todayISO}`,
                      ['SKU', 'Item', 'Category', 'Main Store', 'Kitchen', 'Jebena Buna', 'Bar', 'Unit', 'Unit Cost (ETB)', 'Min Threshold'],
                      filteredStock.map((i) => [
                        i.sku,
                        i.name,
                        i.category,
                        i.quantity,
                        i.kitchenQty ?? 0,
                        i.jebenaQty ?? 0,
                        i.barQty ?? 0,
                        i.unit,
                        i.wacCost,
                        i.minThreshold,
                      ])
                    )
                  }
                />
              </div>
            </div>
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="py-2.5 px-4">SKU</th>
                    <th className="py-2.5 px-4">Item</th>
                    <th className="py-2.5 px-4 text-right">Main Store</th>
                    <th className="py-2.5 px-4 text-right">Kitchen</th>
                    <th className="py-2.5 px-4 text-right">Jebena Buna</th>
                    <th className="py-2.5 px-4 text-right">Bar</th>
                    <th className="py-2.5 px-4 text-right">Min</th>
                    <th className="py-2.5 px-4 text-right">Value (ETB)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStock.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-500">
                        {language === 'am' ? 'ምንም የስቶክ እቃ አልተገኘም።' : 'No stock items match your filter.'}
                      </td>
                    </tr>
                  ) : (
                    filteredStock.map((i) => (
                      <tr key={i.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono text-slate-500">{i.sku}</td>
                        <td className="py-2.5 px-4 font-semibold text-slate-900">
                          {language === 'am' ? i.amharicName || i.name : i.name}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono tabular-nums font-bold ${
                            i.quantity <= i.minThreshold ? 'text-rose-700' : 'text-slate-950'
                          }`}
                        >
                          {i.quantity} {i.unit}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                          {i.kitchenQty ?? 0}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                          {i.jebenaQty ?? 0}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                          {i.barQty ?? 0}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                          {i.minThreshold}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-800">
                          {formatETB(i.quantity * i.wacCost)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Toggleable Movements Log */}
          {showMovementLog && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm font-bold text-slate-900">
                  {language === 'am' ? 'የስቶር ገቢ እና ወጪ ታሪክ' : 'Store Stock Movements'}
                </span>
                <TableExportBar
                  onExportCsv={() =>
                    exportToCSV(
                      `store-movements-${todayISO}`,
                      ['Date', 'Type', 'Item', 'Qty', 'Unit', 'Dept / Supplier', 'Recorded By'],
                      db.movements.map((m) => [
                        m.date,
                        m.type,
                        m.itemName,
                        m.quantity,
                        m.unit,
                        m.department || m.supplierName || 'Main Store',
                        m.recordedBy,
                      ])
                    )
                  }
                />
              </div>
              <div className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                    <tr>
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Type</th>
                      <th className="py-2.5 px-4">Item</th>
                      <th className="py-2.5 px-4 text-right">Qty</th>
                      <th className="py-2.5 px-4">Dept / Supplier</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {db.movements.slice(0, 40).map((m) => (
                      <tr key={m.id}>
                        <td className="py-2.5 px-4 tabular-nums">
                          {formatDisplayDate(m.date, calendarMode, language)}
                        </td>
                        <td className="py-2.5 px-4 font-semibold">
                          <span
                            className={
                              m.type === 'stock_in' ? 'text-emerald-700' : 'text-rose-700'
                            }
                          >
                            {m.type === 'stock_in'
                              ? 'Stock-In'
                              : m.type === 'stock_out'
                              ? 'Issued'
                              : 'Wastage'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-semibold text-slate-900">{m.itemName}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {m.quantity} {m.unit}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">
                          {m.department || m.supplierName || 'Main Store'}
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

      {/* =================================================================== */}
      {/* TAB 2: EMPTY CRATES & BOTTLES (ባዶ ሳጥኖች እና ጠርሙሶች)                */}
      {/* =================================================================== */}
      {activeTab === 'crates' && (
        <div className="space-y-6">
          {/* Empty Crates Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {language === 'am' ? 'ለደንበኛ የተሰጡ ያልተመለሱ' : 'Open Customer Crates / Bottles'}
              </div>
              <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-950">
                {crateSummary.customerOpenCrates} {language === 'am' ? 'ሳጥን' : 'Crates'} ·{' '}
                {crateSummary.customerOpenBottles} {language === 'am' ? 'ጠርሙስ' : 'Bottles'}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {language === 'am' ? 'ከቢራ አከፋፋዮች ያሉ ባዶ ሳጥኖች' : 'Open Beer Distributor Crates'}
              </div>
              <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-amber-700">
                {crateSummary.distributorOpenCrates} {language === 'am' ? 'ሳጥን' : 'Crates'} ·{' '}
                {crateSummary.distributorOpenBottles} {language === 'am' ? 'ጠርሙስ' : 'Bottles'}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {language === 'am' ? 'በሙሉ የተመለሱ መዝገቦች' : 'Completed Full Returns'}
              </div>
              <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-emerald-700">
                {crateSummary.completedCount} / {db.bottleReturns.length}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Record Empty Crate / Bottle Form */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                <Repeat className="w-5 h-5 text-amber-600" />
                <div>
                  <h2 className="text-base font-bold text-slate-950">
                    {language === 'am'
                      ? 'የባዶ ሳጥኖች እና ጠርሙሶች መዝገብ'
                      : 'Record Empty Crate / Bottle'}
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {language === 'am'
                      ? 'ለደንበኛ የተሰጠ እና ከቢራ አከፋፋዮች የመጣ'
                      : 'Given to Customer & From Beer Distributors'}
                  </p>
                </div>
              </div>

              {pendingBottleConfirmations.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-amber-900">
                    {language === 'am'
                      ? 'ከባር የተመለሱ ማረጋገጫ የሚጠብቁ'
                      : 'Pending Bar Bottle/Crate Returns'}
                  </div>
                  {pendingBottleConfirmations.map((entry) => (
                    <div
                      key={entry.id}
                      className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="tabular-nums">
                        <div className="font-bold text-slate-950">
                          {entry.quantity} {entry.unit} · {entry.itemName}
                        </div>
                        <div className="text-slate-600">{entry.partyName}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const res = confirmBottleReturn(entry.id);
                          setFeedback({
                            ok: res.ok,
                            text: res.ok
                              ? language === 'am'
                                ? `${entry.quantity} ${entry.unit} ${entry.itemName} መመለሱ ተረጋግጧል።`
                                : `Confirmed receipt of ${entry.quantity} ${entry.unit} (${entry.itemName}).`
                              : res.error ?? 'Error',
                          });
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg cursor-pointer shrink-0 no-print"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{language === 'am' ? 'ተረከብ' : 'Confirm'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleBottleSubmit} className="space-y-3 text-xs no-print">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'የመዝገብ ወገን (LOV)' : 'Select Ledger Side'}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {BOTTLE_SIDES.map((side) => (
                      <button
                        key={side.type}
                        type="button"
                        onClick={() => {
                          setBottlePartyType(side.type);
                          setBottleDirection(side.defaultDirection);
                          setBottlePartyName('');
                        }}
                        className={`px-3 py-2 rounded-lg font-bold border text-center cursor-pointer transition-colors ${
                          bottlePartyType === side.type
                            ? 'bg-slate-900 text-amber-400 border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {language === 'am' ? side.labelAm : side.labelEn}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'መጠጥ / የቢራ ዓይነት (LOV)' : 'Beverage Item (LOV)'}
                  </label>
                  <select
                    value={selectedBottleItem?.id ?? ''}
                    onChange={(e) => setBottleItemId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-medium"
                  >
                    {(beverageItems.length > 0 ? beverageItems : consumableInventory).map(
                      (item) => (
                        <option key={item.id} value={item.id}>
                          {language === 'am' ? item.amharicName || item.name : item.name}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'የደንበኛ / አከፋፋይ ስም' : 'Party Name'}
                  </label>
                  <input
                    type="text"
                    required
                    value={bottlePartyName}
                    onChange={(e) => setBottlePartyName(e.target.value)}
                    placeholder={
                      language === 'am'
                        ? BOTTLE_SIDES.find((s) => s.type === bottlePartyType)?.placeholderAm ??
                          'ስም ያስገቡ'
                        : BOTTLE_SIDES.find((s) => s.type === bottlePartyType)?.placeholderEn ??
                          'Customer or Distributor Name'
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {language === 'am' ? 'ብዛት' : 'Quantity'}
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={bottleQty}
                      onChange={(e) => setBottleQty(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {language === 'am' ? 'መለኪያ' : 'Unit'}
                    </label>
                    <div className="flex gap-1">
                      {(['Crate', 'Bottle'] as const).map((u) => (
                        <button
                          key={u}
                          type="button"
                          onClick={() => setBottleUnit(u)}
                          className={`flex-1 py-2 rounded-lg font-semibold border cursor-pointer ${
                            bottleUnit === u
                              ? 'bg-slate-900 text-amber-400 border-slate-900'
                              : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          {u === 'Crate' ? (language === 'am' ? 'ሳጥን' : 'Crate') : language === 'am' ? 'ጠርሙስ' : 'Bottle'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <input
                  type="text"
                  value={bottleNotes}
                  onChange={(e) => setBottleNotes(e.target.value)}
                  placeholder={language === 'am' ? 'ማስታወሻ (አማራጭ)' : 'Notes (optional)'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />

                <button
                  type="submit"
                  className="w-full py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-lg cursor-pointer"
                >
                  {language === 'am' ? 'በባዶ ሳጥን መዝገብ አስገባ' : 'Record Crate / Bottle Entry'}
                </button>
              </form>
            </div>

            {/* Empty Crates & Bottles Ledger Table */}
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">
                    {language === 'am'
                      ? 'የባዶ ሳጥኖች እና ጠርሙሶች ዝርዝር'
                      : 'Empty Crates & Bottles Ledger'}
                  </span>
                  <div className="flex items-center gap-1 no-print">
                    {(
                      [
                        { id: 'ALL', en: 'All', am: 'ሁሉም' },
                        { id: 'Customer', en: 'Given to Customer', am: 'ለደንበኛ የተሰጠ' },
                        {
                          id: 'Beer Distributor',
                          en: 'From Beer Distributors',
                          am: 'ከቢራ አከፋፋዮች',
                        },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setBottleSideFilter(tab.id)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border cursor-pointer ${
                          bottleSideFilter === tab.id
                            ? 'bg-slate-900 text-amber-400 border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {language === 'am' ? tab.am : tab.en}
                      </button>
                    ))}
                  </div>
                  <select
                    value={bottleStatusFilter}
                    onChange={(e) =>
                      setBottleStatusFilter(e.target.value as 'ALL' | 'OPEN' | 'COMPLETED')
                    }
                    className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded-md no-print"
                  >
                    <option value="ALL">
                      {language === 'am' ? 'ሁሉም ሁኔታ' : 'All Statuses'}
                    </option>
                    <option value="OPEN">
                      {language === 'am' ? 'ያልተመለሱ (Open)' : 'Open / Partial'}
                    </option>
                    <option value="COMPLETED">
                      {language === 'am' ? 'በሙሉ የተመለሱ' : 'Full Return'}
                    </option>
                  </select>
                </div>
                <TableExportBar
                  onExportCsv={() =>
                    exportToCSV(
                      `empty-crates-bottles-${todayISO}`,
                      [
                        'Date',
                        'Item',
                        'Side',
                        'Party Name',
                        'Returned',
                        'Total',
                        'Remaining',
                        'Unit',
                        'Return Status',
                        'Recorded By',
                      ],
                      filteredBottles.map((b) => [
                        b.date,
                        b.itemName,
                        b.partyType,
                        b.partyName,
                        b.returnedQty ?? 0,
                        b.quantity,
                        Math.max(0, b.quantity - (b.returnedQty ?? 0)),
                        b.unit,
                        b.returnStatus ?? 'Pending',
                        b.recordedBy,
                      ])
                    )
                  }
                />
              </div>

              <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                    <tr>
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Side & Party</th>
                      <th className="py-2.5 px-4">Item</th>
                      <th className="py-2.5 px-4 text-right">Returned / Total</th>
                      <th className="py-2.5 px-4 text-right">Remaining</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right no-print">Return Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBottles.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500">
                          {language === 'am'
                            ? 'ምንም የባዶ ሳጥኖች ወይም ጠርሙሶች መዝገብ የለም።'
                            : 'No empty crate or bottle records match this filter.'}
                        </td>
                      </tr>
                    ) : (
                      filteredBottles.map((b) => {
                        const returned = b.returnedQty ?? 0;
                        const remaining = Math.max(0, b.quantity - returned);
                        const progress = b.returnStatus ?? 'Pending';
                        return (
                          <tr key={b.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-4 tabular-nums">
                              {formatDisplayDate(b.date, calendarMode, language)}
                            </td>
                            <td className="py-2.5 px-4 text-slate-700">
                              <div className="font-bold text-slate-900">{b.partyName}</div>
                              <div className="text-[11px] text-slate-500">
                                {b.partyType === 'Customer'
                                  ? language === 'am'
                                    ? 'ለደንበኛ የተሰጠ'
                                    : 'Given to Customer'
                                  : b.partyType === 'Beer Distributor' ||
                                    b.partyType === 'Supplier'
                                  ? language === 'am'
                                    ? 'ከቢራ አከፋፋዮች'
                                    : 'From Beer Distributors'
                                  : b.partyType}
                              </div>
                            </td>
                            <td className="py-2.5 px-4 font-semibold text-slate-900">
                              {b.itemName}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold">
                              {returned}/{b.quantity} {b.unit}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-rose-700">
                              {remaining} {b.unit}
                            </td>
                            <td className="py-2.5 px-4 font-semibold">
                              <span
                                className={
                                  progress === 'Full Return'
                                    ? 'text-emerald-700'
                                    : progress === 'Partial Return'
                                    ? 'text-amber-700'
                                    : 'text-rose-700'
                                }
                              >
                                {progress}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-right no-print">
                              {progress === 'Full Return' ? (
                                <span className="text-emerald-700 font-semibold">
                                  {language === 'am' ? 'ተጠናቋል' : 'Completed'}
                                </span>
                              ) : (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const r = updateBottleReturnProgress({
                                        entryId: b.id,
                                        action: 'partial',
                                      });
                                      setFeedback({
                                        ok: r.ok,
                                        text: r.ok
                                          ? language === 'am'
                                            ? `${b.itemName} (${b.partyName}) በከፊል ተመልሷል።`
                                            : `Marked partial return for ${b.partyName} (${b.itemName}).`
                                          : r.error ?? 'Error',
                                      });
                                    }}
                                    className="px-2.5 py-1 bg-white border border-amber-300 text-amber-800 hover:bg-amber-50 font-bold rounded cursor-pointer whitespace-nowrap"
                                  >
                                    {language === 'am' ? 'ተመለሰ በከፊል' : 'Partial Return'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const r = updateBottleReturnProgress({
                                        entryId: b.id,
                                        action: 'full',
                                      });
                                      setFeedback({
                                        ok: r.ok,
                                        text: r.ok
                                          ? language === 'am'
                                            ? `${b.itemName} (${b.partyName}) በሙሉ ተመልሷል።`
                                            : `Marked full return for ${b.partyName} (${b.itemName}).`
                                          : r.error ?? 'Error',
                                      });
                                    }}
                                    className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded cursor-pointer whitespace-nowrap"
                                  >
                                    {language === 'am' ? 'ተመለሰ በሙሉ' : 'Full Return'}
                                  </button>
                                </div>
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
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: FIXED ASSETS REGISTER (ቋሚ ንብረቶች መዝገብ)                       */}
      {/* =================================================================== */}
      {activeTab === 'assets' && (
        <div className="space-y-6">
          {/* Fixed Assets Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {language === 'am' ? 'ጠቅላላ የተመዘገቡ ንብረቶች' : 'Total Registered Assets'}
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-950">
                {assetSummary.totalUnits}{' '}
                <span className="text-xs font-normal text-slate-500">
                  ({assetSummary.totalTypes} {language === 'am' ? 'ዓይነት' : 'types'})
                </span>
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {language === 'am' ? 'በአገልግሎት ላይ (Active)' : 'Active in Service'}
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-emerald-700">
                {assetSummary.activeCount}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {language === 'am' ? 'ጥገና ላይ (Under Repair)' : 'Under Repair'}
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-amber-700">
                {assetSummary.repairCount}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {language === 'am' ? 'ጠቅላላ የንብረት ዋጋ' : 'Total Asset Value'}
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-950">
                {formatETB(assetSummary.totalValue)}
              </div>
            </div>
          </div>

          {/* Fixed Assets Table + LOV Filters */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-950">
                  {language === 'am'
                    ? 'የሆቴሉ ቋሚ ንብረቶች መዝገብ (Fixed Assets Register)'
                    : 'Sidama Rediet Hotel — Fixed Assets Register'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {language === 'am'
                    ? 'የወጥ ቤት፣ የባር፣ የስቶር፣ የካሸር እና የኃይል አቅርቦት ቋሚ ንብረቶች'
                    : 'Kitchen, Bar, Store, Cashier POS & Facility equipment register'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={assetLocationFilter}
                  onChange={(e) => setAssetLocationFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg no-print"
                >
                  <option value="ALL">
                    {language === 'am' ? 'ሁሉም ክፍሎች (Location LOV)' : 'All Locations (LOV)'}
                  </option>
                  {ASSET_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>

                <select
                  value={assetStatusFilter}
                  onChange={(e) => setAssetStatusFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg no-print"
                >
                  <option value="ALL">
                    {language === 'am' ? 'ሁሉም ሁኔታ (Status LOV)' : 'All Statuses (LOV)'}
                  </option>
                  {ASSET_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>

                <div className="relative no-print">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={assetSearch}
                    onChange={(e) => setAssetSearch(e.target.value)}
                    placeholder={language === 'am' ? 'ንብረት ፈልግ...' : 'Search asset...'}
                    className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setShowAddAssetModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold rounded-lg cursor-pointer no-print whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{language === 'am' ? 'አዲስ ንብረት' : 'Add Asset'}</span>
                </button>

                <TableExportBar
                  onExportCsv={() =>
                    exportToCSV(
                      `fixed-assets-register-${todayISO}`,
                      [
                        'Asset Code',
                        'Asset Name',
                        'Amharic Name',
                        'Category',
                        'Location',
                        'Quantity',
                        'Unit',
                        'Lifespan',
                        'Status',
                        'Unit Value (ETB)',
                        'Total Value (ETB)',
                      ],
                      filteredAssets.map((a) => [
                        a.sku,
                        a.name,
                        a.amharicName,
                        a.subCategory || 'Fixed Asset',
                        a.brandOrLocation || 'Main Store',
                        a.quantity,
                        a.unit,
                        a.lifespan || '-',
                        a.assetStatus || 'Active',
                        a.wacCost,
                        a.quantity * a.wacCost,
                      ])
                    )
                  }
                />
              </div>
            </div>

            <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="py-2.5 px-4">Code</th>
                    <th className="py-2.5 px-4">Asset Name</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">Location</th>
                    <th className="py-2.5 px-4 text-right">Qty</th>
                    <th className="py-2.5 px-4">Lifespan</th>
                    <th className="py-2.5 px-4 text-right">Total Value (ETB)</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right no-print">Update</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAssets.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-500">
                        {language === 'am'
                          ? 'ምንም ቋሚ ንብረት አልተገኘም።'
                          : 'No fixed assets match this filter.'}
                      </td>
                    </tr>
                  ) : (
                    filteredAssets.map((asset) => {
                      const status = asset.assetStatus || 'Active';
                      return (
                        <tr key={asset.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-mono text-slate-500">{asset.sku}</td>
                          <td className="py-2.5 px-4">
                            <div className="font-bold text-slate-900">
                              {language === 'am' ? asset.amharicName || asset.name : asset.name}
                            </div>
                            {language === 'am' && asset.name && asset.amharicName !== asset.name && (
                              <div className="text-[11px] text-slate-500">{asset.name}</div>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">
                            {asset.subCategory || 'Fixed Asset'}
                          </td>
                          <td className="py-2.5 px-4 font-semibold text-slate-800">
                            {asset.brandOrLocation || 'Main Store'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-slate-950">
                            {asset.quantity} {asset.unit}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600 tabular-nums">
                            {asset.lifespan || '5-8 Years'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                            {formatETB(asset.quantity * asset.wacCost)}
                          </td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                                status === 'Active'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : status === 'In Store'
                                  ? 'bg-slate-100 text-slate-800 border-slate-200'
                                  : status === 'Under Repair'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-rose-50 text-rose-800 border-rose-200'
                              }`}
                            >
                              {status === 'Under Repair' && <Wrench className="w-3 h-3" />}
                              {status}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right no-print">
                            <button
                              type="button"
                              onClick={() => handleOpenEditAsset(asset)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-semibold rounded-md cursor-pointer whitespace-nowrap"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>{language === 'am' ? 'ሁኔታ ቀይር' : 'Update'}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Request Replenishment Modal */}
      {showRequestOwner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-950">
                {language === 'am' ? 'ከባለቤቱ እቃ መጠየቂያ' : 'Request Stock from Owner'}
              </h3>
              <button
                type="button"
                onClick={() => setShowRequestOwner(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleRequestOwnerSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'am' ? 'እቃ ይምረጡ' : 'Select Item'}
                </label>
                <select
                  value={reqItemId}
                  onChange={(e) => setReqItemId(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm"
                >
                  {consumableInventory.map((i) => (
                    <option key={i.id} value={i.id}>
                      {language === 'am' ? i.amharicName || i.name : i.name} ({i.quantity} {i.unit})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'am' ? 'ብዛት' : 'Quantity Needed'}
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
                  {language === 'am' ? 'ማስታወሻ' : 'Notes'}
                </label>
                <input
                  type="text"
                  value={reqNote}
                  onChange={(e) => setReqNote(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRequestOwner(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  {language === 'am' ? 'ተው' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 text-amber-400 font-bold rounded-lg cursor-pointer"
                >
                  {language === 'am' ? 'ጥያቄ ላክ' : 'Send Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Register Fixed Asset Modal (LOV Driven) */}
      {showAddAssetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-950">
                {language === 'am' ? 'አዲስ ቋሚ ንብረት መመዝገቢያ' : 'Register New Fixed Asset'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddAssetModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddFixedAssetSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'መለያ ኮድ (SKU)' : 'Asset Code'}
                  </label>
                  <input
                    type="text"
                    value={newAssetSku}
                    onChange={(e) => setNewAssetSku(e.target.value)}
                    placeholder={`FA-${fixedAssets.length + 101}`}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'የንብረቱ ስም (English)' : 'Asset Name (English)'}
                  </label>
                  <input
                    type="text"
                    required
                    value={newAssetName}
                    onChange={(e) => setNewAssetName(e.target.value)}
                    placeholder="e.g., Commercial Refrigerator"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'am' ? 'የንብረቱ ስም (በአማርኛ)' : 'Amharic Name'}
                </label>
                <input
                  type="text"
                  value={newAssetAmName}
                  onChange={(e) => setNewAssetAmName(e.target.value)}
                  placeholder="ለምሳሌ፡ የንግድ ፍሪጅ"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'ምድብ (LOV)' : 'Category (LOV)'}
                  </label>
                  <select
                    value={newAssetCategory}
                    onChange={(e) => setNewAssetCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  >
                    {ASSET_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'የሚገኝበት ክፍል (LOV)' : 'Location / Dept (LOV)'}
                  </label>
                  <select
                    value={newAssetLocation}
                    onChange={(e) => setNewAssetLocation(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  >
                    {ASSET_LOCATIONS.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'መለኪያ (LOV)' : 'Unit'}
                  </label>
                  <select
                    value={newAssetUnit}
                    onChange={(e) => setNewAssetUnit(e.target.value as 'Piece' | 'Set')}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="Piece">Piece</option>
                    <option value="Set">Set</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'የአገልግሎት ዘመን' : 'Est. Lifespan'}
                  </label>
                  <select
                    value={newAssetLifespan}
                    onChange={(e) => setNewAssetLifespan(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  >
                    {ASSET_LIFESPANS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'ሁኔታ (LOV)' : 'Status (LOV)'}
                  </label>
                  <select
                    value={newAssetStatus}
                    onChange={(e) => setNewAssetStatus(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  >
                    {ASSET_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'ብዛት' : 'Quantity'}
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={newAssetQty}
                    onChange={(e) => setNewAssetQty(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'የአንዱ ዋጋ (ETB)' : 'Unit Value (ETB)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={newAssetCost}
                    onChange={(e) => setNewAssetCost(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddAssetModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  {language === 'am' ? 'ተው' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 text-amber-400 font-bold rounded-lg cursor-pointer"
                >
                  {language === 'am' ? 'ንብረቱን መዝግብ' : 'Save Fixed Asset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Fixed Asset Status / Location Modal */}
      {editingAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-950">
                  {language === 'am' ? 'የቋሚ ንብረት ሁኔታ ማዘመኛ' : 'Update Fixed Asset'}
                </h3>
                <p className="text-xs text-slate-500">
                  {editingAsset.sku} ·{' '}
                  {language === 'am' ? editingAsset.amharicName || editingAsset.name : editingAsset.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEditAsset} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'am' ? 'ሁኔታ (LOV)' : 'Status (LOV)'}
                </label>
                <select
                  value={editAssetStatus}
                  onChange={(e) => setEditAssetStatus(e.target.value)}
                  className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm"
                >
                  {ASSET_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {language === 'am' ? 'የሚገኝበት ክፍል (LOV)' : 'Location / Dept (LOV)'}
                </label>
                <select
                  value={editAssetLocation}
                  onChange={(e) => setEditAssetLocation(e.target.value)}
                  className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm"
                >
                  {ASSET_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {language === 'am' ? 'የአገልግሎት ዘመን' : 'Lifespan'}
                  </label>
                  <select
                    value={editAssetLifespan}
                    onChange={(e) => setEditAssetLifespan(e.target.value)}
                    className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm"
                  >
                    {ASSET_LIFESPANS.map((l) => (
                      <option key={l} value={l}>
                        {l}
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
                    min="0"
                    step="1"
                    required
                    value={editAssetQty}
                    onChange={(e) => setEditAssetQty(e.target.value)}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-lg font-mono text-sm tabular-nums"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingAsset(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  {language === 'am' ? 'ተው' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 text-amber-400 font-bold rounded-lg cursor-pointer"
                >
                  {language === 'am' ? 'አዘምን' : 'Save Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
