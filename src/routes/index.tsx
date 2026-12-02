import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Logo, Splash } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { MapPin, Receipt, Share2, ShieldCheck } from "lucide-react";
import { BRAND } from "@/lib/format";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Raman Travels — Trip Billing & Invoices" },
      { name: "description", content: "Track trips, calculate km charges and share invoices to customers on WhatsApp." },
      { property: "og:title", content: "Raman Travels — Trip Billing & Invoices" },
      { property: "og:description", content: "Track trips, calculate km charges and share invoices to customers on WhatsApp." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const [splash, setSplash] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setSplash(false), 3600);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-ink text-ink-foreground">
      {splash && <Splash onSkip={() => setSplash(false)} />}
      <div className="stripes h-1.5" />
      <header className="border-b border-primary/15 bg-ink/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Logo />
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-ink-foreground/60 sm:inline">Support: {BRAND.contact}</span>
            <Button asChild className="font-semibold shadow-sm"><Link to="/auth">Login</Link></Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-16 pt-10 sm:pt-14">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/35 bg-primary/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-widest text-primary">
              Official Fleet &amp; Billing Portal
            </div>
            <h1 className="text-5xl leading-[0.95] text-ink-foreground sm:text-7xl lg:text-8xl">
              Every trip billed in <span className="text-primary">one tap.</span>
            </h1>
            <p className="max-w-xl text-base sm:text-lg text-ink-foreground/75 leading-relaxed">
              Drivers log pickup, odometer, and advance at start; distance is calculated accurately via odometer or road map; and a branded invoice is shared straight to the customer&apos;s WhatsApp.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Button size="lg" className="font-semibold px-7 shadow-lg" asChild>
                <Link to="/auth">Get started</Link>
              </Button>
              <Button size="lg" variant="outline" className="border-primary/60 bg-transparent text-primary hover:bg-primary hover:text-primary-foreground" asChild>
                <Link to="/auth">Driver &amp; Admin Login</Link>
              </Button>
            </div>
          </div>

          <div className="lg:col-span-5 flex justify-center">
            <div className="w-full max-w-sm rounded-2xl border border-primary/35 bg-gradient-to-b from-primary/10 via-ink to-ink p-4 shadow-[0_20px_60px_rgba(0,0,0,0.65)]">
              <div className="overflow-hidden rounded-xl border border-primary/40 bg-ink">
                <img
                  src="/brand-logo.jpg"
                  alt="Raman Travels"
                  className="aspect-square w-full object-cover"
                />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center text-[11px]">
                <div className="rounded-lg border border-primary/20 bg-primary/5 py-2 px-1">
                  <div className="font-bold text-primary">Odometer</div>
                  <div className="text-ink-foreground/65">&amp; Map KM</div>
                </div>
                <div className="rounded-lg border border-primary/20 bg-primary/5 py-2 px-1">
                  <div className="font-bold text-primary">Instant</div>
                  <div className="text-ink-foreground/65">WhatsApp Bill</div>
                </div>
                <div className="rounded-lg border border-primary/20 bg-primary/5 py-2 px-1">
                  <div className="font-bold text-primary">Bata</div>
                  <div className="text-ink-foreground/65">Payout PDF</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <section className="mt-16 border-t border-primary/15 pt-10">
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-2xl sm:text-3xl text-primary tracking-wide">Structured Trip Workflow</h2>
            <span className="text-xs uppercase tracking-widest text-ink-foreground/50">4 Simple Steps</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["01", MapPin, "Start & Save", "Select trip type, enter customer, vehicle, advance & start odometer"],
              ["02", Receipt, "Accurate Distance", "Close with end odometer or automatic GPS / map road distance"],
              ["03", Share2, "Instant Invoice", "Auto-deducts advance, applies trip charges & shares via WhatsApp"],
              ["04", ShieldCheck, "Admin Control", "Manage tariffs, approve drivers & export driver bata PDF reports"],
            ].map(([step, Icon, t, d]) => {
              const I = Icon as typeof MapPin;
              return (
                <div key={t as string} className="rounded-xl border border-primary/25 bg-primary/[0.03] p-5 transition-colors hover:border-primary/60">
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-primary">
                      <I className="h-5 w-5" />
                    </span>
                    <span className="font-display text-2xl text-primary/40">{step as string}</span>
                  </div>
                  <h3 className="mt-4 text-2xl text-ink-foreground">{t as string}</h3>
                  <p className="mt-1 text-sm text-ink-foreground/70 leading-relaxed">{d as string}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-primary/20 py-5 text-center text-xs sm:text-sm text-ink-foreground/70">
        {BRAND.name} · Contact {BRAND.contact} · Support {BRAND.support}
      </footer>
    </div>
  );
}
