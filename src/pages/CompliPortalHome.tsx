import React, { useEffect } from 'react';
import { Shield, Users, FileCheck, ExternalLink, ArrowRight, Upload, Sliders, Wand2, CircleDollarSign, Download, EyeOff, ClipboardCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Link } from 'react-router-dom';



const CompliPortalHome = () => {
  useEffect(() => {
    try {
      const g: any = (window as any).gtag;
      if (typeof g === 'function') {
        g('event', 'view_home', {
          page_location: window.location.href,
          page_path: window.location.pathname + window.location.search,
          page_title: 'Home',
        });
      }
    } catch {}
  }, []);
  return (
    <div className="min-h-screen bg-background cosmic-grid">
      {/* Global Header is rendered in App.tsx */}

      <main className="max-w-6xl mx-auto px-6 py-12 space-y-16">
        {/* Hero Section */}
        <section className="text-center space-y-8">
          <div className="space-y-4">
            <h1 className="text-5xl font-bold tracking-tighter text-foreground">
              CompliLedger
            </h1>
            <p className="text-xl text-muted-foreground max-w-3xl mx-auto">
              CompliLedger is a compliance verification platform that anchors evidence on-chain and produces NIST‑standardized OSCAL reports. It ingests SBOMs, runs automated controls, and packages results for auditors — delivering trustworthy, independently verifiable compliance in minutes. So, .
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button asChild size="lg" className="text-lg px-8">
              <Link to="/company">
                CompliPortal
                <ArrowRight className="ml-2 h-5 w-5" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="text-lg px-8">
              <a href="https://auditsync.compliledger.com" target="_blank" rel="noreferrer">
                <ClipboardCheck className="mr-2 h-5 w-5" />
                AuditorPortal
              </a>
            </Button>
          </div>
        </section>

        {/* Features Grid */}
        <section className="space-y-8">
          <div className="text-center space-y-4">
            <h2 className="text-3xl font-bold tracking-tight">
              Standards-First Compliance
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Built on OSCAL standards with blockchain verification and AI-enhanced analysis
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 max-w-5xl mx-auto items-stretch">
            <Card className="cosmic-glass w-full h-full flex flex-col min-h-[200px]">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileCheck className="h-5 w-5 text-blue-500" />
                  OSCAL Integration
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1">
                <p className="text-muted-foreground">
                  Official NIST OSCAL compliance with automated Component Definition,
                  Assessment Plan, Results, and POA&M generation.
                </p>
              </CardContent>
            </Card>

            <Card className="cosmic-glass w-full h-full flex flex-col min-h-[200px]">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5 text-green-500" />
                  Blockchain Anchored
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1">
                <p className="text-muted-foreground">
                  Immutable verification evidence anchored on Algorand blockchain
                  with IPFS document storage for tamper-proof compliance records.
                </p>
              </CardContent>
            </Card>

            <Card className="cosmic-glass w-full h-full flex flex-col min-h-[200px]">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ExternalLink className="h-5 w-5 text-amber-500" />
                  Feedback & NFT
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1">
                <p className="text-muted-foreground">
                  Share your product feedback and receive a commemorative NFT as a thank‑you for being the Beta-User.
                </p>
              </CardContent>
            </Card>

            <Card className="cosmic-glass w-full h-full flex flex-col min-h-[200px]">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <EyeOff className="h-5 w-5 text-red-500" />
                  Zero Retention
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1">
                <p className="text-muted-foreground">
                  We don’t keep your code, Every SBOM and smart contract is securely processed, verified, and permanently erased.
                </p>
              </CardContent>
            </Card>
          </div>
        </section>

        <section className="space-y-8">
          <div className="text-center space-y-4">
            <h2 className="text-3xl font-bold tracking-tight">
              Streamlined Compliance Flows
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 max-w-5xl mx-auto">
            <Card className="cosmic-glass w-full h-full flex flex-col min-h-[160px] bg-gradient-to-br from-blue-500/10 to-transparent transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:ring-1 hover:ring-primary/30">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Upload className="h-5 w-5 text-blue-500" />
                  Upload Artifact
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1">
                <p className="text-sm text-muted-foreground">Upload an SBOM (JSON/CycloneDX) or a Smart Contract.</p>
              </CardContent>
            </Card>

            <Card className="cosmic-glass w-full h-full flex flex-col min-h-[160px] bg-gradient-to-br from-sky-500/10 to-transparent transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:ring-1 hover:ring-primary/30">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sliders className="h-5 w-5 text-sky-500" />
                  Select Compliance Standard
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1">
                <p className="text-sm text-muted-foreground">Choose FedRAMP High (mapped to NIST 800‑53 Rev. 5).</p>
              </CardContent>
            </Card>

            <Card className="cosmic-glass w-full h-full flex flex-col min-h-[160px] bg-gradient-to-br from-amber-500/10 to-transparent transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:ring-1 hover:ring-primary/30">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CircleDollarSign className="h-5 w-5 text-amber-500" />
                  Free Trial — 7 Days
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1">
                <p className="text-sm text-muted-foreground">Enjoy full access for 7 days. After your trial, choose a plan that fits your needs.</p>
              </CardContent>
            </Card>

            <Card className="cosmic-glass w-full h-full flex flex-col min-h-[160px] bg-gradient-to-br from-purple-500/10 to-transparent transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:ring-1 hover:ring-primary/30">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Wand2 className="h-5 w-5 text-purple-500" />
                  AI Analysis & Mapping
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1">
                <p className="text-sm text-muted-foreground">AI maps controls and assembles OSCAL artifacts.</p>
              </CardContent>
            </Card>

            <Card className="cosmic-glass w-full h-full flex flex-col min-h-[160px] bg-gradient-to-br from-emerald-500/10 to-transparent transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:ring-1 hover:ring-primary/30">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5 text-emerald-500" />
                  Blockchain Verification
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1">
                <p className="text-sm text-muted-foreground">Evidence anchored on Algorand; documents on IPFS.</p>
              </CardContent>
            </Card>

            <Card className="cosmic-glass w-full h-full flex flex-col min-h-[160px] bg-gradient-to-br from-slate-500/10 to-transparent transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:ring-1 hover:ring-primary/30">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Download className="h-5 w-5 text-slate-500" />
                  Download OSCAL Reports
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1">
                <p className="text-sm text-muted-foreground">Component Definition, Plan, Results, and POA&M.</p>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Technical Stack */}
        <section className="space-y-8">
          <div className="text-center space-y-4">
            <h2 className="text-3xl font-bold tracking-tight">
              Enterprise-Grade Architecture
            </h2>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <Card className="cosmic-glass text-center">
              <CardContent className="pt-6">
                <div className="w-12 h-12 bg-primary/10 rounded-lg mx-auto mb-3 flex items-center justify-center">
                  <Shield className="h-6 w-6 text-primary" />
                </div>
                <h3 className="font-semibold mb-2">NIST OSCAL</h3>
                <p className="text-sm text-muted-foreground">
                  Standards-compliant documentation and control mapping
                </p>
              </CardContent>
            </Card>

            <Card className="cosmic-glass text-center">
              <CardContent className="pt-6">
                <div className="w-12 h-12 bg-blue-500/10 rounded-lg mx-auto mb-3 flex items-center justify-center">
                  <ExternalLink className="h-6 w-6 text-blue-500" />
                </div>
                <h3 className="font-semibold mb-2">Algorand</h3>
                <p className="text-sm text-muted-foreground">
                  Blockchain anchoring for immutable verification proof
                </p>
              </CardContent>
            </Card>

            <Card className="cosmic-glass text-center">
              <CardContent className="pt-6">
                <div className="w-12 h-12 bg-green-500/10 rounded-lg mx-auto mb-3 flex items-center justify-center">
                  <FileCheck className="h-6 w-6 text-green-500" />
                </div>
                <h3 className="font-semibold mb-2">IPFS Storage</h3>
                <p className="text-sm text-muted-foreground">
                  Decentralized document storage with content addressing
                </p>
              </CardContent>
            </Card>

            <Card className="cosmic-glass text-center">
              <CardContent className="pt-6">
                <div className="w-12 h-12 bg-purple-500/10 rounded-lg mx-auto mb-3 flex items-center justify-center">
                  <Users className="h-6 w-6 text-purple-500" />
                </div>
                <h3 className="font-semibold mb-2">AI Analysis</h3>
                <p className="text-sm text-muted-foreground">
                  Automated security analysis and compliance verification
                </p>
              </CardContent>
            </Card>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border mt-16">
        <div className="max-w-6xl mx-auto px-6 py-8 text-center text-muted-foreground">
          <p>CompliLedger - AI-Powered Compliance Verification Platform</p>
        </div>
      </footer>
    </div>
  );
};

export default CompliPortalHome;