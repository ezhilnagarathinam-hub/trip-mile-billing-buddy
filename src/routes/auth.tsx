import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { ensureDemoAccount } from "@/lib/demo.functions";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ShieldCheck, Car, Eye, EyeOff } from "lucide-react";
import { BackButton } from "@/components/BackButton";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Login — Raman Cabs" },
      { name: "description", content: "Admin and driver login for Raman Cabs." },
      { property: "og:title", content: "Login — Raman Cabs" },
      { property: "og:description", content: "Admin and driver login for Raman Cabs." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const demoFn = useServerFn(ensureDemoAccount);
  const [busy, setBusy] = useState<string | null>(null);
  const [f, setF] = useState({ email: "", password: "", name: "", phone: "" });
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showLoginPw, setShowLoginPw] = useState(false);
  const [showSignupPw, setShowSignupPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const hasRecovery =
        window.location.search.includes("reset=1") ||
        window.location.hash.includes("type=recovery");
      if (hasRecovery) setRecoveryMode(true);
    }
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setRecoveryMode(true);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const go = () => navigate({ to: "/dashboard" });

  async function sendResetLink(e: React.FormEvent) {
    e.preventDefault();
    const raw = (resetEmail || f.email).trim();
    if (!raw) {
      toast.error("Enter your email or username");
      return;
    }
    const email = raw.includes("@") ? raw : `${raw.toLowerCase()}@ramantravels.com`;
    setBusy("forgot");
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth?reset=1`,
    });
    setBusy(null);
    if (error) {
      const m = error.message.toLowerCase();
      if (m.includes("rate limit") || m.includes("exceeded") || m.includes("429")) {
        toast.error("Hourly email limit reached. Drivers can ask Raman Cabs Admin to reset their password from Admin → Drivers, or try again after an hour.");
      } else {
        toast.error(error.message);
      }
      return;
    }
    toast.success(`Password reset link sent to ${email}. Check your inbox.`);
    setForgotMode(false);
  }

  async function completePasswordReset(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast.error("Passwords do not match");
      return;
    }
    setBusy("recovery");
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setBusy(null);
    if (error) {
      const m = error.message.toLowerCase();
      if (m.includes("rate limit") || m.includes("exceeded") || m.includes("429")) {
        toast.error("Hourly email limit reached. Drivers can ask Raman Cabs Admin to reset their password from Admin → Drivers, or try again after an hour.");
      } else {
        toast.error(error.message);
      }
      return;
    }
    toast.success("Password updated! Signing you in…");
    setRecoveryMode(false);
    go();
  }

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy("login");
    const raw = f.email.trim();
    const email = raw.includes("@") ? raw : `${raw.toLowerCase()}@ramantravels.com`;
    const { error } = await supabase.auth.signInWithPassword({ email, password: f.password });
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    go();
  }
  async function signup(e: React.FormEvent) {
    e.preventDefault();
    setBusy("signup");
    const { data, error } = await supabase.auth.signUp({
      email: f.email,
      password: f.password,
      options: { emailRedirectTo: window.location.origin + "/dashboard", data: { full_name: f.name, phone: f.phone } },
    });
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    if (data.session) go();
    else toast.success("Check your email to confirm. After that, the admin must approve your account.");
  }
  async function demo(role: "admin" | "driver") {
    setBusy(role);
    const fallbackCreds =
      role === "admin"
        ? { email: "ramancabs@ramantravels.com", password: "Arun@123" }
        : { email: "driver@ramantravels.demo", password: "RamanDriver@123" };
    try {
      // Try direct client login first so Vercel/static deployments don't fail on server functions
      const direct = await supabase.auth.signInWithPassword(fallbackCreds);
      if (!direct.error) {
        go();
        return;
      }
      // Fallback to server function to provision demo user if it doesn't exist yet
      const c = await demoFn({ data: { role } });
      const { error } = await supabase.auth.signInWithPassword(c);
      if (error) throw error;
      go();
    } catch (err) {
      const msg = (err as Error)?.message || "Demo login failed";
      if (msg.includes("530") || msg.includes("HTTP") || msg.includes("fetch") || msg.includes("Invalid API key")) {
        toast.error(
          role === "admin"
            ? "Raman Cabs Admin demo account is not ready yet. Please log in with your email."
            : "Raman Cabs Driver demo account is not ready yet. Please sign up as a driver."
        );
      } else {
        toast.error(msg);
      }
    } finally {
      setBusy(null);
    }
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <div className="flex min-h-screen flex-col bg-ink">
      <div className="stripes h-2" />
      <div className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-md overflow-hidden rounded-2xl border border-primary/30 bg-card shadow-2xl">
          <div className="bg-ink px-6 py-4 text-ink-foreground border-b border-primary/20">
            <div className="mb-2"><BackButton to="/" label="Back to home" /></div>
            <Logo className="justify-center" />
          </div>
          <div className="p-6">
          {recoveryMode ? (
            <form onSubmit={completePasswordReset} className="space-y-3">
              <div>
                <h2 className="text-lg font-semibold">Set New Password</h2>
                <p className="text-xs text-muted-foreground">Enter a new password for your account.</p>
              </div>
              <div>
                <Label>New Password (min 6 characters)</Label>
                <div className="relative mt-1">
                  <Input
                    type={showNewPw ? "text" : "password"}
                    minLength={6}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label={showNewPw ? "Hide password" : "Show password"}
                  >
                    {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div>
                <Label>Confirm New Password</Label>
                <div className="relative mt-1">
                  <Input
                    type={showConfirmPw ? "text" : "password"}
                    minLength={6}
                    required
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label={showConfirmPw ? "Hide password" : "Show password"}
                  >
                    {showConfirmPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <Button className="w-full" disabled={!!busy}>{busy === "recovery" ? "Updating…" : "Update Password"}</Button>
              <Button type="button" variant="ghost" className="w-full text-xs" onClick={() => setRecoveryMode(false)}>
                Back to Login
              </Button>
            </form>
          ) : forgotMode ? (
            <form onSubmit={sendResetLink} className="space-y-3">
              <div>
                <h2 className="text-lg font-semibold">Forgot Password</h2>
                <p className="text-xs text-muted-foreground">We will send a password reset link to your email.</p>
              </div>
              <div>
                <Label>Username or Email</Label>
                <Input
                  type="text"
                  placeholder="ramancabs@ramantravels.com"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                />
              </div>
              <Button className="w-full" disabled={!!busy}>{busy === "forgot" ? "Sending…" : "Send Password Reset Link"}</Button>
              <Button type="button" variant="ghost" className="w-full text-xs" onClick={() => setForgotMode(false)}>
                Back to Login
              </Button>
            </form>
          ) : (
          <>
          <div className="mb-6 grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={!!busy} onClick={() => demo("admin")}>
              <ShieldCheck className="mr-1 h-4 w-4" />{busy === "admin" ? "Opening…" : "Demo Admin"}
            </Button>
            <Button disabled={!!busy} onClick={() => demo("driver")}>
              <Car className="mr-1 h-4 w-4" />{busy === "driver" ? "Opening…" : "Demo Driver"}
            </Button>
          </div>
          <Tabs defaultValue="login">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login">Login</TabsTrigger>
              <TabsTrigger value="signup">Driver sign up</TabsTrigger>
            </TabsList>
            <TabsContent value="login">
              <form onSubmit={login} className="space-y-3 pt-3">
                <div><Label>Username or Email</Label><Input type="text" placeholder="Ramancabs or your email" required value={f.email} onChange={set("email")} /></div>
                <div>
                  <Label>Password</Label>
                  <div className="relative mt-1">
                    <Input
                      type={showLoginPw ? "text" : "password"}
                      required
                      value={f.password}
                      onChange={set("password")}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPw((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      aria-label={showLoginPw ? "Hide password" : "Show password"}
                    >
                      {showLoginPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    className="text-xs font-medium text-primary underline hover:opacity-80"
                    onClick={() => {
                      setResetEmail(f.email);
                      setForgotMode(true);
                    }}
                  >
                    Forgot password?
                  </button>
                </div>
                <Button className="w-full" disabled={!!busy}>Login</Button>
              </form>
            </TabsContent>
            <TabsContent value="signup">
              <form onSubmit={signup} className="space-y-3 pt-3">
                <div><Label>Full name</Label><Input required value={f.name} onChange={set("name")} /></div>
                <div><Label>Phone</Label><Input required value={f.phone} onChange={set("phone")} /></div>
                <div><Label>Email</Label><Input type="email" required value={f.email} onChange={set("email")} /></div>
                <div>
                  <Label>Password</Label>
                  <div className="relative mt-1">
                    <Input
                      type={showSignupPw ? "text" : "password"}
                      minLength={6}
                      required
                      value={f.password}
                      onChange={set("password")}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignupPw((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      aria-label={showSignupPw ? "Hide password" : "Show password"}
                    >
                      {showSignupPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <Button className="w-full" disabled={!!busy}>Create driver account</Button>
                <p className="text-center text-xs text-muted-foreground">New driver accounts need admin approval.</p>
              </form>
            </TabsContent>
          </Tabs>
          </>
          )}
          </div>
        </div>
      </div>
    </div>
  );
}
