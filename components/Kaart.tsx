/** Witte kaart -- de standaard sectie-container door de hele app (zie globals.css .card). */
export function Kaart({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}
