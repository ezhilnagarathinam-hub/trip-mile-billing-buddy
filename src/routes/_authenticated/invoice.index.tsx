import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/hooks/use-auth";
import { AppHeader } from "@/components/AppHeader";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtDT, inr, statusStyle } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/invoice/")({
  head: () => ({ meta: [
    { title: "Choose a Trip for Invoicing — Raman Travels" },
    { name: "description", content: "Find a completed trip and prepare its Raman Travels invoice." },
    { property: "og:title", content: "Choose a Trip for Invoicing — Raman Travels" },
    { property: "og:description", content: "Find a completed trip and prepare its Raman Travels invoice." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Pick,
});

function Pick() {
  const { data: me } = useMe();
  const [q, setQ] = useState("");
  const trips = useQuery({
    queryKey: ["invoice-pick"],
    queryFn: async () => (await supabase.from("trips").select("*").neq("status", "ongoing").order("created_at", { ascending: false })).data ?? [],
  });
  const s = q.toLowerCase();
  const list = (trips.data ?? []).filter((t) => !s || t.trip_code.toLowerCase().includes(s) || t.customer_name.toLowerCase().includes(s) || t.customer_phone.includes(s));
  return (
    <div className="min-h-screen">
      <AppHeader title={me?.isAdmin ? "Admin" : "Driver"} name={me?.profile?.full_name} backTo="/dashboard" />
      <main className="mx-auto max-w-3xl p-4">
        <Card>
          <CardHeader><CardTitle className="text-3xl font-normal">Select trip to invoice</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input className="pl-9" placeholder="Travel ID, customer name or mobile number" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            {list.map((t) => (
              <Link key={t.id} to="/invoice/$tripId" params={{ tripId: t.id }} className="flex items-center justify-between rounded-md border p-3 hover:bg-accent">
                <div>
                  <div className="font-semibold flex items-center gap-2">
                    <span>{t.trip_code} · {t.customer_name}</span>
                    {t.trip_type && <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-normal text-primary">{t.trip_type}</span>}
                  </div>
                  <div className="text-xs text-muted-foreground">{t.customer_phone} · {fmtDT(t.start_time)}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded px-2 py-0.5 text-xs font-semibold uppercase ${statusStyle[t.status] ?? "bg-muted text-foreground"}`}>{t.status}</span>
                  {Number(t.total_amount) > 0 && <b>{inr(Number(t.total_amount))}</b>}
                </div>
              </Link>
            ))}
            {list.length === 0 && <p className="text-muted-foreground">No completed trips found.</p>}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
