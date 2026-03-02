import React, { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2 } from 'lucide-react';
import { rmfSystemsApi } from '@/api';
import { parseApiError } from '@/lib/api-error';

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

  const pretty = useMemo(() => {
    if (!json) return '';
    try {
      return JSON.stringify(json, null, 2);
    } catch {
      return String(json);
    }
  }, [json]);

  useEffect(() => {
    const load = async () => {
      if (!open || !artifactId) return;
      setIsLoading(true);
      setError(null);
      setJson(null);
      try {
        const artifact = await rmfSystemsApi.getArtifact(artifactId);
        setJson(artifact.oscal_json as Record<string, unknown>);
      } catch (e: unknown) {
        setError(parseApiError(e));
      } finally {
        setIsLoading(false);
      }
    };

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
          <ScrollArea className="h-[65vh] rounded-md border">
            <pre className="p-4 text-xs leading-relaxed whitespace-pre-wrap break-words">{pretty}</pre>
          </ScrollArea>
        )}

        <div className="flex justify-end">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
