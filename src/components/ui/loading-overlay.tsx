import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface LoadingOverlayProps {
  isLoading: boolean;
  message?: string;
  submessage?: string;
  className?: string;
  variant?: 'overlay' | 'inline' | 'fullscreen';
}

export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({
  isLoading,
  message = 'Loading...',
  submessage,
  className,
  variant = 'overlay',
}) => {
  if (!isLoading) return null;

  if (variant === 'inline') {
    return (
      <div className={cn('flex items-center justify-center gap-3 py-8', className)}>
        <div className="relative">
          <div className="w-10 h-10 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-4 h-4 rounded-full bg-primary/20 animate-pulse" />
          </div>
        </div>
        <div>
          <p className="font-medium text-foreground">{message}</p>
          {submessage && <p className="text-sm text-muted-foreground">{submessage}</p>}
        </div>
      </div>
    );
  }

  if (variant === 'fullscreen') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
        <div className="flex flex-col items-center gap-4 p-8 rounded-2xl bg-card border shadow-2xl">
          <div className="relative">
            <div className="w-16 h-16 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
            <div className="absolute inset-0 flex items-center justify-center">
              <img src="/Logo.png" alt="Loading" className="w-8 h-8 animate-pulse" />
            </div>
          </div>
          <div className="text-center">
            <p className="font-semibold text-lg">{message}</p>
            {submessage && <p className="text-sm text-muted-foreground mt-1">{submessage}</p>}
          </div>
          <div className="flex gap-1">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="w-2 h-2 rounded-full bg-primary animate-bounce"
                style={{ animationDelay: `${i * 0.15}s` }}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Default overlay variant
  return (
    <div className={cn(
      'absolute inset-0 z-40 flex items-center justify-center bg-background/60 backdrop-blur-sm rounded-lg',
      className
    )}>
      <div className="flex flex-col items-center gap-3 p-6 rounded-xl bg-card/90 border shadow-lg">
        <div className="relative">
          <div className="w-12 h-12 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
          <div className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="w-5 h-5 text-primary animate-pulse" />
          </div>
        </div>
        <div className="text-center">
          <p className="font-medium">{message}</p>
          {submessage && <p className="text-xs text-muted-foreground mt-1">{submessage}</p>}
        </div>
      </div>
    </div>
  );
};

// Premium skeleton loader for cards
export const PremiumSkeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn('animate-pulse', className)}>
    <div className="h-full bg-gradient-to-r from-muted/50 via-muted to-muted/50 rounded-lg"
         style={{ backgroundSize: '200% 100%', animation: 'shimmer 1.5s infinite' }} />
  </div>
);

// Loading card for workflow steps
export const WorkflowLoadingCard: React.FC<{ title: string; description?: string }> = ({
  title,
  description
}) => (
  <div className="max-w-3xl mx-auto space-y-6">
    <div className="flex items-center gap-4 p-6 rounded-xl bg-gradient-to-br from-card to-card/50 border border-border/50">
      <div className="relative">
        <div className="w-14 h-14 rounded-xl border-4 border-primary/20 border-t-primary animate-spin" />
        <div className="absolute inset-0 flex items-center justify-center">
          <img src="/Logo.png" alt="Loading" className="w-7 h-7 animate-pulse" />
        </div>
      </div>
      <div className="flex-1">
        <h2 className="text-xl font-bold bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
          {title}
        </h2>
        {description && (
          <p className="text-sm text-muted-foreground mt-1">{description}</p>
        )}
        <div className="flex gap-1 mt-3">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="w-2 h-2 rounded-full bg-primary"
              style={{
                animation: 'bounce 1s infinite',
                animationDelay: `${i * 0.1}s`
              }}
            />
          ))}
        </div>
      </div>
    </div>
    <div className="space-y-4">
      {[1, 2, 3].map((i) => (
        <div key={i} className="h-32 rounded-xl bg-gradient-to-br from-muted/30 to-muted/10 border border-border/30 animate-pulse" />
      ))}
    </div>
  </div>
);

export default LoadingOverlay;
