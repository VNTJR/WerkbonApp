import { createClient } from "@/lib/supabase/server";
import { laadMeldingenData } from "@/lib/meldingen/laadMeldingenData";
import { MeerwerkClient } from "./MeerwerkClient";

export default async function MeerwerkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const data = await laadMeldingenData(supabase, id);

  return <MeerwerkClient data={data} />;
}
