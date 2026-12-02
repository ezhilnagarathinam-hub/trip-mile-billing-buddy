// Map services: OpenStreetMap Nominatim (places) + OSRM (road distance).
export type Pt = { lat: number; lng: number; accuracy?: number };

export function parseLocationLinkOrCoords(input: string): Pt | null {
  if (!input || typeof input !== "string") return null;
  const str = input.trim();

  // 1. Matches: q=lat,lng or query=lat,lng or daddr=lat,lng or ll=lat,lng
  const queryMatch = str.match(/(?:q|query|daddr|ll)=([+-]?\d+(?:\.\d+)?)[,\s]+([+-]?\d+(?:\.\d+)?)/i);
  if (queryMatch?.[1] && queryMatch[2]) {
    const lat = parseFloat(queryMatch[1]);
    const lng = parseFloat(queryMatch[2]);
    if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { lat, lng };
    }
  }

  // 2. Matches: @lat,lng
  const atMatch = str.match(/@([+-]?\d+(?:\.\d+)?),([+-]?\d+(?:\.\d+)?)/);
  if (atMatch?.[1] && atMatch[2]) {
    const lat = parseFloat(atMatch[1]);
    const lng = parseFloat(atMatch[2]);
    if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { lat, lng };
    }
  }

  // 3. Matches: lat, lng (e.g. "11.016844, 76.955832" or "11.0168 76.9558")
  const plainMatch = str.match(/^([+-]?\d+(?:\.\d+)?)[,\s]+([+-]?\d+(?:\.\d+)?)$/);
  if (plainMatch?.[1] && plainMatch[2]) {
    const lat = parseFloat(plainMatch[1]);
    const lng = parseFloat(plainMatch[2]);
    if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { lat, lng };
    }
  }

  return null;
}

export function getPosition(): Promise<Pt> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("GPS not supported on this device"));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({
        lat: p.coords.latitude,
        lng: p.coords.longitude,
        accuracy: Math.round(p.coords.accuracy),
      }),
      (e) => {
        let msg = "Could not get current GPS location";
        if (e.code === 1) msg = "Location permission denied. Please allow location access or mark manually on map.";
        else if (e.code === 2) msg = "GPS position unavailable. Please mark manually on map.";
        else if (e.code === 3) msg = "Location request timed out. Please retry or mark manually on map.";
        reject(new Error(msg));
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  });
}

export async function reverseGeocode(p: Pt): Promise<string> {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${p.lat}&lon=${p.lng}&zoom=18`);
    const j = await r.json();
    return j.display_name ?? `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`;
  } catch {
    return `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`;
  }
}

export async function searchPlace(q: string): Promise<{ label: string; lat: number; lng: number }[]> {
  const trimmed = q.trim();
  if (trimmed.length < 3) return [];

  // Check if user pasted a link or coordinates
  const parsed = parseLocationLinkOrCoords(trimmed);
  if (parsed) {
    const label = await reverseGeocode(parsed);
    return [{ label, lat: parsed.lat, lng: parsed.lng }];
  }

  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=5&q=${encodeURIComponent(trimmed)}`);
    const j = (await r.json()) as { display_name: string; lat: string; lon: string }[];
    return j.map((x) => ({ label: x.display_name, lat: +x.lat, lng: +x.lon }));
  } catch {
    return [];
  }
}

export async function roadRoute(a: Pt, b: Pt): Promise<{ km: number; coords: [number, number][] }> {
  try {
    const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson`);
    const j = await r.json();
    const route = j.routes?.[0];
    if (!route) throw new Error("no route");
    return {
      km: Math.round((route.distance / 1000) * 10) / 10,
      coords: route.geometry.coordinates.map((c: [number, number]) => [c[1], c[0]]),
    };
  } catch {
    // Fallback: straight-line × 1.3 road factor
    const R = 6371, dLat = ((b.lat - a.lat) * Math.PI) / 180, dLng = ((b.lng - a.lng) * Math.PI) / 180;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
    const km = 2 * R * Math.asin(Math.sqrt(h)) * 1.3;
    return { km: Math.round(km * 10) / 10, coords: [[a.lat, a.lng], [b.lat, b.lng]] };
  }
}
