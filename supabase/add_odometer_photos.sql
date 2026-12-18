-- Add odometer photo verification columns to trips table
-- Photos are stored temporarily until Admin verifies them, then nulled out to save space.
ALTER TABLE public.trips
  ADD COLUMN IF NOT EXISTS start_odometer_photo text,
  ADD COLUMN IF NOT EXISTS end_odometer_photo text,
  ADD COLUMN IF NOT EXISTS odometer_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS odometer_verified_at timestamptz;
