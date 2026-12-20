import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-brand-royal/20 bg-brand-royal/10 text-brand-royalDark",
        teal: "border-brand-tealAccessible/25 bg-[#E6F8F6] text-brand-tealDeep",
        midnight: "border-brand-midnight bg-brand-midnight text-white",
        outline: "border-slate-200 bg-white text-brand-slate",
        demo: "border-slate-200 bg-slate-100/90 text-slate-700",
        safe: "border-emerald-200 bg-emerald-50 text-emerald-800",
        tight: "border-amber-200 bg-amber-50 text-amber-800",
        high_risk: "border-orange-200 bg-orange-50 text-orange-800",
        missed: "border-rose-200 bg-rose-50 text-rose-800",
        insufficient_data: "border-slate-300 bg-slate-100 text-slate-700",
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

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}
