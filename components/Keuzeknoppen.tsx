/**
 * Rij keuzeknoppen (bv. voortgang 0/25/50/75/Gereed, documentsoort,
 * aanwezigheid) -- actief = donkere achtergrond, altijd met tekst (nooit
 * alleen kleur). Minimaal 44px hoog.
 */
export function Keuzeknoppen<T extends string | number>({
  opties,
  waarde,
  onKies,
  className = "",
  knopClassName = "",
}: {
  opties: { waarde: T; label: string }[];
  waarde: T | null | undefined;
  onKies: (w: T) => void;
  className?: string;
  knopClassName?: string;
}) {
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {opties.map((o) => {
        const actief = waarde === o.waarde;
        return (
          <button
            key={o.waarde}
            type="button"
            onClick={() => onKies(o.waarde)}
            aria-pressed={actief}
            className={`btn flex-1 text-xs font-semibold ${
              actief ? "bg-donker text-white" : "border border-[#CFCCC5] bg-white text-donker"
            } ${knopClassName}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
