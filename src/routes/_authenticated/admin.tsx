import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { toast } from "sonner";
import { Check, X, Trash2, Plus, Car, Pencil, Save, BadgeCheck, Clock3, MessageCircle, Upload, QrCode, Image as ImageIcon, Download, Calendar, List, Layers, Filter, Printer, FileDown, Gauge, Camera, ShieldCheck, MapPin, KeyRound, Eye, EyeOff, ZoomIn, ZoomOut, RotateCcw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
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
import { TripTypeConfig, TripChargeItem, CarTypeRate, DEFAULT_TRIP_TYPES, parseTripTypes, getStoredQr, setStoredQr, compressImage, getDefaultChargesForType, getEffectiveTripRates, updateCarRateField } from "@/lib/trip-types";
import { deleteOdometerPhotosFromStorage } from "@/lib/odometer-storage";
import { adminResetDriverPassword } from "@/lib/demo.functions";

async function persistTripTypeConfigs(
  updatedTypes: TripTypeConfig[],
  paymentLink: string,
  qrImage: string
): Promise<{ error: { message: string } | null }> {
  const primary = updatedTypes[0] || DEFAULT_TRIP_TYPES[0]!;
  const configsWithQr = updatedTypes.map((t, idx) => ({
    ...t,
    ...(idx === 0 ? { qr_code_image: qrImage } : {}),
  }));

  const payload = {
    rate_per_km: primary.rate_per_km,
    minimum_km: primary.minimum_km,
    minimum_fare: primary.minimum_fare,
    driver_bata: primary.driver_bata_enabled ? primary.driver_bata_value : 0,
    up_down: primary.up_down,
    include_driver_bata_in_invoice: primary.driver_bata_included,
    default_payment_link: paymentLink,
    trip_type_configs: configsWithQr as any,
    updated_at: new Date().toISOString(),
  };

  setStoredQr(qrImage);

  let { error } = await supabase
    .from("settings")
    .update({ ...payload, payment_qr_image: qrImage } as any)
    .eq("id", 1);
  if (error) {
    const res = await supabase.from("settings").update(payload).eq("id", 1);
    error = res.error;
  }
  return { error };
}

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin Reports & Settings — Raman Cabs" },
      { name: "description", content: "Review travel reports, approve drivers, manage charges, and track driver bata settlements." },
      { property: "og:title", content: "Admin Reports & Settings — Raman Cabs" },
      { property: "og:description", content: "Review travel reports, approve drivers, manage charges, and track driver bata settlements." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ]
  }),
  component: AdminPage,
});

function AdminPage() {
  const { data: me, isLoading } = useMe();
  const [pwOpen, setPwOpen] = useState(false);
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [showAdminNewPw, setShowAdminNewPw] = useState(false);
  const [showAdminConfirmPw, setShowAdminConfirmPw] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);

  if (isLoading) return null;
  if (!me?.isAdmin) return <Navigate to="/driver" />;

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPw.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    if (newPw !== confirmPw) {
      toast.error("Passwords do not match");
      return;
    }
    if (!window.confirm("Confirm: Update your admin login password?")) return;
    setPwBusy(true);
    const { error } = await supabase.auth.updateUser({ password: newPw });
    setPwBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Password updated successfully");
    setNewPw("");
    setConfirmPw("");
    setPwOpen(false);
  }

  return (
    <div className="min-h-screen">
      <AppHeader title="Admin" name={me.profile?.full_name} />
      <main className="mx-auto max-w-6xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-muted-foreground">
            Signed in as <b className="text-foreground">{me.profile?.full_name || me.user.email}</b>
          </div>
          <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={() => setPwOpen(true)}>
            <KeyRound className="h-3.5 w-3.5 text-primary" /> Change Password
          </Button>
        </div>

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

        <Dialog open={pwOpen} onOpenChange={setPwOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Change Admin Password</DialogTitle>
              <DialogDescription className="text-xs">
                Update the password for {me.user.email}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleChangePassword} className="space-y-3 pt-1">
              <div>
                <Label htmlFor="admin-new-pw" className="text-xs">New Password (min 6 characters)</Label>
                <div className="relative mt-1">
                  <Input
                    id="admin-new-pw"
                    type={showAdminNewPw ? "text" : "password"}
                    minLength={6}
                    required
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminNewPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label={showAdminNewPw ? "Hide password" : "Show password"}
                  >
                    {showAdminNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div>
                <Label htmlFor="admin-confirm-pw" className="text-xs">Confirm New Password</Label>
                <div className="relative mt-1">
                  <Input
                    id="admin-confirm-pw"
                    type={showAdminConfirmPw ? "text" : "password"}
                    minLength={6}
                    required
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminConfirmPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label={showAdminConfirmPw ? "Hide password" : "Show password"}
                  >
                    {showAdminConfirmPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <DialogFooter className="gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setPwOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={pwBusy}>
                  {pwBusy ? "Updating…" : "Update Password"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
}

function Reports() {
  const qc = useQueryClient();
  const [driver, setDriver] = useState("all");
  const [viewMode, setViewMode] = useState<"list" | "day" | "trip">("list");
  const [inspectTrip, setInspectTrip] = useState<Tables<"trips"> | null>(null);
  const [zoomPhoto, setZoomPhoto] = useState<{ label: string; src: string; filename: string } | null>(null);
  const [zoomScale, setZoomScale] = useState(1);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  async function downloadOdoPhoto(src: string, filename: string) {
    try {
      const res = await fetch(src);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      window.open(src, "_blank", "noopener,noreferrer");
    }
  }
  const trips = useQuery({
    queryKey: ["all-trips"],
    queryFn: async () => (await supabase.from("trips").select("*").order("created_at", { ascending: false })).data ?? [],
    refetchInterval: 30000,
  });
  const all = trips.data ?? [];
  const drivers = Array.from(new Map(all.map((t) => [t.driver_id, t.driver_name || "Driver"])).entries());
  const list = driver === "all" ? all : all.filter((t) => t.driver_id === driver);
  const ongoingTrips = list.filter((t) => t.status === "ongoing");
  const collected = list.filter((t) => t.status === "paid" || t.status === "closed").reduce((s, t) => s + Number(t.total_amount), 0);
  const pending = list.filter((t) => t.status === "invoiced").reduce((s, t) => s + Number(t.total_amount), 0);
  const km = list.reduce((s, t) => s + Number(t.distance_km), 0);
  const dayGroups = groupTripsByDay(list);

  async function verifyOdometer(trip: Tables<"trips">) {
    if (!window.confirm(`Mark odometer reading verified for ${trip.trip_code} and delete odometer photos from storage?`)) {
      return;
    }
    setVerifyingId(trip.id);
    await deleteOdometerPhotosFromStorage([trip.start_odometer_photo, trip.end_odometer_photo]);
    const { error } = await supabase
      .from("trips")
      .update({
        odometer_verified: true,
        odometer_verified_at: new Date().toISOString(),
        start_odometer_photo: null,
        end_odometer_photo: null,
      })
      .eq("id", trip.id);
    setVerifyingId(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Odometer verified for ${trip.trip_code} & photos deleted from storage`);
    if (inspectTrip?.id === trip.id) setInspectTrip(null);
    qc.invalidateQueries({ queryKey: ["all-trips"] });
    qc.invalidateQueries({ queryKey: ["bata-settlements"] });
  }

  function renderOdoPhotoCell(t: Tables<"trips">) {
    const hasPhotos = Boolean(t.start_odometer_photo || t.end_odometer_photo);
    if (t.odometer_verified) {
      return (
        <div className="space-y-0.5">
          <span className="inline-flex items-center gap-1 rounded bg-success/15 px-1.5 py-0.5 text-[10px] font-semibold text-success">
            <ShieldCheck className="h-3 w-3" /> Verified Odo Reading
          </span>
          <div className="text-[11px] font-mono font-semibold text-foreground whitespace-nowrap">
            {t.start_odometer != null && t.end_odometer != null
              ? `${t.start_odometer} ➔ ${t.end_odometer} (${Number((t.end_odometer - t.start_odometer).toFixed(1))} km)`
              : `${t.distance_km} km`}
          </div>
        </div>
      );
    }
    if (!hasPhotos) {
      return <span className="text-[11px] text-muted-foreground">No images</span>;
    }
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {t.start_odometer_photo && (
          <button
            type="button"
            onClick={() => setInspectTrip(t)}
            title="Click to enlarge Start Odometer photo"
            className="group relative overflow-hidden rounded border border-primary/40 bg-card hover:ring-2 hover:ring-primary/50 transition-all"
          >
            <img src={t.start_odometer_photo} alt="Start odo" className="h-10 w-14 object-cover" />
            <span className="absolute bottom-0 left-0 right-0 bg-black/65 text-[8px] font-semibold text-white text-center leading-tight py-0.5">
              Start
            </span>
          </button>
        )}
        {t.end_odometer_photo && (
          <button
            type="button"
            onClick={() => setInspectTrip(t)}
            title="Click to enlarge End Odometer photo"
            className="group relative overflow-hidden rounded border border-primary/40 bg-card hover:ring-2 hover:ring-primary/50 transition-all"
          >
            <img src={t.end_odometer_photo} alt="End odo" className="h-10 w-14 object-cover" />
            <span className="absolute bottom-0 left-0 right-0 bg-black/65 text-[8px] font-semibold text-white text-center leading-tight py-0.5">
              End
            </span>
          </button>
        )}
        <label className="inline-flex items-center gap-1 cursor-pointer rounded border border-border bg-muted/40 px-1.5 py-1 text-[10px] font-semibold text-foreground hover:bg-muted">
          <Checkbox
            checked={false}
            disabled={verifyingId === t.id}
            onCheckedChange={(checked) => {
              if (checked) verifyOdometer(t);
            }}
          />
          <span>{verifyingId === t.id ? "Deleting…" : "Verified"}</span>
        </label>
      </div>
    );
  }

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

      {/* Live Ongoing Drivers Monitor */}
      {ongoingTrips.length > 0 && (
        <Card className="border-2 border-primary/40 bg-primary/5 shadow-sm">
          <CardHeader className="py-3 pb-2">
            <CardTitle className="text-sm font-bold flex items-center gap-2 text-primary">
              <span className="h-2.5 w-2.5 rounded-full bg-success animate-pulse" />
              <span>Live Ongoing Trips ({ongoingTrips.length}) — Driver Location Monitor</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="pb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {ongoingTrips.map((t) => {
              const lat = t.end_lat ?? t.start_lat;
              const lng = t.end_lng ?? t.start_lng;
              const latestLoc = t.end_address || t.start_address || "Waiting for GPS...";
              return (
                <div key={t.id} className="rounded-lg border bg-card p-2.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-primary font-mono">{t.trip_code}</span>
                    <span className="font-semibold">{t.driver_name || "Driver"}</span>
                  </div>
                  <div className="text-[11px] text-muted-foreground truncate" title={latestLoc}>
                    <MapPin className="inline h-3 w-3 text-success mr-1" />
                    <b>Latest:</b> {latestLoc}
                  </div>
                  {lat != null && lng != null && (
                    <a
                      href={`https://www.google.com/maps?q=${lat},${lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary underline"
                    >
                      Track on Google Maps
                    </a>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Mode 1: Whole List (Table) */}
      {viewMode === "list" && (
        <Card><CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader><TableRow>
              <TableHead>Trip</TableHead><TableHead>Driver</TableHead><TableHead>Customer</TableHead><TableHead>Start</TableHead><TableHead>End</TableHead>
              <TableHead>Duration</TableHead><TableHead>Km & Odo</TableHead><TableHead>Route</TableHead><TableHead>Amount</TableHead><TableHead>Status</TableHead><TableHead>Odo Images</TableHead>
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
                  <TableCell className="max-w-56 text-xs" title={`${t.start_address || "—"} → ${t.end_address || "…"}`}>
                    <div className="truncate">{(t.start_address || "—").split(",")[0]} → {(t.end_address || "…").split(",")[0] || "…"}</div>
                    {t.status === "ongoing" && (t.end_lat ?? t.start_lat) != null && (
                      <a
                        href={`https://www.google.com/maps?q=${t.end_lat ?? t.start_lat},${t.end_lng ?? t.start_lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-success underline mt-0.5"
                      >
                        <MapPin className="h-3 w-3" /> Live Location
                      </a>
                    )}
                  </TableCell>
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
                  <TableCell>{renderOdoPhotoCell(t)}</TableCell>
                </TableRow>
              ))}
              {list.length === 0 && <TableRow><TableCell colSpan={11} className="py-8 text-center text-muted-foreground">No trips yet.</TableCell></TableRow>}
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
                    <TableHead>Km & Odo</TableHead><TableHead>Route</TableHead><TableHead>Amount</TableHead><TableHead>Status</TableHead><TableHead>Odo Images</TableHead>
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
                        <TableCell className="max-w-44 text-xs">
                          <div className="truncate">{(t.start_address || "—").split(",")[0]} ➔ {(t.end_address || "…").split(",")[0] || "…"}</div>
                          {t.status === "ongoing" && (t.end_lat ?? t.start_lat) != null && (
                            <a
                              href={`https://www.google.com/maps?q=${t.end_lat ?? t.start_lat},${t.end_lng ?? t.start_lng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-success underline mt-0.5"
                            >
                              <MapPin className="h-3 w-3" /> Live Location
                            </a>
                          )}
                        </TableCell>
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
                        <TableCell>{renderOdoPhotoCell(t)}</TableCell>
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
                  <div className="col-span-2">{renderOdoPhotoCell(t)}</div>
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

      {/* Admin-Only Odometer Photo Verification Dialog */}
      <Dialog open={!!inspectTrip} onOpenChange={(open) => { if (!open) setInspectTrip(null); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Camera className="h-5 w-5 text-primary" />
              Odometer Photo Verification — {inspectTrip?.trip_code}
            </DialogTitle>
            <DialogDescription>
              Driver: <b>{inspectTrip?.driver_name || "Driver"}</b> · Customer: <b>{inspectTrip?.customer_name}</b> · Distance: <b>{inspectTrip?.distance_km} km</b>.
              Tick Verified once checked to permanently delete the photos and save storage space.
            </DialogDescription>
          </DialogHeader>

          {inspectTrip && (
            <div className="grid gap-4 sm:grid-cols-2 py-2">
              <div className="rounded-lg border p-3 space-y-2 bg-muted/20">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">Start Odometer</span>
                  <span className="font-mono font-bold text-primary">
                    {inspectTrip.start_odometer != null ? `${inspectTrip.start_odometer} km` : "Not entered"}
                  </span>
                </div>
                {inspectTrip.start_odometer_photo ? (
                  <div className="space-y-2">
                    <img
                      src={inspectTrip.start_odometer_photo}
                      alt="Start odometer photo"
                      onClick={() => {
                        setZoomScale(1.5);
                        setZoomPhoto({
                          label: `${inspectTrip.trip_code} — Start Odometer`,
                          src: inspectTrip.start_odometer_photo!,
                          filename: `${inspectTrip.trip_code}-start-odometer.jpg`,
                        });
                      }}
                      className="w-full max-h-64 object-contain rounded border bg-black/5 cursor-zoom-in"
                      title="Click to zoom"
                    />
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs flex-1 gap-1"
                        onClick={() => {
                          setZoomScale(1.5);
                          setZoomPhoto({
                            label: `${inspectTrip.trip_code} — Start Odometer`,
                            src: inspectTrip.start_odometer_photo!,
                            filename: `${inspectTrip.trip_code}-start-odometer.jpg`,
                          });
                        }}
                      >
                        <ZoomIn className="h-3.5 w-3.5" /> Zoom
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs flex-1 gap-1"
                        onClick={() => downloadOdoPhoto(inspectTrip.start_odometer_photo!, `${inspectTrip.trip_code}-start-odometer.jpg`)}
                      >
                        <Download className="h-3.5 w-3.5" /> Download
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="h-40 flex items-center justify-center rounded border border-dashed text-xs text-muted-foreground">
                    No start photo uploaded
                  </div>
                )}
              </div>

              <div className="rounded-lg border p-3 space-y-2 bg-muted/20">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">End Odometer</span>
                  <span className="font-mono font-bold text-primary">
                    {inspectTrip.end_odometer != null ? `${inspectTrip.end_odometer} km` : "Not entered"}
                  </span>
                </div>
                {inspectTrip.end_odometer_photo ? (
                  <div className="space-y-2">
                    <img
                      src={inspectTrip.end_odometer_photo}
                      alt="End odometer photo"
                      onClick={() => {
                        setZoomScale(1.5);
                        setZoomPhoto({
                          label: `${inspectTrip.trip_code} — End Odometer`,
                          src: inspectTrip.end_odometer_photo!,
                          filename: `${inspectTrip.trip_code}-end-odometer.jpg`,
                        });
                      }}
                      className="w-full max-h-64 object-contain rounded border bg-black/5 cursor-zoom-in"
                      title="Click to zoom"
                    />
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs flex-1 gap-1"
                        onClick={() => {
                          setZoomScale(1.5);
                          setZoomPhoto({
                            label: `${inspectTrip.trip_code} — End Odometer`,
                            src: inspectTrip.end_odometer_photo!,
                            filename: `${inspectTrip.trip_code}-end-odometer.jpg`,
                          });
                        }}
                      >
                        <ZoomIn className="h-3.5 w-3.5" /> Zoom
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs flex-1 gap-1"
                        onClick={() => downloadOdoPhoto(inspectTrip.end_odometer_photo!, `${inspectTrip.trip_code}-end-odometer.jpg`)}
                      >
                        <Download className="h-3.5 w-3.5" /> Download
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="h-40 flex items-center justify-center rounded border border-dashed text-xs text-muted-foreground">
                    No end photo uploaded
                  </div>
                )}
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setInspectTrip(null)}>Close</Button>
            {inspectTrip && !inspectTrip.odometer_verified && (
              <Button
                onClick={() => verifyOdometer(inspectTrip)}
                disabled={verifyingId === inspectTrip.id}
                className="gap-1.5"
              >
                <ShieldCheck className="h-4 w-4" />
                {verifyingId === inspectTrip.id ? "Verifying…" : "Mark Verified & Delete Photos"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Fullscreen Zoom & Download Lightbox for Odometer Photo */}
      <Dialog open={!!zoomPhoto} onOpenChange={(open) => { if (!open) setZoomPhoto(null); }}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center justify-between gap-2 pr-6 text-base">
              <span>{zoomPhoto?.label}</span>
              <div className="flex items-center gap-1.5">
                <Button type="button" size="sm" variant="outline" className="h-7 px-2" onClick={() => setZoomScale((s) => Math.max(0.5, Number((s - 0.5).toFixed(1))))}>
                  <ZoomOut className="h-3.5 w-3.5" />
                </Button>
                <span className="text-xs font-mono w-12 text-center">{Math.round(zoomScale * 100)}%</span>
                <Button type="button" size="sm" variant="outline" className="h-7 px-2" onClick={() => setZoomScale((s) => Math.min(4, Number((s + 0.5).toFixed(1))))}>
                  <ZoomIn className="h-3.5 w-3.5" />
                </Button>
                <Button type="button" size="sm" variant="outline" className="h-7 px-2" onClick={() => setZoomScale(1)} title="Reset zoom">
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
                {zoomPhoto && (
                  <Button type="button" size="sm" variant="secondary" className="h-7 px-2.5 text-xs gap-1" onClick={() => downloadOdoPhoto(zoomPhoto.src, zoomPhoto.filename)}>
                    <Download className="h-3.5 w-3.5" /> Download
                  </Button>
                )}
              </div>
            </DialogTitle>
          </DialogHeader>
          {zoomPhoto && (
            <div className="flex-1 overflow-auto rounded-lg border bg-black/90 p-4 flex items-center justify-center min-h-[300px] max-h-[72vh]">
              <img
                src={zoomPhoto.src}
                alt={zoomPhoto.label}
                style={{ transform: `scale(${zoomScale})`, transformOrigin: "center center" }}
                className="max-w-full max-h-[65vh] object-contain transition-transform duration-150"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Drivers() {
  const qc = useQueryClient();
  const resetDriverPwFn = useServerFn(adminResetDriverPassword);
  const [resetTarget, setResetTarget] = useState<{ id: string; name: string; email: string } | null>(null);
  const [driverNewPw, setDriverNewPw] = useState("");
  const [showDriverPw, setShowDriverPw] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);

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
  async function handleResetDriverPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    if (driverNewPw.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    if (!window.confirm(`Confirm: Reset password for ${resetTarget.name}?`)) return;
    setResetBusy(true);
    try {
      await resetDriverPwFn({ data: { targetUserId: resetTarget.id, newPassword: driverNewPw } });
      toast.success(`Password updated for ${resetTarget.name}`);
      setResetTarget(null);
      setDriverNewPw("");
    } catch (err) {
      toast.error((err as Error)?.message || "Failed to reset password");
    } finally {
      setResetBusy(false);
    }
  }
  return (
    <Card className="mt-4"><CardContent className="space-y-2 pt-6">
      {q.data?.map((d) => (
        <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
          <div><div className="font-semibold">{d.full_name || d.email}</div><div className="text-xs text-muted-foreground">{d.email} · {d.phone} · joined {fmtDT(d.created_at)}</div></div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded px-2 py-0.5 text-xs font-semibold uppercase ${d.status === "approved" ? "bg-success text-success-foreground" : d.status === "rejected" ? "bg-destructive text-destructive-foreground" : "bg-accent"}`}>{d.status}</span>
            {d.status !== "approved" && <Button size="sm" onClick={() => setStatus(d.id, "approved")}><Check className="mr-1 h-4 w-4" />Approve</Button>}
            {d.status !== "rejected" && <Button size="sm" variant="outline" onClick={() => setStatus(d.id, "rejected")}><X className="mr-1 h-4 w-4" />Reject</Button>}
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setResetTarget({ id: d.id, name: d.full_name || d.email || "Driver", email: d.email || "" });
                setDriverNewPw("");
                setShowDriverPw(false);
              }}
            >
              <KeyRound className="mr-1 h-3.5 w-3.5 text-primary" /> Reset Password
            </Button>
          </div>
        </div>
      ))}
      {q.data?.length === 0 && <p className="text-muted-foreground">No drivers yet.</p>}

      <Dialog open={!!resetTarget} onOpenChange={(open) => { if (!open) { setResetTarget(null); setDriverNewPw(""); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Reset Driver Password</DialogTitle>
            <DialogDescription className="text-xs">
              Set a new login password for <b>{resetTarget?.name}</b> ({resetTarget?.email}) without sending a reset email.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResetDriverPassword} className="space-y-3 pt-1">
            <div>
              <Label htmlFor="driver-reset-pw" className="text-xs">New Password (min 6 characters)</Label>
              <div className="relative mt-1">
                <Input
                  id="driver-reset-pw"
                  type={showDriverPw ? "text" : "password"}
                  minLength={6}
                  required
                  value={driverNewPw}
                  onChange={(e) => setDriverNewPw(e.target.value)}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowDriverPw((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label={showDriverPw ? "Hide password" : "Show password"}
                >
                  {showDriverPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setResetTarget(null)}>Cancel</Button>
              <Button type="submit" disabled={resetBusy}>
                {resetBusy ? "Updating…" : "Update Password"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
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
      const { data, error } = await supabase.from("trips").select("*").neq("status", "cancelled").order("created_at", { ascending: false });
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
  const [closedPeriod, setClosedPeriod] = useState<"all" | "week" | "month" | "last_month">("all");
  const [closedGroupBy, setClosedGroupBy] = useState<"date" | "driver">("date");
  const [bataSection, setBataSection] = useState<"excluded" | "pending_bills" | "closed_bills" | "included" | "direct_payout">("excluded");
  const [directPeriod, setDirectPeriod] = useState<"all" | "week" | "month" | "last_month">("all");
  const [directStatusFilter, setDirectStatusFilter] = useState<"all" | "paid" | "pending">("all");
  const [showSettledExcluded, setShowSettledExcluded] = useState(false);
  const [bataDrafts, setBataDrafts] = useState<Record<string, string>>({});
  const [viewBill, setViewBill] = useState<Tables<"driver_bata_bills"> | null>(null);
  const [billEditAmounts, setBillEditAmounts] = useState<Record<string, string>>({});
  const [billDirectEditAmount, setBillDirectEditAmount] = useState<string>("");
  const [savingBillEdit, setSavingBillEdit] = useState(false);
  const [voidTrip, setVoidTrip] = useState<Tables<"trips"> | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const billCardRef = useRef<HTMLDivElement>(null);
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
  const [filterBataMode, setFilterBataMode] = useState<"all" | "included" | "excluded">("all");

  const rows = trips.data ?? [];
  const allBills = bills.data ?? [];
  const alreadyBilledTripIds = new Set(allBills.flatMap((bill) => bill.trip_ids ?? []));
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

    // 6. Bata mode (Included alone vs Excluded alone)
    const isIncluded = trip.driver_bata_included !== false && Number(trip.driver_bata || 0) > 0;
    if (filterBataMode === "included" && !isIncluded) return false;
    if (filterBataMode === "excluded" && isIncluded) return false;

    return true;
  });

  const getTripBata = (trip: Tables<"trips">) => {
    if (bataDrafts[trip.id] !== undefined) {
      return Math.max(0, Number(bataDrafts[trip.id]) || 0);
    }
    return Number(trip.driver_bata || 0);
  };

  // Calculate metrics from filtered trips
  const filteredEarned = filteredRows.reduce((sum, trip) => sum + getTripBata(trip), 0);
  const filteredSettled = filteredRows.filter((trip) => trip.driver_bata_settled).reduce((sum, trip) => sum + getTripBata(trip), 0);
  const filteredPending = filteredEarned - filteredSettled;

  // Split into Column 1: Bata Included in Customer Invoice (only where bata > 0 & included)
  // vs Column 2: Bata Excluded / Not Included (excluded from invoice OR bata = ₹0 so admin can fix & settle)
  const includedTrips = filteredRows.filter((t) => t.driver_bata_included !== false && Number(t.driver_bata || 0) > 0);
  const excludedTripsAll = filteredRows.filter((t) => t.driver_bata_included === false || Number(t.driver_bata || 0) <= 0);
  const excludedTrips = showSettledExcluded ? excludedTripsAll : excludedTripsAll.filter((t) => !t.driver_bata_settled);

  const includedTotal = includedTrips.reduce((sum, t) => sum + Number(t.driver_bata || 0), 0);
  const includedSettled = includedTrips.filter((t) => t.driver_bata_settled).reduce((sum, t) => sum + Number(t.driver_bata || 0), 0);
  const includedPending = includedTotal - includedSettled;

  const excludedTotal = excludedTripsAll.reduce((sum, t) => sum + getTripBata(t), 0);
  const excludedSettled = excludedTripsAll.filter((t) => t.driver_bata_settled).reduce((sum, t) => sum + getTripBata(t), 0);
  const excludedPending = excludedTotal - excludedSettled;

  // Trip Bills (Pending & Closed — trip_ids.length > 0) kept separate from Direct Bonus/Incentive Payouts
  const pendingTripBills = allBills.filter(
    (b) => b.trip_ids && b.trip_ids.length > 0 && b.status !== "paid" && (selectedDriverId === "all" || b.driver_id === selectedDriverId)
  );
  const closedBills = allBills.filter((b) => {
    if (!b.trip_ids || b.trip_ids.length === 0) return false;
    if (b.status !== "paid") return false;
    if (selectedDriverId !== "all" && b.driver_id !== selectedDriverId) return false;
    const rawDate = b.paid_at || b.created_at;
    if (!rawDate) return true;
    const billDate = new Date(rawDate);
    const isoDay = rawDate.slice(0, 10);
    if (filterMonth !== "all" && !rawDate.startsWith(filterMonth)) return false;
    if (filterStartDate && isoDay < filterStartDate) return false;
    if (filterEndDate && isoDay > filterEndDate) return false;
    if (closedPeriod === "week") {
      const now = new Date();
      const weekAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
      if (billDate < weekAgo) return false;
    } else if (closedPeriod === "month") {
      const now = new Date();
      if (billDate.getFullYear() !== now.getFullYear() || billDate.getMonth() !== now.getMonth()) return false;
    } else if (closedPeriod === "last_month") {
      const now = new Date();
      const lastM = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      if (billDate.getFullYear() !== lastM.getFullYear() || billDate.getMonth() !== lastM.getMonth()) return false;
    }
    return true;
  });
  const closedBillsTotal = closedBills.reduce((s, b) => s + Number(b.amount || 0), 0);

  const closedBillsByDate = (() => {
    const map = new Map<string, typeof closedBills>();
    closedBills.forEach((b) => {
      const key = (b.paid_at || b.created_at || "").slice(0, 10) || "Unknown";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(b);
    });
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([dateKey, items]) => ({
        dateKey,
        label: dateKey === "Unknown"
          ? "Unknown Date"
          : dateKey === new Date().toISOString().slice(0, 10)
            ? `Today (${dateKey})`
            : new Date(dateKey).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" }),
        items,
        total: items.reduce((s, x) => s + Number(x.amount || 0), 0),
      }));
  })();

  const closedBillsByDriver = (() => {
    const map = new Map<string, { driverId: string; driverName: string; items: typeof closedBills; total: number }>();
    closedBills.forEach((b) => {
      const existing = map.get(b.driver_id) ?? {
        driverId: b.driver_id,
        driverName: b.driver_name || "Driver",
        items: [],
        total: 0,
      };
      existing.items.push(b);
      existing.total += Number(b.amount || 0);
      map.set(b.driver_id, existing);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  })();

  // Direct bills (filtered by driver, month, date range, period, and status)
  const directBills = allBills.filter((bill) => {
    if (bill.trip_ids && bill.trip_ids.length > 0) return false;
    if (selectedDriverId !== "all" && bill.driver_id !== selectedDriverId) return false;
    const rawDate = bill.paid_at || bill.created_at;
    if (rawDate) {
      const billDate = new Date(rawDate);
      const isoDay = rawDate.slice(0, 10);
      if (filterMonth !== "all" && !rawDate.startsWith(filterMonth)) return false;
      if (filterStartDate && isoDay < filterStartDate) return false;
      if (filterEndDate && isoDay > filterEndDate) return false;
      if (directPeriod === "week") {
        const now = new Date();
        const weekAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
        if (billDate < weekAgo) return false;
      } else if (directPeriod === "month") {
        const now = new Date();
        if (billDate.getFullYear() !== now.getFullYear() || billDate.getMonth() !== now.getMonth()) return false;
      } else if (directPeriod === "last_month") {
        const now = new Date();
        const lastM = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        if (billDate.getFullYear() !== lastM.getFullYear() || billDate.getMonth() !== lastM.getMonth()) return false;
      }
    }
    if (filterStatus === "settled" && bill.status !== "paid") return false;
    if (filterStatus === "pending" && bill.status === "paid") return false;
    if (directStatusFilter === "paid" && bill.status !== "paid") return false;
    if (directStatusFilter === "pending" && bill.status === "paid") return false;
    return true;
  });
  const directEarned = directBills.reduce((sum, bill) => sum + Number(bill.amount), 0);
  const directSettled = directBills.filter((bill) => bill.status === "paid").reduce((sum, bill) => sum + Number(bill.amount), 0);

  function downloadDirectPayoutsPdf() {
    const periodLabel = directPeriod === "week"
      ? "Last 7 Days (Weekly)"
      : directPeriod === "month"
        ? "This Month"
        : directPeriod === "last_month"
          ? "Last Month"
          : filterMonth !== "all"
            ? `Month ${filterMonth}`
            : filterStartDate || filterEndDate
              ? `${filterStartDate || "Start"} to ${filterEndDate || "Now"}`
              : "All Time";
    const driverLabel = selectedDriverId === "all"
      ? "All Drivers"
      : driverSummaries.find((d) => d.driverId === selectedDriverId)?.name || "Driver";
    const statusLabel = directStatusFilter === "all" ? "All Statuses" : directStatusFilter === "paid" ? "Paid Only" : "Pending Only";

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8" />
        <title>Direct Payouts Report - ${periodLabel}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; padding: 20px; font-size: 12px; }
          .head { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; }
          .title { font-size: 18px; font-weight: 800; }
          .meta { font-size: 11px; color: #475569; text-align: right; }
          table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11px; }
          th { background: #0f172a; color: #fff; padding: 7px 8px; text-align: left; }
          td { padding: 7px 8px; border-bottom: 1px solid #e2e8f0; }
          .num { text-align: right; font-weight: 700; }
          .summary { margin-top: 14px; display: flex; justify-content: flex-end; gap: 20px; font-size: 13px; font-weight: 700; }
        </style>
      </head>
      <body>
        <div class="head">
          <div>
            <div class="title">${BRAND.name} — Direct Driver Payouts Report</div>
            <div>Driver: <b>${driverLabel}</b> | Period: <b>${periodLabel}</b> | Status: <b>${statusLabel}</b></div>
          </div>
          <div class="meta">Generated: ${fmtDT(new Date().toISOString())}<br/>Bills: ${directBills.length}</div>
        </div>
        <table>
          <thead>
            <tr><th>Bill Code</th><th>Date</th><th>Driver</th><th>Reason / Note</th><th>Status</th><th class="num">Amount (₹)</th></tr>
          </thead>
          <tbody>
            ${directBills.map((b) => `
              <tr>
                <td><b>${b.bill_code}</b></td>
                <td>${fmtDT(b.paid_at || b.created_at)}</td>
                <td>${b.driver_name}</td>
                <td>${b.note || "Direct incentive / bonus"}</td>
                <td>${b.status.toUpperCase()}</td>
                <td class="num">${inr(Number(b.amount || 0))}</td>
              </tr>
            `).join("")}
            ${directBills.length === 0 ? `<tr><td colspan="6" style="text-align:center;color:#64748b;padding:20px;">No direct payout bills match the selected filters.</td></tr>` : ""}
          </tbody>
        </table>
        <div class="summary">
          <span>Paid: ${inr(directSettled)}</span>
          <span>Pending: ${inr(directEarned - directSettled)}</span>
          <span>Total: ${inr(directEarned)}</span>
        </div>
      </body>
      </html>
    `;
    const w = window.open("", "_blank", "width=950,height=700");
    if (!w) { toast.error("Please allow popups to download report"); return; }
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 350);
  }

  const selectedDriverProfile = profiles.data?.find((p) => p.id === selectedDriverId);

  // Selected trips across BOTH Bata Included & Bata Excluded for unified one-go settlement
  const selectedCombinedTrips = filteredRows.filter(
    (trip) => selectedTrips[trip.id] && !trip.driver_bata_settled && !alreadyBilledTripIds.has(trip.id)
  );
  const selectedCombinedIncludedCount = selectedCombinedTrips.filter((t) => t.driver_bata_included !== false && Number(t.driver_bata || 0) > 0).length;
  const selectedCombinedExcludedCount = selectedCombinedTrips.length - selectedCombinedIncludedCount;
  const selectedCombinedAmount = selectedCombinedTrips.reduce((sum, trip) => sum + getTripBata(trip), 0);

  const unsettledDriverTrips = selectedDriverId !== "all"
    ? filteredRows.filter((t) => !t.driver_bata_settled && !alreadyBilledTripIds.has(t.id))
    : [];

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

  async function setSettled(tripId: string, isSettled: boolean, reason?: string) {
    if (isSettled && !window.confirm("Are you sure you want to mark this trip's driver bata as settled?")) {
      return;
    }
    setSaving(tripId);
    const { error } = await supabase
      .from("trips")
      .update({
        driver_bata_settled: isSettled,
        driver_bata_settled_at: isSettled ? new Date().toISOString() : null,
      })
      .eq("id", tripId);
    setSaving(null);
    if (error) { toast.error(error.message); return; }
    toast.success(
      isSettled
        ? "Driver bata marked settled"
        : `Settlement voided${reason ? ` (${reason})` : ""} — moved back to Pending`
    );
    refreshBata();
  }

  async function settleSingleExcludedTrip(trip: Tables<"trips">) {
    const amt = getTripBata(trip);
    if (!window.confirm(`Settle and mark paid ${inr(amt)} for trip ${trip.trip_code} (${trip.driver_name || "Driver"})?`)) {
      return;
    }
    if (!me?.user.id) { toast.error("Unable to identify admin account"); return; }
    setSaving(trip.id);
    if (amt !== Number(trip.driver_bata || 0)) {
      const { error: uErr } = await supabase
        .from("trips")
        .update({
          driver_bata: amt,
          driver_bata_value: amt,
          driver_bata_mode: "fixed",
          driver_bata_enabled: amt > 0,
          driver_bata_included: false,
        })
        .eq("id", trip.id);
      if (uErr) { setSaving(null); toast.error(uErr.message); return; }
    }
    const targetProfile = profiles.data?.find((p) => p.id === trip.driver_id);
    const { data: insertedBill, error } = await supabase
      .from("driver_bata_bills")
      .insert({
        driver_id: trip.driver_id,
        driver_name: trip.driver_name || targetProfile?.full_name || "Driver",
        driver_phone: targetProfile?.phone || "",
        amount: amt,
        trip_ids: [trip.id],
        note: `Single trip settlement (${trip.trip_code})`,
        created_by: me.user.id,
      })
      .select("id")
      .single();
    if (error) { setSaving(null); toast.error(error.message); return; }
    if (insertedBill?.id) {
      const { error: payErr } = await supabase.rpc("mark_driver_bata_bill_paid", { _bill_id: insertedBill.id });
      if (payErr) { setSaving(null); toast.error(payErr.message); refreshBata(); return; }
    }
    setSaving(null);
    setBataDrafts((curr) => {
      const next = { ...curr };
      delete next[trip.id];
      return next;
    });
    toast.success(`Trip ${trip.trip_code} settled & marked paid (${inr(amt)})`);
    refreshBata();
  }

  async function updateTripBata(tripId: string, newBata: number) {
    const amount = Math.max(0, Number(newBata) || 0);
    if (!window.confirm(`Update driver bata amount to ${inr(amount)}?`)) {
      setBataDrafts((curr) => {
        const next = { ...curr };
        delete next[tripId];
        return next;
      });
      return;
    }
    setSaving(tripId);
    const { error } = await supabase
      .from("trips")
      .update({
        driver_bata: amount,
        driver_bata_value: amount,
        driver_bata_mode: "fixed",
        driver_bata_enabled: amount > 0,
        driver_bata_included: false,
      })
      .eq("id", tripId);
    setSaving(null);
    if (error) { toast.error(error.message); return; }
    toast.success(`Driver bata updated to ${inr(amount)}`);
    refreshBata();
  }

  async function createTripBillFromSelected(markPaidNow = false) {
    if (selectedCombinedTrips.length === 0) {
      toast.error("Please select at least one trip");
      return;
    }
    const driverIds = Array.from(new Set(selectedCombinedTrips.map((t) => t.driver_id)));
    if (driverIds.length > 1) {
      toast.error("Please select trips for one driver at a time to settle");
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

    const confirmMsg = markPaidNow
      ? `Confirm: Settle & mark PAID ${selectedCombinedTrips.length} trip(s) for ${driverName} totaling ${inr(selectedCombinedAmount)}?`
      : `Confirm: Create pending trip bill for ${selectedCombinedTrips.length} trip(s) (${driverName}) totaling ${inr(selectedCombinedAmount)}?`;
    if (!window.confirm(confirmMsg)) return;

    const ongoingSelected = selectedCombinedTrips.filter((t) => !t.end_time);
    if (ongoingSelected.length > 0) {
      toast.error(`Please complete ongoing trip(s) first: ${ongoingSelected.map((t) => t.trip_code).join(", ")}`);
      return;
    }

    const excludedSelected = selectedCombinedTrips.filter(
      (t) => t.driver_bata_included === false || Number(t.driver_bata || 0) <= 0
    );

    // 1. Persist any edited bata amounts on excluded trips before creating the bill
    for (const t of excludedSelected) {
      const liveBata = getTripBata(t);
      if (liveBata !== Number(t.driver_bata || 0)) {
        const { error: updErr } = await supabase
          .from("trips")
          .update({
            driver_bata: liveBata,
            driver_bata_value: liveBata,
            driver_bata_mode: "fixed",
            driver_bata_enabled: liveBata > 0,
            driver_bata_included: false,
          })
          .eq("id", t.id);
        if (updErr) {
          toast.error(`Failed to save bata for ${t.trip_code}: ${updErr.message}`);
          return;
        }
      }
    }

    // 2. Create driver_bata_bills for ALL selected trips (excluded + included) using exact DB sum
    const allSelectedIds = selectedCombinedTrips.map((t) => t.id);
    const { data: freshTrips, error: fetchErr } = await supabase
      .from("trips")
      .select("id, driver_bata")
      .in("id", allSelectedIds);
    if (fetchErr) {
      toast.error(fetchErr.message);
      return;
    }
    const exactCombinedAmount = (freshTrips ?? []).reduce((s, x) => s + Number(x.driver_bata || 0), 0);

    const { data: insertedBill, error } = await supabase
      .from("driver_bata_bills")
      .insert({
        driver_id: targetDriverId,
        driver_name: driverName,
        driver_phone: driverPhone,
        amount: exactCombinedAmount,
        trip_ids: allSelectedIds,
        note: `${selectedCombinedTrips.length} trip(s) settlement (${selectedCombinedTrips.map((t) => t.trip_code).join(", ")})`,
        created_by: me.user.id,
      })
      .select("id")
      .single();

    if (error) { toast.error(error.message); return; }

    if (markPaidNow && insertedBill?.id) {
      const { error: payErr } = await supabase.rpc("mark_driver_bata_bill_paid", { _bill_id: insertedBill.id });
      if (payErr) {
        toast.error(`Bill created, but mark paid failed: ${payErr.message}`);
        refreshBata();
        return;
      }
    }

    setSelectedTrips((curr) => {
      const next = { ...curr };
      selectedCombinedTrips.forEach((t) => delete next[t.id]);
      return next;
    });
    setBataDrafts((curr) => {
      const next = { ...curr };
      selectedCombinedTrips.forEach((t) => delete next[t.id]);
      return next;
    });

    toast.success(
      markPaidNow
        ? `Settled & marked paid: ${inr(selectedCombinedAmount)} (${selectedCombinedTrips.length} trips) for ${driverName}`
        : `Trip bill created for ${driverName}`
    );
    refreshBata();
  }

  function openBillViewer(bill: Tables<"driver_bata_bills">) {
    setViewBill(bill);
    const linked = rows.filter((t) => bill.trip_ids?.includes(t.id));
    const map: Record<string, string> = {};
    linked.forEach((t) => {
      map[t.id] = String(Number(t.driver_bata || 0));
    });
    setBillEditAmounts(map);
    setBillDirectEditAmount(String(Number(bill.amount || 0)));
  }

  async function saveBillAmountChanges() {
    if (!viewBill) return;
    const previewTotal = (viewBill.trip_ids && viewBill.trip_ids.length > 0)
      ? viewBill.trip_ids.reduce((s, tid) => s + Math.max(0, Number(billEditAmounts[tid] ?? 0) || 0), 0)
      : Math.max(0, Number(billDirectEditAmount) || 0);
    if (!window.confirm(`Confirm: Save updated bill amount as ${inr(previewTotal)}?`)) return;
    setSavingBillEdit(true);
    try {
      if (viewBill.trip_ids && viewBill.trip_ids.length > 0) {
        let newTotal = 0;
        for (const tid of viewBill.trip_ids) {
          const amt = Math.max(0, Number(billEditAmounts[tid] ?? 0) || 0);
          newTotal += amt;
          const { error: tErr } = await supabase
            .from("trips")
            .update({
              driver_bata: amt,
              driver_bata_value: amt,
              driver_bata_mode: "fixed",
              driver_bata_enabled: amt > 0,
            })
            .eq("id", tid);
          if (tErr) {
            toast.error(tErr.message);
            setSavingBillEdit(false);
            return;
          }
        }
        const { error: bErr } = await supabase
          .from("driver_bata_bills")
          .update({ amount: newTotal })
          .eq("id", viewBill.id);
        if (bErr) {
          toast.error(bErr.message);
          setSavingBillEdit(false);
          return;
        }
        setViewBill({ ...viewBill, amount: newTotal });
        toast.success(`Bill & trip bata updated to ${inr(newTotal)}`);
      } else {
        const amt = Math.max(0, Number(billDirectEditAmount) || 0);
        const { error: bErr } = await supabase
          .from("driver_bata_bills")
          .update({ amount: amt })
          .eq("id", viewBill.id);
        if (bErr) {
          toast.error(bErr.message);
          setSavingBillEdit(false);
          return;
        }
        setViewBill({ ...viewBill, amount: amt });
        toast.success(`Direct bill updated to ${inr(amt)}`);
      }
      refreshBata();
    } finally {
      setSavingBillEdit(false);
    }
  }

  async function downloadBillImage() {
    if (!billCardRef.current || !viewBill) return;
    try {
      const url = await toPng(billCardRef.current, { pixelRatio: 2, cacheBust: true });
      const a = document.createElement("a");
      a.href = url;
      a.download = `${viewBill.bill_code || "driver-bata-bill"}.png`;
      a.click();
      toast.success("Bill image downloaded");
    } catch {
      toast.error("Could not generate bill image");
    }
  }

  async function shareBillImage() {
    if (!billCardRef.current || !viewBill) return;
    try {
      const url = await toPng(billCardRef.current, { pixelRatio: 2, cacheBust: true });
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], `${viewBill.bill_code}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: billMessage(viewBill, viewBill.status === "paid"), title: `Bill ${viewBill.bill_code}` });
      } else {
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        a.click();
        toast.info("Bill image downloaded. Attach it in WhatsApp.");
        shareBill(viewBill, viewBill.status === "paid");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error((e as Error).message);
    }
  }

  function downloadClosedBillsPdf() {
    const periodLabel = closedPeriod === "week"
      ? "Last 7 Days (Weekly)"
      : closedPeriod === "month"
        ? "This Month"
        : closedPeriod === "last_month"
          ? "Last Month"
          : filterMonth !== "all"
            ? `Month ${filterMonth}`
            : filterStartDate || filterEndDate
              ? `${filterStartDate || "Start"} to ${filterEndDate || "Now"}`
              : "All Time";
    const driverLabel = selectedDriverId === "all"
      ? "All Drivers"
      : driverSummaries.find((d) => d.driverId === selectedDriverId)?.name || "Driver";

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8" />
        <title>Closed Bata Bills Report - ${periodLabel}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; padding: 20px; font-size: 12px; }
          .head { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; }
          .title { font-size: 18px; font-weight: 800; }
          .meta { font-size: 11px; color: #475569; text-align: right; }
          table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11px; }
          th { background: #0f172a; color: #fff; padding: 7px 8px; text-align: left; }
          td { padding: 7px 8px; border-bottom: 1px solid #e2e8f0; }
          .num { text-align: right; font-weight: 700; }
          .summary { margin-top: 14px; text-align: right; font-size: 14px; font-weight: 800; }
        </style>
      </head>
      <body>
        <div class="head">
          <div>
            <div class="title">${BRAND.name} — Closed Driver Bata Bills Report</div>
            <div>Driver: <b>${driverLabel}</b> | Period: <b>${periodLabel}</b> | View: <b>${closedGroupBy === "date" ? "Date-wise" : "Driver-wise"}</b></div>
          </div>
          <div class="meta">Generated: ${fmtDT(new Date().toISOString())}<br/>Bills: ${closedBills.length}</div>
        </div>
        <table>
          <thead>
            <tr><th>Bill Code</th><th>Paid Date</th><th>Driver</th><th>Details</th><th>Trips</th><th class="num">Amount Paid (₹)</th></tr>
          </thead>
          <tbody>
            ${closedBills.map((b) => `
              <tr>
                <td><b>${b.bill_code}</b></td>
                <td>${fmtDT(b.paid_at || b.created_at)}</td>
                <td>${b.driver_name}</td>
                <td>${b.note || "Driver bata payout"}</td>
                <td>${b.trip_ids?.length ? `${b.trip_ids.length} trips` : "Direct"}</td>
                <td class="num">${inr(Number(b.amount || 0))}</td>
              </tr>
            `).join("")}
            ${closedBills.length === 0 ? `<tr><td colspan="6" style="text-align:center;color:#64748b;padding:20px;">No closed bills in this period.</td></tr>` : ""}
          </tbody>
        </table>
        <div class="summary">Total Closed &amp; Paid: ${inr(closedBillsTotal)}</div>
      </body>
      </html>
    `;
    const w = window.open("", "_blank", "width=950,height=700");
    if (!w) { toast.error("Please allow popups to download report"); return; }
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 350);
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
    if (!window.confirm(`Confirm: Create direct payout bill of ${inr(amt)}?`)) return;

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
    if (!window.confirm("Confirm: Mark this bill as PAID and move it to Closed Bills?")) return;
    const { error } = await supabase.rpc("mark_driver_bata_bill_paid", { _bill_id: billId });
    if (error) { toast.error(error.message); return; }
    toast.success("Driver bata bill marked paid & closed");
    refreshBata();
  }

  function billMessage(bill: Tables<"driver_bata_bills">, paid = false) {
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

  function shareBill(bill: Tables<"driver_bata_bills">, paid = false) {
    if (!bill.driver_phone) { toast.error("Add a phone number to this driver's profile before sharing"); return; }
    window.open(`https://wa.me/${waPhone(bill.driver_phone)}?text=${encodeURIComponent(billMessage(bill, paid))}`, "_blank");
  }

  // High-resolution PDF Download & Print Layout
  function downloadPayoutPdf() {
    const driverTitle = selectedDriverId === "all" ? "All Drivers (Consolidated)" : (selectedDriverProfile?.full_name || "Driver");
    const dateRangeLabel = filterStartDate || filterEndDate
      ? `${filterStartDate || "Start"} to ${filterEndDate || "Present"}`
      : filterMonth !== "all" ? `Month: ${filterMonth}` : "All Recorded Periods";
    const statusLabel = filterStatus === "pending" ? "Pending Only" : filterStatus === "settled" ? "Settled Only" : "All Statuses";
    const bataModeLabel = filterBataMode === "included" ? "Bata Included Alone" : filterBataMode === "excluded" ? "Bata Excluded Alone" : "All Bata Types";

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
            <div class="meta-info">Period: ${dateRangeLabel} | Trip: ${filterTripType === "all" ? "All Trip Types" : filterTripType} | ${statusLabel} | ${bataModeLabel}</div>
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
      const isIncluded = t.driver_bata_included !== false && Number(t.driver_bata || 0) > 0;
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
            <div>Statement generated from Raman Cabs Administrative Console.</div>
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
    <div className="space-y-4 pt-4">
      {/* 1. COMPACT HEADER + DRIVER QUICK-SELECT + FILTERS */}
      <Card className="border-primary/20 bg-card/60 backdrop-blur-sm shadow-sm">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold tracking-tight">Driver Bata &amp; Settlements</h2>
              <p className="text-xs text-muted-foreground">
                Tap a driver to filter, fix bata amounts, settle trips in one go, or issue extra payouts.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-2 rounded-lg border bg-background px-3 py-1.5 text-xs font-medium cursor-pointer">
                <span className="text-muted-foreground">New Trips Bata:</span>
                <Switch checked={settings.data?.include_driver_bata_in_invoice ?? true} onCheckedChange={setBataIncluded} />
                <span className="font-semibold">{settings.data?.include_driver_bata_in_invoice ? "Included" : "Excluded"}</span>
              </label>
              <Button variant="default" size="sm" className="gap-1.5 shadow-sm h-8 text-xs" onClick={downloadPayoutPdf}>
                <Printer className="h-3.5 w-3.5" /> Statement (PDF)
              </Button>
            </div>
          </div>

          {/* Interactive Driver Quick-Select Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => { setSelectedDriverId("all"); setSelectedTrips({}); }}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold border transition-colors ${selectedDriverId === "all"
                ? "bg-primary text-primary-foreground border-primary shadow-sm"
                : "bg-background text-muted-foreground border-border hover:text-foreground"
                }`}
            >
              All Drivers ({driverSummaries.length})
            </button>
            {driverSummaries.map((d) => {
              const active = selectedDriverId === d.driverId;
              return (
                <button
                  key={d.driverId}
                  type="button"
                  onClick={() => { setSelectedDriverId(d.driverId); setSelectedTrips({}); }}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold border transition-colors flex items-center gap-1.5 ${active
                    ? "bg-primary text-primary-foreground border-primary shadow-sm"
                    : "bg-background text-foreground border-border hover:border-primary/50"
                    }`}
                >
                  <span>{d.name}</span>
                  {d.pending > 0 ? (
                    <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${active ? "bg-white/20 text-white" : "bg-destructive/15 text-destructive"}`}>
                      Due {inr(d.pending)}
                    </span>
                  ) : d.earned > 0 ? (
                    <span className={`rounded-full px-1.5 py-0.2 text-[10px] ${active ? "bg-white/20 text-white" : "bg-success/15 text-success"}`}>
                      ✓
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Compact Filter Row */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2 pt-2 border-t">
            <select
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
            >
              <option value="all">All Months</option>
              {availableMonths.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>

            <select
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
              value={filterTripType}
              onChange={(e) => setFilterTripType(e.target.value)}
            >
              <option value="all">All Trip Types</option>
              {availableTripTypes.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>

            <Input type="date" className="h-8 text-xs" value={filterStartDate} onChange={(e) => setFilterStartDate(e.target.value)} title="From Date" />
            <Input type="date" className="h-8 text-xs" value={filterEndDate} onChange={(e) => setFilterEndDate(e.target.value)} title="To Date" />

            <select
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
            >
              <option value="all">Status: All ({filteredRows.length})</option>
              <option value="pending">Pending Only</option>
              <option value="settled">Settled Only</option>
            </select>

            <select
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
              value={filterBataMode}
              onChange={(e) => setFilterBataMode(e.target.value as "all" | "included" | "excluded")}
            >
              <option value="all">Bata: All Types</option>
              <option value="included">Bata Included Alone</option>
              <option value="excluded">Bata Excluded Alone</option>
            </select>

            {(filterMonth !== "all" || filterTripType !== "all" || filterStartDate || filterEndDate || filterStatus !== "all" || filterBataMode !== "all" || selectedDriverId !== "all") ? (
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs text-muted-foreground hover:text-foreground"
                onClick={() => {
                  setSelectedDriverId("all");
                  setFilterMonth("all");
                  setFilterTripType("all");
                  setFilterStartDate("");
                  setFilterEndDate("");
                  setFilterStatus("all");
                  setFilterBataMode("all");
                }}
              >
                Reset Filters
              </Button>
            ) : (
              <div className="hidden lg:flex items-center justify-end text-[11px] text-muted-foreground pr-1">
                {filteredRows.length} trips shown
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* 2. COMPACT KPI STRIP */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl bg-ink p-3.5 text-ink-foreground shadow-sm">
          <div className="flex justify-between items-center text-[11px] uppercase tracking-wider opacity-75">
            <span>{selectedDriverId === "all" ? "Total Bata" : selectedDriverProfile?.full_name || "Driver"}</span>
            <span className="text-primary font-bold">{filteredRows.length} trips</span>
          </div>
          <div className="font-display text-2xl sm:text-3xl text-primary mt-1">{inr(filteredEarned)}</div>
        </div>

        <div className="rounded-xl border bg-card p-3.5 shadow-sm">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Settled</div>
          <div className="font-display text-2xl sm:text-3xl text-success mt-1">{inr(filteredSettled)}</div>
        </div>

        <div className="rounded-xl border bg-card p-3.5 shadow-sm">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Pending Due</div>
          <div className="font-display text-2xl sm:text-3xl text-destructive mt-1">{inr(filteredPending)}</div>
        </div>

        <div className="rounded-xl border bg-card p-3.5 shadow-sm">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Direct Bonus / Extra</div>
          <div className="font-display text-2xl sm:text-3xl font-bold mt-1">{inr(directEarned)}</div>
        </div>
      </div>

      {/* UNIFIED ONE-GO TRIP SETTLEMENT BAR (BATA INCLUDED + BATA EXCLUDED COMBINED) */}
      {(selectedCombinedTrips.length > 0 || unsettledDriverTrips.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-primary/40 bg-primary/5 p-3.5 shadow-sm">
          <div className="space-y-0.5 text-xs">
            <div className="font-bold text-sm text-foreground flex flex-wrap items-center gap-2">
              <span>One-Go Driver Trip Settlement</span>
              {selectedCombinedTrips.length > 0 && (
                <span className="rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-bold text-primary-foreground">
                  {selectedCombinedTrips.length} selected ({selectedCombinedIncludedCount} included + {selectedCombinedExcludedCount} excluded) · {inr(selectedCombinedAmount)}
                </span>
              )}
            </div>
            <p className="text-muted-foreground">
              Select trips from both &quot;Bata Excluded&quot; and &quot;Bata Included&quot; tabs and settle the combined total in one go.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectedDriverId !== "all" && unsettledDriverTrips.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                onClick={() => {
                  const next = { ...selectedTrips };
                  unsettledDriverTrips.forEach((t) => { next[t.id] = true; });
                  setSelectedTrips(next);
                  toast.success(`Selected all ${unsettledDriverTrips.length} unsettled trips for ${selectedDriverProfile?.full_name || "driver"}`);
                }}
              >
                Select All {unsettledDriverTrips.length} Unsettled Trips
              </Button>
            )}
            {selectedCombinedTrips.length > 0 && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-8 text-xs"
                  onClick={() => setSelectedTrips({})}
                >
                  Clear
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={() => createTripBillFromSelected(false)}
                >
                  Create Trip Bill (Pending)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-8 text-xs gap-1"
                  onClick={() => createTripBillFromSelected(true)}
                >
                  <BadgeCheck className="h-3.5 w-3.5" /> Settle &amp; Mark All Paid
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {/* 3. SIDEBAR MENU + CONTENT WORKSPACE (ZERO LONG SCROLLING) */}
      <div className="flex flex-col lg:flex-row gap-4 items-start">
        {/* Left Sidebar Menu */}
        <aside className="w-full lg:w-64 shrink-0 rounded-xl border bg-card p-2 shadow-sm lg:sticky lg:top-4">
          <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Bata &amp; Payout Menu
          </div>
          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
            {(
              [
                { id: "excluded", label: "Bata Excluded (Fix & Settle)", count: excludedTrips.length, badgeClass: "bg-accent text-accent-foreground" },
                { id: "pending_bills", label: "Pending Trip Bills", count: pendingTripBills.length, badgeClass: pendingTripBills.length > 0 ? "bg-destructive/15 text-destructive" : "bg-muted text-muted-foreground" },
                { id: "closed_bills", label: "Closed Bills & Reports", count: closedBills.length, badgeClass: "bg-success/15 text-success" },
                { id: "included", label: "Bata Included in Invoice", count: includedTrips.length, badgeClass: "bg-primary/15 text-primary" },
                { id: "direct_payout", label: "Direct Payout (Bonus/Extra)", count: directBills.length, badgeClass: "bg-muted text-foreground" },
              ] as const
            ).map((item) => {
              const active = bataSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setBataSection(item.id)}
                  className={`shrink-0 lg:w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-semibold transition-all ${active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-foreground hover:bg-muted/70"
                    }`}
                >
                  <span className="truncate">{item.label}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${active ? "bg-white/20 text-white" : item.badgeClass}`}>
                    {item.count}
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Content Pane */}
        <div className="flex-1 min-w-0 w-full space-y-4">

          {/* SECTION 1: BATA EXCLUDED / NOT INCLUDED */}
          {bataSection === "excluded" && (
            <Card className="border-border shadow-sm">
              <CardHeader className="pb-3 border-b bg-card/40">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-lg font-bold flex items-center gap-2">
                      <span>Bata Excluded / Not Included in Customer Bill</span>
                      <span className="rounded-full bg-accent text-accent-foreground border px-2 py-0.5 text-xs font-semibold">
                        Company Payout
                      </span>
                    </CardTitle>
                    <CardDescription className="text-xs mt-1">
                      All trips where driver bata was excluded or ₹0. Enter/fix the bata amount in the row, select trips, and click Create Bill &amp; Settle.
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-muted-foreground">
                      <Checkbox checked={showSettledExcluded} onCheckedChange={(v) => setShowSettledExcluded(v === true)} />
                      <span>Show settled</span>
                    </label>
                    <span>Total: <b className="text-foreground">{inr(excludedTotal)}</b></span>
                    <span className="text-success font-medium">Settled: <b>{inr(excludedSettled)}</b></span>
                    <span className="text-destructive font-medium">Pending: <b>{inr(excludedPending)}</b></span>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-0">
                <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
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
                        <TableHead className="text-xs">Trip &amp; Date</TableHead>
                        <TableHead className="text-xs">Driver &amp; Customer</TableHead>
                        <TableHead className="text-xs">Trip Type &amp; Distance</TableHead>
                        <TableHead className="text-right text-xs">Fix Bata (₹)</TableHead>
                        <TableHead className="text-right text-xs">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {excludedTrips.map((trip) => {
                        const isBilled = alreadyBilledTripIds.has(trip.id);
                        const isSettled = trip.driver_bata_settled;
                        const tripType = trip.trip_type || "Outstation trip";
                        const odo = trip.start_odometer != null && trip.end_odometer != null
                          ? `${trip.start_odometer} ➔ ${trip.end_odometer} (${(Number(trip.end_odometer) - Number(trip.start_odometer)).toFixed(1)} km)`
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
                              <span className="text-[11px] text-muted-foreground block whitespace-nowrap">
                                {fmtDT(trip.end_time || trip.created_at)}
                              </span>
                            </TableCell>
                            <TableCell className="space-y-0.5">
                              <div className="font-semibold">{trip.driver_name || "Driver"}</div>
                              <div className="text-[11px] text-muted-foreground">{trip.customer_name}</div>
                            </TableCell>
                            <TableCell className="space-y-0.5">
                              <span className="inline-block rounded-full border border-border bg-card px-2 py-0.5 text-[10px] font-semibold text-foreground">{tripType}</span>
                              <div className="text-[11px] text-muted-foreground font-mono">{odo}</div>
                            </TableCell>
                            <TableCell className="text-right font-bold text-xs whitespace-nowrap">
                              {!isSettled && !isBilled ? (
                                <div className="inline-flex items-center justify-end gap-1">
                                  <span className="text-muted-foreground">₹</span>
                                  <Input
                                    type="number"
                                    min={0}
                                    step="10"
                                    className="w-24 h-8 text-right text-xs font-bold bg-background"
                                    value={bataDrafts[trip.id] ?? String(Number(trip.driver_bata || 0))}
                                    disabled={saving === trip.id}
                                    onChange={(e) => {
                                      setBataDrafts((curr) => ({ ...curr, [trip.id]: e.target.value }));
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        const nextVal = getTripBata(trip);
                                        if (nextVal !== Number(trip.driver_bata || 0)) {
                                          updateTripBata(trip.id, nextVal);
                                        }
                                      }
                                    }}
                                  />
                                  {bataDrafts[trip.id] !== undefined && getTripBata(trip) !== Number(trip.driver_bata || 0) && (
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="outline"
                                      className="h-8 w-8 shrink-0 text-primary border-primary/40"
                                      title="Save bata amount"
                                      disabled={saving === trip.id}
                                      onClick={() => updateTripBata(trip.id, getTripBata(trip))}
                                    >
                                      <Save className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                </div>
                              ) : (
                                inr(Number(trip.driver_bata || 0))
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              {isSettled ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-semibold text-success">
                                  <BadgeCheck className="h-3.5 w-3.5" /> Settled
                                </span>
                              ) : isBilled ? (
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">In Bill</span>
                                  {(() => {
                                    const bill = allBills.find((b) => b.trip_ids?.includes(trip.id));
                                    return bill ? (
                                      <Button size="sm" variant="outline" className="h-6 text-[10px] px-2" onClick={() => openBillViewer(bill)}>
                                        <Pencil className="mr-1 h-3 w-3" /> Edit
                                      </Button>
                                    ) : null;
                                  })()}
                                </div>
                              ) : (
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-semibold text-destructive">
                                    <Clock3 className="h-3.5 w-3.5" /> Unpaid
                                  </span>
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    className="h-6 text-[10px] px-2"
                                    disabled={saving === trip.id}
                                    onClick={() => settleSingleExcludedTrip(trip)}
                                  >
                                    Settle
                                  </Button>
                                </div>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                      {excludedTrips.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={6} className="py-10 text-center text-xs text-muted-foreground">
                            No trips found with excluded or zero driver bata.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-t bg-muted/15">
                  <div className="text-sm">
                    Selected: <b>{selectedCombinedTrips.length}</b> trip(s) · Total Payout: <b className="text-primary">{inr(selectedCombinedAmount)}</b>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={selectedCombinedTrips.length === 0}
                      onClick={() => createTripBillFromSelected(false)}
                      className="text-xs h-9 px-3"
                    >
                      Create Trip Bill (Pending)
                    </Button>
                    <Button
                      size="sm"
                      disabled={selectedCombinedTrips.length === 0}
                      onClick={() => createTripBillFromSelected(true)}
                      className="text-xs h-9 px-4 gap-1.5"
                    >
                      <BadgeCheck className="h-4 w-4" /> Settle &amp; Mark as Paid
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* SECTION 2: PENDING TRIP BILLS */}
          {bataSection === "pending_bills" && (
            <Card className="border-border shadow-sm">
              <CardHeader className="pb-3 border-b">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base font-bold">Pending Trip Bills</CardTitle>
                    <CardDescription className="text-xs">Trip settlement bills awaiting payment — mark settled &amp; paid to move to Closed Bills</CardDescription>
                  </div>
                  <span className="text-xs font-semibold text-destructive">{pendingTripBills.length} pending</span>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader className="bg-muted/30">
                      <TableRow>
                        <TableHead className="text-xs font-semibold">Bill Code</TableHead>
                        <TableHead className="text-xs font-semibold">Driver</TableHead>
                        <TableHead className="text-xs font-semibold">Date</TableHead>
                        <TableHead className="text-xs font-semibold">Details</TableHead>
                        <TableHead className="text-xs font-semibold">Trips</TableHead>
                        <TableHead className="text-xs font-semibold text-right">Amount</TableHead>
                        <TableHead className="text-xs font-semibold text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pendingTripBills.map((bill) => {
                        const linkedTrips = rows.filter((t) => bill.trip_ids?.includes(t.id));
                        return (
                          <TableRow key={bill.id} className="text-xs">
                            <TableCell className="font-bold text-primary">{bill.bill_code}</TableCell>
                            <TableCell className="font-medium">{bill.driver_name}</TableCell>
                            <TableCell className="whitespace-nowrap text-muted-foreground">{fmtDT(bill.created_at)}</TableCell>
                            <TableCell className="max-w-[200px] truncate">{bill.note || "Trip bata settlement"}</TableCell>
                            <TableCell>
                              <div className="flex flex-wrap gap-1 max-w-[180px]">
                                {linkedTrips.length > 0 ? linkedTrips.map((lt) => (
                                  <span key={lt.id} className="inline-block rounded border border-primary/30 bg-primary/5 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-primary">
                                    {lt.trip_code}
                                  </span>
                                )) : (
                                  <span className="inline-block rounded-full border border-border bg-card px-2 py-0.5 text-[10px] font-semibold text-foreground">
                                    {bill.trip_ids?.length || 0} trips
                                  </span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="text-right font-bold text-xs">{inr(Number(bill.amount))}</TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <Button size="sm" variant="outline" className="h-7 text-xs px-2" onClick={() => openBillViewer(bill)}>
                                  <Pencil className="mr-1 h-3.5 w-3.5 text-primary" /> Edit / View Bill
                                </Button>
                                <Button size="sm" variant="outline" className="h-7 text-xs px-2" onClick={() => shareBill(bill)}>
                                  <MessageCircle className="mr-1 h-3.5 w-3.5 text-success" /> Share
                                </Button>
                                <Button size="sm" className="h-7 text-xs px-2.5" onClick={() => markBillPaid(bill.id)}>
                                  <BadgeCheck className="mr-1 h-3.5 w-3.5" /> Mark Paid &amp; Close
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                      {pendingTripBills.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={7} className="py-6 text-center text-xs text-muted-foreground">
                            No pending trip bills.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}

          {/* SECTION 3: CLOSED / PAID TRIP BILLS */}
          {bataSection === "closed_bills" && (
            <Card className="border-border shadow-sm">
              <CardHeader className="pb-3 border-b space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base font-bold flex items-center gap-2">
                      <BadgeCheck className="h-4 w-4 text-success" />
                      <span>Closed Trip Bills (Paid &amp; Settled)</span>
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Paid &amp; closed trip bills grouped date-wise or driver-wise, with weekly/monthly PDF reports.
                    </CardDescription>
                  </div>
                  <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" onClick={downloadClosedBillsPdf}>
                    <Printer className="h-3.5 w-3.5" /> Export Report (PDF)
                  </Button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-muted-foreground font-semibold mr-1">Period:</span>
                    {(
                      [
                        ["all", "All"],
                        ["week", "This Week"],
                        ["month", "This Month"],
                        ["last_month", "Last Month"],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setClosedPeriod(val)}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold border transition-colors ${closedPeriod === val
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-card text-muted-foreground border-border hover:text-foreground"
                          }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1 rounded-md border bg-muted/40 p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setClosedGroupBy("date")}
                      className={`rounded px-2.5 py-1 text-xs font-semibold transition-all ${closedGroupBy === "date" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                        }`}
                    >
                      Date-wise
                    </button>
                    <button
                      type="button"
                      onClick={() => setClosedGroupBy("driver")}
                      className={`rounded px-2.5 py-1 text-xs font-semibold transition-all ${closedGroupBy === "driver" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                        }`}
                    >
                      Driver-wise
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs pt-1 border-t">
                  <span className="text-muted-foreground">{closedBills.length} closed bill(s)</span>
                  <span className="font-bold text-success">Total Paid: {inr(closedBillsTotal)}</span>
                </div>
              </CardHeader>

              <CardContent className="p-4 space-y-4">
                {closedBills.length === 0 ? (
                  <div className="py-8 text-center text-xs text-muted-foreground">
                    No closed / paid trip bills match the selected filters.
                  </div>
                ) : closedGroupBy === "date" ? (
                  closedBillsByDate.map((grp) => (
                    <div key={grp.dateKey} className="rounded-lg border overflow-hidden">
                      <div className="flex items-center justify-between bg-muted/50 px-3 py-2 border-b text-xs">
                        <span className="font-bold flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-primary" /> {grp.label}
                        </span>
                        <span className="font-bold text-success">{grp.items.length} bill(s) · {inr(grp.total)}</span>
                      </div>
                      <Table>
                        <TableBody>
                          {grp.items.map((bill) => {
                            const linkedTrips = rows.filter((t) => bill.trip_ids?.includes(t.id));
                            return (
                              <TableRow key={bill.id} className="text-xs">
                                <TableCell className="font-bold text-primary w-28">{bill.bill_code}</TableCell>
                                <TableCell className="font-medium">{bill.driver_name}</TableCell>
                                <TableCell className="text-muted-foreground max-w-[220px]">
                                  <div className="truncate">{bill.note || "Trip bata settlement"}</div>
                                  {linkedTrips.length > 0 && (
                                    <div className="flex flex-wrap gap-1 mt-0.5">
                                      {linkedTrips.map((lt) => (
                                        <span key={lt.id} className="rounded bg-primary/10 px-1 py-0.5 text-[10px] font-mono text-primary font-semibold">
                                          {lt.trip_code}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </TableCell>
                                <TableCell className="text-right font-bold">{inr(Number(bill.amount))}</TableCell>
                                <TableCell className="text-right w-40">
                                  <div className="flex items-center justify-end gap-1">
                                    <Button size="sm" variant="outline" className="h-7 text-xs px-2" onClick={() => openBillViewer(bill)}>
                                      <ImageIcon className="mr-1 h-3 w-3" /> Receipt
                                    </Button>
                                    <Button size="sm" variant="secondary" className="h-7 text-xs px-2" onClick={() => shareBill(bill, true)}>
                                      <MessageCircle className="mr-1 h-3 w-3 text-success" /> Message
                                    </Button>
                                  </div>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  ))
                ) : (
                  closedBillsByDriver.map((grp) => (
                    <div key={grp.driverId} className="rounded-lg border overflow-hidden">
                      <div className="flex items-center justify-between bg-muted/50 px-3 py-2 border-b text-xs">
                        <span className="font-bold">{grp.driverName}</span>
                        <span className="font-bold text-success">{grp.items.length} bill(s) · {inr(grp.total)}</span>
                      </div>
                      <Table>
                        <TableBody>
                          {grp.items.map((bill) => {
                            const linkedTrips = rows.filter((t) => bill.trip_ids?.includes(t.id));
                            return (
                              <TableRow key={bill.id} className="text-xs">
                                <TableCell className="font-bold text-primary w-28">{bill.bill_code}</TableCell>
                                <TableCell className="text-muted-foreground whitespace-nowrap">{fmtDT(bill.paid_at || bill.created_at)}</TableCell>
                                <TableCell className="text-muted-foreground max-w-[220px]">
                                  <div className="truncate">{bill.note || "Trip bata settlement"}</div>
                                  {linkedTrips.length > 0 && (
                                    <div className="flex flex-wrap gap-1 mt-0.5">
                                      {linkedTrips.map((lt) => (
                                        <span key={lt.id} className="rounded bg-primary/10 px-1 py-0.5 text-[10px] font-mono text-primary font-semibold">
                                          {lt.trip_code}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </TableCell>
                                <TableCell className="text-right font-bold">{inr(Number(bill.amount))}</TableCell>
                                <TableCell className="text-right w-40">
                                  <div className="flex items-center justify-end gap-1">
                                    <Button size="sm" variant="outline" className="h-7 text-xs px-2" onClick={() => openBillViewer(bill)}>
                                      <ImageIcon className="mr-1 h-3 w-3" /> Receipt
                                    </Button>
                                    <Button size="sm" variant="secondary" className="h-7 text-xs px-2" onClick={() => shareBill(bill, true)}>
                                      <MessageCircle className="mr-1 h-3 w-3 text-success" /> Message
                                    </Button>
                                  </div>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          )}

          {/* SECTION 4: BATA INCLUDED IN CUSTOMER INVOICE */}
          {bataSection === "included" && (
            <Card className="border-border shadow-sm">
              <CardHeader className="pb-3 border-b bg-card/40">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-lg font-bold flex items-center gap-2">
                      <span>Bata Included in Customer Invoice</span>
                      <span className="rounded-full bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 text-xs font-semibold">
                        Customer Paid
                      </span>
                    </CardTitle>
                    <CardDescription className="text-xs mt-1">
                      Only trips where driver bata (&gt; ₹0) is included on the customer&apos;s bill.
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    <span>Total: <b className="text-primary">{inr(includedTotal)}</b></span>
                    <span className="text-success font-medium">Settled: <b>{inr(includedSettled)}</b></span>
                    <span className="text-destructive font-medium">Pending: <b>{inr(includedPending)}</b></span>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-0">
                <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
                  <Table>
                    <TableHeader className="bg-muted/30 sticky top-0 z-10 backdrop-blur-sm">
                      <TableRow>
                        <TableHead className="w-10">
                          <Checkbox
                            aria-label="Select all unsettled included trips"
                            checked={
                              includedTrips.filter((t) => !t.driver_bata_settled && !alreadyBilledTripIds.has(t.id)).length > 0 &&
                              includedTrips
                                .filter((t) => !t.driver_bata_settled && !alreadyBilledTripIds.has(t.id))
                                .every((t) => !!selectedTrips[t.id])
                            }
                            onCheckedChange={(checked) => {
                              const next = { ...selectedTrips };
                              includedTrips
                                .filter((t) => !t.driver_bata_settled && !alreadyBilledTripIds.has(t.id))
                                .forEach((t) => {
                                  if (checked) next[t.id] = true;
                                  else delete next[t.id];
                                });
                              setSelectedTrips(next);
                            }}
                          />
                        </TableHead>
                        <TableHead className="text-xs">Trip &amp; Date</TableHead>
                        <TableHead className="text-xs">Driver &amp; Customer</TableHead>
                        <TableHead className="text-xs">Trip Type &amp; Distance</TableHead>
                        <TableHead className="text-right text-xs">Bata</TableHead>
                        <TableHead className="text-right text-xs">Settlement</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {includedTrips.map((trip) => {
                        const isBilled = alreadyBilledTripIds.has(trip.id);
                        const isSettled = trip.driver_bata_settled;
                        const tripType = trip.trip_type || "Outstation trip";
                        const odo = trip.start_odometer != null && trip.end_odometer != null
                          ? `${trip.start_odometer} ➔ ${trip.end_odometer} (${(Number(trip.end_odometer) - Number(trip.start_odometer)).toFixed(1)} km)`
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
                              <span className="text-[11px] text-muted-foreground block whitespace-nowrap">
                                {fmtDT(trip.end_time || trip.created_at)}
                              </span>
                            </TableCell>
                            <TableCell className="space-y-0.5">
                              <div className="font-semibold">{trip.driver_name || "Driver"}</div>
                              <div className="text-[11px] text-muted-foreground">{trip.customer_name}</div>
                            </TableCell>
                            <TableCell className="space-y-0.5">
                              <span className="inline-block rounded-full border border-border bg-card px-2 py-0.5 text-[10px] font-semibold text-foreground">{tripType}</span>
                              <div className="text-[11px] text-muted-foreground font-mono">{odo}</div>
                            </TableCell>
                            <TableCell className="text-right font-bold text-xs whitespace-nowrap">
                              {inr(Number(trip.driver_bata || 0))}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="inline-flex items-center gap-2">
                                <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${trip.driver_bata_settled ? "text-success" : "text-destructive"}`}>
                                  {trip.driver_bata_settled ? (
                                    <>
                                      <BadgeCheck className="h-3.5 w-3.5" /> Settled
                                    </>
                                  ) : (
                                    <>
                                      <Clock3 className="h-3.5 w-3.5" /> Pending
                                    </>
                                  )}
                                </span>
                                {trip.driver_bata_settled ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-[11px] px-2.5 text-destructive border-destructive/40 hover:bg-destructive/10"
                                    disabled={saving === trip.id}
                                    onClick={() => {
                                      setVoidTrip(trip);
                                      setVoidReason("");
                                    }}
                                  >
                                    Void
                                  </Button>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    className="h-7 text-[11px] px-2.5"
                                    disabled={saving === trip.id}
                                    onClick={() => setSettled(trip.id, true)}
                                  >
                                    Mark settled
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                      {includedTrips.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={6} className="py-10 text-center text-xs text-muted-foreground">
                            No trips found with invoice-included driver bata.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}

          {/* SECTION 5: DIRECT PAYOUT ONLY (EXTRA INCENTIVE / BONUS — NO TRIP BILLS) */}
          {bataSection === "direct_payout" && (
            <div className="space-y-4">
              <Card className="border-border shadow-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-bold">Extra Direct Payout (Incentive / Bonus)</CardTitle>
                  <CardDescription className="text-xs">
                    Use only when paying extra amounts outside of trips (incentives, festival bonus, etc.). Trip bills are managed in &quot;Bata Excluded &amp; Trip Bills&quot;.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    {selectedDriverId === "all" && (
                      <div>
                        <Label className="text-xs">Driver</Label>
                        <select
                          className="mt-1 w-full h-9 rounded-md border text-xs px-2.5 bg-background"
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
                      <Label className="text-xs">Amount (₹)</Label>
                      <Input
                        type="number"
                        min={0}
                        placeholder="Amount ₹"
                        className="mt-1 h-9 text-xs"
                        value={quickDirectAmount}
                        onChange={(e) => setQuickDirectAmount(e.target.value)}
                      />
                    </div>
                    <div className={selectedDriverId === "all" ? "sm:col-span-2" : "sm:col-span-3"}>
                      <Label className="text-xs">Note / Reason</Label>
                      <div className="mt-1 flex gap-2">
                        <Input
                          placeholder="Note (e.g. Incentive / Day bata)"
                          className="h-9 text-xs flex-1"
                          value={quickDirectNote}
                          onChange={(e) => setQuickDirectNote(e.target.value)}
                        />
                        <Button size="sm" className="h-9 text-xs shrink-0" onClick={handleQuickDirectBill}>
                          <Plus className="h-3.5 w-3.5 mr-1" /> Create Bill
                        </Button>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Direct Bonus / Incentive Payouts Only (trip_ids.length === 0) */}
              <Card className="border-border shadow-sm">
                <CardHeader className="pb-3 border-b space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <CardTitle className="text-base font-bold">Direct Payout History (Incentive / Bonus Only)</CardTitle>
                      <CardDescription className="text-xs">
                        Extra non-trip payouts filtered by driver, date range, period &amp; status
                      </CardDescription>
                    </div>
                    <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" onClick={downloadDirectPayoutsPdf}>
                      <Printer className="h-3.5 w-3.5" /> Export Report (PDF)
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-muted-foreground font-semibold mr-1">Period:</span>
                      {(
                        [
                          ["all", "All"],
                          ["week", "This Week"],
                          ["month", "This Month"],
                          ["last_month", "Last Month"],
                        ] as const
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setDirectPeriod(val)}
                          className={`rounded-md px-2.5 py-1 text-xs font-semibold border transition-colors ${directPeriod === val
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-card text-muted-foreground border-border hover:text-foreground"
                            }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1 rounded-md border bg-muted/40 p-1 text-xs">
                      {(
                        [
                          ["all", "All"],
                          ["paid", "Paid"],
                          ["pending", "Pending"],
                        ] as const
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setDirectStatusFilter(val)}
                          className={`rounded px-2.5 py-1 text-xs font-semibold transition-all ${directStatusFilter === val ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                            }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t">
                    <span className="font-semibold text-muted-foreground">{directBills.length} direct bill(s)</span>
                    <div className="flex items-center gap-4">
                      <span className="text-success font-medium">Paid: <b>{inr(directSettled)}</b></span>
                      <span className="text-destructive font-medium">Pending: <b>{inr(directEarned - directSettled)}</b></span>
                      <span className="font-bold text-foreground">Total: {inr(directEarned)}</span>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader className="bg-muted/30">
                        <TableRow>
                          <TableHead className="text-xs font-semibold">Bill Code</TableHead>
                          <TableHead className="text-xs font-semibold">Driver</TableHead>
                          <TableHead className="text-xs font-semibold">Date</TableHead>
                          <TableHead className="text-xs font-semibold">Reason / Note</TableHead>
                          <TableHead className="text-xs font-semibold text-right">Amount</TableHead>
                          <TableHead className="text-xs font-semibold">Status</TableHead>
                          <TableHead className="text-xs font-semibold text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {directBills.map((bill) => (
                          <TableRow key={bill.id} className="text-xs">
                            <TableCell className="font-bold text-primary">{bill.bill_code}</TableCell>
                            <TableCell className="font-medium">{bill.driver_name}</TableCell>
                            <TableCell className="whitespace-nowrap text-muted-foreground">{fmtDT(bill.created_at)}</TableCell>
                            <TableCell className="max-w-[220px] truncate">{bill.note || "Direct incentive / bonus"}</TableCell>
                            <TableCell className="text-right font-bold text-xs">{inr(Number(bill.amount))}</TableCell>
                            <TableCell>
                              <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${bill.status === "paid" ? "bg-success/15 text-success" : "bg-accent text-accent-foreground"}`}>
                                {bill.status}
                              </span>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <Button size="sm" variant="outline" className="h-7 text-xs px-2" onClick={() => openBillViewer(bill)}>
                                  <ImageIcon className="mr-1 h-3.5 w-3.5 text-primary" /> Bill / Edit
                                </Button>
                                <Button size="sm" variant="outline" className="h-7 text-xs px-2" onClick={() => shareBill(bill)}>
                                  <MessageCircle className="mr-1 h-3.5 w-3.5 text-success" /> Share
                                </Button>
                                {bill.status === "pending" ? (
                                  <Button size="sm" className="h-7 text-xs px-2.5" onClick={() => markBillPaid(bill.id)}>
                                    Mark Paid
                                  </Button>
                                ) : (
                                  <Button size="sm" variant="secondary" className="h-7 text-xs px-2" onClick={() => shareBill(bill, true)}>
                                    Receipt
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                        {directBills.length === 0 && (
                          <TableRow>
                            <TableCell colSpan={7} className="py-8 text-center text-xs text-muted-foreground">
                              No extra direct payouts recorded yet.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>

      {/* INVOICE-STYLE DRIVER BATA BILL IMAGE MODAL + EDIT AMOUNT */}
      <Dialog open={!!viewBill} onOpenChange={(open) => { if (!open) setViewBill(null); }}>
        <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between gap-2">
              <span>Driver Bata Bill — {viewBill?.bill_code}</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Download or share this bill as an image, or edit the bata amount before marking as paid.
            </DialogDescription>
          </DialogHeader>

          {viewBill && (() => {
            const linkedTrips = rows.filter((t) => viewBill.trip_ids?.includes(t.id));
            const isPaid = viewBill.status === "paid";
            const liveTotal = linkedTrips.length > 0
              ? linkedTrips.reduce((s, t) => s + Math.max(0, Number(billEditAmounts[t.id] ?? t.driver_bata ?? 0) || 0), 0)
              : Math.max(0, Number(billDirectEditAmount || viewBill.amount || 0) || 0);

            return (
              <div className="space-y-4">
                {/* Printable / Image-Capture Invoice Card */}
                <div ref={billCardRef} className="overflow-hidden rounded-xl border-2 border-ink bg-card text-card-foreground shadow-lg">
                  <div className="flex items-center justify-between bg-ink p-4 text-ink-foreground">
                    <div className="flex items-center gap-2.5">
                      <img src="/raman-cabs-logo.jpg" alt="Raman Cabs" className="h-10 w-14 rounded-lg border border-primary/60 object-cover bg-ink shrink-0" />
                      <div>
                        <div className="font-display text-2xl leading-none text-primary">RAMAN CABS</div>
                        <div className="text-[10px] tracking-widest text-ink-foreground/70 mt-0.5">DRIVER BATA VOUCHER</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-display text-lg">BATA BILL</div>
                      <div className="text-xs font-mono">{viewBill.bill_code}</div>
                      <span className={`mt-1 inline-block rounded px-2 py-0.5 text-[10px] font-bold uppercase ${isPaid ? "bg-success text-success-foreground" : "bg-accent text-accent-foreground"}`}>
                        {viewBill.status}
                      </span>
                    </div>
                  </div>
                  <div className="stripes h-1.5" />

                  <div className="p-4 space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="text-[10px] uppercase text-muted-foreground">Paid To (Driver)</div>
                        <div className="font-bold text-sm">{viewBill.driver_name}</div>
                        {viewBill.driver_phone && <div className="text-muted-foreground">{viewBill.driver_phone}</div>}
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] uppercase text-muted-foreground">Bill Date</div>
                        <div className="font-medium">{fmtDT(viewBill.paid_at || viewBill.created_at)}</div>
                      </div>
                    </div>

                    {linkedTrips.length > 0 ? (
                      <div className="rounded-md border overflow-hidden">
                        <table className="w-full text-xs">
                          <thead className="bg-muted/50 border-b">
                            <tr>
                              <th className="text-left p-2 font-semibold">Trip ID</th>
                              <th className="text-left p-2 font-semibold">Customer &amp; Date</th>
                              <th className="text-right p-2 font-semibold">Bata (₹)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y">
                            {linkedTrips.map((t) => (
                              <tr key={t.id}>
                                <td className="p-2 font-mono font-bold text-primary">{t.trip_code}</td>
                                <td className="p-2">
                                  <div className="font-medium">{t.customer_name}</div>
                                  <div className="text-[10px] text-muted-foreground">{fmtDT(t.end_time || t.created_at)} · {t.distance_km} km</div>
                                </td>
                                <td className="p-2 text-right font-bold">{inr(Number(billEditAmounts[t.id] ?? t.driver_bata ?? 0))}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="rounded-md bg-muted/40 p-3 space-y-1">
                        <div className="text-[10px] uppercase text-muted-foreground">Description</div>
                        <div className="font-medium">{viewBill.note || "Direct driver bata / incentive payout"}</div>
                      </div>
                    )}

                    <div className="flex items-center justify-between rounded-md bg-primary p-3 text-primary-foreground">
                      <span className="font-display text-lg">{isPaid ? "TOTAL PAID" : "TOTAL PAYABLE"}</span>
                      <span className="font-display text-2xl">{inr(liveTotal)}</span>
                    </div>
                  </div>

                  <div className="bg-ink px-4 py-2 text-center text-[10px] text-ink-foreground">
                    {BRAND.name} · Contact {BRAND.contact} · Support {BRAND.support}
                  </div>
                </div>

                {/* Edit Amount Section (Only when bill is still Pending) */}
                {!isPaid && (
                  <div className="rounded-lg border bg-muted/20 p-3 space-y-2.5">
                    <div className="text-xs font-bold text-primary">Edit Bill Amount (Before Marking Paid)</div>
                    {linkedTrips.length > 0 ? (
                      <div className="space-y-2">
                        {linkedTrips.map((t) => (
                          <div key={t.id} className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-mono font-semibold">{t.trip_code} ({t.customer_name})</span>
                            <div className="flex items-center gap-1 w-28">
                              <span>₹</span>
                              <Input
                                type="number"
                                min={0}
                                step="10"
                                className="h-8 text-xs text-right font-bold bg-background"
                                value={billEditAmounts[t.id] ?? String(Number(t.driver_bata || 0))}
                                onChange={(e) => setBillEditAmounts((curr) => ({ ...curr, [t.id]: e.target.value }))}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium">Direct Bill Amount (₹)</span>
                        <Input
                          type="number"
                          min={0}
                          step="10"
                          className="w-32 h-8 text-xs text-right font-bold bg-background"
                          value={billDirectEditAmount}
                          onChange={(e) => setBillDirectEditAmount(e.target.value)}
                        />
                      </div>
                    )}
                    <Button size="sm" variant="outline" className="w-full h-8 text-xs gap-1.5" disabled={savingBillEdit} onClick={saveBillAmountChanges}>
                      <Save className="h-3.5 w-3.5" /> {savingBillEdit ? "Saving…" : `Save Updated Amount (${inr(liveTotal)})`}
                    </Button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={downloadBillImage}>
                    <Download className="h-3.5 w-3.5" /> Save Image
                  </Button>
                  <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={shareBillImage}>
                    <MessageCircle className="h-3.5 w-3.5 text-success" /> Share Image
                  </Button>
                  {!isPaid && (
                    <Button size="sm" className="h-8 text-xs gap-1" onClick={() => { markBillPaid(viewBill.id); setViewBill(null); }}>
                      <BadgeCheck className="h-3.5 w-3.5" /> Mark Paid &amp; Close
                    </Button>
                  )}
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* VOID SETTLED BATA REASON DIALOG */}
      <Dialog open={!!voidTrip} onOpenChange={(open) => { if (!open) { setVoidTrip(null); setVoidReason(""); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-destructive">Void Settled Bata — {voidTrip?.trip_code}</DialogTitle>
            <DialogDescription className="text-xs">
              Enter a reason for voiding this settled bata ({inr(Number(voidTrip?.driver_bata || 0))}). It will be moved back to Pending.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="void-bata-reason" className="text-xs font-semibold">Reason for Void *</Label>
            <Input
              id="void-bata-reason"
              placeholder="e.g. Wrong amount entered / payment reversed"
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
            />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => { setVoidTrip(null); setVoidReason(""); }}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={!voidReason.trim() || saving === voidTrip?.id}
              onClick={async () => {
                if (!voidTrip) return;
                const reason = voidReason.trim();
                await setSettled(voidTrip.id, false, reason);
                setVoidTrip(null);
                setVoidReason("");
              }}
            >
              Confirm Void &amp; Move to Pending
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
  const cabs = useQuery({
    queryKey: ["cab-types"],
    queryFn: async () => (await supabase.from("cab_types").select("*").order("name")).data ?? [],
  });

  const [tripTypes, setTripTypes] = useState<TripTypeConfig[]>(DEFAULT_TRIP_TYPES);
  const [paymentLink, setPaymentLink] = useState("");
  const [qrImage, setQrImage] = useState("");
  const [busy, setBusy] = useState(false);
  const [n, setN] = useState({ name: "", amount: "" });
  const [matrixDirty, setMatrixDirty] = useState(false);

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
      setMatrixDirty(false);
    }
  }, [s.data]);

  async function saveAllSettings(updatedTypes: TripTypeConfig[], updatedLink = paymentLink, updatedQr = qrImage) {
    setBusy(true);
    const { error } = await persistTripTypeConfigs(updatedTypes, updatedLink, updatedQr);
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return false;
    }
    setMatrixDirty(false);
    toast.success("Charges & Payment settings saved");
    qc.invalidateQueries({ queryKey: ["settings"] });
    return true;
  }

  function updateMatrixRate(tripIdx: number, cabId: string, field: keyof CarTypeRate, raw: string) {
    setTripTypes((prev) =>
      prev.map((tt, idx) =>
        idx === tripIdx
          ? { ...tt, car_rates: updateCarRateField(tt.car_rates, cabId, field, raw) }
          : tt
      )
    );
    setMatrixDirty(true);
  }

  function openAddModal() {
    setEditingIndex(null);
    setTripChargeDraft({ name: "", amount: "" });
    setFormDraft({
      id: `type_${Date.now()}`,
      name: "",
      rate_per_km: 14,
      car_rates: {},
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
      car_rates: existing.car_rates ? { ...existing.car_rates } : {},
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
      toast.error("Default minimum fare: enter both minimum distance and fixed fare, or set both to 0");
      return;
    }

    const carRatesEntries = Object.entries(formDraft.car_rates || {});
    for (const [cabId, cr] of carRatesEntries) {
      const minKm = cr.minimum_km ?? formDraft.minimum_km;
      const minFare = cr.minimum_fare ?? formDraft.minimum_fare;
      if ((minKm > 0) !== (minFare > 0)) {
        const cabName = cabs.data?.find((c) => c.id === cabId)?.name || "car";
        toast.error(`For ${cabName}: enter both minimum distance and fixed fare, or set both to 0`);
        return;
      }
    }

    const firstConfigured = carRatesEntries.find(([, cr]) => (cr.rate_per_km ?? 0) > 0)?.[1];
    const normalizedDraft: TripTypeConfig = {
      ...formDraft,
      name: formDraft.name.trim(),
      rate_per_km: formDraft.rate_per_km > 0 ? formDraft.rate_per_km : firstConfigured?.rate_per_km ?? 0,
      minimum_km: formDraft.minimum_km,
      minimum_fare: formDraft.minimum_fare,
    };

    let updated: TripTypeConfig[];
    if (editingIndex !== null) {
      updated = tripTypes.map((t, idx) => (idx === editingIndex ? normalizedDraft : t));
    } else {
      updated = [...tripTypes, { ...normalizedDraft, id: `type_${Date.now()}` }];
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
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>Default rate:</span>
                      <span className="font-mono font-medium text-foreground">
                        {inr(tt.rate_per_km)}/km
                        {tt.minimum_km > 0 ? ` · Min ${tt.minimum_km}km=${inr(tt.minimum_fare)}` : ""}
                      </span>
                    </div>
                    {cabs.data && cabs.data.length > 0 ? (
                      <div className="rounded-md bg-muted/30 p-2 space-y-1 border border-border/50">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Car Type Rates (per km, min fare &amp; bata)
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {cabs.data.map((cab) => {
                            const eff = getEffectiveTripRates(tt, cab.id);
                            const cr = tt.car_rates?.[cab.id];
                            const hasCustom = eff.isCarRateApplied;
                            return (
                              <span
                                key={cab.id}
                                className={`text-[11px] px-1.5 py-0.5 rounded border font-mono ${hasCustom
                                  ? "bg-primary/10 text-primary border-primary/30 font-semibold"
                                  : "bg-card text-muted-foreground border-border"
                                  }`}
                              >
                                {cab.name}: {inr(eff.rate_per_km)}/km
                                {eff.minimum_km > 0 ? ` (${eff.minimum_km}km=${inr(eff.minimum_fare)})` : ""}
                                {tt.driver_bata_enabled && cr?.driver_bata_value != null ? ` · Bata ${inr(cr.driver_bata_value)}` : ""}
                                {!hasCustom ? " · default" : ""}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-muted-foreground italic">No car types added yet.</div>
                    )}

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

          {/* Quick Rate per km Matrix: Every Car Type × Every Trip Type */}
          {cabs.data && cabs.data.length > 0 && (
            <div className="rounded-xl border bg-muted/15 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold flex items-center gap-1.5 text-foreground">
                    <Car className="h-4 w-4 text-primary" /> Quick Rate Matrix (₹/km by Car Type &amp; Trip Type)
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    Update rate per km for Outstation, Local, Day rent, and all other trip types per car in one place. Leave blank to use the trip type&apos;s default rate.
                  </p>
                </div>
                <Button
                  size="sm"
                  disabled={busy || !matrixDirty}
                  onClick={() => saveAllSettings(tripTypes)}
                  className="gap-1.5"
                >
                  <Save className="h-3.5 w-3.5" />
                  {matrixDirty ? "Save Matrix Rates" : "All Rates Saved"}
                </Button>
              </div>
              <div className="overflow-x-auto rounded-lg border bg-card">
                <Table>
                  <TableHeader className="bg-muted/40">
                    <TableRow>
                      <TableHead className="text-xs font-bold min-w-[160px]">Car Type</TableHead>
                      {tripTypes.map((tt) => (
                        <TableHead key={tt.id} className="text-xs font-bold min-w-[130px]">
                          <div>{tt.name}</div>
                          <div className="text-[10px] font-normal text-muted-foreground">
                            Default: {inr(tt.rate_per_km)}/km
                          </div>
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {cabs.data.map((cab) => (
                      <TableRow key={cab.id}>
                        <TableCell className="text-xs">
                          <div className="font-semibold">{cab.name}{cab.model ? ` · ${cab.model}` : ""}</div>
                          <div className="text-[10px] text-muted-foreground">
                            {cab.seats} seats · {cab.ac ? "AC" : "Non-AC"}{!cab.active ? " · Inactive" : ""}
                          </div>
                        </TableCell>
                        {tripTypes.map((tt, tIdx) => {
                          const cr = tt.car_rates?.[cab.id];
                          return (
                            <TableCell key={tt.id} className="py-2">
                              <div className="flex items-center gap-1">
                                <span className="text-xs text-muted-foreground">₹</span>
                                <Input
                                  type="number"
                                  min={0}
                                  step="0.5"
                                  className="h-8 w-24 text-xs font-mono text-right"
                                  placeholder={String(tt.rate_per_km)}
                                  value={cr?.rate_per_km != null && cr.rate_per_km > 0 ? cr.rate_per_km : ""}
                                  onChange={(e) => updateMatrixRate(tIdx, cab.id, "rate_per_km", e.target.value)}
                                />
                                <span className="text-[10px] text-muted-foreground">/km</span>
                              </div>
                            </TableCell>
                          );
                        })}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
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
                    className="inline-flex items-center gap-1.5 cursor-pointer rounded-md bg-secondary px-3 py-2 text-sm font-medium text-white hover:bg-secondary/80 transition-colors"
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
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingIndex !== null ? `Edit: ${formDraft.name}` : "Add New Trip Type"}</DialogTitle>
            <DialogDescription>
              Set pricing rules, car-wise rate per km, minimum distance, and driver bata policy for this trip type.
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

            <div className="flex items-center justify-between rounded-lg border bg-muted/20 p-3">
              <div>
                <Label className="text-sm font-medium">Return trip (Up &amp; Down)</Label>
                <p className="text-xs text-muted-foreground">{formDraft.up_down ? "2× km by default" : "One-way by default"}</p>
              </div>
              <Switch
                checked={formDraft.up_down}
                onCheckedChange={(v) => setFormDraft({ ...formDraft, up_down: v })}
              />
            </div>

            {/* Default fallback rates for cars without an explicit override */}
            <div className="rounded-lg border bg-muted/20 p-3 space-y-2">
              <div>
                <Label className="text-sm font-medium">Default Rate &amp; Minimum Fare (Fallback)</Label>
                <p className="text-xs text-muted-foreground">
                  Used for any car type where you haven&apos;t set a custom rate below.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <Label className="text-[10px] text-muted-foreground">Default ₹ / km</Label>
                  <Input
                    type="number"
                    min={0}
                    step="0.5"
                    className="h-8 text-xs font-mono mt-0.5"
                    value={formDraft.rate_per_km}
                    onChange={(e) => setFormDraft({ ...formDraft, rate_per_km: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <Label className="text-[10px] text-muted-foreground">Min dist (km)</Label>
                  <Input
                    type="number"
                    min={0}
                    className="h-8 text-xs font-mono mt-0.5"
                    value={formDraft.minimum_km}
                    onChange={(e) => setFormDraft({ ...formDraft, minimum_km: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <Label className="text-[10px] text-muted-foreground">Fixed fare (₹)</Label>
                  <Input
                    type="number"
                    min={0}
                    className="h-8 text-xs font-mono mt-0.5"
                    value={formDraft.minimum_fare}
                    onChange={(e) => setFormDraft({ ...formDraft, minimum_fare: Number(e.target.value) })}
                  />
                </div>
              </div>
            </div>

            {/* Car Type Wise Rate per km, Minimum Distance, Fixed Fare & Bata */}
            <div className="rounded-lg border bg-muted/20 p-3 space-y-2.5">
              <div>
                <Label className="text-sm font-medium flex items-center gap-1.5">
                  <Car className="h-4 w-4 text-primary" /> Rate, Minimum Fare &amp; Bata by Car Type (₹)
                </Label>
                <p className="text-xs text-muted-foreground">
                  Set custom rate/km, minimum distance, fixed fare{formDraft.driver_bata_enabled ? " & driver bata" : ""} for each car type on {formDraft.name || "this trip type"}. Leave blank to use the default above.
                </p>
              </div>
              {cabs.data && cabs.data.length > 0 ? (
                <div className="space-y-2.5">
                  {cabs.data.map((cab) => {
                    const cr = formDraft.car_rates?.[cab.id] || {};
                    const updateCarField = (field: keyof CarTypeRate, raw: string) => {
                      setFormDraft({
                        ...formDraft,
                        car_rates: updateCarRateField(formDraft.car_rates, cab.id, field, raw),
                      });
                    };
                    const effRate = cr.rate_per_km ?? formDraft.rate_per_km;
                    const effMinKm = cr.minimum_km ?? formDraft.minimum_km;
                    const effMinFare = cr.minimum_fare ?? formDraft.minimum_fare;

                    return (
                      <div key={cab.id} className="rounded-md border bg-card p-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-xs font-semibold truncate">
                            {cab.name}{cab.model ? ` · ${cab.model}` : ""}
                          </div>
                          <div className="text-[10px] text-muted-foreground shrink-0">
                            {cab.seats} seats · {cab.ac ? "AC" : "Non-AC"}{!cab.active ? " · Inactive" : ""}
                          </div>
                        </div>
                        <div className={`grid gap-2 ${formDraft.driver_bata_enabled ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
                          <div>
                            <Label className="text-[10px] text-muted-foreground">Rate / km (₹)</Label>
                            <Input
                              type="number"
                              min={0}
                              step="0.5"
                              className="h-8 text-xs font-mono mt-0.5"
                              placeholder={String(formDraft.rate_per_km)}
                              value={cr.rate_per_km != null && cr.rate_per_km > 0 ? cr.rate_per_km : ""}
                              onChange={(e) => updateCarField("rate_per_km", e.target.value)}
                            />
                          </div>
                          <div>
                            <Label className="text-[10px] text-muted-foreground">Min dist (km)</Label>
                            <Input
                              type="number"
                              min={0}
                              className="h-8 text-xs font-mono mt-0.5"
                              placeholder={String(formDraft.minimum_km)}
                              value={cr.minimum_km != null ? cr.minimum_km : ""}
                              onChange={(e) => updateCarField("minimum_km", e.target.value)}
                            />
                          </div>
                          <div>
                            <Label className="text-[10px] text-muted-foreground">Fixed fare (₹)</Label>
                            <Input
                              type="number"
                              min={0}
                              className="h-8 text-xs font-mono mt-0.5"
                              placeholder={String(formDraft.minimum_fare)}
                              value={cr.minimum_fare != null ? cr.minimum_fare : ""}
                              onChange={(e) => updateCarField("minimum_fare", e.target.value)}
                            />
                          </div>
                          {formDraft.driver_bata_enabled && (
                            <div>
                              <Label className="text-[10px] text-muted-foreground">Driver Bata (₹)</Label>
                              <Input
                                type="number"
                                min={0}
                                className="h-8 text-xs font-mono mt-0.5"
                                placeholder={String(formDraft.driver_bata_value)}
                                value={cr.driver_bata_value != null ? cr.driver_bata_value : ""}
                                onChange={(e) => updateCarField("driver_bata_value", e.target.value)}
                              />
                            </div>
                          )}
                        </div>
                        {effMinKm > 0 && effMinFare > 0 && (
                          <div className="text-[10px] text-muted-foreground">
                            First {effMinKm} km fixed at {inr(effMinFare)}, then {inr(effRate)}/km beyond.
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground italic">
                  No car types found. Add cars in the "Cab types" tab to set per-car rates.
                </p>
              )}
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
  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: async () => (await supabase.from("settings").select("*").eq("id", 1).single()).data,
  });
  const tripTypes = parseTripTypes(settingsQuery.data?.trip_type_configs);

  const [draft, setDraft] = useState({ name: "", model: "", seats: "4", ac: true, features: "", cost: "0" });
  const [draftRates, setDraftRates] = useState<Record<string, CarTypeRate>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState({ name: "", model: "", seats: "4", ac: true, features: "", cost: "0" });
  const [editRates, setEditRates] = useState<Record<string, CarTypeRate>>({});

  async function saveCabTripRates(cabId: string, ratesByTripTypeId: Record<string, CarTypeRate>): Promise<boolean> {
    if (!settingsQuery.data) return true;
    const updatedTypes = tripTypes.map((tt) => {
      const nextCarRates: Record<string, CarTypeRate> = { ...(tt.car_rates || {}) };
      const override = ratesByTripTypeId[tt.id];
      const cleaned: CarTypeRate = {};
      if (override?.rate_per_km != null && override.rate_per_km > 0) cleaned.rate_per_km = override.rate_per_km;
      if (override?.minimum_km != null && override.minimum_km >= 0) cleaned.minimum_km = override.minimum_km;
      if (override?.minimum_fare != null && override.minimum_fare >= 0) cleaned.minimum_fare = override.minimum_fare;
      if (override?.driver_bata_value != null && override.driver_bata_value >= 0) cleaned.driver_bata_value = override.driver_bata_value;

      if (Object.keys(cleaned).length > 0) {
        nextCarRates[cabId] = cleaned;
      } else {
        delete nextCarRates[cabId];
      }
      if (Object.keys(nextCarRates).length > 0) {
        return { ...tt, car_rates: nextCarRates };
      }
      const { car_rates: _removed, ...rest } = tt;
      return rest;
    });

    const link = settingsQuery.data.default_payment_link || "";
    const qr = getStoredQr(settingsQuery.data as Record<string, unknown>);
    const { error } = await persistTripTypeConfigs(updatedTypes, link, qr);
    if (error) {
      toast.error(`Cab saved, but failed to update rates: ${error.message}`);
      return false;
    }
    qc.invalidateQueries({ queryKey: ["settings"] });
    return true;
  }

  function updateTripRateDraft(
    setter: React.Dispatch<React.SetStateAction<Record<string, CarTypeRate>>>,
    tripTypeId: string,
    field: keyof CarTypeRate,
    raw: string
  ) {
    setter((prev) => {
      const next = { ...prev };
      const current: CarTypeRate = { ...(next[tripTypeId] || {}) };
      if (raw.trim() === "") {
        delete current[field];
      } else {
        const num = Number(raw);
        if (field === "rate_per_km" && (isNaN(num) || num <= 0)) {
          delete current[field];
        } else if (!isNaN(num) && num >= 0) {
          current[field] = num;
        }
      }
      if (Object.keys(current).length === 0) {
        delete next[tripTypeId];
      } else {
        next[tripTypeId] = current;
      }
      return next;
    });
  }

  async function update(id: string, patch: { name?: string; model?: string; seats?: number; ac?: boolean; features?: string; cost?: number; active?: boolean }): Promise<boolean> {
    const { error } = await supabase.from("cab_types").update(patch).eq("id", id);
    if (error) { toast.error(error.message); return false; }
    qc.invalidateQueries({ queryKey: ["cab-types"] });
    qc.invalidateQueries({ queryKey: ["cab-types-active"] });
    return true;
  }

  async function addCab(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim()) return;
    for (const tt of tripTypes) {
      const cr = draftRates[tt.id];
      if (!cr) continue;
      const minKm = cr.minimum_km ?? tt.minimum_km;
      const minFare = cr.minimum_fare ?? tt.minimum_fare;
      if ((minKm > 0) !== (minFare > 0)) {
        toast.error(`For ${tt.name}: enter both minimum distance and fixed fare, or set both to 0`);
        return;
      }
    }
    const { data, error } = await supabase
      .from("cab_types")
      .insert({
        name: draft.name.trim(),
        model: draft.model.trim(),
        seats: Math.max(1, Number(draft.seats) || 1),
        ac: draft.ac,
        features: draft.features.trim(),
        cost: Math.max(0, Number(draft.cost) || 0),
      })
      .select("id")
      .single();
    if (error) { toast.error(error.message); return; }
    if (data?.id && Object.keys(draftRates).length > 0) {
      await saveCabTripRates(data.id, draftRates);
    }
    setDraft({ name: "", model: "", seats: "4", ac: true, features: "", cost: "0" });
    setDraftRates({});
    toast.success("Cab type & rates added");
    qc.invalidateQueries({ queryKey: ["cab-types"] });
    qc.invalidateQueries({ queryKey: ["cab-types-active"] });
  }

  async function removeCab(id: string) {
    const { error } = await supabase.from("cab_types").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    if (settingsQuery.data) {
      const hasRef = tripTypes.some((tt) => tt.car_rates && id in tt.car_rates);
      if (hasRef) {
        const cleanedTypes = tripTypes.map((tt) => {
          if (!tt.car_rates || !(id in tt.car_rates)) return tt;
          const next = { ...tt.car_rates };
          delete next[id];
          if (Object.keys(next).length > 0) {
            return { ...tt, car_rates: next };
          }
          const { car_rates: _removed, ...rest } = tt;
          return rest;
        });
        await persistTripTypeConfigs(
          cleanedTypes,
          settingsQuery.data.default_payment_link || "",
          getStoredQr(settingsQuery.data as Record<string, unknown>)
        );
        qc.invalidateQueries({ queryKey: ["settings"] });
      }
    }
    toast.success("Cab type removed");
    qc.invalidateQueries({ queryKey: ["cab-types"] });
    qc.invalidateQueries({ queryKey: ["cab-types-active"] });
  }

  function renderTripRateInputs(
    ratesMap: Record<string, CarTypeRate>,
    setter: React.Dispatch<React.SetStateAction<Record<string, CarTypeRate>>>
  ) {
    return (
      <div className="sm:col-span-2 lg:col-span-3 rounded-lg border bg-muted/20 p-3 space-y-2.5">
        <div>
          <Label className="text-xs font-bold uppercase tracking-wider text-primary">
            Trip Type Rates for this Car (Outstation, Local, etc.)
          </Label>
          <p className="text-[11px] text-muted-foreground">
            Customize rate/km, minimum fare &amp; driver bata per trip type. Leave blank to use the trip type&apos;s default rate.
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {tripTypes.map((tt) => {
            const cr = ratesMap[tt.id] || {};
            return (
              <div key={tt.id} className="rounded-md border bg-card p-2.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">{tt.name}</span>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    Default: {inr(tt.rate_per_km)}/km
                  </span>
                </div>
                <div className={`grid gap-2 ${tt.driver_bata_enabled ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
                  <div>
                    <Label className="text-[10px] text-muted-foreground">Rate/km</Label>
                    <Input
                      type="number"
                      min={0}
                      step="0.5"
                      className="h-8 text-xs font-mono mt-0.5"
                      placeholder={String(tt.rate_per_km)}
                      value={cr.rate_per_km != null && cr.rate_per_km > 0 ? cr.rate_per_km : ""}
                      onChange={(e) => updateTripRateDraft(setter, tt.id, "rate_per_km", e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] text-muted-foreground">Min km</Label>
                    <Input
                      type="number"
                      min={0}
                      className="h-8 text-xs font-mono mt-0.5"
                      placeholder={String(tt.minimum_km)}
                      value={cr.minimum_km != null ? cr.minimum_km : ""}
                      onChange={(e) => updateTripRateDraft(setter, tt.id, "minimum_km", e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] text-muted-foreground">Fixed ₹</Label>
                    <Input
                      type="number"
                      min={0}
                      className="h-8 text-xs font-mono mt-0.5"
                      placeholder={String(tt.minimum_fare)}
                      value={cr.minimum_fare != null ? cr.minimum_fare : ""}
                      onChange={(e) => updateTripRateDraft(setter, tt.id, "minimum_fare", e.target.value)}
                    />
                  </div>
                  {tt.driver_bata_enabled && (
                    <div>
                      <Label className="text-[10px] text-muted-foreground">Bata ₹</Label>
                      <Input
                        type="number"
                        min={0}
                        className="h-8 text-xs font-mono mt-0.5"
                        placeholder={String(tt.driver_bata_value)}
                        value={cr.driver_bata_value != null ? cr.driver_bata_value : ""}
                        onChange={(e) => updateTripRateDraft(setter, tt.id, "driver_bata_value", e.target.value)}
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pt-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-3xl font-normal">Cab types</CardTitle>
          <CardDescription>
            Manage cars and set car-specific rates (Outstation, Local, Day rent, etc.) directly for each car.
          </CardDescription>
        </CardHeader>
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
                  {renderTripRateInputs(editRates, setEditRates)}
                  <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-3">
                    <Button type="button" size="sm" onClick={async () => {
                      if (!editDraft.name.trim()) { toast.error("Enter a cab name"); return; }
                      for (const tt of tripTypes) {
                        const cr = editRates[tt.id];
                        if (!cr) continue;
                        const minKm = cr.minimum_km ?? tt.minimum_km;
                        const minFare = cr.minimum_fare ?? tt.minimum_fare;
                        if ((minKm > 0) !== (minFare > 0)) {
                          toast.error(`For ${tt.name}: enter both minimum distance and fixed fare, or set both to 0`);
                          return;
                        }
                      }
                      const ok = await update(cab.id, {
                        name: editDraft.name.trim(),
                        model: editDraft.model.trim(),
                        seats: Math.max(1, Number(editDraft.seats) || 1),
                        ac: editDraft.ac,
                        features: editDraft.features.trim(),
                        cost: Math.max(0, Number(editDraft.cost) || 0),
                      });
                      if (ok) {
                        await saveCabTripRates(cab.id, editRates);
                        toast.success("Cab details & trip rates saved");
                        setEditingId(null);
                      }
                    }}><Save className="h-4 w-4" />Save changes</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setEditingId(null)}>Cancel edit</Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="font-semibold">{cab.name}{cab.model ? ` · ${cab.model}` : ""}</div>
                    <div className="text-sm text-muted-foreground">{cab.seats} seater · {cab.ac ? "AC" : "Non-AC"} · {cab.features || "No extra features"}</div>
                    <div className="font-semibold text-sm">Fixed price: {inr(Number(cab.cost))}</div>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {tripTypes.map((tt) => {
                        const eff = getEffectiveTripRates(tt, cab.id);
                        const cr = tt.car_rates?.[cab.id];
                        return (
                          <span
                            key={tt.id}
                            className={`text-[11px] px-1.5 py-0.5 rounded border font-mono ${eff.isCarRateApplied
                              ? "bg-primary/10 text-primary border-primary/30 font-semibold"
                              : "bg-muted/40 text-muted-foreground border-border"
                              }`}
                          >
                            {tt.name}: {inr(eff.rate_per_km)}/km
                            {eff.minimum_km > 0 ? ` (${eff.minimum_km}km=${inr(eff.minimum_fare)})` : ""}
                            {tt.driver_bata_enabled && cr?.driver_bata_value != null ? ` · Bata ${inr(cr.driver_bata_value)}` : ""}
                            {!eff.isCarRateApplied ? " · default" : ""}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch checked={cab.active} onCheckedChange={(active) => update(cab.id, { active })} aria-label={`Make ${cab.name} ${cab.active ? "unavailable" : "available"}`} />
                    <Button type="button" variant="outline" size="sm" onClick={() => {
                      setEditDraft({ name: cab.name, model: cab.model, seats: String(cab.seats), ac: cab.ac, features: cab.features, cost: String(cab.cost) });
                      const initialRates: Record<string, CarTypeRate> = {};
                      tripTypes.forEach((tt) => {
                        if (tt.car_rates?.[cab.id]) {
                          initialRates[tt.id] = { ...tt.car_rates[cab.id] };
                        }
                      });
                      setEditRates(initialRates);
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
            {renderTripRateInputs(draftRates, setDraftRates)}
            <Button className="sm:col-span-2 lg:col-span-3" type="submit"><Car className="mr-1 h-4 w-4" />Add cab</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
