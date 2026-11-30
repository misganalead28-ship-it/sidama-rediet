import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  FileText,
  Printer,
  UserPlus,
  Users,
} from 'lucide-react';
import { useHotel } from '../../context/HotelContext';
import {
  Employee,
  LoanType,
  PayrollAdjustment,
  PayrollLine,
} from '../../types/hotel';
import {
  formatDisplayDate,
  formatETB,
  formatMonthLabel,
  getTodayISO,
} from '../../utils/ethiopianCalendar';
import { exportToCSV, triggerA4Print } from '../../utils/exportUtils';
import { computePayrollLine } from '../../utils/payrollTax';
import { PrintHeader } from '../common/PrintHeader';
import { TableExportBar } from '../common/TableExportBar';

type PayrollTab = 'process' | 'loans' | 'directory' | 'history';

export const PayrollModule: React.FC = () => {
  const {
    db,
    t,
    language,
    calendarMode,
    quickActionModal,
    setQuickActionModal,
    addEmployee,
    updateEmployeeStatus,
    addStaffLoan,
    recordLoanRepayment,
    finalizePayrollRun,
  } = useHotel();

  const [activeTab, setActiveTab] = useState<PayrollTab>('process');
  const [monthKey, setMonthKey] = useState(getTodayISO().slice(0, 7));
  const [globalPensionEnabled, setGlobalPensionEnabled] = useState(true);
  const [adjustments, setAdjustments] = useState<Record<string, PayrollAdjustment>>({});
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  // Modals
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [showAddLoan, setShowAddLoan] = useState(false);
  const [selectedPayslip, setSelectedPayslip] = useState<{
    line: PayrollLine;
    monthLabel: string;
  } | null>(null);

  useEffect(() => {
    if (quickActionModal === 'loan') {
      setActiveTab('loans');
      setShowAddLoan(true);
      setQuickActionModal(null);
    }
  }, [quickActionModal, setQuickActionModal]);

  // Add Staff Form
  const [empCode, setEmpCode] = useState('');
  const [empName, setEmpName] = useState('');
  const [empAmName, setEmpAmName] = useState('');
  const [empRole, setEmpRole] = useState('');
  const [empDept, setEmpDept] = useState<Employee['department']>('Bar & Restaurant');
  const [empBasic, setEmpBasic] = useState('');
  const [empTrans, setEmpTrans] = useState('600');
  const [empPos, setEmpPos] = useState('0');
  const [empBank, setEmpBank] = useState('');
  const [empHire, setEmpHire] = useState(getTodayISO());

  // Add Loan Form
  const [loanEmpId, setLoanEmpId] = useState(db.employees[0]?.id ?? '');
  const [loanType, setLoanType] = useState<LoanType>('Salary Advance');
  const [loanAmount, setLoanAmount] = useState('');
  const [loanInstallment, setLoanInstallment] = useState('');
  const [loanDate, setLoanDate] = useState(getTodayISO());
  const [loanReason, setLoanReason] = useState('');

  useEffect(() => {
    const firstEmpId = db.employees[0]?.id ?? '';
    if (!loanEmpId || !db.employees.some((e) => e.id === loanEmpId)) {
      setLoanEmpId(firstEmpId);
    }
  }, [db.employees, loanEmpId]);

  const activeEmployees = useMemo(
    () => db.employees.filter((e) => e.status === 'Active'),
    [db.employees]
  );

  const payrollPreviewLines = useMemo(() => {
    return activeEmployees.map((emp) =>
      computePayrollLine(emp, db.loans, adjustments[emp.id], globalPensionEnabled)
    );
  }, [activeEmployees, db.loans, adjustments, globalPensionEnabled]);

  const payrollTotals = useMemo(() => {
    return payrollPreviewLines.reduce(
      (acc, l) => ({
        basic: acc.basic + l.basicSalary,
        allowances: acc.allowances + l.allowances,
        overtime: acc.overtime + l.overtimeBonus,
        gross: acc.gross + l.grossSalary,
        tax: acc.tax + l.incomeTax,
        empPension: acc.empPension + l.employeePension,
        emprPension: acc.emprPension + l.employerPension,
        loan: acc.loan + l.loanDeduction,
        penalty: acc.penalty + l.penaltiesAbsences,
        netPay: acc.netPay + l.netPay,
      }),
      {
        basic: 0,
        allowances: 0,
        overtime: 0,
        gross: 0,
        tax: 0,
        empPension: 0,
        emprPension: 0,
        loan: 0,
        penalty: 0,
        netPay: 0,
      }
    );
  }, [payrollPreviewLines]);

  const updateAdjustment = (
    employeeId: string,
    field: 'overtimeBonus' | 'penaltiesAbsences',
    val: number
  ) => {
    setAdjustments((prev) => {
      const curr = prev[employeeId] ?? {
        employeeId,
        overtimeBonus: 0,
        penaltiesAbsences: 0,
        includePension: true,
      };
      return {
        ...prev,
        [employeeId]: { ...curr, [field]: Math.max(0, val) },
      };
    });
  };

  const handleFinalizePayroll = () => {
    const run = finalizePayrollRun({
      monthKey,
      adjustments,
      globalPensionEnabled,
    });
    setAdjustments({});
    setBannerMessage(
      `Payroll for ${run.monthKey} finalized. Net Pay: ${formatETB(run.totalNetPay)}. Loan deductions of ${formatETB(run.totalLoanDeductions)} applied automatically.`
    );
  };

  const handleAddStaffSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!empName.trim() || !empBasic) return;
    addEmployee({
      employeeCode: empCode.trim() || `SRH-0${db.employees.length + 1}`,
      name: empName.trim(),
      amharicName: empAmName.trim() || empName.trim(),
      roleTitle: empRole.trim() || 'Hotel Staff',
      department: empDept,
      basicSalary: Number(empBasic) || 0,
      transportAllowance: Number(empTrans) || 0,
      positionAllowance: Number(empPos) || 0,
      bankOrTelebirr: empBank.trim() || 'Cash / Pending Telebirr',
      hireDate: empHire,
      status: 'Active',
    });
    setShowAddStaff(false);
    setEmpCode('');
    setEmpName('');
    setEmpAmName('');
    setEmpRole('');
    setEmpBasic('');
    setEmpBank('');
  };

  const handleAddLoanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const principal = Number(loanAmount);
    const installment =
      loanType === 'Salary Advance' ? principal : Number(loanInstallment) || principal;
    if (!loanEmpId || principal <= 0) return;
    addStaffLoan({
      employeeId: loanEmpId,
      type: loanType,
      principalAmount: principal,
      monthlyInstallment: installment,
      issuedDate: loanDate,
      reason: loanReason.trim() || `${loanType} disbursement`,
    });
    setShowAddLoan(false);
    setLoanAmount('');
    setLoanInstallment('');
    setLoanReason('');
  };

  const handleExportCsv = () => {
    if (activeTab === 'process') {
      exportToCSV(
        `sidama-rediet-payroll-${monthKey}`,
        [
          'Code',
          'Employee Name',
          'Department',
          'Basic Salary',
          'Allowances',
          'Overtime/Bonus',
          'Gross Salary',
          'Income Tax',
          'Employee Pension (7%)',
          'Employer Pension (11%)',
          'Loan/Advance Deduction',
          'Penalties',
          'Net Pay (ETB)',
          'Bank/Telebirr',
        ],
        payrollPreviewLines.map((l) => [
          l.employeeCode,
          l.employeeName,
          l.department,
          l.basicSalary,
          l.allowances,
          l.overtimeBonus,
          l.grossSalary,
          l.incomeTax,
          l.employeePension,
          l.employerPension,
          l.loanDeduction,
          l.penaltiesAbsences,
          l.netPay,
          l.bankOrTelebirr,
        ])
      );
    } else if (activeTab === 'loans') {
      exportToCSV(
        'sidama-rediet-staff-loans',
        ['Employee', 'Type', 'Issued Date', 'Principal (ETB)', 'Monthly Installment', 'Remaining Balance', 'Installments Paid', 'Status', 'Reason'],
        db.loans.map((l) => [
          l.employeeName,
          l.type,
          l.issuedDate,
          l.principalAmount,
          l.monthlyInstallment,
          l.remainingBalance,
          l.installmentsPaid,
          l.status,
          l.reason,
        ])
      );
    } else if (activeTab === 'directory') {
      exportToCSV(
        'sidama-rediet-staff-directory',
        ['Code', 'Name', 'Amharic Name', 'Role', 'Department', 'Basic Salary', 'Transport Allowance', 'Position Allowance', 'Bank/Telebirr', 'Hire Date', 'Status'],
        db.employees.map((e) => [
          e.employeeCode,
          e.name,
          e.amharicName,
          e.roleTitle,
          e.department,
          e.basicSalary,
          e.transportAllowance,
          e.positionAllowance,
          e.bankOrTelebirr,
          e.hireDate,
          e.status,
        ])
      );
    }
  };

  return (
    <div className="space-y-6">
      <PrintHeader
        reportTitle="Master Monthly Payroll & Staff Ledger"
        reportSubtitle={`Period: ${formatMonthLabel(monthKey, calendarMode, language)} · Total Net Pay: ${formatETB(payrollTotals.netPay)}`}
      />

      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {t.payroll.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">{t.payroll.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddLoan(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <CreditCard className="w-3.5 h-3.5 text-slate-500" />
            <span>{t.payroll.btnAddLoan}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddStaff(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5 text-slate-500" />
            <span>{t.payroll.btnAddStaff}</span>
          </button>
          {activeTab === 'process' && (
            <button
              type="button"
              onClick={handleFinalizePayroll}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-white" />
              <span>{t.payroll.btnFinalizePayroll}</span>
            </button>
          )}
        </div>
      </div>

      {bannerMessage && (
        <div className="bg-red-50 border border-red-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] px-4 py-3 flex items-center justify-between gap-4 text-sm text-red-900 no-print">
          <span>{bannerMessage}</span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-4">
          <div className="text-xs font-medium text-slate-500">Total Gross Payroll</div>
          <div className="mt-1.5 text-lg font-bold text-slate-900 font-mono tabular-nums">
            {formatETB(payrollTotals.gross)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-4">
          <div className="text-xs font-medium text-slate-500">Income Tax Withheld</div>
          <div className="mt-1.5 text-lg font-bold text-slate-900 font-mono tabular-nums">
            {formatETB(payrollTotals.tax)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-4">
          <div className="text-xs font-medium text-slate-500">Pension (7% + 11%)</div>
          <div className="mt-1.5 text-lg font-bold text-slate-900 font-mono tabular-nums">
            {formatETB(payrollTotals.empPension + payrollTotals.emprPension)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-4">
          <div className="text-xs font-medium text-slate-500">Loan/Advance Recovery</div>
          <div className="mt-1.5 text-lg font-bold text-amber-700 font-mono tabular-nums">
            {formatETB(payrollTotals.loan)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-4 col-span-2 lg:col-span-1">
          <div className="text-xs font-medium text-slate-500">Total Net Payable</div>
          <div className="mt-1.5 text-lg font-bold text-emerald-800 font-mono tabular-nums">
            {formatETB(payrollTotals.netPay)}
          </div>
        </div>
      </div>

      {/* Main Tabbed Container */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md self-start">
            {(
              [
                { id: 'process', label: t.payroll.tabProcess },
                { id: 'loans', label: t.payroll.tabLoans },
                { id: 'directory', label: t.payroll.tabDirectory },
                { id: 'history', label: t.payroll.tabHistory },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {activeTab === 'process' && (
              <>
                <input
                  type="month"
                  value={monthKey}
                  onChange={(e) => setMonthKey(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                />
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={globalPensionEnabled}
                    onChange={(e) => setGlobalPensionEnabled(e.target.checked)}
                    className="rounded border-neutral-300 text-red-700 focus:ring-red-600"
                  />
                  <span>{t.payroll.pensionToggle}</span>
                </label>
              </>
            )}
            <TableExportBar onExportCsv={handleExportCsv} />
          </div>
        </div>

        {/* Tab 1: Monthly Payroll Sheet */}
        {activeTab === 'process' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-3">Staff</th>
                  <th className="py-3 px-3 text-right">Basic</th>
                  <th className="py-3 px-3 text-right">Allowances</th>
                  <th className="py-3 px-3 text-right no-print">Overtime/Bonus</th>
                  <th className="py-3 px-3 text-right">Gross</th>
                  <th className="py-3 px-3 text-right">Income Tax</th>
                  <th className="py-3 px-3 text-right">Pension (7%)</th>
                  <th className="py-3 px-3 text-right">Loan Ded.</th>
                  <th className="py-3 px-3 text-right no-print">Penalties</th>
                  <th className="py-3 px-3 text-right">Net Pay (ETB)</th>
                  <th className="py-3 px-3 text-right no-print">Payslip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {payrollPreviewLines.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-10 text-center text-slate-500 text-sm">
                      {t.common.noData}
                    </td>
                  </tr>
                ) : (
                  payrollPreviewLines.map((line) => {
                    const adj = adjustments[line.employeeId];
                    return (
                      <tr key={line.employeeId} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{line.employeeName}</div>
                          <div className="text-[11px] text-slate-500">
                            {line.employeeCode} · {line.department}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {line.basicSalary.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {line.allowances.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right no-print">
                          <input
                            type="number"
                            min="0"
                            step="50"
                            value={adj?.overtimeBonus ?? 0}
                            onChange={(e) =>
                              updateAdjustment(
                                line.employeeId,
                                'overtimeBonus',
                                Number(e.target.value)
                              )
                            }
                            className="w-20 px-2 py-1 text-right font-mono tabular-nums border border-slate-200 rounded bg-white"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                          {line.grossSalary.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-700 whitespace-nowrap">
                          {line.incomeTax.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {line.employeePension.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-amber-700 whitespace-nowrap">
                          {line.loanDeduction > 0 ? `-${line.loanDeduction.toLocaleString()}` : '0'}
                        </td>
                        <td className="py-2.5 px-3 text-right no-print">
                          <input
                            type="number"
                            min="0"
                            step="50"
                            value={adj?.penaltiesAbsences ?? 0}
                            onChange={(e) =>
                              updateAdjustment(
                                line.employeeId,
                                'penaltiesAbsences',
                                Number(e.target.value)
                              )
                            }
                            className="w-20 px-2 py-1 text-right font-mono tabular-nums border border-slate-200 rounded bg-white"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-900 whitespace-nowrap">
                          {formatETB(line.netPay)}
                        </td>
                        <td className="py-2.5 px-3 text-right no-print">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedPayslip({
                                line,
                                monthLabel: formatMonthLabel(monthKey, calendarMode, language),
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-red-800 bg-red-50 border border-red-200 rounded hover:bg-red-100 cursor-pointer"
                          >
                            <FileText className="w-3 h-3 text-red-700" />
                            <span>{t.payroll.viewPayslip}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold text-xs text-slate-900">
                  <td className="py-3 px-3">TOTAL ({payrollPreviewLines.length} Staff)</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {payrollTotals.basic.toLocaleString()}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {payrollTotals.allowances.toLocaleString()}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums no-print">
                    {payrollTotals.overtime.toLocaleString()}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {payrollTotals.gross.toLocaleString()}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-700">
                    {payrollTotals.tax.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {payrollTotals.empPension.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-700">
                    {payrollTotals.loan.toLocaleString()}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums no-print">
                    {payrollTotals.penalty.toLocaleString()}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-900">
                    {formatETB(payrollTotals.netPay)}
                  </td>
                  <td className="py-3 px-3 no-print" />
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {/* Tab 2: Loans & Salary Advances */}
        {activeTab === 'loans' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Issued Date</th>
                  <th className="py-3 px-4 text-right">Principal (ETB)</th>
                  <th className="py-3 px-4 text-right">Monthly Installment</th>
                  <th className="py-3 px-4 text-right">Remaining Balance</th>
                  <th className="py-3 px-4">Installments</th>
                  <th className="py-3 px-4">{t.common.status}</th>
                  <th className="py-3 px-4 text-right no-print">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {db.loans.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-500">
                      {t.common.noData}
                    </td>
                  </tr>
                ) : (
                  db.loans.map((loan) => (
                    <tr key={loan.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{loan.employeeName}</div>
                        <div className="text-xs text-slate-500">{loan.reason}</div>
                      </td>
                      <td className="py-2.5 px-4 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {loan.type}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDisplayDate(loan.issuedDate, calendarMode, language)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700">
                        {formatETB(loan.principalAmount)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700">
                        {formatETB(loan.monthlyInstallment)} / mo
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatETB(loan.remainingBalance)}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 tabular-nums">
                        {loan.installmentsPaid} paid
                      </td>
                      <td className="py-2.5 px-4 text-xs font-semibold whitespace-nowrap">
                        {loan.status === 'Active' ? (
                          <span className="text-amber-700">Active</span>
                        ) : (
                          <span className="text-emerald-700">Paid Off</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right no-print">
                        {loan.status === 'Active' && (
                          <button
                            type="button"
                            onClick={() => recordLoanRepayment(loan.id, loan.monthlyInstallment)}
                            className="px-2.5 py-1 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded hover:bg-red-100 cursor-pointer whitespace-nowrap"
                          >
                            Record Installment
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 3: Staff Directory */}
        {activeTab === 'directory' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Role & Department</th>
                  <th className="py-3 px-4 text-right">Basic Salary</th>
                  <th className="py-3 px-4 text-right">Allowances</th>
                  <th className="py-3 px-4">Bank / Telebirr</th>
                  <th className="py-3 px-4">Hire Date</th>
                  <th className="py-3 px-4">{t.common.status}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {db.employees.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-500">
                      {t.common.noData}
                    </td>
                  </tr>
                ) : (
                  db.employees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-500">
                        {emp.employeeCode}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{emp.name}</div>
                        <div className="text-xs text-slate-500">{emp.amharicName}</div>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-700">
                        <div className="font-medium">{emp.roleTitle}</div>
                        <div className="text-slate-500">{emp.department}</div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                        {formatETB(emp.basicSalary)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700">
                        {formatETB(emp.transportAllowance + emp.positionAllowance)}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 font-mono">
                        {emp.bankOrTelebirr}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDisplayDate(emp.hireDate, calendarMode, language)}
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        <select
                          value={emp.status}
                          onChange={(e) =>
                            updateEmployeeStatus(emp.id, e.target.value as Employee['status'])
                          }
                          className="px-2 py-1 text-xs border border-slate-200 rounded bg-white cursor-pointer"
                        >
                          <option value="Active">Active</option>
                          <option value="On Leave">On Leave</option>
                          <option value="Terminated">Terminated</option>
                        </select>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 4: Past Payroll Runs */}
        {activeTab === 'history' && (
          <div className="divide-y divide-slate-200">
            {db.payrollRuns.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                {t.common.noData}
              </div>
            ) : (
              db.payrollRuns.map((run) => (
                <div key={run.id} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      Payroll Period: {formatMonthLabel(run.monthKey, calendarMode, language)}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      Processed {formatDisplayDate(run.processedDate, calendarMode, language)} by {run.processedBy} · {run.lines.length} Employees
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-6 text-xs font-mono tabular-nums">
                    <div>
                      <span className="text-slate-500 block">Gross</span>
                      <span className="font-semibold text-slate-900">{formatETB(run.totalGross)}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Tax + Pension</span>
                      <span className="font-semibold text-slate-900">
                        {formatETB(run.totalTax + run.totalEmployeePension)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Net Paid</span>
                      <span className="font-bold text-teal-700">{formatETB(run.totalNetPay)}</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Modal: Printable Individual Payslip (የደሞዝ ስሊፕ) */}
      {selectedPayslip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] shadow-xl max-w-2xl w-full p-6 print-container">
            <div className="border-b-2 border-slate-900 pb-4 mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  SIDAMA REDIET HOTEL · ሲዳማ ረድኤት ሆቴል
                </h2>
                <p className="text-xs text-slate-600">
                  Aleta Wondo, Sidama Region (አለታ ወንዶ) · Employee Monthly Payslip (የደሞዝ ስሊፕ)
                </p>
              </div>
              <div className="text-right text-xs text-slate-600 tabular-nums">
                <div className="font-semibold text-slate-900">{selectedPayslip.monthLabel}</div>
                <div>Code: {selectedPayslip.line.employeeCode}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs mb-5 bg-slate-50 p-3 rounded border border-slate-200">
              <div>
                <div className="text-slate-500">Employee Name</div>
                <div className="font-semibold text-slate-900">
                  {selectedPayslip.line.employeeName} ({selectedPayslip.line.amharicName})
                </div>
              </div>
              <div>
                <div className="text-slate-500">Department & Role</div>
                <div className="font-semibold text-slate-900">
                  {selectedPayslip.line.department} · {selectedPayslip.line.roleTitle}
                </div>
              </div>
              <div className="col-span-2">
                <div className="text-slate-500">Payment Account / Telebirr</div>
                <div className="font-mono text-slate-800">{selectedPayslip.line.bankOrTelebirr}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
              <div>
                <h4 className="font-bold text-slate-800 uppercase tracking-wider border-b border-slate-200 pb-1.5 mb-2">
                  Earnings (ገቢ)
                </h4>
                <div className="space-y-1.5 font-mono tabular-nums">
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-600">Basic Salary</span>
                    <span>{formatETB(selectedPayslip.line.basicSalary)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-600">Transport & Position Allow.</span>
                    <span>{formatETB(selectedPayslip.line.allowances)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-600">Overtime / Bonus</span>
                    <span>{formatETB(selectedPayslip.line.overtimeBonus)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-1.5 mt-2">
                    <span className="font-sans">Gross Salary</span>
                    <span>{formatETB(selectedPayslip.line.grossSalary)}</span>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 uppercase tracking-wider border-b border-slate-200 pb-1.5 mb-2">
                  Deductions (ተቀናሽ)
                </h4>
                <div className="space-y-1.5 font-mono tabular-nums">
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-600">Ethiopian Income Tax</span>
                    <span className="text-rose-700">{formatETB(selectedPayslip.line.incomeTax)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-600">Employee Pension (7%)</span>
                    <span>{formatETB(selectedPayslip.line.employeePension)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-600">Loan / Advance Installment</span>
                    <span className="text-amber-700">
                      {formatETB(selectedPayslip.line.loanDeduction)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-600">Penalties / Absences</span>
                    <span>{formatETB(selectedPayslip.line.penaltiesAbsences)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-1.5 mt-2">
                    <span className="font-sans">Total Deductions</span>
                    <span>{formatETB(selectedPayslip.line.totalDeductions)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 p-4 bg-red-50 border border-red-200 rounded-md flex items-center justify-between text-red-950">
              <div>
                <div className="text-xs font-semibold text-red-800 uppercase">
                  Net Pay (የተጣራ ደሞዝ)
                </div>
                <div className="text-[11px] text-red-700 mt-0.5 tabular-nums">
                  Employer 11% Pension Contribution: {formatETB(selectedPayslip.line.employerPension)} · Remaining Loan Balance after payroll: {formatETB(selectedPayslip.line.remainingLoanAfter)}
                </div>
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-red-800">
                {formatETB(selectedPayslip.line.netPay)}
              </div>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-200 grid grid-cols-2 gap-8 text-xs text-slate-600">
              <div>Prepared By Signature: _______________________</div>
              <div>Employee Signature: _______________________</div>
            </div>

            <div className="mt-6 flex justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => setSelectedPayslip(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={triggerA4Print}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-white" />
                <span>Print / Save PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add Employee */}
      {showAddStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] shadow-xl max-w-lg w-full p-6">
            <div className="flex items-center gap-2 mb-4">
              <Users className="w-5 h-5 text-red-700" />
              <h3 className="text-lg font-bold text-slate-900">{t.payroll.btnAddStaff}</h3>
            </div>
            <form onSubmit={handleAddStaffSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Full Name (English)</label>
                  <input
                    type="text"
                    required
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                    placeholder="e.g. Abebe Bikila"
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Name (Amharic)</label>
                  <input
                    type="text"
                    value={empAmName}
                    onChange={(e) => setEmpAmName(e.target.value)}
                    placeholder="e.g. አበበ ቢቂላ"
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Staff Code</label>
                  <input
                    type="text"
                    value={empCode}
                    onChange={(e) => setEmpCode(e.target.value)}
                    placeholder="SRH-009"
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Department</label>
                  <select
                    value={empDept}
                    onChange={(e) => setEmpDept(e.target.value as Employee['department'])}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  >
                    <option value="Management">Management</option>
                    <option value="Kitchen">Kitchen</option>
                    <option value="Bar & Restaurant">Bar & Restaurant</option>
                    <option value="Finance & Store">Finance & Store</option>
                    <option value="Cleaning & Facility">Cleaning & Facility</option>
                    <option value="Security">Security</option>
                    <option value="IT & Admin">IT & Admin</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Hire Date</label>
                  <input
                    type="date"
                    value={empHire}
                    onChange={(e) => setEmpHire(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Job Title</label>
                <input
                  type="text"
                  required
                  value={empRole}
                  onChange={(e) => setEmpRole(e.target.value)}
                  placeholder="e.g. Sous Chef"
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Basic Salary (ETB)</label>
                  <input
                    type="number"
                    required
                    value={empBasic}
                    onChange={(e) => setEmpBasic(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Transport Allow.</label>
                  <input
                    type="number"
                    value={empTrans}
                    onChange={(e) => setEmpTrans(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Position Allow.</label>
                  <input
                    type="number"
                    value={empPos}
                    onChange={(e) => setEmpPos(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Bank Account / Telebirr Info</label>
                <input
                  type="text"
                  value={empBank}
                  onChange={(e) => setEmpBank(e.target.value)}
                  placeholder="CBE 1000... · Telebirr 09..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddStaff(false)}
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

      {/* Modal: Record Staff Loan / Advance */}
      {showAddLoan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-slate-900 mb-4">{t.payroll.btnAddLoan}</h3>
            <form onSubmit={handleAddLoanSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Select Employee</label>
                <select
                  value={loanEmpId}
                  onChange={(e) => setLoanEmpId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  {db.employees.length === 0 ? (
                    <option value="">-- {t.common.noData} --</option>
                  ) : (
                    db.employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name} ({e.employeeCode}) — Basic {formatETB(e.basicSalary, false)}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Type</label>
                  <select
                    value={loanType}
                    onChange={(e) => setLoanType(e.target.value as LoanType)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  >
                    <option value="Salary Advance">Salary Advance (ቅድመ-ደሞዝ)</option>
                    <option value="Loan">Long-Term Loan (ብድር)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Issued Date</label>
                  <input
                    type="date"
                    value={loanDate}
                    onChange={(e) => setLoanDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Principal Amount (ETB)</label>
                  <input
                    type="number"
                    required
                    value={loanAmount}
                    onChange={(e) => setLoanAmount(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Monthly Deduction (ETB)
                  </label>
                  <input
                    type="number"
                    disabled={loanType === 'Salary Advance'}
                    value={loanType === 'Salary Advance' ? loanAmount : loanInstallment}
                    onChange={(e) => setLoanInstallment(e.target.value)}
                    placeholder="Auto installment"
                    className="w-full px-3 py-2 border border-slate-200 rounded-md disabled:bg-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Reason / Purpose</label>
                <input
                  type="text"
                  required
                  value={loanReason}
                  onChange={(e) => setLoanReason(e.target.value)}
                  placeholder="e.g. Medical support / School fee"
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddLoan(false)}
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
