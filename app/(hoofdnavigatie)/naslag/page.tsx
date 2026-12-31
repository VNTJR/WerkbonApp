import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { laadNaslagOverzicht } from "@/lib/naslag/laadNaslagOverzicht";
import { NaslagClient } from "./NaslagClient";

export default async function NaslagPage() {
  const supabase = await createClient();
  const { data: rol } = await supabase.rpc("huidige_rol");
  if (rol === "veld") redirect("/projecten");

  const overzicht = await laadNaslagOverzicht(supabase);

  return (
    <div className="min-h-screen pb-6">
      <header className="flex items-center justify-between bg-donker px-5 pb-5 pt-6 text-white">
        <span className="text-xl font-bold">Naslag</span>
        <Link href="/naslag/koppelen" className="text-sm font-semibold text-white/80 underline">
          Posten koppelen
        </Link>
      </header>
      <main className="flex flex-col gap-4 p-4">
        <NaslagClient overzicht={overzicht} />
      </main>
    </div>
  );
}
