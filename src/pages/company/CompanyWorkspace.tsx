import React from 'react';
import { Routes, Route, Navigate, NavLink, useLocation } from 'react-router-dom';
import { LayoutDashboard, Server, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import CompanyDashboard from './CompanyDashboard';
import SystemsList from './SystemsList';
import CreateSystemWizard from './CreateSystemWizard';
import SystemOverview from './SystemOverview';
import CategorizationPage from './CategorizationPage';
import BaselinePage from './BaselinePage';
import IngestionPage from './IngestionPage';
import OSCALHubPage from './OSCALHubPage';
import AssessmentPage from './AssessmentPage';
import POAMPage from './POAMPage';
import AuthorizePage from './AuthorizePage';
import MonitorPage from './MonitorPage';
import QuickVerifyLegacy from './QuickVerifyLegacy';

const navItems = [
  { to: '/company/dashboard', label: 'Dashboard', icon: LayoutDashboard, description: 'Overview & metrics' },
  { to: '/company/systems', label: 'Systems', icon: Server, description: 'Manage Compliance Engine systems' },
  { to: '/company/quick-verify', label: 'Quick Verify', icon: Zap, description: 'Legacy verification', badge: 'Legacy' },
];

const CompanyWorkspace: React.FC = () => {
  const location = useLocation();

  return (
    <div className="flex min-h-[calc(100vh-4rem)] relative">
      {/* Animated Background */}
      <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-1/4 h-96 w-96 rounded-full bg-primary/5 blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 h-80 w-80 rounded-full bg-purple-500/5 blur-3xl" />
        <div className="absolute top-1/2 left-1/2 h-64 w-64 rounded-full bg-cyan-500/5 blur-3xl" />
      </div>

      {/* Premium Sidebar Navigation */}
      <aside className="hidden w-72 flex-col border-r border-border/50 bg-card/70 backdrop-blur-xl md:flex">
        {/* Logo Section */}
        <div className="p-6 border-b border-border/50">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl border border-border/50 bg-background/40">
                <img src="/Logo.png" alt="CompliPortal" className="w-8 h-8 object-contain" />
              </div>
              <div className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-card bg-green-500" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                CompliPortal
              </h2>
              <p className="text-xs text-muted-foreground">
                Compliance Engine Suite
              </p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-4 space-y-2">
          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-3 mb-3">
            Navigation
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname.startsWith(item.to);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={cn(
                  'group flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-colors',
                  isActive
                    ? 'border border-primary/20 bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-muted/40 hover:text-foreground'
                )}
              >
                <div className={cn(
                  'rounded-lg p-2 transition-colors',
                  isActive
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted/50 group-hover:bg-muted'
                )}>
                  <Icon className="h-4 w-4" />
                </div>
                <div className="flex-1">
                  <span className="block">{item.label}</span>
                  <span className="text-[10px] text-muted-foreground">{item.description}</span>
                </div>
                {item.badge && (
                  <span className="text-[9px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 font-semibold border border-amber-500/20">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Bottom Status Card */}
        <div className="p-4 border-t border-border/50">
          <div className="rounded-xl border border-border/60 bg-background/30 p-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-2 h-2 rounded-full bg-green-500" />
              <span className="text-xs font-medium text-green-600">System Active</span>
            </div>
            <p className="text-[10px] text-muted-foreground">
              All services operational. Last sync: just now
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation */}
      <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-border/50 bg-card/95 backdrop-blur-xl safe-area-pb md:hidden">
        <nav className="flex justify-around py-3 px-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname.startsWith(item.to);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={cn(
                  'flex flex-col items-center gap-1 rounded-xl px-4 py-2 text-xs transition-colors',
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground'
                )}
              >
                <div className={cn(
                  'p-2 rounded-lg transition-all',
                  isActive && 'bg-primary text-primary-foreground'
                )}>
                  <Icon className="h-5 w-5" />
                </div>
                <span className="font-medium">{item.label.split(' ')[0]}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Main Content */}
      <main className="flex-1 p-6 pb-24 md:pb-6 overflow-auto bg-gradient-to-br from-background via-background to-muted/20">
        <Routes>
          <Route index element={<Navigate to="/company/dashboard" replace />} />
          <Route path="dashboard" element={<CompanyDashboard />} />
          <Route path="systems" element={<SystemsList />} />
          <Route path="systems/new" element={<CreateSystemWizard />} />
          <Route path="systems/:id" element={<SystemOverview />} />
          <Route path="systems/:id/overview" element={<SystemOverview />} />
          <Route path="systems/:id/categorization" element={<CategorizationPage />} />
          <Route path="systems/:id/baseline" element={<BaselinePage />} />
          <Route path="systems/:id/ingestion" element={<IngestionPage />} />
          <Route path="systems/:id/oscal" element={<OSCALHubPage />} />
          <Route path="systems/:id/assess" element={<AssessmentPage />} />
          <Route path="systems/:id/poam" element={<POAMPage />} />
          <Route path="systems/:id/authorize" element={<AuthorizePage />} />
          <Route path="systems/:id/monitor" element={<MonitorPage />} />
          <Route path="quick-verify" element={<QuickVerifyLegacy />} />
          <Route path="*" element={<Navigate to="/company/dashboard" replace />} />
        </Routes>
      </main>
    </div>
  );
};

export default CompanyWorkspace;
