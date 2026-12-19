import { describe, expect, it } from "vitest";
import { getEffectiveTripRates, parseTripTypes, updateCarRateField, type TripTypeConfig } from "@/lib/trip-types";

const sampleTripType: TripTypeConfig = {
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
  additional_charges: [],
  car_rates: {
    sedan: { rate_per_km: 13, driver_bata_value: 250 },
    suv: { rate_per_km: 18, minimum_km: 250, minimum_fare: 4500, driver_bata_value: 400 },
  },
};

describe("trip type & car-wise rate resolution", () => {
  it("applies car-specific rate and bata overrides when configured", () => {
    const sedan = getEffectiveTripRates(sampleTripType, "sedan");
    expect(sedan.rate_per_km).toBe(13);
    expect(sedan.driver_bata_value).toBe(250);
    expect(sedan.minimum_km).toBe(0);
    expect(sedan.isCarRateApplied).toBe(true);

    const suv = getEffectiveTripRates(sampleTripType, "suv");
    expect(suv.rate_per_km).toBe(18);
    expect(suv.minimum_km).toBe(250);
    expect(suv.minimum_fare).toBe(4500);
    expect(suv.driver_bata_value).toBe(400);
    expect(suv.isCarRateApplied).toBe(true);
  });

  it("falls back to the trip type default rate for cars without overrides", () => {
    const newCar = getEffectiveTripRates(sampleTripType, "tempo");
    expect(newCar.rate_per_km).toBe(14);
    expect(newCar.minimum_km).toBe(0);
    expect(newCar.minimum_fare).toBe(0);
    expect(newCar.driver_bata_value).toBe(300);
    expect(newCar.isCarRateApplied).toBe(false);
  });

  it("preserves explicit zero overrides for minimum km/fare and bata while falling back for blank fields", () => {
    const withMin: TripTypeConfig = {
      ...sampleTripType,
      minimum_km: 10,
      minimum_fare: 250,
      car_rates: {
        hatch: { rate_per_km: 12, minimum_km: 0, minimum_fare: 0, driver_bata_value: 0 },
      },
    };
    const hatch = getEffectiveTripRates(withMin, "hatch");
    expect(hatch.rate_per_km).toBe(12);
    expect(hatch.minimum_km).toBe(0);
    expect(hatch.minimum_fare).toBe(0);
    expect(hatch.driver_bata_value).toBe(0);
    expect(hatch.isCarRateApplied).toBe(true);
  });

  it("updates and removes car rate fields cleanly", () => {
    const added = updateCarRateField(undefined, "innova", "rate_per_km", "20");
    expect(added["innova"]?.rate_per_km).toBe(20);

    const cleared = updateCarRateField(added, "innova", "rate_per_km", "");
    expect(cleared["innova"]).toBeUndefined();
  });

  it("parses legacy numeric car_rates entries into CarTypeRate objects", () => {
    const parsed = parseTripTypes([
      { id: "local", name: "Local trip", rate_per_km: 16, car_rates: { sedan: 15 } },
    ]);
    expect(parsed[0]?.car_rates?.["sedan"]?.rate_per_km).toBe(15);
  });
});
