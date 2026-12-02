import { Car } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <img
        src="/brand-logo.jpg"
        alt="Raman Travels"
        className="h-10 w-10 rounded-lg border border-primary/60 object-cover shadow-sm bg-ink"
      />
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-display text-2xl tracking-wider text-ink-foreground">
            RAMAN <span className="text-primary">TRAVELS</span>
          </span>
          <span className="text-[9px] uppercase tracking-[0.22em] text-primary/80 font-medium">
            Safe · On Time · Every Trip
          </span>
        </div>
      )}
    </div>
  );
}

export function Splash({ onSkip }: { onSkip?: () => void }) {
  return (
    <div
      onClick={onSkip}
      className="fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-ink text-ink-foreground px-4"
    >
      {/* Phase 1: Existing Car Drive-In Animation */}
      <div className="relative flex h-44 w-44 sm:h-52 sm:w-52 items-center justify-center">
        <div className="animate-car-phase absolute flex h-28 w-28 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-2xl">
          <Car className="h-14 w-14" />
        </div>

        {/* Phase 2: Brand Logo Reveal right after car drive-in */}
        <div className="animate-brand-reveal relative flex h-44 w-44 sm:h-52 sm:w-52 items-center justify-center rounded-2xl border-2 border-primary/80 bg-ink p-1.5 shadow-[0_0_55px_rgba(212,162,67,0.35)]">
          <img
            src="/brand-logo.jpg"
            alt="Raman Travels Logo"
            className="h-full w-full rounded-xl object-cover"
          />
        </div>
      </div>

      <div className="road-line mt-6 h-1 w-72" />
      <h1 className="animate-rise mt-5 text-5xl text-primary sm:text-7xl tracking-wider">RAMAN TRAVELS</h1>
      <p className="animate-rise mt-1.5 text-xs sm:text-sm uppercase tracking-[0.3em] text-ink-foreground/75">
        Safe · On time · Every trip
      </p>
      {onSkip && (
        <span className="mt-8 text-[11px] uppercase tracking-widest text-ink-foreground/40">
          Tap anywhere to continue
        </span>
      )}
    </div>
  );
}
