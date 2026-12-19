import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const DEMO = {
  admin: { email: "ramancabs@ramantravels.com", password: "Arun@123", name: "Ramancabs", phone: "9942409322" },
  driver: { email: "driver@ramantravels.demo", password: "RamanDriver@123", name: "Kumar (Demo Driver)", phone: "9786129527" },
} as const;

// Creates / refreshes the two fixed demo accounts only. Never accepts arbitrary input.
export const ensureDemoAccount = createServerFn({ method: "POST" })
  .inputValidator((input: { role: "admin" | "driver" }) => {
    if (input?.role !== "admin" && input?.role !== "driver") throw new Error("Invalid role");
    return input;
  })
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const d = DEMO[data.role];
    let userId: string | undefined;
    const created = await supabaseAdmin.auth.admin.createUser({
      email: d.email,
      password: d.password,
      email_confirm: true,
      user_metadata: { full_name: d.name, phone: d.phone },
    });
    if (created.data.user) {
      userId = created.data.user.id;
    } else {
      const { data: list, error: listErr } = await supabaseAdmin.auth.admin.listUsers({ perPage: 200 });
      const existing = list?.users?.find((u) => u.email?.toLowerCase() === d.email.toLowerCase());
      if (existing) {
        userId = existing.id;
        await supabaseAdmin.auth.admin.updateUserById(userId, {
          password: d.password,
          email_confirm: true,
        });
      } else {
        throw new Error(listErr?.message || created.error?.message || "Could not prepare demo account");
      }
    }
    if (!userId) throw new Error("Could not prepare demo account");
    await supabaseAdmin.from("profiles").update({ status: "approved" }).eq("id", userId);
    if (data.role === "admin") {
      await supabaseAdmin.from("user_roles").upsert({ user_id: userId, role: "admin" }, { onConflict: "user_id,role" });
      await supabaseAdmin.from("user_roles").delete().eq("user_id", userId).eq("role", "driver");
    }
    return { email: d.email, password: d.password };
  });

export const adminResetDriverPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { targetUserId: string; newPassword: string }) => {
    if (!input?.targetUserId) throw new Error("Target user is required");
    if (!input?.newPassword || input.newPassword.length < 6) throw new Error("Password must be at least 6 characters");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: roleRow } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!roleRow) {
      throw new Error("Only an administrator can reset driver passwords");
    }
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.targetUserId, {
      password: data.newPassword,
      email_confirm: true,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
