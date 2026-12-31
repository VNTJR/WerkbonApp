import { createClient } from "@/lib/supabase/server";
import { laadProjectenLijst } from "@/lib/projecten/laadProjectenLijst";
import { ProjectenClient } from "./ProjectenClient";

export default async function ProjectenPage() {
  const supabase = await createClient();
  const projecten = await laadProjectenLijst(supabase);

  return (
    <div className="min-h-screen">
      <header className="bg-donker px-5 pb-5 pt-6 text-white">
        <h1 className="text-xl font-bold">Projecten</h1>
      </header>
      <ProjectenClient projecten={projecten} />
    </div>
  );
}
