import { Language, UserRole } from '../types/hotel';

export interface TranslationStrings {
  hotelName: string;
  hotelOwner: string;
  hotelLocation: string;
  nav: {
    dashboard: string;
    owner_manager: string;
    cashier: string;
    store: string;
    bar: string;
    kitchen: string;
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
    kpiIncome: string;
    kpiExpense: string;
    kpiNetProfit: string;
    kpiLowStock: string;
    lowStockWatchlist: string;
    openLowStock: string;
  };
}

export const TRANSLATIONS: Record<Language, TranslationStrings> = {
  en: {
    hotelName: 'Sidama Rediet Hotel',
    hotelOwner: 'Kidist Zenebe',
    hotelLocation: 'Aleta Wondo, Sidama Region, Ethiopia',
    nav: {
      dashboard: 'Dashboard (ዳሽ ቦርድ)',
      owner_manager: 'Owner / Manager (ባለቤት / ማኔጀር)',
      cashier: 'Cashier (ካሸር)',
      store: 'Store (ስቶር)',
      bar: 'Bar (ባር)',
      kitchen: 'Kitchen (ኪችን)',
      finance: 'Finance (ፋይናንስ)',
      audit: 'Administration (አድሚንስትሬሽን)',
    },
    roles: {
      owner: 'Owner',
      manager: 'Manager',
      finance: 'Finance',
      storekeeper: 'Storekeeper (ስቶር ኪፐር)',
      barman: 'Bar Staff (ባር)',
      cashier: 'Cashier (ካሸር)',
      waiter: 'Service Staff',
      kitchen: 'Kitchen Staff (ኪችን)',
      audit: 'Administration (አድሚንስትሬሽን)',
      itadmin: 'System Admin',
    },
    calendar: {
      dual: 'Dual (GC + EC)',
      ethiopian: 'Ethiopian (E.C.)',
      gregorian: 'Gregorian (G.C.)',
    },
    common: {
      exportCsv: 'Export CSV',
      printPdf: 'Print / PDF',
      save: 'Save',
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
      title: 'Dashboard (ዳሽ ቦርድ)',
      subtitle: "Today's cash summary and low-stock monitoring in ETB",
      kpiIncome: "Today's Income (የዕለቱ ገቢ)",
      kpiExpense: "Today's Expenses (የዕለቱ ወጪ)",
      kpiNetProfit: 'Net Balance (ቀሪ)',
      kpiLowStock: 'Low Stock (ዝቅተኛ ስቶክ)',
      lowStockWatchlist: 'Low Stock Items (ዝቅተኛ ስቶክ ዝርዝር)',
      openLowStock: 'View Low Stock (ዝቅተኛ ስቶክ)',
    },
  },
  am: {
    hotelName: 'ሲዳማ ረድኤት ሆቴል',
    hotelOwner: 'ቅድስት ዘነበ',
    hotelLocation: 'አለታ ወንዶ፣ ሲዳማ ክልል',
    nav: {
      dashboard: 'ዳሽ ቦርድ (Dashboard)',
      owner_manager: 'ባለቤት / ማኔጀር',
      cashier: 'ካሸር (Cashier)',
      store: 'ስቶር (Store)',
      bar: 'ባር (Bar)',
      kitchen: 'ኪችን (Kitchen)',
      finance: 'ፋይናንስ (Finance)',
      audit: 'አድሚንስትሬሽን (Administration)',
    },
    roles: {
      owner: 'ባለቤት',
      manager: 'ማኔጀር',
      finance: 'ፋይናንስ',
      storekeeper: 'ስቶር ኪፐር',
      barman: 'ባር',
      cashier: 'ካሸር',
      waiter: 'አስተናጋጅ',
      kitchen: 'ኪችን',
      audit: 'አድሚንስትሬሽን',
      itadmin: 'ሲስተም አድሚን',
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
      total: 'ጠቅላላ',
      category: 'ምድብ',
      notes: 'ማስታወሻ',
      recordedBy: 'መዝጋቢ',
      noData: 'ምንም መረጃ አልተገኘም።',
      etb: 'ብር',
    },
    dashboard: {
      title: 'ዳሽ ቦርድ (Dashboard)',
      subtitle: 'የዕለቱ ገቢ፣ ወጪ፣ ቀሪ እና ዝቅተኛ ስቶክ መከታተያ',
      kpiIncome: 'የዕለቱ ገቢ (ETB)',
      kpiExpense: 'የዕለቱ ወጪ (ETB)',
      kpiNetProfit: 'ቀሪ ሂሳብ (ETB)',
      kpiLowStock: 'ዝቅተኛ ስቶክ',
      lowStockWatchlist: 'ዝቅተኛ ስቶክ ያላቸው እቃዎች',
      openLowStock: 'ዝቅተኛ ስቶክ እይ',
    },
  },
};
