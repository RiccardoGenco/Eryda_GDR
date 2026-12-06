// La scena 3D della Veglia dietro la scheda, collegata al personaggio.
import { useEffect, useRef } from "react";
import { creaAltare, type StatoAltare } from "./altare";

export function Altare({ stato, onCasella, onArcano }: { stato: StatoAltare; onCasella: (i: number) => void; onArcano: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const et = useRef<HTMLDivElement>(null);
  const scena = useRef<ReturnType<typeof creaAltare> | null>(null);
  const eventi = useRef({ onCasella, onArcano });
  eventi.current = { onCasella, onArcano };

  useEffect(() => {
    if (!cv.current || !et.current) return;
    try {
      scena.current = creaAltare(cv.current, et.current, { casella: (i) => eventi.current.onCasella(i), arcano: () => eventi.current.onArcano() });
    } catch {
      document.body.classList.add("senza-3d");
    }
    // le etichette sulle candele si spengono quando la scheda scorre sopra l'altare
    const scorri = () => et.current?.classList.toggle("spente", window.scrollY > 60);
    scorri();
    window.addEventListener("scroll", scorri, { passive: true });
    return () => { window.removeEventListener("scroll", scorri); scena.current?.distruggi(); scena.current = null; };
  }, []);
  useEffect(() => { scena.current?.applica(stato); }, [stato.pv, stato.pvMax, stato.morte, stato.impegnate, stato.caselle, stato.utilizzabili, stato.livello]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className="scena non-stampare" aria-hidden="true"><canvas ref={cv} /><div className="buio" /></div>
      <div ref={et} className="etichette non-stampare" aria-hidden="true" />
    </>
  );
}
