// La scheda Mappa: il mondo conosciuto con la nebbia. Il Master dipinge, il giocatore guarda.
import { useEffect, useRef, useState } from "react";
import { montaMappa, type FonteMappa, type Pennello } from "./mappa";

export function Mappa({ master, fonte, nota }: { master: boolean; fonte: FonteMappa; nota?: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const mappa = useRef<ReturnType<typeof montaMappa> | null>(null);
  const pennello = useRef<Pennello>({ modo: "scopri", r: 22 });
  const [modo, setModo] = useState<Pennello["modo"]>("scopri");
  const [raggio, setRaggio] = useState(22);
  const [lavoro, setLavoro] = useState("");

  useEffect(() => {
    if (!cv.current) return;
    mappa.current = montaMappa(cv.current, master, fonte, pennello.current);
    return () => { mappa.current?.smonta(); mappa.current = null; };
  }, [master, fonte]);
  pennello.current.modo = modo;
  pennello.current.r = raggio;

  return (
    <section className="riquadro mappa-r">
      <div className="mappa-testa">
        <h2>Il mondo conosciuto</h2>
        <p className="tenue piccolo">
          {master ? "Sei il Master: dipingi sulla mappa per scoprire le zone che il gruppo conosce. I giocatori vedono solo quelle." : "Vedi le zone che il Master ha scoperto. Il resto è nebbia."}
          {nota ? ` ${nota}` : ""}
        </p>
      </div>
      {master && (
        <div className="mappa-strumenti" role="toolbar" aria-label="Strumenti del Master">
          <div className="segmento" role="group" aria-label="Pennello">
            <button className="bottone" aria-pressed={modo === "scopri"} onClick={() => setModo("scopri")}>Scopri</button>
            <button className="bottone" aria-pressed={modo === "copri"} onClick={() => setModo("copri")}>Copri</button>
          </div>
          <label className="raggio">Pennello <input type="range" min={6} max={60} value={raggio} onChange={(e) => setRaggio(Number(e.target.value))} aria-label="Grandezza del pennello" /></label>
          <button className="bottone" onClick={() => mappa.current?.scopriTutto()}>Scopri tutto</button>
          <button className="bottone" onClick={() => mappa.current?.copriTutto()}>Copri tutto</button>
          {fonte.caricaImmagine && (
            <label className="bottone">Carica la mappa
              <input type="file" accept="image/*" hidden onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setLavoro("Taglio e carico la mappa…");
                try { await mappa.current?.carica(f); setLavoro(""); } catch (err) { setLavoro(`Non riuscito: ${(err as Error).message}`); }
              }} />
            </label>
          )}
          {fonte.togliImmagine && <button className="bottone" onClick={() => mappa.current?.esempio()}>Usa l'esempio</button>}
          {lavoro && <span className="avviso piccolo" aria-live="polite">{lavoro}</span>}
        </div>
      )}
      <div className={`mappa-box${master ? " master" : ""}`}>
        <canvas ref={cv} role="img" aria-label={master ? "Mappa: trascina per scoprire o coprire" : "Mappa del mondo conosciuto"} />
      </div>
    </section>
  );
}
