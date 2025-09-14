import React, { useEffect, useRef, useState } from 'react';
import jsPDF from 'jspdf';
import { Upload, Shield, FileCheck, Download, ExternalLink, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { artifactsApi, verificationApi, BASE_URL } from '@/lib/api';

const CompanyPortal = () => {
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [artifactId, setArtifactId] = useState<string | null>(null);
  const [artifactHash, setArtifactHash] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<{ id: string; name: string }[]>([
    { id: 'default', name: 'NIST 800-53 Low (default)' },
  ]);
  const [complianceStandard, setComplianceStandard] = useState('default');
  // Provide a safe fallback so the UI remains usable if the backend list is empty
  const FALLBACK_PROFILES: { id: string; name: string }[] = [
    { id: 'default', name: 'NIST 800-53 Low (default)' },
  ];
  const [usedFallback, setUsedFallback] = useState(true);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [complianceScore, setComplianceScore] = useState<number | null>(null);
  const [verificationStatus, setVerificationStatus] = useState<'pending' | 'verified' | 'failed' | null>(null);
  const [statusData, setStatusData] = useState<any | null>(null);
  const pollingRef = useRef<number | null>(null);
  const [shouldPoll, setShouldPoll] = useState(false);
  const { toast } = useToast();
  const [pasteJson, setPasteJson] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'file' | 'paste'>('file');
  // Findings state
  const [findings, setFindings] = useState<any[]>([]);
  const [controlsPassed, setControlsPassed] = useState<number | null>(null);
  const [controlsFailed, setControlsFailed] = useState<number | null>(null);
  // Debug option: allow skipping oracle submission
  const [skipOracle, setSkipOracle] = useState(false);
  // OSCAL links (fields may be absent; mark optional to avoid type errors)
  const [oscalLinks, setOscalLinks] = useState<null | {
    directory_cid?: string;
    directory_url?: string;
    component_definition?: string;
    assessment_plan?: string;
    assessment_results?: string;
    poam?: string;
  }>(null);
  // Only show final Verified UI when reports are actually available
  const [reportsReady, setReportsReady] = useState(false);
  const reportsRetryRef = useRef<number | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const NETWORK_BASE = 'https://testnet.explorer.perawallet.app';
  // Feature flag: disable HTML index scraping if needed
  const DISABLE_INDEX_SCRAPE = (import.meta as any)?.env?.VITE_DISABLE_INDEX_SCRAPE === 'true';
  // Track verification request id for downloads
  const [requestId, setRequestId] = useState<string | null>(null);
  // Summary polling ref
  const summaryRef = useRef<number | null>(null);
  // Estimated read time (minutes) for assessment results
  const [readMinutes, setReadMinutes] = useState<number | null>(null);
  // Live summary payload to render steps and status
  const [summary, setSummary] = useState<any | null>(null);
  // When summary says completed but no OSCAL URLs/CIDs, stop polling and show message
  const [reportsUnavailable, setReportsUnavailable] = useState<string | null>(null);
  const noUrlCompletedRef = useRef(0);

  // Shared util: copy text and notify
  const copyToClipboard = async (label: string, value?: string | null) => {
    try {
      if (!value) return;
      await navigator.clipboard.writeText(value);
      toast({ title: 'Copied', description: `${label} copied to clipboard` });
    } catch (e) {
      toast({ title: 'Copy failed', description: String(e), variant: 'destructive' });
    }
  };

  // Poll verification summary to pick up directory_url quickly and update tx info
  const startSummaryPolling = (hash: string | null) => {
    if (!hash) return;
    // Clear any prior
    if (summaryRef.current) { window.clearTimeout(summaryRef.current); summaryRef.current = null; }
    noUrlCompletedRef.current = 0;
    const loop = async () => {
      try {
        const s = await verificationApi.summary(hash);
        // Update tx/link state opportunistically
        setStatusData((prev: any) => ({
          ...(prev || {}),
          registry_app_id: s?.chain?.registry_app_id ?? prev?.registry_app_id,
          registry_tx_id: s?.chain?.registry_tx_id ?? prev?.registry_tx_id,
          registry_tx_url: s?.chain?.registry_tx_url ?? prev?.registry_tx_url,
          oracle_tx_id: s?.chain?.oracle_tx_id ?? prev?.oracle_tx_id,
          oracle_tx_url: s?.chain?.oracle_tx_url ?? prev?.oracle_tx_url,
        }));
        if ((s as any)?.request_id && !requestId) {
          try { setRequestId((s as any).request_id); } catch {}
        }
        setSummary(s as any);
        // If Summary includes score and control counts, surface them early (accept number or string)
        try {
          const ai: any = (s as any)?.ai || {};
          const toNum = (v: any) => (typeof v === 'number' ? v : (typeof v === 'string' ? parseFloat(String(v).replace('%', '')) : null));
          const toInt = (v: any) => (typeof v === 'number' ? v : (typeof v === 'string' ? parseInt(v, 10) : null));
          const earlyScore = toNum(ai.score) ?? toNum((s as any)?.score) ?? toNum((s as any)?.results?.score) ?? toNum((s as any)?.overall?.score);
          if (earlyScore !== null && !Number.isNaN(earlyScore)) setComplianceScore(earlyScore);
          const p = toInt(ai.controls_passed ?? (s as any)?.results?.controls_passed ?? (s as any)?.overall?.passed);
          const f = toInt(ai.controls_failed ?? (s as any)?.results?.controls_failed ?? (s as any)?.overall?.failed);
          if (p !== null && !Number.isNaN(p)) setControlsPassed(p);
          if (f !== null && !Number.isNaN(f)) setControlsFailed(f);
        } catch {}
        // Prefer bundle -> verified -> initial URLs; handle multiple shapes and CID-only cases
        const os = (s as any)?.oscal || {};
        const pick = (...vals: Array<any>) => vals.find((v) => typeof v === 'string' && v);
        let dirUrl = pick(
          os.directory_url,
          os.bundle_url,
          os.verified_url,
          os.initial_url,
          os.bundle?.directory_url,
          os.verified?.directory_url,
          os.initial?.directory_url,
        ) || null;
        if (!dirUrl) {
          const cid = pick(
            os.directory_cid,
            os.bundle_cid,
            os.verified_cid,
            os.initial_cid,
            os.bundle?.cid,
            os.verified?.cid,
            os.initial?.cid,
          );
          if (cid) dirUrl = `https://gateway.pinata.cloud/ipfs/${cid}`;
        }
        if (dirUrl) {
          setOscalLinks({ directory_url: dirUrl });
          // Kick findings load from this directory
          try { await loadFindings(hash); } catch {}
        }
        // Stop when completed and we have a directory_url
        if ((s?.overall_status === 'completed') && dirUrl) {
          summaryRef.current = null;
          return;
        }
        // If completed but no URLs or CIDs, stop after a few cycles and show message
        if ((s?.overall_status === 'completed') && !dirUrl) {
          const hasAnyCid = !!(s?.oscal?.bundle_cid || s?.oscal?.verified_cid || s?.oscal?.initial_cid);
          if (!hasAnyCid) {
            noUrlCompletedRef.current += 1;
            if (noUrlCompletedRef.current >= 6) { // ~15s at 2.5s interval
              setReportsUnavailable('Verification completed, but no OSCAL outputs were published for this artifact.');
              summaryRef.current = null;
              return;
            }
          }
        }
      } catch {}
      summaryRef.current = window.setTimeout(loop, 2500) as any;
    };
    summaryRef.current = window.setTimeout(loop, 0) as any;
  };

  // Download all verification files using request_id download links
  const downloadAllVerificationFiles = async () => {
    if (!requestId) {
      toast({ title: 'No request id', description: 'Start verification to obtain download links', variant: 'destructive' });
      return;
    }
    try {
      const dl = await verificationApi.downloadByRequest(requestId);
      const allUrl = dl?.download_links?.all;
      if (allUrl) {
        try {
          await downloadUrlAs(allUrl, `verification-${requestId}.zip`);
          toast({ title: 'Download started', description: 'All verification files are downloading.' });
          return;
        } catch {}
      }
      // Fallback: download individual if present
      const entries = Object.entries(dl?.download_links || {}).filter(([k, v]) => k !== 'all' && !!v) as Array<[string, string]>;
      if (entries.length === 0) {
        toast({ title: 'No files available', description: 'Links not returned by backend yet', variant: 'destructive' });
        return;
      }
      const successes: string[] = [];
      const failures: string[] = [];
      for (const [name, url] of entries) {
        try {
          await downloadUrlAs(url, `${name}.json`);
          successes.push(name);
        } catch {
          failures.push(name);
        }
      }
      if (successes.length) {
        toast({ title: 'Download complete', description: `${successes.length} file(s) downloaded${failures.length ? `, ${failures.length} failed` : ''}` });
      } else {
        toast({ title: 'Download failed', description: `All downloads failed (${failures.join(', ')})`, variant: 'destructive' });
      }
    } catch (e) {
      toast({ title: 'Download failed', description: String(e), variant: 'destructive' });
    }
  };

  // Try to discover JSON files by fetching the directory index page and scraping anchor hrefs
  const discoverJsonFromIndex = async (dirUrl: string): Promise<string[]> => {
    const list: string[] = [];
    try {
      const gateways = alternateGateways(normalizeToHttpGateway(dirUrl));
      for (const gw of [dirUrl, ...gateways]) {
        try {
          const u = gw.endsWith('/') ? gw : gw + '/';
          // Fetch via backend proxy to avoid CORS blocks on HTML index
          const res = await fetch(toProxy(u));
          if (!res.ok) continue;
          const html = await res.text();
          // crude anchor href extraction
          const hrefs = Array.from(html.matchAll(/href\s*=\s*"([^"]+)"/gi)).map((m) => m[1]);
          for (const h of hrefs) {
            // Only consider .json files
            if (!/\.json(\?|#|$)/i.test(h)) continue;
            // Build absolute URL
            const abs = resolveUrl(h, u);
            list.push(abs);
          }
          if (list.length) break;
        } catch {}
      }
    } catch {}
    // Prioritize likely results filenames first
    const scored = list
      .map((url) => {
        const name = url.toLowerCase();
        let score = 0;
        if (name.includes('assessment') && name.includes('result')) score += 5;
        if (name.includes('oscal')) score += 2;
        if (name.endsWith('.json')) score += 1;
        return { url, score };
      })
      .sort((a, b) => b.score - a.score)
      .map((x) => x.url);
    try { console.debug('[ui] discovered json from index', { dirUrl, found: scored }); } catch {}
    return scored;
  };

  // Download helpers
  const saveBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };
  const downloadUrlAs = async (url: string, filename: string) => {
    url = normalizeToHttpGateway(url);
    // Try proxy first
    const tryFetch = async (u: string) => fetch(u, { mode: 'cors' as RequestMode });
    const tryAndSave = async (u: string) => {
      const res = await tryFetch(u);
      if (!res.ok) return false;
      const b = await res.blob();
      saveBlob(b, filename);
      return true;
    };

    const proxy = toProxy(url);
    if (!proxy.endsWith('/')) {
      try {
        const ok = await tryAndSave(proxy);
        if (ok) return;
      } catch {}
    }

    // Fall back to direct original URL
    try {
      const ok = await tryAndSave(url);
      if (ok) return;
    } catch {}

    // Try alternate gateways derived from the original
    try {
      const alts = alternateGateways(url);
      for (const a of alts) {
        try {
          const ok = await tryAndSave(a);
          if (ok) return;
        } catch {}
      }
    } catch {}

    throw new Error(`Failed to fetch ${filename}`);
  };

  // Convert a public IPFS gateway URL into our backend proxy URL
  const toProxy = (url: string) => {
    try {
      const m = url.match(/https?:\/\/[^/]+\/ipfs\/([^/]+)(?:\/(.*))?/);
      if (m) {
        const cid = m[1];
        const rest = m[2] || '';
        // When no path is provided, keep trailing slash so FastAPI matches empty path
        return rest
          ? `${BASE_URL}/api/v1/ipfs/fetch/${cid}/${rest}`
          : `${BASE_URL}/api/v1/ipfs/fetch/${cid}/`;
      }
    } catch {}
    return url;
  };

  // Normalize ipfs:// or bare CID to an HTTP gateway URL
  const normalizeToHttpGateway = (u: string) => {
    try {
      if (!u) return u as any;
      const isHttp = /^https?:\/\//i.test(u);
      const isIpfs = /^ipfs:\/\//i.test(u);
      if (isIpfs) {
        const rest = u.replace(/^ipfs:\/\//i, '');
        return `https://ipfs.io/ipfs/${rest}`;
      }
      if (!isHttp) {
        // Treat as CID if alphanumeric and long enough
        if (/^[a-zA-Z0-9]+$/.test(u) && u.length > 40) {
          return `https://ipfs.io/ipfs/${u}/`;
        }
      }
      // Already http(s)
      return u;
    } catch {
      return u as any;
    }
  };

  // Resolve possibly relative URL against a base directory URL
  const resolveUrl = (maybeUrl: string, base?: string) => {
    try {
      // Absolute
      if (/^https?:\/\//i.test(maybeUrl)) return maybeUrl;
      if (/^ipfs:\/\//i.test(maybeUrl)) return normalizeToHttpGateway(maybeUrl);
      if (base) {
        const u = new URL(maybeUrl, base);
        return u.toString();
      }
    } catch {}
    return maybeUrl;
  };

  // Given an IPFS HTTP URL, produce equivalents on other common gateways
  const alternateGateways = (u: string) => {
    try {
      const url = new URL(u);
      const path = url.pathname.startsWith('/ipfs/') ? url.pathname : `/ipfs${url.pathname}`;
      const cidAndRest = path.replace(/^\/ipfs\//, '');
      const parts = cidAndRest.split('/');
      const cid = parts.shift();
      const rest = parts.join('/');
      if (!cid) return [u];
      const withRest = rest ? `/${rest}` : '';
      return [
        `https://cloudflare-ipfs.com/ipfs/${cid}${withRest}`,
        `https://ipfs.io/ipfs/${cid}${withRest}`,
        `https://gateway.pinata.cloud/ipfs/${cid}${withRest}`,
      ];
    } catch {
      return [u];
    }
  };

  // Using local default profile list; backend profile/baseline endpoints are disabled in this environment.
  useEffect(() => {
    setProfiles(FALLBACK_PROFILES);
    setComplianceStandard('default');
    setUsedFallback(true);
    try { console.debug('[ui] profiles: using local default only'); } catch {}
  }, []);

  // Mark verified when reports are available
  useEffect(() => {
    if (reportsReady) setVerificationStatus('verified');
  }, [reportsReady]);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setUploadedFile(file);
      try {
        try { console.debug('[ui] file selected', { name: file.name, size: file.size, type: file.type }); } catch {}
        const res = await artifactsApi.upload(file);
        setArtifactId(res.artifact_id);
        setArtifactHash(res.artifact_hash);
        try { console.debug('[ui] upload success', { artifact_id: res.artifact_id, artifact_hash: res.artifact_hash, filename: res.filename, type: res.type }); } catch {}
        toast({ title: 'Artifact parsed', description: `${res.filename} • ${res.type}` });
      } catch (e: any) {
        try { console.error('[ui] upload failed', e); } catch {}
        toast({ title: 'Upload failed', description: String(e), variant: 'destructive' });
      }
    }
  };

  const handlePasteUpload = async () => {
    try {
      if (!pasteJson.trim()) {
        toast({ title: 'Empty input', description: 'Paste a valid SBOM JSON first', variant: 'destructive' });
        return;
      }
      // Validate JSON
      const obj = JSON.parse(pasteJson);
      try { console.debug('[ui] paste validated', { size: pasteJson.length, keys: Object.keys(obj).slice(0, 10) }); } catch {}
      const jsonStr = JSON.stringify(obj);
      const file = new File([jsonStr], 'pasted-sbom.json', { type: 'application/json' });
      setUploadedFile(file);
      const res = await artifactsApi.upload(file);
      setArtifactId(res.artifact_id);
      setArtifactHash(res.artifact_hash);
      try { console.debug('[ui] paste upload success', { artifact_id: res.artifact_id, artifact_hash: res.artifact_hash }); } catch {}
      toast({ title: 'Artifact parsed (pasted JSON)', description: `${res.filename} • ${res.type}` });
    } catch (e: any) {
      try { console.error('[ui] paste upload failed', e); } catch {}
      toast({ title: 'Invalid JSON or upload failed', description: String(e), variant: 'destructive' });
    }
  };

  const startAnalysis = async () => {
    if (!artifactId || !complianceStandard) {
      toast({
        title: "Missing requirements",
        description: "Please upload and parse an artifact, and select a profile",
        variant: "destructive",
      });
      return;
    }

    setIsAnalyzing(true);
    setAnalysisProgress(0);
    // Reset report/link and computed state for this run
    setReportsReady(false);
    setOscalLinks(null);
    setSummary(null);
    setReportsUnavailable(null);
    noUrlCompletedRef.current = 0;
    setComplianceScore(null);
    setControlsPassed(null);
    setControlsFailed(null);
    setFindings([]);
    if (reportsRetryRef.current) { window.clearTimeout(reportsRetryRef.current); reportsRetryRef.current = null; }

    try {
      // Kick off full blockchain integration and capture authoritative ids
      try { console.debug('[ui] startAnalysis', { artifactId, profile: complianceStandard, skipOracle }); } catch {}
      const res = await verificationApi.submitByArtifact(artifactId, complianceStandard, skipOracle);
      try { console.debug('[ui] verification started', { response: res }); } catch {}
      if (res?.artifact_hash) setArtifactHash(res.artifact_hash);
      if (res?.request_id) setRequestId(res.request_id as any);
      // If backend already returns OSCAL URLs on submit, seed directory immediately
      const dirFromSubmit = (res as any)?.oscal_bundle_url || (res as any)?.oscal_url;
      if (typeof dirFromSubmit === 'string' && dirFromSubmit) {
        setOscalLinks({ directory_url: dirFromSubmit });
      }
      // Seed status data so UI can link out immediately
      setStatusData((prev: any) => ({
        ...(prev || {}),
        registry_app_id: res?.registry_app_id ?? prev?.registry_app_id,
        registry_tx_id: res?.registry_tx_id ?? prev?.registry_tx_id,
        registry_tx_url: (res as any)?.registry_tx_url ?? (prev as any)?.registry_tx_url,
        oracle_tx_id: res?.oracle_tx_id ?? prev?.oracle_tx_id,
        oracle_tx_url: (res as any)?.oracle_tx_url ?? (prev as any)?.oracle_tx_url,
      }));

      // Transition UI and begin loading reports until ready
      setAnalysisProgress(100);
      setIsAnalyzing(false);
      setVerificationStatus('pending');
      // Start summary polling; findings will be fetched once directory_url appears in summary
      try { startSummaryPolling(res?.artifact_hash || artifactHash || null); } catch {}
      toast({ title: 'Verification started', description: 'Processing: AI → IPFS → Algorand. Reports will appear automatically.' });
    } catch (e: any) {
      setIsAnalyzing(false);
      setVerificationStatus('failed');
      try { console.error('[ui] startAnalysis failed (unexpected)', e); } catch {}
      toast({ title: 'Verification failed', description: String(e), variant: 'destructive' });
    }
  };

  const loadFindings = async (hash?: string | null) => {
    const h = hash || artifactHash;
    if (!h) return;
    try {
      try { console.debug('[ui] loadFindings begin', { artifactHash: h }); } catch {}
      // If we already have directory_url from summary, use it directly and avoid reports 404 loops
      let effectiveLinks = oscalLinks && oscalLinks.directory_url ? oscalLinks : null;
      if (!effectiveLinks) {
        // No directory yet — let summary polling supply it; avoid spamming /reports 404s
        return;
      }
      // Build robust candidate list for findings JSON
      const baseDir = effectiveLinks.directory_url?.endsWith('/') ? effectiveLinks.directory_url : `${effectiveLinks.directory_url || ''}/`;
      const baseCandidates = [
        effectiveLinks.assessment_results ? resolveUrl(effectiveLinks.assessment_results, baseDir) : null,
        resolveUrl('assessment-results.json', baseDir),
        resolveUrl('assessment_results.json', baseDir),
        resolveUrl('results.json', baseDir),
        // Common OSCAL naming variants
        resolveUrl('oscal-assessment-results.json', baseDir),
        resolveUrl('oscal_assessment-results.json', baseDir),
        resolveUrl('oscal_assessment_results.json', baseDir),
        // Common subfolder patterns
        resolveUrl('json/assessment-results.json', baseDir),
        resolveUrl('json/assessment_results.json', baseDir),
        resolveUrl('json/results.json', baseDir),
        resolveUrl('results/assessment-results.json', baseDir),
        resolveUrl('results/assessment_results.json', baseDir),
        resolveUrl('oscal/assessment-results.json', baseDir),
        resolveUrl('oscal/assessment_results.json', baseDir),
        resolveUrl('oscal/oscal-assessment-results.json', baseDir),
      ].filter(Boolean) as string[];
      // Expand across multiple gateways for each base candidate
      const candidates: string[] = [];
      for (const c of baseCandidates) {
        const alts = alternateGateways(c);
        // Keep original first, then alternates without duplicates
        const set = new Set([c, ...alts]);
        candidates.push(...Array.from(set));
      }
      try { console.debug('[ui] findings candidate urls', { candidates }); } catch {}

      let data: any = null;
      let lastError: any = null;
      for (const cand of candidates) {
        // Skip bare directory URLs (end with '/'), they won't be JSON files
        if (cand.endsWith('/')) {
          try { console.debug('[ui] skip directory url for findings', { url: cand }); } catch {}
          continue;
        }
        try { console.debug('[ui] findings json url', { jsonUrl: cand }); } catch {}
        try {
          // First try via proxy (to avoid CORS/429)
          const proxyUrl = toProxy(cand);
          if (proxyUrl.endsWith('/')) {
            try { console.debug('[ui] skip proxy directory url for findings', { url: proxyUrl }); } catch {}
          } else {
            const r = await fetch(proxyUrl, { headers: { Accept: 'application/json,text/plain;q=0.9,*/*;q=0.8' } });
            if (r.ok) {
              const ct = r.headers.get('content-type') || '';
              if (ct.includes('application/json')) {
                data = await r.json();
              } else {
                // Not JSON, try next candidate
                try { console.debug('[ui] non-json content for findings (proxy)', { ct, url: proxyUrl }); } catch {}
                data = null;
              }
              break;
            } else {
              // If proxy returns a non-OK status (e.g., 404), immediately try direct gateway fetch
              try {
                const r2 = await fetch(cand, { mode: 'cors' as RequestMode, headers: { Accept: 'application/json,text/plain;q=0.9,*/*;q=0.8' } });
                if (r2.ok) {
                  const ct2 = r2.headers.get('content-type') || '';
                  if (ct2.includes('application/json')) {
                    data = await r2.json();
                  } else {
                    try { console.debug('[ui] non-json content for findings (direct after proxy non-ok)', { ct: ct2, url: cand }); } catch {}
                    data = null;
                  }
                  break;
                } else {
                  lastError = new Error(`HTTP ${r.status} proxy, then HTTP ${r2.status} direct`);
                }
              } catch (e3) {
                // direct fetch threw; record and move on to next candidate
                lastError = e3;
              }
            }
          }
        } catch (e) {
          // Proxy blocked (e.g., CORS). Try direct gateway fetch as a fallback.
          try {
            const r2 = await fetch(cand, { mode: 'cors' as RequestMode, headers: { Accept: 'application/json,text/plain;q=0.9,*/*;q=0.8' } });
            if (r2.ok) {
              const ct2 = r2.headers.get('content-type') || '';
              if (ct2.includes('application/json')) {
                data = await r2.json();
              } else {
                try { console.debug('[ui] non-json content for findings (direct)', { ct: ct2, url: cand }); } catch {}
                data = null;
              }
              break;
            } else {
              lastError = new Error(`HTTP ${r2.status}`);
            }
          } catch (e2) {
            lastError = e2;
          }
        }
      }
      if (!data && !DISABLE_INDEX_SCRAPE) {
        // Try to scrape directory index for any JSON filenames
        try {
          const discovered = await discoverJsonFromIndex(baseDir);
          for (const d of discovered) {
            try { console.debug('[ui] findings discovered json url', { jsonUrl: d }); } catch {}
            try {
              const r = await fetch(toProxy(d), { headers: { Accept: 'application/json,text/plain;q=0.9,*/*;q=0.8' } });
              if (r.ok) {
                const ct = r.headers.get('content-type') || '';
                if (ct.includes('application/json')) {
                  data = await r.json();
                } else {
                  try { console.debug('[ui] non-json content for findings (discovered proxy)', { ct, url: d }); } catch {}
                  data = null;
                }
                break;
              }
            } catch {
              // last resort: direct
              try {
                const r2 = await fetch(d, { mode: 'cors' as RequestMode, headers: { Accept: 'application/json,text/plain;q=0.9,*/*;q=0.8' } });
                if (r2.ok) {
                  const ct2 = r2.headers.get('content-type') || '';
                  if (ct2.includes('application/json')) {
                    data = await r2.json();
                  } else {
                    try { console.debug('[ui] non-json content for findings (discovered direct)', { ct: ct2, url: d }); } catch {}
                    data = null;
                  }
                  break;
                }
              } catch {}
            }
          }
        } catch {}
      }
      if (!data) {
        // Nothing found yet; retry briefly while backend/gateway propagates
        if (reportsRetryRef.current) window.clearTimeout(reportsRetryRef.current);
        reportsRetryRef.current = window.setTimeout(() => { void loadFindings(h); }, 2500);
        return;
      }
      // Extract results flexibly
      const results = data.results || data;
      const f: any[] = Array.isArray(results.findings) ? results.findings : [];
      setFindings(f);
      const toNum = (v: any) => (typeof v === 'number' ? v : (typeof v === 'string' ? parseFloat(String(v).replace('%', '')) : null));
      const toInt = (v: any) => (typeof v === 'number' ? v : (typeof v === 'string' ? parseInt(v, 10) : null));
      const score = toNum(results.score ?? results?.overall?.score);
      const passed = toInt(results.controls_passed ?? results?.overall?.passed);
      const failed = toInt(results.controls_failed ?? results?.overall?.failed);
      if (score !== null && !Number.isNaN(score)) setComplianceScore(score);
      if (passed !== null && !Number.isNaN(passed)) setControlsPassed(passed);
      if (failed !== null && !Number.isNaN(failed)) setControlsFailed(failed);
      // Estimate read time from findings content (200 words/min)
      try {
        const texts: string[] = [];
        if (Array.isArray(f)) {
          for (const it of f) {
            if (it?.description) texts.push(String(it.description));
            if (it?.title) texts.push(String(it.title));
          }
        }
        const all = texts.join(' ');
        const words = all.trim().split(/\s+/).filter(Boolean).length;
        const mins = Math.max(1, Math.ceil(words / 200));
        setReadMinutes(mins || 1);
      } catch {}
      try { console.debug('[ui] loadFindings ok', { findings: f.length, score: results.score, passed: results.controls_passed, failed: results.controls_failed }); } catch {}
      setReportsReady(true);
    } catch (err) {
      // Silent failure; user can still download via links
      try { console.error('[ui] loadFindings error', err); } catch {}
    }
  };

  const downloadOSCALReports = async () => {
    if (!oscalLinks) {
      toast({ title: 'No reports yet', description: 'Reports will be available once verification completes', variant: 'destructive' });
      return;
    }
    const items: Array<{ url?: string; name: string }> = [
      { url: oscalLinks.component_definition, name: 'component-definition.json' },
      { url: oscalLinks.assessment_plan, name: 'assessment-plan.json' },
      { url: oscalLinks.assessment_results, name: 'assessment-results.json' },
      { url: oscalLinks.poam, name: 'poam.json' },
    ];
    const toDownload = items.filter((i) => !!i.url) as Array<{ url: string; name: string }>;
    if (toDownload.length === 0) {
      toast({ title: 'Links unavailable', description: 'OSCAL links not returned by backend yet', variant: 'destructive' });
      return;
    }
    try {
      const successes: string[] = [];
      const failures: string[] = [];
      for (const file of toDownload) {
        try {
          await downloadUrlAs(file.url, file.name);
          successes.push(file.name);
        } catch (e) {
          failures.push(file.name);
        }
      }
      if (successes.length > 0) {
        const desc = failures.length
          ? `${successes.length} downloaded, ${failures.length} failed (${failures.join(', ')})`
          : `${successes.length} OSCAL file(s) downloaded`;
        toast({ title: 'Download complete', description: desc });
      } else {
        toast({ title: 'Download failed', description: `All downloads failed (${failures.join(', ')})`, variant: 'destructive' });
      }
    } catch (e) {
      toast({ title: 'Download failed', description: String(e), variant: 'destructive' });
    }
  };

  const exportPdf = async () => {
    try {
      if (!oscalLinks?.directory_url && !oscalLinks?.assessment_results && !oscalLinks?.assessment_plan && !oscalLinks?.component_definition && !oscalLinks?.poam) {
        toast({ title: 'No OSCAL bundle', description: 'directory_url or file links not available yet', variant: 'destructive' });
        return;
      }

      // Build canonical URLs for the 4 OSCAL JSONs, preferring explicit links if present, otherwise using bundle directory_url
      const baseDir = (oscalLinks?.directory_url || '').endsWith('/') ? (oscalLinks?.directory_url || '') : `${oscalLinks?.directory_url || ''}/`;
      const candidates = {
        component_definition: oscalLinks?.component_definition || (baseDir ? resolveUrl('component-definition.json', baseDir) : undefined),
        assessment_plan: oscalLinks?.assessment_plan || (baseDir ? resolveUrl('assessment-plan.json', baseDir) : undefined),
        assessment_results: oscalLinks?.assessment_results || (baseDir ? resolveUrl('assessment-results.json', baseDir) : undefined),
        poam: oscalLinks?.poam || (baseDir ? resolveUrl('poam.json', baseDir) : undefined),
      } as const;

      const fetchJson = async (url?: string) => {
        if (!url) return null;
        const tryUrls = [toProxy(url), url, ...alternateGateways(url)];
        for (const u of tryUrls) {
          try {
            if (u.endsWith('/')) continue; // skip directory
            const r = await fetch(u, { headers: { Accept: 'application/json,text/plain;q=0.9,*/*;q=0.8' } });
            if (!r.ok) continue;
            const ct = r.headers.get('content-type') || '';
            if (!ct.includes('application/json')) continue;
            return await r.json();
          } catch { /* try next */ }
        }
        return null;
      };

      const [cd, ap, ar, poam] = await Promise.all([
        fetchJson(candidates.component_definition),
        fetchJson(candidates.assessment_plan),
        fetchJson(candidates.assessment_results),
        fetchJson(candidates.poam),
      ]);

      // Extract useful fields with strong defaults
      const cdMeta = cd?.['component-definition']?.metadata || cd?.metadata || {};
      const cdComponent = (cd?.['component-definition']?.components?.[0]) || (cd?.components?.[0]) || {};
      const apMeta = ap?.['assessment-plan']?.metadata || ap?.metadata || {};
      const apTasks = ap?.['assessment-plan']?.tasks || ap?.tasks || [];
      const arMeta = ar?.['assessment-results']?.metadata || ar?.metadata || {};
      const arResults = (ar?.['assessment-results']?.results?.[0]) || (ar?.results?.[0]) || {};
      const overall = arResults?.framework_summary?.overall || {};
      const arFindings = Array.isArray(arResults?.findings) ? arResults.findings : [];

      // Compose PDF
      const doc = new jsPDF({ unit: 'pt', format: 'a4' });
      const margin = 36;
      let y = margin;
      const line = (txt: string, size = 12, bold = false) => {
        doc.setFont('helvetica', bold ? 'bold' : 'normal');
        doc.setFontSize(size);
        doc.text(txt, margin, y);
        y += size + 6;
      };
      const kv = (k: string, v: string) => {
        doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(`${k}:`, margin, y);
        doc.setFont('helvetica', 'normal'); doc.text(v || '—', margin + 140, y); y += 16;
      };

      line('CompliLedger Verification Report', 18, true);
      kv('Generated', new Date().toLocaleString());
      if (artifactHash) kv('Artifact', artifactHash);
      if (statusData?.registry_tx_id) kv('Registry Tx', statusData.registry_tx_id);
      if (statusData?.oracle_tx_id) kv('Oracle Tx', statusData.oracle_tx_id);
      if (oscalLinks?.directory_url) kv('OSCAL Directory', oscalLinks.directory_url);

      y += 8; line('Component Definition', 14, true);
      kv('Title', String(cdMeta?.title || cdComponent?.title || '—'));
      kv('Version', String(cdMeta?.version || '—'));
      kv('Purpose', String(cdComponent?.purpose || '—'));
      kv('Language', String((cdComponent?.properties || []).find((p: any) => p?.name === 'language')?.value || '—'));
      kv('Compliance Score', String(((cdComponent?.properties || []).find((p: any) => p?.name === 'compliance-score')?.value) ?? (overall?.score ?? (complianceScore ?? '—'))));

      y += 8; line('Assessment Plan', 14, true);
      kv('Title', String(apMeta?.title || '—'));
      kv('Version', String(apMeta?.version || '—'));
      kv('Tasks', String(Array.isArray(apTasks) ? apTasks.length : 0));

      y += 8; line('Assessment Results', 14, true);
      kv('Title', String(arMeta?.title || '—'));
      kv('Score', String(overall?.score ?? '0'));
      kv('Passed', String(overall?.passed ?? '0'));
      kv('Failed', String(overall?.failed ?? '0'));

      const list = (arFindings || []).slice(0, 100);
      if (list.length) {
        y += 8; line(`Findings (${list.length > 100 ? '100+' : list.length})`, 14, true);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
        list.forEach((f: any, i: number) => {
          const title = String(f?.title || f?.id || `Finding ${i + 1}`);
          const sev = f?.severity ? ` [${String(f.severity)}]` : '';
          const text = doc.splitTextToSize(`${i + 1}. ${title}${sev}${f?.description ? ' — ' + String(f.description) : ''}`, 522);
          text.forEach((t: string) => {
            if (y > 792 - margin) { doc.addPage(); y = margin; }
            doc.text(t, margin, y); y += 14;
          });
        });
      }

      const filename = `CompliLedger_Verification_${artifactHash ? artifactHash.slice(0, 8) : 'report'}.pdf`;
      doc.save(filename);
      toast({ title: 'PDF exported', description: filename });
    } catch (e) {
      toast({ title: 'Export failed', description: String(e), variant: 'destructive' });
    }
  };

  return (
    <div className="min-h-screen bg-background p-6 cosmic-grid">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <div className="text-center space-y-4">
          <h1 className="text-4xl font-bold tracking-tighter text-foreground">
            CompliLedger Company Portal
          </h1>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
            AI-powered compliance verification with blockchain anchoring and OSCAL-standardized reporting
          </p>
          <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <span>Network:</span>
            <Badge variant="outline">Algorand TestNet</Badge>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-8">
          {/* Upload Section */}
          <Card className="cosmic-glass">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Upload className="h-5 w-5" />
                Upload Artifact
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'file' | 'paste')}>
                <TabsList className="grid grid-cols-2 w-full">
                  <TabsTrigger value="file">Upload File</TabsTrigger>
                  <TabsTrigger value="paste">Paste SBOM (JSON)</TabsTrigger>
                </TabsList>

                <TabsContent value="file" className="mt-4">
                  <div className="border-2 border-dashed border-border rounded-lg p-8 text-center">
                    <input
                      type="file"
                      id="file-upload"
                      className="hidden"
                      onChange={handleFileUpload}
                      accept=".json,.sol,.js,.ts,.py"
                    />
                    <label
                      htmlFor="file-upload"
                      className="cursor-pointer flex flex-col items-center space-y-2"
                    >
                      <Upload className="h-12 w-12 text-muted-foreground" />
                      <span className="text-sm text-muted-foreground">
                        Drop your SBOM or Smart Contract here, or click to browse
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Supports: JSON, Solidity, JavaScript, TypeScript, Python
                      </span>
                    </label>
                  </div>
                </TabsContent>

                <TabsContent value="paste" className="mt-4">
                  <div className="space-y-3">
                    <Textarea
                      placeholder="Paste SBOM JSON here"
                      value={pasteJson}
                      onChange={(e) => setPasteJson(e.target.value)}
                      className="min-h-[200px] font-mono text-sm"
                    />
                    <div className="flex justify-end">
                      <Button onClick={handlePasteUpload} variant="secondary">Validate & Upload</Button>
                    </div>
                  </div>
                </TabsContent>
              </Tabs>

              {uploadedFile && (
                <div className="flex items-center gap-2 p-3 bg-muted rounded-lg">
                  <FileCheck className="h-4 w-4 text-green-500" />
                  <span className="text-sm">{uploadedFile.name}</span>
                  <Badge variant="secondary">{Math.round(uploadedFile.size / 1024)} KB</Badge>
                </div>
              )}

              <div className="space-y-2">
                <label className="text-sm font-medium">Compliance Standard</label>
                <Select value={complianceStandard} onValueChange={(v) => { try { console.debug('[ui] select profile', { value: v }); } catch {}; setComplianceStandard(v); }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select compliance framework" />
                  </SelectTrigger>
                  <SelectContent>
                    {profiles.map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {usedFallback && (
                  <div className="text-xs text-muted-foreground">Using default profiles while the server list is unavailable.</div>
                )}
                {/* Optional debug control to bypass oracle while diagnosing */}
                <div className="flex items-center gap-2 pt-2">
                  <input id="skip-oracle" type="checkbox" checked={skipOracle} onChange={(e) => setSkipOracle(e.target.checked)} />
                  <label htmlFor="skip-oracle" className="text-xs text-muted-foreground">
                    Skip Oracle submission (debug). On-chain registry will still be updated.
                  </label>
                </div>
              </div>

              <Button
                onClick={startAnalysis}
                disabled={!artifactId || !complianceStandard || isAnalyzing}
                className="w-full"
              >
                {isAnalyzing ? 'Processing...' : 'Start Verification'}
              </Button>
            </CardContent>
          </Card>

          {/* Results Section */}
          <Card className="cosmic-glass">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5" />
                Verification Results
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {isAnalyzing && (
                <div className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span>Analysis Progress</span>
                    <span>{analysisProgress}%</span>
                  </div>
                  <Progress value={analysisProgress} className="h-2" />
                  <p className="text-xs text-muted-foreground">
                    AI is analyzing your artifact against {complianceStandard} controls...
                  </p>
                </div>
              )}

              {(verificationStatus || shouldPoll) && (
                <div className={`flex items-center justify-between gap-3 p-3 rounded-lg border ${(() => { const isVerifiedVisual = verificationStatus === 'verified' && reportsReady; return isVerifiedVisual ? 'bg-green-500/10 border-green-500/20' : verificationStatus === 'failed' ? 'bg-red-500/10 border-red-500/20' : 'bg-amber-500/10 border-amber-500/20'; })()}`}>
                  <div className="flex items-center gap-2">
                    {(() => {
                      const isVerifiedVisual = verificationStatus === 'verified' && reportsReady;
                      const iconCls = isVerifiedVisual ? 'text-green-500' : verificationStatus === 'failed' ? 'text-red-500' : 'text-amber-500';
                      const text = verificationStatus === 'failed'
                        ? 'Verification failed'
                        : isVerifiedVisual
                        ? 'Verified on Algorand Testnet'
                        : 'Verification in progress';
                      return (
                        <>
                          <Shield className={`h-4 w-4 ${iconCls}`} />
                          <span className={`text-sm ${iconCls}`}>{text}</span>
                        </>
                      );
                    })()}
                  </div>
                  {statusData?.registry_app_id && (
                    <Button variant="ghost" size="sm" className="p-0 h-auto" asChild>
                      <a href={`https://testnet.explorer.perawallet.app/application/${statusData.registry_app_id}`} target="_blank" rel="noreferrer"><ExternalLink className="h-3 w-3" /></a>
                    </Button>
                  )}
                </div>
              )}

              {/* Live Summary (steps & links) */}
              {summary && (
                <div className="p-3 rounded-md border text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">Verification Summary</span>
                    <span className="opacity-70">{String(summary?.overall_status || '—')}</span>
                  </div>
                  {Array.isArray(summary?.steps) && summary.steps.length > 0 && (
                    <div className="grid grid-cols-2 gap-1">
                      {summary.steps.map((st: any, i: number) => (
                        <div key={i} className="flex items-center justify-between gap-2">
                          <span className="truncate">• {String(st?.name || 'step')}</span>
                          <span className="opacity-70">{String(st?.status || '—')}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {(summary?.oscal?.bundle_url || summary?.oscal?.verified_url || summary?.oscal?.initial_url) && (
                    <div className="pt-1">
                      <a className="underline" href={(summary?.oscal?.bundle_url || summary?.oscal?.verified_url || summary?.oscal?.initial_url)} target="_blank" rel="noreferrer">Open Bundle</a>
                    </div>
                  )}
                </div>
              )}

              {complianceScore !== null && (
                <div className="space-y-4">
                  <div className="text-center space-y-2">
                    <div className="text-3xl font-bold text-green-500">{complianceScore}%</div>
                    <p className="text-sm text-muted-foreground">Compliance Score</p>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-center">
                    <div className="space-y-1">
                      <div className="text-2xl font-semibold text-green-500">{controlsPassed ?? '—'}</div>
                      <p className="text-xs text-muted-foreground">Controls Passed</p>
                    </div>
                    <div className="space-y-1">
                      <div className="text-2xl font-semibold text-red-500">{controlsFailed ?? '—'}</div>
                      <p className="text-xs text-muted-foreground">Controls Failed</p>
                    </div>
                  </div>
                  {/* Status banner moved above to show even when score is not available */}
                </div>
              )}

              {(complianceScore !== null || verificationStatus) && (
                <div className="space-y-4">
                  {/* Primary actions with clear labels (no hashes required) */}
                  <div className="grid grid-cols-2 gap-2">
                    <Button onClick={downloadOSCALReports} className="w-full" variant="outline" disabled={!artifactHash || !reportsReady}>
                      <Download className="h-4 w-4 mr-2" />
                      Download OSCAL Reports
                    </Button>
                    <Button onClick={exportPdf} className="w-full" variant="secondary" disabled={!oscalLinks && (!findings || findings.length === 0) && complianceScore === null}>
                      Export to PDF
                    </Button>
                  </div>
                  <div>
                    <Button onClick={downloadAllVerificationFiles} className="w-full" disabled={!requestId}>
                      <Download className="h-4 w-4 mr-2" />
                      Download All Verification Files
                    </Button>
                  </div>

                  {/* Direct verification links */}
                  <div className="grid sm:grid-cols-2 gap-2">
                    {statusData?.registry_app_id && (
                      <Button asChild variant="outline" className="w-full">
                        <a href={`${NETWORK_BASE}/application/${statusData.registry_app_id}`} target="_blank" rel="noreferrer">
                          View Registry App <ExternalLink className="h-3 w-3 ml-2" />
                        </a>
                      </Button>
                    )}
                    {(statusData?.registry_tx_url || statusData?.registry_tx_id) && (
                      <Button asChild variant="outline" className="w-full">
                        <a href={statusData?.registry_tx_url || `${NETWORK_BASE}/tx/${statusData.registry_tx_id}`} target="_blank" rel="noreferrer">
                          View Registry Transaction <ExternalLink className="h-3 w-3 ml-2" />
                        </a>
                      </Button>
                    )}
                    {(statusData?.oracle_tx_url || statusData?.oracle_tx_id) && (
                      <Button asChild variant="outline" className="w-full">
                        <a href={statusData?.oracle_tx_url || `${NETWORK_BASE}/tx/${statusData.oracle_tx_id}`} target="_blank" rel="noreferrer">
                          View Oracle Transaction <ExternalLink className="h-3 w-3 ml-2" />
                        </a>
                      </Button>
                    )}
                    {(oscalLinks?.directory_url || oscalLinks?.directory_cid) && (
                      <Button asChild variant="outline" className="w-full">
                        <a
                          href={
                            // Use a public gateway for opening directory in a new tab so relative links work
                            oscalLinks?.directory_url
                              ? oscalLinks.directory_url
                              : (oscalLinks?.directory_cid ? `https://ipfs.io/ipfs/${oscalLinks.directory_cid}/` : '#')
                          }
                          target="_blank" rel="noreferrer"
                        >
                          Open OSCAL Report <ExternalLink className="h-3 w-3 ml-2" />
                        </a>
                      </Button>
                    )}
                  </div>

                  {/* Advanced section: reveal raw IDs with copy buttons */}
                  {(artifactHash || statusData?.registry_tx_id || statusData?.oracle_tx_id || oscalLinks?.directory_cid) && (
                    <div className="pt-2">
                      <button
                        className="text-xs underline text-muted-foreground"
                        onClick={() => setShowAdvanced((v) => !v)}
                      >
                        {showAdvanced ? 'Hide advanced details' : 'Show advanced details'}
                      </button>
                      {showAdvanced && (
                        <div className="mt-3 space-y-2 text-xs">
                          {artifactHash && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-muted-foreground">Artifact Hash</span>
                              <div className="flex items-center gap-2">
                                <code className="truncate max-w-[300px]">{artifactHash}</code>
                                <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => copyToClipboard('Artifact hash', artifactHash)}>
                                  <Copy className="h-3 w-3" />
                                </Button>
                              </div>
                            </div>
                          )}
                          {statusData?.registry_tx_id && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-muted-foreground">Registry Tx</span>
                              <div className="flex items-center gap-2">
                                <code className="truncate max-w-[300px]">{statusData.registry_tx_id}</code>
                                <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => copyToClipboard('Registry transaction', statusData.registry_tx_id)}>
                                  <Copy className="h-3 w-3" />
                                </Button>
                              </div>
                            </div>
                          )}
                          {statusData?.oracle_tx_id && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-muted-foreground">Oracle Tx</span>
                              <div className="flex items-center gap-2">
                                <code className="truncate max-w-[300px]">{statusData.oracle_tx_id}</code>
                                <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => copyToClipboard('Oracle transaction', statusData.oracle_tx_id)}>
                                  <Copy className="h-3 w-3" />
                                </Button>
                              </div>
                            </div>
                          )}
                          {oscalLinks?.directory_cid && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-muted-foreground">OSCAL CID</span>
                              <div className="flex items-center gap-2">
                                <code className="truncate max-w-[300px]">{oscalLinks.directory_cid}</code>
                                <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => copyToClipboard('OSCAL CID', oscalLinks?.directory_cid)}>
                                  <Copy className="h-3 w-3" />
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Reveal individual file links if present */}
                  {oscalLinks ? (
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {oscalLinks.component_definition && (<a className="underline" href={oscalLinks.component_definition} target="_blank" rel="noreferrer">• Component Definition</a>)}
                      {oscalLinks.assessment_plan && (<a className="underline" href={oscalLinks.assessment_plan} target="_blank" rel="noreferrer">• Assessment Plan</a>)}
                      {oscalLinks.assessment_results && (<a className="underline" href={oscalLinks.assessment_results} target="_blank" rel="noreferrer">• Assessment Results</a>)}
                      {oscalLinks.poam && (<a className="underline" href={oscalLinks.poam} target="_blank" rel="noreferrer">• POA&M</a>)}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                      <span>• Component Definition</span>
                      <span>• Assessment Plan</span>
                      <span>• Assessment Results</span>
                      <span>• POA&M</span>
                    </div>
                  )}
                </div>
              )}

              {/* Fallback helper text when there is a status but no score yet */}
              {(verificationStatus && complianceScore === null && (!findings || findings.length === 0)) && (
                <p className="text-xs text-muted-foreground">
                  Waiting for OSCAL reports. This can take a few seconds after the on-chain update completes.
                </p>
              )}
              {reportsUnavailable && (
                <div className="text-xs text-muted-foreground">
                  {reportsUnavailable}
                  <button
                    className="underline ml-1"
                    onClick={() => { setReportsUnavailable(null); noUrlCompletedRef.current = 0; try { startSummaryPolling(artifactHash); } catch {} }}
                  >
                    Check again
                  </button>
                </div>
              )}

              {/* Findings Panel */}
              {findings && findings.length > 0 && (
                <div className="space-y-3">
                  <div className="text-sm font-semibold">Findings</div>
                  <div className="space-y-2 max-h-64 overflow-auto pr-1">
                    {findings.map((f, idx) => (
                      <div key={idx} className="p-3 border border-border rounded-md">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-sm font-medium truncate">{f.title || f.id || 'Finding'}</div>
                          {f.severity && (
                            <Badge variant={String(f.severity).toLowerCase() === 'high' ? 'destructive' : 'secondary'}>
                              {String(f.severity)}
                            </Badge>
                          )}
                        </div>
                        {f.description && (
                          <div className="mt-1 text-xs text-muted-foreground line-clamp-3">{f.description}</div>
                        )}
                        {Array.isArray(f.control_tags) && f.control_tags.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {f.control_tags.slice(0, 4).map((t: string, i: number) => (
                              <Badge key={i} variant="outline" className="text-[10px]">{t}</Badge>
                            ))}
                            {f.control_tags.length > 4 && (
                              <span className="text-[10px] text-muted-foreground">+{f.control_tags.length - 4} more</span>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  {oscalLinks && (
                    <div className="text-xs text-muted-foreground">
                      Source: <a href={oscalLinks.assessment_results || oscalLinks.directory_url} target="_blank" rel="noreferrer" className="underline">assessment-results</a>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Features Overview (now actionable) */}
        <div className="grid md:grid-cols-3 gap-6 mt-12">
          <Button asChild variant="outline" className="cosmic-glass text-center h-auto py-6">
            <a href={(oscalLinks?.assessment_results || oscalLinks?.directory_url) || '#'} target={oscalLinks ? '_blank' : undefined} rel="noreferrer">
              <CardContent className="pt-0">
                <Shield className="h-8 w-8 mx-auto mb-3 text-primary" />
                <h3 className="font-semibold mb-2">AI-Powered Analysis</h3>
                <p className="text-sm text-muted-foreground">
                  Advanced analysis{readMinutes ? ` • ~${readMinutes} min read` : ''}
                </p>
              </CardContent>
            </a>
          </Button>

          <Button asChild variant="outline" className="cosmic-glass text-center h-auto py-6">
            <a href={(oscalLinks?.directory_url || (oscalLinks?.directory_cid ? `https://ipfs.io/ipfs/${oscalLinks.directory_cid}/` : '#'))} target={oscalLinks ? '_blank' : undefined} rel="noreferrer">
              <CardContent className="pt-0">
                <FileCheck className="h-8 w-8 mx-auto mb-3 text-primary" />
                <h3 className="font-semibold mb-2">OSCAL Compliance</h3>
                <p className="text-sm text-muted-foreground">
                  Open verified OSCAL directory
                </p>
              </CardContent>
            </a>
          </Button>

          <Button asChild variant="outline" className="cosmic-glass text-center h-auto py-6">
            <a href={(statusData?.registry_tx_url || (statusData?.registry_tx_id ? `${NETWORK_BASE}/tx/${statusData.registry_tx_id}` : '#'))} target={(statusData?.registry_tx_url || statusData?.registry_tx_id) ? '_blank' : undefined} rel="noreferrer">
              <CardContent className="pt-0">
                <ExternalLink className="h-8 w-8 mx-auto mb-3 text-primary" />
                <h3 className="font-semibold mb-2">Blockchain Verified</h3>
                <p className="text-sm text-muted-foreground">
                  View registry transaction on TestNet explorer
                </p>
              </CardContent>
            </a>
          </Button>
        </div>
      </div>
    </div>
  );
};

export default CompanyPortal;