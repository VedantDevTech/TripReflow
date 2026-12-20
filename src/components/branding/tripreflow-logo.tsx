import * as React from "react";
import { cn } from "@/lib/utils";

export interface TripReflowLogoProps {
  variant?: "light" | "dark";
  layout?: "horizontal" | "symbol";
  size?: "sm" | "md" | "lg";
  className?: string;
}

const symbolDimensions = {
  sm: "h-8 w-8",
  md: "h-9 w-9",
  lg: "h-11 w-11",
} as const;

const wordmarkSizes = {
  sm: "text-lg",
  md: "text-xl",
  lg: "text-2xl",
} as const;

export function BrandSymbol({
  variant = "light",
  size = "md",
  className,
}: Omit<TripReflowLogoProps, "layout">) {
  const isDarkSurface = variant === "dark";

  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("shrink-0 select-none", symbolDimensions[size], className)}
    >
      <rect
        width="40"
        height="40"
        rx="10"
        fill={isDarkSurface ? "#10294A" : "#081B33"}
      />
      {isDarkSurface && (
        <rect
          x="0.5"
          y="0.5"
          width="39"
          height="39"
          rx="9.5"
          stroke="#1E3A5F"
        />
      )}
      {/* Left wing of T-corridor */}
      <path
        d="M8.5 11.5H13.5"
        stroke="#FFFFFF"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      {/* Bypassed disruption marker */}
      <circle
        cx="20"
        cy="19.5"
        r="2.4"
        fill={isDarkSurface ? "#60A5FA" : "#2563EB"}
      />
      {/* Continuous intelligent reflow trajectory */}
      <path
        d="M20 31V27C20 23.5 12 23.5 12 19C12 14.2 15.8 11.5 20.5 11.5H31.5"
        stroke="#00B8A9"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Forward momentum arrowhead */}
      <path
        d="M27.2 7.2L31.8 11.5L27.2 15.8"
        stroke="#00B8A9"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Origin station anchor */}
      <circle cx="20" cy="32.5" r="2.8" fill="#FFFFFF" />
    </svg>
  );
}

export function TripReflowLogo({
  variant = "light",
  layout = "horizontal",
  size = "md",
  className,
}: TripReflowLogoProps) {
  if (layout === "symbol") {
    return (
      <span className={cn("inline-flex items-center", className)} aria-label="TripReflow">
        <BrandSymbol variant={variant} size={size} />
      </span>
    );
  }

  const isDarkSurface = variant === "dark";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-2.5 select-none",
        className
      )}
    >
      <BrandSymbol variant={variant} size={size} />
      <span
        className={cn(
          "font-bold tracking-tight leading-none",
          wordmarkSizes[size],
          isDarkSurface ? "text-white" : "text-brand-midnight"
        )}
      >
        Trip
        <span className={isDarkSurface ? "text-brand-teal" : "text-brand-royal"}>
          Reflow
        </span>
      </span>
    </span>
  );
}
