"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, X } from "lucide-react";
import { TripReflowLogo } from "@/components/branding/tripreflow-logo";
import { Button } from "@/components/ui/button";
import { LANDING_NAV_ITEMS } from "@/config/navigation";
import { useActiveSection } from "@/hooks/use-active-section";
import { cn } from "@/lib/utils";

const SECTION_IDS = LANDING_NAV_ITEMS.map((item) => item.sectionId).filter(
  (id): id is string => Boolean(id)
);

export function Navbar() {
  const pathname = usePathname();
  const isHomePage = pathname === "/";
  const activeSection = useActiveSection(SECTION_IDS);

  const [isScrolled, setIsScrolled] = React.useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 12);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    if (mobileMenuOpen) {
      window.addEventListener("keydown", onKeyDown);
    }
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full transition-all duration-200",
        isScrolled || mobileMenuOpen
          ? "border-b border-slate-200/90 bg-white/95 backdrop-blur-md shadow-subtle"
          : "border-b border-slate-200/50 bg-white/90 backdrop-blur-sm"
      )}
    >
      <div className="container flex h-16 items-center justify-between gap-4 sm:h-[4.25rem]">
        {/* Left: Original TripReflow Logo */}
        <Link
          href={isHomePage ? "#home" : "/"}
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal focus-visible:ring-offset-2"
          aria-label="TripReflow Home"
        >
          <TripReflowLogo variant="light" size="md" />
        </Link>

        {/* Center: Primary Navigation */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex md:items-center md:gap-1 lg:gap-1.5"
        >
          {LANDING_NAV_ITEMS.map((item) => {
            const isActive = isHomePage && item.sectionId === activeSection;
            const targetHref = isHomePage && item.sectionId ? `#${item.sectionId}` : item.href;

            return (
              <Link
                key={item.label}
                href={targetHref}
                aria-current={isActive ? "location" : undefined}
                className={cn(
                  "relative rounded-lg px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal focus-visible:ring-offset-2",
                  isActive
                    ? "text-brand-midnight font-semibold"
                    : "text-brand-slate hover:text-brand-ink hover:bg-slate-50"
                )}
              >
                {item.label}
                {isActive && (
                  <span
                    className="absolute inset-x-3.5 -bottom-[1px] h-0.5 rounded-full bg-brand-royal"
                    aria-hidden="true"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Right: Actions */}
        <div className="hidden md:flex md:items-center md:gap-2.5">
          <Button variant="ghost" size="sm" asChild className="text-sm font-medium">
            <Link href="/login">Sign In</Link>
          </Button>
          <Button variant="default" size="sm" asChild className="h-9 px-4 text-sm">
            <Link href="/signup">
              Get Started
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>

        {/* Mobile Menu Trigger */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-primary-nav"
          aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-brand-ink transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal md:hidden"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          id="mobile-primary-nav"
          className="border-t border-slate-200 bg-white px-5 pb-6 pt-3 shadow-elevated md:hidden"
        >
          <nav aria-label="Mobile Navigation" className="flex flex-col space-y-1">
            {LANDING_NAV_ITEMS.map((item) => {
              const isActive = isHomePage && item.sectionId === activeSection;
              const targetHref = isHomePage && item.sectionId ? `#${item.sectionId}` : item.href;

              return (
                <Link
                  key={item.label}
                  href={targetHref}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    "flex items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-brand-ice text-brand-royal font-semibold"
                      : "text-brand-ink hover:bg-slate-50"
                  )}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <span className="h-1.5 w-1.5 rounded-full bg-brand-royal" aria-hidden="true" />
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-slate-200 pt-4 sm:grid-cols-2">
            <Button
              variant="outline"
              asChild
              className="w-full justify-center"
              onClick={() => setMobileMenuOpen(false)}
            >
              <Link href="/login">Sign In</Link>
            </Button>
            <Button
              variant="default"
              asChild
              className="w-full justify-center"
              onClick={() => setMobileMenuOpen(false)}
            >
              <Link href="/signup">
                Get Started
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}
