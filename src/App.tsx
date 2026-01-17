import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { useEffect } from "react";
import Header from "@/components/Header";
import Index from "./pages/Index";
import CompliPortalHome from "./pages/CompliPortalHome";
import CompanyWorkspace from "./pages/company/CompanyWorkspace";
import AuditorPortal from "./pages/AuditorPortal";
import Pay from "./pages/Pay";
import PaySuccess from "./pages/PaySuccess";
import PayCancel from "./pages/PayCancel";
import NotFound from "./pages/NotFound";
import RegulationsPortal from "./pages/RegulationsPortal";
// Users page removed from navigation and routing
// import AuthGate from "@/components/AuthGate";
import PrivySync from "@/components/PrivySync";
import PrivyAuthGate from "@/components/PrivyAuthGate";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Cache data for 2 minutes before considering it stale
      staleTime: 2 * 60 * 1000,
      // Keep unused data in cache for 10 minutes
      gcTime: 10 * 60 * 1000,
      // Don't refetch on window focus (prevents tab-switch storms)
      refetchOnWindowFocus: false,
      // Don't refetch on reconnect
      refetchOnReconnect: false,
      // Retry failed requests once
      retry: 1,
      // Don't refetch on mount if data exists and isn't stale
      refetchOnMount: false,
    },
    mutations: {
      // Retry mutations once on failure
      retry: 1,
    },
  },
});

const HIDE_AUTH = ((): boolean => {
  const v = String((import.meta as any)?.env?.VITE_HIDE_AUTH ?? '').trim().toLowerCase();
  return v === '1' || v === 'true';
})();
const HIDE_PAYMENT = ((): boolean => {
  const v = String((import.meta as any)?.env?.VITE_HIDE_PAYMENT ?? '').trim().toLowerCase();
  return v === '1' || v === 'true';
})();
const AUTH_OPTIONAL = ((): boolean => {
  const v = String((import.meta as any)?.env?.VITE_AUTH_OPTIONAL ?? '').trim().toLowerCase();
  return v === '1' || v === 'true';
})();

const GATrack = () => {
  const location = useLocation();
  useEffect(() => {
    try {
      const g: any = (window as any).gtag;
      if (typeof g === 'function') {
        const page_path = location.pathname + location.search;
        const titles: Record<string, string> = {
          '/': 'Home',
          '/compli': 'Home',
          '/company': 'Company Portal',
          '/auditor': 'Auditor Portal',
        };
        const page_title = titles[location.pathname] || document.title || 'CompliLedger';
        g('event', 'page_view', {
          page_location: window.location.href,
          page_path,
          page_title,
        });
      }
    } catch {}
  }, [location.pathname, location.search]);
  return null;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <div className="min-h-screen site-gradient site-grid">
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Header />
          <PrivySync />
          {/* {(!HIDE_AUTH || AUTH_OPTIONAL) && <AuthGate />} */}
          <GATrack />
          <Routes>
            <Route path="/" element={<CompliPortalHome />} />
            <Route path="/compli" element={<CompliPortalHome />} />
            {/* Payment routes hidden */}
            <Route path="/company/*" element={<CompanyWorkspace />} />
            <Route path="/auditor" element={<AuditorPortal />} />
            <Route path="/regulations" element={<RegulationsPortal />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </div>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;