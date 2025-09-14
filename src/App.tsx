import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Header from "@/components/Header";
import Index from "./pages/Index";
import CompliPortalHome from "./pages/CompliPortalHome";
import CompanyPortal from "./pages/CompanyPortal";
import AuditorPortal from "./pages/AuditorPortal";
import NotFound from "./pages/NotFound";
// Users page removed from navigation and routing
import AuthGate from "@/components/AuthGate";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <div className="min-h-screen site-gradient site-grid">
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Header />
          <AuthGate />
          <Routes>
            <Route path="/" element={<CompliPortalHome />} />
            <Route path="/compli" element={<CompliPortalHome />} />
            <Route path="/company" element={<CompanyPortal />} />
            <Route path="/auditor" element={<AuditorPortal />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </div>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
