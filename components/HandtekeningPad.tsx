"use client";

import { useRef, useState } from "react";

interface Props {
  onKlaar: (blob: Blob) => void;
}

/** Eenvoudig handtekeningveld: de klant tekent met vinger/muis op een canvas. */
export default function HandtekeningPad({ onKlaar }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bezigMetTekenen = useRef(false);
  const [leeg, setLeeg] = useState(true);

  function positie(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function start(e: React.PointerEvent<HTMLCanvasElement>) {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    bezigMetTekenen.current = true;
    const { x, y } = positie(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function teken(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!bezigMetTekenen.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = positie(e);
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#1B1F24";
    ctx.lineTo(x, y);
    ctx.stroke();
    setLeeg(false);
  }

  function stop() {
    bezigMetTekenen.current = false;
  }

  function wis() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setLeeg(true);
  }

  function bevestig() {
    const canvas = canvasRef.current;
    if (!canvas || leeg) return;
    canvas.toBlob((blob) => {
      if (blob) onKlaar(blob);
    }, "image/png");
  }

  return (
    <div className="flex flex-col gap-2">
      <canvas
        ref={canvasRef}
        width={320}
        height={140}
        className="w-full touch-none rounded-lg border border-[#CFCCC5] bg-white"
        onPointerDown={start}
        onPointerMove={teken}
        onPointerUp={stop}
        onPointerLeave={stop}
      />
      <div className="flex gap-2">
        <button type="button" onClick={wis} className="btn-secondary flex-1 text-sm">
          Wissen
        </button>
        <button type="button" onClick={bevestig} disabled={leeg} className="btn-primary flex-1 text-sm">
          Handtekening vastleggen
        </button>
      </div>
    </div>
  );
}
