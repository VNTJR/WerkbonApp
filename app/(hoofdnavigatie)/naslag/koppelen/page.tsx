import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { laadKoppelData } from "@/lib/naslag/laadKoppelData";
import { KoppelenClient } from "./KoppelenClient";

export default async function NaslagKoppelenPage() {
  const supabase = await createClient();
  const { data: rol } = await supabase.rpc("huidige_rol");
  if (rol === "veld") redirect("/projecten");

  const data = await laadKoppelData(supabase);

  return (
    <div className="min-h-screen pb-6">
      <header className="flex flex-col gap-1.5 bg-donker px-5 pb-5 pt-6 text-white">
        <Link href="/naslag" className="flex items-center gap-1 self-start text-sm font-semibold text-white/70">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Terug naar naslag
        </Link>
        <span className="text-xl font-bold">Posten koppelen</span>
      </header>
      <main className="flex flex-col gap-4 p-4">
        <KoppelenClient data={data} />
      </main>
    </div>
  );
}
