import * as React from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { SectionHeader } from "@/components/shared/section-header";
import { LANDING_FAQ_ITEMS } from "@/data/demo/content";

export function FaqSection() {
  return (
    <section
      id="faq"
      className="py-16 sm:py-24 border-b border-slate-200/80 bg-brand-ice"
    >
      <div className="container">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <SectionHeader
              eyebrow="Frequently Asked Questions"
              title="Transparent answers on how TripReflow works today."
              description="Clear details on our connection math, multimodal coverage, current demonstration boundaries, and roadmap."
            />
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-2 shadow-subtle sm:px-8">
              <Accordion type="single" collapsible defaultValue="faq-what-is">
                {LANDING_FAQ_ITEMS.map((item) => (
                  <AccordionItem key={item.id} value={item.id}>
                    <AccordionTrigger>{item.question}</AccordionTrigger>
                    <AccordionContent>{item.answer}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
