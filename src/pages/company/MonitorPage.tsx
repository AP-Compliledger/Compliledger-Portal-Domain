import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ChevronRight,
  Activity,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Eye,
  Shield,
  AlertTriangle,
  RefreshCw,
  Clock,
  Radio,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';
import { useSystem, useGatesStatus } from '@/hooks/useSystems';
import { rmfSystemsApi } from '@/api';
import { Skeleton } from '@/components/ui/skeleton';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface MonitoringSignal {
  id: string;
  name: string;
  description: string;
  icon: React.ElementType;
}

const MONITORING_SIGNALS: MonitoringSignal[] = [
  { id: 'sbom_drift', name: 'SBOM Drift Detection', description: 'Monitor software dependencies for changes', icon: Activity },
  { id: 'iac_drift', name: 'IaC Drift Detection', description: 'Detect infrastructure configuration changes', icon: Shield },
  { id: 'repo_events', name: 'Repository Events', description: 'Track code repository activities', icon: Eye },
  { id: 'credential_monitoring', name: 'Credential Monitoring', description: 'Monitor for credential exposures', icon: AlertTriangle },
  { id: 'runtime_findings', name: 'Runtime Findings', description: 'Track runtime security findings', icon: Radio },
];

const MonitorPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();

  const { data: system, isLoading: loadingSystem } = useSystem(id || '');
  const { data: gatesData } = useGatesStatus(id || '');

  const [isEnabled, setIsEnabled] = useState(false);
  const [isEnabling, setIsEnabling] = useState(false);
  const [cadence, setCadence] = useState('continuous');
  const [selectedSignals, setSelectedSignals] = useState<string[]>(MONITORING_SIGNALS.map(s => s.id));
  const [monitoringStatus, setMonitoringStatus] = useState<{
    enabled: boolean;
    lastCheck?: string;
    findings?: number;
  } | null>(null);

  const gates = gatesData?.gates;
  const isAuthorized = gates?.authorization?.status === 'passed' || gates?.authorization?.locked === true;

  // Fetch monitoring status
  useEffect(() => {
    const fetchStatus = async () => {
      if (!id) return;
      try {
        const status = await rmfSystemsApi.getMonitoringStatus(id);
        setMonitoringStatus(status);
        setIsEnabled(status.enabled);
        if (status.cadence) setCadence(status.cadence);
        if (status.signals) setSelectedSignals(status.signals);
      } catch (error) {
        // Monitoring not enabled yet - that's fine
      }
    };
    if (isAuthorized) {
      fetchStatus();
    }
  }, [id, isAuthorized]);

  const toggleSignal = (signalId: string) => {
    setSelectedSignals(prev =>
      prev.includes(signalId)
        ? prev.filter(s => s !== signalId)
        : [...prev, signalId]
    );
  };

  const enableMonitoring = async () => {
    if (!id) return;

    setIsEnabling(true);

    try {
      const result = await rmfSystemsApi.enableMonitoring(id, {
        enabled: true,
        cadence,
        signals: selectedSignals,
      });

      setIsEnabled(result.monitoring_enabled);
      setMonitoringStatus({
        enabled: result.monitoring_enabled,
        lastCheck: new Date().toISOString(),
        findings: 0,
      });

      toast({
        title: 'Continuous Monitoring Enabled ✓',
        description: `Monitoring ${selectedSignals.length} signals with ${cadence} cadence.`,
      });
    } catch (error: any) {
      toast({
        title: 'Failed to Enable Monitoring',
        description: error?.response?.data?.detail || error?.message || 'Could not enable monitoring',
        variant: 'destructive',
      });
    } finally {
      setIsEnabling(false);
    }
  };

  const disableMonitoring = async () => {
    if (!id) return;

    setIsEnabling(true);

    try {
      await rmfSystemsApi.enableMonitoring(id, {
        enabled: false,
      });

      setIsEnabled(false);
      setMonitoringStatus(prev => prev ? { ...prev, enabled: false } : null);

      toast({
        title: 'Monitoring Disabled',
        description: 'Continuous monitoring has been disabled.',
      });
    } catch (error: any) {
      toast({
        title: 'Failed to Disable Monitoring',
        description: error?.response?.data?.detail || error?.message,
        variant: 'destructive',
      });
    } finally {
      setIsEnabling(false);
    }
  };

  if (loadingSystem) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            System must be authorized before enabling continuous monitoring.
            <Link to={`/company/systems/${id}/authorize`} className="ml-2 underline">
              Go to Authorization →
            </Link>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm">
        <Link to="/company/systems" className="text-muted-foreground hover:text-foreground">
          Systems
        </Link>
        <ChevronRight className="h-4 w-4 text-muted-foreground" />
        <Link to={`/company/systems/${id}`} className="text-muted-foreground hover:text-foreground">
          {system?.name || 'System'}
        </Link>
        <ChevronRight className="h-4 w-4 text-muted-foreground" />
        <span className="font-medium">Continuous Monitoring</span>
      </div>

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Activity className="h-6 w-6" />
            Continuous Monitoring
          </h1>
          <p className="text-muted-foreground mt-1">
            Real-time security monitoring for {system?.name}
          </p>
        </div>
        <Badge
          variant={isEnabled ? 'default' : 'secondary'}
          className={`text-sm ${isEnabled ? 'bg-green-600' : ''}`}
        >
          {isEnabled ? (
            <>
              <Radio className="h-3 w-3 mr-1 animate-pulse" />
              Active
            </>
          ) : (
            'Inactive'
          )}
        </Badge>
      </div>

      {/* Status Card (when enabled) */}
      {isEnabled && monitoringStatus && (
        <Card className="border-green-200 bg-green-50/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-green-800">
              <CheckCircle2 className="h-5 w-5" />
              Monitoring Active
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <p className="text-sm text-green-700">Cadence</p>
                <p className="font-medium text-green-900 capitalize">{cadence}</p>
              </div>
              <div>
                <p className="text-sm text-green-700">Signals Monitored</p>
                <p className="font-medium text-green-900">{selectedSignals.length}</p>
              </div>
              <div>
                <p className="text-sm text-green-700">Last Check</p>
                <p className="font-medium text-green-900">
                  {monitoringStatus.lastCheck
                    ? new Date(monitoringStatus.lastCheck).toLocaleString()
                    : 'Just now'
                  }
                </p>
              </div>
            </div>
            {monitoringStatus.findings !== undefined && monitoringStatus.findings > 0 && (
              <Alert className="mt-4 border-amber-200 bg-amber-50">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <AlertDescription className="text-amber-800">
                  {monitoringStatus.findings} active findings require attention
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      )}

      {/* Configuration */}
      <Card>
        <CardHeader>
          <CardTitle>Monitoring Configuration</CardTitle>
          <CardDescription>
            Configure continuous monitoring signals and cadence
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Cadence Selection */}
          <div className="space-y-2">
            <Label>Monitoring Cadence</Label>
            <Select value={cadence} onValueChange={setCadence} disabled={isEnabled}>
              <SelectTrigger className="w-64">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="continuous">
                  <span className="flex items-center gap-2">
                    <Radio className="h-4 w-4" />
                    Continuous (Real-time)
                  </span>
                </SelectItem>
                <SelectItem value="daily">
                  <span className="flex items-center gap-2">
                    <Clock className="h-4 w-4" />
                    Daily
                  </span>
                </SelectItem>
                <SelectItem value="weekly">
                  <span className="flex items-center gap-2">
                    <Clock className="h-4 w-4" />
                    Weekly
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Signal Selection */}
          <div className="space-y-4">
            <Label>Monitoring Signals</Label>
            <div className="grid gap-4">
              {MONITORING_SIGNALS.map(signal => {
                const Icon = signal.icon;
                return (
                  <div
                    key={signal.id}
                    className={`flex items-start space-x-3 p-4 border rounded-lg transition-colors ${
                      selectedSignals.includes(signal.id) ? 'bg-blue-50/50 border-blue-200' : 'bg-muted/30'
                    }`}
                  >
                    <Checkbox
                      id={signal.id}
                      checked={selectedSignals.includes(signal.id)}
                      onCheckedChange={() => toggleSignal(signal.id)}
                      disabled={isEnabled}
                    />
                    <div className="flex-1 grid gap-1.5 leading-none">
                      <Label htmlFor={signal.id} className="font-medium cursor-pointer flex items-center gap-2">
                        <Icon className="h-4 w-4 text-muted-foreground" />
                        {signal.name}
                      </Label>
                      <p className="text-sm text-muted-foreground">{signal.description}</p>
                    </div>
                    {selectedSignals.includes(signal.id) && (
                      <Badge variant="outline" className="bg-blue-100 text-blue-700">Active</Badge>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 pt-4">
            {!isEnabled ? (
              <Button
                onClick={enableMonitoring}
                disabled={isEnabling || selectedSignals.length === 0}
                className="flex-1"
              >
                {isEnabling ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Enabling...
                  </>
                ) : (
                  <>
                    <Radio className="h-4 w-4 mr-2" />
                    Enable Continuous Monitoring
                  </>
                )}
              </Button>
            ) : (
              <>
                <Button
                  variant="outline"
                  onClick={disableMonitoring}
                  disabled={isEnabling}
                  className="flex-1"
                >
                  {isEnabling ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Disabling...
                    </>
                  ) : (
                    'Disable Monitoring'
                  )}
                </Button>
                <Button variant="secondary" disabled>
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Run Manual Check
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* RMF Workflow Complete */}
      {isEnabled && (
        <Card className="border-green-300 bg-gradient-to-r from-green-50 to-emerald-50">
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-green-100 rounded-full">
                <CheckCircle2 className="h-8 w-8 text-green-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-green-800">RMF Workflow Complete</h3>
                <p className="text-green-700">
                  {system?.name} has successfully completed all RMF phases and is now under continuous monitoring.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Back Button */}
      <div className="flex justify-start pt-4">
        <Button variant="outline" asChild>
          <Link to={`/company/systems/${id}`}>
            ← Back to System Overview
          </Link>
        </Button>
      </div>
    </div>
  );
};

export default MonitorPage;
