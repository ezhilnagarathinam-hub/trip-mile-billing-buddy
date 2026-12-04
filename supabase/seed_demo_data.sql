-- ==============================================================================
-- Raman Travels — Complete Demo Data Seed (Admin + Driver + Cabs + Trips + Bata)
-- Safe & Idempotent: Can be run in Supabase SQL Editor without duplicating rows.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Ensure latest columns exist on profiles and trips
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS license_no text DEFAULT '',
  ADD COLUMN IF NOT EXISTS dob text DEFAULT '',
  ADD COLUMN IF NOT EXISTS address text DEFAULT '',
  ADD COLUMN IF NOT EXISTS emergency_contact text DEFAULT '';

ALTER TABLE public.trips
  ADD COLUMN IF NOT EXISTS start_odometer numeric,
  ADD COLUMN IF NOT EXISTS end_odometer numeric,
  ADD COLUMN IF NOT EXISTS advance_amount numeric NOT NULL DEFAULT 0;

NOTIFY pgrst, 'reload schema';

DO $$
DECLARE
  admin_id uuid := gen_random_uuid();
  admin_email text := 'ramancabs@ramantravels.com';
  admin_pw text := crypt('Arun@123', gen_salt('bf'));

  driver_id uuid := gen_random_uuid();
  driver_email text := 'driver@ramantravels.demo';
  driver_pw text := crypt('RamanDriver@123', gen_salt('bf'));

  sedan_id uuid;
  suv_id uuid;
  trip1_id uuid;
  outstation_type text := 'Outstation';
  local_type text := 'Local Trip';
  day_type text := 'Day Rent';
BEGIN
  SELECT COALESCE(
    (SELECT item->>'name' FROM public.settings s, jsonb_array_elements(COALESCE(s.trip_type_configs, '[]'::jsonb)) item WHERE s.id = 1 AND lower(item->>'name') LIKE '%outstation%' LIMIT 1),
    (SELECT item->>'name' FROM public.settings s, jsonb_array_elements(COALESCE(s.trip_type_configs, '[]'::jsonb)) item WHERE s.id = 1 LIMIT 1),
    'Outstation'
  ) INTO outstation_type;
  SELECT COALESCE(
    (SELECT item->>'name' FROM public.settings s, jsonb_array_elements(COALESCE(s.trip_type_configs, '[]'::jsonb)) item WHERE s.id = 1 AND lower(item->>'name') LIKE '%local%' LIMIT 1),
    outstation_type
  ) INTO local_type;
  SELECT COALESCE(
    (SELECT item->>'name' FROM public.settings s, jsonb_array_elements(COALESCE(s.trip_type_configs, '[]'::jsonb)) item WHERE s.id = 1 AND lower(item->>'name') LIKE '%day%' LIMIT 1),
    outstation_type
  ) INTO day_type;
  -- 1. Demo Admin Account (ramancabs@ramantravels.com / Arun@123)
  IF EXISTS (SELECT 1 FROM auth.users WHERE email = admin_email) THEN
    SELECT id INTO admin_id FROM auth.users WHERE email = admin_email;
    UPDATE auth.users
    SET encrypted_password = admin_pw,
        email_confirmed_at = COALESCE(email_confirmed_at, now()),
        raw_user_meta_data = '{"full_name":"Ramancabs","phone":"9942409322"}'::jsonb,
        updated_at = now()
    WHERE id = admin_id;
  ELSE
    INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token)
    VALUES ('00000000-0000-0000-0000-000000000000', admin_id, 'authenticated', 'authenticated', admin_email, admin_pw, now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Ramancabs","phone":"9942409322"}'::jsonb, now(), now(), '');
  END IF;

  INSERT INTO public.profiles (id, full_name, phone, email, status)
  VALUES (admin_id, 'Ramancabs', '9942409322', admin_email, 'approved')
  ON CONFLICT (id) DO UPDATE SET full_name = 'Ramancabs', status = 'approved', email = admin_email;

  INSERT INTO public.user_roles (user_id, role) VALUES (admin_id, 'admin'::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  -- 2. Demo Driver Account (driver@ramantravels.demo / RamanDriver@123)
  IF EXISTS (SELECT 1 FROM auth.users WHERE email = driver_email) THEN
    SELECT id INTO driver_id FROM auth.users WHERE email = driver_email;
    UPDATE auth.users
    SET encrypted_password = driver_pw,
        email_confirmed_at = COALESCE(email_confirmed_at, now()),
        raw_user_meta_data = '{"full_name":"Kumar (Demo Driver)","phone":"9786129527"}'::jsonb,
        updated_at = now()
    WHERE id = driver_id;
  ELSE
    INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token)
    VALUES ('00000000-0000-0000-0000-000000000000', driver_id, 'authenticated', 'authenticated', driver_email, driver_pw, now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Kumar (Demo Driver)","phone":"9786129527"}'::jsonb, now(), now(), '');
  END IF;

  INSERT INTO public.profiles (id, full_name, phone, email, license_no, dob, address, emergency_contact, status)
  VALUES (
    driver_id,
    'Kumar (Demo Driver)',
    '9786129527',
    driver_email,
    'TN-38-20190045123',
    '1991-06-15',
    '42 Avinashi Road, Peelamedu, Coimbatore 641004',
    '9842211009',
    'approved'
  )
  ON CONFLICT (id) DO UPDATE
  SET full_name = 'Kumar (Demo Driver)',
      phone = '9786129527',
      license_no = 'TN-38-20190045123',
      dob = '1991-06-15',
      address = '42 Avinashi Road, Peelamedu, Coimbatore 641004',
      emergency_contact = '9842211009',
      status = 'approved',
      email = driver_email;

  INSERT INTO public.user_roles (user_id, role) VALUES (driver_id, 'driver'::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  -- 3. Sample Cab Types Catalog
  IF NOT EXISTS (SELECT 1 FROM public.cab_types WHERE name = 'Sedan') THEN
    INSERT INTO public.cab_types (name, model, cost, seats, ac, features, active)
    VALUES ('Sedan', 'Swift Dzire', 0, 4, true, 'AC, Music System, Large Boot', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.cab_types WHERE name = 'SUV') THEN
    INSERT INTO public.cab_types (name, model, cost, seats, ac, features, active)
    VALUES ('SUV', 'Innova Crysta', 500, 7, true, 'Dual AC, Captain Seats, Carrier', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.cab_types WHERE name = 'Hatchback') THEN
    INSERT INTO public.cab_types (name, model, cost, seats, ac, features, active)
    VALUES ('Hatchback', 'Maruti Swift', 0, 4, true, 'AC, Compact City Ride', true);
  END IF;

  SELECT id INTO sedan_id FROM public.cab_types WHERE name = 'Sedan' LIMIT 1;
  SELECT id INTO suv_id FROM public.cab_types WHERE name = 'SUV' LIMIT 1;

  -- 4. Sample Trips for Demo Driver & Admin Dashboard
  -- Trip 1: Closed & Paid Outstation Trip (with Advance & Odometer)
  INSERT INTO public.trips (
    trip_code, driver_id, driver_name, customer_name, customer_phone, customer_email, guests,
    vehicle_no, cab_type, cab_details, cab_charge,
    start_time, end_time, start_lat, start_lng, start_address, end_lat, end_lng, end_address,
    distance_km, start_odometer, end_odometer, advance_amount, duration_min,
    rate_per_km, up_down, km_charge, driver_bata, driver_bata_included, driver_bata_settled, driver_bata_settled_at,
    admin_charges, extra_charges, total_amount, payment_link,
    trip_type, status, invoiced_at, paid_at, closed_at, created_at
  ) VALUES (
    'RT-DEMO-101', driver_id, 'Kumar (Demo Driver)', 'Karthik Subramanian', '9842212345', 'karthik@example.com', 4,
    'TN 38 CM 4590', suv_id::text, 'SUV · Innova Crysta · 7 seater · AC', 500,
    now() - interval '2 days 6 hours', now() - interval '2 days 1 hour',
    11.0168, 76.9558, 'Gandhipuram Bus Stand, Coimbatore',
    11.4102, 76.6950, 'Charring Cross, Ooty, Nilgiris',
    180, 52100, 52280, 1000, 290,
    14, false, 2520, 400, true, true, now() - interval '1 day',
    '[{"name":"Toll / Parking (avg)","amount":150}]'::jsonb,
    '[{"name":"Hill Station Permit","amount":200}]'::jsonb,
    2770, 'upi://pay?pa=ramancabs@okaxis&pn=Raman%20Travels',
    outstation_type, 'closed', now() - interval '2 days', now() - interval '2 days', now() - interval '1 day', now() - interval '2 days 6 hours'
  ) ON CONFLICT (trip_code) DO NOTHING;

  -- Trip 2: Paid Local Trip with Bata OFF invoice (shows in Admin Driver Bata Company Payout)
  INSERT INTO public.trips (
    trip_code, driver_id, driver_name, customer_name, customer_phone, customer_email, guests,
    vehicle_no, cab_type, cab_details, cab_charge,
    start_time, end_time, start_lat, start_lng, start_address, end_lat, end_lng, end_address,
    distance_km, start_odometer, end_odometer, advance_amount, duration_min,
    rate_per_km, up_down, km_charge, driver_bata, driver_bata_included, driver_bata_settled,
    admin_charges, extra_charges, total_amount, payment_link,
    trip_type, status, invoiced_at, paid_at, created_at
  ) VALUES (
    'RT-DEMO-102', driver_id, 'Kumar (Demo Driver)', 'Priya Venkatesh', '9789054321', 'priya@example.com', 2,
    'TN 38 AB 1234', sedan_id::text, 'Sedan · Swift Dzire · 4 seater · AC', 0,
    now() - interval '1 day 4 hours', now() - interval '1 day 3 hours',
    11.0086, 76.9498, 'RS Puram, Coimbatore',
    11.0300, 77.0434, 'Coimbatore International Airport, Peelamedu',
    18.5, 52280, 52298.5, 0, 45,
    14, false, 259, 250, false, false,
    '[{"name":"Airport Parking","amount":80}]'::jsonb,
    '[]'::jsonb,
    339, 'upi://pay?pa=ramancabs@okaxis&pn=Raman%20Travels',
    local_type, 'paid', now() - interval '1 day 3 hours', now() - interval '1 day 2 hours', now() - interval '1 day 4 hours'
  ) ON CONFLICT (trip_code) DO NOTHING;

  -- Trip 3: Unpaid Invoiced Outstation Trip (with Advance — ready to test WhatsApp share & Mark Paid)
  INSERT INTO public.trips (
    trip_code, driver_id, driver_name, customer_name, customer_phone, customer_email, guests,
    vehicle_no, cab_type, cab_details, cab_charge,
    start_time, end_time, start_lat, start_lng, start_address, end_lat, end_lng, end_address,
    distance_km, start_odometer, end_odometer, advance_amount, duration_min,
    rate_per_km, up_down, km_charge, driver_bata, driver_bata_included, driver_bata_settled,
    admin_charges, extra_charges, total_amount, payment_link,
    trip_type, status, invoiced_at, created_at
  ) VALUES (
    'RT-DEMO-103', driver_id, 'Kumar (Demo Driver)', 'Senthil Nathan', '9944112233', 'senthil@example.com', 3,
    'TN 38 AB 1234', sedan_id::text, 'Sedan · Swift Dzire · 4 seater · AC', 0,
    now() - interval '6 hours', now() - interval '1 hour',
    11.0168, 76.9558, 'Ukkadam, Coimbatore',
    9.9252, 78.1198, 'Meenakshi Amman Temple, Madurai',
    215, 52300, 52515, 1500, 285,
    14, false, 3010, 350, true, false,
    '[{"name":"Highway Toll","amount":240}]'::jsonb,
    '[]'::jsonb,
    2100, 'upi://pay?pa=ramancabs@okaxis&pn=Raman%20Travels',
    outstation_type, 'invoiced', now() - interval '45 minutes', now() - interval '6 hours'
  ) ON CONFLICT (trip_code) DO NOTHING;

  -- Trip 4: Completed Trip Ready to Invoice (with ₹500 Advance)
  INSERT INTO public.trips (
    trip_code, driver_id, driver_name, customer_name, customer_phone, customer_email, guests,
    vehicle_no, cab_type, cab_details, cab_charge,
    start_time, end_time, start_lat, start_lng, start_address, end_lat, end_lng, end_address,
    distance_km, start_odometer, end_odometer, advance_amount, duration_min,
    rate_per_km, up_down, km_charge, driver_bata, driver_bata_included,
    trip_type, status, created_at
  ) VALUES (
    'RT-DEMO-104', driver_id, 'Kumar (Demo Driver)', 'Anitha Rajendran', '9894077889', '', 2,
    'TN 38 AB 1234', sedan_id::text, 'Sedan · Swift Dzire · 4 seater · AC', 0,
    now() - interval '3 hours', now() - interval '20 minutes',
    11.0168, 76.9558, 'Brookefields Mall, Coimbatore',
    11.0450, 76.9010, 'Marudhamalai Temple, Coimbatore',
    22, 52515, 52537, 500, 160,
    15, false, 330, 300, false,
    day_type, 'completed', now() - interval '3 hours'
  ) ON CONFLICT (trip_code) DO NOTHING;

  -- 5. Sample Driver Bata Payout Bill
  SELECT id INTO trip1_id FROM public.trips WHERE trip_code = 'RT-DEMO-101' LIMIT 1;
  IF trip1_id IS NOT NULL THEN
    INSERT INTO public.driver_bata_bills (
      bill_code, driver_id, driver_name, driver_phone, amount, note, trip_ids, status, created_by, paid_at
    ) VALUES (
      'BB-DEMO01', driver_id, 'Kumar (Demo Driver)', '9786129527', 400,
      'Demo settled bata payout for RT-DEMO-101', ARRAY[trip1_id], 'paid', admin_id, now() - interval '1 day'
    ) ON CONFLICT (bill_code) DO NOTHING;
  END IF;

  RAISE NOTICE 'Demo accounts and sample showcase data seeded successfully.';
END $$;
