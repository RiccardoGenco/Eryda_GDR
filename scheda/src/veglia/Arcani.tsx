// Gli arcani raccolti: uno per livello, con illustrazioni segnaposto finché non arrivano quelle vere.
import { useMemo } from "react";
import type { Ctx } from "../Scheda";
import { ILLUSTRAZIONI, ROMANI, dorsoArcano, voltoArcano } from "./arcani";

const cache: Record<number, string> = {};
const srcArcano = (n: number) => ILLUSTRAZIONI[n] ?? (cache[n] ??= voltoArcano(n).toDataURL());
let dorso = "";
const srcDorso = () => (dorso ||= dorsoArcano().toDataURL());

export function Arcani({ v, onNuovoArcano }: Ctx & { onNuovoArcano: () => void }) {
  const carte = useMemo(() => Array.from({ length: 21 }, (_, i) => i + 1), []);
  return (
    <section className="riquadro">
      <h2>Gli arcani raccolti</h2>
      <p className="tenue piccolo">Il livello è il numero di arcani raccolti: {v.livello} su 21. Le illustrazioni sono segnaposto, in attesa di quelle vere.</p>
      <div className="arcani-griglia">
        {carte.map((n) => {
          const preso = n <= v.livello;
          return (
            <figure key={n} className={`arcano${preso ? " preso" : ""}`}>
              <div className="dentro"><img alt={preso ? `Arcano ${ROMANI[n]}` : "Arcano ancora coperto"} src={preso ? srcArcano(n) : srcDorso()} /></div>
              <figcaption>{preso ? ROMANI[n] : "·"}</figcaption>
            </figure>
          );
        })}
      </div>
      <div className="riga-azioni">
        <button className="bottone sigillo" disabled={v.livello >= 21} onClick={onNuovoArcano}>Raccogli l'arcano {ROMANI[v.livello + 1] ?? ""}</button>
        <span className="tenue piccolo">Va nelle scelte in bozza di Crescita: si conferma lì.</span>
      </div>
    </section>
  );
}
