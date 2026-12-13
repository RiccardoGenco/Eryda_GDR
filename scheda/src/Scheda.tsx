import { acquista, archivio, bozza, derivati, valori, type Derivati, type Personaggio, type Valori } from "@eryda/regole";
import { useMemo, useState } from "react";
import { esportaFile } from "./magazzino";
import { cambiaPopolo, SceltaPopolo } from "./SceltaPopolo";
import { Schermo } from "./Schermo";
import { Abilita, Combattimento, Crescita, Equipaggiamento, Magia, Personaggio as SezPersonaggio, Promesse } from "./sezioni";
import { Altare } from "./veglia/Altare";
import { Arcani } from "./veglia/Arcani";
import { Campagna, type InfoCampagna } from "./veglia/Campagna";
import { Mappa } from "./veglia/Mappa";
import type { FonteMappa } from "./veglia/mappa";
import { ROMANI } from "./veglia/arcani";

export interface Ctx {
  pg: Personaggio;
  v: Valori;
  d: Derivati;
  aggiorna: (f: (pg: Personaggio) => Personaggio) => void;
}

/** Chi guarda la scheda: senza login (tutto nel browser), giocatore o Master di una campagna. */
export type Ruolo = "locale" | "giocatore" | "master";

const SCHEDE = [
  ["personaggio", "Personaggio"],
  ["arcani", "Arcani"],
  ["mappa", "Mappa"],
  ["combattimento", "Combattimento"],
  ["abilita", "Abilità"],
  ["magia", "Magia"],
  ["promesse", "Promesse"],
  ["equipaggiamento", "Equipaggiamento"],
  ["schermo", "Schermo rapido"],
  ["crescita", "Crescita"],
  ["campagna", "Campagna"],
] as const;
type Id = (typeof SCHEDE)[number][0];
/** In stampa escono queste, una dopo l'altra. */
const IN_STAMPA: Id[] = ["personaggio", "combattimento", "abilita", "magia", "promesse", "equipaggiamento"];

export function Scheda({ pg, salva, ruolo, campagna, personaggi, fonteMappa, indietro, onEsci, errore }: {
  pg: Personaggio;
  salva: (pg: Personaggio) => void;
  ruolo: Ruolo;
  campagna: InfoCampagna | null;
  personaggi: Personaggio[];
  fonteMappa: FonteMappa;
  indietro: string;
  onEsci?: () => void;
  errore?: string;
}) {
  const [scheda, setScheda] = useState<Id>(pg.registro.length ? "personaggio" : "crescita");
  const [finestraPopolo, setFinestraPopolo] = useState(false);
  const [avviso, setAvviso] = useState("");
  const v = useMemo(() => valori(pg), [pg]);
  const d = useMemo(() => derivati(pg, archivio, v), [pg, v]);
  const aggiorna = (f: (pg: Personaggio) => Personaggio) => salva(f(pg));
  const ctx: Ctx = { pg, v, d, aggiorna };
  const popolo = archivio.popoli.find((p) => p.id === pg.popolo)?.nome;
  const segno = archivio.segni.find((s) => s.id === pg.segno);
  const D = d.determinazione;
  const pv = pg.stato.puntiVita ?? d.puntiVita;
  const nBozza = bozza(pg).length;
  const master = ruolo === "master";
  const schede = SCHEDE.filter(([id]) => id !== "campagna" || master);

  const casella = (i: number) => aggiorna((p) => ({ ...p, stato: { ...p.stato, caselleImpegnate: i < D.impegnate ? i : i + 1 } }));
  const cambiaPv = (n: number) => aggiorna((p) => ({ ...p, stato: { ...p.stato, puntiVita: Math.max(d.soglie.morte, Math.min(d.puntiVita, pv + n)) } }));
  const nuovoArcano = () => {
    try { aggiorna((p) => acquista(p, { tipo: "livello" })); setAvviso(`Arcano ${ROMANI[v.livello + 1]} in bozza: confermalo in Crescita.`); }
    catch (e) { setAvviso((e as Error).message); }
  };
  const vai = (id: Id) => { setScheda(id); document.getElementById("schede")?.scrollIntoView({ behavior: "smooth" }); };

  const sezione = (id: Id) => {
    switch (id) {
      case "personaggio": return <SezPersonaggio {...ctx} />;
      case "arcani": return <Arcani {...ctx} onNuovoArcano={nuovoArcano} />;
      case "mappa": return <Mappa master={ruolo !== "giocatore"} fonte={fonteMappa} nota={ruolo === "locale" ? "Senza login la mappa e la nebbia restano in questo browser." : undefined} />;
      case "combattimento": return <Combattimento {...ctx} />;
      case "abilita": return <Abilita {...ctx} />;
      case "magia": return <Magia {...ctx} />;
      case "promesse": return <Promesse {...ctx} />;
      case "equipaggiamento": return <Equipaggiamento {...ctx} />;
      case "schermo": return <Schermo {...ctx} />;
      case "crescita": return <Crescita {...ctx} />;
      case "campagna": return <Campagna info={campagna} personaggi={personaggi} attuale={pg.id} />;
    }
  };

  return (
    <>
      <Altare stato={{ pv, pvMax: d.puntiVita, morte: d.soglie.morte, impegnate: D.impegnate, caselle: D.caselle, utilizzabili: D.utilizzabili, livello: v.livello }}
        onCasella={casella} onArcano={() => vai("arcani")} />

      <header className="primo">
        <div className="barra-alta">
          <a className="indietro" href={indietro}>← {campagna ? campagna.nome : "Personaggi"}</a>
          <span className="spazio" />
          {campagna && <a className="bottone sigillo" href={`#/c/${campagna.id}/tavolo`}>Al tavolo</a>}
          {ruolo !== "locale" && <span className={`ruolo-etichetta ${ruolo}`}>{master ? "Master" : "Giocatore"}</span>}
          {onEsci && <button className="link" onClick={onEsci}>Esci</button>}
          {ruolo === "locale" && <a className="bottone sigillo accedi" href="#/accesso">Accedi</a>}
        </div>
        <div className="nome-blocco">
          <p className="marchio">Eryda · la veglia di</p>
          <h1>{pg.nome}</h1>
          <p className="sottotitolo">{popolo} · livello {v.livello}{segno ? ` · sotto ${segno.titolo}` : ""}{pg.giocatore ? ` · ${pg.giocatore}` : ""}</p>
        </div>
        <div className="cruscotto">
          <div className="dete">
            <p><b>Determinazione</b> {D.impegnate} impegnate di {D.caselle} · il Cuore ne regge {D.utilizzabili}{D.ossessione && <> · <span className="errore">ossessione</span></>}</p>
            <div className="caselle">
              {Array.from({ length: D.caselle }, (_, i) => (
                <button key={i} className={`${i < D.impegnate ? "imp" : ""} ${i >= D.utilizzabili ? "oltre" : ""}`} aria-pressed={i < D.impegnate}
                  aria-label={`Casella ${i + 1}${i < D.impegnate ? ", impegnata" : ""}${i >= D.utilizzabili ? ", oltre il Cuore" : ""}`} onClick={() => casella(i)} />
              ))}
            </div>
          </div>
          <div className="pv-rapidi">
            <span>Punti vita <b>{pv} / {d.puntiVita}</b></span>
            <button className="bottone tondo" aria-label="Punti vita meno uno" disabled={pv <= d.soglie.morte} onClick={() => cambiaPv(-1)}>−</button>
            <button className="bottone tondo" aria-label="Punti vita più uno" disabled={pv >= d.puntiVita} onClick={() => cambiaPv(1)}>+</button>
          </div>
          <div className="azioni">
            <button className="bottone" onClick={() => setFinestraPopolo(true)}>Il popolo</button>
            <button className="bottone" onClick={() => esportaFile(pg)}>Esporta</button>
            <button className="bottone" onClick={() => window.print()}>Stampa</button>
          </div>
          {(avviso || errore) && <p className="avviso piccolo" aria-live="polite">{errore || avviso}</p>}
        </div>
        <p className="suggerimento">Muovi il mouse per guardarti intorno · tocca una candela per impegnare o liberare una casella</p>
      </header>

      {finestraPopolo && (
        <SceltaPopolo pg={pg} onChiudi={() => setFinestraPopolo(false)} onScegli={(id) => {
          const r = cambiaPopolo(pg, id);
          setFinestraPopolo(false);
          setAvviso(r.errore ?? "");
          if (r.pg) salva(r.pg);
        }} />
      )}

      <nav className="schede non-stampare" id="schede">
        {schede.map(([id, nome]) => (
          <button key={id} className={scheda === id ? "attiva" : ""} onClick={() => setScheda(id)}>
            {nome}{id === "crescita" && nBozza > 0 && <span className="pallino" title="Scelte in bozza">{nBozza}</span>}
          </button>
        ))}
      </nav>

      <main className="foglio non-stampare">{sezione(scheda)}</main>

      {/* in stampa escono le sezioni della scheda, una dopo l'altra */}
      <div className="solo-stampa">
        <h1 className="titolo-stampa">{pg.nome}</h1>
        {IN_STAMPA.map((id) => <div key={id} className={id === "personaggio" ? "" : "sezione-stampa"}>{sezione(id)}</div>)}
      </div>
    </>
  );
}
