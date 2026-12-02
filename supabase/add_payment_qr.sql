-- Optional schema upgrade for native QR image column
-- Run this in Supabase SQL editor if you wish to store the QR code directly in a dedicated column:

ALTER TABLE public.settings ADD COLUMN IF NOT EXISTS payment_qr_image text NOT NULL DEFAULT '';
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS payment_qr_image text NOT NULL DEFAULT '';
