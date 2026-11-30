import { User } from 'firebase/auth';
import {
  collection,
  CollectionReference,
  doc,
  DocumentData,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  WriteBatch,
} from 'firebase/firestore';
import { createSeedDatabase } from '../data/seedData';
import { db, isBootstrappedAdminEmail, handleFirestoreError, OperationType } from '../firebase';
import {
  AuditLogEntry,
  Employee,
  FinancialTransaction,
  HotelDatabase,
  InventoryItem,
  PayrollRun,
  StaffLoan,
  StockMovement,
  StockRequisition,
  SystemUser,
  UserRole,
} from '../types/hotel';

// Length limits mirrored from firebase-blueprint.json and firestore.rules
export const LIMITS = {
  ID: 128,
  NAME: 120,
  ITEM_NAME: 160,
  LONG_NAME: 200,
  EMAIL: 160,
  PHONE: 40,
  SKU: 40,
  DATE: 20,
  UNIT: 80,
  SUBCAT: 120,
  DESC: 300,
  NOTES: 400,
  SUMMARY: 500,
  REASON: 250,
  LAYERS: 50,
  PAYROLL_LINES: 200,
};

export type TestWipeScope =
  | 'transactions'
  | 'movements_requisitions'
  | 'inventory_all'
  | 'staff_payroll'
  | 'audit_logs'
  | 'all_test_data';

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, LIMITS.ID);
  return cleaned || `id-${Date.now()}`;
}

function clip(val: string | null | undefined, max: number, fallback = ''): string {
  const s = (val ?? fallback).trim();
  return s.length > max ? s.slice(0, max) : s;
}

export function getMetaDocId(user: User): string {
  return isBootstrappedAdminEmail(user.email) ? 'workspace' : sanitizeId(`meta-${user.uid}`);
}

export function buildScopedQuery(colName: string, user: User) {
  const colRef: CollectionReference<DocumentData> = collection(db, colName);
  if (isBootstrappedAdminEmail(user.email)) {
    return colRef;
  }
  return query(colRef, where('ownerUid', '==', user.uid));
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}

export function toSystemUserPayload(u: SystemUser, ownerUid: string, isCreate = true) {
  return stripUndefined({
    id: sanitizeId(u.id),
    ownerUid: sanitizeId(ownerUid),
    name: clip(u.name, LIMITS.NAME, 'Staff Member'),
    amharicName: clip(u.amharicName, LIMITS.NAME, u.name),
    email: clip(u.email, LIMITS.EMAIL, 'staff@sidamarediethotel.et'),
    phone: clip(u.phone, LIMITS.PHONE, ''),
    role: u.role,
    active: Boolean(u.active),
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

export function toInventoryPayload(item: InventoryItem, ownerUid: string, isCreate = true) {
  return stripUndefined({
    id: sanitizeId(item.id),
    ownerUid: sanitizeId(ownerUid),
    sku: clip(item.sku, LIMITS.SKU, 'SKU-001'),
    name: clip(item.name, LIMITS.ITEM_NAME, 'Item'),
    amharicName: clip(item.amharicName, LIMITS.ITEM_NAME, item.name),
    category: item.category,
    ...(item.subCategory ? { subCategory: clip(item.subCategory, LIMITS.SUBCAT) } : {}),
    ...(item.brandOrLocation ? { brandOrLocation: clip(item.brandOrLocation, LIMITS.SUBCAT) } : {}),
    unit: clip(item.unit, LIMITS.UNIT, 'Unit'),
    ...(item.stockInUnit ? { stockInUnit: clip(item.stockInUnit, LIMITS.UNIT) } : {}),
    ...(item.lifespan ? { lifespan: clip(item.lifespan, 60) } : {}),
    ...(item.assetStatus ? { assetStatus: clip(item.assetStatus, 60) } : {}),
    quantity: Math.max(0, Number(item.quantity) || 0),
    minThreshold: Math.max(0, Number(item.minThreshold) || 0),
    wacCost: Math.max(0, Number(item.wacCost) || 0),
    layers: (item.layers ?? []).slice(-LIMITS.LAYERS),
    lastUpdated: clip(item.lastUpdated, LIMITS.DATE, new Date().toISOString().slice(0, 10)),
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

export function toMovementPayload(m: StockMovement, ownerUid: string) {
  return stripUndefined({
    id: sanitizeId(m.id),
    ownerUid: sanitizeId(ownerUid),
    date: clip(m.date, LIMITS.DATE, new Date().toISOString().slice(0, 10)),
    type: m.type,
    itemId: sanitizeId(m.itemId),
    itemName: clip(m.itemName, LIMITS.LONG_NAME, 'Item'),
    unit: clip(m.unit, LIMITS.UNIT, 'Unit'),
    quantity: Math.max(0.01, Number(m.quantity) || 0.01),
    unitPrice: Math.max(0, Number(m.unitPrice) || 0),
    totalValue: Math.max(0, Number(m.totalValue) || 0),
    ...(m.supplierName ? { supplierName: clip(m.supplierName, LIMITS.ITEM_NAME) } : {}),
    ...(m.invoiceNumber ? { invoiceNumber: clip(m.invoiceNumber, 80) } : {}),
    ...(m.expiryDate ? { expiryDate: clip(m.expiryDate, LIMITS.DATE) } : {}),
    ...(m.department ? { department: clip(m.department, 60) } : {}),
    ...(m.staffName ? { staffName: clip(m.staffName, LIMITS.NAME) } : {}),
    ...(m.wastageReason ? { wastageReason: clip(m.wastageReason, LIMITS.LONG_NAME) } : {}),
    ...(m.notes ? { notes: clip(m.notes, LIMITS.NOTES) } : {}),
    recordedBy: clip(m.recordedBy, LIMITS.NAME, 'System'),
    createdAt: serverTimestamp(),
  });
}

export function toRequisitionPayload(r: StockRequisition, ownerUid: string, isCreate = true) {
  return stripUndefined({
    id: sanitizeId(r.id),
    ownerUid: sanitizeId(ownerUid),
    date: clip(r.date, LIMITS.DATE, new Date().toISOString().slice(0, 10)),
    itemId: sanitizeId(r.itemId),
    itemName: clip(r.itemName, LIMITS.LONG_NAME, 'Item'),
    unit: clip(r.unit, LIMITS.UNIT, 'Unit'),
    quantity: Math.max(0.01, Number(r.quantity) || 0.01),
    estimatedValue: Math.max(0, Number(r.estimatedValue) || 0),
    department: r.department,
    requestedBy: clip(r.requestedBy, LIMITS.NAME, 'Staff'),
    requestedRole: r.requestedRole,
    ...(r.notes ? { notes: clip(r.notes, LIMITS.NOTES) } : {}),
    status: r.status,
    ...(r.handledBy ? { handledBy: clip(r.handledBy, LIMITS.NAME) } : {}),
    ...(r.handledDate ? { handledDate: clip(r.handledDate, LIMITS.DATE) } : {}),
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

export function toEmployeePayload(e: Employee, ownerUid: string, isCreate = true) {
  return stripUndefined({
    id: sanitizeId(e.id),
    ownerUid: sanitizeId(ownerUid),
    employeeCode: clip(e.employeeCode, LIMITS.SKU, 'SRH-001'),
    name: clip(e.name, LIMITS.NAME, 'Employee'),
    amharicName: clip(e.amharicName, LIMITS.NAME, e.name),
    roleTitle: clip(e.roleTitle, LIMITS.NAME, 'Staff'),
    department: e.department,
    basicSalary: Math.max(0, Number(e.basicSalary) || 0),
    transportAllowance: Math.max(0, Number(e.transportAllowance) || 0),
    positionAllowance: Math.max(0, Number(e.positionAllowance) || 0),
    bankOrTelebirr: clip(e.bankOrTelebirr, LIMITS.ITEM_NAME, ''),
    hireDate: clip(e.hireDate, LIMITS.DATE, new Date().toISOString().slice(0, 10)),
    status: e.status,
    ...(typeof e.pensionExempt === 'boolean' ? { pensionExempt: e.pensionExempt } : {}),
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

export function toLoanPayload(l: StaffLoan, ownerUid: string, isCreate = true) {
  return stripUndefined({
    id: sanitizeId(l.id),
    ownerUid: sanitizeId(ownerUid),
    employeeId: sanitizeId(l.employeeId),
    employeeName: clip(l.employeeName, LIMITS.NAME, 'Employee'),
    type: l.type,
    principalAmount: Math.max(0.01, Number(l.principalAmount) || 0.01),
    monthlyInstallment: Math.max(0, Number(l.monthlyInstallment) || 0),
    remainingBalance: Math.max(0, Number(l.remainingBalance) || 0),
    issuedDate: clip(l.issuedDate, LIMITS.DATE, new Date().toISOString().slice(0, 10)),
    reason: clip(l.reason, LIMITS.REASON, 'Staff advance'),
    status: l.status,
    installmentsPaid: Math.max(0, Number(l.installmentsPaid) || 0),
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

export function toPayrollRunPayload(r: PayrollRun, ownerUid: string) {
  return stripUndefined({
    id: sanitizeId(r.id),
    ownerUid: sanitizeId(ownerUid),
    monthKey: clip(r.monthKey, LIMITS.DATE, '2026-01'),
    monthLabel: clip(r.monthLabel, LIMITS.PHONE, r.monthKey),
    processedDate: clip(r.processedDate, LIMITS.DATE, new Date().toISOString().slice(0, 10)),
    processedBy: clip(r.processedBy, LIMITS.NAME, 'Finance'),
    totalGross: Math.max(0, Number(r.totalGross) || 0),
    totalTax: Math.max(0, Number(r.totalTax) || 0),
    totalEmployeePension: Math.max(0, Number(r.totalEmployeePension) || 0),
    totalEmployerPension: Math.max(0, Number(r.totalEmployerPension) || 0),
    totalLoanDeductions: Math.max(0, Number(r.totalLoanDeductions) || 0),
    totalNetPay: Math.max(0, Number(r.totalNetPay) || 0),
    lines: (r.lines ?? []).slice(0, LIMITS.PAYROLL_LINES),
    createdAt: serverTimestamp(),
  });
}

export function toTransactionPayload(tx: FinancialTransaction, ownerUid: string, isCreate = true) {
  return stripUndefined({
    id: sanitizeId(tx.id),
    ownerUid: sanitizeId(ownerUid),
    date: clip(tx.date, LIMITS.DATE, new Date().toISOString().slice(0, 10)),
    type: tx.type,
    category: clip(tx.category, 100, 'Other'),
    description: clip(tx.description, LIMITS.DESC, 'Hotel transaction'),
    amount: Math.max(0.01, Number(tx.amount) || 0.01),
    paymentMethod: tx.paymentMethod,
    referenceNo: clip(tx.referenceNo, 80, `REF-${Date.now().toString().slice(-5)}`),
    status: tx.status,
    recordedBy: clip(tx.recordedBy, LIMITS.NAME, 'Staff'),
    ...(tx.approvedBy ? { approvedBy: clip(tx.approvedBy, LIMITS.NAME) } : {}),
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

export function toAuditPayload(a: AuditLogEntry, ownerUid: string) {
  return stripUndefined({
    id: sanitizeId(a.id),
    ownerUid: sanitizeId(ownerUid),
    timestamp: clip(a.timestamp, 40, new Date().toISOString()),
    userName: clip(a.userName, LIMITS.NAME, 'System'),
    userRole: a.userRole,
    module: a.module,
    action: a.action,
    summary: clip(a.summary, LIMITS.SUMMARY, 'Activity'),
    createdAt: serverTimestamp(),
  });
}

async function commitBatchedOps(
  ops: Array<(batch: WriteBatch) => void>,
  pathLabel: string
): Promise<void> {
  const CHUNK_SIZE = 350;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + CHUNK_SIZE);
    slice.forEach((fn) => fn(batch));
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, pathLabel);
    }
  }
}

async function deleteCollectionDocs(colNames: string[], user: User): Promise<number> {
  const deleteOps: Array<(batch: WriteBatch) => void> = [];
  for (const c of colNames) {
    try {
      const snap = await getDocs(buildScopedQuery(c, user));
      snap.docs.forEach((d) => {
        deleteOps.push((batch) => batch.delete(d.ref));
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, c);
    }
  }
  if (deleteOps.length > 0) {
    await commitBatchedOps(deleteOps, `delete-${colNames.join(',')}`);
  }
  return deleteOps.length;
}

export async function wipeTestDataFromFirestore(
  scope: TestWipeScope,
  user: User,
  currentInventory: InventoryItem[]
): Promise<{ deletedDocs: number }> {
  const metaId = getMetaDocId(user);
  let deletedDocs = 0;

  if (scope === 'transactions') {
    deletedDocs = await deleteCollectionDocs(['transactions'], user);
  } else if (scope === 'audit_logs') {
    deletedDocs = await deleteCollectionDocs(['audit_logs'], user);
  } else if (scope === 'staff_payroll') {
    deletedDocs = await deleteCollectionDocs(['loans', 'payroll_runs', 'employees'], user);
  } else if (scope === 'movements_requisitions') {
    deletedDocs = await deleteCollectionDocs(['movements', 'requisitions'], user);
    if (currentInventory.length > 0) {
      const today = new Date().toISOString().slice(0, 10);
      const resetOps = currentInventory.map((item) => (batch: WriteBatch) =>
        batch.update(doc(db, 'inventory', sanitizeId(item.id)), {
          quantity: 0,
          wacCost: 0,
          layers: [],
          lastUpdated: today,
          updatedAt: serverTimestamp(),
        })
      );
      await commitBatchedOps(resetOps, 'inventory-reset-qty');
    }
  } else if (scope === 'inventory_all') {
    deletedDocs = await deleteCollectionDocs(['movements', 'requisitions', 'inventory'], user);
    await updateDoc(doc(db, 'hotel_meta', metaId), {
      catalogHydrated: false,
      updatedAt: serverTimestamp(),
    });
  } else if (scope === 'all_test_data') {
    deletedDocs = await deleteCollectionDocs(
      [
        'movements',
        'requisitions',
        'loans',
        'payroll_runs',
        'transactions',
        'audit_logs',
        'employees',
        'inventory',
      ],
      user
    );
    await updateDoc(doc(db, 'hotel_meta', metaId), {
      catalogHydrated: false,
      demoPurgedV2: true,
      updatedAt: serverTimestamp(),
    });
  }

  return { deletedDocs };
}

export async function ensureUserProfileAndWorkspace(
  user: User
): Promise<{ authRole: UserRole; catalogHydrated: boolean }> {
  const isBootAdmin = isBootstrappedAdminEmail(user.email);
  const userDocRef = doc(db, 'users', user.uid);
  let assignedRole: UserRole = isBootAdmin ? 'owner' : 'cashier';

  try {
    const userSnap = await getDoc(userDocRef);
    if (!userSnap.exists()) {
      await setDoc(userDocRef, {
        uid: user.uid,
        displayName: clip(user.displayName || user.email?.split('@')[0], LIMITS.NAME, 'Hotel User'),
        email: clip(user.email, LIMITS.EMAIL, 'user@sidamarediethotel.et'),
        role: assignedRole,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = userSnap.data();
      if (data?.role) {
        assignedRole = data.role as UserRole;
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }

  if (isBootAdmin) {
    const adminRef = doc(db, 'admins', user.uid);
    try {
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          uid: user.uid,
          email: clip(user.email, LIMITS.EMAIL, 'misganalead28@gmail.com'),
          grantedBy: 'bootstrap',
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${user.uid}`);
    }
  }

  const metaId = getMetaDocId(user);
  const metaRef = doc(db, 'hotel_meta', metaId);
  let catalogHydrated = false;

  try {
    const metaSnap = await getDoc(metaRef);
    if (!metaSnap.exists()) {
      const cleanSeed = createSeedDatabase();
      await seedDatabaseToFirestore(cleanSeed, user, false);
      catalogHydrated = false;
    } else {
      const metaData = metaSnap.data();
      catalogHydrated = Boolean(metaData?.catalogHydrated);

      // One-time permanent purge of all pre-loaded demo data & Hall/Room references
      if (!metaData?.demoPurgedV2) {
        await deleteCollectionDocs(
          [
            'movements',
            'requisitions',
            'loans',
            'payroll_runs',
            'transactions',
            'audit_logs',
            'employees',
            'inventory',
          ],
          user
        );

        // Ensure clean RBAC system users (including IT Admin, without frontdesk email)
        const cleanUsers = createSeedDatabase().users;
        const userOps: Array<(batch: WriteBatch) => void> = cleanUsers.map((su) => (batch) =>
          batch.set(
            doc(db, 'system_users', sanitizeId(su.id)),
            toSystemUserPayload(su, user.uid, true)
          )
        );
        await commitBatchedOps(userOps, 'system_users-clean-sync');

        await updateDoc(metaRef, {
          catalogHydrated: false,
          demoPurgedV2: true,
          updatedAt: serverTimestamp(),
        });
        catalogHydrated = false;
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `hotel_meta/${metaId}`);
  }

  return { authRole: assignedRole, catalogHydrated };
}

export async function seedDatabaseToFirestore(
  dataset: HotelDatabase,
  user: User,
  clearExisting = false
): Promise<void> {
  const uid = user.uid;

  if (clearExisting) {
    await deleteCollectionDocs(
      [
        'movements',
        'requisitions',
        'loans',
        'payroll_runs',
        'transactions',
        'audit_logs',
        'system_users',
        'inventory',
        'employees',
      ],
      user
    );
  }

  // Step 1: Write parent collections (inventory + employees) FIRST so existsAfter() checks succeed
  const parentOps: Array<(batch: WriteBatch) => void> = [];
  const validItemIds = new Set<string>();
  const validEmployeeIds = new Set<string>();

  dataset.inventory.forEach((item) => {
    const sid = sanitizeId(item.id);
    validItemIds.add(sid);
    parentOps.push((batch) =>
      batch.set(doc(db, 'inventory', sid), toInventoryPayload(item, uid, true))
    );
  });

  dataset.employees.forEach((emp) => {
    const sid = sanitizeId(emp.id);
    validEmployeeIds.add(sid);
    parentOps.push((batch) =>
      batch.set(doc(db, 'employees', sid), toEmployeePayload(emp, uid, true))
    );
  });

  await commitBatchedOps(parentOps, 'inventory & employees');

  // Step 2: Write dependent collections + meta
  const childOps: Array<(batch: WriteBatch) => void> = [];

  dataset.users.forEach((su) => {
    const sid = sanitizeId(su.id);
    childOps.push((batch) =>
      batch.set(doc(db, 'system_users', sid), toSystemUserPayload(su, uid, true))
    );
  });

  dataset.movements.forEach((m) => {
    const itemKey = sanitizeId(m.itemId);
    if (!validItemIds.has(itemKey)) return;
    const sid = sanitizeId(m.id);
    childOps.push((batch) => batch.set(doc(db, 'movements', sid), toMovementPayload(m, uid)));
  });

  dataset.requisitions.forEach((r) => {
    const itemKey = sanitizeId(r.itemId);
    if (!validItemIds.has(itemKey)) return;
    const sid = sanitizeId(r.id);
    childOps.push((batch) =>
      batch.set(doc(db, 'requisitions', sid), toRequisitionPayload(r, uid, true))
    );
  });

  dataset.loans.forEach((l) => {
    const empKey = sanitizeId(l.employeeId);
    if (!validEmployeeIds.has(empKey)) return;
    const sid = sanitizeId(l.id);
    childOps.push((batch) => batch.set(doc(db, 'loans', sid), toLoanPayload(l, uid, true)));
  });

  dataset.payrollRuns.forEach((pr) => {
    const sid = sanitizeId(pr.id);
    childOps.push((batch) => batch.set(doc(db, 'payroll_runs', sid), toPayrollRunPayload(pr, uid)));
  });

  dataset.transactions.forEach((tx) => {
    const sid = sanitizeId(tx.id);
    childOps.push((batch) =>
      batch.set(doc(db, 'transactions', sid), toTransactionPayload(tx, uid, true))
    );
  });

  dataset.auditLogs.forEach((a) => {
    const sid = sanitizeId(a.id);
    childOps.push((batch) => batch.set(doc(db, 'audit_logs', sid), toAuditPayload(a, uid)));
  });

  const metaId = getMetaDocId(user);
  childOps.push((batch) =>
    batch.set(doc(db, 'hotel_meta', metaId), {
      ownerUid: uid,
      catalogHydrated: Boolean(dataset.catalogHydrated),
      demoPurgedV2: true,
      hotelName: 'Sidama Rediet Hotel',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  await commitBatchedOps(childOps, 'hotel-workspace-seed');
}

export async function fsWriteBundle(
  ops: Array<(batch: WriteBatch) => void>,
  pathLabel: string
): Promise<void> {
  await commitBatchedOps(ops, pathLabel);
}

export function tsToIso(val: unknown, fallback = new Date().toISOString()): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) return val;
  return fallback;
}
