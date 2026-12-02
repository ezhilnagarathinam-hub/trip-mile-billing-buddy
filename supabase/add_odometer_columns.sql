-- Run this in your Supabase Dashboard -> SQL Editor (https://supabase.com/dashboard/project/iarfvwlxmrwbcxpsflso/sql/new):

-- 1. Add vehicle odometer tracking & advance payment columns to trips
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS start_odometer numeric;
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS end_odometer numeric;
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS advance_amount numeric DEFAULT 0;

-- 2. Add driver profile detail columns to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS license_no text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS dob text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS address text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS emergency_contact text;

-- 3. Reload PostgREST schema cache so Supabase immediately recognizes the new columns
NOTIFY pgrst, 'reload schema';
