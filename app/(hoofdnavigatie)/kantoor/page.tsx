import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { laadInboxData } from "@/lib/kantoor/laadInboxData";
import { KantoorClient } from "./KantoorClient";

export default async function KantoorPage() {
  const supabase = await createClient();

  const { data: rol } = await supabase.rpc("huidige_rol");
  if (rol === "veld") redirect("/projecten");

  const data = await laadInboxData(supabase);

  return <KantoorClient data={data} />;
}
