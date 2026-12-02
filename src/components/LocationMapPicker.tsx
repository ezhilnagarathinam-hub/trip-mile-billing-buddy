import { useEffect, useRef, useState } from "react";
import { Crosshair, MapPin, Search, Check, AlertCircle } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";
import { Pt, getPosition, parseLocationLinkOrCoords, reverseGeocode } from "@/lib/geo";
import { toast } from "sonner";

interface LocationMapPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  initialPt?: Pt | null;
  initialLabel?: string;
  onConfirm: (place: { label: string; lat: number; lng: number }) => void;
}

export function LocationMapPicker({
  open,
  onOpenChange,
  title = "Pick Accurate Location on Map",
  initialPt,
  initialLabel,
  onConfirm,
}: LocationMapPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<import("leaflet").Map | null>(null);
  const markerRef = useRef<import("leaflet").Marker | null>(null);

  const [pt, setPt] = useState<Pt>(initialPt || { lat: 11.0168, lng: 76.9558 });
  const [address, setAddress] = useState<string>(initialLabel || "");
  const [loadingAddress, setLoadingAddress] = useState(false);
  const [pasteInput, setPasteInput] = useState("");
  const [locating, setLocating] = useState(false);
  const [accuracy, setAccuracy] = useState<number | null>(null);

  useEffect(() => {
    if (initialPt) {
      setPt(initialPt);
      if (initialLabel) setAddress(initialLabel);
      else {
        reverseGeocode(initialPt).then(setAddress);
      }
    }
  }, [initialPt, initialLabel, open]);

  // Initialize or re-center Leaflet Map when dialog opens
  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const timer = setTimeout(async () => {
      if (!mapContainerRef.current || cancelled) return;
      const L = (await import("leaflet")).default;

      // Clean up previous instance
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }

      const map = L.map(mapContainerRef.current, {
        center: [pt.lat, pt.lng],
        zoom: 16,
        attributionControl: false,
      });
      mapInstanceRef.current = map;

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
      }).addTo(map);

      // Custom high-visibility map marker
      const pinIcon = L.divIcon({
        className: "custom-map-pin",
        html: `
          <div style="transform: translate(-50%, -100%);">
            <div style="background: #e11d48; width: 34px; height: 34px; border-radius: 50% 50% 50% 0; transform: rotate(-45deg); display: flex; align-items: center; justify-content: center; border: 3px solid #ffffff; box-shadow: 0 4px 10px rgba(0,0,0,0.35);">
              <div style="width: 10px; height: 10px; border-radius: 50%; background: #ffffff;"></div>
            </div>
          </div>
        `,
        iconSize: [34, 34],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([pt.lat, pt.lng], {
        icon: pinIcon,
        draggable: true,
      }).addTo(map);
      markerRef.current = marker;

      // When marker is dragged
      marker.on("dragend", async (e: any) => {
        const newPos = e.target.getLatLng();
        const newPt = { lat: newPos.lat, lng: newPos.lng };
        setPt(newPt);
        setLoadingAddress(true);
        const resolved = await reverseGeocode(newPt);
        setAddress(resolved);
        setLoadingAddress(false);
      });

      // When user clicks anywhere on map
      map.on("click", async (e: any) => {
        const newPt = { lat: e.latlng.lat, lng: e.latlng.lng };
        marker.setLatLng(e.latlng);
        setPt(newPt);
        setLoadingAddress(true);
        const resolved = await reverseGeocode(newPt);
        setAddress(resolved);
        setLoadingAddress(false);
      });

      map.invalidateSize();
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [open]);

  // Recenter map when pt changes programmatically
  const moveMapTo = async (newPt: Pt, newAccuracy?: number) => {
    setPt(newPt);
    if (newAccuracy !== undefined) setAccuracy(newAccuracy);
    if (mapInstanceRef.current && markerRef.current) {
      mapInstanceRef.current.setView([newPt.lat, newPt.lng], 16);
      markerRef.current.setLatLng([newPt.lat, newPt.lng]);
    }
    setLoadingAddress(true);
    const resolved = await reverseGeocode(newPt);
    setAddress(resolved);
    setLoadingAddress(false);
  };

  async function useCurrentGps() {
    setLocating(true);
    try {
      const pos = await getPosition();
      await moveMapTo({ lat: pos.lat, lng: pos.lng }, pos.accuracy);
      toast.success(`GPS locked with ±${pos.accuracy}m accuracy`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setLocating(false);
    }
  }

  function handlePasteParse() {
    if (!pasteInput.trim()) return;
    const parsed = parseLocationLinkOrCoords(pasteInput);
    if (parsed) {
      moveMapTo(parsed);
      setPasteInput("");
      toast.success("Location extracted from link / coordinates!");
    } else {
      toast.error("Could not parse coordinates. Paste a WhatsApp or Google Maps link, or lat,lng.");
    }
  }

  function handleConfirm() {
    if (!pt.lat || !pt.lng) {
      toast.error("Please pick a valid location on map");
      return;
    }
    onConfirm({
      label: address || `${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)}`,
      lat: pt.lat,
      lng: pt.lng,
    });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl p-0 overflow-hidden">
        <DialogHeader className="p-4 pb-2">
          <DialogTitle className="flex items-center gap-2 text-xl font-normal">
            <MapPin className="h-5 w-5 text-primary" /> {title}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Tap anywhere on the map or drag the pin. You can also paste a WhatsApp location link below.
          </DialogDescription>
        </DialogHeader>

        <div className="px-4 space-y-3">
          {/* Quick Paste WhatsApp Link / Coordinates input */}
          <div className="flex gap-2">
            <Input
              placeholder="Paste WhatsApp location link or Google Maps link or Lat, Lng..."
              className="text-xs h-9"
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handlePasteParse()}
            />
            <Button type="button" size="sm" variant="secondary" onClick={handlePasteParse} className="h-9 gap-1 text-xs whitespace-nowrap">
              <Search className="h-3.5 w-3.5" /> Parse Link
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={useCurrentGps}
              disabled={locating}
              className="h-9 gap-1 text-xs whitespace-nowrap"
              title="Use high accuracy GPS"
            >
              <Crosshair className="h-3.5 w-3.5 text-primary" />
              {locating ? "Locking GPS…" : "Live GPS"}
            </Button>
          </div>

          {/* Interactive Leaflet Map Container */}
          <div className="relative overflow-hidden rounded-lg border shadow-inner">
            <div ref={mapContainerRef} className="h-72 w-full" />
            <div className="absolute bottom-2 left-2 z-[400] rounded bg-background/90 backdrop-blur px-2 py-1 text-[11px] font-mono shadow border">
              📍 {pt.lat.toFixed(6)}, {pt.lng.toFixed(6)}
              {accuracy && <span className="ml-1 text-primary">· ±{accuracy}m</span>}
            </div>
          </div>

          {/* Selected Address Display */}
          <div className="rounded-md border bg-muted/40 p-2.5 text-xs space-y-1">
            <span className="font-semibold text-muted-foreground uppercase tracking-wider text-[10px]">Confirmed Address:</span>
            <div className="font-medium text-foreground">
              {loadingAddress ? "Finding address from coordinates…" : address || `${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)}`}
            </div>
          </div>
        </div>

        <DialogFooter className="p-4 pt-3 bg-muted/20 border-t flex items-center justify-between">
          <div className="text-[11px] text-muted-foreground hidden sm:flex items-center gap-1">
            <AlertCircle className="h-3.5 w-3.5 text-primary" />
            Drag the pin to the exact pickup / drop point
          </div>
          <div className="flex gap-2 w-full sm:w-auto justify-end">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button size="sm" onClick={handleConfirm} className="gap-1">
              <Check className="h-4 w-4" /> Confirm Location
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
