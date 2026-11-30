export type Language = 'en' | 'am';

export type CalendarMode = 'dual' | 'ethiopian' | 'gregorian';

export type UserRole =
  | 'owner'
  | 'manager'
  | 'finance'
  | 'storekeeper'
  | 'barman'
  | 'cashier'
  | 'itadmin';

export interface SystemUser {
  id: string;
  name: string;
  amharicName: string;
  email: string;
  role: UserRole;
  phone: string;
  active: boolean;
}

export type InventoryCategory =
  | 'food_kitchen'
  | 'beverages_bar'
  | 'housekeeping'
  | 'fixed_assets';

export type ValuationMethod = 'wac' | 'fifo';

export interface CostLayer {
  id: string;
  date: string; // YYYY-MM-DD
  qtyRemaining: number;
  unitCost: number;
  invoiceNo?: string;
}

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  amharicName: string;
  category: InventoryCategory;
  subCategory?: string;
  brandOrLocation?: string;
  unit: string; // Issuance / Selling unit
  stockInUnit?: string; // Purchase / Stock-In unit
  lifespan?: string; // For Fixed Assets
  assetStatus?: string; // For Fixed Assets
  quantity: number;
  minThreshold: number;
  wacCost: number; // Weighted average cost in ETB
  layers: CostLayer[]; // For FIFO valuation
  lastUpdated: string;
}

export type StockMovementType = 'stock_in' | 'stock_out' | 'wastage';

export type IssueDepartment = 'Kitchen' | 'Bar' | 'Cleaning & Facility' | 'Maintenance';

export interface StockMovement {
  id: string;
  date: string; // YYYY-MM-DD
  type: StockMovementType;
  itemId: string;
  itemName: string;
  unit: string;
  quantity: number;
  unitPrice: number; // ETB
  totalValue: number; // ETB
  supplierName?: string;
  invoiceNumber?: string;
  expiryDate?: string;
  department?: IssueDepartment;
  staffName?: string;
  wastageReason?: string;
  notes?: string;
  recordedBy: string;
  createdAt: string;
}

export type RequisitionStatus = 'Pending' | 'Issued' | 'Rejected';

export interface StockRequisition {
  id: string;
  date: string; // YYYY-MM-DD
  itemId: string;
  itemName: string;
  unit: string;
  quantity: number;
  estimatedValue: number; // ETB
  department: IssueDepartment;
  requestedBy: string;
  requestedRole: UserRole;
  notes?: string;
  status: RequisitionStatus;
  handledBy?: string;
  handledDate?: string;
  createdAt: string;
}

export interface Employee {
  id: string;
  employeeCode: string;
  name: string;
  amharicName: string;
  roleTitle: string;
  department:
    | 'Management'
    | 'Kitchen'
    | 'Bar & Restaurant'
    | 'Finance & Store'
    | 'Cleaning & Facility'
    | 'Security'
    | 'IT & Admin';
  basicSalary: number;
  transportAllowance: number;
  positionAllowance: number;
  bankOrTelebirr: string;
  hireDate: string; // YYYY-MM-DD
  status: 'Active' | 'On Leave' | 'Terminated';
  pensionExempt?: boolean;
}

export type LoanType = 'Loan' | 'Salary Advance';

export interface StaffLoan {
  id: string;
  employeeId: string;
  employeeName: string;
  type: LoanType;
  principalAmount: number;
  monthlyInstallment: number;
  remainingBalance: number;
  issuedDate: string; // YYYY-MM-DD
  reason: string;
  status: 'Active' | 'Paid Off';
  installmentsPaid: number;
}

export interface PayrollAdjustment {
  employeeId: string;
  overtimeBonus: number;
  penaltiesAbsences: number;
  includePension: boolean;
}

export interface PayrollLine {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  amharicName: string;
  department: string;
  roleTitle: string;
  bankOrTelebirr: string;
  basicSalary: number;
  allowances: number;
  overtimeBonus: number;
  grossSalary: number;
  incomeTax: number;
  employeePension: number; // 7%
  employerPension: number; // 11%
  loanDeduction: number;
  penaltiesAbsences: number;
  totalDeductions: number;
  netPay: number;
  remainingLoanAfter: number;
}

export interface PayrollRun {
  id: string;
  monthKey: string; // YYYY-MM
  monthLabel: string;
  processedDate: string;
  processedBy: string;
  totalGross: number;
  totalTax: number;
  totalEmployeePension: number;
  totalEmployerPension: number;
  totalLoanDeductions: number;
  totalNetPay: number;
  lines: PayrollLine[];
}

export type IncomeCategory =
  | 'Restaurant / Food Sales'
  | 'Bar / Beverage Sales'
  | 'Catering'
  | 'Takeaway & Delivery';

export type ExpenseCategory =
  | 'Raw Material Purchases'
  | 'Utilities (Electric, Water, Wi-Fi)'
  | 'Maintenance & Repairs'
  | 'Marketing'
  | 'Taxes & Licenses'
  | 'Petty Cash'
  | 'Payroll & Benefits';

export type PaymentMethod = 'Cash' | 'Bank Transfer' | 'Telebirr' | 'CBE Birr' | 'POS';

export type ApprovalStatus = 'Approved' | 'Pending' | 'Rejected';

export interface FinancialTransaction {
  id: string;
  date: string; // YYYY-MM-DD
  type: 'income' | 'expense';
  category: IncomeCategory | ExpenseCategory;
  description: string;
  amount: number; // ETB
  paymentMethod: PaymentMethod;
  referenceNo: string;
  status: ApprovalStatus;
  recordedBy: string;
  approvedBy?: string;
  createdAt: string;
}

export type AuditAction = 'CREATE' | 'UPDATE' | 'DELETE' | 'APPROVE' | 'REJECT' | 'PAYROLL_RUN' | 'BACKUP_RESTORE';

export interface AuditLogEntry {
  id: string;
  timestamp: string; // ISO string
  userName: string;
  userRole: UserRole;
  module: 'Inventory' | 'Payroll' | 'Loans' | 'Finance' | 'Workflow' | 'System';
  action: AuditAction;
  summary: string;
}

export interface HotelDatabase {
  catalogHydrated?: boolean;
  users: SystemUser[];
  inventory: InventoryItem[];
  movements: StockMovement[];
  requisitions: StockRequisition[];
  employees: Employee[];
  loans: StaffLoan[];
  payrollRuns: PayrollRun[];
  transactions: FinancialTransaction[];
  auditLogs: AuditLogEntry[];
}

export type AppModule = 'dashboard' | 'inventory' | 'payroll' | 'finance' | 'audit';
