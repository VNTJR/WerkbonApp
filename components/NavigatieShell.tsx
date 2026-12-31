"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Rol = "veld" | "kantoor" | "admin" | null;

interface NavItem {
  href: string;
  label: string;
  rollen: Rol[];
  icoon: (actief: boolean) => React.ReactNode;
}

// Naslag komt pas beschikbaar zodra fase 4 klaar is.
const NASLAG_BESCHIKBAAR = false;

function IconProjecten({ actief }: { actief: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={actief ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 9h18" />
    </svg>
  );
}
function IconDashboard({ actief }: { actief: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={actief ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 3v18h18" />
      <path d="M7 15l4-4 3 3 5-6" />
    </svg>
  );
}
function IconInbox({ actief }: { actief: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={actief ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12h4l2 3h6l2-3h4" />
      <rect x="3" y="5" width="18" height="14" rx="2" />
    </svg>
  );
}
function IconNaslag({ actief }: { actief: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={actief ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 19.5V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0 0 4h14" />
    </svg>
  );
}

const ITEMS: NavItem[] = [
  { href: "/projecten", label: "Projecten", rollen: ["veld", "kantoor", "admin"], icoon: (a) => <IconProjecten actief={a} /> },
  { href: "/dashboard", label: "Dashboard", rollen: ["kantoor", "admin"], icoon: (a) => <IconDashboard actief={a} /> },
  { href: "/kantoor", label: "Inbox", rollen: ["kantoor", "admin"], icoon: (a) => <IconInbox actief={a} /> },
  ...(NASLAG_BESCHIKBAAR ? [{ href: "/naslag", label: "Naslag", rollen: ["kantoor", "admin"] as Rol[], icoon: (a: boolean) => <IconNaslag actief={a} /> }] : []),
];

export function NavigatieShell({ rol, inboxAantal, children }: { rol: Rol; inboxAantal: number; children: React.ReactNode }) {
  const pathname = usePathname();
  const zichtbareItems = ITEMS.filter((i) => i.rollen.includes(rol));

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Zijbalk vanaf 1024px */}
      <nav className="hidden w-56 shrink-0 flex-col gap-1 border-r border-[#E7E5E0] bg-white p-4 lg:flex">
        <span className="mb-3 px-2 text-lg font-bold text-donker">Werkbon</span>
        {zichtbareItems.map((item) => {
          const actief = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-semibold ${
                actief ? "bg-donker text-white" : "text-donker hover:bg-achtergrond"
              }`}
            >
              {item.icoon(actief)}
              {item.label}
              {item.href === "/kantoor" && inboxAantal > 0 && (
                <span className="ml-auto rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-white">{inboxAantal}</span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="flex min-h-screen flex-1 flex-col pb-20 lg:pb-0">{children}</div>

      {/* Onderin op de telefoon */}
      <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t border-[#E7E5E0] bg-white lg:hidden">
        {zichtbareItems.map((item) => {
          const actief = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                actief ? "text-donker" : "text-donker/50"
              }`}
            >
              {item.icoon(actief)}
              {item.label}
              {item.href === "/kantoor" && inboxAantal > 0 && (
                <span className="absolute right-1/4 top-1.5 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {inboxAantal}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
