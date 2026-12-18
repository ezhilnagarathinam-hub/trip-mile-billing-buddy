export const BRAND = {
  name: "Raman Travels",
  contact: "9942409322",
  support: "9786129527",
};

export type Charge = { name: string; amount: number };

export const inr = (n: number) =>
  "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

export const fmtDT = (s?: string | null) => {
  if (!s) return "—";
  try {
    const d = new Date(s);
    return isNaN(d.getTime()) ? "—" : d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return "—";
  }
};

export const fmtDur = (min: number) => `${Math.floor((min || 0) / 60)}h ${(min || 0) % 60}m`;

export const waPhone = (p: string) => {
  const d = (p || "").replace(/\D/g, "");
  return d.length === 10 ? "91" + d : d;
};

export const normalizeCancellationReason = (reason: string) => reason.trim() || null;

export function groupTripsByDay<T extends {
  start_time?: string | null;
  created_at: string;
  distance_km?: number | null;
  total_amount?: number | null;
  driver_bata?: number | null;
}>(trips: T[]) {
  const map = new Map<string, T[]>();
  trips.forEach((t) => {
    const raw = t.start_time || t.created_at || new Date().toISOString();
    const d = new Date(raw);
    const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (!map.has(dateKey)) map.set(dateKey, []);
    map.get(dateKey)!.push(t);
  });
  return Array.from(map.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([dateKey, dayTrips]) => {
      const d = new Date(dateKey);
      const isToday = new Date().toDateString() === d.toDateString();
      const isYesterday = new Date(Date.now() - 86400000).toDateString() === d.toDateString();
      const displayDate = isToday ? `Today (${d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })})`
        : isYesterday ? `Yesterday (${d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })})`
        : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
      const totalKm = dayTrips.reduce((s, t) => s + Number(t.distance_km || 0), 0);
      const totalAmount = dayTrips.reduce((s, t) => s + Number(t.total_amount || 0), 0);
      const totalBata = dayTrips.reduce((s, t) => s + Number(t.driver_bata || 0), 0);
      return { dateKey, displayDate, trips: dayTrips, totalKm, totalAmount, totalBata };
    });
}

export function summarizeDriverBata<T extends {
  driver_id: string;
  driver_name: string;
  driver_bata: number;
  driver_bata_settled: boolean;
}>(trips: T[]) {
  const byDriver = new Map<string, { driverId: string; name: string; trips: T[]; earned: number; settled: number }>();
  for (const trip of trips) {
    const summary = byDriver.get(trip.driver_id) ?? {
      driverId: trip.driver_id,
      name: trip.driver_name || "Driver",
      trips: [],
      earned: 0,
      settled: 0,
    };
    summary.trips.push(trip);
    summary.earned += Number(trip.driver_bata || 0);
    if (trip.driver_bata_settled) summary.settled += Number(trip.driver_bata || 0);
    byDriver.set(trip.driver_id, summary);
  }
  return Array.from(byDriver.values(), (driver) => ({ ...driver, pending: driver.earned - driver.settled }));
}

export function calcDistanceCharge(t: {
  distance_km: number; rate_per_km: number; up_down: boolean;
  minimum_km?: number; minimum_fare?: number;
}) {
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const billedKm = round2(Math.max(0, Number(t.distance_km || 0)) * (t.up_down ? 2 : 1));
  const minimumKm = Math.max(0, Number(t.minimum_km || 0));
  const fixedFare = minimumKm > 0 ? Math.max(0, Number(t.minimum_fare || 0)) : 0;
  const extraKm = minimumKm > 0 ? round2(Math.max(0, billedKm - minimumKm)) : billedKm;
  const extraKmCharge = Math.round(extraKm * Math.max(0, Number(t.rate_per_km || 0)));
  return { billedKm, fixedFare, extraKm, extraKmCharge, total: fixedFare + extraKmCharge };
}

export function calcTotal(t: {
  distance_km: number; rate_per_km: number; up_down: boolean; driver_bata: number;
  admin_charges: Charge[]; extra_charges: Charge[]; cab_charge?: number;
  minimum_km?: number; minimum_fare?: number; driver_bata_included?: boolean;
  advance_amount?: number;
}) {
  const distanceCharge = calcDistanceCharge(t);
  const { billedKm } = distanceCharge;
  const kmCharge = distanceCharge.total;
  const sum = (a: Charge[]) => a.reduce((s, c) => s + Number(c.amount || 0), 0);
  const cabCharge = Number(t.cab_charge || 0);
  const bataCharge = t.driver_bata_included === false ? 0 : Number(t.driver_bata || 0);
  const grossTotal = kmCharge + bataCharge + sum(t.admin_charges) + sum(t.extra_charges) + cabCharge;
  const advanceAmount = Math.max(0, Number(t.advance_amount || 0));
  const total = Math.max(0, grossTotal - advanceAmount);
  return { billedKm, kmCharge, distanceCharge, cabCharge, bataCharge, grossTotal, advanceAmount, total };
}

export const statusStyle: Record<string, string> = {
  ongoing: "bg-accent text-accent-foreground",
  completed: "bg-muted text-foreground",
  invoiced: "bg-primary text-primary-foreground",
  paid: "bg-success text-success-foreground",
  closed: "bg-ink text-ink-foreground",
  cancelled: "bg-destructive text-destructive-foreground",
};
