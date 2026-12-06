// La finestra per scegliere il popolo: immagine, descrizione, lingua e pose di partenza.
import { archivio as A, type Personaggio, type Popolo } from "@eryda/regole";
import { useEffect, useState } from "react";

/** Immagine del popolo: scheda/public/popoli/<id>.webp. Se manca, una carta con l'iniziale. */
export function ImmaginePopolo({ popolo, grande }: { popolo: Popolo; grande?: boolean }) {
  const [manca, setManca] = useState(false);
  useEffect(() => setManca(false), [popolo.id]);
  const src = `${import.meta.env.BASE_URL}popoli/${popolo.id}.webp`;
  return (
    <div className={`immagine-popolo${grande ? " grande" : ""}`}>
      {!manca ? (
        <img src={src} alt={popolo.nome} onError={() => setManca(true)} />
      ) : (
        <div className="segnaposto">
          <span className="iniziale">{popolo.nome[0]}</span>
          <span className="piccolo tenue">{popolo.nome}</span>
        </div>
      )}
    </div>
  );
}

export function SceltaPopolo({ pg, onScegli, onChiudi }: { pg: Personaggio; onScegli: (id: string) => void; onChiudi: () => void }) {
  const giocabili = A.popoli.filter((p) => p.giocabile);
  const [sel, setSel] = useState(pg.popolo);
  const p = giocabili.find((x) => x.id === sel) ?? giocabili[0];
  const lingua = A.lingue.find((l) => l.gratuita === p.id);
  const pose = A.pose.filter((x) => x.popolo === p.id && x.livello === "base");

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onChiudi();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onChiudi]);

  return (
    <div className="velo" onClick={onChiudi}>
      <div className="finestra" role="dialog" aria-modal="true" aria-label="Scegli il popolo" onClick={(e) => e.stopPropagation()}>
        <nav className="elenco-popoli">
          {giocabili.map((x) => (
            <button key={x.id} className={x.id === p.id ? "attiva" : ""} onClick={() => setSel(x.id)}>
              <ImmaginePopolo popolo={x} />
              <span>{x.nome}</span>
            </button>
          ))}
        </nav>
        <div className="dettaglio-popolo">
          <ImmaginePopolo popolo={p} grande />
          <div>
            <h2>{p.nome}</h2>
            {p.detto && <div className="tenue">{p.detto}</div>}
            <p>{p.descrizione}</p>
            {p.magia && <p><b>Magia.</b> {p.magia}</p>}
            {p.nomi_tipici.length > 0 && <p className="piccolo"><b>Nomi tipici:</b> {p.nomi_tipici.join(", ")}</p>}
            <p className="piccolo"><b>Lingue gratuite:</b> lingua dell'Impero{lingua && lingua.id !== "impero" ? `, ${lingua.nome}` : ""}.</p>
            {pose.length > 0 && (
              <div className="piccolo">
                <b>Pose di partenza</b> (se ne sceglie una):
                <ul>{pose.map((x) => <li key={x.id}><b>{x.nome}</b>: {x.effetto}</li>)}</ul>
              </div>
            )}
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}>
              <button className="bottone" onClick={onChiudi}>Chiudi</button>
              <button className="bottone sigillo" disabled={p.id === pg.popolo} onClick={() => onScegli(p.id)}>
                {p.id === pg.popolo ? "Popolo attuale" : `Scegli ${p.nome}`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Cambia il popolo, se si può: le pose del vecchio popolo vanno tolte prima, quelle confermate lo bloccano. */
export function cambiaPopolo(pg: Personaggio, id: string): { pg?: Personaggio; errore?: string } {
  const pose = pg.registro.filter((r) => r.acquisto.tipo === "posa" && A.pose.find((x) => x.id === (r.acquisto as { chiave: string }).chiave)?.popolo === pg.popolo);
  if (pose.length)
    return { errore: pose.some((r) => r.confermata) ? "Hai già confermato una posa del tuo popolo: il popolo non si può più cambiare." : "Prima togli in Crescita le pose del popolo che hai in bozza." };
  return { pg: { ...pg, popolo: id } };
}
