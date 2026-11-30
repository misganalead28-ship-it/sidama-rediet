import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { doc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { createSeedDatabase } from '../data/seedData';
import {
  auth,
  db as firestoreDb,
  handleFirestoreError,
  isBootstrappedAdminEmail,
  OperationType,
} from '../firebase';
import { TRANSLATIONS, TranslationStrings } from '../i18n/translations';
import {
  AppModule,
  AuditAction,
  AuditLogEntry,
  CalendarMode,
  CostLayer,
  Employee,
  FinancialTransaction,
  HotelDatabase,
  InventoryCategory,
  InventoryItem,
  IssueDepartment,
  Language,
  LoanType,
  PaymentMethod,
  PayrollAdjustment,
  PayrollRun,
  StaffLoan,
  StockMovement,
  StockRequisition,
  SystemUser,
  UserRole,
  ValuationMethod,
} from '../types/hotel';
import { loadHotelCatalogFromCsvs } from '../utils/catalogLoader';
import { getTodayISO } from '../utils/ethiopianCalendar';
import {
  buildScopedQuery,
  ensureUserProfileAndWorkspace,
  fsWriteBundle,
  getMetaDocId,
  LIMITS,
  sanitizeId,
  seedDatabaseToFirestore,
  TestWipeScope,
  toAuditPayload,
  toEmployeePayload,
  toInventoryPayload,
  toLoanPayload,
  toMovementPayload,
  toPayrollRunPayload,
  toRequisitionPayload,
  toSystemUserPayload,
  toTransactionPayload,
  tsToIso,
  wipeTestDataFromFirestore,
} from '../utils/firestoreSync';
import { computePayrollLine, round2 } from '../utils/payrollTax';

const PREFS_STORAGE_KEY = 'srh_hotel_prefs_v4';

interface HotelPrefs {
  language: Language;
  calendarMode: CalendarMode;
  activeUserId: string;
}

export interface PermissionMatrix {
  modules: AppModule[];
  canManageUsers: boolean;
  canCleanTestData: boolean;
  canApproveExpenses: boolean;
  canDeleteFinancial: boolean;
  canRunPayroll: boolean;
  canManageInventory: boolean;
  canRequestStock: boolean;
  canLogWastage: boolean;
  canRecordSales: boolean;
  canRecordBarSalesOnly: boolean;
  canRecordFullExpenses: boolean;
  canRecordPettyCash: boolean;
  canViewFullPL: boolean;
}

export const ROLE_PERMISSIONS: Record<UserRole, PermissionMatrix> = {
  owner: {
    modules: ['dashboard', 'inventory', 'payroll', 'finance', 'audit'],
    canManageUsers: true,
    canCleanTestData: true,
    canApproveExpenses: true,
    canDeleteFinancial: true,
    canRunPayroll: true,
    canManageInventory: true,
    canRequestStock: true,
    canLogWastage: true,
    canRecordSales: true,
    canRecordBarSalesOnly: false,
    canRecordFullExpenses: true,
    canRecordPettyCash: true,
    canViewFullPL: true,
  },
  itadmin: {
    modules: ['dashboard', 'inventory', 'payroll', 'finance', 'audit'],
    canManageUsers: true,
    canCleanTestData: true,
    canApproveExpenses: true,
    canDeleteFinancial: true,
    canRunPayroll: true,
    canManageInventory: true,
    canRequestStock: true,
    canLogWastage: true,
    canRecordSales: true,
    canRecordBarSalesOnly: false,
    canRecordFullExpenses: true,
    canRecordPettyCash: true,
    canViewFullPL: true,
  },
  manager: {
    modules: ['dashboard', 'inventory', 'payroll', 'finance', 'audit'],
    canManageUsers: false,
    canCleanTestData: false,
    canApproveExpenses: true,
    canDeleteFinancial: false,
    canRunPayroll: true,
    canManageInventory: true,
    canRequestStock: true,
    canLogWastage: true,
    canRecordSales: true,
    canRecordBarSalesOnly: false,
    canRecordFullExpenses: true,
    canRecordPettyCash: true,
    canViewFullPL: true,
  },
  finance: {
    modules: ['dashboard', 'inventory', 'payroll', 'finance', 'audit'],
    canManageUsers: false,
    canCleanTestData: false,
    canApproveExpenses: true,
    canDeleteFinancial: true,
    canRunPayroll: true,
    canManageInventory: false,
    canRequestStock: true,
    canLogWastage: false,
    canRecordSales: true,
    canRecordBarSalesOnly: false,
    canRecordFullExpenses: true,
    canRecordPettyCash: true,
    canViewFullPL: true,
  },
  storekeeper: {
    modules: ['inventory'],
    canManageUsers: false,
    canCleanTestData: false,
    canApproveExpenses: false,
    canDeleteFinancial: false,
    canRunPayroll: false,
    canManageInventory: true,
    canRequestStock: false,
    canLogWastage: true,
    canRecordSales: false,
    canRecordBarSalesOnly: false,
    canRecordFullExpenses: false,
    canRecordPettyCash: false,
    canViewFullPL: false,
  },
  barman: {
    modules: ['inventory', 'finance'],
    canManageUsers: false,
    canCleanTestData: false,
    canApproveExpenses: false,
    canDeleteFinancial: false,
    canRunPayroll: false,
    canManageInventory: false,
    canRequestStock: true,
    canLogWastage: true,
    canRecordSales: true,
    canRecordBarSalesOnly: true,
    canRecordFullExpenses: false,
    canRecordPettyCash: false,
    canViewFullPL: false,
  },
  cashier: {
    modules: ['finance'],
    canManageUsers: false,
    canCleanTestData: false,
    canApproveExpenses: false,
    canDeleteFinancial: false,
    canRunPayroll: false,
    canManageInventory: false,
    canRequestStock: false,
    canLogWastage: false,
    canRecordSales: true,
    canRecordBarSalesOnly: false,
    canRecordFullExpenses: false,
    canRecordPettyCash: true,
    canViewFullPL: false,
  },
};

export function getItemValuation(item: InventoryItem, method: ValuationMethod): number {
  if (method === 'wac') {
    return round2(item.quantity * item.wacCost);
  }
  const fifoSum = item.layers.reduce((sum, l) => sum + l.qtyRemaining * l.unitCost, 0);
  return item.layers.length > 0 ? round2(fifoSum) : round2(item.quantity * item.wacCost);
}

interface HotelContextValue {
  db: HotelDatabase;
  firebaseUser: User | null;
  authReady: boolean;
  workspaceLoading: boolean;
  isAdminUser: boolean;
  signOutUser: () => Promise<void>;
  language: Language;
  setLanguage: (lang: Language) => void;
  t: TranslationStrings;
  calendarMode: CalendarMode;
  setCalendarMode: (mode: CalendarMode) => void;
  activeUser: SystemUser;
  setActiveUserId: (id: string) => void;
  permissions: PermissionMatrix;
  activeModule: AppModule;
  setActiveModule: (mod: AppModule) => void;
  quickActionModal: 'sale' | 'expense' | 'stock_out' | 'loan' | 'requisition' | null;
  setQuickActionModal: (m: 'sale' | 'expense' | 'stock_out' | 'loan' | 'requisition' | null) => void;
  addInventoryItem: (payload: {
    sku: string;
    name: string;
    amharicName: string;
    category: InventoryCategory;
    subCategory?: string;
    brandOrLocation?: string;
    unit: string;
    stockInUnit?: string;
    quantity: number;
    minThreshold: number;
    unitCost: number;
  }) => void;
  recordStockIn: (payload: {
    itemId: string;
    quantity: number;
    unitPrice: number;
    supplierName: string;
    invoiceNumber: string;
    expiryDate?: string;
    date: string;
    postToFinance?: boolean;
    paymentMethod?: PaymentMethod;
  }) => void;
  recordStockOut: (payload: {
    itemId: string;
    quantity: number;
    department: IssueDepartment;
    staffName: string;
    date: string;
    notes?: string;
  }) => { ok: boolean; error?: string };
  recordWastage: (payload: {
    itemId: string;
    quantity: number;
    wastageReason: string;
    date: string;
    notes?: string;
  }) => { ok: boolean; error?: string };
  createRequisition: (payload: {
    itemId: string;
    quantity: number;
    department: IssueDepartment;
    date: string;
    notes?: string;
  }) => void;
  fulfillRequisition: (reqId: string) => { ok: boolean; error?: string };
  rejectRequisition: (reqId: string) => void;
  reloadCatalogFromCsv: () => Promise<number>;
  addEmployee: (emp: Omit<Employee, 'id'>) => void;
  updateEmployeeStatus: (id: string, status: Employee['status']) => void;
  addStaffLoan: (payload: {
    employeeId: string;
    type: LoanType;
    principalAmount: number;
    monthlyInstallment: number;
    issuedDate: string;
    reason: string;
  }) => void;
  recordLoanRepayment: (loanId: string, amount: number) => void;
  finalizePayrollRun: (payload: {
    monthKey: string;
    adjustments: Record<string, PayrollAdjustment>;
    globalPensionEnabled: boolean;
  }) => PayrollRun;
  addTransaction: (
    payload: Omit<FinancialTransaction, 'id' | 'createdAt' | 'recordedBy' | 'status' | 'approvedBy'>
  ) => void;
  updateTransactionStatus: (id: string, status: 'Approved' | 'Rejected') => void;
  deleteTransaction: (id: string) => void;
  addSystemUser: (user: Omit<SystemUser, 'id'>) => void;
  updateUserRole: (id: string, role: UserRole) => void;
  restoreBackup: (backup: HotelDatabase) => void;
  wipeTestData: (scope: TestWipeScope) => Promise<{ deletedDocs: number }>;
}

const HotelContext = createContext<HotelContextValue | null>(null);

function consumeFifoLayers(
  layers: CostLayer[],
  qtyToConsume: number,
  fallbackCost: number
): { remainingLayers: CostLayer[]; consumedCost: number } {
  let needed = qtyToConsume;
  let consumedCost = 0;
  const remainingLayers: CostLayer[] = [];

  for (const layer of layers) {
    if (needed <= 0) {
      remainingLayers.push(layer);
      continue;
    }
    if (layer.qtyRemaining <= needed) {
      consumedCost += layer.qtyRemaining * layer.unitCost;
      needed = round2(needed - layer.qtyRemaining);
    } else {
      consumedCost += needed * layer.unitCost;
      remainingLayers.push({
        ...layer,
        qtyRemaining: round2(layer.qtyRemaining - needed),
      });
      needed = 0;
    }
  }

  if (needed > 0) {
    consumedCost += needed * fallbackCost;
  }

  return {
    remainingLayers,
    consumedCost: round2(consumedCost),
  };
}

const EMPTY_DB: HotelDatabase = {
  catalogHydrated: false,
  users: createSeedDatabase().users,
  inventory: [],
  movements: [],
  requisitions: [],
  employees: [],
  loans: [],
  payrollRuns: [],
  transactions: [],
  auditLogs: [],
};

export const HotelProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [authRole, setAuthRole] = useState<UserRole>('cashier');
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [db, setDb] = useState<HotelDatabase>(EMPTY_DB);

  const [prefs, setPrefs] = useState<HotelPrefs>(() => {
    try {
      const saved = localStorage.getItem(PREFS_STORAGE_KEY);
      if (saved) {
        return JSON.parse(saved) as HotelPrefs;
      }
    } catch {
      // ignore
    }
    return {
      language: 'en',
      calendarMode: 'dual',
      activeUserId: 'usr-owner',
    };
  });

  const [activeModule, setActiveModule] = useState<AppModule>('dashboard');
  const [quickActionModal, setQuickActionModal] = useState<
    'sale' | 'expense' | 'stock_out' | 'loan' | 'requisition' | null
  >(null);

  if (fatalError) {
    throw fatalError;
  }

  const runAsyncFirestore = (promise: Promise<unknown>) => {
    promise.catch((err) => {
      setFatalError(err instanceof Error ? err : new Error(String(err)));
    });
  };

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setWorkspaceReady(false);
        setDb(EMPTY_DB);
        return;
      }
      setWorkspaceReady(false);
      ensureUserProfileAndWorkspace(user)
        .then(({ authRole: resolvedRole, catalogHydrated }) => {
          setAuthRole(resolvedRole);
          setDb((prev) => ({ ...prev, catalogHydrated }));
          setWorkspaceReady(true);
        })
        .catch((err) => {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        });
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser || !workspaceReady) return;

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        buildScopedQuery('system_users', firebaseUser),
        (snap) => {
          const rows = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: String(data.id ?? d.id),
                name: String(data.name ?? ''),
                amharicName: String(data.amharicName ?? ''),
                email: String(data.email ?? ''),
                role: (data.role as UserRole) ?? 'cashier',
                phone: String(data.phone ?? ''),
                active: Boolean(data.active ?? true),
              } satisfies SystemUser;
            })
            .sort((a, b) => a.id.localeCompare(b.id));
          if (rows.length > 0) {
            setDb((prev) => ({ ...prev, users: rows }));
          }
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, 'system_users');
          } catch (wrapped) {
            setFatalError(wrapped as Error);
          }
        }
      )
    );

    unsubs.push(
      onSnapshot(
        buildScopedQuery('inventory', firebaseUser),
        (snap) => {
          const rows = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: String(data.id ?? d.id),
                sku: String(data.sku ?? ''),
                name: String(data.name ?? ''),
                amharicName: String(data.amharicName ?? ''),
                category: data.category as InventoryCategory,
                subCategory: data.subCategory as string | undefined,
                brandOrLocation: data.brandOrLocation as string | undefined,
                unit: String(data.unit ?? 'Unit'),
                stockInUnit: data.stockInUnit as string | undefined,
                lifespan: data.lifespan as string | undefined,
                assetStatus: data.assetStatus as string | undefined,
                quantity: Number(data.quantity ?? 0),
                minThreshold: Number(data.minThreshold ?? 0),
                wacCost: Number(data.wacCost ?? 0),
                layers: Array.isArray(data.layers) ? (data.layers as CostLayer[]) : [],
                lastUpdated: String(data.lastUpdated ?? getTodayISO()),
              } satisfies InventoryItem;
            })
            .sort((a, b) => a.sku.localeCompare(b.sku));
          setDb((prev) => ({ ...prev, inventory: rows }));
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, 'inventory');
          } catch (wrapped) {
            setFatalError(wrapped as Error);
          }
        }
      )
    );

    unsubs.push(
      onSnapshot(
        buildScopedQuery('movements', firebaseUser),
        (snap) => {
          const rows = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: String(data.id ?? d.id),
                date: String(data.date ?? ''),
                type: data.type as StockMovement['type'],
                itemId: String(data.itemId ?? ''),
                itemName: String(data.itemName ?? ''),
                unit: String(data.unit ?? ''),
                quantity: Number(data.quantity ?? 0),
                unitPrice: Number(data.unitPrice ?? 0),
                totalValue: Number(data.totalValue ?? 0),
                supplierName: data.supplierName as string | undefined,
                invoiceNumber: data.invoiceNumber as string | undefined,
                expiryDate: data.expiryDate as string | undefined,
                department: data.department as IssueDepartment | undefined,
                staffName: data.staffName as string | undefined,
                wastageReason: data.wastageReason as string | undefined,
                notes: data.notes as string | undefined,
                recordedBy: String(data.recordedBy ?? ''),
                createdAt: tsToIso(data.createdAt),
              } satisfies StockMovement;
            })
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setDb((prev) => ({ ...prev, movements: rows }));
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, 'movements');
          } catch (wrapped) {
            setFatalError(wrapped as Error);
          }
        }
      )
    );

    unsubs.push(
      onSnapshot(
        buildScopedQuery('requisitions', firebaseUser),
        (snap) => {
          const rows = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: String(data.id ?? d.id),
                date: String(data.date ?? ''),
                itemId: String(data.itemId ?? ''),
                itemName: String(data.itemName ?? ''),
                unit: String(data.unit ?? ''),
                quantity: Number(data.quantity ?? 0),
                estimatedValue: Number(data.estimatedValue ?? 0),
                department: data.department as IssueDepartment,
                requestedBy: String(data.requestedBy ?? ''),
                requestedRole: (data.requestedRole as UserRole) ?? 'barman',
                notes: data.notes as string | undefined,
                status: data.status as StockRequisition['status'],
                handledBy: data.handledBy as string | undefined,
                handledDate: data.handledDate as string | undefined,
                createdAt: tsToIso(data.createdAt),
              } satisfies StockRequisition;
            })
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setDb((prev) => ({ ...prev, requisitions: rows }));
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, 'requisitions');
          } catch (wrapped) {
            setFatalError(wrapped as Error);
          }
        }
      )
    );

    unsubs.push(
      onSnapshot(
        buildScopedQuery('employees', firebaseUser),
        (snap) => {
          const rows = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: String(data.id ?? d.id),
                employeeCode: String(data.employeeCode ?? ''),
                name: String(data.name ?? ''),
                amharicName: String(data.amharicName ?? ''),
                roleTitle: String(data.roleTitle ?? ''),
                department: data.department as Employee['department'],
                basicSalary: Number(data.basicSalary ?? 0),
                transportAllowance: Number(data.transportAllowance ?? 0),
                positionAllowance: Number(data.positionAllowance ?? 0),
                bankOrTelebirr: String(data.bankOrTelebirr ?? ''),
                hireDate: String(data.hireDate ?? ''),
                status: data.status as Employee['status'],
                pensionExempt: data.pensionExempt as boolean | undefined,
              } satisfies Employee;
            })
            .sort((a, b) => a.employeeCode.localeCompare(b.employeeCode));
          setDb((prev) => ({ ...prev, employees: rows }));
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, 'employees');
          } catch (wrapped) {
            setFatalError(wrapped as Error);
          }
        }
      )
    );

    unsubs.push(
      onSnapshot(
        buildScopedQuery('loans', firebaseUser),
        (snap) => {
          const rows = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: String(data.id ?? d.id),
                employeeId: String(data.employeeId ?? ''),
                employeeName: String(data.employeeName ?? ''),
                type: data.type as LoanType,
                principalAmount: Number(data.principalAmount ?? 0),
                monthlyInstallment: Number(data.monthlyInstallment ?? 0),
                remainingBalance: Number(data.remainingBalance ?? 0),
                issuedDate: String(data.issuedDate ?? ''),
                reason: String(data.reason ?? ''),
                status: data.status as StaffLoan['status'],
                installmentsPaid: Number(data.installmentsPaid ?? 0),
              } satisfies StaffLoan;
            })
            .sort((a, b) => b.issuedDate.localeCompare(a.issuedDate));
          setDb((prev) => ({ ...prev, loans: rows }));
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, 'loans');
          } catch (wrapped) {
            setFatalError(wrapped as Error);
          }
        }
      )
    );

    unsubs.push(
      onSnapshot(
        buildScopedQuery('payroll_runs', firebaseUser),
        (snap) => {
          const rows = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: String(data.id ?? d.id),
                monthKey: String(data.monthKey ?? ''),
                monthLabel: String(data.monthLabel ?? ''),
                processedDate: String(data.processedDate ?? ''),
                processedBy: String(data.processedBy ?? ''),
                totalGross: Number(data.totalGross ?? 0),
                totalTax: Number(data.totalTax ?? 0),
                totalEmployeePension: Number(data.totalEmployeePension ?? 0),
                totalEmployerPension: Number(data.totalEmployerPension ?? 0),
                totalLoanDeductions: Number(data.totalLoanDeductions ?? 0),
                totalNetPay: Number(data.totalNetPay ?? 0),
                lines: Array.isArray(data.lines) ? data.lines : [],
              } satisfies PayrollRun;
            })
            .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
          setDb((prev) => ({ ...prev, payrollRuns: rows }));
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, 'payroll_runs');
          } catch (wrapped) {
            setFatalError(wrapped as Error);
          }
        }
      )
    );

    unsubs.push(
      onSnapshot(
        buildScopedQuery('transactions', firebaseUser),
        (snap) => {
          const rows = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: String(data.id ?? d.id),
                date: String(data.date ?? ''),
                type: data.type as FinancialTransaction['type'],
                category: data.category as FinancialTransaction['category'],
                description: String(data.description ?? ''),
                amount: Number(data.amount ?? 0),
                paymentMethod: data.paymentMethod as PaymentMethod,
                referenceNo: String(data.referenceNo ?? ''),
                status: data.status as FinancialTransaction['status'],
                recordedBy: String(data.recordedBy ?? ''),
                approvedBy: data.approvedBy as string | undefined,
                createdAt: tsToIso(data.createdAt),
              } satisfies FinancialTransaction;
            })
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setDb((prev) => ({ ...prev, transactions: rows }));
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, 'transactions');
          } catch (wrapped) {
            setFatalError(wrapped as Error);
          }
        }
      )
    );

    unsubs.push(
      onSnapshot(
        buildScopedQuery('audit_logs', firebaseUser),
        (snap) => {
          const rows = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: String(data.id ?? d.id),
                timestamp: String(data.timestamp ?? tsToIso(data.createdAt)),
                userName: String(data.userName ?? ''),
                userRole: (data.userRole as UserRole) ?? 'owner',
                module: data.module as AuditLogEntry['module'],
                action: data.action as AuditAction,
                summary: String(data.summary ?? ''),
              } satisfies AuditLogEntry;
            })
            .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
          setDb((prev) => ({ ...prev, auditLogs: rows }));
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, 'audit_logs');
          } catch (wrapped) {
            setFatalError(wrapped as Error);
          }
        }
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, firebaseUser, workspaceReady]);

  const isAdminUser = Boolean(
    firebaseUser &&
      (isBootstrappedAdminEmail(firebaseUser.email) ||
        authRole === 'owner' ||
        authRole === 'itadmin')
  );

  const activeUser = useMemo(() => {
    if (!isAdminUser && firebaseUser) {
      const matchedByEmail = db.users.find(
        (u) => u.email.toLowerCase() === (firebaseUser.email ?? '').toLowerCase()
      );
      if (matchedByEmail) return matchedByEmail;
      return {
        id: firebaseUser.uid,
        name: firebaseUser.displayName || firebaseUser.email || 'Hotel Staff',
        amharicName: firebaseUser.displayName || 'የሆቴል ሰራተኛ',
        email: firebaseUser.email || '',
        role: authRole,
        phone: '',
        active: true,
      };
    }
    return db.users.find((u) => u.id === prefs.activeUserId) ?? db.users[0];
  }, [db.users, prefs.activeUserId, isAdminUser, firebaseUser, authRole]);

  const permissions = ROLE_PERMISSIONS[activeUser.role] ?? ROLE_PERMISSIONS.owner;

  useEffect(() => {
    if (!permissions.modules.includes(activeModule)) {
      setActiveModule(permissions.modules[0]);
    }
  }, [activeUser.role, permissions.modules, activeModule]);

  const signOutUser = async () => {
    await signOut(auth);
  };

  const createAuditLog = (
    module: AuditLogEntry['module'],
    action: AuditAction,
    summary: string
  ): AuditLogEntry => ({
    id: sanitizeId(`aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
    timestamp: new Date().toISOString(),
    userName: activeUser.name,
    userRole: activeUser.role,
    module,
    action,
    summary,
  });

  const setLanguage = (language: Language) => setPrefs((p) => ({ ...p, language }));
  const setCalendarMode = (calendarMode: CalendarMode) => setPrefs((p) => ({ ...p, calendarMode }));
  const setActiveUserId = (activeUserId: string) => setPrefs((p) => ({ ...p, activeUserId }));

  const reloadCatalogFromCsv = async (): Promise<number> => {
    if (!firebaseUser) return 0;
    const catalogItems = await loadHotelCatalogFromCsvs(true);
    if (catalogItems.length === 0) return 0;

    const log = createAuditLog(
      'Inventory',
      'UPDATE',
      `Synchronized ${catalogItems.length} standard hospitality SKUs from Sidama Rediet CSV catalogs`
    );

    const existingMap = new Map(db.inventory.map((i) => [i.id, i]));
    const ops = catalogItems.map((item) => {
      const sid = sanitizeId(item.id);
      const isCreate = !existingMap.has(sid);
      return (batch: Parameters<Parameters<typeof fsWriteBundle>[0][number]>[0]) =>
        batch.set(
          doc(firestoreDb, 'inventory', sid),
          toInventoryPayload(item, firebaseUser.uid, isCreate),
          { merge: !isCreate }
        );
    });

    const metaId = getMetaDocId(firebaseUser);
    ops.push((batch) =>
      batch.update(doc(firestoreDb, 'hotel_meta', metaId), {
        catalogHydrated: true,
        updatedAt: serverTimestamp(),
      })
    );
    ops.push((batch) =>
      batch.set(
        doc(firestoreDb, 'audit_logs', sanitizeId(log.id)),
        toAuditPayload(log, firebaseUser.uid)
      )
    );

    await fsWriteBundle(ops, 'inventory-csv-sync');
    return catalogItems.length;
  };

  const addInventoryItem: HotelContextValue['addInventoryItem'] = (payload) => {
    if (!firebaseUser) return;
    const newItem: InventoryItem = {
      id: sanitizeId(`inv-${Date.now()}`),
      sku: payload.sku.trim(),
      name: payload.name.trim(),
      amharicName: payload.amharicName.trim() || payload.name.trim(),
      category: payload.category,
      subCategory: payload.subCategory,
      brandOrLocation: payload.brandOrLocation,
      unit: payload.unit,
      stockInUnit: payload.stockInUnit,
      quantity: payload.quantity,
      minThreshold: payload.minThreshold,
      wacCost: payload.unitCost,
      layers:
        payload.quantity > 0
          ? [
              {
                id: sanitizeId(`lay-${Date.now()}`),
                date: getTodayISO(),
                qtyRemaining: payload.quantity,
                unitCost: payload.unitCost,
                invoiceNo: 'OPENING',
              },
            ]
          : [],
      lastUpdated: getTodayISO(),
    };

    const log = createAuditLog(
      'Inventory',
      'CREATE',
      `Added SKU ${newItem.sku} (${newItem.name}) with opening stock ${newItem.quantity} ${newItem.unit}`
    );

    setDb((prev) => ({
      ...prev,
      inventory: [newItem, ...prev.inventory],
      auditLogs: [log, ...prev.auditLogs],
    }));

    runAsyncFirestore(
      fsWriteBundle(
        [
          (b) =>
            b.set(
              doc(firestoreDb, 'inventory', newItem.id),
              toInventoryPayload(newItem, firebaseUser.uid, true)
            ),
          (b) =>
            b.set(
              doc(firestoreDb, 'audit_logs', log.id),
              toAuditPayload(log, firebaseUser.uid)
            ),
        ],
        `inventory/${newItem.id}`
      )
    );
  };

  const recordStockIn: HotelContextValue['recordStockIn'] = (payload) => {
    if (!firebaseUser) return;
    const target = db.inventory.find((i) => i.id === payload.itemId);
    if (!target) return;

    const oldQty = target.quantity;
    const oldTotalVal = oldQty * target.wacCost;
    const incomingVal = round2(payload.quantity * payload.unitPrice);
    const newQty = round2(oldQty + payload.quantity);
    const newWac = newQty > 0 ? round2((oldTotalVal + incomingVal) / newQty) : payload.unitPrice;

    const updatedLayers: CostLayer[] = [
      ...target.layers,
      {
        id: sanitizeId(`lay-${Date.now()}`),
        date: payload.date,
        qtyRemaining: payload.quantity,
        unitCost: payload.unitPrice,
        invoiceNo: payload.invoiceNumber,
      },
    ].slice(-LIMITS.LAYERS);

    const updatedItem: InventoryItem = {
      ...target,
      quantity: newQty,
      wacCost: newWac,
      lastUpdated: payload.date,
      layers: updatedLayers,
    };

    const movement: StockMovement = {
      id: sanitizeId(`mov-${Date.now()}`),
      date: payload.date,
      type: 'stock_in',
      itemId: target.id,
      itemName: `${target.name} (${target.amharicName})`,
      unit: target.unit,
      quantity: payload.quantity,
      unitPrice: payload.unitPrice,
      totalValue: incomingVal,
      supplierName: payload.supplierName,
      invoiceNumber: payload.invoiceNumber,
      expiryDate: payload.expiryDate || undefined,
      recordedBy: activeUser.name,
      createdAt: new Date().toISOString(),
    };

    const financeExpense: FinancialTransaction | null = payload.postToFinance
      ? {
          id: sanitizeId(`tx-stk-${Date.now()}`),
          date: payload.date,
          type: 'expense',
          category: 'Raw Material Purchases',
          description: `Stock-In Purchase: ${payload.quantity} ${target.unit} of ${target.name} from ${payload.supplierName}`,
          amount: incomingVal,
          paymentMethod: payload.paymentMethod ?? 'Bank Transfer',
          referenceNo: payload.invoiceNumber,
          status: permissions.canApproveExpenses ? 'Approved' : 'Pending',
          recordedBy: activeUser.name,
          approvedBy: permissions.canApproveExpenses ? activeUser.name : undefined,
          createdAt: new Date().toISOString(),
        }
      : null;

    const log = createAuditLog(
      'Inventory',
      'CREATE',
      `Stock-In: +${payload.quantity} ${target.unit} of ${target.name} from ${payload.supplierName} (Inv: ${payload.invoiceNumber}, ${incomingVal.toLocaleString()} ETB)${payload.postToFinance ? ' -> Posted to Finance' : ''}`
    );

    setDb((prev) => ({
      ...prev,
      inventory: prev.inventory.map((i) => (i.id === target.id ? updatedItem : i)),
      movements: [movement, ...prev.movements],
      transactions: financeExpense ? [financeExpense, ...prev.transactions] : prev.transactions,
      auditLogs: [log, ...prev.auditLogs],
    }));

    const ops: Parameters<typeof fsWriteBundle>[0] = [
      (b) =>
        b.update(doc(firestoreDb, 'inventory', sanitizeId(target.id)), {
          quantity: updatedItem.quantity,
          wacCost: updatedItem.wacCost,
          layers: updatedItem.layers,
          lastUpdated: updatedItem.lastUpdated,
          updatedAt: serverTimestamp(),
        }),
      (b) =>
        b.set(
          doc(firestoreDb, 'movements', movement.id),
          toMovementPayload(movement, firebaseUser.uid)
        ),
      (b) =>
        b.set(doc(firestoreDb, 'audit_logs', log.id), toAuditPayload(log, firebaseUser.uid)),
    ];

    if (financeExpense) {
      ops.push((b) =>
        b.set(
          doc(firestoreDb, 'transactions', financeExpense.id),
          toTransactionPayload(financeExpense, firebaseUser.uid, true)
        )
      );
    }

    runAsyncFirestore(fsWriteBundle(ops, `inventory/${target.id}`));
  };

  const recordStockOut: HotelContextValue['recordStockOut'] = (payload) => {
    if (!firebaseUser) return { ok: false, error: 'Not signed in.' };
    const target = db.inventory.find((i) => i.id === payload.itemId);
    if (!target) return { ok: false, error: 'Item not found.' };
    if (payload.quantity <= 0) return { ok: false, error: 'Quantity must be positive.' };
    if (payload.quantity > target.quantity) {
      return { ok: false, error: `Insufficient stock. Available: ${target.quantity} ${target.unit}` };
    }

    const { remainingLayers, consumedCost } = consumeFifoLayers(
      target.layers,
      payload.quantity,
      target.wacCost
    );
    const unitCostUsed = round2(consumedCost / payload.quantity);

    const updatedItem: InventoryItem = {
      ...target,
      quantity: round2(target.quantity - payload.quantity),
      layers: remainingLayers.slice(-LIMITS.LAYERS),
      lastUpdated: payload.date,
    };

    const movement: StockMovement = {
      id: sanitizeId(`mov-${Date.now()}`),
      date: payload.date,
      type: 'stock_out',
      itemId: target.id,
      itemName: `${target.name} (${target.amharicName})`,
      unit: target.unit,
      quantity: payload.quantity,
      unitPrice: unitCostUsed,
      totalValue: round2(payload.quantity * target.wacCost),
      department: payload.department,
      staffName: payload.staffName,
      notes: payload.notes,
      recordedBy: activeUser.name,
      createdAt: new Date().toISOString(),
    };

    const log = createAuditLog(
      'Inventory',
      'CREATE',
      `Issued ${payload.quantity} ${target.unit} of ${target.name} to ${payload.department} (Staff: ${payload.staffName})`
    );

    setDb((prev) => ({
      ...prev,
      inventory: prev.inventory.map((i) => (i.id === target.id ? updatedItem : i)),
      movements: [movement, ...prev.movements],
      auditLogs: [log, ...prev.auditLogs],
    }));

    runAsyncFirestore(
      fsWriteBundle(
        [
          (b) =>
            b.update(doc(firestoreDb, 'inventory', sanitizeId(target.id)), {
              quantity: updatedItem.quantity,
              layers: updatedItem.layers,
              lastUpdated: updatedItem.lastUpdated,
              updatedAt: serverTimestamp(),
            }),
          (b) =>
            b.set(
              doc(firestoreDb, 'movements', movement.id),
              toMovementPayload(movement, firebaseUser.uid)
            ),
          (b) =>
            b.set(
              doc(firestoreDb, 'audit_logs', log.id),
              toAuditPayload(log, firebaseUser.uid)
            ),
        ],
        `inventory/${target.id}`
      )
    );

    return { ok: true };
  };

  const recordWastage: HotelContextValue['recordWastage'] = (payload) => {
    if (!firebaseUser) return { ok: false, error: 'Not signed in.' };
    const target = db.inventory.find((i) => i.id === payload.itemId);
    if (!target) return { ok: false, error: 'Item not found.' };
    if (payload.quantity <= 0) return { ok: false, error: 'Quantity must be positive.' };
    if (payload.quantity > target.quantity) {
      return { ok: false, error: `Wastage exceeds stock on hand (${target.quantity} ${target.unit}).` };
    }

    const { remainingLayers } = consumeFifoLayers(target.layers, payload.quantity, target.wacCost);
    const lossValue = round2(payload.quantity * target.wacCost);

    const updatedItem: InventoryItem = {
      ...target,
      quantity: round2(target.quantity - payload.quantity),
      layers: remainingLayers.slice(-LIMITS.LAYERS),
      lastUpdated: payload.date,
    };

    const movement: StockMovement = {
      id: sanitizeId(`mov-${Date.now()}`),
      date: payload.date,
      type: 'wastage',
      itemId: target.id,
      itemName: `${target.name} (${target.amharicName})`,
      unit: target.unit,
      quantity: payload.quantity,
      unitPrice: target.wacCost,
      totalValue: lossValue,
      wastageReason: payload.wastageReason,
      notes: payload.notes,
      recordedBy: activeUser.name,
      createdAt: new Date().toISOString(),
    };

    const log = createAuditLog(
      'Inventory',
      'CREATE',
      `Logged Wastage: ${payload.quantity} ${target.unit} of ${target.name} (${lossValue.toLocaleString()} ETB loss — ${payload.wastageReason})`
    );

    setDb((prev) => ({
      ...prev,
      inventory: prev.inventory.map((i) => (i.id === target.id ? updatedItem : i)),
      movements: [movement, ...prev.movements],
      auditLogs: [log, ...prev.auditLogs],
    }));

    runAsyncFirestore(
      fsWriteBundle(
        [
          (b) =>
            b.update(doc(firestoreDb, 'inventory', sanitizeId(target.id)), {
              quantity: updatedItem.quantity,
              layers: updatedItem.layers,
              lastUpdated: updatedItem.lastUpdated,
              updatedAt: serverTimestamp(),
            }),
          (b) =>
            b.set(
              doc(firestoreDb, 'movements', movement.id),
              toMovementPayload(movement, firebaseUser.uid)
            ),
          (b) =>
            b.set(
              doc(firestoreDb, 'audit_logs', log.id),
              toAuditPayload(log, firebaseUser.uid)
            ),
        ],
        `inventory/${target.id}`
      )
    );

    return { ok: true };
  };

  const createRequisition: HotelContextValue['createRequisition'] = (payload) => {
    if (!firebaseUser) return;
    const target = db.inventory.find((i) => i.id === payload.itemId);
    if (!target || payload.quantity <= 0) return;

    const req: StockRequisition = {
      id: sanitizeId(`req-${Date.now()}`),
      date: payload.date,
      itemId: target.id,
      itemName: `${target.name} (${target.amharicName})`,
      unit: target.unit,
      quantity: payload.quantity,
      estimatedValue: round2(payload.quantity * target.wacCost),
      department: payload.department,
      requestedBy: activeUser.name,
      requestedRole: activeUser.role,
      notes: payload.notes,
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };

    const log = createAuditLog(
      'Workflow',
      'CREATE',
      `${activeUser.name} (${activeUser.role}) requested ${req.quantity} ${req.unit} of ${target.name} for ${req.department}`
    );

    setDb((prev) => ({
      ...prev,
      requisitions: [req, ...prev.requisitions],
      auditLogs: [log, ...prev.auditLogs],
    }));

    runAsyncFirestore(
      fsWriteBundle(
        [
          (b) =>
            b.set(
              doc(firestoreDb, 'requisitions', req.id),
              toRequisitionPayload(req, firebaseUser.uid, true)
            ),
          (b) =>
            b.set(
              doc(firestoreDb, 'audit_logs', log.id),
              toAuditPayload(log, firebaseUser.uid)
            ),
        ],
        `requisitions/${req.id}`
      )
    );
  };

  const fulfillRequisition: HotelContextValue['fulfillRequisition'] = (reqId) => {
    if (!firebaseUser) return { ok: false, error: 'Not signed in.' };
    const req = db.requisitions.find((r) => r.id === reqId);
    if (!req || req.status !== 'Pending') {
      return { ok: false, error: 'Requisition not found or already processed.' };
    }
    const target = db.inventory.find((i) => i.id === req.itemId);
    if (!target) {
      return { ok: false, error: 'Inventory item not found.' };
    }
    if (req.quantity > target.quantity) {
      return {
        ok: false,
        error: `Insufficient store stock for ${target.name}. Available: ${target.quantity} ${target.unit}`,
      };
    }

    const { remainingLayers, consumedCost } = consumeFifoLayers(
      target.layers,
      req.quantity,
      target.wacCost
    );
    const unitCostUsed = round2(consumedCost / req.quantity);
    const today = getTodayISO();

    const updatedItem: InventoryItem = {
      ...target,
      quantity: round2(target.quantity - req.quantity),
      layers: remainingLayers.slice(-LIMITS.LAYERS),
      lastUpdated: today,
    };

    const movement: StockMovement = {
      id: sanitizeId(`mov-req-${Date.now()}`),
      date: today,
      type: 'stock_out',
      itemId: target.id,
      itemName: `${target.name} (${target.amharicName})`,
      unit: target.unit,
      quantity: req.quantity,
      unitPrice: unitCostUsed,
      totalValue: round2(req.quantity * target.wacCost),
      department: req.department,
      staffName: req.requestedBy,
      notes: `Fulfilled Requisition ${req.id}${req.notes ? ` · ${req.notes}` : ''}`,
      recordedBy: activeUser.name,
      createdAt: new Date().toISOString(),
    };

    const log = createAuditLog(
      'Workflow',
      'APPROVE',
      `Store Keeper (${activeUser.name}) issued ${req.quantity} ${target.unit} of ${target.name} to ${req.requestedBy} (${req.department})`
    );

    setDb((prev) => ({
      ...prev,
      inventory: prev.inventory.map((i) => (i.id === target.id ? updatedItem : i)),
      movements: [movement, ...prev.movements],
      requisitions: prev.requisitions.map((r) =>
        r.id === reqId
          ? { ...r, status: 'Issued', handledBy: activeUser.name, handledDate: today }
          : r
      ),
      auditLogs: [log, ...prev.auditLogs],
    }));

    runAsyncFirestore(
      fsWriteBundle(
        [
          (b) =>
            b.update(doc(firestoreDb, 'inventory', sanitizeId(target.id)), {
              quantity: updatedItem.quantity,
              layers: updatedItem.layers,
              lastUpdated: updatedItem.lastUpdated,
              updatedAt: serverTimestamp(),
            }),
          (b) =>
            b.set(
              doc(firestoreDb, 'movements', movement.id),
              toMovementPayload(movement, firebaseUser.uid)
            ),
          (b) =>
            b.update(doc(firestoreDb, 'requisitions', sanitizeId(reqId)), {
              status: 'Issued',
              handledBy: activeUser.name,
              handledDate: today,
              updatedAt: serverTimestamp(),
            }),
          (b) =>
            b.set(
              doc(firestoreDb, 'audit_logs', log.id),
              toAuditPayload(log, firebaseUser.uid)
            ),
        ],
        `requisitions/${reqId}`
      )
    );

    return { ok: true };
  };

  const rejectRequisition: HotelContextValue['rejectRequisition'] = (reqId) => {
    if (!firebaseUser) return;
    const req = db.requisitions.find((r) => r.id === reqId);
    if (!req || req.status !== 'Pending') return;
    const today = getTodayISO();
    const log = createAuditLog(
      'Workflow',
      'REJECT',
      `Rejected requisition for ${req.quantity} ${req.unit} of ${req.itemName} requested by ${req.requestedBy}`
    );

    setDb((prev) => ({
      ...prev,
      requisitions: prev.requisitions.map((r) =>
        r.id === reqId
          ? { ...r, status: 'Rejected', handledBy: activeUser.name, handledDate: today }
          : r
      ),
      auditLogs: [log, ...prev.auditLogs],
    }));

    runAsyncFirestore(
      fsWriteBundle(
        [
          (b) =>
            b.update(doc(firestoreDb, 'requisitions', sanitizeId(reqId)), {
              status: 'Rejected',
              handledBy: activeUser.name,
              handledDate: today,
              updatedAt: serverTimestamp(),
            }),
          (b) =>
            b.set(
              doc(firestoreDb, 'audit_logs', log.id),
              toAuditPayload(log, firebaseUser.uid)
            ),
        ],
        `requisitions/${reqId}`
      )
    );
  };

  const addEmployee: HotelContextValue['addEmployee'] = (emp) => {
    if (!firebaseUser) return;
    const created: Employee = {
      ...emp,
      id: sanitizeId(`emp-${Date.now()}`),
    };
    const log = createAuditLog(
      'Payroll',
      'CREATE',
      `Added staff member ${created.name} (${created.employeeCode}) — Basic Salary ${created.basicSalary.toLocaleString()} ETB`
    );
    setDb((prev) => ({
      ...prev,
      employees: [created, ...prev.employees],
      auditLogs: [log, ...prev.auditLogs],
    }));

    runAsyncFirestore(
      fsWriteBundle(
        [
          (b) =>
            b.set(
              doc(firestoreDb, 'employees', created.id),
              toEmployeePayload(created, firebaseUser.uid, true)
            ),
          (b) =>
            b.set(
              doc(firestoreDb, 'audit_logs', log.id),
              toAuditPayload(log, firebaseUser.uid)
            ),
        ],
        `employees/${created.id}`
      )
    );
  };

  const updateEmployeeStatus: HotelContextValue['updateEmployeeStatus'] = (id, status) => {
    if (!firebaseUser) return;
    const emp = db.employees.find((e) => e.id === id);
    if (!emp) return;
    const log = createAuditLog('Payroll', 'UPDATE', `Updated ${emp.name} status to ${status}`);

    setDb((prev) => ({
      ...prev,
      employees: prev.employees.map((e) => (e.id === id ? { ...e, status } : e)),
      auditLogs: [log, ...prev.auditLogs],
    }));

    runAsyncFirestore(
      fsWriteBundle(
        [
          (b) =>
            b.update(doc(firestoreDb, 'employees', sanitizeId(id)), {
              status,
              updatedAt: serverTimestamp(),
            }),
          (b) =>
            b.set(
              doc(firestoreDb, 'audit_logs', log.id),
              toAuditPayload(log, firebaseUser.uid)
            ),
        ],
        `employees/${id}`
      )
    );
  };

  const addStaffLoan: HotelContextValue['addStaffLoan'] = (payload) => {
    if (!firebaseUser) return;
    const emp = db.employees.find((e) => e.id === payload.employeeId);
    if (!emp) return;

    const newLoan: StaffLoan = {
      id: sanitizeId(`loan-${Date.now()}`),
      employeeId: emp.id,
      employeeName: emp.name,
      type: payload.type,
      principalAmount: round2(payload.principalAmount),
      monthlyInstallment: round2(
        payload.type === 'Salary Advance'
          ? Math.min(payload.monthlyInstallment || payload.principalAmount, payload.principalAmount)
          : payload.monthlyInstallment
      ),
      remainingBalance: round2(payload.principalAmount),
      issuedDate: payload.issuedDate,
      reason: payload.reason,
      status: 'Active',
      installmentsPaid: 0,
    };

    const log = createAuditLog(
      'Loans',
      'CREATE',
      `Issued ${newLoan.type} of ${newLoan.principalAmount.toLocaleString()} ETB to ${emp.name} (${newLoan.monthlyInstallment.toLocaleString()} ETB/month)`
    );

    setDb((prev) => ({
      ...prev,
      loans: [newLoan, ...prev.loans],
      auditLogs: [log, ...prev.auditLogs],
    }));

    runAsyncFirestore(
      fsWriteBundle(
        [
          (b) =>
            b.set(
              doc(firestoreDb, 'loans', newLoan.id),
              toLoanPayload(newLoan, firebaseUser.uid, true)
            ),
          (b) =>
            b.set(
              doc(firestoreDb, 'audit_logs', log.id),
              toAuditPayload(log, firebaseUser.uid)
            ),
        ],
        `loans/${newLoan.id}`
      )
    );
  };

  const recordLoanRepayment: HotelContextValue['recordLoanRepayment'] = (loanId, amount) => {
    if (!firebaseUser) return;
    const loan = db.loans.find((l) => l.id === loanId);
    if (!loan || loan.status === 'Paid Off') return;
    const applied = round2(Math.min(amount, loan.remainingBalance));
    const newBalance = round2(loan.remainingBalance - applied);
    const updated: StaffLoan = {
      ...loan,
      remainingBalance: newBalance,
      installmentsPaid: loan.installmentsPaid + 1,
      status: newBalance <= 0 ? 'Paid Off' : 'Active',
    };
    const log = createAuditLog(
      'Loans',
      'UPDATE',
      `Recorded direct loan repayment of ${applied.toLocaleString()} ETB for ${loan.employeeName} (Remaining: ${newBalance.toLocaleString()} ETB)`
    );

    setDb((prev) => ({
      ...prev,
      loans: prev.loans.map((l) => (l.id === loanId ? updated : l)),
      auditLogs: [log, ...prev.auditLogs],
    }));

    runAsyncFirestore(
      fsWriteBundle(
        [
          (b) =>
            b.update(doc(firestoreDb, 'loans', sanitizeId(loanId)), {
              remainingBalance: updated.remainingBalance,
              installmentsPaid: updated.installmentsPaid,
              status: updated.status,
              updatedAt: serverTimestamp(),
            }),
          (b) =>
            b.set(
              doc(firestoreDb, 'audit_logs', log.id),
              toAuditPayload(log, firebaseUser.uid)
            ),
        ],
        `loans/${loanId}`
      )
    );
  };

  const finalizePayrollRun: HotelContextValue['finalizePayrollRun'] = ({
    monthKey,
    adjustments,
    globalPensionEnabled,
  }) => {
    const activeEmployees = db.employees.filter((e) => e.status === 'Active');
    const lines = activeEmployees.map((emp) =>
      computePayrollLine(emp, db.loans, adjustments[emp.id], globalPensionEnabled)
    );

    const run: PayrollRun = {
      id: sanitizeId(`pay-${Date.now()}`),
      monthKey,
      monthLabel: monthKey,
      processedDate: getTodayISO(),
      processedBy: activeUser.name,
      totalGross: round2(lines.reduce((s, l) => s + l.grossSalary, 0)),
      totalTax: round2(lines.reduce((s, l) => s + l.incomeTax, 0)),
      totalEmployeePension: round2(lines.reduce((s, l) => s + l.employeePension, 0)),
      totalEmployerPension: round2(lines.reduce((s, l) => s + l.employerPension, 0)),
      totalLoanDeductions: round2(lines.reduce((s, l) => s + l.loanDeduction, 0)),
      totalNetPay: round2(lines.reduce((s, l) => s + l.netPay, 0)),
      lines: lines.slice(0, LIMITS.PAYROLL_LINES),
    };

    const loanUpdates: StaffLoan[] = [];
    const updatedLoans: StaffLoan[] = db.loans.map((loan) => {
      if (loan.status !== 'Active' || loan.remainingBalance <= 0) return loan;
      const isEmployeePaid = activeEmployees.some((e) => e.id === loan.employeeId);
      if (!isEmployeePaid) return loan;
      const deducted = round2(Math.min(loan.monthlyInstallment, loan.remainingBalance));
      const newBal = round2(loan.remainingBalance - deducted);
      const next: StaffLoan = {
        ...loan,
        remainingBalance: newBal,
        installmentsPaid: loan.installmentsPaid + 1,
        status: newBal <= 0 ? 'Paid Off' : 'Active',
      };
      loanUpdates.push(next);
      return next;
    });

    const totalPayrollExpense = round2(run.totalGross + run.totalEmployerPension);
    const payrollExpenseTx: FinancialTransaction = {
      id: sanitizeId(`tx-pay-${Date.now()}`),
      date: getTodayISO(),
      type: 'expense',
      category: 'Payroll & Benefits',
      description: `Monthly Payroll Run (${monthKey}) — ${lines.length} staff + 11% Employer Pension`,
      amount: Math.max(0.01, totalPayrollExpense),
      paymentMethod: 'Bank Transfer',
      referenceNo: `PAY-${monthKey}`,
      status: 'Approved',
      recordedBy: activeUser.name,
      approvedBy: activeUser.name,
      createdAt: new Date().toISOString(),
    };

    const log = createAuditLog(
      'Payroll',
      'PAYROLL_RUN',
      `Finalized ${monthKey} payroll for ${lines.length} employees: Net Pay ${run.totalNetPay.toLocaleString()} ETB, Loan Deductions ${run.totalLoanDeductions.toLocaleString()} ETB`
    );

    setDb((prev) => ({
      ...prev,
      loans: updatedLoans,
      payrollRuns: [run, ...prev.payrollRuns],
      transactions: [payrollExpenseTx, ...prev.transactions],
      auditLogs: [log, ...prev.auditLogs],
    }));

    if (firebaseUser) {
      const ops: Parameters<typeof fsWriteBundle>[0] = [
        (b) =>
          b.set(
            doc(firestoreDb, 'payroll_runs', run.id),
            toPayrollRunPayload(run, firebaseUser.uid)
          ),
        (b) =>
          b.set(
            doc(firestoreDb, 'transactions', payrollExpenseTx.id),
            toTransactionPayload(payrollExpenseTx, firebaseUser.uid, true)
          ),
        (b) =>
          b.set(doc(firestoreDb, 'audit_logs', log.id), toAuditPayload(log, firebaseUser.uid)),
      ];

      loanUpdates.forEach((lu) => {
        ops.push((b) =>
          b.update(doc(firestoreDb, 'loans', sanitizeId(lu.id)), {
            remainingBalance: lu.remainingBalance,
            installmentsPaid: lu.installmentsPaid,
            status: lu.status,
            updatedAt: serverTimestamp(),
          })
        );
      });

      runAsyncFirestore(fsWriteBundle(ops, `payroll_runs/${run.id}`));
    }

    return run;
  };

  const addTransaction: HotelContextValue['addTransaction'] = (payload) => {
    if (!firebaseUser) return;
    const isAutoApproved =
      payload.type === 'income' ||
      permissions.canApproveExpenses ||
      (payload.category === 'Petty Cash' && payload.amount <= 2000);

    const newTx: FinancialTransaction = {
      ...payload,
      id: sanitizeId(`tx-${Date.now()}`),
      status: isAutoApproved ? 'Approved' : 'Pending',
      recordedBy: activeUser.name,
      approvedBy: isAutoApproved ? activeUser.name : undefined,
      createdAt: new Date().toISOString(),
    };

    const log = createAuditLog(
      'Finance',
      'CREATE',
      `Recorded ${payload.type.toUpperCase()} (${payload.category}): ${payload.amount.toLocaleString()} ETB via ${payload.paymentMethod} [${newTx.status}]`
    );

    setDb((prev) => ({
      ...prev,
      transactions: [newTx, ...prev.transactions],
      auditLogs: [log, ...prev.auditLogs],
    }));

    runAsyncFirestore(
      fsWriteBundle(
        [
          (b) =>
            b.set(
              doc(firestoreDb, 'transactions', newTx.id),
              toTransactionPayload(newTx, firebaseUser.uid, true)
            ),
          (b) =>
            b.set(
              doc(firestoreDb, 'audit_logs', log.id),
              toAuditPayload(log, firebaseUser.uid)
            ),
        ],
        `transactions/${newTx.id}`
      )
    );
  };

  const updateTransactionStatus: HotelContextValue['updateTransactionStatus'] = (id, status) => {
    if (!firebaseUser) return;
    const tx = db.transactions.find((t) => t.id === id);
    if (!tx) return;
    const log = createAuditLog(
      'Finance',
      status === 'Approved' ? 'APPROVE' : 'REJECT',
      `${status} expense ${tx.referenceNo} (${tx.amount.toLocaleString()} ETB — ${tx.description})`
    );

    setDb((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) =>
        t.id === id ? { ...t, status, approvedBy: activeUser.name } : t
      ),
      auditLogs: [log, ...prev.auditLogs],
    }));

    runAsyncFirestore(
      fsWriteBundle(
        [
          (b) =>
            b.update(doc(firestoreDb, 'transactions', sanitizeId(id)), {
              status,
              approvedBy: activeUser.name,
              updatedAt: serverTimestamp(),
            }),
          (b) =>
            b.set(
              doc(firestoreDb, 'audit_logs', log.id),
              toAuditPayload(log, firebaseUser.uid)
            ),
        ],
        `transactions/${id}`
      )
    );
  };

  const deleteTransaction: HotelContextValue['deleteTransaction'] = (id) => {
    if (!firebaseUser) return;
    const tx = db.transactions.find((t) => t.id === id);
    if (!tx) return;
    const log = createAuditLog(
      'Finance',
      'DELETE',
      `Deleted ${tx.type} record ${tx.referenceNo} (${tx.amount.toLocaleString()} ETB)`
    );

    setDb((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
      auditLogs: [log, ...prev.auditLogs],
    }));

    runAsyncFirestore(
      fsWriteBundle(
        [
          (b) => b.delete(doc(firestoreDb, 'transactions', sanitizeId(id))),
          (b) =>
            b.set(
              doc(firestoreDb, 'audit_logs', log.id),
              toAuditPayload(log, firebaseUser.uid)
            ),
        ],
        `transactions/${id}`
      )
    );
  };

  const addSystemUser: HotelContextValue['addSystemUser'] = (user) => {
    if (!firebaseUser) return;
    const newUser: SystemUser = {
      ...user,
      id: sanitizeId(`usr-${Date.now()}`),
    };
    const log = createAuditLog(
      'System',
      'CREATE',
      `Added system user ${newUser.name} with role ${newUser.role}`
    );

    setDb((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
      auditLogs: [log, ...prev.auditLogs],
    }));

    runAsyncFirestore(
      fsWriteBundle(
        [
          (b) =>
            b.set(
              doc(firestoreDb, 'system_users', newUser.id),
              toSystemUserPayload(newUser, firebaseUser.uid, true)
            ),
          (b) =>
            b.set(
              doc(firestoreDb, 'audit_logs', log.id),
              toAuditPayload(log, firebaseUser.uid)
            ),
        ],
        `system_users/${newUser.id}`
      )
    );
  };

  const updateUserRole: HotelContextValue['updateUserRole'] = (id, role) => {
    if (!firebaseUser) return;
    const target = db.users.find((u) => u.id === id);
    if (!target) return;
    const log = createAuditLog(
      'System',
      'UPDATE',
      `Changed role for ${target.name} from ${target.role} to ${role}`
    );

    setDb((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === id ? { ...u, role } : u)),
      auditLogs: [log, ...prev.auditLogs],
    }));

    runAsyncFirestore(
      fsWriteBundle(
        [
          (b) =>
            b.update(doc(firestoreDb, 'system_users', sanitizeId(id)), {
              role,
              updatedAt: serverTimestamp(),
            }),
          (b) =>
            b.set(
              doc(firestoreDb, 'audit_logs', log.id),
              toAuditPayload(log, firebaseUser.uid)
            ),
        ],
        `system_users/${id}`
      )
    );
  };

  const restoreBackup: HotelContextValue['restoreBackup'] = (backup) => {
    if (!firebaseUser) return;
    const log = createAuditLog(
      'System',
      'BACKUP_RESTORE',
      `Restored full database backup (${backup.inventory.length} items, ${backup.transactions.length} transactions)`
    );
    const nextDb: HotelDatabase = {
      ...backup,
      requisitions: Array.isArray(backup.requisitions) ? backup.requisitions : [],
      catalogHydrated: true,
      auditLogs: [log, ...(backup.auditLogs ?? [])],
    };
    setDb(nextDb);
    runAsyncFirestore(seedDatabaseToFirestore(nextDb, firebaseUser, true));
  };

  const wipeTestData: HotelContextValue['wipeTestData'] = async (scope) => {
    if (!firebaseUser) return { deletedDocs: 0 };
    const result = await wipeTestDataFromFirestore(scope, firebaseUser, db.inventory);

    setDb((prev) => {
      if (scope === 'transactions') {
        return { ...prev, transactions: [] };
      }
      if (scope === 'audit_logs') {
        return { ...prev, auditLogs: [] };
      }
      if (scope === 'staff_payroll') {
        return { ...prev, employees: [], loans: [], payrollRuns: [] };
      }
      if (scope === 'movements_requisitions') {
        const today = getTodayISO();
        return {
          ...prev,
          movements: [],
          requisitions: [],
          inventory: prev.inventory.map((item) => ({
            ...item,
            quantity: 0,
            wacCost: 0,
            layers: [],
            lastUpdated: today,
          })),
        };
      }
      if (scope === 'inventory_all') {
        return {
          ...prev,
          catalogHydrated: false,
          inventory: [],
          movements: [],
          requisitions: [],
        };
      }
      return {
        ...prev,
        catalogHydrated: false,
        inventory: [],
        movements: [],
        requisitions: [],
        employees: [],
        loans: [],
        payrollRuns: [],
        transactions: [],
        auditLogs: [],
      };
    });

    return result;
  };

  return (
    <HotelContext.Provider
      value={{
        db,
        firebaseUser,
        authReady,
        workspaceLoading: Boolean(firebaseUser && !workspaceReady),
        isAdminUser,
        signOutUser,
        language: prefs.language,
        setLanguage,
        t: TRANSLATIONS[prefs.language],
        calendarMode: prefs.calendarMode,
        setCalendarMode,
        activeUser,
        setActiveUserId,
        permissions,
        activeModule,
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
        addEmployee,
        updateEmployeeStatus,
        addStaffLoan,
        recordLoanRepayment,
        finalizePayrollRun,
        addTransaction,
        updateTransactionStatus,
        deleteTransaction,
        addSystemUser,
        updateUserRole,
        restoreBackup,
        wipeTestData,
      }}
    >
      {children}
    </HotelContext.Provider>
  );
};

export function useHotel(): HotelContextValue {
  const ctx = useContext(HotelContext);
  if (!ctx) throw new Error('useHotel must be used inside HotelProvider');
  return ctx;
}
