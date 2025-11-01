import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"

import { cn } from "@/lib/utils"

const Dialog = DialogPrimitive.Root

const DialogTrigger = DialogPrimitive.Trigger

const DialogPortal = DialogPrimitive.Portal

const DialogClose = DialogPrimitive.Close

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, children, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "app-dialog-overlay fixed inset-0 z-[1000] bg-background/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className
    )}
    {...props}
  >
    {children}
  </DialogPrimitive.Overlay>
))
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

type DialogContentProps = React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
  hideClose?: boolean
  withSnow?: boolean
}

function Snowfall({ count = 120 }: { count?: number }) {
  const flakes = React.useMemo(() => {
    return Array.from({ length: count }).map((_, i) => {
      const rw = Math.floor(Math.random() * 10) + 1; // 1..10px
      const ra = Math.floor(Math.random() * 11) + 8; // faster duration
      const rd = Math.floor(Math.random() * 7) + 0; // shorter delay
      const rc = Math.floor(Math.random() * 10) + 90; // lighter grays (90..100)
      const leftPct = (i * (100 / count)) + '%';
      return { rw, ra, rd, rc, leftPct };
    });
  }, [count]);
  return (
    <div className="app-snow-overlay">
      {flakes.map((f, idx) => (
        <span
          key={idx}
          className="app-snow-dot"
          style={{
            left: f.leftPct as any,
            width: `${f.rw}px`,
            height: `${f.rw}px`,
            background: `radial-gradient(circle, hsla(0,0%,100%,0.92) 0%, hsla(0,0%,${f.rc}%,0.6) 55%, transparent 75%)` as any,
            boxShadow: `0 0 12px 8px hsla(0,0%,${f.rc}%,0.45)` as any,
            animationDuration: `${f.ra}s`,
            animationDelay: `${f.rd}s`,
          }}
        />
      ))}
    </div>
  );
}

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(({ className, children, hideClose, withSnow, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay
      className={withSnow ? "bg-transparent backdrop-blur-none" : undefined}
      style={withSnow ? { background: "linear-gradient(rgba(128,128,128,0.8), #ffffff)" } : undefined}
    >
      {withSnow && <Snowfall />}
    </DialogOverlay>
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        "app-dialog-content fixed left-[50%] top-[50%] z-[1001] translate-x-[-50%] translate-y-[-50%]",
        // Mobile-first sizing and layout
        "flex w-[92vw] max-w-sm sm:max-w-lg md:max-w-xl flex-col gap-4 border bg-background p-4 sm:p-6 shadow-lg overflow-hidden",
        // Cap height to viewport and allow inner scrolling regions
        "max-h-[calc(100dvh-2rem)] sm:max-h-[85vh]",
        // Animations (unchanged)
        "duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] sm:rounded-2xl",
        className
      )}
      {...props}
    >
      {children}
      {!hideClose && (
        <DialogPrimitive.Close className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground">
          <X className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
      )}
    </DialogPrimitive.Content>
  </DialogPortal>
))
DialogContent.displayName = DialogPrimitive.Content.displayName

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col space-y-1.5 text-center sm:text-left",
      className
    )}
    {...props}
  />
)
DialogHeader.displayName = "DialogHeader"

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2",
      className
    )}
    {...props}
  />
)
DialogFooter.displayName = "DialogFooter"

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      "text-lg font-semibold leading-none tracking-tight",
      className
    )}
    {...props}
  />
))
DialogTitle.displayName = DialogPrimitive.Title.displayName

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
))
DialogDescription.displayName = DialogPrimitive.Description.displayName

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
}
