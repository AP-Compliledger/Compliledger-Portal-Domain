import React, { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import {
  Shield,
  CheckCircle2,
  Lock,
  FileText,
  Zap,
  ArrowRight,
  Sparkles,
  Globe,
  Activity,
  ChevronDown,
  Users,
  BarChart3,
  Code,
  Cloud,
  GitBranch,
  Mail,
  Twitter,
  Linkedin,
  Github,
  ExternalLink,
  Play,
  Quote,
  Database,
  Eye,
  Award,
  Building2,
  Workflow,
} from 'lucide-react';
import LightRays from '@/components/ui/LightRays';
import DotGrid from '@/components/ui/DotGrid';

const useInView = (options = {}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [isInView, setIsInView] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setIsInView(true);
    }, { threshold: 0.1, ...options });

    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return { ref, isInView };
};

const AnimatedCounter: React.FC<{ end: number; suffix?: string; duration?: number }> = ({
  end, suffix = '', duration = 2000
}) => {
  const [count, setCount] = useState(0);
  const { ref, isInView } = useInView();

  useEffect(() => {
    if (!isInView) return;
    let startTime: number;
    const animate = (currentTime: number) => {
      if (!startTime) startTime = currentTime;
      const progress = Math.min((currentTime - startTime) / duration, 1);
      setCount(Math.floor(progress * end));
      if (progress < 1) requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);
  }, [isInView, end, duration]);

  return <span ref={ref}>{count}{suffix}</span>;
};

const LandingPage: React.FC = () => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // Force dark theme permanently
    document.documentElement.classList.remove('light-mode');
    document.body.classList.remove('light-mode');
    localStorage.setItem('theme', 'dark');
    const timer = setTimeout(() => setIsVisible(true), 100);
    return () => clearTimeout(timer);
  }, []);

  const features = [
    { icon: Shield, title: 'Compliance Engine Ready', description: 'Full Risk Management Framework workflow from categorization to monitoring.' },
    { icon: FileText, title: 'OSCAL Integration', description: 'Auto-generate machine-readable compliance artifacts in NIST OSCAL format.' },
    { icon: Lock, title: 'Blockchain Anchored', description: 'Cryptographic proof of compliance evidence anchored on-chain.' },
    { icon: Zap, title: 'AI-Powered Assessment', description: 'Intelligent control validation and gap analysis powered by ML.' },
    { icon: Eye, title: 'Real-time Monitoring', description: 'Continuous compliance monitoring with instant alerts and notifications.' },
    { icon: Database, title: 'SBOM Analysis', description: 'Software Bill of Materials ingestion and vulnerability tracking.' },
  ];

  const stats = [
    { value: 800, suffix: '+', label: 'Security Controls' },
    { value: 99, suffix: '%', label: 'Accuracy Rate' },
    { value: 10, suffix: 'x', label: 'Faster Compliance' },
    { value: 24, suffix: '/7', label: 'Monitoring' },
  ];

  const workflow = [
    { step: '01', title: 'Categorize', description: 'Define system boundaries and FIPS 199 impact levels', icon: Building2 },
    { step: '02', title: 'Select Baseline', description: 'Choose FedRAMP Low, Moderate, or High controls', icon: BarChart3 },
    { step: '03', title: 'Implement', description: 'Document control implementations with AI assistance', icon: Code },
    { step: '04', title: 'Assess', description: 'Run automated control assessments and gap analysis', icon: Activity },
    { step: '05', title: 'Authorize', description: 'Generate POA&M and obtain authorization decision', icon: Award },
    { step: '06', title: 'Monitor', description: 'Continuous monitoring and compliance reporting', icon: Eye },
  ];

  const integrations = [
    { name: 'Algorand', desc: 'Blockchain anchoring', icon: Database },
    { name: 'IPFS', desc: 'Decentralized storage', icon: Cloud },
    { name: 'NIST OSCAL', desc: 'Standards compliance', icon: FileText },
    { name: 'GitHub', desc: 'CI/CD integration', icon: GitBranch },
    { name: 'AWS', desc: 'Cloud infrastructure', icon: Cloud },
    { name: 'Slack', desc: 'Notifications', icon: Users },
  ];

  const useCases = [
    { title: 'Government Contractors', desc: 'Meet FedRAMP and CMMC requirements with automated compliance workflows.', icon: Building2 },
    { title: 'SaaS Providers', desc: 'Demonstrate SOC 2 and security posture to enterprise customers.', icon: Cloud },
    { title: 'Healthcare Organizations', desc: 'HIPAA compliance with blockchain-verified audit trails.', icon: Shield },
    { title: 'Financial Services', desc: 'Meet regulatory requirements with immutable compliance records.', icon: BarChart3 },
  ];

  const testimonials = [
    { quote: "CompliLedger reduced our FedRAMP authorization time by 70%. The blockchain verification gives our auditors complete confidence.", author: "Sarah Chen", role: "CISO, CloudSecure Inc." },
    { quote: "The OSCAL integration is seamless. We generate compliant artifacts in minutes instead of weeks.", author: "Michael Torres", role: "Compliance Director, GovTech Solutions" },
  ];

  return (
    <div className="relative overflow-hidden bg-background">
      <style>{`
        @keyframes glow-pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }
        @keyframes gradient-shift { 0% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } 100% { background-position: 0% 50%; } }
        .animate-glow-pulse { animation: glow-pulse 3s ease-in-out infinite; }
        .animate-gradient { background-size: 200% 200%; animation: gradient-shift 8s ease infinite; }
        .rays-chrome-boost { filter: brightness(1.35) contrast(1.15) saturate(1.05); }
        @supports (-webkit-touch-callout: none) { .rays-chrome-boost { filter: none; } }
        .section-blend { position: relative; }
        .section-blend::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 120px; background: linear-gradient(to bottom, hsl(var(--background)), transparent); z-index: 3; pointer-events: none; }
        .section-blend::after { content: ''; position: absolute; bottom: 0; left: 0; right: 0; height: 120px; background: linear-gradient(to top, hsl(var(--background)), transparent); z-index: 3; pointer-events: none; }
        .glass-card { background: rgba(20, 20, 25, 0.7); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); border: 1px solid rgba(255, 255, 255, 0.06); box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.03); }
        .glass-card:hover { background: rgba(30, 30, 38, 0.8); border-color: rgba(255, 255, 255, 0.15); box-shadow: 0 16px 48px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.06); }
        .text-glow { text-shadow: 0 0 40px rgba(255, 255, 255, 0.5), 0 0 80px rgba(255, 255, 255, 0.3), 0 0 120px rgba(255, 255, 255, 0.1); }
      `}</style>

      {/* === HERO SECTION === */}
      <section className="relative min-h-screen flex flex-col items-center justify-center px-6 md:px-8 overflow-hidden">
        {/* LightRays Background - Enhanced with more lighting */}
        <div className="absolute inset-0 z-0">
          <LightRays
            raysOrigin="top-center"
            raysColor="#ffffff"
            raysSpeed={1}
            lightSpread={0.5}
            rayLength={3}
            followMouse={true}
            mouseInfluence={0.1}
            noiseAmount={0}
            distortion={0}
            fadeDistance={1}
            saturation={1}
            className="rays-chrome-boost"
          />
        </div>

        {/* Overlay gradient */}
        <div className="absolute inset-0 bg-gradient-to-b from-background/50 via-background/20 to-background z-[1]" />

        {/* Hero Content - Scaled up */}
        <div className={`relative z-10 max-w-5xl text-center space-y-6 transition-all duration-1000 ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}>
          <div className="flex justify-center">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 text-sm font-medium rounded-full bg-white/5 border border-white/10 backdrop-blur-sm">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-white opacity-75 animate-ping" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
              </span>
              <span className="text-white font-semibold">OSCAL-Integrated Compliance Platform</span>
            </span>
          </div>

          <div className="flex justify-center">
            <div className="relative w-20 h-20 rounded-2xl bg-card border border-white/10 flex items-center justify-center shadow-2xl overflow-hidden">
              <img src="/Logo.png" alt="CompliLedger" className="w-14 h-14 object-contain" />
              <div className="absolute -inset-2 bg-white/20 rounded-2xl blur-xl opacity-60 -z-10 animate-glow-pulse" />
            </div>
          </div>

          <h1 className="text-5xl md:text-6xl lg:text-7xl font-bold tracking-tight">
            <span className="text-white text-glow">CompliLedger</span>
          </h1>

          <p className="text-lg md:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            Blockchain-verified compliance that auditors trust. Generate <span className="text-foreground font-medium">OSCAL artifacts</span> in minutes, not months.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4">
            <Button asChild size="lg" className="group h-12 px-8 text-base bg-white text-black hover:bg-white/90 shadow-xl shadow-white/10 hover:shadow-white/20 hover:scale-105 transition-all duration-300">
              <Link to="/company">
                Get Started <ArrowRight className="ml-2 h-5 w-5 group-hover:translate-x-1 transition-transform" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="group h-12 px-8 text-base border-white/20 hover:bg-white/5 hover:border-white/30 transition-all duration-300">
              <a href="https://auditsync.compliledger.com/portal" target="_blank" rel="noopener noreferrer">
                <Globe className="h-5 w-5 mr-2" /> Auditor Portal
              </a>
            </Button>
            <Button asChild variant="outline" size="lg" className="group h-12 px-8 text-base border-white/20 hover:bg-white/5 hover:border-white/30 transition-all duration-300">
              <a href="https://devsync.compliledger.com/portal/dashboard" target="_blank" rel="noopener noreferrer">
                <GitBranch className="h-5 w-5 mr-2" /> Devloper Portal
              </a>
            </Button>
          </div>

          <div className="flex flex-wrap justify-center gap-4 pt-6 text-sm text-muted-foreground">
            {['Blockchain-verified', 'OSCAL-compliant', 'FedRAMP Ready', 'Compliance Engine'].map((item, i) => (
              <span key={i} className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-muted/30 border border-border/30 backdrop-blur-sm">
                <CheckCircle2 className="h-4 w-4 text-green-500" />{item}
              </span>
            ))}
          </div>
        </div>

        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-bounce z-10">
          <ChevronDown className="h-6 w-6 text-muted-foreground/50" />
        </div>
      </section>

      {/* === STATS === */}
      <section className="relative py-24 px-6 md:px-8 section-blend">
        <DotGrid baseColor="#3a3a4a" activeColor="#ffffff" proximity={120} dotSize={5} gap={15} />
        <div className="max-w-6xl mx-auto relative z-10">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {stats.map((stat, i) => {
              const { ref, isInView } = useInView();
              return (
                <div key={i} ref={ref} className={`text-center p-6 rounded-2xl glass-card transition-all duration-500 ${isInView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`} style={{ transitionDelay: `${i * 100}ms` }}>
                  <div className="text-3xl md:text-4xl font-bold text-white">
                    <AnimatedCounter end={stat.value} suffix={stat.suffix} />
                  </div>
                  <div className="text-sm text-muted-foreground mt-2">{stat.label}</div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* === FEATURES === */}
      <section className="relative py-24 px-6 md:px-8 section-blend">
        <DotGrid baseColor="#3a3a4a" activeColor="#ffffff" proximity={120} dotSize={5} gap={15} />
        <div className="max-w-6xl mx-auto relative z-10">
          <div className="text-center mb-16">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 text-sm font-medium rounded-full bg-white/5 text-white border border-white/10 mb-4">
              <Sparkles className="h-4 w-4" /> Enterprise Features
            </span>
            <h2 className="text-3xl md:text-4xl font-bold mt-2">
              Everything you need for <span className="text-white">compliance</span>
            </h2>
            <p className="text-base text-muted-foreground mt-4 max-w-2xl mx-auto">
              A complete platform for managing your security compliance journey from start to finish.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feature, i) => {
              const { ref, isInView } = useInView();
              const Icon = feature.icon;
              return (
                <div key={i} ref={ref} className={`group p-6 rounded-2xl glass-card transition-all duration-500 ${isInView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`} style={{ transitionDelay: `${i * 80}ms` }}>
                  <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center mb-4 group-hover:scale-110 group-hover:bg-white/10 transition-all duration-300">
                    <Icon className="h-6 w-6 text-white" />
                  </div>
                  <h3 className="text-base font-semibold mb-2 group-hover:text-white transition-colors">{feature.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{feature.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* === HOW IT WORKS === */}
      <section className="relative py-24 px-6 md:px-8 section-blend">
        <DotGrid baseColor="#3a3a4a" activeColor="#ffffff" proximity={120} dotSize={5} gap={15} />
        <div className="max-w-6xl mx-auto relative z-10">
          <div className="text-center mb-16">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 text-sm font-medium rounded-full bg-white/5 text-white border border-white/10 mb-4">
              <Workflow className="h-4 w-4" /> How It Works
            </span>
            <h2 className="text-3xl md:text-4xl font-bold mt-2">
              Streamlined <span className="text-white">Compliance Engine Workflow</span>
            </h2>
            <p className="text-base text-muted-foreground mt-4 max-w-2xl mx-auto">
              Follow the NIST Risk Management Framework with guided automation at every step.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {workflow.map((item, i) => {
              const { ref, isInView } = useInView();
              const Icon = item.icon;
              return (
                <div key={i} ref={ref} className={`group relative p-6 rounded-2xl glass-card transition-all duration-500 ${isInView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`} style={{ transitionDelay: `${i * 100}ms` }}>
                  <div className="flex items-center gap-4 mb-4">
                    <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shadow-lg shadow-white/20 group-hover:scale-110 transition-transform">
                      <span className="text-sm font-bold text-black">{item.step}</span>
                    </div>
                    <Icon className="h-5 w-5 text-muted-foreground group-hover:text-white transition-colors" />
                  </div>
                  <h3 className="text-base font-semibold mb-2">{item.title}</h3>
                  <p className="text-sm text-muted-foreground">{item.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* === USE CASES === */}
      <section className="relative py-24 px-6 md:px-8 section-blend">
        <DotGrid baseColor="#3a3a4a" activeColor="#ffffff" proximity={120} dotSize={5} gap={15} />
        <div className="max-w-6xl mx-auto relative z-10">
          <div className="text-center mb-16">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 text-sm font-medium rounded-full bg-white/5 text-white border border-white/10 mb-4">
              <Users className="h-4 w-4" /> Use Cases
            </span>
            <h2 className="text-3xl md:text-4xl font-bold mt-2">
              Built for <span className="text-white">every industry</span>
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 gap-6">
            {useCases.map((item, i) => {
              const { ref, isInView } = useInView();
              const Icon = item.icon;
              return (
                <div key={i} ref={ref} className={`group p-6 rounded-2xl glass-card transition-all duration-500 ${isInView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`} style={{ transitionDelay: `${i * 100}ms` }}>
                  <div className="flex items-start gap-5">
                    <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition-transform">
                      <Icon className="h-6 w-6 text-white" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold mb-2">{item.title}</h3>
                      <p className="text-sm text-muted-foreground">{item.desc}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* === INTEGRATIONS === */}
      <section className="relative py-24 px-6 md:px-8 section-blend">
        <DotGrid baseColor="#3a3a4a" activeColor="#ffffff" proximity={120} dotSize={5} gap={15} />
        <div className="max-w-6xl mx-auto relative z-10">
          <div className="text-center mb-16">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 text-sm font-medium rounded-full bg-white/5 text-white border border-white/10 mb-4">
              <GitBranch className="h-4 w-4" /> Integrations
            </span>
            <h2 className="text-3xl md:text-4xl font-bold mt-2">
              Connects with your <span className="text-white">stack</span>
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {integrations.map((item, i) => {
              const Icon = item.icon;
              return (
                <div key={i} className="group p-5 rounded-2xl glass-card text-center transition-all duration-300">
                  <Icon className="h-8 w-8 mx-auto text-white mb-3 group-hover:scale-110 transition-transform" />
                  <div className="text-sm font-medium">{item.name}</div>
                  <div className="text-xs text-muted-foreground mt-1">{item.desc}</div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* === TESTIMONIALS === */}
      <section className="relative py-24 px-6 md:px-8 section-blend">
        <DotGrid baseColor="#3a3a4a" activeColor="#ffffff" proximity={120} dotSize={5} gap={15} />
        <div className="max-w-5xl mx-auto relative z-10">
          <div className="text-center mb-16">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 text-sm font-medium rounded-full bg-white/5 text-white border border-white/10 mb-4">
              <Quote className="h-4 w-4" /> Testimonials
            </span>
            <h2 className="text-3xl md:text-4xl font-bold mt-2">
              Trusted by <span className="text-white">compliance leaders</span>
            </h2>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {testimonials.map((item, i) => (
              <div key={i} className="p-6 rounded-2xl glass-card transition-all duration-300">
                <Quote className="h-8 w-8 text-white/30 mb-4" />
                <p className="text-base text-muted-foreground mb-6 italic leading-relaxed">"{item.quote}"</p>
                <div>
                  <div className="text-base font-semibold">{item.author}</div>
                  <div className="text-sm text-muted-foreground">{item.role}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* === CTA === */}
      <section className="relative py-24 px-6 md:px-8 section-blend">
        <DotGrid baseColor="#3a3a4a" activeColor="#ffffff" proximity={120} dotSize={5} gap={15} />
        <div className="max-w-4xl mx-auto relative z-10">
          <div className="relative p-10 md:p-12 rounded-3xl glass-card bg-gradient-to-br from-white/5 via-transparent to-transparent overflow-hidden">
            <div className="absolute top-0 right-0 w-96 h-96 bg-white/10 rounded-full blur-[120px] -translate-y-1/2 translate-x-1/2 animate-glow-pulse" />
            <div className="absolute bottom-0 left-0 w-72 h-72 bg-white/5 rounded-full blur-[100px] translate-y-1/2 -translate-x-1/2 animate-glow-pulse" style={{ animationDelay: '1.5s' }} />
            <div className="relative z-10 text-center">
              <h2 className="text-2xl md:text-3xl font-bold mb-4">
                Ready to transform your <span className="text-white text-glow">compliance</span>?
              </h2>
              <p className="text-base text-muted-foreground mb-8 max-w-xl mx-auto">
                Join organizations that trust CompliLedger for their FedRAMP and Compliance Engine needs.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Button asChild size="lg" className="h-12 px-8 text-base bg-white text-black hover:bg-white/90 shadow-xl shadow-white/10 hover:scale-105 transition-all">
                  <Link to="/company">Start Free Trial <ArrowRight className="ml-2 h-5 w-5" /></Link>
                </Button>
                <Button asChild variant="outline" size="lg" className="h-12 px-8 text-base border-white/20 hover:bg-white/5 hover:border-white/30 transition-all">
                  <a href="https://auditsync.compliledger.com/portal" target="_blank" rel="noopener noreferrer"><Play className="h-5 w-5 mr-2" /> Watch Demo</a>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* === FOOTER === */}
      <footer className="relative py-16 px-6 md:px-8 border-t border-white/5 bg-gradient-to-b from-background via-background to-black/40">
        <div className="max-w-6xl mx-auto">
          <div className="grid md:grid-cols-4 gap-10 mb-10">
            {/* Brand */}
            <div className="md:col-span-1">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-card border border-border/50 flex items-center justify-center overflow-hidden">
                  <img src="/Logo.png" alt="CompliLedger" className="w-7 h-7 object-contain" />
                </div>
                <span className="font-semibold">CompliLedger</span>
              </div>
              <p className="text-sm text-muted-foreground mb-5">
                Blockchain-verified compliance platform for modern enterprises.
              </p>
              <div className="flex gap-3">
                {/* <a href="https://twitter.com/compliledger" target="_blank" rel="noopener noreferrer" className="w-9 h-9 rounded-lg bg-muted/50 border border-border/50 flex items-center justify-center hover:bg-primary/10 hover:border-primary/30 transition-all">
                  <Twitter className="h-4 w-4 text-muted-foreground" />
                </a> */}
                <a href="https://www.linkedin.com/company/compliledger/" target="_blank" rel="noopener noreferrer" className="w-9 h-9 rounded-lg bg-muted/50 border border-border/50 flex items-center justify-center hover:bg-primary/10 hover:border-primary/30 transition-all">
                  <Linkedin className="h-4 w-4 text-muted-foreground" />
                </a>
                <a href="https://github.com/compliledger" target="_blank" rel="noopener noreferrer" className="w-9 h-9 rounded-lg bg-muted/50 border border-border/50 flex items-center justify-center hover:bg-primary/10 hover:border-primary/30 transition-all">
                  <Github className="h-4 w-4 text-muted-foreground" />
                </a>
              </div>
            </div>

            {/* Platform */}
            <div>
              <h4 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4">Platform</h4>
              <ul className="space-y-3">
                <li><Link to="/company" className="text-sm text-muted-foreground hover:text-primary transition-colors">Company Portal</Link></li>
                <li><a href="https://auditsync.compliledger.com/portal" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-primary transition-colors flex items-center gap-1">Auditor Portal <ExternalLink className="h-3 w-3" /></a></li>
                <li><a href="https://compliledger.com/platform" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-primary transition-colors flex items-center gap-1">Platform <ExternalLink className="h-3 w-3" /></a></li>
                {/* <li><a href="https://compliledger.com/products" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-primary transition-colors flex items-center gap-1">Products <ExternalLink className="h-3 w-3" /></a></li> */}
              </ul>
            </div>

            {/* Resources */}
            <div>
              <h4 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4">Resources</h4>
              <ul className="space-y-3">
                <li><a href="https://compliledger.com/documentation" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-primary transition-colors flex items-center gap-1">Documentation <ExternalLink className="h-3 w-3" /></a></li>
                {/* <li><a href="https://compliledger.com/blog" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-primary transition-colors flex items-center gap-1">Blog <ExternalLink className="h-3 w-3" /></a></li> */}
                <li><a href="https://compliledger.com/how-it-works" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-primary transition-colors flex items-center gap-1">How It Works <ExternalLink className="h-3 w-3" /></a></li>
                {/* <li><a href="https://compliledger.com/demo" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-primary transition-colors flex items-center gap-1">Request Demo <ExternalLink className="h-3 w-3" /></a></li> */}
              </ul>
            </div>

            {/* Company */}
            <div>
              <h4 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4">Company</h4>
              <ul className="space-y-3">
                <li><a href="https://compliledger.com/about" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-primary transition-colors flex items-center gap-1">About Us <ExternalLink className="h-3 w-3" /></a></li>
                <li><a href="https://compliledger.com/founder" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-primary transition-colors flex items-center gap-1">Founder <ExternalLink className="h-3 w-3" /></a></li>
                <li><a href="https://compliledger.com/partners" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-primary transition-colors flex items-center gap-1">Partners <ExternalLink className="h-3 w-3" /></a></li>
                <li><a href="https://compliledger.com/schedule-call" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-primary transition-colors flex items-center gap-1">Contact <ExternalLink className="h-3 w-3" /></a></li>
              </ul>
            </div>
          </div>

          {/* Bottom */}
          <div className="pt-8 border-t border-border/50 flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="text-sm text-muted-foreground">
              © {new Date().getFullYear()} CompliLedger. All rights reserved.
            </div>
            <div className="flex items-center gap-6 text-sm text-muted-foreground">
              <a href="mailto:contact@compliledger.com" className="hover:text-primary transition-colors flex items-center gap-1.5">
                <Mail className="h-4 w-4" /> contact@compliledger.com
              </a>
              <a href="https://compliledger.com" target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors flex items-center gap-1.5">
                <Globe className="h-4 w-4" /> compliledger.com
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
