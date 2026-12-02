import { useEffect, useState } from "react";
import { Crosshair, MapPin, CheckCircle, ExternalLink } from "lucide-react";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { getPosition, reverseGeocode, searchPlace, parseLocationLinkOrCoords } from "@/lib/geo";
import { LocationMapPicker } from "./LocationMapPicker";
import { toast } from "sonner";

export type Place = { label: string; lat: number; lng: number; accuracy?: number } | null;

export function PlaceInput({
  value,
  onChange,
  placeholder,
  label = "Location",
}: {
  value: Place;
  onChange: (p: Place) => void;
  placeholder: string;
  label?: string;
}) {
  const [q, setQ] = useState(value?.label ?? "");
  const [res, setRes] = useState<{ label: string; lat: number; lng: number }[]>([]);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    if (value && value.label !== q) {
      setQ(value.label);
    }
  }, [value]);

  useEffect(() => {
    if (value && q === value.label) return;
    if (!q.trim()) {
      setRes([]);
      return;
    }

    // Check if user pasted a link or coordinates
    const parsed = parseLocationLinkOrCoords(q);
    if (parsed) {
      reverseGeocode(parsed).then((resolvedLabel) => {
        setRes([{ label: resolvedLabel, lat: parsed.lat, lng: parsed.lng }]);
      });
      return;
    }

    const t = setTimeout(() => searchPlace(q).then(setRes).catch(() => setRes([])), 400);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  async function gps() {
    setBusy(true);
    try {
      const p = await getPosition();
      const resolvedLabel = await reverseGeocode(p);
      setQ(resolvedLabel);
      setRes([]);
      onChange({ label: resolvedLabel, lat: p.lat, lng: p.lng, ...(p.accuracy !== undefined ? { accuracy: p.accuracy } : {}) });
      toast.success(`Location locked via GPS (±${p.accuracy || 10}m)`);
    } catch (e) {
      const msg = (e as Error).message || "Location access unavailable";
      toast.error(msg);
      // Automatically open map picker so the driver can effortlessly pick on map without getting stuck
      setPickerOpen(true);
    } finally {
      setBusy(false);
    }
  }

  function handleTextChange(newText: string) {
    setQ(newText);
    // If the driver is editing the text of an already verified place, preserve lat/lng
    if (value && value.lat && value.lng && value.lat !== 11.0168) {
      onChange({ ...value, label: newText });
    } else {
      // Check if text is a link or coordinates
      const parsed = parseLocationLinkOrCoords(newText);
      if (parsed) {
        reverseGeocode(parsed).then((resolved) => {
          onChange({ label: resolved, lat: parsed.lat, lng: parsed.lng });
        });
      } else if (newText.trim()) {
        // Allow typing a place name directly so driver is never blocked by GPS permission
        onChange({
          label: newText.trim(),
          lat: value?.lat || 11.0168,
          lng: value?.lng || 76.9558,
        });
      } else {
        onChange(null);
      }
    }
  }

  async function handleBlur() {
    if (q.trim() && (!value || value.lat === 11.0168)) {
      try {
        const places = await searchPlace(q.trim());
        if (places && places[0]) {
          onChange(places[0]);
        }
      } catch {
        // Keep user typed label
      }
    }
  }

  return (
    <div className="relative space-y-1">
      <div className="flex gap-1.5">
        <Input
          value={q}
          placeholder={placeholder}
          onChange={(e) => handleTextChange(e.target.value)}
          onBlur={handleBlur}
          className={value ? "border-primary/50" : ""}
        />

        {/* Live GPS Button */}
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={gps}
          disabled={busy}
          title="Use High-Accuracy GPS"
          className="shrink-0"
        >
          <Crosshair className={`h-4 w-4 ${busy ? "animate-spin text-primary" : "text-primary"}`} />
        </Button>

        {/* Pick or Edit on Map Button */}
        <Button
          type="button"
          variant="secondary"
          onClick={() => setPickerOpen(true)}
          title="Pick or Mark on Map"
          className="shrink-0 gap-1 text-xs"
        >
          <MapPin className="h-4 w-4 text-primary" />
          <span className="hidden sm:inline">Map Pin</span>
        </Button>
      </div>

      {/* Accuracy or Coordinates indicator */}
      {value && value.lat && value.lng && (
        <div className="flex items-center justify-between text-[11px] text-muted-foreground px-1">
          <span className="flex items-center gap-1 font-mono">
            <CheckCircle className="h-3 w-3 text-success" />
            {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
            {value.accuracy && <span className="text-primary font-sans"> · ±{value.accuracy}m GPS</span>}
          </span>
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="text-primary hover:underline flex items-center gap-0.5 text-[11px]"
          >
            Adjust on map <ExternalLink className="h-2.5 w-2.5" />
          </button>
        </div>
      )}

      {/* Auto-complete suggestions */}
      {res.length > 0 && (
        <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-md border bg-popover shadow-xl">
          {res.map((r, i) => (
            <button
              type="button"
              key={i}
              className="block w-full px-3 py-2 text-left text-xs hover:bg-accent border-b last:border-b-0"
              onClick={() => {
                setQ(r.label);
                setRes([]);
                onChange(r);
              }}
            >
              <div className="font-medium text-foreground">{r.label}</div>
              <div className="text-[10px] text-muted-foreground font-mono">
                {r.lat.toFixed(5)}, {r.lng.toFixed(5)}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Map Pin Picker Dialog */}
      <LocationMapPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        title={`Pick Accurate ${label}`}
        initialPt={value ? { lat: value.lat, lng: value.lng } : null}
        initialLabel={q}
        onConfirm={(chosenPlace) => {
          setQ(chosenPlace.label);
          setRes([]);
          onChange(chosenPlace);
        }}
      />
    </div>
  );
}
