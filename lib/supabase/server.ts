import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Server-client voor Server Components, Route Handlers en Server Actions.
 * Leest/schrijft de Supabase-sessiecookie, en praat tegen het
 * "werkbon"-schema (RLS regelt verder de toegang per rol).
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      db: { schema: "werkbon" },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Genegeerd: wordt aangeroepen vanuit een Server Component, waar
            // cookies niet gezet mogen worden. Route Handlers/Server Actions
            // kunnen dit wel, en daar loopt de sessie-refresh dan via.
          }
        },
      },
    }
  );
}
