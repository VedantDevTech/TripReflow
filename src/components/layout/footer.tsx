import * as React from "react";
import Link from "next/link";
import { TripReflowLogo } from "@/components/branding/tripreflow-logo";
import { FOOTER_NAVIGATION } from "@/config/navigation";
import { SITE_CONFIG } from "@/config/site";

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-brand-ice text-brand-slate">
      <div className="container py-14 sm:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-4">
            <Link
              href="/"
              className="inline-block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal"
            >
              <TripReflowLogo variant="light" size="md" />
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-brand-slate">
              AI-powered multimodal journey planning, schedule optimization, and predictive disruption recovery for connected intercity and urban travel.
            </p>
            <p className="text-xs font-semibold text-brand-midnight">
              {SITE_CONFIG.tagline}
            </p>
          </div>

          {/* Product Navigation */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-brand-midnight">
              Product
            </h3>
            <ul className="space-y-2.5 text-sm">
              {FOOTER_NAVIGATION.product.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="transition-colors hover:text-brand-royal"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Resources */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-brand-midnight">
              Resources
            </h3>
            <ul className="space-y-2.5 text-sm">
              {FOOTER_NAVIGATION.resources.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="transition-colors hover:text-brand-royal"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Support & Access */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-brand-midnight">
              Support
            </h3>
            <ul className="space-y-2.5 text-sm">
              {FOOTER_NAVIGATION.support.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="transition-colors hover:text-brand-royal"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom Legal Bar */}
        <div className="mt-12 flex flex-col gap-4 border-t border-slate-200/90 pt-6 text-xs sm:flex-row sm:items-center sm:justify-between">
          <p className="text-brand-slate">
            Copyright {SITE_CONFIG.copyrightYear} {SITE_CONFIG.name}. All rights reserved.
          </p>

          <div className="flex flex-wrap items-center gap-5">
            {FOOTER_NAVIGATION.legal.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="font-medium text-brand-slate transition-colors hover:text-brand-midnight"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
