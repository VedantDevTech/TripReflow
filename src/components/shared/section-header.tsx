import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface SectionHeaderProps {
  eyebrow: string;
  title: string;
  description: string;
  demoNotice?: string;
  align?: "left" | "center";
  className?: string;
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  demoNotice,
  align = "left",
  className,
}: SectionHeaderProps) {
  return (
    <div
      className={cn(
        "max-w-3xl space-y-3.5",
        align === "center" && "mx-auto text-center",
        className
      )}
    >
      <div
        className={cn(
          "flex flex-wrap items-center gap-2.5",
          align === "center" && "justify-center"
        )}
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-brand-tealAccessible">
          <span className="h-1.5 w-1.5 rounded-full bg-brand-teal" aria-hidden="true" />
          {eyebrow}
        </span>
        {demoNotice && <Badge variant="demo">{demoNotice}</Badge>}
      </div>
      <h2 className="text-2xl font-semibold tracking-tight text-brand-ink sm:text-3xl lg:text-[2.35rem] lg:leading-[1.15]">
        {title}
      </h2>
      <p className="text-base leading-relaxed text-brand-slate sm:text-[1.0625rem]">
        {description}
      </p>
    </div>
  );
}
