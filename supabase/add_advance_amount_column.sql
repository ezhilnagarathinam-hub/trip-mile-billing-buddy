-- Run this in your Supabase Dashboard -> SQL Editor (https://supabase.com/dashboard/project/iarfvwlxmrwbcxpsflso/sql/new):

-- Add advance_amount column to trips table
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS advance_amount numeric DEFAULT 0;

-- Reload PostgREST schema cache so Supabase immediately recognizes the new column
NOTIFY pgrst, 'reload schema';
