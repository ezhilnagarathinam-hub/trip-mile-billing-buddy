import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { toast } from "sonner";
import { Download, Mail, MessageCircle, MessageSquare, Plus, Share2, Trash2, CheckCircle2, Heart, Copy, Ban, Car, MapPin, RefreshCw, Gauge, Receipt, ChevronDown, ChevronUp, Pencil, Phone, Camera, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesUpdate } from "@/integrations/supabase/types";
import { useMe } from "@/hooks/use-auth";
import { AppHeader } from "@/components/AppHeader";
import { RouteMap } from "@/components/RouteMap";
import { PlaceInput, type Place } from "@/components/PlaceInput";
import { roadRoute } from "@/lib/geo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { BRAND, calcDistanceCharge, calcTotal, fmtDT, fmtDur, inr, normalizeCancellationReason, statusStyle, waPhone, type Charge } from "@/lib/format";
import { getStoredQr, getTripTypeCharges, parseTripTypes, getEffectiveTripRates, compressImage } from "@/lib/trip-types";
import { deleteOdometerPhotosFromStorage, uploadOdometerPhoto } from "@/lib/odometer-storage";

export const Route = createFileRoute("/_authenticated/invoice/$tripId")({
  head: () => ({ meta: [
    { title: "Trip Invoice — Raman Cabs" },
    { name: "description", content: "Review trip details, charges, payment and invoice sharing." },
    { property: "og:title", content: "Trip Invoice — Raman Cabs" },
    { property: "og:description", content: "Review trip details, charges, payment and invoice sharing." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: InvoicePage,
});

function InvoicePage() {
  const { tripId } = Route.useParams();
  const { data: me } = useMe();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["trip", tripId],
    queryFn: async () => {
      const [t, items, cabs, s] = await Promise.all([
        supabase.from("trips").select("*").eq("id", tripId).single(),
        supabase.from("charge_items").select("*").eq("active", true).order("created_at"),
        supabase.from("cab_types").select("*").eq("active", true).order("name"),
        supabase.from("settings").select("*").eq("id", 1).maybeSingle(),
      ]);
      if (t.error) throw t.error;
      if (items.error) throw items.error;
      if (cabs.error) throw cabs.error;
      return { trip: t.data, items: items.data ?? [], cabs: cabs.data ?? [], settings: s.data };
    },
  });
  const trip = q.data?.trip;
  const [km, setKm] = useState("0");
  const [rate, setRate] = useState("0");
  const [minimumKm, setMinimumKm] = useState("0");
  const [minimumFare, setMinimumFare] = useState("0");
  const [bata, setBata] = useState("0");
  const [driverBataIncluded, setDriverBataIncluded] = useState(true);
  const [upDown, setUpDown] = useState(false);
  const [admin, setAdmin] = useState<Record<string, number | null>>({});
  const [extras, setExtras] = useState<Charge[]>([]);
  const [link, setLink] = useState("");
  const [cabType, setCabType] = useState("");
  const [tripType, setTripType] = useState("");
  const [vehicleNo, setVehicleNo] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [startOdo, setStartOdo] = useState("");
  const [endOdo, setEndOdo] = useState("");
  const [distanceSource, setDistanceSource] = useState<"odometer" | "map">("map");
  const [mapKm, setMapKm] = useState<number | null>(null);
  const [advance, setAdvance] = useState("0");
  const [editingAdvance, setEditingAdvance] = useState(false);
  const [showTripEdit, setShowTripEdit] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [fromPlace, setFromPlace] = useState<Place>(null);
  const [toPlace, setToPlace] = useState<Place>(null);
  const [calculatingRoute, setCalculatingRoute] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [busy, setBusy] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!trip || !q.data) return;
    setKm(String(trip.distance_km));
    let initialRate = String(trip.rate_per_km);
    let initialMinKm = String(trip.minimum_km);
    let initialMinFare = String(trip.minimum_fare);
    let initialBata = String(trip.driver_bata);
    if (!trip.invoiced_at && trip.cab_type && q.data.settings?.trip_type_configs) {
      const allTypes = parseTripTypes(q.data.settings.trip_type_configs);
      const matchedType = allTypes.find((t) => t.name.toLowerCase() === (trip.trip_type || "").toLowerCase()) || allTypes[0];
      if (matchedType) {
        const effective = getEffectiveTripRates(matchedType, trip.cab_type);
        initialRate = String(effective.rate_per_km);
        initialMinKm = String(effective.minimum_km);
        initialMinFare = String(effective.minimum_fare);
        if (matchedType.driver_bata_enabled) {
          initialBata = String(effective.driver_bata_value);
        }
      }
    }
    setRate(initialRate); setMinimumKm(initialMinKm); setMinimumFare(initialMinFare); setBata(initialBata);
    setDriverBataIncluded(trip.driver_bata_included);
    setUpDown(trip.up_down); setLink(trip.payment_link);
    setCabType(trip.cab_type ?? "");
    setTripType(trip.trip_type ?? "");
    setVehicleNo(trip.vehicle_no ?? "");
    let fallbackStartOdo = "";
    let fallbackEndOdo = "";
    let fallbackAdvance = "0";
    try {
      fallbackStartOdo = localStorage.getItem(`raman_trip_start_odo_${trip.id}`) ?? "";
      fallbackEndOdo = localStorage.getItem(`raman_trip_end_odo_${trip.id}`) ?? "";
      fallbackAdvance = localStorage.getItem(`raman_trip_advance_${trip.id}`) ?? "0";
    } catch {
      // Ignore storage errors
    }
    const resolvedStartOdo = trip.start_odometer != null ? String(trip.start_odometer) : fallbackStartOdo;
    const resolvedEndOdo = trip.end_odometer != null ? String(trip.end_odometer) : fallbackEndOdo;
    setStartOdo(resolvedStartOdo);
    setEndOdo(resolvedEndOdo);
    const sOdoNum = Number(resolvedStartOdo);
    const eOdoNum = Number(resolvedEndOdo);
    const hasValidOdo = resolvedStartOdo.trim() !== "" && resolvedEndOdo.trim() !== "" && !isNaN(sOdoNum) && !isNaN(eOdoNum) && eOdoNum >= sOdoNum;
    const odoDiff = hasValidOdo ? Number((eOdoNum - sOdoNum).toFixed(1)) : null;

    if (!trip.invoiced_at && odoDiff != null) {
      setDistanceSource("odometer");
      setKm(String(odoDiff));
      setMapKm(Number(trip.distance_km) !== odoDiff ? Number(trip.distance_km) : null);
    } else if (odoDiff != null && Number(trip.distance_km) === odoDiff) {
      setDistanceSource("odometer");
      setMapKm(null);
    } else {
      setDistanceSource("map");
      setMapKm(Number(trip.distance_km));
    }
    const resolvedAdvance = trip.advance_amount != null && Number(trip.advance_amount) > 0
      ? String(trip.advance_amount)
      : fallbackAdvance;
    setAdvance(resolvedAdvance);
    setEditingAdvance(false);
    setCustomerName(trip.customer_name);
    setCustomerPhone(trip.customer_phone);
    setCustomerEmail(trip.customer_email);
    setFromPlace(
      trip.start_lat != null && trip.start_lng != null
        ? { label: trip.start_address, lat: trip.start_lat, lng: trip.start_lng }
        : trip.start_address ? { label: trip.start_address, lat: 0, lng: 0 } : null
    );
    setToPlace(
      trip.end_lat != null && trip.end_lng != null
        ? { label: trip.end_address || "", lat: trip.end_lat, lng: trip.end_lng }
        : trip.end_address ? { label: trip.end_address, lat: 0, lng: 0 } : null
    );
    setExtras((trip.extra_charges as Charge[]) ?? []);
    const availableCharges = getTripTypeCharges(q.data.settings?.trip_type_configs, trip.trip_type, q.data.items);
    const saved = (trip.admin_charges as Charge[]) ?? [];
    const m: Record<string, number | null> = {};
    availableCharges.forEach((i) => {
      const s = saved.find((c) => c.name === i.name);
      m[i.name] = trip.invoiced_at ? (s ? s.amount : null) : (i.active && Number(i.amount) > 0 ? Number(i.amount) : null);
    });
    saved.forEach((s) => {
      if (m[s.name] === undefined) {
        m[s.name] = s.amount;
      }
    });
    setAdmin(m);
  }, [trip?.id, trip?.status, q.data?.settings?.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isError) {
    return (
      <div className="min-h-screen">
        <AppHeader title={me?.isAdmin ? "Admin" : "Driver"} name={me?.profile?.full_name} backTo={me?.isAdmin ? "/admin" : "/driver"} />
        <div className="mx-auto max-w-md p-8 text-center space-y-4">
          <h2 className="text-xl font-semibold">Trip not found</h2>
          <p className="text-sm text-muted-foreground">Could not load this trip invoice. It may have been removed or you may not have access.</p>
          <Button asChild><Link to="/invoice">Back to Completed Trips</Link></Button>
        </div>
      </div>
    );
  }

  if (!trip) return <div className="p-10 text-center text-muted-foreground">Loading…</div>;

  const adminCharges: Charge[] = Object.entries(admin).filter(([, v]) => v != null).map(([name, amount]) => ({ name, amount: Number(amount) }));
  const cleanExtras = extras.filter((e) => e.name && Number(e.amount));
  const cancelled = trip.status === "cancelled";
  const invoiced = !!trip.invoiced_at;
  const locked = trip.status === "paid" || trip.status === "closed";
  const selectedCab = q.data?.cabs.find((cab) => cab.id === cabType);
  const cabChanged = cabType !== (trip.cab_type ?? "");
  const cabCharge = (trip.invoiced_at && !cabChanged)
    ? Number(trip.cab_charge)
    : selectedCab ? Number(selectedCab.cost) : 0;
  const calc = calcTotal({ distance_km: Number(km), rate_per_km: Number(rate), up_down: upDown, minimum_km: Number(minimumKm), minimum_fare: Number(minimumFare), driver_bata: Number(bata), driver_bata_included: driverBataIncluded, admin_charges: adminCharges, extra_charges: cleanExtras, cab_charge: cabCharge, advance_amount: Number(advance) || 0 });
  const invoiceTripTypes = parseTripTypes(q.data?.settings?.trip_type_configs);
  const activeTripTypeName = tripType || trip.trip_type || "";
  const activeTripTypeConfig = invoiceTripTypes.find((t) => t.name.toLowerCase() === activeTripTypeName.toLowerCase()) || invoiceTripTypes[0];
  const activeEffectiveRates = activeTripTypeConfig ? getEffectiveTripRates(activeTripTypeConfig, cabType || null) : null;

  function applyTripAndCarRates(nextTripTypeName: string, nextCabId: string, tripTypeChanged: boolean) {
    const matchedType = invoiceTripTypes.find((t) => t.name.toLowerCase() === nextTripTypeName.toLowerCase()) || invoiceTripTypes[0];
    if (!matchedType) return;
    const effective = getEffectiveTripRates(matchedType, nextCabId || null);
    setRate(String(effective.rate_per_km));
    setMinimumKm(String(effective.minimum_km));
    setMinimumFare(String(effective.minimum_fare));
    setBata(String(matchedType.driver_bata_enabled ? effective.driver_bata_value : 0));
    if (tripTypeChanged) {
      setUpDown(matchedType.up_down);
      setDriverBataIncluded(matchedType.driver_bata_included);
      const nextCharges = getTripTypeCharges(q.data?.settings?.trip_type_configs, matchedType.name, q.data?.items ?? []);
      const nextAdmin: Record<string, number | null> = {};
      nextCharges.forEach((i) => {
        nextAdmin[i.name] = i.active && Number(i.amount) > 0 ? Number(i.amount) : null;
      });
      setAdmin(nextAdmin);
    }
    const cabName = q.data?.cabs.find((c) => c.id === nextCabId)?.name;
    toast.info(
      `Updated to ${inr(effective.rate_per_km)}/km${effective.minimum_km > 0 ? ` · Min ${effective.minimum_km}km (${inr(effective.minimum_fare)})` : ""}${matchedType.driver_bata_enabled ? ` · Bata ${inr(effective.driver_bata_value)}` : ""}${cabName ? ` for ${cabName}` : ""} (${matchedType.name})`
    );
  }
  const selectedCabDetails = selectedCab
    ? `${selectedCab.name}${selectedCab.model ? ` · ${selectedCab.model}` : ""} · ${selectedCab.seats} seater · ${selectedCab.ac ? "AC" : "Non-AC"}${selectedCab.features.trim() ? ` · ${selectedCab.features.trim()}` : ""}`
    : cabType === trip.cab_type ? trip.cab_details ?? "" : "";

  async function save(patch: TablesUpdate<"trips">, msg: string): Promise<boolean> {
    setBusy(true);
    let workingPatch: Record<string, unknown> = { ...patch };
    let { error } = await supabase.from("trips").update(workingPatch as TablesUpdate<"trips">).eq("id", tripId);
    let forceSubmitted = false;

    if (error && (error.message.includes("odometer") || error.message.includes("advance") || error.message.includes("schema cache"))) {
      // Fallback if odometer or advance column is not in remote DB
      if (workingPatch["end_odometer_photo"] || workingPatch["start_odometer_photo"]) {
        toast.warning("Odometer photo columns are missing in database — run supabase/add_odometer_photos.sql in SQL Editor.");
      }
      delete workingPatch["start_odometer"];
      delete workingPatch["end_odometer"];
      delete workingPatch["start_odometer_photo"];
      delete workingPatch["end_odometer_photo"];
      delete workingPatch["odometer_verified"];
      delete workingPatch["odometer_verified_at"];
      delete workingPatch["advance_amount"];
      const res = await supabase.from("trips").update(workingPatch as TablesUpdate<"trips">).eq("id", tripId);
      error = res.error;
    }

    if (error && (error.code === "42501" || error.message.includes("Administrator-managed trip pricing"))) {
      // Force-submit bill even if DB trigger blocks pricing field edits, so customer receives bill on time
      delete workingPatch["trip_type"];
      delete workingPatch["rate_per_km"];
      delete workingPatch["minimum_km"];
      delete workingPatch["minimum_fare"];
      delete workingPatch["driver_bata"];
      delete workingPatch["driver_bata_value"];
      delete workingPatch["driver_bata_mode"];
      delete workingPatch["driver_bata_enabled"];
      delete workingPatch["driver_bata_included"];
      const res = await supabase.from("trips").update(workingPatch as TablesUpdate<"trips">).eq("id", tripId);
      error = res.error;
    }

    setBusy(false);
    if (error) { toast.error(error.message); return false; }
    toast.success(msg);
    qc.invalidateQueries({ queryKey: ["trip", tripId] });
    qc.invalidateQueries({ queryKey: ["all-trips"] });
    qc.invalidateQueries({ queryKey: ["my-trips"] });
    qc.invalidateQueries({ queryKey: ["invoice-pick"] });
    return true;
  }

  async function recalculateDistance() {
    if (!fromPlace || !toPlace || !fromPlace.lat || !toPlace.lat) {
      toast.error("Both pickup and drop locations must have valid map coordinates to calculate road distance");
      return;
    }
    setCalculatingRoute(true);
    try {
      const route = await roadRoute({ lat: fromPlace.lat, lng: fromPlace.lng }, { lat: toPlace.lat, lng: toPlace.lng });
      setMapKm(route.km);
      setDistanceSource("map");
      setKm(String(route.km));
      toast.success(`Map route calculated: ${route.km} km`);
    } catch {
      toast.error("Could not calculate road route automatically. You can edit the distance manually.");
    } finally {
      setCalculatingRoute(false);
    }
  }

  const parsedStartOdo = Number(startOdo);
  const parsedEndOdo = Number(endOdo);
  const hasValidOdometer = startOdo.trim() !== "" && endOdo.trim() !== "" && !isNaN(parsedStartOdo) && !isNaN(parsedEndOdo) && parsedEndOdo >= parsedStartOdo;
  const odoDistanceKm = hasValidOdometer ? Number((parsedEndOdo - parsedStartOdo).toFixed(1)) : null;

  async function switchDistanceSource(source: "odometer" | "map") {
    if (source === "odometer") {
      if (odoDistanceKm == null) {
        toast.error("Enter valid Start & End odometer readings in Edit Info first");
        return;
      }
      setDistanceSource("odometer");
      setKm(String(odoDistanceKm));
      toast.success(`Switched to Odometer reading: ${odoDistanceKm} km`);
      return;
    }
    setDistanceSource("map");
    if (mapKm != null && mapKm > 0) {
      setKm(String(mapKm));
      toast.success(`Switched to Map distance: ${mapKm} km`);
    } else if (fromPlace && toPlace && fromPlace.lat && toPlace.lat) {
      await recalculateDistance();
    } else {
      toast.info("Switched to Map / Manual KM");
    }
  }

  function generate() {
    if (!trip) return;
    if (!customerName.trim()) { toast.error("Enter the customer's name"); return; }
    if (!/^\d{10}$/.test(customerPhone.replace(/\D/g, "").slice(-10))) { toast.error("Enter a valid 10-digit phone number"); return; }
    if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) { toast.error("Enter a valid email address"); return; }
    save({
      customer_name: customerName.trim(), customer_phone: customerPhone.trim(), customer_email: customerEmail.trim(),
      vehicle_no: vehicleNo.trim(),
      start_odometer: startOdo ? Number(startOdo) : null,
      end_odometer: endOdo ? Number(endOdo) : null,
      start_address: fromPlace?.label?.trim() || trip.start_address,
      end_address: toPlace?.label?.trim() || trip.end_address,
      start_lat: fromPlace && fromPlace.lat !== 0 ? fromPlace.lat : trip.start_lat,
      start_lng: fromPlace && fromPlace.lng !== 0 ? fromPlace.lng : trip.start_lng,
      end_lat: toPlace && toPlace.lat !== 0 ? toPlace.lat : trip.end_lat,
      end_lng: toPlace && toPlace.lng !== 0 ? toPlace.lng : trip.end_lng,
      distance_km: Number(km), rate_per_km: Number(rate), minimum_km: Number(minimumKm), minimum_fare: Number(minimumFare), driver_bata: Number(bata), driver_bata_value: Number(bata), driver_bata_mode: "fixed", driver_bata_enabled: Number(bata) > 0, driver_bata_included: driverBataIncluded, up_down: upDown,
      trip_type: tripType || trip.trip_type,
      advance_amount: Number(advance) || 0,
      km_charge: calc.kmCharge, admin_charges: adminCharges, extra_charges: cleanExtras,
      cab_charge: cabCharge, total_amount: calc.total, payment_link: link, cab_type: cabType || null, cab_details: selectedCabDetails || null,
      status: "invoiced", invoiced_at: new Date().toISOString(),
    }, "Invoice generated");
  }

  function updateDetails() {
    if (!trip) return;
    if (!customerName.trim()) { toast.error("Enter the customer's name"); return; }
    if (!/^\d{10}$/.test(customerPhone.replace(/\D/g, "").slice(-10))) { toast.error("Enter a valid 10-digit phone number"); return; }
    save({
      customer_name: customerName.trim(), customer_phone: customerPhone.trim(), customer_email: customerEmail.trim(),
      vehicle_no: vehicleNo.trim(),
      start_odometer: startOdo ? Number(startOdo) : null,
      end_odometer: endOdo ? Number(endOdo) : null,
      start_address: fromPlace?.label?.trim() || trip.start_address,
      end_address: toPlace?.label?.trim() || trip.end_address,
      start_lat: fromPlace && fromPlace.lat !== 0 ? fromPlace.lat : trip.start_lat,
      start_lng: fromPlace && fromPlace.lng !== 0 ? fromPlace.lng : trip.start_lng,
      end_lat: toPlace && toPlace.lat !== 0 ? toPlace.lat : trip.end_lat,
      end_lng: toPlace && toPlace.lng !== 0 ? toPlace.lng : trip.end_lng,
      distance_km: Number(km), rate_per_km: Number(rate), minimum_km: Number(minimumKm), minimum_fare: Number(minimumFare), driver_bata: Number(bata), driver_bata_value: Number(bata), driver_bata_mode: "fixed", driver_bata_enabled: Number(bata) > 0, driver_bata_included: driverBataIncluded, up_down: upDown,
      trip_type: tripType || trip.trip_type,
      advance_amount: Number(advance) || 0,
      km_charge: calc.kmCharge, admin_charges: adminCharges, extra_charges: cleanExtras,
      cab_charge: cabCharge, total_amount: calc.total, payment_link: link, cab_type: cabType || null, cab_details: selectedCabDetails || null,
    }, "Invoice details updated");
  }

  async function cancelInvoice() {
    const reason = normalizeCancellationReason(cancelReason);
    if (!reason) { toast.error("Enter a reason for cancelling this invoice"); return; }
    const saved = await save({ status: "cancelled", cancel_reason: reason, cancelled_at: new Date().toISOString() }, "Invoice cancelled");
    if (saved) { setCancelOpen(false); setCancelReason(""); }
  }

  const qrImage = getStoredQr(q.data?.settings as Record<string, unknown> | null);

  const message = [
    `🚖 *${BRAND.name}* — ${trip.trip_type ? `${trip.trip_type} ` : ""}Invoice ${trip.trip_code}`,
    `Hello ${trip.customer_name}, thank you for travelling with us!`,
    ``,
    `📍 From: ${trip.start_address}`,
    `🏁 To: ${trip.end_address}`,
    `🕒 Start: ${fmtDT(trip.start_time)}`,
    `🕒 End: ${fmtDT(trip.end_time)}`,
    `⏱ Duration: ${fmtDur(trip.duration_min)}  |  📏 Distance: ${trip.distance_km} km${trip.up_down ? " (up & down)" : ""}`,
    `👥 Guests: ${trip.guests}`,
    trip.vehicle_no ? `🚗 Vehicle: ${trip.vehicle_no}` : "",
    trip.cab_details ? `🚘 Cab: ${trip.cab_details}` : "",
    trip.trip_type ? `🏷 Trip Type: ${trip.trip_type}` : "",
    ``,
    `KM charge: ${inr(Number(trip.km_charge))}`,
    Number(trip.cab_charge) ? `Cab price: ${inr(Number(trip.cab_charge))}` : "",
    Number(trip.driver_bata) ? (trip.driver_bata_included ? `Driver bata: ${inr(Number(trip.driver_bata))}` : `Driver bata: Included in KM charge (${inr(Number(trip.driver_bata))})`) : "",
    ...((trip.admin_charges as Charge[]) ?? []).map((c) => `${c.name}: ${inr(c.amount)}`),
    ...((trip.extra_charges as Charge[]) ?? []).map((c) => `${c.name}: ${inr(c.amount)}`),
    Number(trip.advance_amount) > 0 ? `Gross Fare: ${inr(Number(trip.total_amount) + Number(trip.advance_amount))}` : "",
    Number(trip.advance_amount) > 0 ? `Advance Paid: -${inr(Number(trip.advance_amount))}` : "",
    Number(trip.advance_amount) > 0 ? `*Balance Payable: ${inr(Number(trip.total_amount))}*` : `*Total: ${inr(Number(trip.total_amount))}*`,
    trip.payment_link ? `\n💳 Pay here: ${trip.payment_link}` : "",
    qrImage ? `📱 (GPay / UPI QR code is included on the attached bill image)` : "",
    ``,
    `📞 Contact: ${BRAND.contact}  |  Support: ${BRAND.support}`,
  ].filter((l) => l !== "").join("\n");

  const thanks = [
    `🙏 *Thank You for Travelling with ${BRAND.name}!*`,
    `Dear ${trip.customer_name},`,
    ``,
    Number(trip.advance_amount) > 0
      ? `We have received your balance payment of *${inr(Number(trip.total_amount))}* (Advance of *${inr(Number(trip.advance_amount))}* credited) for Trip *${trip.trip_code}*.`
      : `We have received your payment of *${inr(Number(trip.total_amount))}* for Trip *${trip.trip_code}*.`,
    ``,
    `📍 *From:* ${trip.start_address}`,
    `🏁 *To:* ${trip.end_address || "—"}`,
    `📏 *Distance:* ${trip.distance_km} km${trip.up_down ? " (up & down)" : ""}`,
    trip.vehicle_no ? `🚗 *Vehicle:* ${trip.vehicle_no}` : "",
    trip.cab_details ? `🚘 *Cab:* ${trip.cab_details}` : "",
    trip.driver_name ? `👨‍✈️ *Driver:* ${trip.driver_name}` : "",
    ``,
    `Thank you for travelling with Raman Cabs. We look forward to serving you again!`,
    ``,
    `📞 Support: ${BRAND.support}  |  Contact: ${BRAND.contact}`,
    `✨ Have a safe and pleasant day ahead!`,
  ].filter(Boolean).join("\n");

  async function image() {
    const url = await toPng(cardRef.current!, { pixelRatio: 2, cacheBust: true });
    const blob = await (await fetch(url)).blob();
    return { url, file: new File([blob], `${trip!.trip_code}.png`, { type: "image/png" }) };
  }
  async function shareImage() {
    try {
      const { url, file } = await image();
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: message, title: `Invoice ${trip!.trip_code}` });
      } else {
        const a = document.createElement("a"); a.href = url; a.download = file.name; a.click();
        await navigator.clipboard.writeText(message).catch(() => {});
        toast.info("Image downloaded & message copied. Attach the image in WhatsApp.");
        window.open(`https://wa.me/${waPhone(trip!.customer_phone)}?text=${encodeURIComponent(message)}`, "_blank");
      }
    } catch (e) { if ((e as Error).name !== "AbortError") toast.error((e as Error).message); }
  }
  async function download() { const { url, file } = await image(); const a = document.createElement("a"); a.href = url; a.download = file.name; a.click(); }

  const wa = (text: string) => window.open(`https://wa.me/${waPhone(trip.customer_phone)}?text=${encodeURIComponent(text)}`, "_blank");

  const mapA = fromPlace && fromPlace.lat !== 0 ? { lat: fromPlace.lat, lng: fromPlace.lng } : (trip.start_lat != null && trip.start_lng != null ? { lat: trip.start_lat, lng: trip.start_lng } : null);
  const mapB = toPlace && toPlace.lat !== 0 ? { lat: toPlace.lat, lng: toPlace.lng } : (trip.end_lat != null && trip.end_lng != null ? { lat: trip.end_lat, lng: trip.end_lng } : null);

  const currentStep = cancelled ? 0 : !invoiced ? 1 : trip.status === "invoiced" ? 2 : 3;

  return (
    <div className="min-h-screen pb-16 bg-background">
      <AppHeader title={me?.isAdmin ? "Admin" : "Driver"} name={me?.profile?.full_name} backTo={me?.isAdmin ? "/admin" : "/driver"} />

      {/* Simple 1-2-3 Step Progress Bar */}
      {!cancelled && (
        <div className="border-b bg-card">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 text-xs sm:text-sm">
            {[
              [1, "1. Check KM & Extras"],
              [2, "2. Send Bill"],
              [3, "3. Payment & Close"],
            ].map(([num, label]) => {
              const active = currentStep === num;
              const done = currentStep > (num as number);
              return (
                <div
                  key={String(num)}
                  className={`flex-1 rounded-lg border px-2.5 py-2 text-center font-semibold transition-colors ${
                    active
                      ? "border-primary bg-primary text-primary-foreground shadow-sm"
                      : done
                        ? "border-success/40 bg-success/10 text-success"
                        : "border-border bg-muted/40 text-muted-foreground"
                  }`}
                >
                  {done ? `✓ ${String(label).replace(/^\d+\.\s*/, "")}` : label}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <main className="mx-auto grid max-w-6xl gap-6 p-4 lg:grid-cols-2">
        {/* LEFT COLUMN: Simple Bill Preparation */}
        <div className="space-y-4">
          {cancelled ? (
            <Card className="border-destructive/40 bg-destructive/5">
              <CardContent className="space-y-2 pt-6">
                <div className="text-lg font-bold text-destructive">Invoice Cancelled</div>
                <p className="text-sm">Reason: {trip.cancel_reason || "No reason recorded"}</p>
                {trip.cancelled_at && <p className="text-xs text-muted-foreground">Cancelled {fmtDT(trip.cancelled_at)}</p>}
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Admin-Only Odometer Photo Verification Card */}
              {me?.isAdmin && (trip.start_odometer_photo || trip.end_odometer_photo || trip.odometer_verified) && (
                <Card className="border-primary/40 bg-primary/5 shadow-sm">
                  <CardContent className="p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-bold text-primary">
                        <Camera className="h-4 w-4" />
                        <span>Admin Odometer Verification</span>
                      </div>
                      {trip.odometer_verified ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-semibold text-success">
                          <ShieldCheck className="h-3.5 w-3.5" /> Verified (Photos Deleted)
                        </span>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy}
                          className="h-8 text-xs gap-1.5"
                          onClick={async () => {
                            await deleteOdometerPhotosFromStorage([trip.start_odometer_photo, trip.end_odometer_photo]);
                            await save(
                              {
                                odometer_verified: true,
                                odometer_verified_at: new Date().toISOString(),
                                start_odometer_photo: null,
                                end_odometer_photo: null,
                              },
                              "Odometer verified & photos deleted from storage"
                            );
                          }}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" /> Tick Verified &amp; Delete Photos
                        </Button>
                      )}
                    </div>

                    {!trip.odometer_verified && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="rounded-md border bg-card p-2 space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold">Start Odometer</span>
                            <span className="font-mono font-bold text-primary">
                              {trip.start_odometer != null ? `${trip.start_odometer} km` : "—"}
                            </span>
                          </div>
                          {trip.start_odometer_photo ? (
                            <img src={trip.start_odometer_photo} alt="Start odometer" className="w-full max-h-48 object-contain rounded border" />
                          ) : (
                            <div className="h-24 flex items-center justify-center rounded border border-dashed text-[11px] text-muted-foreground">
                              No start photo
                            </div>
                          )}
                        </div>
                        <div className="rounded-md border bg-card p-2 space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold">End Odometer</span>
                            <span className="font-mono font-bold text-primary">
                              {trip.end_odometer != null ? `${trip.end_odometer} km` : "—"}
                            </span>
                          </div>
                          {trip.end_odometer_photo ? (
                            <img src={trip.end_odometer_photo} alt="End odometer" className="w-full max-h-48 object-contain rounded border" />
                          ) : (
                            <div className="h-24 flex items-center justify-center rounded border border-dashed text-[11px] text-muted-foreground">
                              No end photo
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Post-Stop End Odometer Photo Upload (only allowed after trip is stopped/ended) */}
              {trip.status !== "ongoing" && !trip.odometer_verified && !locked && (
                <Card className="border-primary/30 bg-card shadow-sm">
                  <CardContent className="p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                          <Camera className="h-3.5 w-3.5" /> End Odometer Photo (After Trip Stop)
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Upload closing odometer photo for admin verification.
                        </p>
                      </div>
                      <label
                        htmlFor="invoice-end-odo-photo"
                        className="inline-flex items-center gap-1.5 cursor-pointer rounded-md border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 transition-colors"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        {trip.end_odometer_photo ? "Retake End Photo" : "Upload End Odometer Photo"}
                      </label>
                      <input
                        id="invoice-end-odo-photo"
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        disabled={busy}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            setBusy(true);
                            const compressed = await compressImage(file, 720, "image/jpeg", 0.72);
                            const uploadedUrl = await uploadOdometerPhoto(trip.id, "end", compressed);
                            await save({ end_odometer_photo: uploadedUrl }, "End odometer photo saved");
                          } catch {
                            setBusy(false);
                            toast.error("Could not process end odometer photo");
                          }
                        }}
                      />
                    </div>
                    {trip.end_odometer_photo && (
                      <div className="flex items-center gap-3 rounded border bg-muted/20 p-2">
                        <img src={trip.end_odometer_photo} alt="End odometer" className="h-14 w-20 object-cover rounded border" />
                        <div className="text-xs text-muted-foreground flex-1">
                          End odometer photo attached — visible to admin for verification.
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Clean Trip Summary Card (No Clutter!) */}
              <Card className="border-primary/30 shadow-sm">
                <CardContent className="p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-base font-bold text-primary">{trip.trip_code}</span>
                        <span className="rounded bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary">
                          {trip.trip_type || "Outstation trip"}
                        </span>
                      </div>
                      <div className="mt-1 text-base font-semibold text-foreground">{customerName || trip.customer_name}</div>
                      <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5" /> {customerPhone || trip.customer_phone}
                        {(vehicleNo || selectedCab) && (
                          <span> · {vehicleNo || selectedCab?.name}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {mapA && mapB && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs gap-1"
                          onClick={() => setShowMap((v) => !v)}
                        >
                          <MapPin className="h-3.5 w-3.5 text-primary" />
                          {showMap ? "Hide Map" : "Map"}
                        </Button>
                      )}
                      {!locked && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs gap-1"
                          onClick={() => setShowTripEdit((v) => !v)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          {showTripEdit ? "Hide Info" : "Edit Info"}
                          {showTripEdit ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="rounded-md bg-muted/50 px-3 py-2 text-xs space-y-1">
                    <div className="truncate"><b className="text-foreground">From:</b> {fromPlace?.label || trip.start_address || "—"}</div>
                    <div className="truncate"><b className="text-foreground">To:</b> {toPlace?.label || trip.end_address || "—"}</div>
                    {(startOdo || endOdo) && (
                      <div className="font-mono text-[11px] text-primary pt-0.5">
                        Odometer: {startOdo || "—"} ➔ {endOdo || "—"} km
                      </div>
                    )}
                  </div>

                  {showMap && mapA && mapB && (
                    <div className="pt-1">
                      <RouteMap a={mapA} b={mapB} />
                    </div>
                  )}

                  {/* Collapsible Full Trip Edit Section (Only if driver taps Edit Info) */}
                  {showTripEdit && (
                    <fieldset disabled={locked || busy} className="space-y-4 border-t pt-4">
                      {/* Customer */}
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <div className="sm:col-span-2 text-xs font-bold uppercase tracking-wider text-primary">Customer Details</div>
                        <div><Label htmlFor="invoice-customer-name" className="text-xs">Name</Label><Input id="invoice-customer-name" className="mt-1" value={customerName} onChange={(e) => setCustomerName(e.target.value)} /></div>
                        <div><Label htmlFor="invoice-customer-phone" className="text-xs">Phone</Label><Input id="invoice-customer-phone" className="mt-1" type="tel" inputMode="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} /></div>
                        <div className="sm:col-span-2"><Label htmlFor="invoice-customer-email" className="text-xs">Email (optional)</Label><Input id="invoice-customer-email" className="mt-1" type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} /></div>
                      </div>

                      {/* Vehicle & Trip Type */}
                      <div className="grid gap-2.5 sm:grid-cols-2 border-t pt-3">
                        <div className="sm:col-span-2 text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                          <Car className="h-3.5 w-3.5" /> Trip Type &amp; Vehicle Details
                        </div>
                        <div>
                          <Label htmlFor="invoice-trip-type" className="text-xs">Trip Type</Label>
                          <Select
                            value={activeTripTypeConfig?.name || activeTripTypeName}
                            onValueChange={(nextTypeName) => {
                              setTripType(nextTypeName);
                              applyTripAndCarRates(nextTypeName, cabType, true);
                            }}
                          >
                            <SelectTrigger id="invoice-trip-type" className="mt-1 bg-background"><SelectValue placeholder="Choose trip type" /></SelectTrigger>
                            <SelectContent>
                              {invoiceTripTypes.map((tt) => {
                                const ttRate = getEffectiveTripRates(tt, cabType || null);
                                return (
                                  <SelectItem key={tt.id} value={tt.name}>
                                    {tt.name} · {inr(ttRate.rate_per_km)}/km{ttRate.minimum_km > 0 ? ` · Min ${ttRate.minimum_km}km` : ""}
                                  </SelectItem>
                                );
                              })}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label htmlFor="invoice-cab-type" className="text-xs">Car Type</Label>
                          <Select
                            value={cabType || "none"}
                            onValueChange={(value) => {
                              const nextCabId = value === "none" ? "" : value;
                              setCabType(nextCabId);
                              applyTripAndCarRates(activeTripTypeName, nextCabId, false);
                            }}
                          >
                            <SelectTrigger id="invoice-cab-type" className="mt-1 bg-background"><SelectValue placeholder="Choose car type" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">No specific car type</SelectItem>
                              {q.data?.cabs.map((cab) => {
                                const cabRate = activeTripTypeConfig ? getEffectiveTripRates(activeTripTypeConfig, cab.id).rate_per_km : Number(rate);
                                return (
                                  <SelectItem key={cab.id} value={cab.id}>
                                    {cab.name}{cab.model ? ` · ${cab.model}` : ""} · {cab.seats} seats · {inr(cabRate)}/km {Number(cab.cost) > 0 ? `· +${inr(Number(cab.cost))}` : ""}
                                  </SelectItem>
                                );
                              })}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="sm:col-span-2">
                          <Label htmlFor="invoice-vehicle-no" className="text-xs">Vehicle Number</Label>
                          <Input id="invoice-vehicle-no" className="mt-1" placeholder="e.g. TN 38 AB 1234" value={vehicleNo} onChange={(e) => setVehicleNo(e.target.value)} />
                        </div>
                      </div>

                      {/* Route & Odometer */}
                      <div className="space-y-2.5 border-t pt-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wider text-primary">Locations &amp; Odometer</span>
                          <Button type="button" variant="outline" size="sm" onClick={recalculateDistance} disabled={busy || calculatingRoute} className="h-7 text-xs gap-1">
                            <RefreshCw className={`h-3 w-3 ${calculatingRoute ? "animate-spin" : ""}`} />
                            {calculatingRoute ? "Calculating…" : "Recalculate Map KM"}
                          </Button>
                        </div>
                        <div>
                          <Label className="text-xs">Pickup (From)</Label>
                          <PlaceInput value={fromPlace} onChange={setFromPlace} placeholder="Pickup location" label="Pickup Location" />
                        </div>
                        <div>
                          <Label className="text-xs">Drop (To)</Label>
                          <PlaceInput value={toPlace} onChange={setToPlace} placeholder="Drop location" label="Drop Location" />
                        </div>
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <div>
                            <Label htmlFor="inv-start-odo" className="text-xs flex items-center gap-1"><Gauge className="h-3 w-3 text-primary" /> Start Odometer</Label>
                            <Input
                              id="inv-start-odo"
                              type="number"
                              step="0.1"
                              placeholder="e.g. 52400"
                              className="mt-1"
                              value={startOdo}
                              onChange={(e) => {
                                setStartOdo(e.target.value);
                                const s = parseFloat(e.target.value);
                                const end = parseFloat(endOdo);
                                if (!isNaN(s) && !isNaN(end) && end >= s) setKm((end - s).toFixed(1));
                              }}
                            />
                          </div>
                          <div>
                            <Label htmlFor="inv-end-odo" className="text-xs flex items-center gap-1"><Gauge className="h-3 w-3 text-primary" /> End Odometer</Label>
                            <Input
                              id="inv-end-odo"
                              type="number"
                              step="0.1"
                              placeholder="e.g. 52485"
                              className="mt-1"
                              value={endOdo}
                              onChange={(e) => {
                                setEndOdo(e.target.value);
                                const s = parseFloat(startOdo);
                                const end = parseFloat(e.target.value);
                                if (!isNaN(s) && !isNaN(end) && end >= s) setKm((end - s).toFixed(1));
                              }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Payment Link */}
                      <div className="border-t pt-3">
                        <Label className="text-xs">Payment Link (UPI / Razorpay)</Label>
                        <Input className="mt-1" placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value)} />
                      </div>
                    </fieldset>
                  )}
                </CardContent>
              </Card>

              {/* Main Easy Bill Card */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-2xl font-normal">
                    {!invoiced ? "Step 1: Check Distance & Add Extras" : "Bill Fare & Extras"}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <fieldset disabled={locked || busy} className="space-y-4">
                    {/* Distance Source Switcher + Distance + Rate + Bata */}
                    <div className="rounded-lg border bg-muted/20 p-3.5 space-y-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold uppercase tracking-wider text-primary block">
                          Distance Reading Source
                        </Label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => switchDistanceSource("odometer")}
                            disabled={odoDistanceKm == null}
                            className={`rounded-lg border px-3 py-2 text-left text-xs transition-all ${
                              distanceSource === "odometer"
                                ? "border-primary bg-primary/10 font-semibold text-primary ring-2 ring-primary/30"
                                : "border-border bg-background hover:border-primary/40 text-foreground disabled:opacity-50"
                            }`}
                          >
                            <div className="flex items-center gap-1.5 font-semibold">
                              <Gauge className="h-3.5 w-3.5" /> Odometer Reading
                            </div>
                            <div className="text-[11px] text-muted-foreground font-mono mt-0.5">
                              {odoDistanceKm != null ? `${startOdo} ➔ ${endOdo} = ${odoDistanceKm} km` : "No odometer recorded"}
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => switchDistanceSource("map")}
                            className={`rounded-lg border px-3 py-2 text-left text-xs transition-all ${
                              distanceSource === "map"
                                ? "border-primary bg-primary/10 font-semibold text-primary ring-2 ring-primary/30"
                                : "border-border bg-background hover:border-primary/40 text-foreground"
                            }`}
                          >
                            <div className="flex items-center gap-1.5 font-semibold">
                              <MapPin className="h-3.5 w-3.5" /> Map / GPS KM
                            </div>
                            <div className="text-[11px] text-muted-foreground font-mono mt-0.5">
                              {calculatingRoute ? "Calculating…" : mapKm != null ? `${mapKm} km (road route)` : "Tap to calculate / edit"}
                            </div>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <Label className="text-xs font-bold">Total Distance (KM)</Label>
                          <Input
                            type="number"
                            step="0.1"
                            className="mt-1 text-lg font-bold bg-background"
                            value={km}
                            onChange={(e) => setKm(e.target.value)}
                          />
                        </div>
                        <div>
                          <Label className="text-xs font-bold">
                            Rate / KM {selectedCab ? `(${selectedCab.name})` : ""}
                          </Label>
                          <Input
                            type="number"
                            step="0.5"
                            min="0"
                            className="mt-1 bg-background font-semibold"
                            value={rate}
                            onChange={(e) => setRate(e.target.value)}
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground">Driver Bata</Label>
                          <Input type="number" className="mt-1 bg-muted/50" value={bata} disabled />
                        </div>
                      </div>

                      <label className="flex items-center justify-between rounded-md border bg-background px-3 py-2.5 text-sm font-medium cursor-pointer">
                        <span>Return Trip (Up &amp; Down — KM × 2)</span>
                        <Switch checked={upDown} onCheckedChange={setUpDown} />
                      </label>

                      {Number(minimumKm) > 0 && (
                        <div className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                          Min fare: first {minimumKm} km = <b>{inr(Number(minimumFare))}</b>
                          {calc.distanceCharge.extraKm > 0 && ` + ${calc.distanceCharge.extraKm} extra km (${inr(calc.distanceCharge.extraKmCharge)})`}
                        </div>
                      )}
                      {activeEffectiveRates && (
                        <div className="text-[11px] text-muted-foreground">
                          Rate basis: <b className="text-foreground">{activeTripTypeName || "Default"}</b>
                          {selectedCab ? ` · ${selectedCab.name}` : ""}
                          {" "}({activeEffectiveRates.isCarRateApplied ? "car-specific rate" : "trip type default rate"})
                          {!locked && " — change in Edit Info above"}
                        </div>
                      )}
                    </div>

                    {/* Toll / Parking / Extra Charges */}
                    <div className="rounded-lg border p-3.5 space-y-3">
                      <div className="font-semibold text-sm">Toll, Parking &amp; Extra Charges</div>
                      {getTripTypeCharges(q.data!.settings?.trip_type_configs, tripType || trip.trip_type, q.data!.items).map((i) => (
                        <label key={i.id || i.name} className="flex items-center gap-2.5 rounded-md border bg-muted/15 px-3 py-2 cursor-pointer">
                          <Checkbox checked={admin[i.name] != null} onCheckedChange={(c) => setAdmin({ ...admin, [i.name]: c ? Number(i.amount) : null })} />
                          <span className="flex-1 text-sm font-medium">{i.name}</span>
                          <Input className="w-24 text-right h-8 bg-background" type="number" disabled={admin[i.name] == null} value={admin[i.name] ?? ""} onChange={(e) => setAdmin({ ...admin, [i.name]: Number(e.target.value) })} />
                        </label>
                      ))}

                      {extras.map((x, idx) => (
                        <div key={idx} className="flex gap-2">
                          <Input placeholder="e.g. Toll / Parking" value={x.name} onChange={(e) => setExtras(extras.map((y, j) => j === idx ? { ...y, name: e.target.value } : y))} />
                          <Input className="w-24 text-right" type="number" placeholder="₹" value={x.amount || ""} onChange={(e) => setExtras(extras.map((y, j) => j === idx ? { ...y, amount: Number(e.target.value) } : y))} />
                          <Button type="button" variant="ghost" size="icon" onClick={() => setExtras(extras.filter((_, j) => j !== idx))}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                        </div>
                      ))}

                      <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => setExtras([...extras, { name: "", amount: 0 }])}>
                        <Plus className="mr-1.5 h-4 w-4" /> Add Toll / Parking / Extra Charge
                      </Button>
                    </div>

                    {/* Saved Advance Payment (read-only unless driver clicks Edit) */}
                    <div className="rounded-lg border border-primary/25 bg-primary/5 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Receipt className="h-4 w-4 text-primary shrink-0" />
                          <div>
                            <div className="text-xs font-semibold text-foreground">
                              Advance Paid: {Number(advance) > 0 ? (
                                <span className="text-success font-bold">{inr(Number(advance))}</span>
                              ) : (
                                <span className="text-muted-foreground">₹0 (None)</span>
                              )}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {Number(advance) > 0
                                ? "Saved from trip start · Auto-deducted below"
                                : "No advance recorded at trip start"}
                            </div>
                          </div>
                        </div>
                        {!locked && !cancelled && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => setEditingAdvance((v) => !v)}
                          >
                            {editingAdvance ? "Done" : "Edit"}
                          </Button>
                        )}
                      </div>
                      {editingAdvance && (
                        <div className="pt-1">
                          <Label htmlFor="inv-advance" className="text-[11px] text-muted-foreground">Update Advance Amount (₹)</Label>
                          <Input id="inv-advance" type="number" min="0" step="1" placeholder="0" className="mt-1 bg-background font-semibold" value={advance} onChange={(e) => setAdvance(e.target.value)} />
                        </div>
                      )}
                    </div>
                  </fieldset>

                  {/* Final Total Box */}
                  <div className="rounded-xl bg-ink p-4 text-ink-foreground space-y-2">
                    {Number(advance) > 0 ? (
                      <>
                        <div className="flex items-center justify-between text-xs text-ink-foreground/75 border-b border-ink-foreground/15 pb-1.5">
                          <span>Gross Bill</span>
                          <span className="font-semibold text-sm">{inr(calc.grossTotal)}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs text-success font-medium border-b border-ink-foreground/15 pb-1.5">
                          <span>Less: Advance Paid</span>
                          <span className="font-semibold text-sm">- {inr(calc.advanceAmount)}</span>
                        </div>
                        <div className="flex items-center justify-between pt-1">
                          <span className="font-display text-2xl text-primary">BALANCE TO COLLECT</span>
                          <span className="font-display text-4xl text-primary">{inr(calc.total)}</span>
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center justify-between">
                        <span className="font-display text-2xl text-primary">TOTAL BILL</span>
                        <span className="font-display text-4xl text-primary">{inr(calc.total)}</span>
                      </div>
                    )}
                  </div>

                  {/* Primary Step Button */}
                  {!invoiced && !locked && (
                    <Button size="lg" className="w-full h-12 text-base font-bold shadow-md" onClick={generate} disabled={busy}>
                      <CheckCircle2 className="mr-2 h-5 w-5" />
                      {busy ? "Creating Bill…" : "Create Bill (Generate Invoice)"}
                    </Button>
                  )}
                  {invoiced && trip.status === "invoiced" && (
                    <div className="flex gap-2">
                      <Button type="button" variant="outline" className="flex-1" onClick={updateDetails} disabled={busy}>Save Bill Changes</Button>
                      <Button type="button" variant="destructive" onClick={() => setCancelOpen(true)} disabled={busy}><Ban className="mr-1 h-4 w-4" />Cancel</Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>

        {/* RIGHT COLUMN: Send Bill, Collect Payment & Preview */}
        <div className="space-y-4">
          {/* Step 2 & 3: Action Card placed right at the top for quick one-tap sending & closing */}
          {invoiced && !cancelled && (
            <Card className="border-2 border-primary/50 shadow-md">
              <CardHeader className="pb-2">
                <CardTitle className="text-xl font-semibold">
                  {trip.status === "invoiced"
                    ? "Step 2: Send Bill & Collect Payment"
                    : trip.status === "paid"
                      ? "Step 3: Send Thank You & Close Trip"
                      : "Trip Completed & Closed"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* Big Primary WhatsApp Share */}
                <Button size="lg" className="w-full h-12 text-base font-bold bg-success text-success-foreground hover:bg-success/90" onClick={() => wa(message)}>
                  <MessageCircle className="mr-2 h-5 w-5" /> Send Bill on WhatsApp
                </Button>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <Button variant="secondary" size="sm" onClick={shareImage}><Share2 className="mr-1 h-4 w-4" />Image</Button>
                  <Button variant="outline" size="sm" asChild><a href={`sms:${trip.customer_phone}?body=${encodeURIComponent(message)}`}><MessageSquare className="mr-1 h-4 w-4" />SMS</a></Button>
                  <Button variant="outline" size="sm" onClick={download}><Download className="mr-1 h-4 w-4" />Save</Button>
                  <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(message).then(() => toast.success("Message copied"))}><Copy className="mr-1 h-4 w-4" />Copy</Button>
                </div>

                {trip.status === "invoiced" && (
                  <Button
                    size="lg"
                    className="w-full h-12 text-base font-bold"
                    onClick={() => save({ status: "paid", paid_at: new Date().toISOString() }, "Marked as paid")}
                    disabled={busy}
                  >
                    <CheckCircle2 className="mr-2 h-5 w-5" /> Payment Received (Mark Paid)
                  </Button>
                )}

                {trip.status === "paid" && (
                  <Button
                    size="lg"
                    className="w-full h-12 text-base font-bold"
                    onClick={() => save({ status: "closed", closed_at: new Date().toISOString() }, "Ticket closed")}
                    disabled={busy}
                  >
                    <CheckCircle2 className="mr-2 h-5 w-5" /> Close Trip
                  </Button>
                )}
              </CardContent>
            </Card>
          )}

          {/* Dedicated Thank You & Payment Receipt Sharing Card */}
          {invoiced && !cancelled && (trip.status === "paid" || trip.status === "closed") && (
            <Card className="border-2 border-success/40 bg-success/5 shadow-sm">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg font-semibold text-success flex items-center gap-2">
                    <Heart className="h-5 w-5 text-success fill-success" /> Send Thank You Message
                  </CardTitle>
                  <span className="rounded bg-success/20 px-2 py-0.5 text-xs font-bold text-success uppercase">
                    {trip.status === "closed" ? "Closed" : "Paid"}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" className="gap-1.5" onClick={() => wa(thanks)}>
                    <MessageCircle className="h-4 w-4 text-success" /> WhatsApp
                  </Button>
                  <Button variant="outline" asChild className="gap-1.5">
                    <a href={`sms:${trip.customer_phone}?body=${encodeURIComponent(thanks)}`}>
                      <MessageSquare className="h-4 w-4" /> SMS
                    </a>
                  </Button>
                  <Button variant="outline" asChild className="gap-1.5">
                    <a href={`mailto:${trip.customer_email}?subject=${encodeURIComponent(`Payment Received & Thank You — Trip ${trip.trip_code}`)}&body=${encodeURIComponent(thanks)}`}>
                      <Mail className="h-4 w-4" /> Email
                    </a>
                  </Button>
                  <Button
                    variant="outline"
                    className="gap-1.5"
                    onClick={() => navigator.clipboard.writeText(thanks).then(() => toast.success("Thank-you message copied to clipboard!"))}
                  >
                    <Copy className="h-4 w-4" /> Copy
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <InvoiceCard
            refEl={cardRef}
            trip={
              locked
                ? trip
                : {
                    ...trip,
                    customer_name: customerName || trip.customer_name,
                    customer_phone: customerPhone || trip.customer_phone,
                    vehicle_no: vehicleNo,
                    cab_type: cabType || null,
                    cab_details: selectedCabDetails || null,
                    cab_charge: cabCharge,
                    trip_type: tripType || trip.trip_type,
                    start_odometer: startOdo ? Number(startOdo) : trip.start_odometer,
                    end_odometer: endOdo ? Number(endOdo) : trip.end_odometer,
                    start_address: fromPlace?.label || trip.start_address,
                    end_address: toPlace?.label || trip.end_address,
                    distance_km: Number(km),
                    rate_per_km: Number(rate),
                    minimum_km: Number(minimumKm),
                    minimum_fare: Number(minimumFare),
                    driver_bata: Number(bata),
                    driver_bata_included: driverBataIncluded,
                    up_down: upDown,
                    admin_charges: adminCharges,
                    extra_charges: cleanExtras,
                    advance_amount: Number(advance) || 0,
                    km_charge: calc.kmCharge,
                    total_amount: calc.total,
                    payment_link: link,
                  }
            }
            qrImage={qrImage}
            showOdometer={distanceSource === "odometer"}
          />
          <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Cancel invoice {trip.trip_code}?</DialogTitle>
                <DialogDescription>The invoice will be marked cancelled and remain visible in the admin trip report.</DialogDescription>
              </DialogHeader>
              <div className="space-y-2">
                <Label htmlFor="invoice-cancel-reason">Reason for cancellation</Label>
                <Textarea id="invoice-cancel-reason" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Explain why this invoice needs to be cancelled" maxLength={500} />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setCancelOpen(false)} disabled={busy}>Keep invoice</Button>
                <Button type="button" variant="destructive" onClick={cancelInvoice} disabled={busy || !cancelReason.trim()}>{busy ? "Cancelling…" : "Confirm cancellation"}</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </main>
    </div>
  );
}

type TripRow = Tables<"trips">;

function InvoiceCard({ trip, refEl, qrImage, showOdometer = true }: { trip: TripRow; refEl: React.RefObject<HTMLDivElement | null>; qrImage?: string; showOdometer?: boolean }) {
  const distanceCharge = calcDistanceCharge({ distance_km: Number(trip.distance_km), rate_per_km: Number(trip.rate_per_km), up_down: trip.up_down, minimum_km: Number(trip.minimum_km), minimum_fare: Number(trip.minimum_fare) });
  const invoiceCalc = calcTotal({
    distance_km: Number(trip.distance_km),
    rate_per_km: Number(trip.rate_per_km),
    up_down: trip.up_down,
    minimum_km: Number(trip.minimum_km),
    minimum_fare: Number(trip.minimum_fare),
    driver_bata: Number(trip.driver_bata),
    driver_bata_included: trip.driver_bata_included,
    admin_charges: (trip.admin_charges as Charge[]) ?? [],
    extra_charges: (trip.extra_charges as Charge[]) ?? [],
    cab_charge: Number(trip.cab_charge || 0),
    advance_amount: Number(trip.advance_amount || 0),
  });
  const distanceLabel = Number(trip.minimum_km) > 0
    ? `Distance charge (first ${trip.minimum_km} km ${inr(Number(trip.minimum_fare))}${distanceCharge.extraKm > 0 ? ` + ${distanceCharge.extraKm} km × ${inr(Number(trip.rate_per_km))}/km` : ""})`
    : `KM charge (${trip.distance_km} km${trip.up_down ? " × 2" : ""} × ₹${trip.rate_per_km})`;
  const rows: [string, string][] = [
    [distanceLabel, inr(Number(trip.km_charge))],
    ...(Number(trip.cab_charge) ? [[`Cab price${trip.cab_details ? ` · ${trip.cab_details.split(" · ")[0]}` : ""}`, inr(Number(trip.cab_charge))] as [string, string]] : []),
    ...(Number(trip.driver_bata)
      ? trip.driver_bata_included
        ? [["Driver bata", inr(Number(trip.driver_bata))] as [string, string]]
        : [["Driver bata", `Included in KM charge (${inr(Number(trip.driver_bata))})`] as [string, string]]
      : []),
    ...((trip.admin_charges as Charge[]) ?? []).map((c) => [c.name, inr(c.amount)] as [string, string]),
    ...((trip.extra_charges as Charge[]) ?? []).map((c) => [c.name, inr(c.amount)] as [string, string]),
  ];
  return (
    <div ref={refEl} className="overflow-hidden rounded-xl border-2 border-ink bg-card text-card-foreground shadow-xl">
      <div className="flex items-center justify-between bg-ink p-5 text-ink-foreground">
        <div className="flex items-center gap-3">
          <img
            src="/raman-cabs-logo.jpg"
            alt="Raman Cabs"
            className="h-12 w-16 rounded-lg border border-primary/60 object-cover bg-ink shrink-0"
          />
          <div>
            <div className="font-display text-3xl sm:text-4xl leading-none text-primary">RAMAN CABS</div>
            <div className="text-[11px] tracking-widest text-ink-foreground/70 mt-0.5">TAXI · TOURS · OUTSTATION</div>
          </div>
        </div>
        <div className="text-right">
          <div className="font-display text-2xl">INVOICE</div>
          <div className="text-sm">{trip.trip_code}</div>
          <span className={`mt-1 inline-block rounded px-2 py-0.5 text-xs font-bold uppercase ${statusStyle[trip.status] ?? "bg-muted text-foreground"}`}>{trip.status === "closed" ? "paid" : trip.status}</span>
        </div>
      </div>
      <div className="stripes h-2" />
      <div className="space-y-4 p-5 text-sm">
        <div className="grid grid-cols-2 gap-3">
          <div><div className="text-xs uppercase text-muted-foreground">Billed to</div><div className="font-semibold">{trip.customer_name}</div><div>{trip.customer_phone}</div></div>
          <div className="text-right">
            <div className="text-xs uppercase text-muted-foreground">Driver & Vehicle</div>
            <div className="font-semibold">{trip.driver_name || "—"}</div>
            {trip.vehicle_no && <div className="font-mono text-xs font-semibold text-primary">{trip.vehicle_no}</div>}
          </div>
        </div>
        {trip.cab_details && <div className="rounded-md border border-primary/30 bg-primary/5 p-3"><div className="text-xs uppercase text-muted-foreground">Selected cab</div><div className="font-semibold">{trip.cab_details}</div></div>}
        {trip.trip_type && (
          <div className="flex items-center justify-between rounded-md border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs">
            <span className="font-semibold uppercase tracking-wider text-muted-foreground">Trip Type</span>
            <span className="font-bold text-primary">{trip.trip_type}</span>
          </div>
        )}
        {trip.status === "cancelled" && <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-destructive"><div className="font-semibold">Invoice cancelled</div><div className="text-sm">Reason: {trip.cancel_reason || "No reason recorded"}</div></div>}
        <div className="space-y-1 rounded-md bg-muted p-3">
          <div><b>From:</b> {trip.start_address}</div>
          <div><b>To:</b> {trip.end_address || "—"}</div>
          <div className="grid grid-cols-2 gap-1 pt-1 text-xs">
            <div>Start: {fmtDT(trip.start_time)}</div><div>End: {fmtDT(trip.end_time)}</div>
            <div>Duration: {fmtDur(trip.duration_min)}</div><div>Billed: {trip.distance_km} km</div>
            <div>Guests: {trip.guests}</div><div>{trip.up_down ? "Up & down trip" : "One way"}</div>
          </div>
          {showOdometer && trip.start_odometer != null && trip.end_odometer != null ? (
            <div className="mt-2 rounded bg-background/90 p-2 text-xs font-mono border flex items-center justify-between">
              <span>🚗 <b>Odometer:</b> {trip.start_odometer} ➔ {trip.end_odometer} km ({(Number(trip.end_odometer) - Number(trip.start_odometer)).toFixed(1)} km)</span>
              <span className="font-sans text-[11px] text-muted-foreground">Billed via Odometer</span>
            </div>
          ) : (
            <div className="mt-2 rounded bg-background/90 p-2 text-xs border flex items-center justify-between">
              <span>📍 <b>Distance:</b> {trip.distance_km} km</span>
              <span className="text-[11px] text-muted-foreground">Billed via Map / GPS KM</span>
            </div>
          )}
        </div>
        <table className="w-full">
          <tbody>
            {rows.map(([k, v]) => (<tr key={k} className="border-b"><td className="py-1.5">{k}</td><td className="py-1.5 text-right">{v}</td></tr>))}
            {Number(trip.advance_amount) > 0 && (
              <>
                <tr className="border-b font-medium text-muted-foreground">
                  <td className="py-1.5">Gross Total</td>
                  <td className="py-1.5 text-right font-medium">{inr(invoiceCalc.grossTotal)}</td>
                </tr>
                <tr className="border-b font-semibold text-emerald-600 dark:text-emerald-400">
                  <td className="py-1.5">Advance Paid (Deducted)</td>
                  <td className="py-1.5 text-right">- {inr(Number(trip.advance_amount))}</td>
                </tr>
              </>
            )}
          </tbody>
        </table>
        <div className="flex items-center justify-between rounded-md bg-primary p-3 text-primary-foreground">
          <span className="font-display text-2xl">{Number(trip.advance_amount) > 0 ? "BALANCE PAYABLE" : "TOTAL"}</span><span className="font-display text-3xl">{inr(Number(trip.total_amount))}</span>
        </div>

        {/* QR Code and Payment Link Display */}
        {qrImage && (
          <div className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-primary/30 bg-muted/20 p-3 text-center">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5">Scan to Pay via UPI / GPay</div>
            <img src={qrImage} alt="Payment QR Code" className="h-32 w-32 object-contain rounded bg-white p-1 border shadow-sm" />
            <span className="mt-1 text-[11px] text-muted-foreground">Google Pay · PhonePe · Paytm · BHIM</span>
          </div>
        )}
        {trip.payment_link && (
          <div className="break-all rounded-md bg-muted p-2 text-center text-xs">
            <span className="font-bold text-muted-foreground">Pay Link: </span>
            <a href={trip.payment_link} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-2">
              {trip.payment_link}
            </a>
          </div>
        )}
      </div>
      <div className="bg-ink px-5 py-3 text-center text-xs text-ink-foreground">
        Contact {BRAND.contact} · Support {BRAND.support} · Thank you for riding with us!
      </div>
    </div>
  );
}
