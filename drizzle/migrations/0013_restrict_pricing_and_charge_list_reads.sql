DROP POLICY IF EXISTS "settings read" ON public.settings;
CREATE POLICY "settings read"
ON public.settings
FOR SELECT
TO authenticated
USING (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR (SELECT public.is_approved_driver((SELECT auth.uid())))
);

DROP POLICY IF EXISTS "charges read" ON public.charge_items;
CREATE POLICY "charges read"
ON public.charge_items
FOR SELECT
TO authenticated
USING (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR (SELECT public.is_approved_driver((SELECT auth.uid())))
);