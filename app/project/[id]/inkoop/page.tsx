import { createClient } from "@/lib/supabase/server";
import { laadInkoopData } from "@/lib/inkoop/laadInkoopData";
import { InkoopClient } from "./InkoopClient";

export default async function InkoopPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const data = await laadInkoopData(supabase, id);

  return <InkoopClient data={data} />;
}
