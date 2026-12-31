type Variant = "primary" | "secondary";

/** Altijd minimaal 44px hoog (zie globals.css .btn) -- gebruik dit i.p.v. een losse <button> met eigen kleuren. */
export function Knop({
  variant = "primary",
  className = "",
  ...props
}: { variant?: Variant } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props} className={`${variant === "primary" ? "btn-primary" : "btn-secondary"} ${className}`} />;
}
