import { STATUS_BALK, type StatusKleur } from "@/lib/ui/statuskleuren";

/** Voortgangsbalk 0-100%. Zonder `status` neutraal donker (bv. een los titelblok); met `status` groen/oranje/rood. */
export function Voortgangsbalk({ percentage, status }: { percentage: number | null; status?: StatusKleur }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-[#E7E5E0]">
      <div className={`h-2 rounded-full ${status ? STATUS_BALK[status] : "bg-donker"}`} style={{ width: `${Math.min(100, Math.max(0, percentage ?? 0))}%` }} />
    </div>
  );
}
