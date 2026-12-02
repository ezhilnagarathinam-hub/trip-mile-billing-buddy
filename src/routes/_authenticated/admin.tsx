import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, X, Trash2, Plus, Car, Pencil, Save, BadgeCheck, Clock3, MessageCircle, Upload, QrCode, Image as ImageIcon, Download, Calendar, List, Layers, Filter, Printer, FileDown, Gauge } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/hooks/use-auth";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BRAND, fmtDT, fmtDur, inr, statusStyle, summarizeDriverBata, waPhone, groupTripsByDay } from "@/lib/format";
import { TripTypeConfig, TripChargeItem, DEFAULT_TRIP_TYPES, parseTripTypes, getStoredQr, setStoredQr, compressImage, getDefaultChargesForType } from "@/lib/trip-types";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin Reports & Settings — Raman Travels" },
      { name: "description", content: "Review travel reports, approve drivers, manage charges, and track driver bata settlements." },
      { property: "og:title", content: "Admin Reports & Settings — Raman Travels" },
      { property: "og:description", content: "Review travel reports, approve drivers, manage charges, and track driver bata settlements." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ]
  }),
  component: AdminPage,
});

function AdminPage() {
  const { data: me, isLoading } = useMe();
  if (isLoading) return null;
  if (!me?.isAdmin) return <Navigate to="/driver" />;
  return (
    <div className="min-h-screen">
      <AppHeader title="Admin" name={me.profile?.full_name} />
      <main className="mx-auto max-w-6xl p-4">
        <Tabs defaultValue="reports">
          <TabsList className="flex w-full justify-start gap-1.5 overflow-x-auto rounded-xl border bg-muted/70 p-1.5 sm:grid sm:grid-cols-5">
            <TabsTrigger value="reports" className="min-h-10 shrink-0 px-3.5 text-xs sm:text-sm font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">Travel report</TabsTrigger>
            <TabsTrigger value="drivers" className="min-h-10 shrink-0 px-3.5 text-xs sm:text-sm font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">Drivers</TabsTrigger>
            <TabsTrigger value="bata" className="min-h-10 shrink-0 px-3.5 text-xs sm:text-sm font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">Driver bata</TabsTrigger>
            <TabsTrigger value="charges" className="min-h-10 shrink-0 px-3.5 text-xs sm:text-sm font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">Charges</TabsTrigger>
            <TabsTrigger value="cabs" className="min-h-10 shrink-0 px-3.5 text-xs sm:text-sm font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">Cab types</TabsTrigger>
          </TabsList>
          <TabsContent value="reports"><Reports /></TabsContent>
          <TabsContent value="drivers"><Drivers /></TabsContent>
          <TabsContent value="bata"><DriverBata /></TabsContent>
          <TabsContent value="charges"><Charges /></TabsContent>
          <TabsContent value="cabs"><CabTypes /></TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

function Reports() {
  const [driver, setDriver] = useState("all");
  const [viewMode, setViewMode] = useState<"list" | "day" | "trip">("list");
  const trips = useQuery({ queryKey: ["all-trips"], queryFn: async () => (await supabase.from("trips").select("*").order("created_at", { ascending: false })).data ?? [] });
  const all = trips.data ?? [];
  const drivers = Array.from(new Map(all.map((t) => [t.driver_id, t.driver_name || "Driver"])).entries());
  const list = driver === "all" ? all : all.filter((t) => t.driver_id === driver);
  const collected = list.filter((t) => t.status === "paid" || t.status === "closed").reduce((s, t) => s + Number(t.total_amount), 0);
  const pending = list.filter((t) => t.status === "invoiced").reduce((s, t) => s + Number(t.total_amount), 0);
  const km = list.reduce((s, t) => s + Number(t.distance_km), 0);
  const dayGroups = groupTripsByDay(list);

  return (
    <div className="space-y-4 pt-4">
      <div className="grid gap-3 sm:grid-cols-4">
        {[["Trips", String(list.length)], ["Collected", inr(collected)], ["Pending", inr(pending)], ["Total km", km.toFixed(1)]].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-ink p-4 text-ink-foreground"><div className="text-xs uppercase tracking-widest opacity-70">{k}</div><div className="font-display text-4xl text-primary">{v}</div></div>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b pb-3">
        <div className="flex items-center gap-2">
          <Label className="text-xs font-semibold">Filter Driver:</Label>
          <select className="h-9 rounded-md border bg-card px-2.5 text-sm" value={driver} onChange={(e) => setDriver(e.target.value)}>
            <option value="all">All drivers ({all.length} trips)</option>
            {drivers.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
          </select>
        </div>

        {/* View Mode Toggle: Whole List, Day-wise, Trip Cards */}
        <div className="flex items-center gap-1 rounded-md border bg-muted/40 p-1 text-xs">
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold transition-all ${viewMode === "list" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
          >
            <List className="h-3.5 w-3.5" /> Whole List
          </button>
          <button
            type="button"
            onClick={() => setViewMode("day")}
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold transition-all ${viewMode === "day" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
          >
            <Calendar className="h-3.5 w-3.5" /> Day-wise
          </button>
          <button
            type="button"
            onClick={() => setViewMode("trip")}
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold transition-all ${viewMode === "trip" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
          >
            <Layers className="h-3.5 w-3.5" /> Trip Cards
          </button>
        </div>
      </div>

      {/* Mode 1: Whole List (Table) */}
      {viewMode === "list" && (
        <Card><CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader><TableRow>
              <TableHead>Trip</TableHead><TableHead>Driver</TableHead><TableHead>Customer</TableHead><TableHead>Start</TableHead><TableHead>End</TableHead>
              <TableHead>Duration</TableHead><TableHead>Km & Odo</TableHead><TableHead>Route</TableHead><TableHead>Amount</TableHead><TableHead>Status</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {list.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>
                    <Link className="font-semibold underline text-primary" to="/invoice/$tripId" params={{ tripId: t.id }}>{t.trip_code}</Link>
                    <div className="text-xs text-muted-foreground">{t.trip_type || "Outstation trip"}</div>
                    {t.vehicle_no && <span className="font-mono text-[10px] bg-muted px-1 rounded">{t.vehicle_no}</span>}
                  </TableCell>
                  <TableCell className="font-medium">{t.driver_name || "—"}</TableCell>
                  <TableCell>{t.customer_name}<div className="text-xs text-muted-foreground">{t.customer_phone} · {t.guests} guest(s)</div></TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{fmtDT(t.start_time)}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{fmtDT(t.end_time)}</TableCell>
                  <TableCell className="text-xs">{fmtDur(t.duration_min)}</TableCell>
                  <TableCell>
                    <div className="font-semibold text-xs">{t.distance_km} km{t.up_down ? " ×2" : ""}</div>
                    {t.start_odometer != null && t.end_odometer != null && (
                      <div className="text-[10px] font-mono text-muted-foreground">{t.start_odometer} ➔ {t.end_odometer}</div>
                    )}
                  </TableCell>
                  <TableCell className="max-w-56 truncate text-xs" title={`${t.start_address || "—"} → ${t.end_address || "…"}`}>{(t.start_address || "—").split(",")[0]} → {(t.end_address || "…").split(",")[0] || "…"}</TableCell>
                  <TableCell>
                    <div className="font-semibold">{inr(Number(t.total_amount))}</div>
                    {Number(t.advance_amount) > 0 && (
                      <div className="text-[10px] text-muted-foreground whitespace-nowrap">
                        Adv: <span className="font-medium text-emerald-600 dark:text-emerald-400">-{inr(Number(t.advance_amount))}</span>
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <span className={`rounded px-2 py-0.5 text-xs font-semibold uppercase ${statusStyle[t.status] ?? "bg-muted text-foreground"}`}>{t.status}</span>
                    {t.status === "cancelled" && t.cancel_reason && <div className="mt-1 max-w-48 text-xs text-destructive">Reason: {t.cancel_reason}</div>}
                  </TableCell>
                </TableRow>
              ))}
              {list.length === 0 && <TableRow><TableCell colSpan={10} className="py-8 text-center text-muted-foreground">No trips yet.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent></Card>
      )}

      {/* Mode 2: Day-wise Grouped View */}
      {viewMode === "day" && (
        <div className="space-y-4">
          {dayGroups.map((day) => (
            <Card key={day.dateKey} className="overflow-hidden border shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/60 p-3.5 border-b">
                <div className="font-semibold text-sm flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-primary" />
                  <span>{day.displayDate}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  <span><b>{day.trips.length}</b> trips</span>
                  <span><b>{day.totalKm.toFixed(1)}</b> km</span>
                  <span className="font-semibold text-primary">{inr(day.totalAmount)}</span>
                  {day.totalBata > 0 && <span className="text-success font-medium">Bata: {inr(day.totalBata)}</span>}
                </div>
              </div>
              <CardContent className="overflow-x-auto p-0">
                <Table>
                  <TableHeader><TableRow>
                    <TableHead>Trip</TableHead><TableHead>Driver</TableHead><TableHead>Customer</TableHead><TableHead>Time</TableHead>
                    <TableHead>Km & Odo</TableHead><TableHead>Route</TableHead><TableHead>Amount</TableHead><TableHead>Status</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>
                    {day.trips.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell>
                          <Link className="font-semibold underline text-primary" to="/invoice/$tripId" params={{ tripId: t.id }}>{t.trip_code}</Link>
                          <div className="text-[11px] text-muted-foreground">{t.trip_type || "Trip"}</div>
                        </TableCell>
                        <TableCell className="text-xs">{t.driver_name}</TableCell>
                        <TableCell className="text-xs">{t.customer_name}<div className="text-[11px] text-muted-foreground">{t.customer_phone}</div></TableCell>
                        <TableCell className="whitespace-nowrap text-xs">{new Date(t.start_time || t.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</TableCell>
                        <TableCell className="text-xs">
                          <b>{t.distance_km} km</b>
                          {t.start_odometer != null && t.end_odometer != null && (
                            <div className="text-[10px] font-mono text-muted-foreground">{t.start_odometer} - {t.end_odometer}</div>
                          )}
                        </TableCell>
                        <TableCell className="max-w-44 truncate text-xs">{(t.start_address || "—").split(",")[0]} ➔ {(t.end_address || "…").split(",")[0] || "…"}</TableCell>
                        <TableCell className="text-xs">
                          <div className="font-semibold">{inr(Number(t.total_amount))}</div>
                          {Number(t.advance_amount) > 0 && (
                            <div className="text-[10px] text-muted-foreground whitespace-nowrap">
                              Adv: <span className="font-medium text-emerald-600 dark:text-emerald-400">-{inr(Number(t.advance_amount))}</span>
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${statusStyle[t.status] ?? "bg-muted text-foreground"}`}>{t.status}</span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ))}
          {dayGroups.length === 0 && <p className="text-center py-8 text-muted-foreground text-sm">No trips recorded for the selected filter.</p>}
        </div>
      )}

      {/* Mode 3: Trip-wise Detailed Cards */}
      {viewMode === "trip" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((t) => (
            <Card key={t.id} className="border shadow-sm hover:border-primary/50 transition-all">
              <CardHeader className="p-3.5 pb-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-primary font-bold">{t.trip_code}</span>
                  <span className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${statusStyle[t.status] ?? "bg-muted text-foreground"}`}>{t.status}</span>
                </div>
                <CardTitle className="text-base font-normal pt-1">{t.customer_name}</CardTitle>
                <CardDescription className="text-xs">{t.customer_phone} · Driver: <b>{t.driver_name || "—"}</b></CardDescription>
              </CardHeader>
              <CardContent className="p-3.5 pt-0 space-y-2 text-xs">
                <div className="rounded bg-muted/40 p-2 space-y-1">
                  <div className="truncate"><b>From:</b> {t.start_address}</div>
                  <div className="truncate"><b>To:</b> {t.end_address || "—"}</div>
                </div>
                <div className="grid grid-cols-2 gap-1 text-muted-foreground">
                  <div><b>Type:</b> {t.trip_type || "Outstation"}</div>
                  <div><b>Vehicle:</b> {t.vehicle_no || "—"}</div>
                  <div><b>Distance:</b> {t.distance_km} km</div>
                  <div><b>Duration:</b> {fmtDur(t.duration_min)}</div>
                  {t.start_odometer != null && t.end_odometer != null && (
                    <div className="col-span-2 text-foreground font-mono">
                      <b>Odometer:</b> {t.start_odometer} km ➔ {t.end_odometer} km
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between pt-2 border-t">
                  <div>
                    <div className="font-bold text-base text-primary">{inr(Number(t.total_amount))}</div>
                    {Number(t.advance_amount) > 0 && (
                      <div className="text-[11px] text-muted-foreground">
                        Advance: <span className="font-medium text-emerald-600 dark:text-emerald-400">-{inr(Number(t.advance_amount))}</span>
                      </div>
                    )}
                  </div>
                  <Button size="sm" asChild variant="outline" className="h-7 text-xs">
                    <Link to="/invoice/$tripId" params={{ tripId: t.id }}>Invoice</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
          {list.length === 0 && <p className="col-span-3 text-center py-8 text-muted-foreground text-sm">No trips found.</p>}
        </div>
      )}
    </div>
  );
}

function Drivers() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["drivers"],
    queryFn: async () => {
      const [{ data: p }, { data: r }] = await Promise.all([supabase.from("profiles").select("*").order("created_at", { ascending: false }), supabase.from("user_roles").select("*").eq("role", "admin")]);
      const admins = new Set((r ?? []).map((x) => x.user_id));
      return (p ?? []).filter((x) => !admins.has(x.id));
    },
  });
  async function setStatus(id: string, status: string) {
    const { error } = await supabase.from("profiles").update({ status }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success(`Driver ${status}`);
    qc.invalidateQueries({ queryKey: ["drivers"] });
  }
  return (
    <Card className="mt-4"><CardContent className="space-y-2 pt-6">
      {q.data?.map((d) => (
        <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
          <div><div className="font-semibold">{d.full_name || d.email}</div><div className="text-xs text-muted-foreground">{d.email} · {d.phone} · joined {fmtDT(d.created_at)}</div></div>
          <div className="flex items-center gap-2">
            <span className={`rounded px-2 py-0.5 text-xs font-semibold uppercase ${d.status === "approved" ? "bg-success text-success-foreground" : d.status === "rejected" ? "bg-destructive text-destructive-foreground" : "bg-accent"}`}>{d.status}</span>
            {d.status !== "approved" && <Button size="sm" onClick={() => setStatus(d.id, "approved")}><Check className="mr-1 h-4 w-4" />Approve</Button>}
            {d.status !== "rejected" && <Button size="sm" variant="outline" onClick={() => setStatus(d.id, "rejected")}><X className="mr-1 h-4 w-4" />Reject</Button>}
          </div>
        </div>
      ))}
      {q.data?.length === 0 && <p className="text-muted-foreground">No drivers yet.</p>}
    </CardContent></Card>
  );
}

function DriverBata() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const settings = useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("settings").select("include_driver_bata_in_invoice").eq("id", 1).single();
      if (error) throw error;
      return data;
    },
  });
  const trips = useQuery({
    queryKey: ["bata-settlements"],
    queryFn: async () => {
      const { data, error } = await supabase.from("trips").select("*").not("end_time", "is", null).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const bills = useQuery({
    queryKey: ["driver-bata-bills"],
    queryFn: async () => {
      const { data, error } = await supabase.from("driver_bata_bills").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const profiles = useQuery({
    queryKey: ["driver-bata-profiles"],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id, phone, full_name");
      if (error) throw error;
      return data;
    },
  });
  const driverRoles = useQuery({
    queryKey: ["driver-bata-roles"],
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("user_id").eq("role", "driver");
      if (error) throw error;
      return data;
    },
  });

  const [saving, setSaving] = useState<string | null>(null);
  const [selectedTrips, setSelectedTrips] = useState<Record<string, boolean>>({});
  const [directDrafts, setDirectDrafts] = useState<Record<string, { amount: string; note: string }>>({});
  const [quickDirectAmount, setQuickDirectAmount] = useState("");
  const [quickDirectNote, setQuickDirectNote] = useState("");
  const [quickDirectDriverId, setQuickDirectDriverId] = useState("");

  // Filters
  const [selectedDriverId, setSelectedDriverId] = useState<string>("all");
  const [filterMonth, setFilterMonth] = useState<string>("all");
  const [filterTripType, setFilterTripType] = useState<string>("all");
  const [filterStartDate, setFilterStartDate] = useState<string>("");
  const [filterEndDate, setFilterEndDate] = useState<string>("");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  const rows = trips.data ?? [];
  const allBills = bills.data ?? [];
  const alreadyBilledTripIds = new Set(allBills.flatMap((bill) => bill.trip_ids));
  const summaries = summarizeDriverBata(rows);

  const driverSummaries = (profiles.data ?? [])
    .filter((profile) => driverRoles.data?.some((role) => role.user_id === profile.id))
    .map((profile) => summaries.find((summary) => summary.driverId === profile.id) ?? {
      driverId: profile.id,
      name: profile.full_name || "Driver",
      trips: [],
      earned: 0,
      settled: 0,
      pending: 0,
    });

  // Unique months from finished trips for filter dropdown
  const availableMonths = Array.from(
    new Set(
      rows
        .map((t) => {
          const d = t.end_time || t.created_at;
          return d ? d.slice(0, 7) : null;
        })
        .filter(Boolean) as string[]
    )
  ).sort().reverse();

  // Unique trip types
  const availableTripTypes = Array.from(
    new Set(rows.map((t) => t.trip_type || "Outstation trip"))
  );

  // Filtered trips based on active controls
  const filteredRows = rows.filter((trip) => {
    // 1. Driver filter
    if (selectedDriverId !== "all" && trip.driver_id !== selectedDriverId) return false;

    // 2. Month filter (YYYY-MM)
    const tripDate = trip.end_time || trip.created_at;
    if (filterMonth !== "all" && tripDate && !tripDate.startsWith(filterMonth)) return false;

    // 3. Trip type filter
    const tripType = trip.trip_type || "Outstation trip";
    if (filterTripType !== "all" && tripType !== filterTripType) return false;

    // 4. Date range filter
    if (filterStartDate && tripDate && tripDate.slice(0, 10) < filterStartDate) return false;
    if (filterEndDate && tripDate && tripDate.slice(0, 10) > filterEndDate) return false;

    // 5. Settlement status
    if (filterStatus === "settled" && !trip.driver_bata_settled) return false;
    if (filterStatus === "pending" && trip.driver_bata_settled) return false;

    return true;
  });

  // Calculate metrics from filtered trips
  const filteredEarned = filteredRows.reduce((sum, trip) => sum + Number(trip.driver_bata || 0), 0);
  const filteredSettled = filteredRows.filter((trip) => trip.driver_bata_settled).reduce((sum, trip) => sum + Number(trip.driver_bata || 0), 0);
  const filteredPending = filteredEarned - filteredSettled;

  // Split into Column 1: Bata Included in Customer Invoice vs Column 2: Bata Excluded / OFF (Company Direct Payout)
  const includedTrips = filteredRows.filter((t) => t.driver_bata_included !== false);
  const excludedTrips = filteredRows.filter((t) => t.driver_bata_included === false);

  const includedTotal = includedTrips.reduce((sum, t) => sum + Number(t.driver_bata || 0), 0);
  const includedSettled = includedTrips.filter((t) => t.driver_bata_settled).reduce((sum, t) => sum + Number(t.driver_bata || 0), 0);
  const includedPending = includedTotal - includedSettled;

  const excludedTotal = excludedTrips.reduce((sum, t) => sum + Number(t.driver_bata || 0), 0);
  const excludedSettled = excludedTrips.filter((t) => t.driver_bata_settled).reduce((sum, t) => sum + Number(t.driver_bata || 0), 0);
  const excludedPending = excludedTotal - excludedSettled;

  // Direct bills metrics
  const directBills = allBills.filter((bill) => {
    if (selectedDriverId !== "all" && bill.driver_id !== selectedDriverId) return false;
    return bill.trip_ids.length === 0;
  });
  const directEarned = directBills.reduce((sum, bill) => sum + Number(bill.amount), 0);
  const directSettled = directBills.filter((bill) => bill.status === "paid").reduce((sum, bill) => sum + Number(bill.amount), 0);

  const selectedDriverProfile = profiles.data?.find((p) => p.id === selectedDriverId);

  // Selected excluded trips for manual settlement / bill creation
  const selectedExcludedTrips = excludedTrips.filter(
    (trip) => selectedTrips[trip.id] && !trip.driver_bata_settled && !alreadyBilledTripIds.has(trip.id)
  );
  const selectedExcludedAmount = selectedExcludedTrips.reduce((sum, trip) => sum + Number(trip.driver_bata || 0), 0);

  async function setBataIncluded(include: boolean) {
    const { error } = await supabase.from("settings").update({ include_driver_bata_in_invoice: include, updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) { toast.error(error.message); return; }
    toast.success(include ? "Bata will be included in new trip invoices" : "Bata will be excluded from new trip invoices");
    qc.invalidateQueries({ queryKey: ["settings"] });
  }

  function refreshBata() {
    qc.invalidateQueries({ queryKey: ["bata-settlements"] });
    qc.invalidateQueries({ queryKey: ["driver-bata-bills"] });
    qc.invalidateQueries({ queryKey: ["all-trips"] });
  }

  async function setSettled(tripId: string, isSettled: boolean) {
    setSaving(tripId);
    const { error } = await supabase.from("trips").update({ driver_bata_settled: isSettled }).eq("id", tripId);
    setSaving(null);
    if (error) { toast.error(error.message); return; }
    toast.success(isSettled ? "Driver bata marked settled" : "Driver bata marked pending");
    refreshBata();
  }

  async function createTripBillFromExcluded() {
    if (selectedExcludedTrips.length === 0) {
      toast.error("Please select at least one unbilled trip from the right column");
      return;
    }
    // Check if trips belong to a single driver or multiple
    const driverIds = Array.from(new Set(selectedExcludedTrips.map((t) => t.driver_id)));
    if (driverIds.length > 1) {
      toast.error("Please select trips for one driver at a time to create a payout bill");
      return;
    }

    const targetDriverId = driverIds[0];
    if (!targetDriverId) {
      toast.error("No valid driver found for selected trips");
      return;
    }
    const targetDriver = driverSummaries.find((d) => d.driverId === targetDriverId);
    const targetProfile = profiles.data?.find((p) => p.id === targetDriverId);
    const driverName = targetDriver?.name || targetProfile?.full_name || "Driver";
    const driverPhone = targetProfile?.phone || "";

    if (!me?.user.id) { toast.error("Unable to identify admin account"); return; }

    const { error } = await supabase.from("driver_bata_bills").insert({
      driver_id: targetDriverId,
      driver_name: driverName,
      driver_phone: driverPhone,
      amount: selectedExcludedAmount,
      trip_ids: selectedExcludedTrips.map((trip) => trip.id),
      note: `${selectedExcludedTrips.length} excluded-bata trips batch settlement`,
      created_by: me.user.id,
    });

    if (error) { toast.error(error.message); return; }

    // Clear selection
    setSelectedTrips((curr) => {
      const next = { ...curr };
      selectedExcludedTrips.forEach((t) => delete next[t.id]);
      return next;
    });

    toast.success(`Payout bill of ${inr(selectedExcludedAmount)} created for ${driverName}`);
    refreshBata();
  }

  async function handleQuickDirectBill() {
    const driverId = selectedDriverId !== "all" ? selectedDriverId : quickDirectDriverId;
    if (!driverId || driverId === "all") {
      toast.error("Please select a specific driver for direct bill payout");
      return;
    }
    const amt = Number(quickDirectAmount);
    if (!(amt > 0)) {
      toast.error("Enter a valid payout amount greater than zero");
      return;
    }
    if (!me?.user.id) { toast.error("Unable to identify admin account"); return; }

    const targetProfile = profiles.data?.find((p) => p.id === driverId);
    const driverName = targetProfile?.full_name || "Driver";
    const driverPhone = targetProfile?.phone || "";

    const { error } = await supabase.from("driver_bata_bills").insert({
      driver_id: driverId,
      driver_name: driverName,
      driver_phone: driverPhone,
      amount: amt,
      note: quickDirectNote.trim() || "Direct company driver bata payout",
      trip_ids: [],
      created_by: me.user.id,
    });

    if (error) { toast.error(error.message); return; }

    setQuickDirectAmount("");
    setQuickDirectNote("");
    toast.success(`Direct bill of ${inr(amt)} created for ${driverName}`);
    refreshBata();
  }

  async function markBillPaid(billId: string) {
    const { error } = await supabase.rpc("mark_driver_bata_bill_paid", { _bill_id: billId });
    if (error) { toast.error(error.message); return; }
    toast.success("Driver bata bill marked paid");
    refreshBata();
  }

  function billMessage(bill: (typeof allBills)[number], paid = false) {
    return [
      `*${BRAND.name} — Driver Bata ${paid ? "Payment Received" : "Bill"}*`,
      `Bill: ${bill.bill_code}`,
      `Driver: ${bill.driver_name}`,
      bill.note ? `Details: ${bill.note}` : "",
      `Amount: ${inr(Number(bill.amount))}`,
      paid ? `Status: PAID${bill.paid_at ? ` on ${fmtDT(bill.paid_at)}` : ""}` : "Please confirm once received.",
      `Contact: ${BRAND.contact} | Support: ${BRAND.support}`,
    ].filter(Boolean).join("\n");
  }

  function shareBill(bill: (typeof allBills)[number], paid = false) {
    if (!bill.driver_phone) { toast.error("Add a phone number to this driver's profile before sharing"); return; }
    window.open(`https://wa.me/${waPhone(bill.driver_phone)}?text=${encodeURIComponent(billMessage(bill, paid))}`, "_blank");
  }

  // High-resolution PDF Download & Print Layout
  function downloadPayoutPdf() {
    const driverTitle = selectedDriverId === "all" ? "All Drivers (Consolidated)" : (selectedDriverProfile?.full_name || "Driver");
    const dateRangeLabel = filterStartDate || filterEndDate
      ? `${filterStartDate || "Start"} to ${filterEndDate || "Present"}`
      : filterMonth !== "all" ? `Month: ${filterMonth}` : "All Recorded Periods";

    const printHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Driver Payout Statement - ${driverTitle}</title>
        <style>
          @page { size: A4 landscape; margin: 12mm; }
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; margin: 0; padding: 15px; font-size: 11px; }
          .header { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 12px; }
          .brand { font-size: 20px; font-weight: 800; color: #0f172a; letter-spacing: -0.5px; }
          .sub { color: #64748b; font-size: 11px; margin-top: 2px; }
          .meta-title { font-size: 16px; font-weight: 700; color: #0284c7; text-align: right; }
          .meta-info { font-size: 10px; color: #64748b; text-align: right; margin-top: 2px; }
          
          .kpi-row { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; margin-bottom: 15px; }
          .kpi-card { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; background: #f8fafc; }
          .kpi-label { font-size: 9px; text-transform: uppercase; letter-spacing: 0.5px; color: #64748b; font-weight: 600; }
          .kpi-val { font-size: 15px; font-weight: 700; color: #0f172a; margin-top: 2px; }
          .kpi-val.green { color: #16a34a; }
          .kpi-val.red { color: #dc2626; }
          .kpi-val.blue { color: #0284c7; }

          table { width: 100%; border-collapse: collapse; font-size: 10px; margin-bottom: 15px; }
          th { background: #0f172a; color: #ffffff; text-align: left; padding: 6px 8px; font-weight: 600; text-transform: uppercase; font-size: 9px; }
          th.num, td.num { text-align: right; }
          td { padding: 6px 8px; border-bottom: 1px solid #e2e8f0; }
          tr:nth-child(even) td { background: #f8fafc; }
          
          .badge { display: inline-block; padding: 2px 5px; border-radius: 4px; font-size: 9px; font-weight: 600; }
          .badge-green { background: #dcfce7; color: #15803d; }
          .badge-red { background: #fee2e2; color: #b91c1c; }
          .badge-blue { background: #e0f2fe; color: #0369a1; }
          .badge-purple { background: #f3e8ff; color: #7e22ce; }

          .footer { display: flex; justify-content: space-between; border-top: 1px solid #cbd5e1; padding-top: 15px; margin-top: 20px; font-size: 10px; color: #64748b; }
          .sign-box { width: 160px; border-top: 1px dashed #94a3b8; text-align: center; padding-top: 5px; margin-top: 35px; }
          
          @media print {
            body { padding: 0; }
            .no-print { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <div class="brand">${BRAND.name} — Driver Payout Statement</div>
            <div class="sub">Contact: ${BRAND.contact} | Support: ${BRAND.support}</div>
          </div>
          <div>
            <div class="meta-title">${driverTitle}</div>
            <div class="meta-info">Period: ${dateRangeLabel} | Filter: ${filterTripType === "all" ? "All Trip Types" : filterTripType}</div>
            <div class="meta-info">Generated on ${fmtDT(new Date().toISOString())}</div>
          </div>
        </div>

        <div class="kpi-row">
          <div class="kpi-card">
            <div class="kpi-label">Filtered Trips</div>
            <div class="kpi-val">${filteredRows.length}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Total Bata Earned</div>
            <div class="kpi-val blue">${inr(filteredEarned)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Settled Amount</div>
            <div class="kpi-val green">${inr(filteredSettled)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Pending Payout</div>
            <div class="kpi-val red">${inr(filteredPending)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Invoice Included</div>
            <div class="kpi-val">${inr(includedTotal)} (${includedTrips.length} trips)</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Company Direct Payout</div>
            <div class="kpi-val">${inr(excludedTotal)} (${excludedTrips.length} trips)</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Trip Code</th>
              <th>Date & Time</th>
              <th>Driver</th>
              <th>Customer</th>
              <th>Trip Type</th>
              <th>Odometer / Distance</th>
              <th class="num">Bata Mode</th>
              <th class="num">Bata (₹)</th>
              <th>Settlement Status</th>
            </tr>
          </thead>
          <tbody>
            ${filteredRows.map((t) => {
      const tripType = t.trip_type || "Outstation trip";
      const odo = t.start_odometer && t.end_odometer
        ? `${t.start_odometer} ➔ ${t.end_odometer} (${t.end_odometer - t.start_odometer} km)`
        : `${t.distance_km} km`;
      const isIncluded = t.driver_bata_included !== false;
      return `
                <tr>
                  <td style="font-weight:700;">${t.trip_code}</td>
                  <td>${fmtDT(t.end_time || t.created_at)}</td>
                  <td>${t.driver_name || "Driver"}</td>
                  <td>${t.customer_name || "Customer"}</td>
                  <td><span class="badge badge-blue">${tripType}</span></td>
                  <td>${odo}</td>
                  <td class="num"><span class="badge ${isIncluded ? "badge-purple" : "badge-blue"}">${isIncluded ? "Invoice Included" : "Company Payout"}</span></td>
                  <td class="num" style="font-weight:700;">${inr(Number(t.driver_bata || 0))}</td>
                  <td><span class="badge ${t.driver_bata_settled ? "badge-green" : "badge-red"}">${t.driver_bata_settled ? "Settled" : "Pending"}</span></td>
                </tr>
              `;
    }).join("")}
            ${filteredRows.length === 0 ? `<tr><td colspan="9" style="text-align:center; padding: 20px; color:#94a3b8;">No trips match the selected filters.</td></tr>` : ""}
          </tbody>
        </table>

        <div class="footer">
          <div>
            <div>Statement generated from Raman Travels Administrative Console.</div>
            <div>For questions regarding calculations, contact administrator at ${BRAND.contact}.</div>
          </div>
          <div style="display:flex; gap:40px;">
            <div class="sign-box">Driver Signature</div>
            <div class="sign-box">Authorized Signatory</div>
          </div>
        </div>
      </body>
      </html>
    `;

    const printWin = window.open("", "_blank", "width=1100,height=750");
    if (!printWin) {
      toast.error("Please allow popups to download and print the payout PDF");
      return;
    }
    printWin.document.write(printHtml);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 400);
  }

  return (
    <div className="space-y-6 pt-4">
      {/* 1. TOP CONTROLS & FILTER BAR */}
      <Card className="border-primary/20 bg-card/60 backdrop-blur-sm shadow-sm">
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-3">
            <div>
              <h2 className="text-xl font-bold tracking-tight">Driver Bata & Settlements</h2>
              <p className="text-xs text-muted-foreground">
                Consolidated driver earnings, invoice bata separation, manual payouts & PDF statement generation.
              </p>
            </div>

            {/* Action buttons */}
            <div className="flex items-center gap-2">
              <Button
                variant="default"
                size="sm"
                className="gap-1.5 shadow-sm"
                onClick={downloadPayoutPdf}
              >
                <Printer className="h-4 w-4" /> Download Payout Statement (PDF)
              </Button>
            </div>
          </div>

          {/* Primary Top Driver Selector & Filter Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 pt-1">
            {/* Top Driver Selector */}
            <div className="lg:col-span-2 space-y-1">
              <Label className="text-xs font-semibold text-muted-foreground flex items-center gap-1">
                <span>Select Driver</span>
                {selectedDriverId !== "all" && (
                  <span className="text-xs text-primary font-bold">(Driver Specific)</span>
                )}
              </Label>
              <select
                className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm font-medium shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={selectedDriverId}
                onChange={(e) => {
                  setSelectedDriverId(e.target.value);
                  setSelectedTrips({});
                }}
              >
                <option value="all">👥 All Drivers (Consolidated Overview)</option>
                {driverSummaries.map((d) => (
                  <option key={d.driverId} value={d.driverId}>
                    {d.name} — Earned {inr(d.earned)}
                  </option>
                ))}
              </select>
            </div>

            {/* Month Filter */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-muted-foreground">Month</Label>
              <select
                className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
              >
                <option value="all">All Months</option>
                {availableMonths.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>

            {/* Trip Type Filter */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-muted-foreground">Trip Type</Label>
              <select
                className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={filterTripType}
                onChange={(e) => setFilterTripType(e.target.value)}
              >
                <option value="all">All Trip Types</option>
                {availableTripTypes.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            {/* Date Range - From */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-muted-foreground">From Date</Label>
              <Input
                type="date"
                className="h-9 text-xs"
                value={filterStartDate}
                onChange={(e) => setFilterStartDate(e.target.value)}
              />
            </div>

            {/* Date Range - To */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-muted-foreground">To Date</Label>
              <Input
                type="date"
                className="h-9 text-xs"
                value={filterEndDate}
                onChange={(e) => setFilterEndDate(e.target.value)}
              />
            </div>
          </div>

          {/* Quick status filter & reset */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t text-xs">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-muted-foreground">Settlement Status:</span>
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="radio"
                  name="filterStatus"
                  checked={filterStatus === "all"}
                  onChange={() => setFilterStatus("all")}
                />
                <span>All ({filteredRows.length})</span>
              </label>
              <label className="flex items-center gap-1 cursor-pointer text-success">
                <input
                  type="radio"
                  name="filterStatus"
                  checked={filterStatus === "settled"}
                  onChange={() => setFilterStatus("settled")}
                />
                <span>Settled</span>
              </label>
              <label className="flex items-center gap-1 cursor-pointer text-destructive">
                <input
                  type="radio"
                  name="filterStatus"
                  checked={filterStatus === "pending"}
                  onChange={() => setFilterStatus("pending")}
                />
                <span>Pending</span>
              </label>
            </div>

            {(filterMonth !== "all" || filterTripType !== "all" || filterStartDate || filterEndDate || filterStatus !== "all" || selectedDriverId !== "all") && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs text-muted-foreground hover:text-foreground"
                onClick={() => {
                  setSelectedDriverId("all");
                  setFilterMonth("all");
                  setFilterTripType("all");
                  setFilterStartDate("");
                  setFilterEndDate("");
                  setFilterStatus("all");
                }}
              >
                Reset all filters
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* 2. DYNAMIC TOP KPI DASHBOARD */}
      {selectedDriverId === "all" ? (
        /* CONSOLIDATED OVERVIEW FOR ALL DRIVERS */
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-ink p-4 text-ink-foreground shadow">
            <div className="flex justify-between items-center text-xs uppercase tracking-widest opacity-70">
              <span>All Drivers Total Bata</span>
              <span className="text-primary font-bold">{driverSummaries.length} drivers</span>
            </div>
            <div className="font-display text-3xl text-primary mt-1">{inr(filteredEarned)}</div>
            <p className="text-xs text-muted-foreground mt-1">{filteredRows.length} total filtered trips</p>
          </div>

          <div className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">Total Settled</div>
            <div className="font-display text-3xl text-success mt-1">{inr(filteredSettled)}</div>
            <p className="text-xs text-muted-foreground mt-1">Paid / cleared across all drivers</p>
          </div>

          <div className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">Pending Settlement</div>
            <div className="font-display text-3xl text-destructive mt-1">{inr(filteredPending)}</div>
            <p className="text-xs text-muted-foreground mt-1">Awaiting payout or reconciliation</p>
          </div>

          <div className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">Direct Bata Bills</div>
            <div className="font-display text-3xl font-bold mt-1">{inr(directEarned)}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Paid: <b className="text-success">{inr(directSettled)}</b> · Pending: <b className="text-destructive">{inr(directEarned - directSettled)}</b>
            </p>
          </div>
        </div>
      ) : (
        /* DRIVER SPECIFIC OVERVIEW */
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-primary/10 border border-primary/30 p-4 shadow">
            <div className="text-xs uppercase tracking-widest text-primary font-semibold">Selected Driver</div>
            <div className="text-xl font-bold truncate mt-1">{selectedDriverProfile?.full_name || "Driver"}</div>
            <p className="text-xs text-muted-foreground">{selectedDriverProfile?.phone ? `📞 ${selectedDriverProfile.phone}` : "No phone saved"}</p>
          </div>

          <div className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">Driver's Bata Earned</div>
            <div className="font-display text-3xl text-primary mt-1">{inr(filteredEarned)}</div>
            <p className="text-xs text-muted-foreground mt-1">{filteredRows.length} trips in current view</p>
          </div>

          <div className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">Settled with Driver</div>
            <div className="font-display text-3xl text-success mt-1">{inr(filteredSettled)}</div>
            <p className="text-xs text-muted-foreground mt-1">Cleared to driver</p>
          </div>

          <div className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">Balance Due</div>
            <div className="font-display text-3xl text-destructive mt-1">{inr(filteredPending)}</div>
            <p className="text-xs text-muted-foreground mt-1">Payable to driver</p>
          </div>
        </div>
      )}

      {/* Default Global Setting Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/20 px-4 py-3">
        <div>
          <div className="font-semibold text-sm">Default Invoice Bata Behavior</div>
          <p className="text-xs text-muted-foreground">
            {settings.data?.include_driver_bata_in_invoice
              ? "New trips include driver bata in the customer's invoice total by default."
              : "New trips exclude bata from customer bill; tracked separately for company payout."}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium">
          <Switch checked={settings.data?.include_driver_bata_in_invoice ?? true} onCheckedChange={setBataIncluded} />
          <span>{settings.data?.include_driver_bata_in_invoice ? "Included" : "Excluded"}</span>
        </label>
      </div>

      {/* 3. TWO-COLUMN LAYOUT: LEFT (BATA IN INVOICE) vs RIGHT (BATA OFF / DIRECT PAYOUT) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* LEFT COLUMN: Bata Included in Customer Invoice */}
        <Card className="border-border shadow-sm flex flex-col h-full">
          <CardHeader className="pb-3 border-b bg-card/40">
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="text-lg font-bold flex items-center gap-2">
                  <span>1. Bata Included in Invoice</span>
                  <span className="rounded-full bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 text-xs font-semibold">
                    Customer Paid
                  </span>
                </CardTitle>
                <CardDescription className="text-xs mt-1">
                  Driver bata is itemized on the customer's bill. Settled directly from trip collection.
                </CardDescription>
              </div>
              <div className="text-right">
                <div className="text-sm font-bold text-primary">{inr(includedTotal)}</div>
                <div className="text-xs text-muted-foreground">{includedTrips.length} trips</div>
              </div>
            </div>
            <div className="flex gap-4 pt-2 text-xs">
              <span className="text-success font-medium">Settled: <b>{inr(includedSettled)}</b></span>
              <span className="text-destructive font-medium">Pending: <b>{inr(includedPending)}</b></span>
            </div>
          </CardHeader>

          <CardContent className="p-0 flex-1 flex flex-col">
            <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
              <Table>
                <TableHeader className="bg-muted/30 sticky top-0 z-10 backdrop-blur-sm">
                  <TableRow>
                    <TableHead className="w-28 text-xs">Trip / Date</TableHead>
                    <TableHead className="text-xs">Driver & Customer</TableHead>
                    <TableHead className="text-xs">Type & Odometer</TableHead>
                    <TableHead className="text-right text-xs">Bata</TableHead>
                    <TableHead className="text-right text-xs">Settlement</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {includedTrips.map((trip) => {
                    const tripType = trip.trip_type || "Outstation trip";
                    const odo = trip.start_odometer && trip.end_odometer
                      ? `${trip.start_odometer}➔${trip.end_odometer} (${trip.end_odometer - trip.start_odometer}km)`
                      : `${trip.distance_km} km`;

                    return (
                      <TableRow key={trip.id} className="text-xs hover:bg-muted/40">
                        <TableCell className="space-y-0.5">
                          <Link className="font-bold underline text-primary block" to="/invoice/$tripId" params={{ tripId: trip.id }}>
                            {trip.trip_code}
                          </Link>
                          <span className="text-[10px] text-muted-foreground block whitespace-nowrap">
                            {fmtDT(trip.end_time || trip.created_at)}
                          </span>
                        </TableCell>
                        <TableCell className="space-y-0.5">
                          <div className="font-semibold">{trip.driver_name || "Driver"}</div>
                          <div className="text-[11px] text-muted-foreground truncate max-w-[120px]">{trip.customer_name}</div>
                        </TableCell>
                        <TableCell className="space-y-0.5">
                          <span className="inline-block rounded-full border border-border bg-white px-2 py-0.5 text-[10px] font-semibold text-foreground shadow-xs">{tripType}</span>
                          <div className="text-[10px] text-muted-foreground font-mono">{odo}</div>
                        </TableCell>
                        <TableCell className="text-right font-bold text-xs whitespace-nowrap">
                          {inr(Number(trip.driver_bata || 0))}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex flex-col items-end gap-1">
                            <span className={`inline-flex items-center gap-0.5 text-[10px] font-semibold ${trip.driver_bata_settled ? "text-success" : "text-destructive"}`}>
                              {trip.driver_bata_settled ? (
                                <>
                                  <BadgeCheck className="h-3 w-3" /> Settled
                                </>
                              ) : (
                                <>
                                  <Clock3 className="h-3 w-3" /> Pending
                                </>
                              )}
                            </span>
                            <Button
                              size="sm"
                              variant={trip.driver_bata_settled ? "outline" : "secondary"}
                              className="h-6 text-[10px] px-2"
                              disabled={saving === trip.id}
                              onClick={() => setSettled(trip.id, !trip.driver_bata_settled)}
                            >
                              {trip.driver_bata_settled ? "Mark pending" : "Mark settled"}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {includedTrips.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                        No trips found with invoice-included driver bata.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        {/* RIGHT COLUMN: Bata OFF / Excluded (Company Direct Payout Required) */}
        <Card className="border-border shadow-sm flex flex-col h-full">
          <CardHeader className="pb-3 border-b bg-card/40">
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="text-lg font-bold flex items-center gap-2">
                  <span>2. Bata Excluded / OFF</span>
                  <span className="rounded-full bg-accent text-accent-foreground border px-2 py-0.5 text-xs font-semibold">
                    Company Payout
                  </span>
                </CardTitle>
                <CardDescription className="text-xs mt-1">
                  Bata was excluded from customer bill. Admin selects trips to batch-settle and pay driver.
                </CardDescription>
              </div>
              <div className="text-right">
                <div className="text-sm font-bold text-accent-foreground">{inr(excludedTotal)}</div>
                <div className="text-xs text-muted-foreground">{excludedTrips.length} trips</div>
              </div>
            </div>
            <div className="flex gap-4 pt-2 text-xs">
              <span className="text-success font-medium">Settled: <b>{inr(excludedSettled)}</b></span>
              <span className="text-destructive font-medium">Pending: <b>{inr(excludedPending)}</b></span>
            </div>
          </CardHeader>

          <CardContent className="p-0 flex-1 flex flex-col">
            <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
              <Table>
                <TableHeader className="bg-muted/30 sticky top-0 z-10 backdrop-blur-sm">
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox
                        aria-label="Select all unbilled excluded trips"
                        checked={
                          excludedTrips.filter((t) => !t.driver_bata_settled && !alreadyBilledTripIds.has(t.id)).length > 0 &&
                          excludedTrips
                            .filter((t) => !t.driver_bata_settled && !alreadyBilledTripIds.has(t.id))
                            .every((t) => !!selectedTrips[t.id])
                        }
                        onCheckedChange={(checked) => {
                          const next = { ...selectedTrips };
                          excludedTrips
                            .filter((t) => !t.driver_bata_settled && !alreadyBilledTripIds.has(t.id))
                            .forEach((t) => {
                              if (checked) next[t.id] = true;
                              else delete next[t.id];
                            });
                          setSelectedTrips(next);
                        }}
                      />
                    </TableHead>
                    <TableHead className="w-28 text-xs">Trip / Date</TableHead>
                    <TableHead className="text-xs">Driver & Customer</TableHead>
                    <TableHead className="text-xs">Type & Odometer</TableHead>
                    <TableHead className="text-right text-xs">Bata</TableHead>
                    <TableHead className="text-right text-xs">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {excludedTrips.map((trip) => {
                    const isBilled = alreadyBilledTripIds.has(trip.id);
                    const isSettled = trip.driver_bata_settled;
                    const tripType = trip.trip_type || "Outstation trip";
                    const odo = trip.start_odometer && trip.end_odometer
                      ? `${trip.start_odometer}➔${trip.end_odometer} (${trip.end_odometer - trip.start_odometer}km)`
                      : `${trip.distance_km} km`;

                    return (
                      <TableRow key={trip.id} className="text-xs hover:bg-muted/40">
                        <TableCell>
                          <Checkbox
                            aria-label={`Select ${trip.trip_code}`}
                            checked={!!selectedTrips[trip.id]}
                            disabled={isSettled || isBilled}
                            onCheckedChange={(checked) =>
                              setSelectedTrips((curr) => ({ ...curr, [trip.id]: checked === true }))
                            }
                          />
                        </TableCell>
                        <TableCell className="space-y-0.5">
                          <Link className="font-bold underline text-primary block" to="/invoice/$tripId" params={{ tripId: trip.id }}>
                            {trip.trip_code}
                          </Link>
                          <span className="text-[10px] text-muted-foreground block whitespace-nowrap">
                            {fmtDT(trip.end_time || trip.created_at)}
                          </span>
                        </TableCell>
                        <TableCell className="space-y-0.5">
                          <div className="font-semibold">{trip.driver_name || "Driver"}</div>
                          <div className="text-[11px] text-muted-foreground truncate max-w-[120px]">{trip.customer_name}</div>
                        </TableCell>
                        <TableCell className="space-y-0.5">
                          <span className="inline-block rounded-full border border-border bg-white px-2 py-0.5 text-[10px] font-semibold text-foreground shadow-xs">{tripType}</span>
                          <div className="text-[10px] text-muted-foreground font-mono">{odo}</div>
                        </TableCell>
                        <TableCell className="text-right font-bold text-xs whitespace-nowrap">
                          {inr(Number(trip.driver_bata || 0))}
                        </TableCell>
                        <TableCell className="text-right">
                          {isSettled ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-success">
                              <BadgeCheck className="h-3 w-3" /> Settled
                            </span>
                          ) : isBilled ? (
                            <span className="text-[10px] font-semibold text-muted-foreground">In Bill</span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-destructive">
                              <Clock3 className="h-3 w-3" /> Unpaid
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {excludedTrips.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                        No trips found with excluded bata.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Bottom Action Section: Batch Settle Selected Trips & Direct Payout */}
            <div className="p-3 border-t bg-muted/10 space-y-3 mt-auto">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs">
                  Selected: <b>{selectedExcludedTrips.length}</b> trip(s) · Amount: <b className="text-primary">{inr(selectedExcludedAmount)}</b>
                </div>
                <Button
                  size="sm"
                  disabled={selectedExcludedTrips.length === 0}
                  onClick={createTripBillFromExcluded}
                  className="text-xs h-8"
                >
                  Create Bill & Settle Selected Trips
                </Button>
              </div>

              {/* Direct Bill Payout Form */}
              <div className="pt-2 border-t">
                <div className="text-xs font-semibold text-muted-foreground mb-1.5">Direct Payout Form</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {selectedDriverId === "all" && (
                    <div>
                      <select
                        className="w-full h-8 rounded border text-xs px-2 bg-background"
                        value={quickDirectDriverId}
                        onChange={(e) => setQuickDirectDriverId(e.target.value)}
                      >
                        <option value="">Select driver</option>
                        {driverSummaries.map((d) => (
                          <option key={d.driverId} value={d.driverId}>{d.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <Input
                      type="number"
                      min={0}
                      placeholder="Amount ₹"
                      className="h-8 text-xs"
                      value={quickDirectAmount}
                      onChange={(e) => setQuickDirectAmount(e.target.value)}
                    />
                  </div>
                  <div>
                    <Input
                      placeholder="Note (e.g. Incentive / Day bata)"
                      className="h-8 text-xs"
                      value={quickDirectNote}
                      onChange={(e) => setQuickDirectNote(e.target.value)}
                    />
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full mt-2 h-8 text-xs"
                  onClick={handleQuickDirectBill}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Create Direct Driver Payout Bill
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 4. DRIVER BATA BILLS HISTORY */}
      <section className="space-y-3 border-t pt-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold">Driver Bata Payout Bills</h3>
            <p className="text-xs text-muted-foreground">Historical payment vouchers generated for drivers</p>
          </div>
          <div className="text-xs font-semibold text-muted-foreground">
            {allBills.length} total bills generated
          </div>
        </div>

        <div className="overflow-x-auto rounded-md border bg-card">
          <Table>
            <TableHeader className="bg-muted/30">
              <TableRow>
                <TableHead className="text-xs font-semibold">Bill Code</TableHead>
                <TableHead className="text-xs font-semibold">Driver</TableHead>
                <TableHead className="text-xs font-semibold">Date</TableHead>
                <TableHead className="text-xs font-semibold">Details</TableHead>
                <TableHead className="text-xs font-semibold">Trips</TableHead>
                <TableHead className="text-xs font-semibold text-right">Amount</TableHead>
                <TableHead className="text-xs font-semibold">Status</TableHead>
                <TableHead className="text-xs font-semibold text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {allBills
                .filter((b) => selectedDriverId === "all" || b.driver_id === selectedDriverId)
                .map((bill) => (
                  <TableRow key={bill.id} className="text-xs">
                    <TableCell className="font-bold text-primary">{bill.bill_code}</TableCell>
                    <TableCell className="font-medium">{bill.driver_name}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{fmtDT(bill.created_at)}</TableCell>
                    <TableCell className="max-w-[180px] truncate">{bill.note || "Driver bata payout"}</TableCell>
                    <TableCell>
                      {bill.trip_ids && bill.trip_ids.length > 0 ? (
                        <span className="inline-block rounded-full border border-border bg-white px-2 py-0.5 text-[10px] font-semibold text-foreground shadow-xs">
                          {bill.trip_ids.length} trips
                        </span>
                      ) : (
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px]">Direct</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-bold text-xs">{inr(Number(bill.amount))}</TableCell>
                    <TableCell>
                      <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${bill.status === "paid" ? "bg-success/15 text-success" : "bg-accent text-accent-foreground"}`}>
                        {bill.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs px-2"
                          onClick={() => shareBill(bill)}
                        >
                          <MessageCircle className="mr-1 h-3.5 w-3.5 text-success" /> Share
                        </Button>
                        {bill.status === "pending" ? (
                          <Button
                            size="sm"
                            className="h-7 text-xs px-2"
                            onClick={() => markBillPaid(bill.id)}
                          >
                            Mark paid
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-7 text-xs px-2"
                            onClick={() => shareBill(bill, true)}
                          >
                            Receipt
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              {allBills.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="py-8 text-center text-xs text-muted-foreground">
                    No driver bata payout bills recorded yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}

function Charges() {
  const qc = useQueryClient();
  const s = useQuery({
    queryKey: ["settings"],
    queryFn: async () => (await supabase.from("settings").select("*").eq("id", 1).single()).data,
  });
  const items = useQuery({
    queryKey: ["charge-items"],
    queryFn: async () => (await supabase.from("charge_items").select("*").order("created_at")).data ?? [],
  });

  const [tripTypes, setTripTypes] = useState<TripTypeConfig[]>(DEFAULT_TRIP_TYPES);
  const [paymentLink, setPaymentLink] = useState("");
  const [qrImage, setQrImage] = useState("");
  const [busy, setBusy] = useState(false);
  const [n, setN] = useState({ name: "", amount: "" });

  // Dialog state for add / edit trip type
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [tripChargeDraft, setTripChargeDraft] = useState({ name: "", amount: "" });
  const [formDraft, setFormDraft] = useState<TripTypeConfig>({
    id: "",
    name: "",
    rate_per_km: 14,
    minimum_km: 0,
    minimum_fare: 0,
    up_down: false,
    driver_bata_enabled: true,
    driver_bata_mode: "fixed",
    driver_bata_value: 300,
    driver_bata_included: true,
    additional_charges: [],
  });

  useEffect(() => {
    if (s.data) {
      setTripTypes(parseTripTypes(s.data.trip_type_configs));
      setPaymentLink(s.data.default_payment_link || "");
      setQrImage(getStoredQr(s.data as Record<string, unknown>));
    }
  }, [s.data]);

  async function saveAllSettings(updatedTypes: TripTypeConfig[], updatedLink = paymentLink, updatedQr = qrImage) {
    setBusy(true);
    const primary = updatedTypes[0] || DEFAULT_TRIP_TYPES[0]!;

    // Embed QR in the first trip type config for reliable JSONB persistence across all clients
    const configsWithQr = updatedTypes.map((t, idx) => ({
      ...t,
      ...(idx === 0 ? { qr_code_image: updatedQr } : {}),
    }));

    const payload = {
      rate_per_km: primary.rate_per_km,
      minimum_km: primary.minimum_km,
      minimum_fare: primary.minimum_fare,
      driver_bata: primary.driver_bata_enabled ? primary.driver_bata_value : 0,
      up_down: primary.up_down,
      include_driver_bata_in_invoice: primary.driver_bata_included,
      default_payment_link: updatedLink,
      trip_type_configs: configsWithQr as any,
      updated_at: new Date().toISOString(),
    };

    setStoredQr(updatedQr);

    // Try updating with payment_qr_image if column exists
    let { error } = await supabase.from("settings").update({ ...payload, payment_qr_image: updatedQr } as any).eq("id", 1);
    if (error) {
      // Retry without payment_qr_image in case column is not yet added in database
      const res = await supabase.from("settings").update(payload).eq("id", 1);
      error = res.error;
    }

    setBusy(false);
    if (error) {
      toast.error(error.message);
      return false;
    }
    toast.success("Charges & Payment settings saved");
    qc.invalidateQueries({ queryKey: ["settings"] });
    return true;
  }

  function openAddModal() {
    setEditingIndex(null);
    setTripChargeDraft({ name: "", amount: "" });
    setFormDraft({
      id: `type_${Date.now()}`,
      name: "",
      rate_per_km: 14,
      minimum_km: 0,
      minimum_fare: 0,
      up_down: false,
      driver_bata_enabled: true,
      driver_bata_mode: "fixed",
      driver_bata_value: 300,
      driver_bata_included: true,
      additional_charges: [
        { id: `c_${Date.now()}_1`, name: "Toll / Parking (avg)", amount: 100, active: true },
        { id: `c_${Date.now()}_2`, name: "Night charge", amount: 0, active: false },
      ],
    });
    setDialogOpen(true);
  }

  function openEditModal(index: number) {
    const existing = tripTypes[index];
    if (!existing) return;
    setEditingIndex(index);
    setTripChargeDraft({ name: "", amount: "" });
    setFormDraft({
      ...existing,
      additional_charges: existing.additional_charges
        ? existing.additional_charges.map((c) => ({ ...c }))
        : getDefaultChargesForType(existing.name),
    });
    setDialogOpen(true);
  }

  async function handleSaveTripType() {
    if (!formDraft.name.trim()) {
      toast.error("Please enter a trip type name");
      return;
    }
    if ((formDraft.minimum_km > 0) !== (formDraft.minimum_fare > 0)) {
      toast.error("Enter both minimum distance and fixed fare, or set both to 0");
      return;
    }

    let updated: TripTypeConfig[];
    if (editingIndex !== null) {
      updated = tripTypes.map((t, idx) => (idx === editingIndex ? { ...formDraft, name: formDraft.name.trim() } : t));
    } else {
      updated = [...tripTypes, { ...formDraft, name: formDraft.name.trim(), id: `type_${Date.now()}` }];
    }

    setTripTypes(updated);
    setDialogOpen(false);
    await saveAllSettings(updated);
  }

  async function handleDeleteTripType(index: number) {
    if (tripTypes.length <= 1) {
      toast.error("At least one trip type must be configured");
      return;
    }
    const name = tripTypes[index]?.name ?? "this";
    if (!window.confirm(`Delete "${name}" trip type?`)) return;
    const updated = tripTypes.filter((_, idx) => idx !== index);
    setTripTypes(updated);
    await saveAllSettings(updated);
  }

  async function handleQrUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImage(file);
      setQrImage(dataUrl);
      await saveAllSettings(tripTypes, paymentLink, dataUrl);
      toast.success("QR code uploaded & saved");
    } catch {
      toast.error("Failed to process QR image");
    }
  }

  async function handleRemoveQr() {
    setQrImage("");
    await saveAllSettings(tripTypes, paymentLink, "");
    toast.info("QR code removed");
  }

  async function addItem() {
    if (!n.name) return;
    const { error } = await supabase.from("charge_items").insert({ name: n.name, amount: Number(n.amount) || 0 });
    if (error) { toast.error(error.message); return; }
    setN({ name: "", amount: "" }); qc.invalidateQueries({ queryKey: ["charge-items"] });
  }

  async function updItem(id: string, patch: { active?: boolean; amount?: number }) {
    await supabase.from("charge_items").update(patch).eq("id", id); qc.invalidateQueries({ queryKey: ["charge-items"] });
  }

  async function delItem(id: string) { await supabase.from("charge_items").delete().eq("id", id); qc.invalidateQueries({ queryKey: ["charge-items"] }); }

  return (
    <div className="space-y-6 pt-4">
      {/* 1. Trip Types Section */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle className="text-3xl font-normal">Trip Types & Rates</CardTitle>
            <CardDescription>
              Configure rates, minimum fares, and driver bata for each trip type (Outstation, Local, Day Rent, etc.)
            </CardDescription>
          </div>
          <Button onClick={openAddModal} className="gap-1">
            <Plus className="h-4 w-4" /> Add trip type
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tripTypes.map((tt, idx) => (
              <div key={tt.id || idx} className="flex flex-col justify-between rounded-xl border bg-card p-4 shadow-sm hover:border-primary/50 transition-colors">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2 border-b pb-2">
                    <div>
                      <h4 className="font-semibold text-lg text-foreground">{tt.name}</h4>
                      <span className="text-xs font-mono text-muted-foreground">{tt.up_down ? "Up & down (2× km)" : "One-way distance"}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground" onClick={() => openEditModal(idx)} title="Edit trip type">
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive/70 hover:text-destructive" onClick={() => handleDeleteTripType(idx)} title="Delete trip type">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Rate per km:</span>
                      <span className="font-semibold font-mono">{inr(tt.rate_per_km)}/km</span>
                    </div>

                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Minimum fare:</span>
                      <span className="font-mono text-xs">
                        {tt.minimum_km > 0 ? `${tt.minimum_km} km for ${inr(tt.minimum_fare)}` : "None (pure km)"}
                      </span>
                    </div>

                    <div className="flex justify-between items-center border-t pt-2">
                      <span className="text-muted-foreground">Driver Bata:</span>
                      <span className="font-mono font-medium">
                        {tt.driver_bata_enabled ? inr(tt.driver_bata_value) : "Disabled (₹0)"}
                      </span>
                    </div>

                    <div className="text-xs text-muted-foreground bg-muted/40 p-2 rounded">
                      {tt.driver_bata_enabled ? (
                        tt.driver_bata_included ? (
                          <span className="text-primary font-medium">✓ Mentioned separately on customer bill</span>
                        ) : (
                          <span>ⓘ Included in KM charge (not charged extra to customer)</span>
                        )
                      ) : (
                        <span>No driver bata for this trip type</span>
                      )}
                    </div>

                    {/* Additional charges preview for this trip type */}
                    <div className="space-y-1 border-t pt-2">
                      <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        Additional charges ({tt.additional_charges?.length || 0}):
                      </span>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {tt.additional_charges && tt.additional_charges.length > 0 ? (
                          tt.additional_charges.map((c, i) => (
                            <span
                              key={c.id || i}
                              className={`text-[11px] px-1.5 py-0.5 rounded border ${c.active
                                ? "bg-muted font-medium text-foreground border-border"
                                : "bg-muted/30 text-muted-foreground line-through border-transparent"
                                }`}
                            >
                              {c.name}: {inr(c.amount)}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-muted-foreground italic">No additional charges</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-2 border-t flex justify-end">
                  <Button variant="outline" size="sm" onClick={() => openEditModal(idx)} className="w-full text-xs gap-1">
                    <Pencil className="h-3.5 w-3.5" /> Edit details
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 2. Common Payment Link & GPay QR Upload Card */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl font-normal flex items-center gap-2">
              <QrCode className="h-6 w-6 text-primary" /> Common Payment Link & GPay QR
            </CardTitle>
            <CardDescription>
              Fix one common UPI/payment link and QR code image for all trips. Displayed on driver bills and WhatsApp messages.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="payment-link-input">Common payment link (UPI / Gateway URL)</Label>
              <Input
                id="payment-link-input"
                placeholder="upi://pay?pa=ramantravels@oksbi&pn=Raman%20Travels or https://rzp.io/l/..."
                value={paymentLink}
                onChange={(e) => setPaymentLink(e.target.value)}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Supports UPI payment links (GPay, PhonePe, Paytm) or payment gateway URLs (Razorpay, Cashfree).
              </p>
            </div>

            <div className="space-y-2 border-t pt-3">
              <Label>GPay / UPI QR Code image</Label>
              <div className="flex flex-wrap items-center gap-4">
                {qrImage ? (
                  <div className="relative rounded-lg border-2 border-primary/40 bg-white p-2 shadow-sm text-center">
                    <img src={qrImage} alt="Uploaded QR Code" className="h-28 w-28 object-contain rounded" />
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      className="mt-2 w-full text-xs h-7"
                      onClick={handleRemoveQr}
                    >
                      <Trash2 className="mr-1 h-3 w-3" /> Remove QR
                    </Button>
                  </div>
                ) : (
                  <div className="flex h-28 w-28 flex-col items-center justify-center rounded-lg border-2 border-dashed border-muted-foreground/30 bg-muted/20 text-muted-foreground text-center p-2 text-xs">
                    <ImageIcon className="h-6 w-6 mb-1 opacity-50" />
                    No QR uploaded
                  </div>
                )}

                <div className="space-y-2 flex-1 min-w-[200px]">
                  <Label
                    htmlFor="qr-file-upload"
                    className="inline-flex items-center gap-1.5 cursor-pointer rounded-md bg-secondary px-3 py-2 text-sm font-medium hover:bg-secondary/80 transition-colors"
                  >
                    <Upload className="h-4 w-4" /> Upload GPay / PhonePe QR
                  </Label>
                  <input
                    id="qr-file-upload"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleQrUpload}
                  />
                  <p className="text-xs text-muted-foreground">
                    Upload your UPI QR screenshot or photo. It will automatically be embedded on all invoices & driver bills!
                  </p>
                </div>
              </div>
            </div>

            <Button onClick={() => saveAllSettings(tripTypes, paymentLink, qrImage)} disabled={busy} className="w-full">
              <Save className="mr-1 h-4 w-4" /> Save payment settings
            </Button>
          </CardContent>
        </Card>

        {/* 3. Additional Charge Items Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl font-normal">Additional charge items</CardTitle>
            <CardDescription>
              Tolls, parking, or night charges available for drivers to toggle when closing a trip invoice.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {items.data?.map((i) => (
              <div key={i.id} className="flex items-center gap-2 rounded-md border p-2">
                <Switch checked={i.active} onCheckedChange={(v) => updItem(i.id, { active: v })} />
                <span className="flex-1 text-sm font-medium">{i.name}</span>
                <Input
                  className="w-24 text-right"
                  type="number"
                  defaultValue={String(i.amount)}
                  onBlur={(e) => updItem(i.id, { amount: Number(e.target.value) })}
                />
                <Button variant="ghost" size="icon" onClick={() => delItem(i.id)} className="text-destructive/70 hover:text-destructive">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <div className="flex gap-2 pt-2">
              <Input placeholder="Name (e.g. Hill charge)" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} />
              <Input className="w-24" type="number" placeholder="₹" value={n.amount} onChange={(e) => setN({ ...n, amount: e.target.value })} />
              <Button onClick={addItem}><Plus className="h-4 w-4" /></Button>
            </div>
            <p className="text-xs text-muted-foreground">Active items with an amount are pre-selected on each invoice; drivers can untick or adjust.</p>
          </CardContent>
        </Card>
      </div>

      {/* Add / Edit Trip Type Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingIndex !== null ? `Edit: ${formDraft.name}` : "Add New Trip Type"}</DialogTitle>
            <DialogDescription>
              Set pricing rules, minimum distance, and driver bata policy for this trip type.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label>Trip Type Name</Label>
              <Input
                placeholder="e.g. Outstation trip, Local trip, Day rent"
                value={formDraft.name}
                onChange={(e) => setFormDraft({ ...formDraft, name: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Rate per km (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.5"
                  value={formDraft.rate_per_km}
                  onChange={(e) => setFormDraft({ ...formDraft, rate_per_km: Number(e.target.value) })}
                />
              </div>

              <div>
                <Label>Return trip (Up & Down)</Label>
                <div className="flex items-center gap-2 pt-2">
                  <Switch
                    checked={formDraft.up_down}
                    onCheckedChange={(v) => setFormDraft({ ...formDraft, up_down: v })}
                  />
                  <span className="text-xs text-muted-foreground">{formDraft.up_down ? "2× km by default" : "One-way by default"}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/20 p-3">
              <div>
                <Label>Minimum distance (km)</Label>
                <Input
                  type="number"
                  min={0}
                  value={formDraft.minimum_km}
                  onChange={(e) => setFormDraft({ ...formDraft, minimum_km: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label>Fixed fare for min km (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  value={formDraft.minimum_fare}
                  onChange={(e) => setFormDraft({ ...formDraft, minimum_fare: Number(e.target.value) })}
                />
              </div>
              <p className="text-xs text-muted-foreground col-span-2">
                {formDraft.minimum_km > 0 && formDraft.minimum_fare > 0
                  ? `First ${formDraft.minimum_km} km fixed at ${inr(formDraft.minimum_fare)}, then ₹${formDraft.rate_per_km}/km beyond.`
                  : "Leave both as 0 for standard per-km billing with no minimum threshold."}
              </p>
            </div>

            {/* Driver Bata Controls */}
            <div className="rounded-lg border bg-muted/20 p-3 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-base font-medium">Driver Bata</Label>
                  <p className="text-xs text-muted-foreground">Enable or disable driver bata for this trip type</p>
                </div>
                <Switch
                  checked={formDraft.driver_bata_enabled}
                  onCheckedChange={(v) => setFormDraft({ ...formDraft, driver_bata_enabled: v })}
                />
              </div>

              {formDraft.driver_bata_enabled && (
                <div className="space-y-3 pt-2 border-t">
                  <div>
                    <Label>Driver Bata Amount (₹ per trip)</Label>
                    <Input
                      type="number"
                      min={0}
                      value={formDraft.driver_bata_value}
                      onChange={(e) => setFormDraft({ ...formDraft, driver_bata_value: Number(e.target.value) })}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded bg-card p-2 border">
                    <div>
                      <Label className="text-sm font-medium">Mention separately on customer bill</Label>
                      <p className="text-xs text-muted-foreground">
                        {formDraft.driver_bata_included
                          ? "ON: Driver Bata is itemized separately and added to the customer's total."
                          : "OFF: Driver Bata is already included inside the KM charge (not charged extra)."}
                      </p>
                    </div>
                    <Switch
                      checked={formDraft.driver_bata_included}
                      onCheckedChange={(v) => setFormDraft({ ...formDraft, driver_bata_included: v })}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Additional Charges Config for this Trip Type */}
            <div className="rounded-lg border bg-muted/20 p-3 space-y-3">
              <div>
                <Label className="text-base font-medium">Additional Charges for {formDraft.name || "this trip"}</Label>
                <p className="text-xs text-muted-foreground">
                  Preset charges specific to this trip type (Tolls, Parking, Permits, Night charges, etc.)
                </p>
              </div>

              <div className="space-y-2">
                {(formDraft.additional_charges || []).map((charge, cIdx) => (
                  <div key={charge.id || cIdx} className="flex items-center gap-2 rounded border bg-card p-2 text-sm">
                    <Switch
                      checked={charge.active}
                      onCheckedChange={(val) => {
                        const updated = (formDraft.additional_charges || []).map((item, idx) => idx === cIdx ? { ...item, active: val } : item);
                        setFormDraft({ ...formDraft, additional_charges: updated });
                      }}
                    />
                    <Input
                      className="flex-1 h-8 text-xs"
                      placeholder="Charge name"
                      value={charge.name}
                      onChange={(e) => {
                        const updated = (formDraft.additional_charges || []).map((item, idx) => idx === cIdx ? { ...item, name: e.target.value } : item);
                        setFormDraft({ ...formDraft, additional_charges: updated });
                      }}
                    />
                    <div className="flex items-center gap-1 w-24">
                      <span className="text-xs text-muted-foreground">₹</span>
                      <Input
                        type="number"
                        min={0}
                        className="h-8 text-xs text-right"
                        value={charge.amount}
                        onChange={(e) => {
                          const updated = (formDraft.additional_charges || []).map((item, idx) => idx === cIdx ? { ...item, amount: Number(e.target.value) } : item);
                          setFormDraft({ ...formDraft, additional_charges: updated });
                        }}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive/70 hover:text-destructive"
                      onClick={() => {
                        const updated = formDraft.additional_charges.filter((_, idx) => idx !== cIdx);
                        setFormDraft({ ...formDraft, additional_charges: updated });
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}

                {/* Add option as existing inside each trip type */}
                <div className="flex gap-2 pt-2 border-t">
                  <Input
                    className="flex-1 h-8 text-xs"
                    placeholder="Add charge (e.g. Permit, Hill charge)"
                    value={tripChargeDraft.name}
                    onChange={(e) => setTripChargeDraft({ ...tripChargeDraft, name: e.target.value })}
                  />
                  <Input
                    type="number"
                    min={0}
                    className="w-24 h-8 text-xs text-right"
                    placeholder="₹"
                    value={tripChargeDraft.amount}
                    onChange={(e) => setTripChargeDraft({ ...tripChargeDraft, amount: e.target.value })}
                  />
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 px-2 text-xs"
                    onClick={() => {
                      if (!tripChargeDraft.name.trim()) return;
                      const newCharge: TripChargeItem = {
                        id: `c_${Date.now()}`,
                        name: tripChargeDraft.name.trim(),
                        amount: Number(tripChargeDraft.amount) || 0,
                        active: true,
                      };
                      setFormDraft({
                        ...formDraft,
                        additional_charges: [...(formDraft.additional_charges || []), newCharge],
                      });
                      setTripChargeDraft({ name: "", amount: "" });
                    }}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" /> Add
                  </Button>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveTripType} disabled={busy}>
              {editingIndex !== null ? "Save changes" : "Add trip type"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CabTypes() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["cab-types"],
    queryFn: async () => {
      const { data, error } = await supabase.from("cab_types").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const [draft, setDraft] = useState({ name: "", model: "", seats: "4", ac: true, features: "", cost: "0" });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState({ name: "", model: "", seats: "4", ac: true, features: "", cost: "0" });

  async function update(id: string, patch: { name?: string; model?: string; seats?: number; ac?: boolean; features?: string; cost?: number; active?: boolean }): Promise<boolean> {
    const { error } = await supabase.from("cab_types").update(patch).eq("id", id);
    if (error) { toast.error(error.message); return false; }
    qc.invalidateQueries({ queryKey: ["cab-types"] });
    return true;
  }

  async function addCab(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim()) return;
    const { error } = await supabase.from("cab_types").insert({
      name: draft.name.trim(), model: draft.model.trim(), seats: Math.max(1, Number(draft.seats) || 1), ac: draft.ac, features: draft.features.trim(), cost: Math.max(0, Number(draft.cost) || 0),
    });
    if (error) { toast.error(error.message); return; }
    setDraft({ name: "", model: "", seats: "4", ac: true, features: "", cost: "0" });
    toast.success("Cab type added");
    qc.invalidateQueries({ queryKey: ["cab-types"] });
  }

  async function removeCab(id: string) {
    const { error } = await supabase.from("cab_types").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Cab type removed");
    qc.invalidateQueries({ queryKey: ["cab-types"] });
  }

  return (
    <div className="space-y-4 pt-4">
      <Card>
        <CardHeader><CardTitle className="text-3xl font-normal">Cab types</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {q.data?.map((cab) => (
            <div key={cab.id} className="space-y-3 rounded-md border p-3">
              {editingId === cab.id ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div><Label htmlFor={`cab-name-${cab.id}`}>Cab name</Label><Input id={`cab-name-${cab.id}`} value={editDraft.name} onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })} /></div>
                  <div><Label htmlFor={`cab-model-${cab.id}`}>Model</Label><Input id={`cab-model-${cab.id}`} value={editDraft.model} onChange={(e) => setEditDraft({ ...editDraft, model: e.target.value })} /></div>
                  <div><Label htmlFor={`cab-seats-${cab.id}`}>Seats</Label><Input id={`cab-seats-${cab.id}`} type="number" min={1} value={editDraft.seats} onChange={(e) => setEditDraft({ ...editDraft, seats: e.target.value })} /></div>
                  <div><Label htmlFor={`cab-cost-${cab.id}`}>Fixed cab price (₹)</Label><Input id={`cab-cost-${cab.id}`} type="number" min={0} step="0.01" value={editDraft.cost} onChange={(e) => setEditDraft({ ...editDraft, cost: e.target.value })} /></div>
                  <div className="flex items-center gap-2 pt-6"><Switch checked={editDraft.ac} onCheckedChange={(ac) => setEditDraft({ ...editDraft, ac })} /><span className="text-sm">{editDraft.ac ? "AC" : "Non-AC"}</span></div>
                  <div><Label htmlFor={`cab-features-${cab.id}`}>Features</Label><Input id={`cab-features-${cab.id}`} value={editDraft.features} placeholder="Luggage space, child seat" onChange={(e) => setEditDraft({ ...editDraft, features: e.target.value })} /></div>
                  <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-3">
                    <Button type="button" size="sm" onClick={async () => {
                      if (!editDraft.name.trim()) { toast.error("Enter a cab name"); return; }
                      if (await update(cab.id, { name: editDraft.name.trim(), model: editDraft.model.trim(), seats: Math.max(1, Number(editDraft.seats) || 1), ac: editDraft.ac, features: editDraft.features.trim(), cost: Math.max(0, Number(editDraft.cost) || 0) })) {
                        toast.success("Cab details saved");
                        setEditingId(null);
                      }
                    }}><Save className="h-4 w-4" />Save changes</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setEditingId(null)}>Cancel edit</Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{cab.name}{cab.model ? ` · ${cab.model}` : ""}</div>
                    <div className="text-sm text-muted-foreground">{cab.seats} seater · {cab.ac ? "AC" : "Non-AC"} · {cab.features || "No extra features"}</div>
                    <div className="mt-1 font-semibold">Fixed price: {inr(Number(cab.cost))}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch checked={cab.active} onCheckedChange={(active) => update(cab.id, { active })} aria-label={`Make ${cab.name} ${cab.active ? "unavailable" : "available"}`} />
                    <Button type="button" variant="outline" size="sm" onClick={() => {
                      setEditDraft({ name: cab.name, model: cab.model, seats: String(cab.seats), ac: cab.ac, features: cab.features, cost: String(cab.cost) });
                      setEditingId(cab.id);
                    }}><Pencil className="h-4 w-4" />Edit</Button>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Delete ${cab.name}`} onClick={() => removeCab(cab.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              )}
            </div>
          ))}
          {q.data?.length === 0 && <p className="text-sm text-muted-foreground">No cab types added yet.</p>}
          <form onSubmit={addCab} className="grid gap-3 border-t pt-4 sm:grid-cols-2 lg:grid-cols-3">
            <div><Label htmlFor="new-cab-name">Cab name</Label><Input id="new-cab-name" placeholder="e.g. Sedan" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} required /></div>
            <div><Label htmlFor="new-cab-model">Model</Label><Input id="new-cab-model" placeholder="e.g. Dzire" value={draft.model} onChange={(e) => setDraft({ ...draft, model: e.target.value })} /></div>
            <div><Label htmlFor="new-cab-seats">Seats</Label><Input id="new-cab-seats" type="number" min={1} value={draft.seats} onChange={(e) => setDraft({ ...draft, seats: e.target.value })} /></div>
            <div><Label htmlFor="new-cab-cost">Fixed cab price (₹)</Label><Input id="new-cab-cost" type="number" min={0} step="0.01" value={draft.cost} onChange={(e) => setDraft({ ...draft, cost: e.target.value })} /></div>
            <div className="flex items-center gap-2 pt-6"><Switch checked={draft.ac} onCheckedChange={(ac) => setDraft({ ...draft, ac })} /><span className="text-sm">{draft.ac ? "AC" : "Non-AC"}</span></div>
            <div><Label htmlFor="new-cab-features">Features</Label><Input id="new-cab-features" placeholder="Luggage space, child seat" value={draft.features} onChange={(e) => setDraft({ ...draft, features: e.target.value })} /></div>
            <Button className="sm:col-span-2 lg:col-span-3" type="submit"><Car className="mr-1 h-4 w-4" />Add cab</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
