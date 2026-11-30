import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { getItemValuation, useHotel } from '../../context/HotelContext';
import {
  InventoryCategory,
  IssueDepartment,
  PaymentMethod,
  ValuationMethod,
} from '../../types/hotel';
import { formatDisplayDate, formatETB, getTodayISO } from '../../utils/ethiopianCalendar';
import { exportToCSV } from '../../utils/exportUtils';
import { PrintHeader } from '../common/PrintHeader';
import { TableExportBar } from '../common/TableExportBar';

type InventoryTab = 'levels' | 'requisitions' | 'stock_in' | 'stock_out' | 'wastage';

const CATEGORY_LABELS: Record<InventoryCategory, { en: string; am: string }> = {
  food_kitchen: { en: 'Food & Kitchen', am: 'ምግብ ነክ' },
  beverages_bar: { en: 'Beverages & Bar', am: 'መጠጦች' },
  housekeeping: { en: 'Consumables & Cleaning', am: 'አላቂ እና ጽዳት' },
  fixed_assets: { en: 'Fixed Assets', am: 'ቋሚ ንብረቶች' },
};

const PAGE_SIZE = 25;

export const InventoryModule: React.FC = () => {
  const {
    db,
    t,
    language,
    calendarMode,
    activeUser,
    permissions,
    setActiveModule,
    quickActionModal,
    setQuickActionModal,
    addInventoryItem,
    recordStockIn,
    recordStockOut,
    recordWastage,
    createRequisition,
    fulfillRequisition,
    rejectRequisition,
    reloadCatalogFromCsv,
  } = useHotel();

  const [activeTab, setActiveTab] = useState<InventoryTab>('levels');
  const [categoryFilter, setCategoryFilter] = useState<'all' | InventoryCategory>(
    activeUser.role === 'barman' ? 'beverages_bar' : 'all'
  );
  const [subCategoryFilter, setSubCategoryFilter] = useState<string>('all');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [valuationMethod, setValuationMethod] = useState<ValuationMethod>('wac');
  const [currentPage, setCurrentPage] = useState(1);
  const [actionNotice, setActionNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Modals
  const [modalOpen, setModalOpen] = useState<
    'add_item' | 'stock_in' | 'stock_out' | 'wastage' | 'requisition' | null
  >(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (quickActionModal === 'stock_out') {
      setModalOpen('stock_out');
      setQuickActionModal(null);
    } else if (quickActionModal === 'requisition') {
      setActiveTab('requisitions');
      setModalOpen('requisition');
      setQuickActionModal(null);
    }
  }, [quickActionModal, setQuickActionModal]);

  useEffect(() => {
    setSubCategoryFilter('all');
    setCurrentPage(1);
  }, [categoryFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [subCategoryFilter, lowStockOnly, searchQuery]);

  // Add Item Form
  const [newSku, setNewSku] = useState('');
  const [newName, setNewName] = useState('');
  const [newAmName, setNewAmName] = useState('');
  const [newCat, setNewCat] = useState<InventoryCategory>('food_kitchen');
  const [newUnit, setNewUnit] = useState('Kilogram (Kg)');
  const [newQty, setNewQty] = useState('0');
  const [newMin, setNewMin] = useState('10');
  const [newCost, setNewCost] = useState('100');

  // Stock-In Form
  const [inItemId, setInItemId] = useState(db.inventory[0]?.id ?? '');
  const [inQty, setInQty] = useState('');
  const [inPrice, setInPrice] = useState('');
  const [inSupplier, setInSupplier] = useState('');
  const [inInvoice, setInInvoice] = useState('');
  const [inExpiry, setInExpiry] = useState('');
  const [inDate, setInDate] = useState(getTodayISO());
  const [inPostFinance, setInPostFinance] = useState(true);
  const [inPayMethod, setInPayMethod] = useState<PaymentMethod>('Bank Transfer');

  // Stock-Out Form
  const [outItemId, setOutItemId] = useState(db.inventory[0]?.id ?? '');
  const [outQty, setOutQty] = useState('');
  const [outDept, setOutDept] = useState<IssueDepartment>('Kitchen');
  const [outStaff, setOutStaff] = useState('');
  const [outDate, setOutDate] = useState(getTodayISO());
  const [outNotes, setOutNotes] = useState('');

  // Wastage Form
  const [wasItemId, setWasItemId] = useState(db.inventory[0]?.id ?? '');
  const [wasQty, setWasQty] = useState('');
  const [wasReason, setWasReason] = useState('Expired / Spoilage');
  const [wasDate, setWasDate] = useState(getTodayISO());
  const [wasNotes, setWasNotes] = useState('');

  // Requisition Form (Barman / Dept Request)
  const defaultReqItem =
    db.inventory.find((i) => i.category === 'beverages_bar')?.id ?? db.inventory[0]?.id ?? '';
  const [reqItemId, setReqItemId] = useState(defaultReqItem);
  const [reqQty, setReqQty] = useState('4');
  const [reqDept, setReqDept] = useState<IssueDepartment>(
    activeUser.role === 'barman' ? 'Bar' : 'Kitchen'
  );
  const [reqDate, setReqDate] = useState(getTodayISO());
  const [reqNotes, setReqNotes] = useState('');

  useEffect(() => {
    const firstId = db.inventory[0]?.id ?? '';
    const firstBevId =
      db.inventory.find((i) => i.category === 'beverages_bar')?.id ?? firstId;
    if (!inItemId || !db.inventory.some((i) => i.id === inItemId)) {
      setInItemId(firstId);
    }
    if (!outItemId || !db.inventory.some((i) => i.id === outItemId)) {
      setOutItemId(firstId);
    }
    if (!wasItemId || !db.inventory.some((i) => i.id === wasItemId)) {
      setWasItemId(firstId);
    }
    if (!reqItemId || !db.inventory.some((i) => i.id === reqItemId)) {
      setReqItemId(activeUser.role === 'barman' ? firstBevId : firstId);
    }
  }, [db.inventory, activeUser.role, inItemId, outItemId, wasItemId, reqItemId]);

  const availableSubCategories = useMemo(() => {
    const set = new Set<string>();
    db.inventory.forEach((item) => {
      if (categoryFilter === 'all' || item.category === categoryFilter) {
        if (item.subCategory) set.add(item.subCategory);
      }
    });
    return Array.from(set).sort();
  }, [db.inventory, categoryFilter]);

  const filteredItems = useMemo(() => {
    return db.inventory.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (subCategoryFilter !== 'all' && item.subCategory !== subCategoryFilter) return false;
      if (lowStockOnly && item.quantity > item.minThreshold) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.amharicName.toLowerCase().includes(q) ||
          item.sku.toLowerCase().includes(q) ||
          (item.subCategory?.toLowerCase().includes(q) ?? false) ||
          (item.brandOrLocation?.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }, [db.inventory, categoryFilter, subCategoryFilter, lowStockOnly, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredItems.slice(start, start + PAGE_SIZE);
  }, [filteredItems, currentPage]);

  // Per-Category Valuation & Counts (WAC or FIFO)
  const categoryStats = useMemo(() => {
    const stats = {
      all: { count: 0, value: 0, low: 0 },
      food_kitchen: { count: 0, value: 0, low: 0 },
      beverages_bar: { count: 0, value: 0, low: 0 },
      housekeeping: { count: 0, value: 0, low: 0 },
      fixed_assets: { count: 0, value: 0, low: 0 },
    };

    db.inventory.forEach((item) => {
      const val = getItemValuation(item, valuationMethod);
      const isLow = item.quantity <= item.minThreshold ? 1 : 0;
      stats.all.count += 1;
      stats.all.value += val;
      stats.all.low += isLow;

      stats[item.category].count += 1;
      stats[item.category].value += val;
      stats[item.category].low += isLow;
    });

    return stats;
  }, [db.inventory, valuationMethod]);

  const filteredCategoryValue = useMemo(() => {
    return filteredItems.reduce(
      (sum, item) => sum + getItemValuation(item, valuationMethod),
      0
    );
  }, [filteredItems, valuationMethod]);

  const pendingRequisitionsCount = useMemo(
    () => db.requisitions.filter((r) => r.status === 'Pending').length,
    [db.requisitions]
  );

  const stockInMovements = useMemo(
    () => db.movements.filter((m) => m.type === 'stock_in'),
    [db.movements]
  );
  const stockOutMovements = useMemo(
    () => db.movements.filter((m) => m.type === 'stock_out'),
    [db.movements]
  );
  const wastageMovements = useMemo(
    () => db.movements.filter((m) => m.type === 'wastage'),
    [db.movements]
  );

  const handleSyncCsvCatalog = async () => {
    const count = await reloadCatalogFromCsv();
    if (count > 0) {
      setActionNotice({
        type: 'ok',
        text: `Synced ${count} clean catalog items (0 opening stock) from the Ethiopian hotel catalog CSV files.`,
      });
    }
  };

  const handleExportCsv = () => {
    if (activeTab === 'levels') {
      exportToCSV(
        `sidama-rediet-inventory-${valuationMethod}`,
        [
          'SKU',
          'Item Name',
          'Amharic Name',
          'Category',
          'Sub-Category',
          'Brand / Location',
          'Qty On Hand',
          'Issuance Unit',
          'Stock-In Unit',
          'Min Threshold',
          'Unit Cost (WAC)',
          `Valuation (${valuationMethod.toUpperCase()})`,
          'Status',
        ],
        filteredItems.map((i) => [
          i.sku,
          i.name,
          i.amharicName,
          CATEGORY_LABELS[i.category].en,
          i.subCategory ?? '',
          i.brandOrLocation ?? '',
          i.quantity,
          i.unit,
          i.stockInUnit ?? '',
          i.minThreshold,
          i.wacCost,
          getItemValuation(i, valuationMethod),
          i.quantity <= i.minThreshold ? 'LOW STOCK' : 'Nominal',
        ])
      );
    } else if (activeTab === 'requisitions') {
      exportToCSV(
        'sidama-rediet-requisitions',
        ['Date', 'Item', 'Qty', 'Unit', 'Est. Value (ETB)', 'Department', 'Requested By', 'Role', 'Status', 'Handled By'],
        db.requisitions.map((r) => [
          r.date,
          r.itemName,
          r.quantity,
          r.unit,
          r.estimatedValue,
          r.department,
          r.requestedBy,
          r.requestedRole,
          r.status,
          r.handledBy ?? '',
        ])
      );
    } else if (activeTab === 'stock_in') {
      exportToCSV(
        'sidama-rediet-stock-in',
        ['Date', 'Item', 'Qty', 'Unit', 'Unit Price (ETB)', 'Total (ETB)', 'Supplier', 'Invoice No', 'Expiry', 'Recorded By'],
        stockInMovements.map((m) => [
          m.date,
          m.itemName,
          m.quantity,
          m.unit,
          m.unitPrice,
          m.totalValue,
          m.supplierName ?? '',
          m.invoiceNumber ?? '',
          m.expiryDate ?? '',
          m.recordedBy,
        ])
      );
    } else if (activeTab === 'stock_out') {
      exportToCSV(
        'sidama-rediet-stock-out',
        ['Date', 'Item', 'Qty', 'Unit', 'Value (ETB)', 'Department', 'Staff Signature', 'Notes', 'Recorded By'],
        stockOutMovements.map((m) => [
          m.date,
          m.itemName,
          m.quantity,
          m.unit,
          m.totalValue,
          m.department ?? '',
          m.staffName ?? '',
          m.notes ?? '',
          m.recordedBy,
        ])
      );
    } else {
      exportToCSV(
        'sidama-rediet-wastage-log',
        ['Date', 'Item', 'Qty', 'Unit', 'Loss Value (ETB)', 'Reason', 'Notes', 'Recorded By'],
        wastageMovements.map((m) => [
          m.date,
          m.itemName,
          m.quantity,
          m.unit,
          m.totalValue,
          m.wastageReason ?? '',
          m.notes ?? '',
          m.recordedBy,
        ])
      );
    }
  };

  const handleAddItemSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSku.trim() || !newName.trim()) {
      setFormError('SKU and Item Name are required.');
      return;
    }
    addInventoryItem({
      sku: newSku,
      name: newName,
      amharicName: newAmName,
      category: newCat,
      unit: newUnit,
      quantity: Number(newQty) || 0,
      minThreshold: Number(newMin) || 0,
      unitCost: Number(newCost) || 0,
    });
    setModalOpen(null);
    setNewSku('');
    setNewName('');
    setNewAmName('');
    setFormError(null);
  };

  const handleStockInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(inQty);
    const price = Number(inPrice);
    if (!inItemId || qty <= 0 || price <= 0 || !inSupplier.trim() || !inInvoice.trim()) {
      setFormError('Please provide item, positive quantity, unit price, supplier, and invoice number.');
      return;
    }
    recordStockIn({
      itemId: inItemId,
      quantity: qty,
      unitPrice: price,
      supplierName: inSupplier.trim(),
      invoiceNumber: inInvoice.trim(),
      expiryDate: inExpiry || undefined,
      date: inDate,
      postToFinance: inPostFinance,
      paymentMethod: inPayMethod,
    });
    setModalOpen(null);
    setInQty('');
    setInPrice('');
    setInSupplier('');
    setInInvoice('');
    setInExpiry('');
    setFormError(null);
    setActionNotice({
      type: 'ok',
      text: inPostFinance
        ? 'Stock-In recorded & Supplier Invoice posted to Finance for payment approval.'
        : 'Stock-In recorded successfully.',
    });
  };

  const handleStockOutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(outQty);
    if (!outItemId || qty <= 0 || !outStaff.trim()) {
      setFormError('Please select an item, positive quantity, and responsible staff name.');
      return;
    }
    const res = recordStockOut({
      itemId: outItemId,
      quantity: qty,
      department: outDept,
      staffName: outStaff.trim(),
      date: outDate,
      notes: outNotes.trim() || undefined,
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to issue stock.');
      return;
    }
    setModalOpen(null);
    setOutQty('');
    setOutStaff('');
    setOutNotes('');
    setFormError(null);
  };

  const handleWastageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(wasQty);
    if (!wasItemId || qty <= 0 || !wasReason.trim()) {
      setFormError('Please select an item, positive quantity, and reason.');
      return;
    }
    const res = recordWastage({
      itemId: wasItemId,
      quantity: qty,
      wastageReason: wasReason.trim(),
      date: wasDate,
      notes: wasNotes.trim() || undefined,
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to log wastage.');
      return;
    }
    setModalOpen(null);
    setWasQty('');
    setWasNotes('');
    setFormError(null);
  };

  const handleRequisitionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(reqQty);
    if (!reqItemId || qty <= 0) {
      setFormError('Please select an item and positive requested quantity.');
      return;
    }
    createRequisition({
      itemId: reqItemId,
      quantity: qty,
      department: reqDept,
      date: reqDate,
      notes: reqNotes.trim() || undefined,
    });
    setModalOpen(null);
    setReqQty('4');
    setReqNotes('');
    setFormError(null);
    setActiveTab('requisitions');
    setActionNotice({
      type: 'ok',
      text: 'Stock Requisition submitted to Store Keeper for approval & issuance.',
    });
  };

  const handleFulfillRequisition = (reqId: string) => {
    const res = fulfillRequisition(reqId);
    if (!res.ok) {
      setActionNotice({ type: 'err', text: res.error ?? 'Failed to fulfill requisition.' });
    } else {
      setActionNotice({
        type: 'ok',
        text: 'Requisition approved, stock deducted, and Issuance voucher logged.',
      });
    }
  };

  const openModal = (
    type: 'add_item' | 'stock_in' | 'stock_out' | 'wastage' | 'requisition'
  ) => {
    setFormError(null);
    if (type === 'requisition') {
      setReqDept(activeUser.role === 'barman' ? 'Bar' : 'Kitchen');
    }
    setModalOpen(type);
  };

  return (
    <div className="space-y-6">
      <PrintHeader
        reportTitle="Hotel Stock & Category Valuation Report"
        reportSubtitle={`Valuation Method: ${valuationMethod.toUpperCase()} · Grand Total Value: ${formatETB(categoryStats.all.value)} · ${filteredItems.length} Items Shown`}
      />

      {/* Header & Role-Aware Action Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {t.inventory.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">{t.inventory.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {permissions.canRequestStock && (
            <button
              type="button"
              onClick={() => openModal('requisition')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-800 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer shadow-xs"
            >
              <Send className="w-3.5 h-3.5 text-red-700" />
              <span>{t.inventory.btnRequestStock}</span>
            </button>
          )}
          {activeUser.role === 'barman' && (
            <button
              type="button"
              onClick={() => {
                setActiveModule('finance');
                setQuickActionModal('sale');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5 text-white" />
              <span>Post Bar Sales (የባር ሽያጭ)</span>
            </button>
          )}
          {permissions.canManageInventory && (
            <>
              <button
                type="button"
                onClick={() => openModal('stock_in')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer shadow-xs"
              >
                <ArrowDownLeft className="w-3.5 h-3.5 text-white" />
                <span>{t.inventory.btnStockIn}</span>
              </button>
              <button
                type="button"
                onClick={() => openModal('stock_out')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-500" />
                <span>{t.inventory.btnStockOut}</span>
              </button>
              <button
                type="button"
                onClick={() => openModal('add_item')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-slate-500" />
                <span>{t.inventory.btnAddItem}</span>
              </button>
            </>
          )}
          {permissions.canLogWastage && (
            <button
              type="button"
              onClick={() => openModal('wastage')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t.inventory.btnWastage}</span>
            </button>
          )}
        </div>
      </div>

      {actionNotice && (
        <div
          className={`rounded-lg px-4 py-2.5 flex items-center justify-between text-xs border no-print ${
            actionNotice.type === 'ok'
              ? 'bg-red-50 border-red-200 text-red-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{actionNotice.text}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="font-semibold hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Category Total Valuation Cards (Visible in both UI and Print!) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {(
          [
            { key: 'all', label: t.inventory.catAll, stat: categoryStats.all },
            { key: 'food_kitchen', label: t.inventory.catFood, stat: categoryStats.food_kitchen },
            { key: 'beverages_bar', label: t.inventory.catBeverage, stat: categoryStats.beverages_bar },
            { key: 'housekeeping', label: t.inventory.catHousekeeping, stat: categoryStats.housekeeping },
            { key: 'fixed_assets', label: t.inventory.catFixed, stat: categoryStats.fixed_assets },
          ] as const
        ).map((c) => {
          const active = categoryFilter === c.key;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => {
                setActiveTab('levels');
                setCategoryFilter(c.key);
              }}
              className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                active
                  ? 'bg-red-700 text-white border-red-800 shadow-sm'
                  : 'bg-white text-neutral-800 border-neutral-200/90 hover:border-red-300'
              }`}
            >
              <div
                className={`text-xs font-medium truncate ${
                  active ? 'text-red-100' : 'text-neutral-500'
                }`}
              >
                {c.label}
              </div>
              <div className="mt-2 text-base font-bold font-mono tabular-nums">
                {formatETB(c.stat.value, false)}
              </div>
              <div
                className={`mt-1 flex items-center justify-between text-[11px] tabular-nums ${
                  active ? 'text-red-100' : 'text-neutral-500'
                }`}
              >
                <span>{c.stat.count} SKUs</span>
                {c.stat.low > 0 && (
                  <span className={active ? 'text-white font-semibold' : 'text-red-700 font-semibold'}>
                    {c.stat.low} low
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Valuation & Pending Requisitions Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
          <div className="text-xs font-medium text-slate-500">
            {categoryFilter === 'all'
              ? t.inventory.totalValuation
              : `Selected Category Value (${CATEGORY_LABELS[categoryFilter].en})`}
          </div>
          <div className="mt-1.5 text-xl font-bold text-slate-900 font-mono tabular-nums">
            {formatETB(filteredCategoryValue)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Method: {valuationMethod === 'wac' ? 'Weighted Average Cost (WAC)' : 'First-In, First-Out (FIFO)'}
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
          <div className="text-xs font-medium text-slate-500">
            Pending Requisitions · Low Stock
          </div>
          <div className="mt-1.5 flex items-baseline gap-3 font-mono tabular-nums">
            <span className="text-xl font-bold text-amber-700">
              {pendingRequisitionsCount} Requests
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-sm font-semibold text-slate-700">
              {categoryStats.all.low} Low SKUs
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Bar Man & Dept requests awaiting Store Keeper issuance
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-4 flex flex-col justify-between no-print shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Valuation & Catalog Sync</span>
            <button
              type="button"
              onClick={handleSyncCsvCatalog}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700 hover:underline cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Sync CSV Catalog</span>
            </button>
          </div>
          <div className="mt-2 inline-flex items-center p-1 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setValuationMethod('wac')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                valuationMethod === 'wac'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.inventory.valuationWac}
            </button>
            <button
              type="button"
              onClick={() => setValuationMethod('fifo')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                valuationMethod === 'fifo'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.inventory.valuationFifo}
            </button>
          </div>
        </div>
      </div>

      {/* Tabs + Export Bar */}
      <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {(
              [
                { id: 'levels', label: t.inventory.tabLevels },
                {
                  id: 'requisitions',
                  label: `${t.inventory.tabRequisitions}${pendingRequisitionsCount > 0 ? ` (${pendingRequisitionsCount})` : ''}`,
                },
                { id: 'stock_in', label: t.inventory.tabStockIn },
                { id: 'stock_out', label: t.inventory.tabStockOut },
                { id: 'wastage', label: t.inventory.tabWastage },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <TableExportBar onExportCsv={handleExportCsv} />
        </div>

        {/* Filter bar for Stock Levels */}
        {activeTab === 'levels' && (
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Amharic, English, SKU, Brand..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-neutral-200 rounded-md focus:outline-none focus:ring-2 focus:ring-red-600 w-64"
                />
              </div>

              <select
                value={subCategoryFilter}
                onChange={(e) => setSubCategoryFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white border border-neutral-200 rounded-md focus:outline-none focus:ring-2 focus:ring-red-600 cursor-pointer max-w-[230px]"
              >
                <option value="all">All Sub-Categories ({filteredItems.length})</option>
                {availableSubCategories.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setLowStockOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                  lowStockOnly
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Low Stock Only ({categoryStats.all.low})</span>
              </button>
            </div>

            <div className="text-xs text-slate-500 tabular-nums">
              Showing {paginatedItems.length} of {filteredItems.length} items · Value:{' '}
              <span className="font-mono font-semibold text-slate-800">
                {formatETB(filteredCategoryValue, false)}
              </span>
            </div>
          </div>
        )}

        {/* Table 1: Stock Levels & Valuation */}
        {activeTab === 'levels' && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">SKU</th>
                    <th className="py-3 px-4">Item Description (Amharic / English)</th>
                    <th className="py-3 px-4">Category & Location/Brand</th>
                    <th className="py-3 px-4 text-right">On Hand</th>
                    <th className="py-3 px-4 text-right">Min</th>
                    <th className="py-3 px-4 text-right">Unit Cost</th>
                    <th className="py-3 px-4 text-right">
                      Total Value ({valuationMethod.toUpperCase()})
                    </th>
                    <th className="py-3 px-4">{t.common.status}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-500">
                        {t.common.noData}
                      </td>
                    </tr>
                  ) : (
                    paginatedItems.map((item) => {
                      const isLow = item.quantity <= item.minThreshold;
                      const itemVal = getItemValuation(item, valuationMethod);
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                            {item.sku}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-slate-900">
                              {language === 'am' ? item.amharicName : item.name}
                            </div>
                            <div className="text-xs text-slate-500">
                              {language === 'am' ? item.name : item.amharicName}
                              {item.stockInUnit && (
                                <span className="ml-1.5 text-slate-400">· In: {item.stockInUnit}</span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-xs text-slate-600">
                            <div className="font-medium text-slate-700">
                              {item.subCategory || CATEGORY_LABELS[item.category].en}
                            </div>
                            {item.brandOrLocation && (
                              <div className="text-[11px] text-slate-500">
                                {item.brandOrLocation}
                                {item.lifespan ? ` · ${item.lifespan}` : ''}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                            {item.quantity} <span className="text-xs font-normal text-slate-500">{item.unit}</span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                            {item.minThreshold}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                            {formatETB(item.wacCost)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                            {formatETB(itemVal)}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap text-xs">
                            {isLow ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Low Stock
                              </span>
                            ) : (
                              <span className="font-medium text-emerald-700">
                                {item.assetStatus || 'Nominal'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            {totalPages > 1 && (
              <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/50 flex items-center justify-between text-xs no-print">
                <span className="text-slate-600 tabular-nums">
                  Page {currentPage} of {totalPages} ({filteredItems.length} total items)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-slate-700 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-slate-700 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {/* Table 2: Stock Requisitions (Cross-Role Barman <-> Store Keeper Workflow) */}
        {activeTab === 'requisitions' && (
          <div className="overflow-x-auto">
            <div className="px-4 py-3 bg-red-50/70 border-b border-red-100 flex flex-wrap items-center justify-between gap-2 text-xs text-red-900 no-print">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-red-700" />
                <span>
                  {language === 'am'
                    ? 'ባር ማን ወይም ማናጀር እቃ ሲጠይቁ የስቶር ኪፐር እዚህ ላይ አጽድቆ ወጪ ያደርጋል።'
                    : 'Requests submitted by Bar Man, Manager, or Finance appear here for Store Keeper approval and automatic stock issuance.'}
                </span>
              </div>
              {permissions.canRequestStock && (
                <button
                  type="button"
                  onClick={() => openModal('requisition')}
                  className="px-3 py-1.5 font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md cursor-pointer"
                >
                  + New Request
                </button>
              )}
            </div>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">{t.common.date}</th>
                  <th className="py-3 px-4">Requested Item</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Requested By</th>
                  <th className="py-3 px-4 text-right">Qty</th>
                  <th className="py-3 px-4 text-right">Est. Value</th>
                  <th className="py-3 px-4">{t.common.status}</th>
                  <th className="py-3 px-4 text-right no-print">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {db.requisitions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-500">
                      {t.common.noData}
                    </td>
                  </tr>
                ) : (
                  db.requisitions.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDisplayDate(req.date, calendarMode, language)}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{req.itemName}</div>
                        <div className="text-xs text-slate-500">{req.notes || '—'}</div>
                      </td>
                      <td className="py-2.5 px-4 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {req.department}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                        <div className="font-medium text-slate-900">{req.requestedBy}</div>
                        <div className="text-[11px] text-slate-500">{t.roles[req.requestedRole]}</div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {req.quantity} {req.unit}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {formatETB(req.estimatedValue)}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-semibold whitespace-nowrap">
                        {req.status === 'Pending' && (
                          <span className="text-amber-700">Pending Store Issue</span>
                        )}
                        {req.status === 'Issued' && (
                          <span className="text-emerald-700">
                            Issued {req.handledBy ? `· ${req.handledBy}` : ''}
                          </span>
                        )}
                        {req.status === 'Rejected' && (
                          <span className="text-rose-700">Rejected</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap no-print">
                        {req.status === 'Pending' && permissions.canManageInventory ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleFulfillRequisition(req.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5 text-white" />
                              <span>Approve & Issue</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => rejectRequisition(req.id)}
                              className="p-1.5 text-rose-700 bg-rose-50 border border-rose-200 rounded-md hover:bg-rose-100 cursor-pointer"
                              title={t.common.reject}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Table 3: Stock-In Log */}
        {activeTab === 'stock_in' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">{t.common.date}</th>
                  <th className="py-3 px-4">Item</th>
                  <th className="py-3 px-4">Supplier & Invoice</th>
                  <th className="py-3 px-4 text-right">Qty</th>
                  <th className="py-3 px-4 text-right">Unit Price</th>
                  <th className="py-3 px-4 text-right">Total (ETB)</th>
                  <th className="py-3 px-4">Expiry</th>
                  <th className="py-3 px-4">{t.common.recordedBy}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {stockInMovements.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-500">
                      {t.common.noData}
                    </td>
                  </tr>
                ) : (
                  stockInMovements.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDisplayDate(m.date, calendarMode, language)}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{m.itemName}</td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">
                        <div className="font-medium text-slate-800">{m.supplierName}</div>
                        <div className="font-mono text-slate-500">Inv: {m.invoiceNumber}</div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                        +{m.quantity} {m.unit}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {formatETB(m.unitPrice)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {formatETB(m.totalValue)}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {m.expiryDate ? formatDisplayDate(m.expiryDate, calendarMode, language) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {m.recordedBy}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Table 4: Stock-Out / Issuance Log */}
        {activeTab === 'stock_out' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">{t.common.date}</th>
                  <th className="py-3 px-4">Item</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Received By (Staff)</th>
                  <th className="py-3 px-4 text-right">Qty Issued</th>
                  <th className="py-3 px-4 text-right">Value (ETB)</th>
                  <th className="py-3 px-4">{t.common.notes}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {stockOutMovements.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      {t.common.noData}
                    </td>
                  </tr>
                ) : (
                  stockOutMovements.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDisplayDate(m.date, calendarMode, language)}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{m.itemName}</td>
                      <td className="py-2.5 px-4 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {m.department}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-800 whitespace-nowrap">
                        {m.staffName}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        -{m.quantity} {m.unit}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {formatETB(m.totalValue)}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-500 max-w-xs truncate">
                        {m.notes || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Table 5: Wastage / Spoilage Log */}
        {activeTab === 'wastage' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">{t.common.date}</th>
                  <th className="py-3 px-4">Item</th>
                  <th className="py-3 px-4 text-right">Wasted Qty</th>
                  <th className="py-3 px-4 text-right">Financial Loss (ETB)</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">{t.common.notes}</th>
                  <th className="py-3 px-4">{t.common.recordedBy}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {wastageMovements.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      {t.common.noData}
                    </td>
                  </tr>
                ) : (
                  wastageMovements.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDisplayDate(m.date, calendarMode, language)}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{m.itemName}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-rose-700 whitespace-nowrap">
                        -{m.quantity} {m.unit}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-rose-700 whitespace-nowrap">
                        {formatETB(m.totalValue)}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-medium text-slate-800">
                        {m.wastageReason}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-500">{m.notes || '—'}</td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {m.recordedBy}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Dialogs */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-lg w-full p-6">
            <h3 className="text-lg font-bold text-slate-900 mb-4">
              {modalOpen === 'add_item' && t.inventory.btnAddItem}
              {modalOpen === 'stock_in' && t.inventory.btnStockIn}
              {modalOpen === 'stock_out' && t.inventory.btnStockOut}
              {modalOpen === 'wastage' && t.inventory.btnWastage}
              {modalOpen === 'requisition' && t.inventory.btnRequestStock}
            </h3>

            {formError && (
              <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {formError}
              </div>
            )}

            {modalOpen === 'requisition' && (
              <form onSubmit={handleRequisitionSubmit} className="space-y-3.5 text-sm">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Select Item from Store Catalog
                  </label>
                  <select
                    value={reqItemId}
                    onChange={(e) => setReqItemId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  >
                    {db.inventory
                      .filter((i) =>
                        activeUser.role === 'barman' ? i.category === 'beverages_bar' : true
                      )
                      .map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.sku} — {i.amharicName} ({i.name}) [Store Stock: {i.quantity} {i.unit}]
                        </option>
                      ))}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Quantity Needed
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={reqQty}
                      onChange={(e) => setReqQty(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Department
                    </label>
                    <select
                      value={reqDept}
                      onChange={(e) => setReqDept(e.target.value as IssueDepartment)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    >
                      <option value="Bar">Bar</option>
                      <option value="Kitchen">Kitchen</option>
                      <option value="Cleaning & Facility">Cleaning & Facility</option>
                      <option value="Maintenance">Maintenance</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                    <input
                      type="date"
                      value={reqDate}
                      onChange={(e) => setReqDate(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Shift / Purpose Notes
                  </label>
                  <input
                    type="text"
                    value={reqNotes}
                    onChange={(e) => setReqNotes(e.target.value)}
                    placeholder="e.g. Evening terrace bar stock replenishment"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setModalOpen(null)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer"
                  >
                    Submit to Store Keeper
                  </button>
                </div>
              </form>
            )}

            {modalOpen === 'add_item' && (
              <form onSubmit={handleAddItemSubmit} className="space-y-3.5 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">SKU Code</label>
                    <input
                      type="text"
                      required
                      value={newSku}
                      onChange={(e) => setNewSku(e.target.value)}
                      placeholder="e.g. FD-099"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                    <select
                      value={newCat}
                      onChange={(e) => setNewCat(e.target.value as InventoryCategory)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    >
                      <option value="food_kitchen">Food & Kitchen (ምግብ ነክ)</option>
                      <option value="beverages_bar">Beverages & Bar (መጠጦች)</option>
                      <option value="housekeeping">Consumables & Cleaning (አላቂ እቃዎች)</option>
                      <option value="fixed_assets">Fixed Assets (ቋሚ ንብረቶች)</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Item Name (English)</label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Aleta Wondo Honey"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Item Name (Amharic)</label>
                  <input
                    type="text"
                    value={newAmName}
                    onChange={(e) => setNewAmName(e.target.value)}
                    placeholder="e.g. የአለታ ወንዶ ማር"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div className="grid grid-cols-4 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Unit</label>
                    <input
                      type="text"
                      required
                      value={newUnit}
                      onChange={(e) => setNewUnit(e.target.value)}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Opening Qty</label>
                    <input
                      type="number"
                      step="0.01"
                      value={newQty}
                      onChange={(e) => setNewQty(e.target.value)}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Min Alert</label>
                    <input
                      type="number"
                      step="0.01"
                      value={newMin}
                      onChange={(e) => setNewMin(e.target.value)}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Unit Cost</label>
                    <input
                      type="number"
                      step="0.01"
                      value={newCost}
                      onChange={(e) => setNewCost(e.target.value)}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setModalOpen(null)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer"
                  >
                    {t.common.save}
                  </button>
                </div>
              </form>
            )}

            {modalOpen === 'stock_in' && (
              <form onSubmit={handleStockInSubmit} className="space-y-3.5 text-sm">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Select Item</label>
                  <select
                    value={inItemId}
                    onChange={(e) => setInItemId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  >
                    {db.inventory.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.sku} — {i.amharicName} ({i.name}) [On hand: {i.quantity}]
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Quantity Received</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={inQty}
                      onChange={(e) => setInQty(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Unit Price (ETB)</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={inPrice}
                      onChange={(e) => setInPrice(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Supplier Name</label>
                    <input
                      type="text"
                      required
                      value={inSupplier}
                      onChange={(e) => setInSupplier(e.target.value)}
                      placeholder="e.g. Aleta Wondo Supplier"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Invoice Number</label>
                    <input
                      type="text"
                      required
                      value={inInvoice}
                      onChange={(e) => setInInvoice(e.target.value)}
                      placeholder="e.g. INV-4590"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Date Received</label>
                    <input
                      type="date"
                      value={inDate}
                      onChange={(e) => setInDate(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Expiry Date (Optional)</label>
                    <input
                      type="date"
                      value={inExpiry}
                      onChange={(e) => setInExpiry(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                </div>

                {/* Connected Finance Workflow Checkbox */}
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inPostFinance}
                      onChange={(e) => setInPostFinance(e.target.checked)}
                      className="rounded border-neutral-300 text-red-700 focus:ring-red-600"
                    />
                    <span>Post Supplier Invoice directly to Finance Expense Ledger</span>
                  </label>
                  {inPostFinance && (
                    <div className="flex items-center gap-2 pl-5">
                      <span className="text-[11px] text-slate-500">Payment Channel:</span>
                      <select
                        value={inPayMethod}
                        onChange={(e) => setInPayMethod(e.target.value as PaymentMethod)}
                        className="px-2 py-1 text-xs border border-slate-200 rounded bg-white"
                      >
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="Cash">Cash</option>
                        <option value="Telebirr">Telebirr</option>
                        <option value="CBE Birr">CBE Birr</option>
                      </select>
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setModalOpen(null)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer"
                  >
                    {t.common.save}
                  </button>
                </div>
              </form>
            )}

            {modalOpen === 'stock_out' && (
              <form onSubmit={handleStockOutSubmit} className="space-y-3.5 text-sm">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Select Item</label>
                  <select
                    value={outItemId}
                    onChange={(e) => setOutItemId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  >
                    {db.inventory.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.sku} — {i.amharicName} ({i.name}) [Avail: {i.quantity} {i.unit}]
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Quantity to Issue</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={outQty}
                      onChange={(e) => setOutQty(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
                    <select
                      value={outDept}
                      onChange={(e) => setOutDept(e.target.value as IssueDepartment)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    >
                      <option value="Kitchen">Kitchen</option>
                      <option value="Bar">Bar</option>
                      <option value="Cleaning & Facility">Cleaning & Facility</option>
                      <option value="Maintenance">Maintenance</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Responsible Staff Signature / Name
                    </label>
                    <input
                      type="text"
                      required
                      value={outStaff}
                      onChange={(e) => setOutStaff(e.target.value)}
                      placeholder="e.g. Bereket Shiferaw"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Issue Date</label>
                    <input
                      type="date"
                      value={outDate}
                      onChange={(e) => setOutDate(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                  <input
                    type="text"
                    value={outNotes}
                    onChange={(e) => setOutNotes(e.target.value)}
                    placeholder="Purpose or shift reference"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setModalOpen(null)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer"
                  >
                    {t.common.save}
                  </button>
                </div>
              </form>
            )}

            {modalOpen === 'wastage' && (
              <form onSubmit={handleWastageSubmit} className="space-y-3.5 text-sm">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Select Item</label>
                  <select
                    value={wasItemId}
                    onChange={(e) => setWasItemId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  >
                    {db.inventory.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.sku} — {i.amharicName} ({i.name}) [Avail: {i.quantity} {i.unit}]
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Wasted Quantity</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={wasQty}
                      onChange={(e) => setWasQty(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                    <input
                      type="date"
                      value={wasDate}
                      onChange={(e) => setWasDate(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Reason for Spoilage / Damage</label>
                  <select
                    value={wasReason}
                    onChange={(e) => setWasReason(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  >
                    <option value="Expired / Spoilage">Expired / Spoilage</option>
                    <option value="Cold Room Temperature Issue">Cold Room Temperature Issue</option>
                    <option value="Bottle Breakage / Handling">Bottle Breakage / Handling</option>
                    <option value="Kitchen Preparation Loss">Kitchen Preparation Loss</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Notes / Witness</label>
                  <input
                    type="text"
                    value={wasNotes}
                    onChange={(e) => setWasNotes(e.target.value)}
                    placeholder="Supervisor sign-off details"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setModalOpen(null)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer"
                  >
                    {t.common.save}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
