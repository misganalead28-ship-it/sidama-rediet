import React from 'react';
import { AdminModule } from './components/admin/AdminModule';
import { AuthGate } from './components/auth/AuthGate';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ExecutiveDashboard } from './components/dashboard/ExecutiveDashboard';
import { FinanceModule } from './components/finance/FinanceModule';
import { InventoryModule } from './components/inventory/InventoryModule';
import { AppShell } from './components/layout/AppShell';
import { PayrollModule } from './components/payroll/PayrollModule';
import { HotelProvider, useHotel } from './context/HotelContext';

const ActiveModuleView: React.FC = () => {
  const { activeModule, permissions } = useHotel();

  if (activeModule === 'dashboard' && permissions.modules.includes('dashboard')) {
    return <ExecutiveDashboard />;
  }
  if (activeModule === 'inventory' && permissions.modules.includes('inventory')) {
    return <InventoryModule />;
  }
  if (activeModule === 'payroll' && permissions.modules.includes('payroll')) {
    return <PayrollModule />;
  }
  if (activeModule === 'finance' && permissions.modules.includes('finance')) {
    return <FinanceModule />;
  }
  if (activeModule === 'audit' && permissions.modules.includes('audit')) {
    return <AdminModule />;
  }

  const fallback = permissions.modules[0];
  if (fallback === 'inventory') return <InventoryModule />;
  if (fallback === 'finance') return <FinanceModule />;
  return <ExecutiveDashboard />;
};

const AuthenticatedApp: React.FC = () => {
  const { authReady, firebaseUser, workspaceLoading, language, setLanguage } = useHotel();

  if (!authReady || workspaceLoading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-6">
        <div className="bg-white border border-red-200 rounded-xl px-6 py-5 shadow-sm flex items-center gap-3 text-sm font-medium text-neutral-900">
          <div className="w-5 h-5 border-2 border-red-700 border-t-transparent rounded-full animate-spin" />
          <span>
            {language === 'am'
              ? 'ሲዳማ ረድኤት ሆቴል — ከFirebase ጋር በመገናኘት ላይ...'
              : 'Sidama Rediet Hotel · ሲዳማ ረድኤት ሆቴል — Connecting...'}
          </span>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <AuthGate
        language={language}
        onToggleLanguage={() => setLanguage(language === 'en' ? 'am' : 'en')}
      />
    );
  }

  return (
    <AppShell>
      <ActiveModuleView />
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <HotelProvider>
        <AuthenticatedApp />
      </HotelProvider>
    </ErrorBoundary>
  );
}
