import React, { useMemo, useState, useRef, useEffect } from 'react';
import { Shield, Download, CheckCircle2, XCircle, AlertTriangle, Hash, FileCheck2, Clock, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { verificationApi, BASE_URL } from '@/lib/api';

const AuditorPortal = () => {
  // Canonical flow: look up reports by artifact hash
  const { toast } = useToast();
  const [artifactHash, setArtifactHash] = useState('');
  const [reports, setReports] = useState<any | null>(null);
  const [dashboard, setDashboard] = useState<any | null>(null);
  const [loading, setLoading] = useState({ lookup: false, download: false });
  const [assessment, setAssessment] = useState<any | null>(null);
  const [summary, setSummary] = useState<any | null>(null);
  const summaryRef = useRef<number | null>(null);
  const activeHashRef = useRef<string | null>(null);
  const assessmentFetchedForRef = useRef<string | null>(null);

  // Cleanup polling on unmount
  useEffect(() => {
    return () => {
      try { if (summaryRef.current) { window.clearTimeout(summaryRef.current); summaryRef.current = null; } } catch {}
    };
  }, []);

  // Fallback: when summary becomes available, try bundle_url/assessment-results.json if we still don't have assessment
  useEffect(() => {
    const hash = activeHashRef.current;
    if (!hash) return;
    if (assessment) return;
    if (assessmentFetchedForRef.current === hash) return;
    const bundleUrl = (summary as any)?.oscal?.bundle_url as string | undefined;
    if (!bundleUrl) return;
    const arUrl = `${bundleUrl.replace(/\/$/, '')}/assessment-results.json`;
    assessmentFetchedForRef.current = hash;
    (async () => {
      try {
        const json = await tryFetchJsonWithAltGateways(arUrl);
        if (json && activeHashRef.current === hash) setAssessment(json);
      } catch {}
    })();
  }, [summary, assessment]);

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

  // Open URL in a new tab with popup-blocker handling
  const openInNewTab = (url?: string | null) => {
    if (!url) return;
    const w = window.open(url, '_blank');
    if (!w) toast({ title: 'Popup blocked', description: 'Allow popups to view the document', variant: 'destructive' });
  };

  // Try fetching JSON from given IPFS gateway URL, falling back to alternate gateways derived from the same CID/path
  const tryFetchJsonWithAltGateways = async (url: string): Promise<any | null> => {
    const tried = new Set<string>();
    const candidates: string[] = [];
    const push = (u: string) => { if (u && !tried.has(u)) { tried.add(u); candidates.push(u); } };
    push(url);
    try {
      const m = url.match(/https?:\/\/[^/]+\/ipfs\/([^/]+)(?:\/(.*))?/);
      if (m) {
        const cid = m[1];
        const rest = m[2] || '';
        const suffix = rest ? `/${rest}` : '';
        push(`https://gateway.pinata.cloud/ipfs/${cid}${suffix}`);
        push(`https://cloudflare-ipfs.com/ipfs/${cid}${suffix}`);
        push(`https://ipfs.io/ipfs/${cid}${suffix}`);
      }
    } catch {}
    for (const u of candidates) {
      try {
        const res = await fetch(u, { mode: 'cors' as RequestMode });
        if (res.ok) {
          const json = await res.json().catch(() => null);
          if (json) return json;
        }
      } catch {}
    }
    return null;
  };

  // UI helpers
  const rawScore = assessment?.results?.score as number | undefined;
  // Prefer assessment-results.json for UI; fallback to summary.ai
  const displayScore: number | undefined = (typeof rawScore === 'number') ? rawScore : (typeof summary?.ai?.score === 'number' ? summary.ai.score : undefined);
  const scoreColor = useMemo(() => {
    if (typeof displayScore !== 'number') return 'from-zinc-700 to-zinc-800';
    if (displayScore >= 85) return 'from-emerald-500 to-emerald-600';
    if (displayScore >= 70) return 'from-amber-500 to-amber-600';
    return 'from-rose-500 to-rose-600';
  }, [displayScore]);

  const displayPassed = (typeof (assessment as any)?.results?.controls_passed === 'number'
    ? (assessment as any).results.controls_passed
    : (typeof summary?.ai?.controls_passed === 'number' ? summary.ai.controls_passed : undefined));
  const displayFailed = (typeof (assessment as any)?.results?.controls_failed === 'number'
    ? (assessment as any).results.controls_failed
    : (typeof summary?.ai?.controls_failed === 'number' ? summary.ai.controls_failed : undefined));

  // Last Modified: prefer verification summary's updated_at, fallback to assessment metadata
  const lastModified = useMemo(() => {
    const iso = (summary?.updated_at as string | undefined) || (assessment?.metadata?.['last-modified'] as string | undefined);
    if (!iso) return undefined as string | undefined;
    try { return new Date(iso).toLocaleString(); } catch { return iso; }
  }, [summary?.updated_at, assessment?.metadata?.['last-modified']]);

  // Normalize findings from potential shapes in assessment-results JSON
  const findingsList = useMemo(() => {
    const a: any = assessment || {};
    const coerce = (arr: any[]) => (Array.isArray(arr) ? arr : []);
    if (Array.isArray(a?.results?.findings)) return a.results.findings;
    if (Array.isArray(a?.findings)) return a.findings;
    if (Array.isArray(a?.ai?.findings)) return a.ai.findings;
    // OSCAL observations fallback -> map to id/severity/note
    if (Array.isArray(a?.observations)) {
      try {
        return coerce(a.observations).map((o: any, i: number) => {
          const props = coerce(o?.props);
          const sevProp = props.find((p: any) => typeof p?.name === 'string' && /severity/i.test(p.name));
          const sev = o?.severity || sevProp?.value || '—';
          const id = o?.uuid || o?.id || o?.['@id'] || `obs-${i+1}`;
          const note = o?.description || o?.title || o?.remarks || '—';
          return { id, severity: sev, note };
        });
      } catch {}
    }
    return [] as any[];
  }, [assessment]);

  const severityColor = (sev?: string) => {
    switch ((sev || '').toLowerCase()) {
      case 'low':
        return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
      case 'medium':
        return 'border-amber-500/30 bg-amber-500/10 text-amber-300';
      case 'high':
      case 'critical':
        return 'border-rose-500/30 bg-rose-500/10 text-rose-300';
      default:
        return 'border-zinc-500/30 bg-zinc-500/10 text-zinc-300';
    }
  };

  // (Explorer button removed in simplified view)

  // Short-lived summary polling (~5s) to surface AI score and counts quickly
  const startSummaryPolling = (hash: string) => {
    try { if (summaryRef.current) { window.clearTimeout(summaryRef.current); summaryRef.current = null; } } catch {}
    const start = Date.now();
    const loop = async () => {
      try {
        // stop if a new lookup started
        if (activeHashRef.current && activeHashRef.current !== hash) return;
        const s = await verificationApi.summary(hash);
        if (activeHashRef.current && activeHashRef.current !== hash) return;
        setSummary(s);
      } catch {}
      // poll for up to ~5 seconds (env shows 2–3s lag)
      if (Date.now() - start < 5000 && (!activeHashRef.current || activeHashRef.current === hash)) {
        summaryRef.current = window.setTimeout(loop, 2000) as any;
      }
    };
    summaryRef.current = window.setTimeout(loop, 0) as any;
  };

  // Derive best OSCAL directory and file URLs from reports or summary
  const bestOscal = useMemo(() => {
    const out: { kind?: 'Verified'|'Bundle'|'Initial'; directory_url?: string | null; directory_cid?: string | null; component_definition?: string | null; assessment_plan?: string | null; assessment_results?: string | null; poam?: string | null } = {} as any;
    const pick = (v: any, k: string) => (typeof v?.[k] === 'string' && v[k]) || undefined;
    const r: any = reports || {};
    const prefer = r.verified || r.bundle || r.initial || null;
    if (prefer) {
      out.kind = r.verified ? 'Verified' : (r.bundle ? 'Bundle' : 'Initial');
      out.directory_url = pick(prefer, 'directory_url') || (pick(prefer, 'directory_cid') ? `https://gateway.pinata.cloud/ipfs/${prefer.directory_cid}` : undefined) || null;
      out.directory_cid = pick(prefer, 'directory_cid') || null;
      out.component_definition = pick(prefer, 'component_definition') || (out.directory_url ? `${out.directory_url.replace(/\/$/, '')}/component-definition.json` : null);
      out.assessment_plan = pick(prefer, 'assessment_plan') || (out.directory_url ? `${out.directory_url.replace(/\/$/, '')}/assessment-plan.json` : null);
      out.assessment_results = pick(prefer, 'assessment_results') || (out.directory_url ? `${out.directory_url.replace(/\/$/, '')}/assessment-results.json` : null);
      out.poam = pick(prefer, 'poam') || (out.directory_url ? `${out.directory_url.replace(/\/$/, '')}/poam.json` : null);
    }
    // New auditor dashboard endpoint (preferred): bundle + links
    if (dashboard) {
      const links = (dashboard as any).links || {};
      const bundleCid = pick(dashboard, 'bundle');
      out.kind = 'Bundle';
      out.directory_cid = links.directory_cid || bundleCid || out.directory_cid || null;
      out.directory_url = links.directory_url || out.directory_url || null;
      out.component_definition = links.component_definition || out.component_definition || null;
      out.assessment_plan = links.assessment_plan || out.assessment_plan || null;
      out.assessment_results = links.assessment_results || out.assessment_results || null;
      out.poam = links.poam || out.poam || null;
      // If only CID present, derive standard filenames
      if (!out.directory_url && out.directory_cid) {
        const base = `https://gateway.pinata.cloud/ipfs/${out.directory_cid}`;
        out.directory_url = base;
        out.component_definition = out.component_definition || `${base}/component-definition.json`;
        out.assessment_plan = out.assessment_plan || `${base}/assessment-plan.json`;
        out.assessment_results = out.assessment_results || `${base}/assessment-results.json`;
        out.poam = out.poam || `${base}/poam.json`;
      }
    }
    // Fallback to summary.oscal if reports missing
    if ((!out.directory_url && !out.directory_cid) && summary && (summary as any).oscal) {
      const os = (summary as any).oscal || {};
      out.directory_url = os.verified_url || os.bundle_url || os.initial_url || null;
      out.directory_cid = os.verified_cid || os.bundle_cid || os.initial_cid || null;
      // Derive standard filenames from directory
      if (out.directory_url) {
        const base = out.directory_url.replace(/\/$/, '');
        out.component_definition = `${base}/component-definition.json`;
        out.assessment_plan = `${base}/assessment-plan.json`;
        out.assessment_results = `${base}/assessment-results.json`;
        out.poam = `${base}/poam.json`;
      }
    }
    return out;
  }, [reports, summary, dashboard]);

  // Download from current lookup using derived links
  const downloadLiveOscal = async () => {
    if (!bestOscal || (!bestOscal.component_definition && !bestOscal.assessment_plan && !bestOscal.assessment_results && !bestOscal.poam)) {
      toast({ title: 'No OSCAL links available', variant: 'destructive' });
      return;
    }
    try {
      setLoading((s) => ({ ...s, download: true }));
      const items = [
        { url: bestOscal.component_definition, name: 'component-definition.json' },
        { url: bestOscal.assessment_plan, name: 'assessment-plan.json' },
        { url: bestOscal.assessment_results, name: 'assessment-results.json' },
        { url: bestOscal.poam, name: 'poam.json' },
      ].filter((i) => !!i.url) as Array<{ url: string; name: string }>;
      if (!items.length) { toast({ title: 'No OSCAL links available', variant: 'destructive' }); return; }
      const pending = toast({ title: 'Downloading files…', description: `Fetching ${items.length} file(s). This may take a moment.` });
      const results = await Promise.allSettled(items.map((it) => downloadUrlAs(it.url, it.name)));
      const successes = results.filter((r) => r.status === 'fulfilled').length;
      const failures = results.length - successes;
      if (successes > 0) {
        pending.update({ title: 'Download complete', description: `${successes} file(s) downloaded${failures ? `, ${failures} failed` : ''}` } as any);
      } else {
        toast({ title: 'Download failed', description: 'All downloads failed', variant: 'destructive' });
      }
    } catch (e: any) {
      toast({ title: 'Download failed', description: String(e), variant: 'destructive' });
    } finally {
      setLoading((s) => ({ ...s, download: false }));
    }
  };
  const downloadUrlAs = async (url: string, filename: string) => {
    // Prefer direct gateway URL (already absolute). Avoid proxy rewriting.
    const r = await fetch(url, { mode: 'cors' });
    if (!r.ok) throw new Error(`Failed to fetch ${filename}`);
    const b = await r.blob();
    saveBlob(b, filename);
  };

  // Convert a public IPFS gateway URL into our backend proxy URL
  const toProxy = (url: string) => {
    try {
      const m = url.match(/https?:\/\/[^/]+\/ipfs\/([^/]+)(?:\/(.*))?/);
      if (m) {
        const cid = m[1];
        const rest = m[2] || '';
        return rest
          ? `${BASE_URL}/api/v1/ipfs/fetch/${cid}/${rest}`
          : `${BASE_URL}/api/v1/ipfs/fetch/${cid}/`;
      }
    } catch {}
    return url;
  };

  // (Search removed; only direct lookup by artifact hash is supported)

  const handleLiveLookup = async () => {
    if (!artifactHash.trim()) {
      toast({ title: 'Artifact hash required', variant: 'destructive' });
      return;
    }
    try {
      setLoading((s) => ({ ...s, lookup: true }));
      const hash = artifactHash.trim();
      activeHashRef.current = hash;
      setSummary(null);
      // Start summary polling to surface score within ~2–3s
      startSummaryPolling(hash);
      // Fetch reports once; treat 404 as not-ready without toasting
      let r: any = null;
      try {
        r = await verificationApi.reports(hash);
        setReports(r);
      } catch (e: any) {
        const msg = String(e?.message || e);
        if (/\b404\b/i.test(msg) || /No OSCAL CIDs/i.test(msg)) {
          setReports(null);
        } else {
          throw e;
        }
      }
      // Fetch new auditor dashboard endpoint for direct gateway URLs
      try {
        const preferGateway = encodeURIComponent('https://gateway.pinata.cloud');
        const dashRes = await fetch(`${BASE_URL}/api/v1/verification/auditor/dashboard/${hash}?prefer_gateway=${preferGateway}`, { headers: { accept: 'application/json' } });
        if (dashRes.ok) {
          const dashJson = await dashRes.json().catch(() => null);
          setDashboard(dashJson);
          // Prefer dashboard.links.assessment_results for assessment JSON
          try {
            const links = (dashJson && (dashJson as any).links) || {};
            let arUrl: string | undefined = links.assessment_results || undefined;
            if (!arUrl && links.directory_url) {
              arUrl = String(links.directory_url).replace(/\/$/, '') + '/assessment-results.json';
            }
            if (!arUrl && dashJson && (dashJson as any).bundle) {
              const cid = String((dashJson as any).bundle);
              arUrl = `https://gateway.pinata.cloud/ipfs/${cid}/assessment-results.json`;
            }
            if (arUrl && activeHashRef.current === hash) {
              const pending = toast({ title: 'Loading assessment results…', description: 'Fetching assessment-results.json from bundle' });
              const json = await tryFetchJsonWithAltGateways(arUrl);
              if (json && activeHashRef.current === hash) {
                setAssessment(json);
                pending.update({ title: 'Assessment loaded', description: 'assessment-results.json' } as any);
              } else if (activeHashRef.current === hash) {
                setAssessment(null);
              }
            }
          } catch {}
        } else {
          setDashboard(null);
        }
      } catch {
        setDashboard(null);
      }
      // Fallback: if dashboard did not provide assessment URL, try reports links
      try {
        if (activeHashRef.current !== hash) return; // new lookup started
        const arUrl = r?.bundle?.assessment_results || r?.verified?.assessment_results || r?.initial?.assessment_results;
        if (arUrl) {
          const json = await tryFetchJsonWithAltGateways(arUrl);
          if (json && activeHashRef.current === hash) setAssessment(json);
          else if (activeHashRef.current === hash) setAssessment(null);
        } else if (!dashboard) {
          if (activeHashRef.current === hash) setAssessment(null);
        }
      } catch {
        if (activeHashRef.current === hash) setAssessment(null);
      }
    } catch (e: any) {
      toast({ title: 'Lookup failed', description: String(e), variant: 'destructive' });
    } finally {
      setLoading((s) => ({ ...s, lookup: false }));
    }
  };

  // (Attestations removed)

  // (Blockchain explorer quick-open removed)

  // (Per-result download removed; use Download All from current reports)

  // (Audit trail removed)

  return (
    <div className="min-h-screen bg-background p-6 cosmic-grid">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="text-center space-y-3">
          <h1 className="text-4xl font-bold tracking-tight">Auditor Reports</h1>
          <p className="text-muted-foreground">Enter an artifact hash to retrieve verified and initial OSCAL outputs</p>
        </div>

        <Card className="cosmic-glass">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5" />
              Lookup by Artifact Hash
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex gap-3">
              <Input
                placeholder="sha256: e.g. 52a4…ee61"
                value={artifactHash}
                onChange={(e) => setArtifactHash(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleLiveLookup()}
                className="flex-1 font-mono"
              />
              <Button onClick={handleLiveLookup} disabled={loading.lookup}>
                {loading.lookup ? 'Looking up…' : 'Lookup'}
              </Button>
            </div>

            {(reports || !!bestOscal.directory_url || !!bestOscal.directory_cid || !!bestOscal.component_definition || !!bestOscal.assessment_plan || !!bestOscal.assessment_results || !!bestOscal.poam) && (
              <div className="space-y-6">
                {/* OSCAL Outputs (visible if any derived link available) */}
                {(!!bestOscal.directory_url || !!bestOscal.directory_cid || !!bestOscal.component_definition || !!bestOscal.assessment_plan || !!bestOscal.assessment_results || !!bestOscal.poam) && (
                  <Card className="border-foreground/10 overflow-hidden">
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base flex items-center gap-2">
                          <Shield className="h-4 w-4 text-emerald-400" /> OSCAL Outputs
                        </CardTitle>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Clock className="h-3.5 w-3.5" />
                          <span>{lastModified || '—'}</span>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {(() => { const kind = bestOscal.kind || (reports?.verified ? 'Verified' : (reports?.bundle ? 'Bundle' : (reports?.initial ? 'Initial' : undefined))); return (
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="text-muted-foreground flex items-center gap-1"><Hash className="h-3.5 w-3.5" /> CID</span>
                        <span className="px-2 py-1 rounded-md bg-muted/40 font-mono text-xs">
                          {bestOscal.directory_cid || '—'}
                        </span>
                        {!!bestOscal.directory_cid && (
                          <button className="text-xs underline" onClick={async () => {
                            try { await navigator.clipboard.writeText(String(bestOscal.directory_cid)); toast({ title: 'Copied', description: 'CID copied to clipboard' }); } catch {}
                          }}>
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <span className="px-2 py-1 rounded-md text-emerald-300 border border-emerald-500/30 bg-emerald-500/10 text-xs flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" /> {kind}
                        </span>
                      </div>
                      ); })()}
                      <div className="grid md:grid-cols-2 gap-2">
                        {bestOscal.component_definition && (
                          <Button size="sm" variant="secondary" className="justify-start gap-2" onClick={() => openInNewTab(bestOscal.component_definition)}>
                            <FileCheck2 className="h-4 w-4" /> Component Definition
                          </Button>
                        )}
                        {bestOscal.assessment_plan && (
                          <Button size="sm" variant="secondary" className="justify-start gap-2" onClick={() => openInNewTab(bestOscal.assessment_plan)}>
                            <FileCheck2 className="h-4 w-4" /> Assessment Plan
                          </Button>
                        )}
                        {bestOscal.assessment_results && (
                          <Button size="sm" variant="secondary" className="justify-start gap-2" onClick={() => openInNewTab(bestOscal.assessment_results)}>
                            <FileCheck2 className="h-4 w-4" /> Assessment Results
                          </Button>
                        )}
                        {bestOscal.poam && (
                          <Button size="sm" variant="secondary" className="justify-start gap-2" onClick={() => openInNewTab(bestOscal.poam)}>
                            <FileCheck2 className="h-4 w-4" /> POA&M
                          </Button>
                        )}
                      </div>
                      <Button size="sm" onClick={downloadLiveOscal} disabled={loading.download} className="gap-2">
                        <Download className="h-4 w-4 mr-2" /> {loading.download ? 'Downloading…' : 'Download All'}
                      </Button>
                    </CardContent>
                  </Card>
                )}
                {/* Show empty state only if no derived links exist at all */}
                {!(bestOscal.directory_url || bestOscal.directory_cid || bestOscal.component_definition || bestOscal.assessment_plan || bestOscal.assessment_results || bestOscal.poam) && (
                  <div className="text-sm text-muted-foreground">No OSCAL links available for this artifact.</div>
                )}

                {/* Assessment summary extracted from assessment-results JSON */}
                {(assessment || typeof displayScore === 'number' || typeof displayPassed === 'number' || typeof displayFailed === 'number') && (
                  <Card className="border-foreground/10 overflow-hidden">
                    <CardHeader>
                      <CardTitle className="text-base">Assessment Summary</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-5">
                      {/* Hero line with score gauge */}
                      <div className="flex flex-col md:flex-row items-start md:items-center gap-5">
                        <div
                          className="relative h-24 w-24 rounded-full grid place-items-center"
                          style={{ backgroundImage: `conic-gradient(var(--tw-gradient-from), var(--tw-gradient-to))`,
                                   // Tailwind gradient via class below
                          }}
                        >
                          <div className={`absolute inset-0 rounded-full bg-gradient-to-br ${scoreColor}`} />
                          <div className="absolute inset-[6px] rounded-full bg-background" />
                          <div className="relative z-10 text-center">
                            <div className="text-2xl font-bold">{typeof displayScore === 'number' ? displayScore : '—'}</div>
                            <div className="text-[10px] text-muted-foreground">Score</div>
                          </div>
                        </div>
                        <div className="space-y-1">
                          <div className="text-lg font-medium flex items-center gap-2">
                            {assessment?.metadata?.title || '—'}
                          </div>
                          <div className="flex flex-wrap gap-2 text-xs">
                            <span className="px-2 py-1 rounded-md bg-muted/40 flex items-center gap-1"><Hash className="h-3.5 w-3.5" /> {assessment?.metadata?.['artifact-hash'] || '—'}</span>
                            <span className="px-2 py-1 rounded-md bg-muted/40">OSCAL {assessment?.metadata?.['oscal-version'] || '—'}</span>
                            <span className="px-2 py-1 rounded-md bg-muted/40">v{assessment?.metadata?.version || '—'}</span>
                          </div>
                        </div>
                      </div>

                      {/* Stats */}
                      <div className="grid md:grid-cols-3 gap-3 items-end">
                        <div>
                          <div className="text-xs text-muted-foreground">Last Modified</div>
                          <div className="text-sm">{assessment?.metadata?.['last-modified'] || '—'}</div>
                        </div>
                        <div>
                          <div className="text-xs text-muted-foreground">Controls Passed</div>
                          <div className="text-lg flex items-center gap-1 text-emerald-300"><CheckCircle2 className="h-4 w-4" /> {(displayPassed ?? assessment?.results?.controls_passed) ?? '—'}</div>
                        </div>
                        <div>
                          <div className="text-xs text-muted-foreground">Controls Failed</div>
                          <div className="text-lg flex items-center gap-1 text-rose-300"><XCircle className="h-4 w-4" /> {(displayFailed ?? assessment?.results?.controls_failed) ?? '—'}</div>
                        </div>
                      </div>
                      {/* Findings */}
                      <div className="space-y-2">
                        <div className="text-sm font-medium">Findings</div>
                        <div className="space-y-2">
                          {(assessment?.results?.findings || []).map((f: any, i: number) => (
                            <div key={i} className={`text-sm flex items-start justify-between gap-4 border rounded-md p-3 ${severityColor(f.severity)}`}>
                              <div className="space-y-1">
                                <div className="font-mono text-xs text-muted-foreground">{f.id}</div>
                                <div>{f.note}</div>
                              </div>
                              <Badge variant="outline" className={`shrink-0 capitalize ${severityColor(f.severity)}`}>
                                <AlertTriangle className="h-3.5 w-3.5 mr-1" /> {f.severity}
                              </Badge>
                            </div>
                          ))}
                          {(!assessment?.results?.findings || assessment.results.findings.length === 0) && (
                            <div className="text-sm text-muted-foreground">No findings listed.</div>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default AuditorPortal;