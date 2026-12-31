"use client";

/**
 * Herbruikbare fotoknop (werkbon, meerwerk, inkoop). `camera` bepaalt of het
 * bestandsdialoog op de telefoon direct de camera opent (`capture`) -- voor
 * een losse bonfoto (inkoop) -- of de fotobibliotheek met meerdere foto's
 * tegelijk selecteerbaar (werkbon/meerwerk, geen `capture`-attribuut).
 */
export function FotoKnop({
  onBestanden,
  camera = false,
  meerdere = true,
  bezig = false,
  label = "+ Foto",
  className = "",
}: {
  onBestanden: (bestanden: FileList) => void;
  camera?: boolean;
  meerdere?: boolean;
  bezig?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <label
      className={`flex aspect-square cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-[#9A968E] ${className}`}
    >
      <input
        type="file"
        accept="image/*"
        multiple={meerdere}
        capture={camera ? "environment" : undefined}
        className="hidden"
        disabled={bezig}
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) onBestanden(e.target.files);
          e.target.value = "";
        }}
      />
      <span className="text-xs text-donker/60">{bezig ? "Bezig..." : label}</span>
    </label>
  );
}
