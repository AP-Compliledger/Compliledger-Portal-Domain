import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { useEffect } from "react";
import Header from "@/components/Header";
import PaidGate from "@/components/PaidGate";
import Index from "./pages/Index";
import CompliPortalHome from "./pages/CompliPortalHome";
import CompanyPortal from "./pages/CompanyPortal";
import Pay from "./pages/Pay";
import PaySuccess from "./pages/PaySuccess";
import PayCancel from "./pages/PayCancel";
import NotFound from "./pages/NotFound";
// Users page removed from navigation and routing
import AuthGate from "@/components/AuthGate";
import PrivySync from "@/components/PrivySync";
import PrivyAuthGate from "@/components/PrivyAuthGate";

const queryClient = new QueryClient();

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
          <AuthGate />
          <GATrack />
          <Routes>
            <Route path="/" element={<CompliPortalHome />} />
            <Route path="/compli" element={<CompliPortalHome />} />
            <Route path="/pay" element={<Pay />} />
            <Route path="/pay/success" element={<PaySuccess />} />
            <Route path="/pay/cancel" element={<PayCancel />} />
            <Route path="/company" element={<PaidGate><CompanyPortal /></PaidGate>} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </div>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
