'use client';
import React, { useState, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { Textarea } from '@/components/ui/textarea';
import {
  Upload, FileCode, FileJson, Shield, CheckCircle2, XCircle, AlertTriangle,
  HelpCircle, Download, ArrowRight, ArrowLeft, Hash, Clock, AlertCircle,
  ChevronDown, Sparkles, FileText, Lock, Copy, Check, Eye, Loader2, Zap,
  ExternalLink, Clipboard,
} from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { uploadArtifactToAPI, ArtifactUploadResponse } from '@/lib/regulations-mock-data';
import {
  getRandomMockReport,
  populateReportWithArtifactHash,
  updateReportTimestamps,
  generateWeightedControlScores,
  updateBreakdownFromControls,
  MockReport,
} from '@/data/mock-reports';
import DotGrid from '@/components/ui/DotGrid';
import { generateComplianceReportPDF } from '@/lib/pdf-report-generator';

// Bridge API configuration
const BRIDGE_API_URL = import.meta.env.VITE_BRIDGE_API_URL || 'https://report-bridge-apis-production.up.railway.app';
const BRIDGE_API_KEY = import.meta.env.VITE_BRIDGE_API_KEY || '';

async function postReportToBridge(hash: string, report: MockReport): Promise<boolean> {
  try {
    if (!BRIDGE_API_KEY) {
      console.warn('[bridge] VITE_BRIDGE_API_KEY is empty - report will not be stored');
    }
    const response = await fetch(`${BRIDGE_API_URL}/reports/${hash}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': BRIDGE_API_KEY,
      },
      body: JSON.stringify(report),
    });
    if (!response.ok) {
      let body = '';
      try {
        body = await response.text();
      } catch {
        body = '';
      }
      console.error('[bridge] Failed to store report', {
        url: `${BRIDGE_API_URL}/reports/${hash}`,
        status: response.status,
        statusText: response.statusText,
        body,
      });
      return false;
    }

    return true;
  } catch (error) {
    console.error('Failed to post report to bridge:', error);
    return false;
  }
}

type AssessmentStep = 'setup' | 'upload' | 'loading' | 'results';
type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
type ControlStatus = 'PASS' | 'FAIL' | 'MANUAL' | 'NOT_APPLICABLE';

interface UploadedArtifact {
  file: File;
  apiResponse: ArtifactUploadResponse | null;
  status: 'uploading' | 'parsing' | 'ready' | 'error';
  fileContent: string;
  insights: string[];
}


// Report stored indicator
interface ReportStatus {
  stored: boolean;
  reportUrl?: string;
}

function StatusBadge({ status }: { status: string }) {
  const variants: Record<string, { className: string; icon: React.ReactNode }> = {
    PASS: { className: 'bg-green-500/20 text-green-400 border-green-500/30', icon: <CheckCircle2 className="w-3 h-3" /> },
    FAIL: { className: 'bg-red-500/20 text-red-400 border-red-500/30', icon: <XCircle className="w-3 h-3" /> },
    PARTIAL: { className: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30', icon: <AlertTriangle className="w-3 h-3" /> },
    MANUAL: { className: 'bg-blue-500/20 text-blue-400 border-blue-500/30', icon: <HelpCircle className="w-3 h-3" /> },
    NOT_APPLICABLE: { className: 'bg-gray-500/20 text-gray-400 border-gray-500/30', icon: <HelpCircle className="w-3 h-3" /> },
    OPEN: { className: 'bg-red-500/20 text-red-400 border-red-500/30', icon: <AlertCircle className="w-3 h-3" /> },
    MITIGATED: { className: 'bg-green-500/20 text-green-400 border-green-500/30', icon: <CheckCircle2 className="w-3 h-3" /> },
    CLOSED: { className: 'bg-gray-500/20 text-gray-400 border-gray-500/30', icon: <Lock className="w-3 h-3" /> },
  };
  const v = variants[status] || variants.MANUAL;
  return <Badge variant="outline" className={`${v.className} gap-1 font-medium`}>{v.icon}{status}</Badge>;
}

function SeverityBadge({ severity }: { severity: Severity }) {
  const colors: Record<Severity, string> = {
    CRITICAL: 'bg-red-600/30 text-red-300 border-red-500/40',
    HIGH: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
    MEDIUM: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
    LOW: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
  };
  return <Badge variant="outline" className={`${colors[severity]} font-medium text-xs`}>{severity}</Badge>;
}

function PremiumLoader({ progress }: { progress: number }) {
  const messages = [
    'Initializing compliance engine...',
    'Connecting to regulatory database...',
    'Parsing artifact structure...',
    'Analyzing access control patterns...',
    'Evaluating encryption standards...',
    'Scanning for vulnerabilities...',
    'Cross-referencing SEC requirements...',
    'Checking regulatory requirements...',
    'Generating control assessments...',
    'Computing weighted scores...',
    'Compiling findings report...',
    'Finalizing assessment...',
  ];
  const msgIndex = Math.min(Math.floor(progress / 9), messages.length - 1);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      {/* Dark overlay with blur */}
      <div className="absolute inset-0 bg-black/95 backdrop-blur-2xl" />

      {/* Animated background glow */}
      <div className="absolute inset-0 overflow-hidden">
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full opacity-20"
          style={{
            background: 'radial-gradient(circle, rgba(59,130,246,0.5) 0%, rgba(139,92,246,0.3) 40%, transparent 70%)',
            animation: 'pulse 3s ease-in-out infinite',
          }}
        />
      </div>

      <div className="relative max-w-lg w-full mx-6">
        {/* Main loader card */}
        <div className="relative p-8 rounded-3xl bg-white/5 border border-white/10 backdrop-blur-xl shadow-2xl">
          <div className="text-center mb-8">
            {/* Animated shield icon with circular progress */}
            <div className="relative inline-flex items-center justify-center w-28 h-28 mb-6">
              <div className="absolute inset-0 rounded-full border-2 border-white/10" />
              <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50" cy="50" r="46"
                  fill="none"
                  stroke="url(#loaderGradient)"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={`${progress * 2.89} 289`}
                  style={{ transition: 'stroke-dasharray 0.5s ease-out' }}
                />
                <defs>
                  <linearGradient id="loaderGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#3B82F6" />
                    <stop offset="50%" stopColor="#8B5CF6" />
                    <stop offset="100%" stopColor="#EC4899" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute inset-4 rounded-full bg-gradient-to-br from-white/10 to-transparent" />
              <Shield className="w-12 h-12 text-white" />
            </div>

            <h2 className="text-2xl font-bold text-white mb-2">Running Assessment</h2>
            <p className="text-white/60 text-sm h-5 transition-opacity duration-300">{messages[msgIndex]}</p>
          </div>

          <div className="space-y-4">
            <div className="flex justify-between text-sm">
              <span className="text-white/60">Analysis Progress</span>
              <span className="text-white font-semibold tabular-nums">{Math.round(progress)}%</span>
            </div>

            {/* Smooth progress bar */}
            <div className="h-2.5 bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500 ease-out"
                style={{
                  width: `${progress}%`,
                  background: 'linear-gradient(90deg, #3B82F6, #8B5CF6, #EC4899)',
                }}
              />
            </div>

            {/* Status indicators */}
            <div className="flex items-center justify-center gap-3 pt-2">
              <div className="flex items-center gap-2 text-white/40 text-xs">
                <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                <span>Analyzing artifact</span>
              </div>
              <span className="text-white/20">•</span>
              <div className="flex items-center gap-2 text-white/40 text-xs">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>12 controls</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function RegulationsPortal() {
  const [step, setStep] = useState<AssessmentStep>('setup');
  const [selectedReg, setSelectedReg] = useState<string>('REG-SP');
  const [artifact, setArtifact] = useState<UploadedArtifact | null>(null);
  const [uploadInputMode, setUploadInputMode] = useState<'upload' | 'paste'>('upload');
  const [pasteType, setPasteType] = useState<'smart_contract' | 'sbom'>('smart_contract');
  const [pastedArtifact, setPastedArtifact] = useState<string>('');
  const [detailedReport, setDetailedReport] = useState<MockReport | null>(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [copied, setCopied] = useState(false);
  const [reportStatus, setReportStatus] = useState<ReportStatus>({ stored: false });
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const validateArtifactInput = useCallback((fileName: string, content: string): string | null => {
    const lower = fileName.toLowerCase();

    const looksLikeSmartContract =
      content.includes('pragma solidity') ||
      content.includes('contract ') ||
      content.includes('function ') ||
      content.includes('onlyOwner') ||
      content.includes('require(');

    const looksLikeSbom = (() => {
      if (!lower.endsWith('.json')) return false;
      try {
        const json = JSON.parse(content);
        return Boolean(json?.spdxVersion || json?.bomFormat);
      } catch {
        return false;
      }
    })();

    if (lower.endsWith('.sol')) {
      if (!looksLikeSmartContract) return 'File extension is .sol but content does not look like smart contract source code.';
      return null;
    }

    if (lower.endsWith('.json')) {
      if (!looksLikeSbom) return 'JSON uploaded, but it does not look like an SBOM (missing SPDX/CycloneDX fields).';
      return null;
    }

    if (lower.endsWith('.txt')) {
      if (looksLikeSmartContract) return null;
      return 'Only Smart Contract (.sol/.txt) or SBOM (.json) artifacts are supported.';
    }

    return 'Only Smart Contract (.sol/.txt) or SBOM (.json) artifacts are supported.';
  }, []);

  const handleSingleFileUpload = useCallback(async (file: File) => {
    setArtifact({
      file,
      apiResponse: null,
      status: 'uploading',
      fileContent: '',
      insights: [],
    });

    try {
      // Read file content
      const content = await file.text();
      const truncatedContent = content.length > 2000 ? content.slice(0, 2000) + '\n...[truncated]' : content;

      const validationError = validateArtifactInput(file.name, content);
      if (validationError) {
        setArtifact(prev => prev ? { ...prev, status: 'error', fileContent: truncatedContent, insights: [validationError] } : null);
        return;
      }

      // Generate insights based on content
      const insights: string[] = [];
      if (content.includes('function') || content.includes('contract')) {
        insights.push('Smart contract structure detected');
      }
      if (content.includes('pragma solidity')) {
        insights.push('Compiler pragma directive found');
      }
      if (content.includes('onlyOwner') || content.includes('require(msg.sender')) {
        insights.push('Access control modifiers identified');
      }
      if (content.includes('event ') || content.includes('emit ')) {
        insights.push('Event emissions for audit logging present');
      }
      if (content.includes('mapping') || content.includes('struct')) {
        insights.push('Complex data structures defined');
      }
      if (file.name.endsWith('.json')) {
        try {
          const json = JSON.parse(content);
          if (json.spdxVersion || json.bomFormat) {
            insights.push('SBOM format detected (SPDX/CycloneDX)');
          }
          if (json.components || json.packages) {
            insights.push(`${(json.components || json.packages).length} components/packages listed`);
          }
        } catch {
          insights.push('JSON structure present');
        }
      }
      if (insights.length === 0) {
        insights.push('Artifact uploaded for analysis');
      }

      setArtifact(prev => prev ? { ...prev, status: 'parsing', fileContent: truncatedContent, insights } : null);

      // Upload to API
      const apiResponse = await uploadArtifactToAPI(file);

      setArtifact(prev => prev ? { ...prev, status: 'ready', apiResponse } : null);
    } catch (error) {
      console.error('Upload error:', error);
      setArtifact(prev => prev ? { ...prev, status: 'error' } : null);
    }
  }, [validateArtifactInput]);

  const handleFileUpload = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    await handleSingleFileUpload(files[0]);
  }, [handleSingleFileUpload]);

  const handlePasteArtifact = useCallback(async () => {
    const content = pastedArtifact.trim();
    if (!content) return;

    const filename = pasteType === 'sbom' ? 'pasted-sbom.json' : 'pasted-smartcontract.sol';
    const type = pasteType === 'sbom' ? 'application/json' : 'text/plain';
    const file = new File([content], filename, { type });
    await handleSingleFileUpload(file);
  }, [handleSingleFileUpload, pasteType, pastedArtifact]);

  const runAssessment = useCallback(async () => {
    if (!artifact?.apiResponse?.artifact_hash) return;

    setStep('loading');
    setLoadingProgress(0);
    setReportStatus({ stored: false });

    // Simulate 12-15 second loading with smooth eased progress
    const duration = 12000 + Math.random() * 3000;
    const startTime = Date.now();

    // Easing function for smoother progress
    const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

    const updateProgress = () => {
      const elapsed = Date.now() - startTime;
      const linearProgress = Math.min(elapsed / duration, 1);
      // Apply easing for smoother, more natural progress
      const easedProgress = easeOutCubic(linearProgress) * 100;
      setLoadingProgress(easedProgress);

      if (linearProgress < 1) {
        requestAnimationFrame(updateProgress);
      } else {
        // Get random detailed mock report and populate with artifact hash
        const baseReport = getRandomMockReport();
        const reportWithHash = populateReportWithArtifactHash(baseReport, artifact.apiResponse!.artifact_hash);
        const reportWithTimestamps = updateReportTimestamps(reportWithHash);

        // Generate weighted control scores that match the target overall score
        const weightedControls = generateWeightedControlScores(
          reportWithTimestamps.controls,
          reportWithTimestamps.overall.score
        );

        // Update breakdown based on new control statuses
        const updatedBreakdown = updateBreakdownFromControls(weightedControls);

        // Create final report with weighted scores and updated breakdown
        const finalReport: MockReport = {
          ...reportWithTimestamps,
          controls: weightedControls,
          breakdown: updatedBreakdown,
          regulation: {
            ...reportWithTimestamps.regulation,
            code: selectedReg,
            displayName: selectedReg === 'REG-SP'
              ? 'SEC Regulation S-P (Safeguards Rule)'
              : 'SEC Regulation S-ID (Identity Theft Red Flags Rule)',
          },
        };

        setDetailedReport(finalReport);
        setStep('results');

        // Post report to bridge API in background
        postReportToBridge(artifact.apiResponse!.artifact_hash, finalReport).then(success => {
          if (success) {
            setReportStatus({
              stored: true,
              reportUrl: `${BRIDGE_API_URL}/reports/${artifact.apiResponse!.artifact_hash}`
            });
          }
        });
      }
    };

    requestAnimationFrame(updateProgress);
  }, [artifact, selectedReg]);

  const copyHash = useCallback(() => {
    if (artifact?.apiResponse?.artifact_hash) {
      navigator.clipboard.writeText(artifact.apiResponse.artifact_hash);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [artifact]);

  const downloadReport = async () => {
    if (!detailedReport || !artifact?.apiResponse) return;

    setIsGeneratingPdf(true);
    try {
      await generateComplianceReportPDF({
        report: detailedReport,
        artifactHash: artifact.apiResponse.artifact_hash,
        artifactFilename: artifact.file.name,
      }, 'download');
    } catch (error) {
      console.error('Failed to generate PDF:', error);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const resetAssessment = () => {
    setStep('setup');
    setArtifact(null);
    setDetailedReport(null);
    setActiveTab('overview');
    setLoadingProgress(0);
    setReportStatus({ stored: false });
  };

  return (
    <div className="relative min-h-screen overflow-hidden">
      {/* Fixed DotGrid Background */}
      <div className="fixed inset-0 z-0">
        <DotGrid />
      </div>

      {/* Dark vignette overlay */}
      <div className="fixed inset-0 z-[1] pointer-events-none bg-[radial-gradient(ellipse_at_center,transparent_0%,rgba(0,0,0,0.4)_100%)]" />

      {step === 'loading' && <PremiumLoader progress={loadingProgress} />}

      {/* Main content */}
      <div className="relative z-10 pt-24 pb-20 px-4 md:px-8">
        <div className="max-w-6xl mx-auto">
        <div className="mb-8 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 mb-4 text-sm font-medium rounded-full bg-white/5 border border-white/10 backdrop-blur-sm">
            <Sparkles className="w-4 h-4 text-white" />
            <span className="text-white/80">SEC Regulatory Compliance Assessment</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">Regulations Artifact Check Portal</h1>
          <p className="text-white/60 max-w-2xl mx-auto">Upload your artifact to assess compliance against SEC Regulation S-P or S-ID requirements.</p>
        </div>

        <div className="flex items-center justify-center gap-4 mb-10">
          {(['setup', 'upload', 'results'] as const).map((s, i) => (
            <React.Fragment key={s}>
              <div className={`flex items-center gap-2 px-4 py-2 rounded-full transition-all ${
                step === s || (step === 'loading' && s === 'results')
                  ? 'bg-white/10 border border-white/20 text-white'
                  : (step === 'upload' && i < 1) || (step === 'results' && i < 2) || (step === 'loading' && i < 2)
                    ? 'bg-white/5 text-white/60'
                    : 'bg-white/5 text-white/40'
              }`}>
                <span className="w-6 h-6 flex items-center justify-center rounded-full bg-white/10 text-xs font-bold">{i + 1}</span>
                <span className="text-sm font-medium capitalize">{s}</span>
              </div>
              {i < 2 && <ArrowRight className="w-4 h-4 text-white/30" />}
            </React.Fragment>
          ))}
        </div>

        {step === 'setup' && (
          <Card className="bg-white/[0.03] border-white/10 backdrop-blur-2xl shadow-2xl shadow-black/20 rounded-2xl overflow-hidden">
            <CardHeader className="border-b border-white/5 pb-6">
              <CardTitle className="text-white flex items-center gap-3 text-xl">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500/20 to-purple-500/20 flex items-center justify-center border border-white/10">
                  <Shield className="w-5 h-5 text-blue-400" />
                </div>
                Select Regulation
              </CardTitle>
              <CardDescription className="text-white/50 mt-2">Choose which SEC regulation to assess your artifact against</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <RadioGroup value={selectedReg} onValueChange={setSelectedReg} className="grid gap-4 md:grid-cols-2">
                <div className={`relative flex items-start gap-4 p-6 rounded-xl border cursor-pointer transition-all duration-300 ${selectedReg === 'REG-SP' ? 'bg-gradient-to-br from-blue-500/10 to-purple-500/5 border-blue-500/30 shadow-lg shadow-blue-500/10' : 'bg-white/[0.02] border-white/10 hover:border-white/20 hover:bg-white/[0.04]'}`}>
                  <RadioGroupItem value="REG-SP" id="reg-sp" className="mt-1" />
                  <Label htmlFor="reg-sp" className="cursor-pointer flex-1">
                    <div className="flex items-center gap-2.5 mb-3">
                      <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center">
                        <Shield className="w-4 h-4 text-blue-400" />
                      </div>
                      <span className="font-semibold text-white text-lg">SEC Regulation S-P</span>
                    </div>
                    <p className="text-sm text-white/50 mb-4 leading-relaxed">Safeguards Rule - Privacy of Consumer Financial Information</p>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="outline" className="border-white/20 text-white/60 text-xs">12 Controls</Badge>
                      <Badge variant="outline" className="border-white/20 text-white/60 text-xs">Data Protection</Badge>
                      <Badge variant="outline" className="border-white/20 text-white/60 text-xs">Access Control</Badge>
                    </div>
                  </Label>
                </div>
                <div className={`relative flex items-start gap-4 p-6 rounded-xl border cursor-pointer transition-all duration-300 ${selectedReg === 'REG-SID' ? 'bg-gradient-to-br from-orange-500/10 to-red-500/5 border-orange-500/30 shadow-lg shadow-orange-500/10' : 'bg-white/[0.02] border-white/10 hover:border-white/20 hover:bg-white/[0.04]'}`}>
                  <RadioGroupItem value="REG-SID" id="reg-sid" className="mt-1" />
                  <Label htmlFor="reg-sid" className="cursor-pointer flex-1">
                    <div className="flex items-center gap-2.5 mb-3">
                      <div className="w-8 h-8 rounded-lg bg-orange-500/20 flex items-center justify-center">
                        <AlertCircle className="w-4 h-4 text-orange-400" />
                      </div>
                      <span className="font-semibold text-white text-lg">SEC Regulation S-ID</span>
                    </div>
                    <p className="text-sm text-white/50 mb-4 leading-relaxed">Identity Theft Red Flags Rule - Identity Theft Prevention</p>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="outline" className="border-white/20 text-white/60 text-xs">12 Controls</Badge>
                      <Badge variant="outline" className="border-white/20 text-white/60 text-xs">Red Flag Detection</Badge>
                      <Badge variant="outline" className="border-white/20 text-white/60 text-xs">Identity Verification</Badge>
                    </div>
                  </Label>
                </div>
              </RadioGroup>
              <div className="flex justify-end pt-4">
                <Button onClick={() => setStep('upload')} className="bg-white text-black hover:bg-white/90 px-6 py-2.5 rounded-xl font-medium transition-all hover:shadow-lg hover:shadow-white/10">
                  Continue to Upload<ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {step === 'upload' && (
          <Card className="bg-white/[0.03] border-white/10 backdrop-blur-2xl shadow-2xl shadow-black/20 rounded-2xl overflow-hidden">
            <CardHeader className="border-b border-white/5 pb-6">
              <CardTitle className="text-white flex items-center gap-3 text-xl">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500/20 to-pink-500/20 flex items-center justify-center border border-white/10">
                  <Upload className="w-5 h-5 text-purple-400" />
                </div>
                Upload Artifact
              </CardTitle>
              <CardDescription className="text-white/50 mt-2">
                Upload a single Smart Contract or SBOM file, or paste the artifact content
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {!artifact ? (
                <Tabs value={uploadInputMode} onValueChange={(v) => setUploadInputMode(v as 'upload' | 'paste')} className="w-full">
                  <div className="flex items-center justify-between gap-3">
                    <TabsList className="bg-white/[0.03] border border-white/10 rounded-xl p-1">
                      <TabsTrigger value="upload" className="rounded-lg">Upload file</TabsTrigger>
                      <TabsTrigger value="paste" className="rounded-lg">Paste artifact</TabsTrigger>
                    </TabsList>
                    <div className="hidden md:flex items-center gap-2">
                      <Badge variant="outline" className="border-white/15 text-white/60 bg-white/[0.02]">Smart Contract: .sol / .txt</Badge>
                      <Badge variant="outline" className="border-white/15 text-white/60 bg-white/[0.02]">SBOM: .json (SPDX/CycloneDX)</Badge>
                    </div>
                  </div>

                  <TabsContent value="upload" className="mt-5">
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      onDragOver={e => { e.preventDefault(); e.currentTarget.classList.add('border-white/40', 'bg-white/[0.05]'); }}
                      onDragLeave={e => { e.currentTarget.classList.remove('border-white/40', 'bg-white/[0.05]'); }}
                      onDrop={e => { e.preventDefault(); e.currentTarget.classList.remove('border-white/40', 'bg-white/[0.05]'); handleFileUpload(e.dataTransfer.files); }}
                      className="border-2 border-dashed border-white/20 rounded-2xl p-12 text-center cursor-pointer hover:border-white/30 hover:bg-white/[0.02] transition-all duration-300"
                    >
                      <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-gradient-to-br from-white/5 to-white/10 flex items-center justify-center border border-white/10">
                        <Upload className="w-8 h-8 text-white/40" />
                      </div>
                      <p className="text-white font-medium text-lg mb-1">Drag & drop your artifact here</p>
                      <p className="text-white/40 text-sm mb-5">or click to browse</p>
                      <div className="flex items-center justify-center gap-2 text-xs text-white/35">
                        <span className="flex items-center gap-1"><FileCode className="w-3.5 h-3.5" /> Smart Contract</span>
                        <span className="text-white/20">|</span>
                        <span className="flex items-center gap-1"><FileJson className="w-3.5 h-3.5" /> SBOM</span>
                      </div>
                      <input ref={fileInputRef} type="file" accept=".sol,.txt,.json" onChange={e => handleFileUpload(e.target.files)} className="hidden" />
                    </div>
                  </TabsContent>

                  <TabsContent value="paste" className="mt-5 space-y-4">
                    <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10">
                      <div className="flex items-center justify-between gap-4 mb-4">
                        <p className="text-white/70 text-sm">Paste smart contract source code or an SBOM JSON (SPDX/CycloneDX)</p>
                        <RadioGroup value={pasteType} onValueChange={(v) => setPasteType(v as 'smart_contract' | 'sbom')} className="flex items-center gap-3">
                          <div className="flex items-center gap-2">
                            <RadioGroupItem value="smart_contract" id="paste-smart-contract" />
                            <Label htmlFor="paste-smart-contract" className="text-white/70 text-sm">Smart Contract</Label>
                          </div>
                          <div className="flex items-center gap-2">
                            <RadioGroupItem value="sbom" id="paste-sbom" />
                            <Label htmlFor="paste-sbom" className="text-white/70 text-sm">SBOM</Label>
                          </div>
                        </RadioGroup>
                      </div>

                      <Textarea
                        value={pastedArtifact}
                        onChange={(e) => setPastedArtifact(e.target.value)}
                        placeholder={pasteType === 'sbom' ? '{\n  "bomFormat": "CycloneDX",\n  ...\n}' : 'contract MyContract {\n  // paste your contract here\n}'}
                        className="min-h-[220px] bg-black/20 border-white/10 text-white placeholder:text-white/30"
                      />

                      <div className="flex justify-end pt-4">
                        <Button
                          onClick={handlePasteArtifact}
                          disabled={!pastedArtifact.trim()}
                          className="bg-white text-black hover:bg-white/90 px-6 py-2.5 rounded-xl font-medium transition-all hover:shadow-lg hover:shadow-white/10"
                        >
                          Use pasted artifact
                        </Button>
                      </div>
                    </div>
                  </TabsContent>
                </Tabs>
              ) : (
                <div className="space-y-4">
                  {/* Artifact Info Card */}
                  <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/10">
                    <div className="flex items-start justify-between gap-4 mb-4">
                      <div className="flex items-center gap-3">
                        {artifact.file.name.endsWith('.json') ? <FileJson className="w-10 h-10 text-green-400" /> : <FileCode className="w-10 h-10 text-blue-400" />}
                        <div>
                          <p className="font-semibold text-white">{artifact.file.name}</p>
                          <p className="text-sm text-white/50">{(artifact.file.size / 1024).toFixed(1)} KB</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {artifact.status === 'uploading' && (
                          <Badge variant="outline" className="border-blue-500/30 bg-blue-500/10 text-blue-400">
                            <Loader2 className="w-3 h-3 mr-1 animate-spin" />Uploading...
                          </Badge>
                        )}
                        {artifact.status === 'parsing' && (
                          <Badge variant="outline" className="border-yellow-500/30 bg-yellow-500/10 text-yellow-400">
                            <Loader2 className="w-3 h-3 mr-1 animate-spin" />Parsing...
                          </Badge>
                        )}
                        {artifact.status === 'ready' && (
                          <Badge variant="outline" className="border-green-500/30 bg-green-500/10 text-green-400">
                            <CheckCircle2 className="w-3 h-3 mr-1" />Ready
                          </Badge>
                        )}
                        {artifact.status === 'error' && (
                          <Badge variant="outline" className="border-red-500/30 bg-red-500/10 text-red-400">
                            <XCircle className="w-3 h-3 mr-1" />Error
                          </Badge>
                        )}
                        <Button variant="ghost" size="sm" onClick={() => setArtifact(null)} className="text-white/50 hover:text-red-400 hover:bg-red-500/10">
                          <XCircle className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>

                    {/* Hash Display */}
                    {artifact.apiResponse && (
                      <div className="flex items-center gap-3 p-3 rounded-lg bg-white/5 border border-white/10 mb-4">
                        <Hash className="w-5 h-5 text-white/60 shrink-0" />
                        <code className="text-sm text-white/80 font-mono flex-1 truncate">{artifact.apiResponse.artifact_hash}</code>
                        <Button variant="ghost" size="sm" onClick={copyHash} className="shrink-0 text-white/60 hover:text-white">
                          {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
                        </Button>
                      </div>
                    )}

                    {/* Insights */}
                    {artifact.insights.length > 0 && (
                      <div className="mb-4">
                        <p className="text-sm font-medium text-white/70 mb-2 flex items-center gap-2"><Eye className="w-4 h-4" />Artifact Insights</p>
                        <div className="flex flex-wrap gap-2">
                          {artifact.insights.map((insight, i) => (
                            <Badge key={i} variant="outline" className="border-white/20 text-white/70 text-xs">{insight}</Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* File Content Preview */}
                    {artifact.fileContent && (
                      <div>
                        <p className="text-sm font-medium text-white/70 mb-2 flex items-center gap-2"><FileText className="w-4 h-4" />Content Preview</p>
                        <div className="p-3 rounded-lg bg-black/30 border border-white/10 max-h-48 overflow-auto">
                          <pre className="text-xs text-white/60 font-mono whitespace-pre-wrap">{artifact.fileContent}</pre>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* API Response Details */}
                  {artifact.apiResponse && (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div className="p-3 rounded-lg bg-white/5 border border-white/10">
                        <p className="text-xs text-white/50 mb-1">Type</p>
                        <p className="text-sm font-medium text-white">{artifact.apiResponse.type}</p>
                      </div>
                      <div className="p-3 rounded-lg bg-white/5 border border-white/10">
                        <p className="text-xs text-white/50 mb-1">Status</p>
                        <p className="text-sm font-medium text-white">{artifact.apiResponse.status}</p>
                      </div>
                      <div className="p-3 rounded-lg bg-white/5 border border-white/10">
                        <p className="text-xs text-white/50 mb-1">Dependencies</p>
                        <p className="text-sm font-medium text-white">{artifact.apiResponse.dependencies_count}</p>
                      </div>
                      <div className="p-3 rounded-lg bg-white/5 border border-white/10">
                        <p className="text-xs text-white/50 mb-1">Artifact ID</p>
                        <p className="text-sm font-medium text-white truncate">{artifact.apiResponse.artifact_id.slice(0, 8)}...</p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-between pt-4">
                <Button variant="outline" onClick={() => { setStep('setup'); setArtifact(null); }} className="border-white/20 text-white hover:bg-white/10">
                  <ArrowLeft className="w-4 h-4 mr-2" />Back
                </Button>
                <Button
                  onClick={runAssessment}
                  disabled={!artifact || artifact.status !== 'ready' || !artifact.apiResponse?.artifact_hash}
                  className={`px-6 py-2.5 rounded-xl font-medium transition-all ${
                    artifact?.status === 'ready' && artifact?.apiResponse?.artifact_hash
                      ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:from-blue-500 hover:to-purple-500 shadow-lg shadow-purple-500/20 hover:shadow-purple-500/30'
                      : 'bg-white/10 text-white/40 cursor-not-allowed'
                  }`}
                >
                  <Zap className="w-4 h-4 mr-2" />Run Assessment
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {step === 'results' && detailedReport && artifact?.apiResponse && (
          <div className="space-y-8">
            {/* Report Header Card */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-white/[0.05] to-white/[0.02] border border-white/10 backdrop-blur-2xl p-8">
              <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-br from-blue-500/10 to-purple-500/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />

              <div className="relative flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
                <div className="flex items-center gap-6">
                  {/* Score Ring */}
                  <div className="relative w-32 h-32">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                      <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="8" />
                      <circle
                        cx="50" cy="50" r="42"
                        fill="none"
                        stroke={detailedReport.overall.score >= 80 ? '#10B981' : detailedReport.overall.score >= 60 ? '#F59E0B' : '#EF4444'}
                        strokeWidth="8"
                        strokeLinecap="round"
                        strokeDasharray={`${detailedReport.overall.score * 2.64} 264`}
                        style={{ transition: 'stroke-dasharray 1s ease-out' }}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-3xl font-bold text-white">{detailedReport.overall.score}</span>
                      <span className="text-xs text-white/50">/ 100</span>
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-3 mb-2">
                      <StatusBadge status={detailedReport.overall.status} />
                      <Badge variant="outline" className="border-white/20 text-white/60">{detailedReport.overall.grade}</Badge>
                    </div>
                    <h2 className="text-2xl font-bold text-white mb-1">Compliance Report</h2>
                    <p className="text-white/50 text-sm max-w-md">{detailedReport.overall.summary.slice(0, 100)}...</p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <Button variant="outline" size="sm" onClick={copyHash} className="border-white/20 text-white hover:bg-white/10 rounded-xl">
                    {copied ? <><Check className="w-4 h-4 mr-2 text-emerald-400" />Copied!</> : <><Copy className="w-4 h-4 mr-2" />Copy Hash</>}
                  </Button>
                  <Button onClick={downloadReport} disabled={isGeneratingPdf} className="bg-white text-black hover:bg-white/90 rounded-xl">
                    {isGeneratingPdf ? (
                      <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Generating...</>
                    ) : (
                      <><Download className="w-4 h-4 mr-2" />Download Report</>
                    )}
                  </Button>
                </div>
              </div>

              {/* Artifact Hash Banner */}
              <div className="mt-6 p-4 rounded-xl bg-black/20 border border-white/10 flex items-center gap-4">
                <Hash className="w-5 h-5 text-white/40 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-white/40 mb-0.5">Artifact Hash (save for your records)</p>
                  <code className="text-sm text-white/80 font-mono block truncate">{artifact.apiResponse.artifact_hash}</code>
                </div>
                {reportStatus.stored && (
                  <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-400 shrink-0">
                    <CheckCircle2 className="w-3 h-3 mr-1" />Stored
                  </Badge>
                )}
              </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Card className="bg-white/[0.03] border-white/10 backdrop-blur-xl rounded-2xl overflow-hidden">
                <CardContent className="p-5">
                  <div className="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center mb-3">
                    <Shield className="w-5 h-5 text-blue-400" />
                  </div>
                  <p className="text-3xl font-bold text-white mb-1">{detailedReport.breakdown.total}</p>
                  <p className="text-sm text-white/50">Total Controls</p>
                </CardContent>
              </Card>
              <Card className="bg-white/[0.03] border-white/10 backdrop-blur-xl rounded-2xl overflow-hidden">
                <CardContent className="p-5">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center mb-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  </div>
                  <p className="text-3xl font-bold text-white mb-1">{detailedReport.breakdown.pass}</p>
                  <p className="text-sm text-white/50">Passed</p>
                </CardContent>
              </Card>
              <Card className="bg-white/[0.03] border-white/10 backdrop-blur-xl rounded-2xl overflow-hidden">
                <CardContent className="p-5">
                  <div className="w-10 h-10 rounded-xl bg-red-500/20 flex items-center justify-center mb-3">
                    <XCircle className="w-5 h-5 text-red-400" />
                  </div>
                  <p className="text-3xl font-bold text-white mb-1">{detailedReport.breakdown.fail}</p>
                  <p className="text-sm text-white/50">Failed</p>
                </CardContent>
              </Card>
              <Card className="bg-white/[0.03] border-white/10 backdrop-blur-xl rounded-2xl overflow-hidden">
                <CardContent className="p-5">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center mb-3">
                    <HelpCircle className="w-5 h-5 text-amber-400" />
                  </div>
                  <p className="text-3xl font-bold text-white mb-1">{detailedReport.breakdown.manual}</p>
                  <p className="text-sm text-white/50">Manual Review</p>
                </CardContent>
              </Card>
            </div>

            {/* Main Content Tabs */}
            <Card className="bg-white/[0.03] border-white/10 backdrop-blur-2xl rounded-2xl overflow-hidden">
              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <CardHeader className="border-b border-white/5 pb-0 pt-4 px-6">
                  <TabsList className="bg-white/5 border border-white/10 p-1 rounded-xl">
                    <TabsTrigger value="overview" className="data-[state=active]:bg-white/10 rounded-lg px-4">Overview</TabsTrigger>
                    <TabsTrigger value="controls" className="data-[state=active]:bg-white/10 rounded-lg px-4">Controls ({detailedReport.controls.length})</TabsTrigger>
                    <TabsTrigger value="findings" className="data-[state=active]:bg-white/10 rounded-lg px-4">Findings ({detailedReport.findings.length})</TabsTrigger>
                    <TabsTrigger value="evidence" className="data-[state=active]:bg-white/10 rounded-lg px-4">Evidence</TabsTrigger>
                    {detailedReport.redFlags.length > 0 && (
                      <TabsTrigger value="redflags" className="data-[state=active]:bg-white/10 rounded-lg px-4">
                        Red Flags ({detailedReport.redFlags.length})
                      </TabsTrigger>
                    )}
                  </TabsList>
                </CardHeader>
                <CardContent className="p-6">
                  <TabsContent value="overview" className="mt-0 space-y-6">
                    <div>
                      <h3 className="text-white font-semibold mb-3 flex items-center gap-2"><FileText className="w-4 h-4" />Assessed Artifact</h3>
                      <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                        <div className="flex items-center gap-3 mb-3">
                          {artifact.file.name.endsWith('.json') ? <FileJson className="w-6 h-6 text-green-400" /> : <FileCode className="w-6 h-6 text-blue-400" />}
                          <div>
                            <p className="font-medium text-white">{artifact.file.name}</p>
                            <p className="text-xs text-white/50">{artifact.apiResponse.type}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/5">
                          <Hash className="w-4 h-4 text-white/50" />
                          <code className="text-xs text-white/70 font-mono flex-1">{artifact.apiResponse.artifact_hash}</code>
                          <Button variant="ghost" size="sm" onClick={copyHash} className="h-6 w-6 p-0">
                            {copied ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3 text-white/50" />}
                          </Button>
                        </div>
                      </div>
                    </div>
                    {detailedReport.findings.length > 0 && (
                      <div>
                        <h3 className="text-white font-semibold mb-3 flex items-center gap-2"><AlertTriangle className="w-4 h-4" />Key Findings</h3>
                        <div className="space-y-3">
                          {detailedReport.findings.slice(0, 3).map(f => (
                            <div key={f.findingId} className="p-4 rounded-xl bg-white/5 border border-white/10">
                              <div className="flex items-start justify-between gap-4">
                                <div>
                                  <div className="flex items-center gap-2 mb-1"><SeverityBadge severity={f.severity} /><StatusBadge status={f.status} /></div>
                                  <p className="font-medium text-white">{f.title}</p>
                                  <p className="text-sm text-white/60 mt-1">{f.summary}</p>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                      <div className="grid gap-4 md:grid-cols-3 text-sm">
                        <div><p className="text-white/50 mb-1">Report ID</p><code className="text-white/80 font-mono text-xs">{detailedReport.reportId}</code></div>
                        <div><p className="text-white/50 mb-1">Generated At</p><p className="text-white/80">{new Date(detailedReport.generatedAt).toLocaleString()}</p></div>
                        <div><p className="text-white/50 mb-1">Regulation</p><p className="text-white/80">{selectedReg}</p></div>
                      </div>
                    </div>
                  </TabsContent>

                  <TabsContent value="controls" className="mt-0">
                    <div className="mb-4">
                      <h3 className="text-white font-semibold mb-1">{detailedReport.regulation.displayName}</h3>
                      <p className="text-sm text-white/40">Detailed control assessment results</p>
                    </div>
                    <div className="space-y-2">
                      {detailedReport.controls.map(ctrl => (
                        <Collapsible key={ctrl.controlId}>
                          <CollapsibleTrigger className="w-full">
                            <div className="flex items-center justify-between p-4 rounded-xl bg-white/[0.03] border border-white/10 hover:bg-white/[0.05] transition-all">
                              <div className="flex items-center gap-4">
                                <StatusBadge status={ctrl.status} />
                                <div className="text-left">
                                  <p className="font-medium text-white">{ctrl.title}</p>
                                  <p className="text-xs text-white/40">{ctrl.controlId}</p>
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                <SeverityBadge severity={ctrl.severity} />
                                <Badge variant="outline" className="border-white/10 text-white/50 text-xs">{ctrl.automation}</Badge>
                                <div className={`w-14 text-right font-bold ${ctrl.score >= 80 ? 'text-emerald-400' : ctrl.score >= 50 ? 'text-amber-400' : 'text-red-400'}`}>
                                  {ctrl.score}
                                </div>
                                <ChevronDown className="w-4 h-4 text-white/30" />
                              </div>
                            </div>
                          </CollapsibleTrigger>
                          <CollapsibleContent>
                            <div className="p-5 mt-1 rounded-xl bg-white/[0.02] border border-white/10">
                              <p className="text-white/60 text-sm mb-4">{ctrl.rationale}</p>
                              {ctrl.evidenceRefs.length > 0 && (
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs text-white/40">Evidence:</span>
                                  {ctrl.evidenceRefs.map(e => (
                                    <Badge key={e} variant="outline" className="border-white/10 text-white/50 text-xs">{e}</Badge>
                                  ))}
                                </div>
                              )}
                            </div>
                          </CollapsibleContent>
                        </Collapsible>
                      ))}
                    </div>
                  </TabsContent>

                  <TabsContent value="findings" className="mt-0 space-y-4">
                    {detailedReport.findings.length === 0 ? (
                      <div className="text-center py-10 text-white/50"><CheckCircle2 className="w-10 h-10 mx-auto mb-3 text-green-400" /><p>No findings detected</p></div>
                    ) : detailedReport.findings.map(f => (
                      <div key={f.findingId} className="p-5 rounded-xl bg-white/5 border border-white/10">
                        <div className="flex items-start justify-between gap-4 mb-3">
                          <div className="flex items-center gap-2"><SeverityBadge severity={f.severity} /><StatusBadge status={f.status} /></div>
                          <code className="text-xs text-white/40">{f.findingId}</code>
                        </div>
                        <h4 className="text-white font-semibold mb-2">{f.title}</h4>
                        <p className="text-white/60 text-sm mb-4">{f.summary}</p>
                        <div className="p-4 rounded-lg bg-white/5 border border-white/10">
                          <p className="text-white/80 font-medium text-sm mb-2">{f.recommendation.shortFix}</p>
                          <ul className="list-disc list-inside text-white/60 text-sm space-y-1">{f.recommendation.steps.map((s, i) => <li key={i}>{s}</li>)}</ul>
                        </div>
                      </div>
                    ))}
                  </TabsContent>

                  <TabsContent value="evidence" className="mt-0 space-y-3">
                    {detailedReport.evidence.length === 0 ? (
                      <div className="text-center py-10 text-white/50"><FileText className="w-10 h-10 mx-auto mb-3 text-white/30" /><p>No evidence collected</p></div>
                    ) : detailedReport.evidence.map(ev => (
                      <div key={ev.evidenceId} className="p-4 rounded-xl bg-white/5 border border-white/10">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <div className="flex items-center gap-2 mb-1"><Badge variant="outline" className="border-white/20 text-white/60 text-xs">{ev.type}</Badge><code className="text-xs text-white/40">{ev.evidenceId}</code></div>
                            <p className="font-medium text-white">{ev.title}</p>
                            <div className="flex items-center gap-2 mt-2 text-xs text-white/50"><Clock className="w-3 h-3" />{new Date(ev.createdAt).toLocaleString()}</div>
                          </div>
                          <div className="flex items-center gap-2 px-2 py-1 rounded bg-white/5"><Hash className="w-3 h-3 text-white/50" /><code className="text-xs text-white/60 font-mono max-w-[150px] truncate">{ev.artifactHash}</code></div>
                        </div>
                      </div>
                    ))}
                  </TabsContent>

                  <TabsContent value="redflags" className="mt-0 space-y-4">
                    {detailedReport.redFlags.map(rf => (
                      <div key={rf.redFlagId} className="p-5 rounded-xl bg-white/5 border border-white/10">
                        <div className="flex items-start justify-between gap-4 mb-3">
                          <div className="flex items-center gap-2"><SeverityBadge severity={rf.severity} /><StatusBadge status={rf.status} /><Badge variant="outline" className="border-white/20 text-white/60">{rf.type}</Badge></div>
                          <code className="text-xs text-white/40">{rf.redFlagId}</code>
                        </div>
                        <p className="text-white mb-3">{rf.description}</p>
                        <div className="flex items-center gap-2 text-xs text-white/50 mb-4"><Clock className="w-3 h-3" />Detected: {new Date(rf.detectedAt).toLocaleString()}</div>
                        <div className="p-3 rounded-lg bg-white/5 border border-white/10">
                          <p className="text-white/70 text-sm font-medium mb-2">Recommended Actions:</p>
                          <ul className="list-disc list-inside text-white/60 text-sm space-y-1">{rf.recommendedActions.map((a, i) => <li key={i}>{a}</li>)}</ul>
                        </div>
                      </div>
                    ))}
                  </TabsContent>
                </CardContent>
              </Tabs>
            </Card>

            <div className="flex justify-between">
              <Button variant="outline" onClick={resetAssessment} className="border-white/20 text-white hover:bg-white/10"><ArrowLeft className="w-4 h-4 mr-2" />New Assessment</Button>
              <Button onClick={downloadReport} disabled={isGeneratingPdf} className="bg-white text-black hover:bg-white/90">
                {isGeneratingPdf ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Generating...</> : <><Download className="w-4 h-4 mr-2" />Download Report</>}
              </Button>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
