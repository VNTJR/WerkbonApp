import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Werkbon",
  description: "Werkbon-app VerbouwgroepNoord",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl">
      <body className="min-h-screen bg-achtergrond text-donker font-sans">{children}</body>
    </html>
  );
}
