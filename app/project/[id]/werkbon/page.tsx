import { createClient } from "@/lib/supabase/server";
import { laadWerkbonData } from "@/lib/werkbon/laadWerkbonData";
import { WerkbonClient } from "./WerkbonClient";

export default async function WerkbonPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ datum?: string }>;
}) {
  const { id } = await params;
  const { datum } = await searchParams;
  const supabase = await createClient();
  const data = await laadWerkbonData(supabase, id, datum);

  return <WerkbonClient data={data} />;
}
