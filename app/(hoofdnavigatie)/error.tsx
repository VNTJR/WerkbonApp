"use client";

export default function Fout({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-lg font-bold">Er ging iets mis</p>
      <p className="text-sm text-donker/60">Probeer het nog eens. Blijft het mislukken, meld het bij kantoor.</p>
      <button type="button" onClick={reset} className="btn-secondary mt-2">
        Opnieuw proberen
      </button>
    </div>
  );
}
