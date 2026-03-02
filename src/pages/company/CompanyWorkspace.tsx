import React from 'react';
import { Routes, Route, Navigate, NavLink, useLocation } from 'react-router-dom';
import { LayoutDashboard, Server, Zap, Shield, Sparkles } from 'lucide-react';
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
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-primary/5 rounded-full blur-3xl animate-pulse" />
        <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-purple-500/5 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }} />
        <div className="absolute top-1/2 left-1/2 w-64 h-64 bg-cyan-500/5 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '2s' }} />
      </div>

      {/* Premium Sidebar Navigation */}
      <aside className="w-72 border-r border-border/50 bg-gradient-to-b from-card/80 to-card/40 backdrop-blur-xl hidden md:flex flex-col">
        {/* Logo Section */}
        <div className="p-6 border-b border-border/50">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-card to-card/80 flex items-center justify-center shadow-lg shadow-primary/10 border border-border/50 overflow-hidden">
                <img src="/Logo.png" alt="CompliPortal" className="w-8 h-8 object-contain" />
              </div>
              <div className="absolute -top-1 -right-1 w-3 h-3 bg-green-500 rounded-full border-2 border-card animate-pulse" />
            </div>
            <div>
              <h2 className="text-lg font-bold bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
                CompliPortal
              </h2>
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-primary" />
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
                  'group flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium transition-all duration-300',
                  isActive
                    ? 'bg-gradient-to-r from-primary/20 to-primary/5 text-primary shadow-sm border border-primary/20'
                    : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground hover:translate-x-1'
                )}
              >
                <div className={cn(
                  'p-2 rounded-lg transition-all duration-300',
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-md shadow-primary/30'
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
          <div className="rounded-xl bg-gradient-to-br from-primary/10 to-transparent p-4 border border-primary/10">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              <span className="text-xs font-medium text-green-600">System Active</span>
            </div>
            <p className="text-[10px] text-muted-foreground">
              All services operational. Last sync: just now
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-gradient-to-t from-card to-card/95 backdrop-blur-xl border-t border-border/50 safe-area-pb">
        <nav className="flex justify-around py-3 px-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname.startsWith(item.to);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={cn(
                  'flex flex-col items-center gap-1 px-4 py-2 rounded-xl text-xs transition-all duration-300',
                  isActive
                    ? 'text-primary bg-primary/10 scale-105'
                    : 'text-muted-foreground active:scale-95'
                )}
              >
                <div className={cn(
                  'p-2 rounded-lg transition-all',
                  isActive && 'bg-primary text-primary-foreground shadow-lg shadow-primary/30'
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
