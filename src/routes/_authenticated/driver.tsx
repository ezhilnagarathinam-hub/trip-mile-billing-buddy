import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Play, Square, Receipt, Clock, Users, MapPin, Car, User, Gauge, Compass, CreditCard, Route as RouteIcon, Search, FileText, Phone, Hash, ShieldCheck, HelpCircle, ArrowRight, Calendar, List, Layers, Wallet, Banknote, Camera, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { useMe } from "@/hooks/use-auth";
import { AppHeader } from "@/components/AppHeader";
import { PlaceInput, type Place } from "@/components/PlaceInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getPosition, reverseGeocode, roadRoute } from "@/lib/geo";
import { fmtDT, fmtDur, inr, statusStyle, groupTripsByDay } from "@/lib/format";
import { DEFAULT_TRIP_TYPES, parseTripTypes, getEffectiveTripRates, compressImage } from "@/lib/trip-types";
import { uploadOdometerPhoto } from "@/lib/odometer-storage";

export const Route = createFileRoute("/_authenticated/driver")({
  head: () => ({ meta: [
    { title: "Driver Trips — Raman Cabs" },
    { name: "description", content: "Record customer trips, track their routes and prepare invoices." },
    { property: "og:title", content: "Driver Trips — Raman Cabs" },
    { property: "og:description", content: "Record customer trips, track their routes and prepare invoices." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: DriverPage,
});

function DriverPage() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"list" | "day" | "trip">("list");

  const trips = useQuery({
    queryKey: ["my-trips", me?.user.id],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await supabase.from("trips").select("*").eq("driver_id", me!.user.id).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  if (!me) return null;
  const status = me.profile?.status;
  const ongoing = trips.data?.find((t) => t.status === "ongoing");

  // Summary Metrics calculations
  const allTrips = trips.data ?? [];
  const totalTrips = allTrips.length;
  const totalDistance = allTrips.reduce((acc, t) => acc + Number(t.distance_km || 0), 0);
  const totalAmount = allTrips.reduce((acc, t) => acc + Number(t.total_amount || 0), 0);
  const totalBata = allTrips.reduce((acc, t) => acc + Number(t.driver_bata || 0), 0);

  // Filtered trips list
  const filteredTrips = allTrips.filter((t) => {
    const matchesStatus = statusFilter === "all" || t.status === statusFilter;
    const q = search.toLowerCase().trim();
    const matchesSearch = !q ||
      t.trip_code.toLowerCase().includes(q) ||
      t.customer_name.toLowerCase().includes(q) ||
      t.customer_phone.includes(q) ||
      (t.vehicle_no && t.vehicle_no.toLowerCase().includes(q)) ||
      (t.start_address && t.start_address.toLowerCase().includes(q)) ||
      (t.end_address && t.end_address.toLowerCase().includes(q));
    return matchesStatus && matchesSearch;
  });

  const dayGroups = groupTripsByDay(filteredTrips);

  return (
    <div className="min-h-screen pb-12">
      <AppHeader title="Driver Dashboard" name={me.profile?.full_name || me.user.email} backTo="/" />
      <main className="mx-auto max-w-4xl space-y-6 p-4">
        {status !== "approved" ? (
          <Card><CardContent className="py-10 text-center">
            <h2 className="text-3xl">{status === "rejected" ? "Account rejected" : "Waiting for approval"}</h2>
            <p className="mt-2 text-muted-foreground">{status === "rejected" ? "Please contact Raman Cabs admin." : "The admin needs to approve your account before you can start trips."}</p>
          </CardContent></Card>
        ) : (
          <>
            {/* Top KPI Metrics Bar */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Card className="border-l-4 border-l-primary bg-card/60 backdrop-blur-sm">
                <CardContent className="p-3.5">
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span className="text-xs font-medium uppercase tracking-wider">Total Trips</span>
                    <Compass className="h-4 w-4 text-primary" />
                  </div>
                  <div className="mt-1 text-2xl font-bold">{totalTrips}</div>
                  <p className="text-[11px] text-muted-foreground">Trips taken so far</p>
                </CardContent>
              </Card>

              <Card className="border-l-4 border-l-primary bg-card/60 backdrop-blur-sm">
                <CardContent className="p-3.5">
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span className="text-xs font-medium uppercase tracking-wider">Distance</span>
                    <Gauge className="h-4 w-4 text-primary" />
                  </div>
                  <div className="mt-1 text-2xl font-bold">{totalDistance.toFixed(1)} <span className="text-sm font-normal text-muted-foreground">km</span></div>
                  <p className="text-[11px] text-muted-foreground">Road distance driven</p>
                </CardContent>
              </Card>

              <Card className="border-l-4 border-l-primary bg-card/60 backdrop-blur-sm">
                <CardContent className="p-3.5">
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span className="text-xs font-medium uppercase tracking-wider">Trip Amount</span>
                    <CreditCard className="h-4 w-4 text-primary" />
                  </div>
                  <div className="mt-1 text-2xl font-bold text-primary">{inr(totalAmount)}</div>
                  <p className="text-[11px] text-muted-foreground">Gross trip volume</p>
                </CardContent>
              </Card>

              <Card className="border-l-4 border-l-success bg-card/60 backdrop-blur-sm">
                <CardContent className="p-3.5">
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span className="text-xs font-medium uppercase tracking-wider">Driver Bata</span>
                    <Users className="h-4 w-4 text-success" />
                  </div>
                  <div className="mt-1 text-2xl font-bold text-success">{inr(totalBata)}</div>
                  <p className="text-[11px] text-muted-foreground">Allocated bata payout</p>
                </CardContent>
              </Card>
            </div>

            <Tabs defaultValue="trips" className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <TabsList className="grid grid-cols-3 w-full sm:w-auto">
                  <TabsTrigger value="trips" className="gap-1.5"><RouteIcon className="h-4 w-4" />Trips &amp; Operations</TabsTrigger>
                  <TabsTrigger value="history" className="gap-1.5"><Clock className="h-4 w-4" />Trip History ({allTrips.length})</TabsTrigger>
                  <TabsTrigger value="profile" className="gap-1.5"><User className="h-4 w-4" />Driver Profile</TabsTrigger>
                </TabsList>
                <Button asChild variant="secondary" size="sm" className="shrink-0"><Link to="/invoice"><Receipt className="mr-1.5 h-4 w-4" />Completed Trips Invoicing</Link></Button>
              </div>

              {/* Tab 1: Trips and Active Operations */}
              <TabsContent value="trips" className="space-y-6">
                {ongoing ? (
                  <OngoingTrip trip={ongoing} onDone={() => qc.invalidateQueries({ queryKey: ["my-trips"] })} />
                ) : (
                  <NewTrip driverId={me.user.id} driverName={me.profile?.full_name ?? ""} onDone={() => qc.invalidateQueries({ queryKey: ["my-trips"] })} />
                )}
              </TabsContent>

              {/* Tab 2: Trip History */}
              <TabsContent value="history" className="space-y-4">
                <Card>
                  <CardHeader>
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <CardTitle className="text-2xl font-normal">My Trip History</CardTitle>
                        <CardDescription>All trips assigned to and driven by you</CardDescription>
                      </div>
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                        {["all", "ongoing", "completed", "invoiced", "paid"].map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setStatusFilter(st)}
                            className={`rounded px-2.5 py-1 uppercase text-[11px] font-semibold transition-colors ${
                              statusFilter === st ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/80"
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="relative">
                      <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        className="pl-9 bg-background"
                        placeholder="Search by trip code, customer name, mobile, vehicle plate or location…"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                    </div>

                    {/* View Switcher: Whole List, Day-wise, Trip-wise */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                      <div className="flex items-center gap-1 rounded-md border bg-muted/40 p-1 text-xs">
                        <button
                          type="button"
                          onClick={() => setViewMode("list")}
                          className={`flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold transition-all ${
                            viewMode === "list" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <List className="h-3.5 w-3.5" /> Whole List
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode("day")}
                          className={`flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold transition-all ${
                            viewMode === "day" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <Calendar className="h-3.5 w-3.5" /> Day-wise
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode("trip")}
                          className={`flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold transition-all ${
                            viewMode === "trip" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <Layers className="h-3.5 w-3.5" /> Trip Cards
                        </button>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Showing <b>{filteredTrips.length}</b> of <b>{allTrips.length}</b> rides
                      </div>
                    </div>

                    {filteredTrips.length === 0 && (
                      <p className="text-center py-6 text-muted-foreground text-sm">
                        {allTrips.length === 0 ? "No trips taken yet. Start your first trip above!" : "No trips match the selected filter or search."}
                      </p>
                    )}

                    {/* Mode 1: Whole List View */}
                    {viewMode === "list" && (
                      <div className="space-y-2.5">
                        {filteredTrips.map((t) => (
                          <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3.5 shadow-sm hover:border-primary/40 transition-colors">
                            <div className="space-y-1">
                              <div className="font-semibold flex items-center gap-2 flex-wrap">
                                <span className="font-mono text-primary font-bold">{t.trip_code}</span>
                                <span>· {t.customer_name}</span>
                                <span className="text-muted-foreground text-xs font-normal">({t.customer_phone})</span>
                                {t.trip_type && <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary">{t.trip_type}</span>}
                                {t.vehicle_no && <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-mono font-medium">{t.vehicle_no}</span>}
                              </div>
                              <div className="text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5">
                                <span>🕒 {fmtDT(t.start_time)}</span>
                                <span>📏 {t.distance_km} km</span>
                                {t.start_odometer != null && t.end_odometer != null && (
                                  <span className="font-mono text-[11px] text-foreground/80">Odo: {t.start_odometer} ➔ {t.end_odometer} km</span>
                                )}
                                <span>⏱ {fmtDur(t.duration_min)}</span>
                                {Number(t.driver_bata) > 0 && <span className="text-success font-medium">Bata: {inr(Number(t.driver_bata))}</span>}
                                {Number(t.advance_amount) > 0 && <span className="text-primary font-semibold">Advance: {inr(Number(t.advance_amount))}</span>}
                              </div>
                              {t.start_address && (
                                <div className="text-[11px] text-muted-foreground truncate max-w-md">
                                  📍 {t.start_address} {t.end_address ? `➔ ${t.end_address}` : ""}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <span className={`rounded px-2 py-0.5 text-xs font-semibold uppercase ${statusStyle[t.status] ?? "bg-muted text-foreground"}`}>{t.status}</span>
                              {Number(t.total_amount) > 0 && <span className="font-semibold text-base">{inr(Number(t.total_amount))}</span>}
                              {t.status !== "ongoing" && (
                                <Button size="sm" asChild variant="outline">
                                  <Link to="/invoice/$tripId" params={{ tripId: t.id }}>
                                    Invoice <ArrowRight className="ml-1 h-3.5 w-3.5" />
                                  </Link>
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Mode 2: Day-wise Grouped View */}
                    {viewMode === "day" && (
                      <div className="space-y-4">
                        {dayGroups.map((day) => (
                          <div key={day.dateKey} className="rounded-xl border overflow-hidden shadow-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/60 p-3 border-b">
                              <div className="font-semibold flex items-center gap-2">
                                <Calendar className="h-4 w-4 text-primary" />
                                <span>{day.displayDate}</span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-3 text-xs">
                                <span><b>{day.trips.length}</b> ride(s)</span>
                                <span><b>{day.totalKm.toFixed(1)}</b> km driven</span>
                                <span className="font-semibold text-primary">{inr(day.totalAmount)}</span>
                                {day.totalBata > 0 && <span className="text-success font-semibold">Bata: {inr(day.totalBata)}</span>}
                              </div>
                            </div>
                            <div className="divide-y p-1">
                              {day.trips.map((t) => (
                                <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 hover:bg-muted/20 transition-colors">
                                  <div>
                                    <div className="font-medium text-sm flex items-center gap-2">
                                      <span className="font-mono text-primary font-bold">{t.trip_code}</span>
                                      <span>{t.customer_name}</span>
                                      <span className="text-xs text-muted-foreground">{t.customer_phone}</span>
                                      {t.trip_type && <span className="rounded bg-primary/10 px-1.5 py-0.2 text-[10px] text-primary">{t.trip_type}</span>}
                                    </div>
                                    <div className="text-xs text-muted-foreground flex gap-3 pt-0.5">
                                      <span>🕒 {new Date(t.start_time || t.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                                      <span>📏 {t.distance_km} km</span>
                                      {t.start_odometer != null && t.end_odometer != null && <span>🚗 Odo: {t.start_odometer} - {t.end_odometer} km</span>}
                                      {Number(t.driver_bata) > 0 && <span className="text-success">Bata: {inr(Number(t.driver_bata))}</span>}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${statusStyle[t.status] ?? "bg-muted text-foreground"}`}>{t.status}</span>
                                    <span className="font-semibold text-sm">{inr(Number(t.total_amount))}</span>
                                    {t.status !== "ongoing" && (
                                      <Button size="sm" asChild variant="ghost" className="h-7 text-xs">
                                        <Link to="/invoice/$tripId" params={{ tripId: t.id }}>Invoice</Link>
                                      </Button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Mode 3: Trip-wise Card View */}
                    {viewMode === "trip" && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {filteredTrips.map((t) => (
                          <Card key={t.id} className="border shadow-sm hover:border-primary/50 transition-all">
                            <CardHeader className="p-3.5 pb-2">
                              <div className="flex items-center justify-between">
                                <span className="font-mono text-primary font-bold text-base">{t.trip_code}</span>
                                <span className={`rounded px-2 py-0.5 text-xs font-semibold uppercase ${statusStyle[t.status] ?? "bg-muted text-foreground"}`}>{t.status}</span>
                              </div>
                              <CardTitle className="text-lg font-normal pt-1">{t.customer_name}</CardTitle>
                              <CardDescription className="text-xs">{t.customer_phone} · {t.guests} guest(s)</CardDescription>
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
                                    <b>Odometer:</b> {t.start_odometer} km ➔ {t.end_odometer} km ({Number(t.end_odometer) - Number(t.start_odometer)} km)
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center justify-between pt-1 border-t">
                                <div>
                                  <div className="font-bold text-base text-primary">{inr(Number(t.total_amount))}</div>
                                  {Number(t.driver_bata) > 0 && <div className="text-[11px] text-success">Driver Bata: {inr(Number(t.driver_bata))}</div>}
                                </div>
                                {t.status !== "ongoing" && (
                                  <Button size="sm" asChild variant="outline">
                                    <Link to="/invoice/$tripId" params={{ tripId: t.id }}>
                                      View Invoice <ArrowRight className="ml-1 h-3.5 w-3.5" />
                                    </Link>
                                  </Button>
                                )}
                              </div>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Tab 2: Driver Profile & Credentials */}
              <TabsContent value="profile">
                <DriverProfileCard
                  profile={me.profile as Tables<"profiles"> | null}
                  userId={me.user.id}
                  email={me.user.email ?? ""}
                  onUpdated={() => {
                    qc.invalidateQueries({ queryKey: ["me"] });
                    qc.invalidateQueries({ queryKey: ["my-trips"] });
                  }}
                />
              </TabsContent>
            </Tabs>
          </>
        )}
      </main>
    </div>
  );
}

function DriverProfileCard({
  profile,
  userId,
  email,
  onUpdated,
}: {
  profile: Tables<"profiles"> | null;
  userId: string;
  email: string;
  onUpdated: () => void;
}) {
  const [name, setName] = useState(profile?.full_name ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [licenseNo, setLicenseNo] = useState(profile?.license_no ?? "");
  const [dob, setDob] = useState(profile?.dob ?? "");
  const [address, setAddress] = useState(profile?.address ?? "");
  const [emergencyContact, setEmergencyContact] = useState(profile?.emergency_contact ?? "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile) {
      setName(profile.full_name || "");
      setPhone(profile.phone || "");
      setLicenseNo(profile.license_no || "");
      setDob(profile.dob || "");
      setAddress(profile.address || "");
      setEmergencyContact(profile.emergency_contact || "");
    }
  }, [profile]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) { toast.error("Driver full name is required"); return; }
    if (!phone.trim()) { toast.error("Contact phone number is required"); return; }
    setSaving(true);

    // Update profiles table in Supabase
    const { error } = await supabase.from("profiles").update({
      full_name: name.trim(),
      phone: phone.trim(),
      license_no: licenseNo.trim(),
      dob: dob.trim(),
      address: address.trim(),
      emergency_contact: emergencyContact.trim(),
    }).eq("id", userId);

    if (error) {
      // If error is caused by missing custom columns in DB schema, update standard columns and notify gracefully
      if (
        error.message.includes("does not exist") ||
        error.message.includes("schema cache") ||
        error.message.includes("column") ||
        (error as { code?: string }).code === "42703" ||
        (error as { code?: string }).code === "PGRST204"
      ) {
        const fallback = await supabase.from("profiles").update({
          full_name: name.trim(),
          phone: phone.trim(),
        }).eq("id", userId);
        if (fallback.error) {
          toast.error(fallback.error.message);
        } else {
          toast.success("Name & phone updated! To store license & address, run supabase/add_odometer_columns.sql in Supabase SQL Editor.");
          onUpdated();
        }
      } else {
        toast.error(error.message);
      }
    } else {
      toast.success("Driver profile updated successfully!");
      onUpdated();
    }
    setSaving(false);
  }

  return (
    <Card className="border-2 border-primary/20">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-2xl font-normal flex items-center gap-2">
              <User className="h-6 w-6 text-primary" /> Driver Profile & Documentation
            </CardTitle>
            <CardDescription>Manage your personal details, driving license, and contact info</CardDescription>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${
            profile?.status === "approved" ? "bg-success/15 text-success border border-success/30" : "bg-warning/15 text-warning border border-warning/30"
          }`}>
            {profile?.status || "pending"}
          </span>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="driver-full-name">Full Name *</Label>
            <Input id="driver-full-name" className="mt-1" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>

          <div>
            <Label htmlFor="driver-phone">Contact Number *</Label>
            <Input id="driver-phone" className="mt-1" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          </div>

          <div>
            <Label htmlFor="driver-license">Driving License Number</Label>
            <Input
              id="driver-license"
              className="mt-1"
              placeholder="e.g. TN-38-20180001234"
              value={licenseNo}
              onChange={(e) => setLicenseNo(e.target.value)}
            />
          </div>

          <div>
            <Label htmlFor="driver-dob">Date of Birth (DOB)</Label>
            <Input
              id="driver-dob"
              className="mt-1"
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
            />
          </div>

          <div className="sm:col-span-2">
            <Label htmlFor="driver-address">Residential Address</Label>
            <Input
              id="driver-address"
              className="mt-1"
              placeholder="House/Street, Landmark, City & Pincode"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>

          <div className="sm:col-span-2">
            <Label htmlFor="driver-emergency">Emergency Contact / Family Member Number (Optional)</Label>
            <Input
              id="driver-emergency"
              className="mt-1"
              placeholder="Emergency Contact Name & Mobile Number"
              value={emergencyContact}
              onChange={(e) => setEmergencyContact(e.target.value)}
            />
          </div>

          <div className="sm:col-span-2 flex items-center justify-between rounded-md bg-muted/40 p-3 text-xs text-muted-foreground">
            <span>Signed in Email: <b>{email}</b></span>
            <span>Driver ID: <code className="font-mono text-[11px]">{userId.slice(0, 8)}…</code></span>
          </div>

          <div className="sm:col-span-2 pt-2">
            <Button type="submit" disabled={saving} size="lg" className="w-full sm:w-auto">
              <ShieldCheck className="mr-2 h-4 w-4" />
              {saving ? "Saving Changes…" : "Update Profile Details"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function NewTrip({ driverId, driverName, onDone }: { driverId: string; driverName: string; onDone: () => void }) {
  const [f, setF] = useState({ name: "", phone: "", email: "", guests: "1", vehicle: "", start_odometer: "" });
  const [hasAdvance, setHasAdvance] = useState(false);
  const [advanceAmount, setAdvanceAmount] = useState("");
  const [from, setFrom] = useState<Place>(null);
  const [busy, setBusy] = useState(false);
  const [cabId, setCabId] = useState<string>("");
  const [startOdoPhoto, setStartOdoPhoto] = useState<string>("");

  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: async () => (await supabase.from("settings").select("*").eq("id", 1).single()).data,
  });

  const cabsQuery = useQuery({
    queryKey: ["cab-types-active"],
    queryFn: async () => (await supabase.from("cab_types").select("*").eq("active", true).order("name")).data ?? [],
  });

  const tripTypes = parseTripTypes(settingsQuery.data?.trip_type_configs);
  const [selectedTypeId, setSelectedTypeId] = useState<string>("");
  const activeType = (selectedTypeId ? tripTypes.find((t) => t.id === selectedTypeId) : null) || tripTypes[0] || DEFAULT_TRIP_TYPES[0]!;
  const selectedCab = cabsQuery.data?.find((c) => c.id === cabId);
  const effectiveRates = getEffectiveTripRates(activeType, cabId || null);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCab) {
      toast.error(
        cabsQuery.data && cabsQuery.data.length > 0
          ? "Please select a Car Type before starting the trip"
          : "No active Car Types available. Contact admin to add a Car Type."
      );
      return;
    }
    if (effectiveRates.rate_per_km <= 0 && effectiveRates.minimum_fare <= 0) {
      toast.error(`Rate is not configured for ${selectedCab.name} (${activeType.name}). Contact admin to set the rate.`);
      return;
    }
    if (!/^\d{10}$/.test(f.phone.replace(/\D/g, "").slice(-10))) { toast.error("Enter a valid 10-digit phone"); return; }
    if (hasAdvance && (!advanceAmount || Number(advanceAmount) <= 0)) {
      toast.error("Please enter a valid advance payment amount (greater than 0)");
      return;
    }
    setBusy(true);
    let p = from;
    if (!p) {
      try {
        const g = await getPosition();
        p = { ...g, label: await reverseGeocode(g) };
      } catch (err) {
        setBusy(false);
        toast.error("Location permission denied. Tap 'Map Pin' to pick your location on the map, or enable location in your browser.");
        return;
      }
    }
    const s = settingsQuery.data;
    const selectedCabDetails = selectedCab
      ? `${selectedCab.name}${selectedCab.model ? ` · ${selectedCab.model}` : ""} · ${selectedCab.seats} seater · ${selectedCab.ac ? "AC" : "Non-AC"}`
      : null;

    const parsedAdvance = hasAdvance && Number(advanceAmount) > 0 ? Number(advanceAmount) : 0;
    const uploadedStartPhoto = startOdoPhoto
      ? await uploadOdometerPhoto(`${driverId}_${Date.now()}`, "start", startOdoPhoto)
      : null;

    const payload: Record<string, unknown> = {
      driver_id: driverId,
      driver_name: driverName,
      customer_name: f.name.trim(),
      customer_phone: f.phone.trim(),
      customer_email: f.email.trim(),
      guests: Number(f.guests) || 1,
      vehicle_no: f.vehicle.trim(),
      cab_type: selectedCab?.id ?? null,
      cab_details: selectedCabDetails,
      cab_charge: selectedCab ? Number(selectedCab.cost || 0) : 0,
      start_odometer: f.start_odometer ? Number(f.start_odometer) : null,
      start_odometer_photo: uploadedStartPhoto,
      odometer_verified: false,
      advance_amount: parsedAdvance,
      start_time: new Date().toISOString(),
      start_lat: p.lat,
      start_lng: p.lng,
      start_address: p.label,
      trip_type: activeType.name,
      rate_per_km: effectiveRates.rate_per_km,
      up_down: activeType.up_down,
      minimum_km: effectiveRates.minimum_km,
      minimum_fare: effectiveRates.minimum_fare,
      driver_bata: activeType.driver_bata_enabled ? effectiveRates.driver_bata_value : 0,
      driver_bata_included: activeType.driver_bata_included,
      payment_link: s?.default_payment_link ?? "",
    };

    let insertRes = await supabase.from("trips").insert(payload as any).select("id").single();
    let error = insertRes.error;
    if (error && (error.message.includes("odometer") || error.message.includes("advance_amount") || error.message.includes("schema cache"))) {
      // Fallback if odometer or advance_amount column is not yet applied in remote database
      if (startOdoPhoto) {
        toast.warning("Odometer photo not saved: run supabase/add_odometer_photos.sql in Supabase SQL Editor");
      }
      delete payload["start_odometer"];
      delete payload["start_odometer_photo"];
      delete payload["odometer_verified"];
      delete payload["advance_amount"];
      insertRes = await supabase.from("trips").insert(payload as any).select("id").single();
      error = insertRes.error;
    }
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    if (insertRes.data?.id) {
      try {
        if (f.start_odometer) {
          localStorage.setItem(`raman_trip_start_odo_${insertRes.data.id}`, String(Number(f.start_odometer)));
        }
        if (parsedAdvance > 0) {
          localStorage.setItem(`raman_trip_advance_${insertRes.data.id}`, String(parsedAdvance));
        }
      } catch {
        // Ignore storage quota errors
      }
    }
    toast.success(`${activeType.name} started. Drive safe!`);
    onDone();
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <Card className="border-2 border-primary">
      <CardHeader><CardTitle className="text-3xl font-normal">New trip</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={start} className="space-y-4">
          {/* 1. Car Type & Trip Type Selector */}
          <div className="rounded-lg border bg-muted/15 p-3.5 space-y-3">
            <Label className="text-xs font-bold uppercase tracking-wider text-primary block">1. Select Car Type &amp; Trip Type</Label>

            <div>
              <Label className="flex items-center gap-1.5 text-xs font-semibold mb-1">
                <Car className="h-3.5 w-3.5 text-primary" /> Car Type <span className="text-destructive">*</span>
              </Label>
              <Select value={cabId} onValueChange={setCabId} required>
                <SelectTrigger className={`bg-background ${!cabId ? "border-destructive/50" : ""}`}>
                  <SelectValue placeholder="Select car type (required)" />
                </SelectTrigger>
                <SelectContent>
                  {cabsQuery.data?.map((cab) => {
                    const cabRates = getEffectiveTripRates(activeType, cab.id);
                    return (
                      <SelectItem key={cab.id} value={cab.id}>
                        {cab.name}{cab.model ? ` · ${cab.model}` : ""} · {cab.seats} seats · {cab.ac ? "AC" : "Non-AC"} · {inr(cabRates.rate_per_km)}/km
                        {cabRates.minimum_km > 0 ? ` · Min ${cabRates.minimum_km}km/${inr(cabRates.minimum_fare)}` : ""}
                        {Number(cab.cost) > 0 ? ` · +${inr(Number(cab.cost))}` : ""}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              {!cabId && (
                <p className="mt-1 text-[11px] text-destructive">Car type is required to start a trip.</p>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {tripTypes.map((t) => {
                const cardRates = selectedCab ? getEffectiveTripRates(t, selectedCab.id) : null;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTypeId(t.id)}
                    className={`rounded-lg border p-2.5 text-left transition-all ${
                      activeType.id === t.id
                        ? "border-primary bg-primary/10 font-semibold text-primary ring-2 ring-primary/40 shadow-sm"
                        : "border-muted bg-card hover:border-primary/40 text-foreground"
                    }`}
                  >
                    <div className="text-sm font-semibold truncate">{t.name}</div>
                    {cardRates ? (
                      <>
                        <div className="text-xs text-muted-foreground mt-0.5 font-mono">
                          {inr(cardRates.rate_per_km)}/km
                          {!cardRates.isCarRateApplied && <span className="ml-1 text-[10px] font-sans opacity-75">(default)</span>}
                        </div>
                        {cardRates.minimum_km > 0 && (
                          <div className="text-[11px] text-muted-foreground font-mono">
                            Min {cardRates.minimum_km}km = {inr(cardRates.minimum_fare)}
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {t.up_down ? "Up & down (2×)" : "One-way"}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {selectedCab ? (
              <div className="rounded-md bg-muted/50 p-2.5 text-xs text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 border border-border/50">
                <span className="text-primary font-semibold">
                  <b>Car:</b> {selectedCab.name}{selectedCab.model ? ` (${selectedCab.model})` : ""}
                </span>
                <span><b>Rate:</b> {inr(effectiveRates.rate_per_km)}/km</span>
                <span><b>Type:</b> {activeType.up_down ? "Up & down (2×)" : "One-way"}</span>
                <span>
                  <b>Min fare:</b>{" "}
                  {effectiveRates.minimum_km > 0
                    ? `${effectiveRates.minimum_km} km for ${inr(effectiveRates.minimum_fare)}`
                    : "None (pure km)"}
                </span>
                <span><b>Bata:</b> {activeType.driver_bata_enabled ? `${inr(effectiveRates.driver_bata_value)} (${activeType.driver_bata_included ? "Separate" : "Included in KM"})` : "None"}</span>
                {Number(selectedCab.cost) > 0 && (
                  <span><b>Fixed cab price:</b> {inr(Number(selectedCab.cost))}</span>
                )}
              </div>
            ) : (
              <div className="rounded-md bg-muted/40 p-2.5 text-xs text-muted-foreground border border-border/50">
                Select a Car Type above to view car-specific rate/km and minimum fare.
              </div>
            )}
          </div>

          {/* 2. Customer Details */}
          <div className="rounded-lg border bg-muted/15 p-3.5 space-y-3">
            <Label className="text-xs font-bold uppercase tracking-wider text-primary block">2. Customer Details</Label>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Customer name</Label><Input required value={f.name} onChange={set("name")} className="mt-1 bg-background" /></div>
              <div><Label>Customer phone</Label><Input required inputMode="tel" value={f.phone} onChange={set("phone")} className="mt-1 bg-background" /></div>
              <div><Label>Customer email (optional)</Label><Input type="email" value={f.email} onChange={set("email")} className="mt-1 bg-background" /></div>
              <div><Label>Guests</Label><Input type="number" min={1} value={f.guests} onChange={set("guests")} className="mt-1 bg-background" /></div>
            </div>
          </div>

          {/* 3. Vehicle Number & Start Odometer */}
          <div className="grid sm:grid-cols-2 gap-3 rounded-lg border bg-muted/15 p-3.5">
            <div className="sm:col-span-2">
              <Label className="text-xs font-bold uppercase tracking-wider text-primary">3. Vehicle Number &amp; Start Odometer</Label>
            </div>

            <div>
              <Label htmlFor="vehicle-no-input">Vehicle Number (Optional)</Label>
              <Input
                id="vehicle-no-input"
                className="mt-1 bg-background"
                placeholder="e.g. TN 38 AB 1234"
                value={f.vehicle}
                onChange={set("vehicle")}
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Enter vehicle plate number (optional).
              </p>
            </div>

            <div>
              <Label htmlFor="start-odometer-input" className="flex items-center gap-1.5 font-medium">
                <Gauge className="h-4 w-4 text-primary" /> Start Odometer KM (Optional)
              </Label>
              <Input
                id="start-odometer-input"
                type="number"
                step="0.1"
                className="mt-1 bg-background"
                placeholder="e.g. 52400"
                value={f.start_odometer}
                onChange={set("start_odometer")}
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Current car odometer reading for accurate wheel distance tracking.
              </p>
            </div>

            <div className="sm:col-span-2 space-y-2 border-t pt-2.5">
              <Label className="flex items-center gap-1.5 text-xs font-semibold">
                <Camera className="h-3.5 w-3.5 text-primary" /> Start Odometer Photo (For Admin Verification)
              </Label>
              <div className="flex flex-wrap items-center gap-3">
                <label
                  htmlFor="start-odo-photo-input"
                  className="inline-flex items-center gap-1.5 cursor-pointer rounded-md border border-primary/40 bg-background px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors"
                >
                  <Camera className="h-4 w-4" />
                  {startOdoPhoto ? "Retake Start Photo" : "Take / Upload Start Odometer Photo"}
                </label>
                <input
                  id="start-odo-photo-input"
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const compressed = await compressImage(file, 720, "image/jpeg", 0.72);
                      setStartOdoPhoto(compressed);
                      toast.success("Start odometer photo attached");
                    } catch {
                      toast.error("Could not process odometer photo");
                    }
                  }}
                />
                {startOdoPhoto && (
                  <div className="flex items-center gap-2 rounded-md border bg-card p-1.5">
                    <img src={startOdoPhoto} alt="Start odometer" className="h-12 w-16 object-cover rounded" />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive"
                      onClick={() => setStartOdoPhoto("")}
                      title="Remove photo"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4. Customer Advance Payment Section */}
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-3.5 space-y-3">
            <Label className="text-xs font-bold uppercase tracking-wider text-primary block">4. Advance Payment</Label>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <Label className="text-sm font-semibold flex items-center gap-1.5 text-foreground">
                  <Receipt className="h-4 w-4 text-primary" /> Has the customer given any advance payment?
                </Label>
                <p className="text-xs text-muted-foreground">
                  If yes, enter amount. It will automatically be deducted from the customer's final invoice.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-xs font-semibold ${hasAdvance ? "text-primary" : "text-muted-foreground"}`}>
                  {hasAdvance ? "Yes, Advance Received" : "No Advance"}
                </span>
                <Switch checked={hasAdvance} onCheckedChange={setHasAdvance} aria-label="Customer advance payment toggle" />
              </div>
            </div>

            {hasAdvance && (
              <div className="rounded-md border bg-card p-3 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="flex-1">
                    <Label htmlFor="trip-advance-amount" className="text-xs font-semibold">
                      Advance Amount Received (₹)
                    </Label>
                    <div className="relative mt-1">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-bold">₹</span>
                      <Input
                        id="trip-advance-amount"
                        type="number"
                        min="1"
                        step="1"
                        placeholder="e.g. 500, 1000, 2000"
                        className="pl-7 font-semibold text-base bg-background"
                        value={advanceAmount}
                        onChange={(e) => setAdvanceAmount(e.target.value)}
                        required={hasAdvance}
                      />
                    </div>
                  </div>
                  {Number(advanceAmount) > 0 && (
                    <div className="rounded bg-success/10 border border-success/30 px-3 py-2 text-xs text-success-foreground sm:max-w-xs">
                      <span className="font-bold text-success">✓ ₹{advanceAmount} Advance</span> will be deducted from the final invoice. Customer only pays remaining balance.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 5. Pickup Location */}
          <div className="rounded-lg border bg-muted/15 p-3.5 space-y-2">
            <Label className="text-xs font-bold uppercase tracking-wider text-primary block">5. Pickup Location (From)</Label>
            <PlaceInput
              value={from}
              onChange={setFrom}
              placeholder="Use live GPS, paste WhatsApp location link, or pick on map"
              label="Pickup Location"
            />
          </div>
          <p className="text-xs text-muted-foreground">Travel ID is generated automatically when you start.</p>
          <Button size="lg" className="w-full" disabled={busy}><Play className="mr-1 h-5 w-5" />{busy ? "Starting…" : `Start ${activeType.name}`}</Button>
        </form>
      </CardContent>
    </Card>
  );
}

function OngoingTrip({ trip, onDone }: { trip: Tables<"trips">; onDone: () => void }) {
  const navigate = useNavigate();
  const [to, setTo] = useState<Place>(null);
  const [busy, setBusy] = useState(false);
  const [customDistance, setCustomDistance] = useState<string>("");
  const [mapDistance, setMapDistance] = useState<number | null>(null);
  const [calculatingRoute, setCalculatingRoute] = useState(false);

  const savedStartOdo = (() => {
    if (trip.start_odometer != null) return String(trip.start_odometer);
    try {
      return localStorage.getItem(`raman_trip_start_odo_${trip.id}`) ?? "";
    } catch {
      return "";
    }
  })();

  const [startOdo, setStartOdo] = useState<string>(savedStartOdo);
  const [endOdo, setEndOdo] = useState<string>(trip.end_odometer != null ? String(trip.end_odometer) : "");
  const [endOdoPhoto, setEndOdoPhoto] = useState<string>("");
  const [editingStartOdo, setEditingStartOdo] = useState<boolean>(!savedStartOdo);
  const [tripStopped, setTripStopped] = useState(false);
  const [stoppedEndPlace, setStoppedEndPlace] = useState<Place>(null);
  const [stoppedTime, setStoppedTime] = useState<Date | null>(null);
  const [stoppedMapKm, setStoppedMapKm] = useState<number>(0);

  const parsedStartOdo = startOdo.trim() !== "" ? Number(startOdo) : NaN;
  const parsedEndOdo = endOdo.trim() !== "" ? Number(endOdo) : NaN;
  const hasValidOdoDiff = !isNaN(parsedStartOdo) && !isNaN(parsedEndOdo) && parsedEndOdo >= parsedStartOdo;
  const odoKm = hasValidOdoDiff ? Number((parsedEndOdo - parsedStartOdo).toFixed(1)) : null;
  const odoInvalid = !isNaN(parsedStartOdo) && !isNaN(parsedEndOdo) && parsedEndOdo < parsedStartOdo;

  // Periodically share latest GPS location while trip is ongoing so admin can monitor
  useEffect(() => {
    if (trip.status !== "ongoing") return;
    let cancelled = false;
    async function pingLiveLocation() {
      try {
        const g = await getPosition();
        if (cancelled) return;
        let label = `${g.lat.toFixed(5)}, ${g.lng.toFixed(5)}`;
        try {
          label = await reverseGeocode(g);
        } catch {
          // Keep coordinate fallback if reverse geocode fails
        }
        if (cancelled) return;
        await supabase
          .from("trips")
          .update({ end_lat: g.lat, end_lng: g.lng, end_address: label })
          .eq("id", trip.id)
          .eq("status", "ongoing");
      } catch {
        // Ignore silent GPS permission/timeout errors
      }
    }
    pingLiveLocation();
    const timer = setInterval(pingLiveLocation, 30000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [trip.id, trip.status]);

  // Automatically calculate road route when drop location is selected (used if odometer is not provided)
  useEffect(() => {
    if (to && trip.start_lat != null && trip.start_lng != null) {
      setCalculatingRoute(true);
      roadRoute({ lat: trip.start_lat, lng: trip.start_lng }, to)
        .then((r) => {
          setMapDistance(r.km);
          if (!hasValidOdoDiff) {
            setCustomDistance(String(r.km));
          }
        })
        .catch(() => {})
        .finally(() => setCalculatingRoute(false));
    }
  }, [to, trip.start_lat, trip.start_lng, hasValidOdoDiff]);

  function handleOdoChange(startVal: string, endVal: string) {
    setStartOdo(startVal);
    setEndOdo(endVal);
    const s = parseFloat(startVal);
    const e = parseFloat(endVal);
    if (endVal.trim() !== "" && !isNaN(s) && !isNaN(e) && e >= s) {
      const diff = (e - s).toFixed(1);
      setCustomDistance(diff);
    } else if (endVal.trim() === "") {
      // End odometer cleared: fall back to map distance if available
      setCustomDistance(mapDistance != null ? String(mapDistance) : "");
    }
  }

  async function stopTrip() {
    setBusy(true);
    let p = to;
    if (!p) {
      try {
        const g = await getPosition();
        p = { ...g, label: await reverseGeocode(g) };
      } catch {
        setBusy(false);
        toast.error("Location permission denied. Tap 'Map Pin' to pick drop location on map, or enable location in your browser.");
        return;
      }
    }

    let fallbackMapKm = mapDistance ?? 0;
    if (odoKm == null && customDistance.trim() === "" && trip.start_lat != null && trip.start_lng != null) {
      const route = await roadRoute({ lat: trip.start_lat, lng: trip.start_lng }, p);
      fallbackMapKm = route.km;
    } else if (odoKm == null && to == null && trip.start_lat != null && trip.start_lng != null) {
      const route = await roadRoute({ lat: trip.start_lat, lng: trip.start_lng }, p);
      fallbackMapKm = route.km;
    }

    setStoppedEndPlace(p);
    setStoppedTime(new Date());
    setStoppedMapKm(fallbackMapKm);
    setTripStopped(true);
    setBusy(false);
    toast.success("Trip stopped! Now enter closing odometer reading & upload odometer photo.");
  }

  async function end() {
    if (odoInvalid) {
      toast.error(`End odometer (${parsedEndOdo}) cannot be less than Start odometer (${parsedStartOdo})`);
      return;
    }
    setBusy(true);
    const p = stoppedEndPlace || to || { lat: trip.end_lat ?? trip.start_lat ?? 0, lng: trip.end_lng ?? trip.start_lng ?? 0, label: trip.end_address || trip.start_address || "Drop Location" };
    const finalKm =
      customDistance.trim() !== "" && !isNaN(Number(customDistance))
        ? Number(customDistance)
        : odoKm != null
          ? odoKm
          : stoppedMapKm;

    const endTime = stoppedTime || new Date();
    const dur = Math.max(1, Math.round((endTime.getTime() - new Date(trip.start_time!).getTime()) / 60000));
    const finalStartOdo = startOdo.trim() !== "" && !isNaN(Number(startOdo)) ? Number(startOdo) : trip.start_odometer;
    const finalEndOdo = endOdo.trim() !== "" && !isNaN(Number(endOdo)) ? Number(endOdo) : null;
    const uploadedEndPhoto = endOdoPhoto
      ? await uploadOdometerPhoto(trip.id, "end", endOdoPhoto)
      : null;

    const updatePayload: Record<string, unknown> = {
      end_time: endTime.toISOString(),
      end_lat: p.lat,
      end_lng: p.lng,
      end_address: p.label,
      start_odometer: finalStartOdo,
      end_odometer: finalEndOdo,
      ...(uploadedEndPhoto ? { end_odometer_photo: uploadedEndPhoto } : {}),
      distance_km: finalKm,
      duration_min: dur,
      status: "completed",
    };
    let { error } = await supabase.from("trips").update(updatePayload as any).eq("id", trip.id);
    if (error && (error.message.includes("odometer") || error.message.includes("schema cache"))) {
      // Fallback if odometer columns are not yet in remote DB
      if (endOdoPhoto) {
        toast.warning("End odometer photo not saved: run supabase/add_odometer_photos.sql in Supabase SQL Editor");
      }
      delete updatePayload["start_odometer"];
      delete updatePayload["end_odometer"];
      delete updatePayload["end_odometer_photo"];
      const res = await supabase.from("trips").update(updatePayload as any).eq("id", trip.id);
      error = res.error;
      if (!error) {
        try {
          if (finalStartOdo != null) localStorage.setItem(`raman_trip_start_odo_${trip.id}`, String(finalStartOdo));
          if (finalEndOdo != null) localStorage.setItem(`raman_trip_end_odo_${trip.id}`, String(finalEndOdo));
        } catch {
          // Ignore storage quota errors
        }
      }
    } else if (!error) {
      try {
        localStorage.removeItem(`raman_trip_start_odo_${trip.id}`);
        localStorage.removeItem(`raman_trip_end_odo_${trip.id}`);
      } catch {
        // Ignore
      }
    }
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`Trip ended · ${finalKm} km (${odoKm != null ? "Odometer" : "Map distance"}) · ${fmtDur(dur)}`);
    onDone();
    navigate({ to: "/invoice/$tripId", params: { tripId: trip.id } });
  }

  return (
    <Card className="border-2 border-primary bg-ink text-ink-foreground">
      <CardContent className="space-y-4 py-6">
        <div className="flex items-center justify-between">
          <h2 className="text-4xl text-primary">{trip.trip_code} · On trip</h2>
          <span className="animate-pulse rounded bg-primary px-2 py-1 text-xs font-bold text-primary-foreground">LIVE</span>
        </div>
        <div className="grid gap-2 text-sm sm:grid-cols-2">
          <div><Users className="mr-1 inline h-4 w-4" />{trip.customer_name} ({trip.customer_phone}) · {trip.guests} guest(s)</div>
          <div><Clock className="mr-1 inline h-4 w-4" />Started {fmtDT(trip.start_time)}</div>
          <div className="sm:col-span-2"><MapPin className="mr-1 inline h-4 w-4" />{trip.start_address}</div>
          {(() => {
            let adv = Number(trip.advance_amount || 0);
            if (!adv) {
              try { adv = Number(localStorage.getItem(`raman_trip_advance_${trip.id}`) || 0); } catch {}
            }
            return adv > 0 ? (
              <div className="sm:col-span-2 rounded bg-primary/20 border border-primary/40 px-3 py-1.5 text-xs text-primary font-semibold flex items-center justify-between">
                <span>💳 Customer Advance Paid: {inr(adv)}</span>
                <span className="text-[11px] text-ink-foreground/80">Saved — will deduct on invoice</span>
              </div>
            ) : null;
          })()}
        </div>

        <div className="space-y-3 pt-2">
          <div className="text-foreground">
            <Label className="text-ink-foreground font-semibold">Drop Location (To) — GPS, WhatsApp Link or Pin Map</Label>
            <PlaceInput
              value={to}
              onChange={setTo}
              placeholder="Leave empty to use current GPS, paste link, or pick on map"
              label="Drop Location"
            />
          </div>

          {/* Odometer Helper: Saved Start Odometer + Closing End Odometer */}
          <div className="rounded-lg border border-primary/30 bg-card/10 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-primary flex items-center gap-1.5">
                <Gauge className="h-4 w-4" /> Vehicle Odometer Reading
              </span>
              {odoKm != null ? (
                <span className="rounded bg-success/20 border border-success/40 px-2 py-0.5 text-xs font-bold text-success">
                  ✓ Odometer KM: {odoKm} km
                </span>
              ) : (
                <span className="text-[11px] text-ink-foreground/70">
                  {startOdo ? "Enter End Odometer or leave blank for map km" : "Optional — enter both for odometer km"}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-foreground">
              <div>
                <div className="flex items-center justify-between">
                  <Label className="text-[11px] text-ink-foreground">Start Odometer (Saved at Start)</Label>
                  {savedStartOdo && !editingStartOdo && (
                    <button
                      type="button"
                      onClick={() => setEditingStartOdo(true)}
                      className="text-[10px] text-primary underline hover:opacity-80"
                    >
                      Edit
                    </button>
                  )}
                </div>
                {editingStartOdo ? (
                  <Input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 52400"
                    className="bg-card text-foreground text-xs mt-1"
                    value={startOdo}
                    onChange={(e) => handleOdoChange(e.target.value, endOdo)}
                  />
                ) : (
                  <div className="mt-1 flex h-9 items-center rounded-md border border-primary/30 bg-card/20 px-3 text-sm font-mono font-semibold text-ink-foreground">
                    {startOdo} km
                  </div>
                )}
              </div>

              <div>
                <Label className="text-[11px] text-ink-foreground font-semibold">
                  End Odometer Reading (km) {startOdo ? "— Enter while closing" : "(Optional)"}
                </Label>
                <Input
                  type="number"
                  step="0.1"
                  placeholder="Enter closing odometer (e.g. 52485)"
                  className="bg-card text-foreground text-sm font-semibold mt-1"
                  value={endOdo}
                  onChange={(e) => handleOdoChange(startOdo, e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2 border-t border-primary/20 pt-2">
              <Label className="flex items-center gap-1.5 text-[11px] text-ink-foreground font-semibold">
                <Camera className="h-3.5 w-3.5 text-primary" /> End Odometer Photo (For Admin Verification)
              </Label>
              {!tripStopped ? (
                <p className="text-[11px] text-ink-foreground/75">
                  End odometer photo upload unlocks only after you click <b>End Trip</b> below.
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <label
                    htmlFor="end-odo-photo-input"
                    className="inline-flex items-center gap-1.5 cursor-pointer rounded-md border border-primary/40 bg-card px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors"
                  >
                    <Camera className="h-4 w-4" />
                    {endOdoPhoto ? "Retake End Photo" : "Take / Upload End Odometer Photo"}
                  </label>
                  <input
                    id="end-odo-photo-input"
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const compressed = await compressImage(file, 720, "image/jpeg", 0.72);
                        setEndOdoPhoto(compressed);
                        toast.success("End odometer photo attached");
                      } catch {
                        toast.error("Could not process odometer photo");
                      }
                    }}
                  />
                  {endOdoPhoto && (
                    <div className="flex items-center gap-2 rounded-md border border-primary/30 bg-card p-1">
                      <img src={endOdoPhoto} alt="End odometer" className="h-10 w-14 object-cover rounded" />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive"
                        onClick={() => setEndOdoPhoto("")}
                        title="Remove photo"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {odoInvalid && (
              <p className="text-xs font-semibold text-destructive">
                End odometer ({parsedEndOdo}) must be greater than or equal to Start odometer ({parsedStartOdo}).
              </p>
            )}
            {!odoInvalid && odoKm == null && (
              <p className="text-[11px] text-ink-foreground/75">
                If End Odometer is not entered, the app will automatically calculate the map/GPS route distance when closing.
              </p>
            )}
          </div>

          {/* Editable Distance in case of route error */}
          <div className="rounded-lg border border-primary/30 bg-card/10 p-3 space-y-1">
            <div className="flex justify-between items-center text-xs">
              <Label className="text-ink-foreground font-medium">
                {calculatingRoute ? "Calculating road distance…" : odoKm != null ? "Final Billable Distance (from Odometer)" : "Final Billable Distance (km)"}
              </Label>
              <span className="text-[11px] text-primary">Freely editable by driver</span>
            </div>
            <Input
              type="number"
              step="0.1"
              min={0}
              placeholder={odoKm != null ? String(odoKm) : "Auto-calculated from map or enter km"}
              className="bg-card text-foreground font-semibold text-base"
              value={customDistance}
              onChange={(e) => setCustomDistance(e.target.value)}
            />
            <p className="text-[11px] text-ink-foreground/70">
              {odoKm != null
                ? `Using odometer difference: ${parsedEndOdo} − ${parsedStartOdo} = ${odoKm} km.`
                : "Computed from map road routing if End Odometer is not given. You can also adjust manually."}
            </p>
          </div>
        </div>

        {!tripStopped ? (
          <Button size="lg" variant="destructive" className="w-full" onClick={stopTrip} disabled={busy || calculatingRoute || odoInvalid}>
            <Square className="mr-1 h-5 w-5" />{busy ? "Stopping trip…" : "End Trip"}
          </Button>
        ) : (
          <Button size="lg" className="w-full" onClick={end} disabled={busy || calculatingRoute || odoInvalid}>
            <ArrowRight className="mr-1 h-5 w-5" />{busy ? "Saving & Opening Billing…" : "Next: Proceed to Billing"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
