-- ==============================================================================
-- Raman Cabs / Trip Mile Billing Buddy - Database Schema for Supabase
-- Project ID: iarfvwlxmrwbcxpsflso
-- ==============================================================================

-- 1. Custom Types
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
    CREATE TYPE public.app_role AS ENUM ('admin', 'driver');
  END IF;
END $$;

-- 2. Profiles Table (Linked to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  license_no text DEFAULT '',
  dob text DEFAULT '',
  address text DEFAULT '',
  emergency_contact text DEFAULT '',
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. User Roles Table
CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);

-- 4. Role Helper Functions
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  );
$$;

CREATE OR REPLACE FUNCTION public.is_approved_driver(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = _user_id AND p.status = 'approved'
  ) AND public.has_role(_user_id, 'driver'::public.app_role);
$$;

-- 5. Trigger to handle new auth user signups
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, phone, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'phone', ''),
    COALESCE(NEW.email, '')
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'driver'::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 6. Settings Table
CREATE TABLE IF NOT EXISTS public.settings (
  id int PRIMARY KEY DEFAULT 1,
  rate_per_km numeric NOT NULL DEFAULT 14,
  up_down boolean NOT NULL DEFAULT true,
  driver_bata numeric NOT NULL DEFAULT 300,
  default_payment_link text NOT NULL DEFAULT '',
  minimum_km numeric NOT NULL DEFAULT 0,
  minimum_fare numeric NOT NULL DEFAULT 0,
  include_driver_bata_in_invoice boolean NOT NULL DEFAULT true,
  trip_type_configs jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT single_row CHECK (id = 1)
);

-- Seed default settings row if missing
INSERT INTO public.settings (
  id,
  rate_per_km,
  up_down,
  driver_bata,
  default_payment_link,
  minimum_km,
  minimum_fare,
  include_driver_bata_in_invoice,
  trip_type_configs
) VALUES (
  1,
  14,
  true,
  300,
  '',
  0,
  0,
  true,
  jsonb_build_array(
    jsonb_build_object(
      'name', 'Outstation',
      'rate_per_km', 14,
      'minimum_km', 0,
      'minimum_fare', 0,
      'up_down', true,
      'driver_bata_enabled', true,
      'driver_bata_mode', 'fixed',
      'driver_bata_value', 300,
      'payment_link', ''
    ),
    jsonb_build_object(
      'name', 'Local Trip',
      'rate_per_km', 14,
      'minimum_km', 0,
      'minimum_fare', 0,
      'up_down', true,
      'driver_bata_enabled', true,
      'driver_bata_mode', 'fixed',
      'driver_bata_value', 300,
      'payment_link', ''
    ),
    jsonb_build_object(
      'name', 'Day Rent',
      'rate_per_km', 14,
      'minimum_km', 0,
      'minimum_fare', 0,
      'up_down', true,
      'driver_bata_enabled', true,
      'driver_bata_mode', 'fixed',
      'driver_bata_value', 300,
      'payment_link', ''
    )
  )
)
ON CONFLICT (id) DO NOTHING;

-- 7. Charge Items Table
CREATE TABLE IF NOT EXISTS public.charge_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Seed default charge items
INSERT INTO public.charge_items (name, amount)
SELECT 'Toll / Parking (avg)', 100
WHERE NOT EXISTS (SELECT 1 FROM public.charge_items WHERE name = 'Toll / Parking (avg)');

INSERT INTO public.charge_items (name, amount)
SELECT 'Night charge', 0
WHERE NOT EXISTS (SELECT 1 FROM public.charge_items WHERE name = 'Night charge');

-- 8. Cab Types Catalog
CREATE TABLE IF NOT EXISTS public.cab_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  model text NOT NULL DEFAULT '',
  cost numeric NOT NULL DEFAULT 0,
  seats integer NOT NULL DEFAULT 4,
  ac boolean NOT NULL DEFAULT true,
  features text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 9. Trip Sequence & Trips Table
CREATE SEQUENCE IF NOT EXISTS public.trip_seq START 1001;

CREATE TABLE IF NOT EXISTS public.trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_code text NOT NULL UNIQUE DEFAULT ('RT-' || nextval('public.trip_seq')::text),
  driver_id uuid NOT NULL,
  driver_name text NOT NULL DEFAULT '',
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  customer_email text NOT NULL DEFAULT '',
  guests int NOT NULL DEFAULT 1,
  vehicle_no text NOT NULL DEFAULT '',
  start_time timestamptz,
  end_time timestamptz,
  start_lat double precision,
  start_lng double precision,
  start_address text NOT NULL DEFAULT '',
  end_lat double precision,
  end_lng double precision,
  end_address text NOT NULL DEFAULT '',
  distance_km numeric NOT NULL DEFAULT 0,
  start_odometer numeric,
  end_odometer numeric,
  advance_amount numeric NOT NULL DEFAULT 0,
  duration_min int NOT NULL DEFAULT 0,
  rate_per_km numeric NOT NULL DEFAULT 0,
  up_down boolean NOT NULL DEFAULT false,
  km_charge numeric NOT NULL DEFAULT 0,
  driver_bata numeric NOT NULL DEFAULT 0,
  admin_charges jsonb NOT NULL DEFAULT '[]'::jsonb,
  extra_charges jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_amount numeric NOT NULL DEFAULT 0,
  payment_link text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'ongoing',
  invoiced_at timestamptz,
  paid_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  cab_type text,
  cab_details text,
  cab_charge numeric NOT NULL DEFAULT 0,
  cancel_reason text,
  cancelled_at timestamptz,
  minimum_km numeric NOT NULL DEFAULT 0,
  minimum_fare numeric NOT NULL DEFAULT 0,
  driver_bata_settled boolean NOT NULL DEFAULT false,
  driver_bata_settled_at timestamptz,
  driver_bata_included boolean NOT NULL DEFAULT true,
  trip_type text NOT NULL DEFAULT 'Outstation',
  driver_bata_mode text NOT NULL DEFAULT 'fixed',
  driver_bata_enabled boolean NOT NULL DEFAULT true,
  driver_bata_value numeric NOT NULL DEFAULT 0
);

-- 10. Driver Bata Bills Table
CREATE TABLE IF NOT EXISTS public.driver_bata_bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_code text NOT NULL UNIQUE DEFAULT ('BB-' || upper(substr(gen_random_uuid()::text, 1, 8))),
  driver_id uuid NOT NULL,
  driver_name text NOT NULL DEFAULT '',
  driver_phone text NOT NULL DEFAULT '',
  amount numeric NOT NULL DEFAULT 0 CHECK (amount >= 0),
  note text NOT NULL DEFAULT '',
  trip_ids uuid[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

-- 11. Trips: Invoice Cancellation Reason Enforcement
CREATE OR REPLACE FUNCTION public.require_invoice_cancellation_reason()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'cancelled' THEN
    IF TG_OP = 'INSERT' THEN
      RAISE EXCEPTION 'Only an unpaid invoice can be cancelled.' USING ERRCODE = '23514';
    END IF;
    IF OLD.status <> 'cancelled' AND OLD.status <> 'invoiced' THEN
      RAISE EXCEPTION 'Only an unpaid invoice can be cancelled.' USING ERRCODE = '23514';
    END IF;
    IF NULLIF(BTRIM(NEW.cancel_reason), '') IS NULL THEN
      RAISE EXCEPTION 'A reason is required to cancel an invoice.' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trips_require_invoice_cancellation_reason ON public.trips;
CREATE TRIGGER trips_require_invoice_cancellation_reason
BEFORE INSERT OR UPDATE ON public.trips
FOR EACH ROW EXECUTE FUNCTION public.require_invoice_cancellation_reason();

-- 12. Trips: Pricing Snapshot and Bata Enforcement
CREATE OR REPLACE FUNCTION public.enforce_trip_pricing_snapshot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  configured public.settings%ROWTYPE;
  type_config jsonb;
  car_rate_config jsonb;
  billed_km numeric;
  distance_fare numeric;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT * INTO configured
    FROM public.settings
    WHERE id = 1;

    IF FOUND THEN
      SELECT item INTO type_config
      FROM jsonb_array_elements(COALESCE(configured.trip_type_configs, '[]'::jsonb)) AS configs(item)
      WHERE item->>'name' = NEW.trip_type
      LIMIT 1;

      IF jsonb_array_length(COALESCE(configured.trip_type_configs, '[]'::jsonb)) > 0 AND type_config IS NULL THEN
        RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Select a trip type configured by the administrator.';
      END IF;

      IF type_config IS NOT NULL THEN
        IF NEW.cab_type IS NOT NULL AND (type_config->'car_rates') IS NOT NULL THEN
          car_rate_config := type_config->'car_rates'->(NEW.cab_type::text);
        END IF;

        NEW.rate_per_km := COALESCE(
          NULLIF((car_rate_config->>'rate_per_km')::numeric, 0),
          (type_config->>'rate_per_km')::numeric,
          configured.rate_per_km
        );
        NEW.minimum_km := COALESCE(
          (car_rate_config->>'minimum_km')::numeric,
          (type_config->>'minimum_km')::numeric,
          configured.minimum_km
        );
        NEW.minimum_fare := COALESCE(
          (car_rate_config->>'minimum_fare')::numeric,
          (type_config->>'minimum_fare')::numeric,
          configured.minimum_fare
        );
        NEW.up_down := COALESCE((type_config->>'up_down')::boolean, configured.up_down);
        NEW.driver_bata_enabled := COALESCE((type_config->>'driver_bata_enabled')::boolean, true);
        NEW.driver_bata_mode := CASE WHEN type_config->>'driver_bata_mode' = 'percentage' THEN 'percentage' ELSE 'fixed' END;
        NEW.driver_bata_value := COALESCE((type_config->>'driver_bata_value')::numeric, configured.driver_bata);
        NEW.driver_bata_included := COALESCE((type_config->>'driver_bata_included')::boolean, configured.include_driver_bata_in_invoice);
        NEW.payment_link := COALESCE(type_config->>'payment_link', configured.default_payment_link);
      ELSE
        NEW.rate_per_km := configured.rate_per_km;
        NEW.minimum_km := configured.minimum_km;
        NEW.minimum_fare := configured.minimum_fare;
        NEW.up_down := configured.up_down;
        NEW.driver_bata_enabled := true;
        NEW.driver_bata_mode := 'fixed';
        NEW.driver_bata_value := configured.driver_bata;
        NEW.driver_bata_included := configured.include_driver_bata_in_invoice;
        NEW.payment_link := configured.default_payment_link;
      END IF;
    END IF;

    NEW.driver_bata_settled := false;
    NEW.driver_bata_settled_at := NULL;
  ELSE
    IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
      IF OLD.invoiced_at IS NULL AND (
        NEW.trip_type IS DISTINCT FROM OLD.trip_type
        OR NEW.cab_type IS DISTINCT FROM OLD.cab_type
        OR NEW.rate_per_km IS DISTINCT FROM OLD.rate_per_km
        OR NEW.minimum_km IS DISTINCT FROM OLD.minimum_km
        OR NEW.minimum_fare IS DISTINCT FROM OLD.minimum_fare
      ) THEN
        SELECT * INTO configured FROM public.settings WHERE id = 1;
        IF FOUND THEN
          SELECT item INTO type_config
          FROM jsonb_array_elements(COALESCE(configured.trip_type_configs, '[]'::jsonb)) AS configs(item)
          WHERE item->>'name' = NEW.trip_type
          LIMIT 1;
          IF type_config IS NOT NULL THEN
            IF NEW.cab_type IS NOT NULL AND (type_config->'car_rates') IS NOT NULL THEN
              car_rate_config := type_config->'car_rates'->(NEW.cab_type::text);
            END IF;
            NEW.rate_per_km := COALESCE(
              NULLIF((car_rate_config->>'rate_per_km')::numeric, 0),
              (type_config->>'rate_per_km')::numeric,
              configured.rate_per_km
            );
            NEW.minimum_km := COALESCE(
              (car_rate_config->>'minimum_km')::numeric,
              (type_config->>'minimum_km')::numeric,
              configured.minimum_km
            );
            NEW.minimum_fare := COALESCE(
              (car_rate_config->>'minimum_fare')::numeric,
              (type_config->>'minimum_fare')::numeric,
              configured.minimum_fare
            );
            NEW.driver_bata_enabled := COALESCE((type_config->>'driver_bata_enabled')::boolean, true);
            NEW.driver_bata_mode := CASE WHEN type_config->>'driver_bata_mode' = 'percentage' THEN 'percentage' ELSE 'fixed' END;
            NEW.driver_bata_value := COALESCE((type_config->>'driver_bata_value')::numeric, configured.driver_bata);
            NEW.driver_bata_included := COALESCE((type_config->>'driver_bata_included')::boolean, configured.include_driver_bata_in_invoice);
          END IF;
        END IF;
      ELSIF (
         NEW.trip_type IS DISTINCT FROM OLD.trip_type
         OR NEW.rate_per_km IS DISTINCT FROM OLD.rate_per_km
         OR NEW.minimum_km IS DISTINCT FROM OLD.minimum_km
         OR NEW.minimum_fare IS DISTINCT FROM OLD.minimum_fare
         OR NEW.driver_bata_value IS DISTINCT FROM OLD.driver_bata_value
         OR NEW.driver_bata_mode IS DISTINCT FROM OLD.driver_bata_mode
         OR NEW.driver_bata_enabled IS DISTINCT FROM OLD.driver_bata_enabled
         OR NEW.driver_bata_included IS DISTINCT FROM OLD.driver_bata_included
       ) THEN
      RAISE EXCEPTION USING
        ERRCODE = '42501',
        MESSAGE = 'Administrator-managed trip pricing and bata rules cannot be changed by drivers.';
      END IF;
    END IF;

    IF NEW.driver_bata_settled IS DISTINCT FROM OLD.driver_bata_settled
       OR NEW.driver_bata_settled_at IS DISTINCT FROM OLD.driver_bata_settled_at THEN
      IF public.has_role(auth.uid(), 'admin'::public.app_role) THEN
        IF NEW.driver_bata_settled THEN
          NEW.driver_bata_settled_at := COALESCE(NEW.driver_bata_settled_at, now());
        ELSE
          NEW.driver_bata_settled_at := NULL;
        END IF;
      ELSE
        RAISE EXCEPTION USING
          ERRCODE = '42501',
          MESSAGE = 'Only an administrator can update driver bata settlement status.';
      END IF;
    END IF;
  END IF;

  IF NEW.driver_bata_enabled THEN
    IF NEW.driver_bata_mode = 'percentage' THEN
      billed_km := GREATEST(0, NEW.distance_km) * CASE WHEN NEW.up_down THEN 2 ELSE 1 END;
      IF NEW.minimum_km > 0 THEN
        distance_fare := GREATEST(0, NEW.minimum_fare)
          + ROUND(GREATEST(0, billed_km - NEW.minimum_km) * NEW.rate_per_km);
      ELSE
        distance_fare := ROUND(billed_km * NEW.rate_per_km);
      END IF;
      NEW.driver_bata := ROUND(distance_fare * GREATEST(0, NEW.driver_bata_value) / 100, 2);
    ELSE
      NEW.driver_bata := GREATEST(0, NEW.driver_bata_value);
    END IF;
  ELSE
    NEW.driver_bata := 0;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_trip_pricing_snapshot ON public.trips;
CREATE TRIGGER enforce_trip_pricing_snapshot
BEFORE INSERT OR UPDATE ON public.trips
FOR EACH ROW
EXECUTE FUNCTION public.enforce_trip_pricing_snapshot();

-- 13. Trips & Bata: Guard Billed Trip Settlement
CREATE OR REPLACE FUNCTION public.guard_billed_trip_settlement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  bill_status text;
  bill_paid_at timestamptz;
BEGIN
  IF NEW.driver_bata_settled IS DISTINCT FROM OLD.driver_bata_settled
     OR NEW.driver_bata_settled_at IS DISTINCT FROM OLD.driver_bata_settled_at THEN
    SELECT status, paid_at
      INTO bill_status, bill_paid_at
      FROM public.driver_bata_bills
      WHERE OLD.id = ANY(trip_ids)
      LIMIT 1;

    IF FOUND AND NOT (
      bill_status = 'paid'
      AND NEW.driver_bata_settled = true
      AND NEW.driver_bata_settled_at IS NOT DISTINCT FROM bill_paid_at
    ) THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Settle this trip through its driver bata bill.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_billed_trip_settlement ON public.trips;
CREATE TRIGGER guard_billed_trip_settlement
BEFORE UPDATE OF driver_bata_settled, driver_bata_settled_at ON public.trips
FOR EACH ROW EXECUTE FUNCTION public.guard_billed_trip_settlement();

-- 14. Bata Bills: Validate trips on bill creation
CREATE OR REPLACE FUNCTION public.validate_driver_bata_bill_trips()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  eligible_count integer;
  expected_amount numeric;
BEGIN
  IF cardinality(NEW.trip_ids) = 0 THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('driver-bata-bill:' || NEW.driver_id::text, 0));

  SELECT count(*), COALESCE(sum(driver_bata), 0)
    INTO eligible_count, expected_amount
    FROM public.trips
    WHERE id = ANY(NEW.trip_ids)
      AND driver_id = NEW.driver_id
      AND end_time IS NOT NULL
      AND driver_bata_settled = false;

  IF eligible_count <> cardinality(NEW.trip_ids) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Select only completed, unpaid trips belonging to this driver.';
  END IF;

  IF expected_amount <> NEW.amount THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'The bill amount must equal the selected trips'' driver bata total.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.driver_bata_bills
    WHERE driver_bata_bills.driver_id = NEW.driver_id
      AND driver_bata_bills.trip_ids && NEW.trip_ids
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23505', MESSAGE = 'One or more selected trips already appear in a driver bata bill.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_driver_bata_bill_trips ON public.driver_bata_bills;
CREATE TRIGGER validate_driver_bata_bill_trips
BEFORE INSERT ON public.driver_bata_bills
FOR EACH ROW EXECUTE FUNCTION public.validate_driver_bata_bill_trips();

-- 15. Bata Bills: Mark Bill Paid
CREATE OR REPLACE FUNCTION public.mark_driver_bata_bill_paid(_bill_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  bill public.driver_bata_bills%ROWTYPE;
  eligible_count integer;
  expected_amount numeric;
  updated_count integer;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Only an administrator can mark driver bata bills as paid.';
  END IF;

  SELECT * INTO bill
    FROM public.driver_bata_bills
    WHERE id = _bill_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Driver bata bill not found.';
  END IF;

  IF bill.status = 'paid' THEN
    RETURN;
  END IF;

  IF cardinality(bill.trip_ids) > 0 THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('driver-bata-bill:' || bill.driver_id::text, 0));

    SELECT count(*), COALESCE(sum(driver_bata), 0)
      INTO eligible_count, expected_amount
      FROM public.trips
      WHERE id = ANY(bill.trip_ids)
        AND driver_id = bill.driver_id
        AND end_time IS NOT NULL
        AND driver_bata_settled = false;

    IF eligible_count <> cardinality(bill.trip_ids) OR expected_amount <> bill.amount THEN
      RAISE EXCEPTION USING ERRCODE = '40001', MESSAGE = 'One or more trips are no longer eligible for this bill; refresh the bata list before marking it paid.';
    END IF;

    bill.paid_at := now();
    UPDATE public.driver_bata_bills
      SET status = 'paid', paid_at = bill.paid_at
      WHERE id = _bill_id;

    UPDATE public.trips
      SET driver_bata_settled = true,
          driver_bata_settled_at = bill.paid_at
      WHERE id = ANY(bill.trip_ids)
        AND driver_id = bill.driver_id
        AND driver_bata_settled = false;
    GET DIAGNOSTICS updated_count = ROW_COUNT;

    IF updated_count <> cardinality(bill.trip_ids) THEN
      RAISE EXCEPTION USING ERRCODE = '40001', MESSAGE = 'The selected trips changed during settlement; refresh the bata list and retry.';
    END IF;
  ELSE
    UPDATE public.driver_bata_bills
      SET status = 'paid', paid_at = now()
      WHERE id = _bill_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_driver_bata_bill_paid(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_driver_bata_bill_paid(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_driver_bata_bill_paid(uuid) TO service_role;

-- 16. Grant Permissions
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT USAGE ON SEQUENCE public.trip_seq TO authenticated, service_role;

GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;

GRANT SELECT, UPDATE ON public.settings TO authenticated;
GRANT ALL ON public.settings TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.charge_items TO authenticated;
GRANT ALL ON public.charge_items TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cab_types TO authenticated;
GRANT ALL ON public.cab_types TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.trips TO authenticated;
GRANT ALL ON public.trips TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.driver_bata_bills TO authenticated;
GRANT ALL ON public.driver_bata_bills TO service_role;

-- 17. Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.charge_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cab_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_bata_bills ENABLE ROW LEVEL SECURITY;

-- Policies: Profiles
DROP POLICY IF EXISTS "own profile read" ON public.profiles;
CREATE POLICY "own profile read" ON public.profiles
FOR SELECT TO authenticated
USING (id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "admin profile update" ON public.profiles;
CREATE POLICY "admin profile update" ON public.profiles
FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

-- Policies: User Roles
DROP POLICY IF EXISTS "own role read" ON public.user_roles;
CREATE POLICY "own role read" ON public.user_roles
FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));

-- Policies: Settings
DROP POLICY IF EXISTS "settings read" ON public.settings;
CREATE POLICY "settings read" ON public.settings
FOR SELECT TO authenticated
USING (true);

DROP POLICY IF EXISTS "settings admin update" ON public.settings;
CREATE POLICY "settings admin update" ON public.settings
FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

-- Policies: Charge Items
DROP POLICY IF EXISTS "charges read" ON public.charge_items;
CREATE POLICY "charges read" ON public.charge_items
FOR SELECT TO authenticated
USING (true);

DROP POLICY IF EXISTS "charges admin write" ON public.charge_items;
CREATE POLICY "charges admin write" ON public.charge_items
FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

-- Policies: Cab Types
DROP POLICY IF EXISTS "Cab types read" ON public.cab_types;
CREATE POLICY "Cab types read" ON public.cab_types
FOR SELECT TO authenticated
USING (true);

DROP POLICY IF EXISTS "Cab types admin write" ON public.cab_types;
CREATE POLICY "Cab types admin write" ON public.cab_types
FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

-- Policies: Trips
DROP POLICY IF EXISTS "trips read" ON public.trips;
CREATE POLICY "trips read" ON public.trips
FOR SELECT TO authenticated
USING (driver_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "trips driver insert" ON public.trips;
CREATE POLICY "trips driver insert" ON public.trips
FOR INSERT TO authenticated
WITH CHECK (driver_id = auth.uid() AND public.is_approved_driver(auth.uid()));

DROP POLICY IF EXISTS "trips update" ON public.trips;
CREATE POLICY "trips update" ON public.trips
FOR UPDATE TO authenticated
USING ((driver_id = auth.uid() AND public.is_approved_driver(auth.uid())) OR public.has_role(auth.uid(), 'admin'::public.app_role))
WITH CHECK ((driver_id = auth.uid() AND public.is_approved_driver(auth.uid())) OR public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "trips admin delete" ON public.trips;
CREATE POLICY "trips admin delete" ON public.trips
FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));

-- Policies: Driver Bata Bills
DROP POLICY IF EXISTS "drivers read own bata bills" ON public.driver_bata_bills;
CREATE POLICY "drivers read own bata bills" ON public.driver_bata_bills
FOR SELECT TO authenticated
USING (driver_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "admins manage bata bills" ON public.driver_bata_bills;
CREATE POLICY "admins manage bata bills" ON public.driver_bata_bills
FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
