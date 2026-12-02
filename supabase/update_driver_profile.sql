-- Run this in your Supabase SQL Editor to support extended driver profile details:
-- (License Number, Date of Birth, Address, etc.)

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS license_no text DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS dob text DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS address text DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS emergency_contact text DEFAULT '';

-- Reload schema cache so Supabase immediately recognizes the new columns
NOTIFY pgrst, 'reload schema';
