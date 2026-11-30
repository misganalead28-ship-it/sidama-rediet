import { HotelDatabase } from '../types/hotel';

export function createSeedDatabase(): HotelDatabase {
  const users = [
    {
      id: 'usr-owner',
      name: 'Kidist Zenebe',
      amharicName: 'ቅድስት ዘነበ',
      email: 'kidist.zenebe@sidamarediethotel.et',
      role: 'owner' as const,
      phone: '+251 916 821 004',
      active: true,
    },
    {
      id: 'usr-manager',
      name: 'Ato Samuel Tadesse',
      amharicName: 'አቶ ሳሙኤል ታደሰ',
      email: 'samuel.manager@sidamarediethotel.et',
      role: 'manager' as const,
      phone: '+251 916 540 211',
      active: true,
    },
    {
      id: 'usr-finance',
      name: 'W/ro Tigist Alemu',
      amharicName: 'ወ/ሮ ትግስት አለሙ',
      email: 'tigist.finance@sidamarediethotel.et',
      role: 'finance' as const,
      phone: '+251 911 459 320',
      active: true,
    },
    {
      id: 'usr-store',
      name: 'Ato Dawit Lemma',
      amharicName: 'አቶ ዳዊት ለማ',
      role: 'storekeeper' as const,
      email: 'dawit.store@sidamarediethotel.et',
      phone: '+251 922 730 118',
      active: true,
    },
    {
      id: 'usr-barman',
      name: 'Bereket Shiferaw',
      amharicName: 'በረከት ሽፈራው',
      email: 'bereket.bar@sidamarediethotel.et',
      role: 'barman' as const,
      phone: '+251 918 440 219',
      active: true,
    },
    {
      id: 'usr-cashier',
      name: 'Selamawit Girma',
      amharicName: 'ሰላማዊት ግርማ',
      email: 'selam.cashier@sidamarediethotel.et',
      role: 'cashier' as const,
      phone: '+251 913 604 892',
      active: true,
    },
    {
      id: 'usr-itadmin',
      name: 'IT System Admin',
      amharicName: 'የIT አስተዳዳሪ (IT Admin)',
      email: 'itadmin@sidamarediethotel.et',
      role: 'itadmin' as const,
      phone: '+251 916 000 100',
      active: true,
    },
  ];

  return {
    catalogHydrated: false,
    users,
    inventory: [],
    movements: [],
    requisitions: [],
    employees: [],
    loans: [],
    payrollRuns: [],
    transactions: [],
    auditLogs: [],
  };
}
