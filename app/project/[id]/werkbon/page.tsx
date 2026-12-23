import { createClient } from "@/lib/supabase/server";
import { laadWerkbonData } from "@/lib/werkbon/laadWerkbonData";
import { WerkbonClient } from "./WerkbonClient";

export default async function WerkbonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const data = await laadWerkbonData(supabase, id);

  return <WerkbonClient data={data} />;
}
