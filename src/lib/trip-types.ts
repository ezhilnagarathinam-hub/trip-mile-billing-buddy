export interface TripChargeItem {
  id: string;
  name: string;
  amount: number;
  active: boolean;
}

export interface TripTypeConfig {
  id: string;
  name: string;
  rate_per_km: number;
  minimum_km: number;
  minimum_fare: number;
  up_down: boolean;
  driver_bata_enabled: boolean;
  driver_bata_mode: "fixed" | "percentage";
  driver_bata_value: number;
  driver_bata_included: boolean; // true: bill separately to customer on invoice; false: included in km charge
  additional_charges: TripChargeItem[];
}

export function getDefaultChargesForType(name: string): TripChargeItem[] {
  const lower = name.toLowerCase();
  if (lower.includes("local")) {
    return [
      { id: "c_loc_1", name: "Toll / Parking", amount: 50, active: true },
      { id: "c_loc_2", name: "Waiting charge (per hr)", amount: 100, active: false },
    ];
  }
  if (lower.includes("day")) {
    return [
      { id: "c_day_1", name: "Toll / Parking (avg)", amount: 100, active: true },
      { id: "c_day_2", name: "Driver food / allowance", amount: 150, active: true },
      { id: "c_day_3", name: "Night halt charge", amount: 300, active: false },
    ];
  }
  return [
    { id: "c_out_1", name: "Toll / Parking (avg)", amount: 100, active: true },
    { id: "c_out_2", name: "Night charge", amount: 0, active: false },
    { id: "c_out_3", name: "State permit / tax", amount: 0, active: false },
  ];
}

export const DEFAULT_TRIP_TYPES: TripTypeConfig[] = [
  {
    id: "outstation",
    name: "Outstation trip",
    rate_per_km: 14,
    minimum_km: 0,
    minimum_fare: 0,
    up_down: true,
    driver_bata_enabled: true,
    driver_bata_mode: "fixed",
    driver_bata_value: 300,
    driver_bata_included: true,
    additional_charges: [
      { id: "c_out_1", name: "Toll / Parking (avg)", amount: 100, active: true },
      { id: "c_out_2", name: "Night charge", amount: 0, active: false },
      { id: "c_out_3", name: "State permit / tax", amount: 0, active: false },
    ],
  },
  {
    id: "local",
    name: "Local trip",
    rate_per_km: 16,
    minimum_km: 10,
    minimum_fare: 250,
    up_down: false,
    driver_bata_enabled: false,
    driver_bata_mode: "fixed",
    driver_bata_value: 0,
    driver_bata_included: false,
    additional_charges: [
      { id: "c_loc_1", name: "Toll / Parking", amount: 50, active: true },
      { id: "c_loc_2", name: "Waiting charge (per hr)", amount: 100, active: false },
    ],
  },
  {
    id: "day_rent",
    name: "Day rent",
    rate_per_km: 15,
    minimum_km: 100,
    minimum_fare: 2000,
    up_down: false,
    driver_bata_enabled: true,
    driver_bata_mode: "fixed",
    driver_bata_value: 400,
    driver_bata_included: true,
    additional_charges: [
      { id: "c_day_1", name: "Toll / Parking (avg)", amount: 100, active: true },
      { id: "c_day_2", name: "Driver food / allowance", amount: 150, active: true },
      { id: "c_day_3", name: "Night halt charge", amount: 300, active: false },
    ],
  },
];

export function parseTripTypes(raw: unknown): TripTypeConfig[] {
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_TRIP_TYPES;
  return raw.map((item, index) => {
    const o = typeof item === "object" && item !== null ? (item as Record<string, unknown>) : {};
    const typeName = String(o["name"] || `Trip Type ${index + 1}`);

    let charges: TripChargeItem[] = [];
    if (Array.isArray(o["additional_charges"]) && o["additional_charges"].length > 0) {
      charges = o["additional_charges"].map((c: any, cIdx: number) => ({
        id: String(c.id || `c_${index}_${cIdx}`),
        name: String(c.name || ""),
        amount: Number(c.amount ?? 0),
        active: Boolean(c.active ?? true),
      })).filter((c) => c.name.trim() !== "");
    } else {
      charges = getDefaultChargesForType(typeName);
    }

    return {
      id: String(o["id"] || `type_${index}_${Date.now()}`),
      name: typeName,
      rate_per_km: Number(o["rate_per_km"] ?? 14),
      minimum_km: Number(o["minimum_km"] ?? 0),
      minimum_fare: Number(o["minimum_fare"] ?? 0),
      up_down: Boolean(o["up_down"] ?? false),
      driver_bata_enabled: Boolean(o["driver_bata_enabled"] ?? true),
      driver_bata_mode: o["driver_bata_mode"] === "percentage" ? "percentage" : "fixed",
      driver_bata_value: Number(o["driver_bata_value"] ?? 0),
      driver_bata_included: Boolean(o["driver_bata_included"] ?? true),
      additional_charges: charges,
    };
  });
}

export function getTripTypeCharges(
  tripTypeConfigs: unknown,
  targetTripTypeName?: string | null,
  globalFallback: TripChargeItem[] = []
): TripChargeItem[] {
  const configs = parseTripTypes(tripTypeConfigs);
  if (!targetTripTypeName) {
    return configs[0]?.additional_charges ?? globalFallback;
  }
  const match = configs.find(
    (c) => c.name.toLowerCase() === targetTripTypeName.toLowerCase()
  );
  if (match && match.additional_charges && match.additional_charges.length > 0) {
    return match.additional_charges;
  }
  return globalFallback.length > 0 ? globalFallback : getDefaultChargesForType(targetTripTypeName);
}

const QR_STORAGE_KEY = "ramancabs_payment_qr";

export function getStoredQr(settingsObj?: Record<string, unknown> | null): string {
  if (settingsObj && typeof settingsObj["payment_qr_image"] === "string" && settingsObj["payment_qr_image"]) {
    return settingsObj["payment_qr_image"];
  }
  if (Array.isArray(settingsObj?.["trip_type_configs"]) && settingsObj["trip_type_configs"].length > 0) {
    const first = settingsObj["trip_type_configs"][0] as Record<string, unknown>;
    if (typeof first?.["qr_code_image"] === "string" && first["qr_code_image"]) {
      return first["qr_code_image"];
    }
  }
  if (typeof window !== "undefined") {
    return localStorage.getItem(QR_STORAGE_KEY) || "";
  }
  return "";
}

export function setStoredQr(dataUrl: string): void {
  if (typeof window !== "undefined") {
    if (dataUrl) {
      localStorage.setItem(QR_STORAGE_KEY, dataUrl);
    } else {
      localStorage.removeItem(QR_STORAGE_KEY);
    }
  }
}

export function compressImage(file: File, maxSize = 350): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let { width, height } = img;
        if (width > height) {
          if (width > maxSize) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          }
        } else {
          if (height > maxSize) {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/png", 0.85));
      };
      img.onerror = reject;
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
