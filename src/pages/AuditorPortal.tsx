import React, { useMemo, useState } from 'react';
import { Shield, Download, CheckCircle2, XCircle, AlertTriangle, Hash, FileCheck2, Clock } from 'lucide-react';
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
  const [loading, setLoading] = useState({ lookup: false, download: false });
  const [assessment, setAssessment] = useState<any | null>(null);

  const NETWORK_BASE = 'https://testnet.explorer.perawallet.app';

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

  // UI helpers
  const score = assessment?.results?.score as number | undefined;
  const scoreColor = useMemo(() => {
    if (typeof score !== 'number') return 'from-zinc-700 to-zinc-800';
    if (score >= 85) return 'from-emerald-500 to-emerald-600';
    if (score >= 70) return 'from-amber-500 to-amber-600';
    return 'from-rose-500 to-rose-600';
  }, [score]);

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

  // Download from current live lookup 'reports'
  const downloadLiveOscal = async () => {
    if (!reports?.verified) { toast({ title: 'No verified OSCAL available', variant: 'destructive' }); return; }
    try {
      setLoading((s) => ({ ...s, download: true }));
      const v = reports.verified as any;
      const urls = [v.component_definition, v.assessment_plan, v.assessment_results, v.poam].filter(Boolean) as string[];
      if (!urls.length) { toast({ title: 'No OSCAL links available', variant: 'destructive' }); return; }
      for (const u of urls) {
        const name = u.includes('component-definition') ? 'component-definition.json'
          : u.includes('assessment-plan') ? 'assessment-plan.json'
          : u.includes('assessment-results') ? 'assessment-results.json'
          : u.includes('poam') ? 'poam.json'
          : 'oscal.json';
        await downloadUrlAs(u, name);
      }
      toast({ title: 'Downloaded', description: `${urls.length} OSCAL file(s)` });
    } catch (e: any) {
      toast({ title: 'Download failed', description: String(e), variant: 'destructive' });
    } finally {
      setLoading((s) => ({ ...s, download: false }));
    }
  };
  const downloadUrlAs = async (url: string, filename: string) => {
    const r = await fetch(toProxy(url), { mode: 'cors' });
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
      // Canonical: fetch reports by artifact hash
      const r = await verificationApi.reports(artifactHash.trim());
      setReports(r);
      // Load assessment-results JSON for summary if available
      try {
        const arUrl = r?.verified?.assessment_results;
        if (arUrl) {
          const res = await fetch(toProxy(arUrl));
          if (res.ok) {
            const json = await res.json().catch(() => null);
            setAssessment(json);
          } else {
            setAssessment(null);
          }
        } else {
          setAssessment(null);
        }
      } catch {
        setAssessment(null);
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

            {reports && (
              <div className="space-y-6">
                {/* Verified */}
                {reports.verified && (
                  <Card className="border-foreground/10 overflow-hidden">
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base flex items-center gap-2">
                          <Shield className="h-4 w-4 text-emerald-400" /> Verified OSCAL
                        </CardTitle>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Clock className="h-3.5 w-3.5" />
                          <span>{assessment?.metadata?.['last-modified'] || '—'}</span>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="text-muted-foreground flex items-center gap-1"><Hash className="h-3.5 w-3.5" /> CID</span>
                        <span className="px-2 py-1 rounded-md bg-muted/40 font-mono text-xs">
                          {reports.verified.directory_cid}
                        </span>
                        <span className="px-2 py-1 rounded-md text-emerald-300 border border-emerald-500/30 bg-emerald-500/10 text-xs flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                        </span>
                      </div>
                      <div className="grid md:grid-cols-2 gap-2">
                        {reports.verified.component_definition && (
                          <Button size="sm" variant="secondary" className="justify-start gap-2" onClick={() => downloadUrlAs(reports.verified.component_definition, 'component-definition.json')}>
                            <FileCheck2 className="h-4 w-4" /> Component Definition
                          </Button>
                        )}
                        {reports.verified.assessment_plan && (
                          <Button size="sm" variant="secondary" className="justify-start gap-2" onClick={() => downloadUrlAs(reports.verified.assessment_plan, 'assessment-plan.json')}>
                            <FileCheck2 className="h-4 w-4" /> Assessment Plan
                          </Button>
                        )}
                        {reports.verified.assessment_results && (
                          <Button size="sm" variant="secondary" className="justify-start gap-2" onClick={() => downloadUrlAs(reports.verified.assessment_results, 'assessment-results.json')}>
                            <FileCheck2 className="h-4 w-4" /> Assessment Results
                          </Button>
                        )}
                        {reports.verified.poam && (
                          <Button size="sm" variant="secondary" className="justify-start gap-2" onClick={() => downloadUrlAs(reports.verified.poam, 'poam.json')}>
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
                {/* Initial hidden as requested */}

                {!reports.verified && (
                  <div className="text-sm text-muted-foreground">No OSCAL links available for this artifact.</div>
                )}

                {/* Assessment summary extracted from assessment-results JSON */}
                {assessment && (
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
                            <div className="text-2xl font-bold">{typeof score === 'number' ? score : '—'}</div>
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
                          <div className="text-lg flex items-center gap-1 text-emerald-300"><CheckCircle2 className="h-4 w-4" /> {assessment?.results?.controls_passed ?? '—'}</div>
                        </div>
                        <div>
                          <div className="text-xs text-muted-foreground">Controls Failed</div>
                          <div className="text-lg flex items-center gap-1 text-rose-300"><XCircle className="h-4 w-4" /> {assessment?.results?.controls_failed ?? '—'}</div>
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