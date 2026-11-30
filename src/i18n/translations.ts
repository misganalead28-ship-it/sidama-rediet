import { Language, UserRole } from '../types/hotel';

export interface TranslationStrings {
  hotelName: string;
  hotelOwner: string;
  hotelLocation: string;
  nav: {
    dashboard: string;
    inventory: string;
    payroll: string;
    finance: string;
    audit: string;
  };
  roles: Record<UserRole, string>;
  calendar: {
    dual: string;
    ethiopian: string;
    gregorian: string;
  };
  common: {
    exportCsv: string;
    printPdf: string;
    save: string;
    cancel: string;
    delete: string;
    approve: string;
    reject: string;
    search: string;
    filter: string;
    actions: string;
    status: string;
    date: string;
    amount: string;
    total: string;
    category: string;
    notes: string;
    recordedBy: string;
    noData: string;
    etb: string;
  };
  dashboard: {
    title: string;
    subtitle: string;
    periodToday: string;
    periodWeek: string;
    periodMonth: string;
    kpiIncome: string;
    kpiExpense: string;
    kpiNetProfit: string;
    kpiPayrollLiability: string;
    kpiLowStock: string;
    quickActions: string;
    recordSale: string;
    addExpense: string;
    issueStock: string;
    staffAdvance: string;
    workflowTitle: string;
    workflowSubtitle: string;
    incomeVsExpense: string;
    expenseBreakdown: string;
    topConsumedItems: string;
    lowStockWatchlist: string;
    pendingApprovals: string;
  };
  inventory: {
    title: string;
    subtitle: string;
    tabLevels: string;
    tabRequisitions: string;
    tabStockIn: string;
    tabStockOut: string;
    tabWastage: string;
    catAll: string;
    catFood: string;
    catBeverage: string;
    catHousekeeping: string;
    catFixed: string;
    valuationWac: string;
    valuationFifo: string;
    totalValuation: string;
    lowStockCount: string;
    btnAddItem: string;
    btnRequestStock: string;
    btnStockIn: string;
    btnStockOut: string;
    btnWastage: string;
  };
  payroll: {
    title: string;
    subtitle: string;
    tabProcess: string;
    tabLoans: string;
    tabDirectory: string;
    tabHistory: string;
    btnAddStaff: string;
    btnAddLoan: string;
    btnFinalizePayroll: string;
    viewPayslip: string;
    pensionToggle: string;
  };
  finance: {
    title: string;
    subtitle: string;
    tabIncome: string;
    tabExpense: string;
    tabPL: string;
    btnRecordSale: string;
    btnAddExpense: string;
    plTitle: string;
  };
  audit: {
    title: string;
    subtitle: string;
    tabItAdmin: string;
    tabLogs: string;
    tabUsers: string;
    tabBackup: string;
  };
}

export const TRANSLATIONS: Record<Language, TranslationStrings> = {
  en: {
    hotelName: 'Sidama Rediet Hotel',
    hotelOwner: 'Kidist Zenebe',
    hotelLocation: 'Aleta Wondo, Sidama Region, Ethiopia',
    nav: {
      dashboard: 'Executive Dashboard',
      inventory: 'Stock & Inventory',
      payroll: 'Staff Management',
      finance: 'Income & Expense',
      audit: 'IT Admin & Audit',
    },
    roles: {
      owner: 'Owner',
      manager: 'Manager',
      finance: 'Finance',
      storekeeper: 'Store Keeper',
      barman: 'Bar Man',
      cashier: 'Cashier',
      itadmin: 'IT Admin',
    },
    calendar: {
      dual: 'Dual (GC + EC)',
      ethiopian: 'Ethiopian (E.C.)',
      gregorian: 'Gregorian (G.C.)',
    },
    common: {
      exportCsv: 'Export CSV',
      printPdf: 'Print / PDF',
      save: 'Save Record',
      cancel: 'Cancel',
      delete: 'Delete',
      approve: 'Approve',
      reject: 'Reject',
      search: 'Search...',
      filter: 'Filter',
      actions: 'Actions',
      status: 'Status',
      date: 'Date',
      amount: 'Amount (ETB)',
      total: 'Total',
      category: 'Category',
      notes: 'Notes',
      recordedBy: 'Recorded By',
      noData: 'No matching records found.',
      etb: 'ETB',
    },
    dashboard: {
      title: 'Executive Dashboard',
      subtitle: 'Real-time financial performance, category stock valuation, and connected operations workflow',
      periodToday: 'Today',
      periodWeek: 'This Week',
      periodMonth: 'This Month',
      kpiIncome: 'Total Income',
      kpiExpense: 'Total Expenses',
      kpiNetProfit: 'Net Profit / Loss',
      kpiPayrollLiability: 'Monthly Payroll Liability',
      kpiLowStock: 'Low-Stock Alerts',
      quickActions: 'Quick Actions',
      recordSale: 'Record Sale',
      addExpense: 'Add Expense',
      issueStock: 'Issue Stock',
      staffAdvance: 'Staff Advance / Loan',
      workflowTitle: 'Connected Department Workflow',
      workflowSubtitle: 'End-to-end coordination across Bar Man, Store Keeper, Finance, Manager, and Owner',
      incomeVsExpense: 'Monthly Income vs. Expense Trend',
      expenseBreakdown: 'Expense Breakdown by Category',
      topConsumedItems: 'Top Consumed Inventory Items',
      lowStockWatchlist: 'Low-Stock & Reorder Watchlist',
      pendingApprovals: 'Pending Expense Approvals',
    },
    inventory: {
      title: 'Hotel Stock & Inventory',
      subtitle: 'Category valuation (ETB), Requisitions, Stock-In, Department Issuance & Wastage',
      tabLevels: 'Stock Levels & Category Value',
      tabRequisitions: 'Stock Requisitions (የእቃ መጠየቂያ)',
      tabStockIn: 'Stock-In (ግዢ/ገቢ)',
      tabStockOut: 'Stock-Out / Issuance (ወጪ)',
      tabWastage: 'Wastage & Spoilage (ብክነት)',
      catAll: 'All Categories',
      catFood: 'Food & Kitchen (ምግብ ነክ)',
      catBeverage: 'Beverages & Bar (መጠጦች)',
      catHousekeeping: 'Consumables & Cleaning (አላቂ እቃዎች)',
      catFixed: 'Fixed Assets (ቋሚ ንብረቶች)',
      valuationWac: 'Weighted Avg (WAC)',
      valuationFifo: 'FIFO Valuation',
      totalValuation: 'Total Inventory Value',
      lowStockCount: 'Items Below Threshold',
      btnAddItem: 'New Inventory Item',
      btnRequestStock: 'Request Stock (Bar/Dept)',
      btnStockIn: 'Record Stock-In',
      btnStockOut: 'Issue Stock',
      btnWastage: 'Log Wastage',
    },
    payroll: {
      title: 'Staff Management',
      subtitle: 'Staff directory, Ethiopian payroll tax & pension automation, loans, and printable payslips',
      tabProcess: 'Monthly Payroll Sheet',
      tabLoans: 'Loans & Advances (ብድር)',
      tabDirectory: 'Staff Directory',
      tabHistory: 'Past Payroll Runs',
      btnAddStaff: 'Add Employee',
      btnAddLoan: 'Record Loan / Advance',
      btnFinalizePayroll: 'Finalize & Post Payroll',
      viewPayslip: 'Payslip',
      pensionToggle: 'Apply 7% / 11% Pension',
    },
    finance: {
      title: 'Income & Expense Ledger',
      subtitle: 'Revenue streams, payment channels, expense approvals, and Profit & Loss Statement',
      tabIncome: 'Income Ledger (ገቢ)',
      tabExpense: 'Expense Ledger (ወጪ)',
      tabPL: 'Profit & Loss (P&L)',
      btnRecordSale: 'Record Sale / Income',
      btnAddExpense: 'Add Expense',
      plTitle: 'Profit & Loss Statement',
    },
    audit: {
      title: 'IT Admin & System Audit',
      subtitle: 'Pre-launch test data cleanup, RBAC role governance, audit trail, and JSON backup',
      tabItAdmin: 'IT Admin (Test Cleanup)',
      tabLogs: 'Audit Trail',
      tabUsers: 'User & Role Access',
      tabBackup: 'Backup & Restore',
    },
  },
  am: {
    hotelName: 'ሲዳማ ረድኤት ሆቴል',
    hotelOwner: 'ቅድስት ዘነበ',
    hotelLocation: 'አለታ ወንዶ፣ ሲዳማ ክልል፣ ኢትዮጵያ',
    nav: {
      dashboard: 'ዋና ዳሽቦርድ',
      inventory: 'የንብረትና እቃ አስተዳደር',
      payroll: 'የሰራተኛ አስተዳደር',
      finance: 'የገቢ እና ወጪ መዝገብ',
      audit: 'IT Admin እና ኦዲት',
    },
    roles: {
      owner: 'ባለቤት (Owner)',
      manager: 'ሥራ አስኪያጅ (Manager)',
      finance: 'ፋይናንስ (Finance)',
      storekeeper: 'የግምጃ ቤት ኃላፊ (Store Keeper)',
      barman: 'ባር ማን (Bar Man)',
      cashier: 'ገንዘብ ተቀባይ (Cashier)',
      itadmin: 'የIT አስተዳዳሪ (IT Admin)',
    },
    calendar: {
      dual: 'ሁለቱም (ፈረንጅ + ኢትዮ)',
      ethiopian: 'የኢትዮጵያ ቀን (ዓ.ም)',
      gregorian: 'ፈረንጅ (G.C.)',
    },
    common: {
      exportCsv: 'CSV አውርድ',
      printPdf: 'አትም / PDF',
      save: 'መዝግብ',
      cancel: 'ተው',
      delete: 'ሰርዝ',
      approve: 'አጽድቅ',
      reject: 'ውድቅ አድርግ',
      search: 'ፈልግ...',
      filter: 'አጣራ',
      actions: 'ድርጊቶች',
      status: 'ሁኔታ',
      date: 'ቀን',
      amount: 'መጠን (ብር)',
      total: 'ጠቅላላ ድምር',
      category: 'ምድብ',
      notes: 'ማስታወሻ',
      recordedBy: 'መዝጋቢ',
      noData: 'ምንም መረጃ አልተገኘም።',
      etb: 'ብር',
    },
    dashboard: {
      title: 'ዋና የሥራ አመራር ዳሽቦርድ',
      subtitle: 'የሆቴሉ የፋይናንስ እንቅስቃሴ፣ የእቃዎች ዋጋ በምድብ እና የክፍሎች የስራ ትስስር',
      periodToday: 'ዛሬ',
      periodWeek: 'ይህ ሳምንት',
      periodMonth: 'ይህ ወር',
      kpiIncome: 'ጠቅላላ ገቢ',
      kpiExpense: 'ጠቅላላ ወጪ',
      kpiNetProfit: 'የተጣራ ትርፍ / ኪሳራ',
      kpiPayrollLiability: 'የወሩ የደሞዝ ግዴታ',
      kpiLowStock: 'ዝቅተኛ ክምችት ማስጠንቀቂያ',
      quickActions: 'ፈጣን ተግባራት',
      recordSale: 'ሽያጭ መዝግብ',
      addExpense: 'ወጪ መዝግብ',
      issueStock: 'እቃ ወጪ አድርግ',
      staffAdvance: 'የሰራተኛ ብድር / ቅድመ-ደሞዝ',
      workflowTitle: 'የክፍሎች የስራ ትስስር (Operations Workflow)',
      workflowSubtitle: 'የባር ማን፣ የስቶር ኪፐር፣ የፋይናንስ፣ የማናጀር እና የባለቤት የተቀናጀ የስራ ፍሰት',
      incomeVsExpense: 'የወርሃዊ ገቢ እና ወጪ ንጽጽር',
      expenseBreakdown: 'የወጪ ክፍፍል በምድብ',
      topConsumedItems: 'በብዛት የወጡ የክምችት እቃዎች',
      lowStockWatchlist: 'አስቸኳይ መግዛት ያለባቸው እቃዎች',
      pendingApprovals: 'ማጽደቂያ የሚጠብቁ ወጪዎች',
    },
    inventory: {
      title: 'የሆቴል እቃ እና ክምችት አስተዳደር',
      subtitle: 'የእቃዎች ጠቅላላ ዋጋ በየምድቡ፣ የእቃ መጠየቂያ፣ ግዢ/ገቢ፣ ወጪ እና ብክነት',
      tabLevels: 'የክምችት መጠን እና ዋጋ በምድብ',
      tabRequisitions: 'የእቃ መጠየቂያ (Requisitions)',
      tabStockIn: 'ግዢ / ገቢ (Stock-In)',
      tabStockOut: 'ወጪ / ስርጭት (Stock-Out)',
      tabWastage: 'ብክነት እና ብልሽት',
      catAll: 'ሁሉም ምድቦች',
      catFood: 'ምግብ ነክ እና ወጥ ቤት',
      catBeverage: 'መጠጦች እና ባር',
      catHousekeeping: 'አላቂ እና የጽዳት እቃዎች',
      catFixed: 'ቋሚ ንብረቶች',
      valuationWac: 'አማካይ ዋጋ (WAC)',
      valuationFifo: 'FIFO ግምት',
      totalValuation: 'ጠቅላላ የክምችት ዋጋ',
      lowStockCount: 'ከገደብ በታች የሆኑ እቃዎች',
      btnAddItem: 'አዲስ እቃ መዝግብ',
      btnRequestStock: 'እቃ ጠይቅ (ባር / ክፍል)',
      btnStockIn: 'ገቢ / ግዢ መዝግብ',
      btnStockOut: 'እቃ ወጪ አድርግ',
      btnWastage: 'ብክነት መዝግብ',
    },
    payroll: {
      title: 'የሰራተኛ አስተዳደር',
      subtitle: 'የሰራተኞች መዝገብ፣ የኢትዮጵያ የገቢ ግብር እና ጡረታ ስሌት፣ ብድር እና የደሞዝ ስሊፕ',
      tabProcess: 'ወርሃዊ የደሞዝ ዝርዝር',
      tabLoans: 'ብድር እና ቅድመ-ደሞዝ',
      tabDirectory: 'የሰራተኞች መዝገብ',
      tabHistory: 'ያለፉ የደሞዝ ክፍያዎች',
      btnAddStaff: 'ሰራተኛ ጨምር',
      btnAddLoan: 'ብድር / ቅድመ-ደሞዝ መዝግብ',
      btnFinalizePayroll: 'የወሩን ደሞዝ አጽድቅ',
      viewPayslip: 'የደሞዝ ስሊፕ',
      pensionToggle: '7% / 11% ጡረታ አስላ',
    },
    finance: {
      title: 'የገቢ እና ወጪ መዝገብ',
      subtitle: 'የሽያጭ ምንጮች፣ የክፍያ ዘዴዎች፣ የወጪ ማጽደቂያ እና የትርፍና ኪሳራ መግለጫ',
      tabIncome: 'የገቢ መዝገብ (ገቢ)',
      tabExpense: 'የወጪ መዝገብ (ወጪ)',
      tabPL: 'ትርፍ እና ኪሳራ (P&L)',
      btnRecordSale: 'ገቢ / ሽያጭ መዝግብ',
      btnAddExpense: 'ወጪ መዝግብ',
      plTitle: 'የትርፍ እና ኪሳራ መግለጫ',
    },
    audit: {
      title: 'የIT Admin እና የኦዲት መቆጣጠሪያ',
      subtitle: 'ወደ ተግባር ከመግባቱ በፊት የሙከራ መረጃዎችን ማጥፊያ፣ የተጠቃሚ ፈቃድ እና የመረጃ መጠባበቂያ',
      tabItAdmin: 'IT Admin (የሙከራ መረጃ ማጽጃ)',
      tabLogs: 'የኦዲት ታሪክ',
      tabUsers: 'ተጠቃሚዎች እና ሚናዎች',
      tabBackup: 'መጠባበቂያ (Backup)',
    },
  },
};
