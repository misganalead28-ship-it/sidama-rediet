import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Database,
  Download,
  FileText,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { useHotel } from '../../context/HotelContext';
import { UserRole } from '../../types/hotel';
import { formatDisplayDate } from '../../utils/ethiopianCalendar';
import {
  exportDatabaseJSON,
  exportToCSV,
  parseDatabaseBackupJSON,
} from '../../utils/exportUtils';
import { TestWipeScope } from '../../utils/firestoreSync';
import { PrintHeader } from '../common/PrintHeader';
import { TableExportBar } from '../common/TableExportBar';

type AdminTab = 'itadmin' | 'logs' | 'users' | 'backup';

interface PendingWipeAction {
  scope: TestWipeScope;
  titleEn: string;
  titleAm: string;
  detailEn: string;
  detailAm: string;
}

export const AdminModule: React.FC = () => {
  const {
    db,
    t,
    language,
    calendarMode,
    activeUser,
    permissions,
    addSystemUser,
    updateUserRole,
    restoreBackup,
    wipeTestData,
    reloadCatalogFromCsv,
  } = useHotel();

  const [activeTab, setActiveTab] = useState<AdminTab>(
    permissions.canCleanTestData ? 'itadmin' : 'logs'
  );
  const [moduleFilter, setModuleFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusMessage, setStatusMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [busyScope, setBusyScope] = useState<string | null>(null);
  const [pendingWipe, setPendingWipe] = useState<PendingWipeAction | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!permissions.canCleanTestData && activeTab === 'itadmin') {
      setActiveTab('logs');
    } else if (activeUser.role === 'itadmin') {
      setActiveTab('itadmin');
    }
  }, [activeUser.role, permissions.canCleanTestData, activeTab]);

  // Add User Form
  const [showAddUser, setShowAddUser] = useState(false);
  const [uName, setUName] = useState('');
  const [uAmName, setUAmName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPhone, setUPhone] = useState('');
  const [uRole, setURole] = useState<UserRole>('cashier');

  const filteredLogs = useMemo(() => {
    return db.auditLogs.filter((log) => {
      if (moduleFilter !== 'all' && log.module !== moduleFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          log.summary.toLowerCase().includes(q) ||
          log.userName.toLowerCase().includes(q) ||
          log.action.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [db.auditLogs, moduleFilter, searchQuery]);

  const handleExportLogs = () => {
    exportToCSV(
      'sidama-rediet-audit-trail',
      ['Timestamp', 'User', 'Role', 'Module', 'Action', 'Summary'],
      filteredLogs.map((l) => [
        l.timestamp,
        l.userName,
        t.roles[l.userRole],
        l.module,
        l.action,
        l.summary,
      ])
    );
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseDatabaseBackupJSON(String(reader.result ?? ''));
      if (!parsed) {
        setStatusMessage({
          type: 'err',
          text: 'Invalid backup file format. Please select a valid Sidama Rediet Hotel JSON backup.',
        });
        return;
      }
      restoreBackup(parsed);
      setStatusMessage({
        type: 'ok',
        text: 'Database backup restored successfully.',
      });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleAddUserSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uName.trim() || !uEmail.trim()) return;
    addSystemUser({
      name: uName.trim(),
      amharicName: uAmName.trim() || uName.trim(),
      email: uEmail.trim(),
      phone: uPhone.trim() || '+251 916 000 000',
      role: uRole,
      active: true,
    });
    setShowAddUser(false);
    setUName('');
    setUAmName('');
    setUEmail('');
    setUPhone('');
  };

  const handleConfirmWipe = async () => {
    if (!pendingWipe) return;
    const target = pendingWipe;
    setPendingWipe(null);
    setBusyScope(target.scope);
    try {
      const { deletedDocs } = await wipeTestData(target.scope);
      setStatusMessage({
        type: 'ok',
        text:
          language === 'am'
            ? `${target.titleAm} — ${deletedDocs} መዝገቦች በቋሚነት ተሰርዘዋል።`
            : `${target.titleEn} complete — ${deletedDocs} records permanently deleted from database.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to wipe records.',
      });
    } finally {
      setBusyScope(null);
    }
  };

  const handleLoadCleanCatalog = async () => {
    setBusyScope('catalog');
    try {
      const count = await reloadCatalogFromCsv();
      setStatusMessage({
        type: 'ok',
        text:
          language === 'am'
            ? `${count} የሆቴል እቃዎች ከ0 ክምችት ጋር ተጭነዋል።`
            : `Loaded ${count} food, beverage, cleaning, and asset SKUs with 0 opening stock.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load CSV catalog.',
      });
    } finally {
      setBusyScope(null);
    }
  };

  const totalOperationalRecords =
    db.transactions.length +
    db.inventory.length +
    db.movements.length +
    db.requisitions.length +
    db.employees.length +
    db.loans.length +
    db.payrollRuns.length +
    db.auditLogs.length;

  const wipeCards: Array<{
    scope: TestWipeScope;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
    titleEn: string;
    titleAm: string;
    descEn: string;
    descAm: string;
    detailEn: string;
    detailAm: string;
  }> = [
    {
      scope: 'transactions',
      count: db.transactions.length,
      icon: Receipt,
      titleEn: 'Clear Finance Test Entries',
      titleAm: 'የፋይናንስ ሙከራ መዝገቦችን አጥፋ',
      descEn: 'Permanently delete all test sales, income receipts, expense vouchers, and P&L entries.',
      descAm: 'ሁሉንም የሙከራ ሽያጭ፣ ገቢ እና ወጪ ደረሰኞች በቋሚነት ይሰርዛል።',
      detailEn: `This will permanently delete all ${db.transactions.length} income and expense transactions.`,
      detailAm: `ይህ ሁሉንም ${db.transactions.length} የገቢ እና ወጪ መዝገቦችን በቋሚነት ያጠፋል።`,
    },
    {
      scope: 'movements_requisitions',
      count: db.movements.length + db.requisitions.length,
      icon: RefreshCw,
      titleEn: 'Clear Stock Movements & Zero Balances',
      titleAm: 'የእቃ ገቢ/ወጪ እንቅስቃሴ አጥፋ (0 አድርግ)',
      descEn: 'Delete all test Stock-In, Stock-Out, Wastage, and Requisitions and reset SKU balances to 0.',
      descAm: 'ሁሉንም የእቃ ገቢ፣ ወጪ፣ ብክነት እና የእቃ መጠየቂያዎችን በማጥፋት ክምችቱን 0 ያደርጋል።',
      detailEn: `This will delete ${db.movements.length} movements and ${db.requisitions.length} requisitions and reset stock quantities to 0.`,
      detailAm: `ይህ ${db.movements.length} የእቃ እንቅስቃሴዎችን እና ${db.requisitions.length} መጠየቂያዎችን ሰርዞ ክምችቱን 0 ያደርጋል።`,
    },
    {
      scope: 'staff_payroll',
      count: db.employees.length + db.loans.length + db.payrollRuns.length,
      icon: Users,
      titleEn: 'Clear Staff, Loans & Payroll Runs',
      titleAm: 'የሰራተኛ፣ ብድር እና ደሞዝ ሙከራ አጥፋ',
      descEn: 'Delete all test employees, salary advances, staff loans, and finalized payroll runs.',
      descAm: 'ሁሉንም የሙከራ ሰራተኞች፣ ብድሮች እና የተሰሩ የደሞዝ ዝርዝሮችን በቋሚነት ያጠፋል።',
      detailEn: `This will delete ${db.employees.length} employees, ${db.loans.length} loans, and ${db.payrollRuns.length} payroll runs.`,
      detailAm: `ይህ ${db.employees.length} ሰራተኞችን፣ ${db.loans.length} ብድሮችን እና ${db.payrollRuns.length} የደሞዝ ክፍያዎችን ያጠፋል።`,
    },
    {
      scope: 'inventory_all',
      count: db.inventory.length,
      icon: Boxes,
      titleEn: 'Clear All Inventory SKUs',
      titleAm: 'ሁሉንም የእቃ ዝርዝር (Inventory) አጥፋ',
      descEn: 'Remove all inventory items along with stock movements and requisitions for a blank item list.',
      descAm: 'ሁሉንም የተመዘገቡ እቃዎች ከነእንቅስቃሴያቸው በቋሚነት ያጠፋል።',
      detailEn: `This will delete all ${db.inventory.length} inventory SKUs plus related movements and requisitions.`,
      detailAm: `ይህ ሁሉንም ${db.inventory.length} የእቃ ዝርዝሮችን እና ተዛማጅ እንቅስቃሴዎችን ያጠፋል።`,
    },
    {
      scope: 'audit_logs',
      count: db.auditLogs.length,
      icon: FileText,
      titleEn: 'Clear Audit Logs',
      titleAm: 'የኦዲት ታሪክን አጽዳ',
      descEn: 'Remove recorded test activity logs before launching live daily operations.',
      descAm: 'ወደ ተግባር ከመገባቱ በፊት የነበሩ የሙከራ ኦዲት መዝገቦችን ያጠፋል።',
      detailEn: `This will permanently delete all ${db.auditLogs.length} audit log entries.`,
      detailAm: `ይህ ሁሉንም ${db.auditLogs.length} የኦዲት መዝገቦችን በቋሚነት ያጠፋል።`,
    },
  ];

  return (
    <div className="space-y-6">
      <PrintHeader
        reportTitle="IT Admin, System Audit & Access Log"
        reportSubtitle={`Total Logged Events: ${filteredLogs.length}`}
      />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {t.audit.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">{t.audit.subtitle}</p>
        </div>

        {permissions.canManageUsers && activeTab === 'users' && (
          <button
            type="button"
            onClick={() => setShowAddUser(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md cursor-pointer self-start"
          >
            <UserPlus className="w-3.5 h-3.5 text-white" />
            <span>Add System User</span>
          </button>
        )}
      </div>

      {statusMessage && (
        <div
          className={`rounded-lg px-4 py-3 text-xs font-medium flex items-center justify-between border no-print ${
            statusMessage.type === 'ok'
              ? 'bg-red-50 border-red-200 text-red-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-red-700 shrink-0" />
            {statusMessage.text}
          </span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-red-700 font-semibold hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md self-start">
            {permissions.canCleanTestData && (
              <button
                type="button"
                onClick={() => setActiveTab('itadmin')}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                  activeTab === 'itadmin'
                    ? 'bg-red-700 text-white shadow-sm'
                    : 'text-slate-700 hover:text-red-800'
                }`}
              >
                {t.audit.tabItAdmin}
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('logs')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                activeTab === 'logs'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.audit.tabLogs}
            </button>
            {permissions.canManageUsers && (
              <button
                type="button"
                onClick={() => setActiveTab('users')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                  activeTab === 'users'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.audit.tabUsers}
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('backup')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                activeTab === 'backup'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.audit.tabBackup}
            </button>
          </div>

          {activeTab === 'logs' && <TableExportBar onExportCsv={handleExportLogs} />}
        </div>

        {/* Tab 0: IT Admin — Pre-Launch Test Data Cleanup */}
        {activeTab === 'itadmin' && permissions.canCleanTestData && (
          <div className="p-6 space-y-6">
            <div className="bg-red-50/70 border border-red-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 text-sm font-bold text-red-900">
                  <ShieldAlert className="w-4 h-4 text-red-700" />
                  <span>
                    {language === 'am'
                      ? 'IT Admin — ወደ ስራ ከመገባቱ በፊት የሙከራ መረጃዎችን ማጽጃ'
                      : 'IT Admin Console — Pre-Launch Test Data Cleanup'}
                  </span>
                </div>
                <p className="text-xs text-red-900/80 leading-relaxed max-w-2xl">
                  {language === 'am'
                    ? 'ሁሉም የቀድሞ ዲሞ መረጃዎች በቋሚነት ተሰርዘዋል። ስራ ከመጀመሩ በፊት ለሙከራ የምትመዘግባቸውን መረጃዎች እዚህ በየክፍሉ ወይም በአንድ ጊዜ ማጥፋት ትችላለህ (የተጠቃሚ አካውንቶች አይነኩም)።'
                    : 'All pre-loaded demo data has been permanently removed. Use this IT Admin console to selectively clear or wipe any test entries you record before going live (RBAC user accounts remain preserved).'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={busyScope !== null}
                  onClick={handleLoadCleanCatalog}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-neutral-800 bg-white border border-neutral-300 hover:border-red-300 hover:bg-red-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Database className="w-3.5 h-3.5 text-red-700" />
                  <span>
                    {busyScope === 'catalog'
                      ? 'Loading...'
                      : language === 'am'
                      ? 'የእቃ ካታሎግ ጫን (0 ክምችት)'
                      : 'Load Clean Item Catalog (0 Stock)'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={busyScope !== null || totalOperationalRecords === 0}
                  onClick={() =>
                    setPendingWipe({
                      scope: 'all_test_data',
                      titleEn: 'Wipe All Test Data (Go-Live Reset)',
                      titleAm: 'ሁሉንም የሙከራ መረጃዎች በቋሚነት አጥፋ',
                      detailEn: `This will permanently delete ALL ${totalOperationalRecords} operational test records (inventory, movements, requisitions, staff, loans, payroll, transactions, and audit logs) from Firestore. System user logins stay intact.`,
                      detailAm: `ይህ ሁሉንም ${totalOperationalRecords} የሙከራ መረጃዎች (እቃዎች፣ ገቢ/ወጪ፣ ሰራተኞች፣ ብድር፣ ደሞዝ፣ ፋይናንስ እና ኦዲት) ከሲስተሙ በቋሚነት ያጠፋል። የተጠቃሚ አካውንቶች ግን ይቆያሉ።`,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors cursor-pointer disabled:opacity-45 shadow-xs"
                >
                  <Trash2 className="w-3.5 h-3.5 text-white" />
                  <span>
                    {busyScope === 'all_test_data'
                      ? 'Wiping...'
                      : language === 'am'
                      ? `ሁሉንም የሙከራ መረጃ አጥፋ (${totalOperationalRecords})`
                      : `Delete All Test Data (${totalOperationalRecords})`}
                  </span>
                </button>
              </div>
            </div>

            {/* Selective Per-Module Cleanup Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {wipeCards.map((card) => {
                const Icon = card.icon;
                const isBusy = busyScope === card.scope;
                return (
                  <div
                    key={card.scope}
                    className="border border-slate-200 rounded-xl p-5 flex flex-col justify-between bg-white hover:border-red-200 transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <div className="w-8 h-8 rounded-lg bg-red-50 text-red-700 flex items-center justify-center">
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="font-mono text-xs font-bold tabular-nums text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md">
                          {card.count} {language === 'am' ? 'መዝገብ' : 'records'}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">
                        {language === 'am' ? card.titleAm : card.titleEn}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        {language === 'am' ? card.descAm : card.descEn}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={busyScope !== null || card.count === 0}
                      onClick={() =>
                        setPendingWipe({
                          scope: card.scope,
                          titleEn: card.titleEn,
                          titleAm: card.titleAm,
                          detailEn: card.detailEn,
                          detailAm: card.detailAm,
                        })
                      }
                      className="mt-4 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>
                        {isBusy
                          ? 'Deleting...'
                          : language === 'am'
                          ? 'በቋሚነት አጥፋ'
                          : 'Permanently Delete'}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab 1: Audit Trail */}
        {activeTab === 'logs' && (
          <>
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center gap-2 no-print">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search audit events..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md w-60"
                />
              </div>
              <select
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md cursor-pointer"
              >
                <option value="all">All Modules</option>
                <option value="Finance">Finance</option>
                <option value="Inventory">Inventory</option>
                <option value="Payroll">Payroll</option>
                <option value="Loans">Loans</option>
                <option value="System">System</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Date & Time</th>
                    <th className="py-3 px-4">User & Role</th>
                    <th className="py-3 px-4">Module</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Event Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-500">
                        {t.common.noData}
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 text-slate-600 tabular-nums whitespace-nowrap">
                          <div>{formatDisplayDate(log.timestamp.slice(0, 10), calendarMode, language)}</div>
                          <div className="font-mono text-[11px] text-slate-400">
                            {new Date(log.timestamp).toLocaleTimeString()}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <div className="font-medium text-slate-900">{log.userName}</div>
                          <div className="text-[11px] text-slate-500">{t.roles[log.userRole]}</div>
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-700 whitespace-nowrap">
                          {log.module}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] font-semibold text-slate-800 whitespace-nowrap">
                          {log.action}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">{log.summary}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Tab 2: User & Role Management (Owner / IT Admin) */}
        {activeTab === 'users' && permissions.canManageUsers && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Email & Phone</th>
                  <th className="py-3 px-4">Assigned RBAC Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {db.users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{u.name}</div>
                      <div className="text-xs text-slate-500">{u.amharicName}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div>{u.email}</div>
                      <div className="font-mono text-slate-400">{u.phone}</div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <select
                        value={u.role}
                        onChange={(e) => updateUserRole(u.id, e.target.value as UserRole)}
                        className="px-3 py-1.5 border border-slate-200 rounded-md bg-white cursor-pointer"
                      >
                        <option value="owner">{t.roles.owner}</option>
                        <option value="itadmin">{t.roles.itadmin}</option>
                        <option value="manager">{t.roles.manager}</option>
                        <option value="finance">{t.roles.finance}</option>
                        <option value="storekeeper">{t.roles.storekeeper}</option>
                        <option value="barman">{t.roles.barman}</option>
                        <option value="cashier">{t.roles.cashier}</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 3: Backup & Restore */}
        {activeTab === 'backup' && (
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Export JSON Backup</h3>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  Download a complete snapshot of Sidama Rediet Hotel inventory, payroll runs, loans, ledger transactions, and audit logs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => exportDatabaseJSON(db)}
                className="mt-4 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-white" />
                <span>Download Backup (.json)</span>
              </button>
            </div>

            <div className="border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Restore JSON Backup</h3>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  Import a previously exported Sidama Rediet Hotel JSON backup file to restore all records seamlessly.
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportJSON}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import Backup File</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Confirmation Modal for Permanent Test Data Deletion */}
      {pendingWipe && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 no-print">
          <div className="bg-white border border-red-200 rounded-xl shadow-2xl max-w-md w-full p-6">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {language === 'am' ? pendingWipe.titleAm : pendingWipe.titleEn}
                </h3>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  {language === 'am' ? pendingWipe.detailAm : pendingWipe.detailEn}
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingWipe(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={handleConfirmWipe}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md cursor-pointer"
              >
                {language === 'am' ? 'አዎ፣ በቋሚነት አጥፋ' : 'Yes, Permanently Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add User Modal */}
      {showAddUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-slate-900 mb-4">Add System User</h3>
            <form onSubmit={handleAddUserSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Full Name (English)</label>
                <input
                  type="text"
                  required
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Name (Amharic)</label>
                <input
                  type="text"
                  value={uAmName}
                  onChange={(e) => setUAmName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={uEmail}
                    onChange={(e) => setUEmail(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={uPhone}
                    onChange={(e) => setUPhone(e.target.value)}
                    placeholder="+251 9..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">RBAC Role</label>
                <select
                  value={uRole}
                  onChange={(e) => setURole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  <option value="owner">{t.roles.owner}</option>
                  <option value="itadmin">{t.roles.itadmin}</option>
                  <option value="manager">{t.roles.manager}</option>
                  <option value="finance">{t.roles.finance}</option>
                  <option value="storekeeper">{t.roles.storekeeper}</option>
                  <option value="barman">{t.roles.barman}</option>
                  <option value="cashier">{t.roles.cashier}</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddUser(false)}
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
