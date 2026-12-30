import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { importeerOfferteProject } from "@/lib/import/importeerOfferteProject";
import type { ImportInput } from "@/lib/import/types";

export const maxDuration = 30;

/**
 * Ingang voor de n8n-workflow ("deal gewonnen" in Teamleader): importeert
 * een project + offerte + bevroren begroting uit een gestructureerd object
 * (zelfde ImportInput-vorm als scripts/importeer-testproject.ts gebruikt).
 * Zie docs/PLAN-teamleader-n8n.md.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.IMPORT_OFFERTE_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "NOT_CONFIGURED" }, { status: 503 });
  }
  if (request.headers.get("x-webhook-secret") !== secret) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  let input: ImportInput;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  }

  if (!input?.project?.naam || !Array.isArray(input.groepen)) {
    return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  }

  const supabase = createAdminClient();

  // Idempotentie: een Teamleader-webhook kan (bij een retry) dezelfde deal
  // twee keer aanleveren. Bestaat er al een project met dit
  // teamleader_deal_id, dan niet opnieuw importeren -- gewoon het bestaande
  // project teruggeven.
  if (input.project.teamleader_deal_id) {
    const { data: bestaand } = await supabase
      .from("projecten")
      .select("id")
      .eq("teamleader_deal_id", input.project.teamleader_deal_id)
      .maybeSingle();

    if (bestaand) {
      return NextResponse.json({ ok: true, already_imported: true, project_id: bestaand.id });
    }
  }

  try {
    const rapport = await importeerOfferteProject(supabase, input);
    return NextResponse.json({ ok: true, ...rapport });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[import-offerte] import mislukt:", message);
    return NextResponse.json({ error: "IMPORT_FAILED", message }, { status: 500 });
  }
}
