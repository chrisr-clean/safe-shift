/**
 * callout.tsx — SafeShift / Cleansheet
 *
 * Left-border accent block for educational content, advisory notes, and
 * clinical reference panels. Designed to carry forward into the clinical
 * platform as a first-class pattern.
 *
 * Variants map to semantic severity / intent:
 *   default  — neutral reference, educational context
 *   info     — informational, low urgency
 *   warning  — caution, moderate risk
 *   success  — positive outcome, safe state
 *   danger   — critical, patient/safety risk
 */

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const calloutVariants = cva(
  "relative border-l-4 rounded-r-lg px-4 py-3 text-sm",
  {
    variants: {
      variant: {
        default: "border-border bg-card text-card-foreground",
        info:    "border-primary bg-primary/5 text-foreground",
        warning: "border-warning bg-warning/5 text-foreground",
        success: "border-success bg-success/5 text-foreground",
        danger:  "border-destructive bg-destructive/5 text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface CalloutProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof calloutVariants> {}

const Callout = React.forwardRef<HTMLDivElement, CalloutProps>(
  ({ className, variant, ...props }, ref) => (
    <div ref={ref} className={cn(calloutVariants({ variant }), className)} {...props} />
  )
);
Callout.displayName = "Callout";

const CalloutBody = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => (
    <p ref={ref} className={cn("leading-relaxed", className)} {...props} />
  )
);
CalloutBody.displayName = "CalloutBody";

const CalloutMeta = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("mt-2 flex flex-col gap-0.5", className)} {...props} />
  )
);
CalloutMeta.displayName = "CalloutMeta";

export { Callout, CalloutBody, CalloutMeta, calloutVariants };
