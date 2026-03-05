/**
 * badge.tsx — shadcn/ui Badge primitive
 *
 * Variants match SafeShift severity levels:
 *   default     — primary blue
 *   secondary   — muted
 *   destructive — critical red (maps to "critical" severity)
 *   warning     — amber (maps to "medium" severity)
 *   success     — green (maps to tasks / positive states)
 *   outline     — bordered only
 */

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default:     "border-transparent bg-primary text-primary-foreground",
        secondary:   "border-transparent bg-secondary text-secondary-foreground",
        destructive: "border-transparent bg-destructive text-destructive-foreground",
        warning:     "border-transparent bg-accent text-accent-foreground",
        success:     "border-transparent bg-success text-success-foreground",
        outline:     "border-border text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
