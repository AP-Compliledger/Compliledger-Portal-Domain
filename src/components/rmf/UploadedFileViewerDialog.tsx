import React, { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2 } from 'lucide-react';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  file: File | null;
  title: string;
};

const isLikelyText = (file: File) => {
  const name = (file.name || '').toLowerCase();
  const ext = name.includes('.') ? name.split('.').pop() || '' : '';

  if (file.type.startsWith('text/')) return true;
  if (file.type === 'application/json') return true;

  return [
    'json',
    'txt',
    'md',
    'yaml',
    'yml',
    'xml',
    'csv',
    'rego',
    'tf',
    'tfvars',
    'sol',
    'move',
    'rs',
    'ts',
    'js',
    'py',
    'go',
    'java',
    'kt',
    'c',
    'cpp',
    'h',
  ].includes(ext);
};

const isPdf = (file: File) => {
  const name = (file.name || '').toLowerCase();
  return file.type === 'application/pdf' || name.endsWith('.pdf');
};

export const UploadedFileViewerDialog: React.FC<Props> = ({ open, onOpenChange, file, title }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState<string>('');
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  const pretty = useMemo(() => {
    if (!text) return '';
    try {
      if (text.trim().startsWith('{') || text.trim().startsWith('[')) {
        return JSON.stringify(JSON.parse(text), null, 2);
      }
    } catch {
      // ignore
    }
    return text;
  }, [text]);

  useEffect(() => {
    if (!open) return;

    setError(null);
    setText('');

    if (!file) {
      setError('File is not available for preview.');
      return;
    }

    if (isPdf(file)) {
      const url = URL.createObjectURL(file);
      setBlobUrl(url);
      return;
    }

    if (!isLikelyText(file)) {
      setError('Preview is not supported for this file type. Use download/open instead.');
      return;
    }

    setIsLoading(true);
    const reader = new FileReader();
    reader.onload = () => {
      setText(String(reader.result || ''));
      setIsLoading(false);
    };
    reader.onerror = () => {
      setError('Failed to read file content for preview.');
      setIsLoading(false);
    };
    reader.readAsText(file);

    return () => {
      // no-op
    };
  }, [open, file]);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        {isLoading && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading preview...
          </div>
        )}

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {!isLoading && !error && blobUrl && file && isPdf(file) && (
          <div className="h-[70vh] rounded-md border overflow-hidden">
            <iframe title={file.name} src={blobUrl} className="w-full h-full" />
          </div>
        )}

        {!isLoading && !error && !blobUrl && pretty && (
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
