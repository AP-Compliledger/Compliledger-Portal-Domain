import React, { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, ChevronDown, ChevronRight } from 'lucide-react';
import { rmfSystemsApi } from '@/api';
import { parseApiError } from '@/lib/api-error';
import { getCachedOscalJson, setCachedOscalJson } from '@/lib/oscal-artifact-cache';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  artifactId: string | null;
  title: string;
};

export const OscalArtifactViewerDialog: React.FC<Props> = ({ open, onOpenChange, artifactId, title }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [json, setJson] = useState<Record<string, unknown> | null>(null);
  const [didLoadFromCache, setDidLoadFromCache] = useState(false);
  const [activeTab, setActiveTab] = useState<'report' | 'json'>('report');

  const load = async (opts?: { bypassCache?: boolean }) => {
    if (!open || !artifactId) return;
    const bypassCache = opts?.bypassCache === true;

    if (!bypassCache) {
      const cached = getCachedOscalJson(artifactId);
      if (cached) {
        setJson(cached);
        setDidLoadFromCache(true);
        return;
      }
    }

    setIsLoading(true);
    setError(null);
    setDidLoadFromCache(false);
    try {
      const artifact = await rmfSystemsApi.getArtifact(artifactId);
      const next = (artifact.oscal_json as Record<string, unknown>) || (artifact as unknown as Record<string, unknown>);
      setJson(next);
      setCachedOscalJson(artifactId, next);
    } catch (e: unknown) {
      setError(parseApiError(e));
    } finally {
      setIsLoading(false);
    }
  };

  const pretty = useMemo(() => {
    if (!json) return '';
    try {
      return JSON.stringify(json, null, 2);
    } catch {
      return String(json);
    }
  }, [json]);

  const root = useMemo(() => {
    if (!json) return null;
    const keys = Object.keys(json);
    const rootKey = keys.length ? keys[0] : 'oscal';
    const value = (json as any)?.[rootKey] ?? json;
    return { rootKey, value } as { rootKey: string; value: any };
  }, [json]);

  const meta = useMemo(() => {
    const md = root?.value?.metadata;
    const props = Array.isArray(root?.value?.props) ? root?.value?.props : [];
    const propMap = new Map<string, string>();
    props.forEach((p: any) => {
      const k = String(p?.name || '');
      const v = String(p?.value || '');
      if (k) propMap.set(k, v);
    });

    return {
      title: String(md?.title || ''),
      oscalVersion: String(md?.['oscal-version'] || ''),
      lastModified: String(md?.['last-modified'] || ''),
      version: String(md?.version || ''),
      snapshotId: propMap.get('controlhub-snapshot-id') || '',
      snapshotHash: propMap.get('controlhub-snapshot-hash') || '',
    };
  }, [root]);

  const sarSummary = useMemo(() => {
    if (root?.rootKey !== 'assessment-results') return null;
    const results = Array.isArray(root.value?.results) ? root.value.results : [];
    const first = results[0];
    const props = Array.isArray(first?.props) ? first.props : [];
    const propMap = new Map<string, string>();
    props.forEach((p: any) => {
      const k = String(p?.name || '');
      const v = String(p?.value || '');
      if (k) propMap.set(k, v);
    });
    const findings = Array.isArray(first?.findings) ? first.findings : [];
    const observations = Array.isArray(first?.observations) ? first.observations : [];

    const findingRows = findings.map((f: any) => {
      const fProps = Array.isArray(f?.props) ? f.props : [];
      const fPropMap = new Map<string, string>();
      fProps.forEach((p: any) => {
        const k = String(p?.name || '');
        const v = String(p?.value || '');
        if (k) fPropMap.set(k, v);
      });
      const relatedObs = Array.isArray(f?.['related-observations']) ? f['related-observations'] : [];
      return {
        id: String(f?.uuid || ''),
        controlId: String(f?.target?.['target-id'] || ''),
        title: String(f?.title || ''),
        description: String(f?.description || ''),
        severity: String(fPropMap.get('severity') || ''),
        status: String(fPropMap.get('status') || ''),
        targetState: String(f?.target?.status?.state || ''),
        relatedObservationIds: relatedObs.map((o: any) => String(o?.['observation-uuid'] || '')),
      };
    });

    const observationRows = observations.map((o: any) => {
      const oProps = Array.isArray(o?.props) ? o.props : [];
      const oPropMap = new Map<string, string>();
      oProps.forEach((p: any) => {
        const k = String(p?.name || '');
        const v = String(p?.value || '');
        if (k) oPropMap.set(k, v);
      });
      const methods = Array.isArray(o?.methods) ? o.methods.map((m: any) => String(m || '')) : [];
      const subjects = Array.isArray(o?.subjects) ? o.subjects : [];
      return {
        id: String(o?.uuid || ''),
        title: String(o?.title || ''),
        description: String(o?.description || ''),
        methods: methods.join(', '),
        collected: String(o?.collected || ''),
        subjectRefs: subjects.map((s: any) => String(s?.['subject-uuid'] || s?.['uuid-ref'] || '')),
        evidenceType: oPropMap.get('evidence-type') || '',
      };
    });

    return {
      resultUuid: String(first?.uuid || ''),
      resultTitle: String(first?.title || ''),
      startTime: String(first?.start || ''),
      totalControls: propMap.get('total-controls') || '',
      findingsCount: propMap.get('findings-count') || String(findingRows.length || ''),
      passedControls: propMap.get('passed-controls') || '',
      failedControls: propMap.get('failed-controls') || '',
      findings: findingRows,
      observations: observationRows,
    };
  }, [root]);

  const poamSummary = useMemo(() => {
    if (root?.rootKey !== 'plan-of-action-and-milestones') return null;
    const items = Array.isArray(root.value?.['poam-items']) ? root.value['poam-items'] : [];
    const rows = items.map((it: any, idx: number) => {
      const props = Array.isArray(it?.props) ? it.props : [];
      const propMap = new Map<string, string>();
      props.forEach((p: any) => {
        const k = String(p?.name || '');
        const v = String(p?.value || '');
        if (k) propMap.set(k, v);
      });

      const milestones = Array.isArray(it?.milestones) ? it.milestones : [];
      const milestoneDates = milestones
        .map((m: any) => String(m?.schedule?.['task-date'] || m?.schedule?.task_date || ''))
        .filter(Boolean);
      const milestoneTitles = milestones.map((m: any) => String(m?.title || '')).filter(Boolean);

      const relatedFindings = Array.isArray(it?.['related-findings']) ? it['related-findings'] : [];
      const relatedFindingUuids = relatedFindings.map((rf: any) => String(rf?.['finding-uuid'] || '')).filter(Boolean);

      return {
        id: String(it?.uuid || it?.id || idx),
        controlId: propMap.get('control-id') || '',
        severity: propMap.get('severity') || '',
        status: propMap.get('status') || '',
        title: String(it?.title || ''),
        description: String(it?.description || ''),
        milestoneDates,
        milestoneTitles,
        relatedFindingUuids,
      };
    });

    return { count: rows.length, items: rows };
  }, [root]);

  const cdSummary = useMemo(() => {
    if (root?.rootKey !== 'component-definition') return null;
    const components = Array.isArray(root.value?.components) ? root.value.components : [];
    const rows = components.map((c: any, idx: number) => {
      const cProps = Array.isArray(c?.props) ? c.props : [];
      const cPropMap = new Map<string, string>();
      cProps.forEach((p: any) => {
        const k = String(p?.name || '');
        const v = String(p?.value || '');
        if (k) cPropMap.set(k, v);
      });
      const ctrlImpls = Array.isArray(c?.['control-implementations']) ? c['control-implementations'] : [];
      const implRequirements: Array<{ controlId: string; description: string }> = [];
      ctrlImpls.forEach((ci: any) => {
        const reqs = Array.isArray(ci?.['implemented-requirements']) ? ci['implemented-requirements'] : [];
        reqs.forEach((r: any) => {
          implRequirements.push({
            controlId: String(r?.['control-id'] || ''),
            description: String(r?.description || ''),
          });
        });
      });
      const respRoles = Array.isArray(c?.['responsible-roles']) ? c['responsible-roles'] : [];
      return {
        id: String(c?.uuid || c?.id || idx),
        title: String(c?.title || c?.name || ''),
        type: String(c?.type || ''),
        description: String(c?.description || ''),
        version: cPropMap.get('version') || '',
        vendor: cPropMap.get('vendor') || '',
        controlImplementations: implRequirements,
        responsibleRoles: respRoles.map((rr: any) => String(rr?.['role-id'] || '')),
      };
    });
    return { count: rows.length, components: rows };
  }, [root]);

  const sspSummary = useMemo(() => {
    if (root?.rootKey !== 'system-security-plan') return null;
    const sys = root.value?.['system-characteristics'] || root.value?.system_characteristics;
    const impl = root.value?.['system-implementation'] || root.value?.system_implementation;
    const ctrlImpl = root.value?.['control-implementation'] || root.value?.control_implementation;
    const importProfile = root.value?.['import-profile'] || root.value?.import_profile;

    const components = Array.isArray(impl?.components) ? impl.components : [];
    const users = Array.isArray(impl?.users) ? impl.users : [];
    const implReqs = Array.isArray(ctrlImpl?.['implemented-requirements']) ? ctrlImpl['implemented-requirements'] : [];

    const sysInfo = sys?.['system-information'] || sys?.system_information;
    const infoTypes = Array.isArray(sysInfo?.['information-types']) ? sysInfo['information-types'] : [];

    const authBoundary = sys?.['authorization-boundary'] || sys?.authorization_boundary;
    const securityLevel = sys?.['security-sensitivity-level'] || sys?.security_sensitivity_level || '';

    const componentRows = components.map((c: any, idx: number) => ({
      id: String(c?.uuid || idx),
      title: String(c?.title || c?.name || ''),
      type: String(c?.type || ''),
      description: String(c?.description || ''),
      status: String(c?.status?.state || ''),
    }));

    const userRows = users.map((u: any, idx: number) => {
      const roleIds = Array.isArray(u?.['role-ids']) ? u['role-ids'] : [];
      return {
        id: String(u?.uuid || idx),
        title: String(u?.title || u?.name || ''),
        description: String(u?.description || ''),
        roleIds: roleIds.map((r: any) => String(r || '')),
      };
    });

    const controlRows = implReqs.slice(0, 300).map((r: any, idx: number) => {
      const statements = Array.isArray(r?.statements) ? r.statements : [];
      const stmtTexts = statements.map((s: any) => String(s?.description || '')).filter(Boolean);
      return {
        id: String(r?.uuid || idx),
        controlId: String(r?.['control-id'] || ''),
        description: String(r?.description || ''),
        statements: stmtTexts,
      };
    });

    const infoTypeRows = infoTypes.map((it: any, idx: number) => ({
      id: String(it?.uuid || idx),
      title: String(it?.title || ''),
      description: String(it?.description || ''),
      confidentiality: String(it?.['confidentiality-impact']?.base || ''),
      integrity: String(it?.['integrity-impact']?.base || ''),
      availability: String(it?.['availability-impact']?.base || ''),
    }));

    return {
      systemName: String(sys?.['system-name'] || sys?.system_name || sys?.title || ''),
      systemDescription: String(sys?.description || ''),
      securitySensitivityLevel: securityLevel,
      authorizationBoundaryDesc: String(authBoundary?.description || ''),
      importProfileHref: String(importProfile?.href || ''),
      componentCount: components.length,
      components: componentRows,
      userCount: users.length,
      users: userRows,
      controlImplementationCount: implReqs.length,
      controlImplementations: controlRows,
      informationTypes: infoTypeRows,
    };
  }, [root]);

  const sapSummary = useMemo(() => {
    if (root?.rootKey !== 'assessment-plan') return null;
    const tasks = Array.isArray(root.value?.tasks) ? root.value.tasks : [];
    const subjects = Array.isArray(root.value?.['assessment-subjects']) ? root.value['assessment-subjects'] : [];
    const importSsp = root.value?.['import-ssp'] || root.value?.import_ssp;
    const localDefs = root.value?.['local-definitions'] || root.value?.local_definitions;
    const activities = Array.isArray(localDefs?.activities) ? localDefs.activities : [];
    const objectives = Array.isArray(localDefs?.objectives) ? localDefs.objectives : [];

    const taskRows = tasks.map((t: any, idx: number) => {
      const tProps = Array.isArray(t?.props) ? t.props : [];
      const tPropMap = new Map<string, string>();
      tProps.forEach((p: any) => {
        const k = String(p?.name || '');
        const v = String(p?.value || '');
        if (k) tPropMap.set(k, v);
      });
      const assocActivities = Array.isArray(t?.['associated-activities']) ? t['associated-activities'] : [];
      return {
        id: String(t?.uuid || idx),
        title: String(t?.title || ''),
        description: String(t?.description || ''),
        type: String(t?.type || tPropMap.get('type') || ''),
        associatedActivityIds: assocActivities.map((a: any) => String(a?.['activity-uuid'] || '')),
      };
    });

    const subjectRows = subjects.map((s: any, idx: number) => {
      const includeAll = s?.['include-all'] || null;
      const includeSubjects = Array.isArray(s?.['include-subjects']) ? s['include-subjects'] : [];
      return {
        id: String(s?.uuid || idx),
        type: String(s?.type || ''),
        description: String(s?.description || ''),
        includeAll: !!includeAll,
        includeSubjectRefs: includeSubjects.map((is: any) => String(is?.['subject-uuid'] || '')),
      };
    });

    const activityRows = activities.map((a: any, idx: number) => {
      const steps = Array.isArray(a?.steps) ? a.steps : [];
      return {
        id: String(a?.uuid || idx),
        title: String(a?.title || ''),
        description: String(a?.description || ''),
        stepCount: steps.length,
      };
    });

    return {
      importSspHref: String(importSsp?.href || ''),
      taskCount: tasks.length,
      tasks: taskRows,
      subjectCount: subjects.length,
      subjects: subjectRows,
      activityCount: activities.length,
      activities: activityRows,
      objectiveCount: objectives.length,
    };
  }, [root]);

  const docTypeBadge = useMemo(() => {
    const key = root?.rootKey;
    if (!key) return null;
    const label =
      key === 'component-definition' ? 'Component Definition' :
      key === 'system-security-plan' ? 'SSP' :
      key === 'assessment-plan' ? 'SAP' :
      key === 'assessment-results' ? 'SAR' :
      key === 'plan-of-action-and-milestones' ? 'POA&M' :
      key;
    return <Badge variant="outline">{label}</Badge>;
  }, [root]);

  useEffect(() => {
    setError(null);
    setJson(null);
    setDidLoadFromCache(false);
    setActiveTab('report');
    load();
  }, [open, artifactId]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        {isLoading && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading artifact...
          </div>
        )}

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {!isLoading && !error && json && (
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)}>
            <div className="flex items-center justify-between gap-3">
              <TabsList>
                <TabsTrigger value="report">Report</TabsTrigger>
                <TabsTrigger value="json">Raw JSON</TabsTrigger>
              </TabsList>
              {docTypeBadge}
            </div>

            <TabsContent value="report">
              <ScrollArea className="h-[65vh] rounded-md border">
                <div className="p-4 space-y-4">
                  <Card>
                    <CardContent className="pt-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                        <div>
                          <div className="text-muted-foreground">Title</div>
                          <div className="font-medium break-words">{meta.title || '—'}</div>
                        </div>
                        <div>
                          <div className="text-muted-foreground">OSCAL Version</div>
                          <div className="font-medium">{meta.oscalVersion || '—'}</div>
                        </div>
                        <div>
                          <div className="text-muted-foreground">Last Modified</div>
                          <div className="font-medium">{meta.lastModified || '—'}</div>
                        </div>
                        <div>
                          <div className="text-muted-foreground">Doc Version</div>
                          <div className="font-medium">{meta.version || '—'}</div>
                        </div>
                        <div>
                          <div className="text-muted-foreground">Snapshot ID</div>
                          <div className="font-medium break-words">{meta.snapshotId || '—'}</div>
                        </div>
                        <div>
                          <div className="text-muted-foreground">Snapshot Hash</div>
                          <div className="font-medium break-words">{meta.snapshotHash || '—'}</div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {sarSummary && (
                    <>
                      <Card>
                        <CardHeader className="pb-2">
                          <CardTitle className="text-base">Assessment Summary</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                            <div className="p-3 bg-muted rounded-lg text-center">
                              <div className="text-2xl font-bold">{sarSummary.totalControls || '—'}</div>
                              <div className="text-xs text-muted-foreground">Total Controls</div>
                            </div>
                            <div className="p-3 bg-green-50 rounded-lg text-center">
                              <div className="text-2xl font-bold text-green-600">{sarSummary.passedControls || '—'}</div>
                              <div className="text-xs text-green-700">Passed</div>
                            </div>
                            <div className="p-3 bg-red-50 rounded-lg text-center">
                              <div className="text-2xl font-bold text-red-600">{sarSummary.failedControls || sarSummary.findingsCount || '—'}</div>
                              <div className="text-xs text-red-700">Failed/Findings</div>
                            </div>
                            <div className="p-3 bg-amber-50 rounded-lg text-center">
                              <div className="text-2xl font-bold text-amber-600">{sarSummary.observations.length}</div>
                              <div className="text-xs text-amber-700">Observations</div>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                            <div>
                              <div className="text-muted-foreground">Result UUID</div>
                              <div className="font-mono text-xs break-all">{sarSummary.resultUuid || '—'}</div>
                            </div>
                            <div>
                              <div className="text-muted-foreground">Assessment Start</div>
                              <div className="font-medium">{sarSummary.startTime || '—'}</div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>

                      <Card>
                        <CardHeader className="pb-2">
                          <div className="flex items-center justify-between">
                            <CardTitle className="text-base">Findings</CardTitle>
                            <Badge variant="secondary">{sarSummary.findings.length} total</Badge>
                          </div>
                        </CardHeader>
                        <CardContent>
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="w-20">Control</TableHead>
                                <TableHead className="w-20">Severity</TableHead>
                                <TableHead className="w-20">Status</TableHead>
                                <TableHead className="w-24">State</TableHead>
                                <TableHead>Title</TableHead>
                                <TableHead>Description</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {sarSummary.findings.slice(0, 100).map((f) => (
                                <TableRow key={f.id}>
                                  <TableCell className="font-medium">{f.controlId || '—'}</TableCell>
                                  <TableCell>
                                    <Badge variant={f.severity === 'high' ? 'destructive' : f.severity === 'medium' ? 'secondary' : 'outline'} className="text-xs">
                                      {f.severity || '—'}
                                    </Badge>
                                  </TableCell>
                                  <TableCell>{f.status || '—'}</TableCell>
                                  <TableCell className="text-xs">{f.targetState || '—'}</TableCell>
                                  <TableCell className="break-words text-sm">{f.title || '—'}</TableCell>
                                  <TableCell className="break-words text-xs text-muted-foreground max-w-xs">{f.description || '—'}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                          {sarSummary.findings.length > 100 && (
                            <div className="text-xs text-muted-foreground mt-2">Showing first 100 of {sarSummary.findings.length} findings.</div>
                          )}
                        </CardContent>
                      </Card>

                      {sarSummary.observations.length > 0 && (
                        <Card>
                          <CardHeader className="pb-2">
                            <div className="flex items-center justify-between">
                              <CardTitle className="text-base">Observations</CardTitle>
                              <Badge variant="secondary">{sarSummary.observations.length} total</Badge>
                            </div>
                          </CardHeader>
                          <CardContent>
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Title</TableHead>
                                  <TableHead>Methods</TableHead>
                                  <TableHead>Collected</TableHead>
                                  <TableHead>Description</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {sarSummary.observations.slice(0, 50).map((o) => (
                                  <TableRow key={o.id}>
                                    <TableCell className="font-medium text-sm">{o.title || '—'}</TableCell>
                                    <TableCell className="text-xs">{o.methods || '—'}</TableCell>
                                    <TableCell className="text-xs">{o.collected || '—'}</TableCell>
                                    <TableCell className="break-words text-xs text-muted-foreground max-w-sm">{o.description || '—'}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                            {sarSummary.observations.length > 50 && (
                              <div className="text-xs text-muted-foreground mt-2">Showing first 50 of {sarSummary.observations.length} observations.</div>
                            )}
                          </CardContent>
                        </Card>
                      )}
                    </>
                  )}

                  {poamSummary && (
                    <Card>
                      <CardHeader className="pb-2">
                        <div className="flex items-center justify-between">
                          <CardTitle className="text-base">POA&M Items</CardTitle>
                          <Badge variant="secondary">Items: {poamSummary.count}</Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        {poamSummary.items.map((it) => (
                          <Collapsible key={it.id} className="border rounded-lg">
                            <div className="flex items-start justify-between gap-3 p-3">
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <Badge variant="outline" className="font-mono">{it.controlId || '—'}</Badge>
                                  <Badge variant={it.severity === 'high' ? 'destructive' : it.severity === 'medium' ? 'secondary' : 'outline'} className="text-xs">
                                    {it.severity || '—'}
                                  </Badge>
                                  <Badge variant="secondary" className="text-xs">{it.status || '—'}</Badge>
                                  {it.milestoneDates.length > 0 && (
                                    <Badge variant="outline" className="text-xs">Target: {it.milestoneDates[0]}</Badge>
                                  )}
                                </div>
                                <div className="font-medium break-words">{it.title || '—'}</div>
                              </div>

                              <CollapsibleTrigger asChild>
                                <Button variant="outline" size="sm" className="shrink-0">
                                  Details
                                </Button>
                              </CollapsibleTrigger>
                            </div>

                            <CollapsibleContent>
                              <div className="px-3 pb-3 space-y-3">
                                <div className="text-sm">
                                  <div className="text-muted-foreground">Description</div>
                                  <div className="break-words">{it.description || '—'}</div>
                                </div>

                                {it.milestoneTitles.length > 0 && (
                                  <div className="space-y-2">
                                    <div className="text-sm font-medium">Milestones</div>
                                    <Table>
                                      <TableHeader>
                                        <TableRow>
                                          <TableHead>Title</TableHead>
                                          <TableHead className="w-32">Task Date</TableHead>
                                        </TableRow>
                                      </TableHeader>
                                      <TableBody>
                                        {it.milestoneTitles.map((t, idx) => (
                                          <TableRow key={`${it.id}-ms-${idx}`}>
                                            <TableCell className="break-words">{t || '—'}</TableCell>
                                            <TableCell>{it.milestoneDates[idx] || '—'}</TableCell>
                                          </TableRow>
                                        ))}
                                      </TableBody>
                                    </Table>
                                  </div>
                                )}

                                {it.relatedFindingUuids.length > 0 && (
                                  <div className="space-y-1">
                                    <div className="text-sm font-medium">Related Findings</div>
                                    <div className="flex flex-col gap-1">
                                      {it.relatedFindingUuids.map((u, idx) => (
                                        <div key={`${it.id}-rf-${idx}`} className="font-mono text-xs break-all">
                                          {u}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </CollapsibleContent>
                          </Collapsible>
                        ))}
                      </CardContent>
                    </Card>
                  )}

                  {cdSummary && (
                    <>
                      <Card>
                        <CardHeader className="pb-2">
                          <div className="flex items-center justify-between">
                            <CardTitle className="text-base">Components</CardTitle>
                            <Badge variant="secondary">{cdSummary.count} total</Badge>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          {cdSummary.components.slice(0, 50).map((c) => (
                            <div key={c.id} className="border rounded-lg p-3 space-y-2">
                              <div className="flex items-center justify-between">
                                <div className="font-semibold">{c.title || '—'}</div>
                                <Badge variant="outline">{c.type || '—'}</Badge>
                              </div>
                              <div className="text-sm text-muted-foreground">{c.description || '—'}</div>
                              {(c.version || c.vendor) && (
                                <div className="flex gap-4 text-xs">
                                  {c.version && <span><span className="text-muted-foreground">Version:</span> {c.version}</span>}
                                  {c.vendor && <span><span className="text-muted-foreground">Vendor:</span> {c.vendor}</span>}
                                </div>
                              )}
                              {c.responsibleRoles.length > 0 && (
                                <div className="text-xs">
                                  <span className="text-muted-foreground">Responsible Roles:</span> {c.responsibleRoles.join(', ')}
                                </div>
                              )}
                              {c.controlImplementations.length > 0 && (
                                <div className="mt-2">
                                  <div className="text-xs font-medium mb-1">Control Implementations ({c.controlImplementations.length})</div>
                                  <div className="max-h-40 overflow-y-auto">
                                    <Table>
                                      <TableHeader>
                                        <TableRow>
                                          <TableHead className="text-xs w-24">Control ID</TableHead>
                                          <TableHead className="text-xs">Description</TableHead>
                                        </TableRow>
                                      </TableHeader>
                                      <TableBody>
                                        {c.controlImplementations.slice(0, 20).map((ci, idx) => (
                                          <TableRow key={idx}>
                                            <TableCell className="font-mono text-xs">{ci.controlId || '—'}</TableCell>
                                            <TableCell className="text-xs text-muted-foreground break-words">{ci.description || '—'}</TableCell>
                                          </TableRow>
                                        ))}
                                      </TableBody>
                                    </Table>
                                    {c.controlImplementations.length > 20 && (
                                      <div className="text-xs text-muted-foreground mt-1">+{c.controlImplementations.length - 20} more controls</div>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                          {cdSummary.components.length > 50 && (
                            <div className="text-xs text-muted-foreground">Showing first 50 of {cdSummary.count} components.</div>
                          )}
                        </CardContent>
                      </Card>
                    </>
                  )}

                  {sspSummary && (
                    <>
                      <Card>
                        <CardHeader className="pb-2">
                          <CardTitle className="text-base">System Characteristics</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                            <div>
                              <div className="text-muted-foreground">System Name</div>
                              <div className="font-medium break-words">{sspSummary.systemName || '—'}</div>
                            </div>
                            <div>
                              <div className="text-muted-foreground">Security Sensitivity Level</div>
                              <div className="font-medium">{sspSummary.securitySensitivityLevel || '—'}</div>
                            </div>
                          </div>
                          {sspSummary.systemDescription && (
                            <div>
                              <div className="text-muted-foreground text-sm">System Description</div>
                              <div className="text-sm break-words">{sspSummary.systemDescription}</div>
                            </div>
                          )}
                          {sspSummary.authorizationBoundaryDesc && (
                            <div>
                              <div className="text-muted-foreground text-sm">Authorization Boundary</div>
                              <div className="text-sm break-words">{sspSummary.authorizationBoundaryDesc}</div>
                            </div>
                          )}
                          {sspSummary.importProfileHref && (
                            <div>
                              <div className="text-muted-foreground text-sm">Import Profile</div>
                              <div className="font-mono text-xs break-all">{sspSummary.importProfileHref}</div>
                            </div>
                          )}
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <div className="p-3 bg-muted rounded-lg text-center">
                              <div className="text-xl font-bold">{sspSummary.componentCount}</div>
                              <div className="text-xs text-muted-foreground">Components</div>
                            </div>
                            <div className="p-3 bg-muted rounded-lg text-center">
                              <div className="text-xl font-bold">{sspSummary.userCount}</div>
                              <div className="text-xs text-muted-foreground">Users</div>
                            </div>
                            <div className="p-3 bg-muted rounded-lg text-center">
                              <div className="text-xl font-bold">{sspSummary.controlImplementationCount}</div>
                              <div className="text-xs text-muted-foreground">Controls Implemented</div>
                            </div>
                            <div className="p-3 bg-muted rounded-lg text-center">
                              <div className="text-xl font-bold">{sspSummary.informationTypes.length}</div>
                              <div className="text-xs text-muted-foreground">Information Types</div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>

                      {sspSummary.informationTypes.length > 0 && (
                        <Card>
                          <CardHeader className="pb-2">
                            <div className="flex items-center justify-between">
                              <CardTitle className="text-base">Information Types</CardTitle>
                              <Badge variant="secondary">{sspSummary.informationTypes.length} total</Badge>
                            </div>
                          </CardHeader>
                          <CardContent>
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Title</TableHead>
                                  <TableHead>Confidentiality</TableHead>
                                  <TableHead>Integrity</TableHead>
                                  <TableHead>Availability</TableHead>
                                  <TableHead>Description</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {sspSummary.informationTypes.map((it) => (
                                  <TableRow key={it.id}>
                                    <TableCell className="font-medium text-sm">{it.title || '—'}</TableCell>
                                    <TableCell className="text-xs">{it.confidentiality || '—'}</TableCell>
                                    <TableCell className="text-xs">{it.integrity || '—'}</TableCell>
                                    <TableCell className="text-xs">{it.availability || '—'}</TableCell>
                                    <TableCell className="text-xs text-muted-foreground break-words max-w-xs">{it.description || '—'}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </CardContent>
                        </Card>
                      )}

                      {sspSummary.components.length > 0 && (
                        <Card>
                          <CardHeader className="pb-2">
                            <div className="flex items-center justify-between">
                              <CardTitle className="text-base">System Components</CardTitle>
                              <Badge variant="secondary">{sspSummary.componentCount} total</Badge>
                            </div>
                          </CardHeader>
                          <CardContent>
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Title</TableHead>
                                  <TableHead>Type</TableHead>
                                  <TableHead>Status</TableHead>
                                  <TableHead>Description</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {sspSummary.components.slice(0, 50).map((c) => (
                                  <TableRow key={c.id}>
                                    <TableCell className="font-medium text-sm">{c.title || '—'}</TableCell>
                                    <TableCell><Badge variant="outline" className="text-xs">{c.type || '—'}</Badge></TableCell>
                                    <TableCell className="text-xs">{c.status || '—'}</TableCell>
                                    <TableCell className="text-xs text-muted-foreground break-words max-w-xs">{c.description || '—'}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                            {sspSummary.components.length > 50 && (
                              <div className="text-xs text-muted-foreground mt-2">Showing first 50 of {sspSummary.componentCount} components.</div>
                            )}
                          </CardContent>
                        </Card>
                      )}

                      {sspSummary.users.length > 0 && (
                        <Card>
                          <CardHeader className="pb-2">
                            <div className="flex items-center justify-between">
                              <CardTitle className="text-base">System Users</CardTitle>
                              <Badge variant="secondary">{sspSummary.userCount} total</Badge>
                            </div>
                          </CardHeader>
                          <CardContent>
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Title</TableHead>
                                  <TableHead>Roles</TableHead>
                                  <TableHead>Description</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {sspSummary.users.slice(0, 30).map((u) => (
                                  <TableRow key={u.id}>
                                    <TableCell className="font-medium text-sm">{u.title || '—'}</TableCell>
                                    <TableCell className="text-xs">{u.roleIds.join(', ') || '—'}</TableCell>
                                    <TableCell className="text-xs text-muted-foreground break-words max-w-xs">{u.description || '—'}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                            {sspSummary.users.length > 30 && (
                              <div className="text-xs text-muted-foreground mt-2">Showing first 30 of {sspSummary.userCount} users.</div>
                            )}
                          </CardContent>
                        </Card>
                      )}

                      {sspSummary.controlImplementations.length > 0 && (
                        <Card>
                          <CardHeader className="pb-2">
                            <div className="flex items-center justify-between">
                              <CardTitle className="text-base">Control Implementations</CardTitle>
                              <Badge variant="secondary">{sspSummary.controlImplementationCount} total</Badge>
                            </div>
                          </CardHeader>
                          <CardContent>
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead className="w-24">Control ID</TableHead>
                                  <TableHead>Description</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {sspSummary.controlImplementations.slice(0, 100).map((ci) => (
                                  <TableRow key={ci.id}>
                                    <TableCell className="font-mono font-medium text-sm">{ci.controlId || '—'}</TableCell>
                                    <TableCell className="text-xs text-muted-foreground break-words">{ci.description || '—'}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                            {sspSummary.controlImplementations.length > 100 && (
                              <div className="text-xs text-muted-foreground mt-2">Showing first 100 of {sspSummary.controlImplementationCount} control implementations.</div>
                            )}
                          </CardContent>
                        </Card>
                      )}
                    </>
                  )}

                  {sapSummary && (
                    <>
                      <Card>
                        <CardHeader className="pb-2">
                          <CardTitle className="text-base">Assessment Plan Overview</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          {sapSummary.importSspHref && (
                            <div>
                              <div className="text-muted-foreground text-sm">Import SSP Reference</div>
                              <div className="font-mono text-xs break-all">{sapSummary.importSspHref}</div>
                            </div>
                          )}
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <div className="p-3 bg-muted rounded-lg text-center">
                              <div className="text-xl font-bold">{sapSummary.subjectCount}</div>
                              <div className="text-xs text-muted-foreground">Assessment Subjects</div>
                            </div>
                            <div className="p-3 bg-muted rounded-lg text-center">
                              <div className="text-xl font-bold">{sapSummary.taskCount}</div>
                              <div className="text-xs text-muted-foreground">Tasks</div>
                            </div>
                            <div className="p-3 bg-muted rounded-lg text-center">
                              <div className="text-xl font-bold">{sapSummary.activityCount}</div>
                              <div className="text-xs text-muted-foreground">Activities</div>
                            </div>
                            <div className="p-3 bg-muted rounded-lg text-center">
                              <div className="text-xl font-bold">{sapSummary.objectiveCount}</div>
                              <div className="text-xs text-muted-foreground">Objectives</div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>

                      {sapSummary.subjects.length > 0 && (
                        <Card>
                          <CardHeader className="pb-2">
                            <div className="flex items-center justify-between">
                              <CardTitle className="text-base">Assessment Subjects</CardTitle>
                              <Badge variant="secondary">{sapSummary.subjectCount} total</Badge>
                            </div>
                          </CardHeader>
                          <CardContent>
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Type</TableHead>
                                  <TableHead>Include All</TableHead>
                                  <TableHead>Description</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {sapSummary.subjects.map((s) => (
                                  <TableRow key={s.id}>
                                    <TableCell className="font-medium text-sm">{s.type || '—'}</TableCell>
                                    <TableCell className="text-xs">{s.includeAll ? 'Yes' : 'No'}</TableCell>
                                    <TableCell className="text-xs text-muted-foreground break-words max-w-sm">{s.description || '—'}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </CardContent>
                        </Card>
                      )}

                      {sapSummary.tasks.length > 0 && (
                        <Card>
                          <CardHeader className="pb-2">
                            <div className="flex items-center justify-between">
                              <CardTitle className="text-base">Assessment Tasks</CardTitle>
                              <Badge variant="secondary">{sapSummary.taskCount} total</Badge>
                            </div>
                          </CardHeader>
                          <CardContent>
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Title</TableHead>
                                  <TableHead>Type</TableHead>
                                  <TableHead>Description</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {sapSummary.tasks.slice(0, 50).map((t) => (
                                  <TableRow key={t.id}>
                                    <TableCell className="font-medium text-sm">{t.title || '—'}</TableCell>
                                    <TableCell><Badge variant="outline" className="text-xs">{t.type || '—'}</Badge></TableCell>
                                    <TableCell className="text-xs text-muted-foreground break-words max-w-sm">{t.description || '—'}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                            {sapSummary.tasks.length > 50 && (
                              <div className="text-xs text-muted-foreground mt-2">Showing first 50 of {sapSummary.taskCount} tasks.</div>
                            )}
                          </CardContent>
                        </Card>
                      )}

                      {sapSummary.activities.length > 0 && (
                        <Card>
                          <CardHeader className="pb-2">
                            <div className="flex items-center justify-between">
                              <CardTitle className="text-base">Assessment Activities</CardTitle>
                              <Badge variant="secondary">{sapSummary.activityCount} total</Badge>
                            </div>
                          </CardHeader>
                          <CardContent>
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Title</TableHead>
                                  <TableHead>Steps</TableHead>
                                  <TableHead>Description</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {sapSummary.activities.slice(0, 30).map((a) => (
                                  <TableRow key={a.id}>
                                    <TableCell className="font-medium text-sm">{a.title || '—'}</TableCell>
                                    <TableCell className="text-xs">{a.stepCount}</TableCell>
                                    <TableCell className="text-xs text-muted-foreground break-words max-w-sm">{a.description || '—'}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                            {sapSummary.activities.length > 30 && (
                              <div className="text-xs text-muted-foreground mt-2">Showing first 30 of {sapSummary.activityCount} activities.</div>
                            )}
                          </CardContent>
                        </Card>
                      )}
                    </>
                  )}

                  {!sarSummary && !poamSummary && !cdSummary && !sspSummary && !sapSummary && (
                    <Card>
                      <CardContent className="pt-4 text-sm text-muted-foreground">
                        No formatted renderer available for this OSCAL root: <span className="font-medium">{root?.rootKey}</span>
                      </CardContent>
                    </Card>
                  )}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="json">
              <ScrollArea className="h-[65vh] rounded-md border">
                <pre className="p-4 text-xs leading-relaxed whitespace-pre-wrap break-words">{pretty}</pre>
              </ScrollArea>
            </TabsContent>
          </Tabs>
        )}

        <div className="flex justify-between">
          <div className="text-xs text-muted-foreground">
            {didLoadFromCache ? 'Loaded from cache' : 'Loaded from API'}
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => load({ bypassCache: true })}
              disabled={!artifactId || isLoading}
            >
              Refresh
            </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
