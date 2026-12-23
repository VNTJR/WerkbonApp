import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export default async function ProjectenPage() {
  const supabase = await createClient();
  const { data: projecten } = await supabase
    .from("projecten")
    .select("id, naam, adres, status")
    .eq("status", "actief")
    .order("naam");

  return (
    <div className="min-h-screen">
      <header className="bg-donker px-5 pb-5 pt-6 text-white">
        <h1 className="text-xl font-bold">Kies een project</h1>
      </header>
      <main className="flex flex-col gap-3 p-4">
        {(!projecten || projecten.length === 0) && (
          <p className="text-sm text-donker/60">Geen actieve projecten gevonden.</p>
        )}
        {projecten?.map((p) => (
          <Link key={p.id} href={`/project/${p.id}/werkbon`} className="card flex flex-col gap-0.5">
            <span className="text-base font-semibold">{p.naam}</span>
            {p.adres && <span className="text-sm text-donker/60">{p.adres}</span>}
          </Link>
        ))}
      </main>
    </div>
  );
}
