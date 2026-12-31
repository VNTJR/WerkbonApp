import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { telOnafgehandeldeItems } from "@/lib/kantoor/telOnafgehandeldeItems";
import { NavigatieShell } from "@/components/NavigatieShell";

export default async function HoofdnavigatieLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: rol } = await supabase.rpc("huidige_rol");

  if (!rol) redirect("/login");

  const inboxAantal = rol === "kantoor" || rol === "admin" ? await telOnafgehandeldeItems(supabase) : 0;

  return (
    <NavigatieShell rol={rol} inboxAantal={inboxAantal}>
      {children}
    </NavigatieShell>
  );
}
