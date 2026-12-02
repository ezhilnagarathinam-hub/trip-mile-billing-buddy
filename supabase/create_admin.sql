-- ==============================================================================
-- Create Admin Account: Ramancabs
-- Password: Arun@123
-- Email: ramancabs@ramantravels.com
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
  new_user_id uuid := gen_random_uuid();
  user_email text := 'ramancabs@ramantravels.com';
  user_password text := 'Arun@123';
  encrypted_pw text;
BEGIN
  encrypted_pw := crypt(user_password, gen_salt('bf'));

  -- Check if auth user already exists
  IF EXISTS (SELECT 1 FROM auth.users WHERE email = user_email) THEN
    SELECT id INTO new_user_id FROM auth.users WHERE email = user_email;
    UPDATE auth.users
    SET encrypted_password = encrypted_pw,
        email_confirmed_at = COALESCE(email_confirmed_at, now()),
        raw_user_meta_data = jsonb_build_object('full_name', 'Ramancabs', 'phone', '9942409322'),
        updated_at = now()
    WHERE id = new_user_id;
  ELSE
    INSERT INTO auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      new_user_id,
      'authenticated',
      'authenticated',
      user_email,
      encrypted_pw,
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Ramancabs","phone":"9942409322"}'::jsonb,
      now(),
      now(),
      ''
    );
  END IF;

  -- Ensure profile exists with approved status
  INSERT INTO public.profiles (id, full_name, phone, email, status)
  VALUES (new_user_id, 'Ramancabs', '9942409322', user_email, 'approved')
  ON CONFLICT (id) DO UPDATE
  SET full_name = 'Ramancabs',
      status = 'approved',
      email = user_email;

  -- Assign admin role
  INSERT INTO public.user_roles (user_id, role)
  VALUES (new_user_id, 'admin'::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  -- Remove driver role if present
  DELETE FROM public.user_roles
  WHERE user_id = new_user_id AND role = 'driver'::public.app_role;

  RAISE NOTICE 'Admin user ramancabs created successfully with id %', new_user_id;
END $$;
