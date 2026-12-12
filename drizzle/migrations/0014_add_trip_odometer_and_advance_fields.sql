ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS start_odometer numeric;
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS end_odometer numeric;
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS advance_amount numeric DEFAULT 0;
NOTIFY pgrst, 'reload schema';