// "Il mio personaggio" al tavolo: le cose che servono in gioco, a portata di mano.
// Punti vita, Tempra, riserva e determinazione si cambiano qui e si salvano sulla scheda;
// attacchi e incantesimi tirano con i dadi condivisi (li vede tutta la campagna, o solo il Master se nascosti).
// Regole: tiro d'attacco e danno (cap. 30), attivazione e prezzo degli incantesimi (cap. 38 e 39).
import { archivio as A, derivati, EFFETTI_POSA, malusR, pagaCosto, valori, type ModoId, type Personaggio } from "@eryda/regole";
import { useEffect, useMemo, useState } from "react";
import type { PersonaggioOnline } from "../nuvola/magazzino";
import * as T from "../nuvola/tavolo";

const MODI: Record<ModoId, string> = { azione: "Azione", resistenza: "Resistenza", percezione: "Percezione" };

export function MioPersonaggio({ campagna, pgs, utente, master, inRound, salva, onTiro }: {
  campagna: string; pgs: PersonaggioOnline[]; utente: string; master: boolean; inRound: boolean;
  salva: (pg: Personaggio) => Promise<void>; onTiro: (t: T.Tiro) => void;
}) {
  const miei = master ? pgs : pgs.filter((p) => p.proprietario === utente);
  const [sceltoId, setScelto] = useState<string | null>(null);
  const pg = miei.find((p) => p.id === sceltoId) ?? miei[0];
  if (!pg) return (
    <div className="mio-pg">
      <p className="tenue piccolo">{master ? "Nella campagna non ci sono ancora personaggi." : "Non hai ancora un personaggio in questa campagna. Crealo dalla pagina della campagna, poi torna qui."}</p>
      <a className="bottone piccolo" href={`#/c/${campagna}`}>Alla campagna</a>
    </div>
  );
  return (
    <div className="mio-pg">
      {miei.length > 1 && (
        <select value={pg.id} onChange={(e) => setScelto(e.target.value)} aria-label="Personaggio">
          {miei.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
      )}
      <Pannello key={pg.id} campagna={campagna} pg={pg} inRound={inRound} salva={salva} onTiro={onTiro} />
    </div>
  );
}

function Pannello({ campagna, pg, inRound, salva, onTiro }: { campagna: string; pg: Personaggio; inRound: boolean; salva: (pg: Personaggio) => Promise<void>; onTiro: (t: T.Tiro) => void }) {
  const v = useMemo(() => valori(pg), [pg]);
  const d = useMemo(() => derivati(pg, A, v), [pg, v]);
  const [errore, setErrore] = useState("");
  const [nascosto, setNascosto] = useState(false);
  const st = pg.stato;
  const pv = st.puntiVita ?? d.puntiVita;
  const tempra = st.tempra ?? d.tempra;
  const riserva = st.riserva ?? d.riserva ?? 0;
  const D = d.determinazione;
  const setStato = (patch: Partial<Personaggio["stato"]>) => salva({ ...pg, stato: { ...pg.stato, ...patch } }).catch((e) => setErrore((e as Error).message));
  const tira = async (r: T.RichiestaTiro) => {
    try { const t = await T.tira(campagna, { ...r, nascosto }); onTiro(t); setErrore(""); return t; }
    catch (e) { setErrore((e as Error).message); return null; }
  };
  const popolo = A.popoli.find((p) => p.id === pg.popolo)?.nome;
  const statoPv = pv <= d.soglie.morte ? "morte" : pv <= d.soglie.feritaGrave ? "ferita grave" : pv <= 0 ? "svenuto" : "";

  return (
    <>
      <div className="mio-testa">
        <b className="nome-pg">{pg.nome}</b>
        <span className="tenue piccolo">{popolo} · livello {v.livello}</span>
        <a className="link piccolo" href={`#/c/${campagna}/pg/${encodeURIComponent(pg.id)}`}>scheda intera</a>
      </div>

      <div className="contatori">
        <Contatore nome="Punti vita" valore={pv} max={d.puntiVita} min={d.soglie.morte} nota={statoPv} onCambia={(n) => setStato({ puntiVita: n })} />
        <Contatore nome="Tempra" valore={tempra} max={d.tempra} min={0} onCambia={(n) => setStato({ tempra: n })} />
        {d.magia && <Contatore nome="Riserva" valore={riserva} max={d.riserva ?? 0} min={0} onCambia={(n) => setStato({ riserva: n })} />}
      </div>
      <div className="dete-riga piccolo">
        Determinazione
        {Array.from({ length: D.caselle }, (_, i) => (
          <button key={i} className={`candela-casella${i < D.impegnate ? " imp" : ""}${i >= D.utilizzabili ? " oltre" : ""}`} aria-pressed={i < D.impegnate}
            aria-label={`Casella ${i + 1}${i < D.impegnate ? ", impegnata" : ""}`}
            onClick={() => setStato({ caselleImpegnate: i < D.impegnate ? i : i + 1 })} />
        ))}
        <span className="tenue">{D.impegnate}/{D.caselle}</span>
      </div>
      <p className="tenue piccolo valori-rapidi">
        Schermo {d.schermoFisico.migliore} · magico {MODI.azione} {d.schermoMagico.azione}, {MODI.resistenza} {d.schermoMagico.resistenza}, {MODI.percezione} {d.schermoMagico.percezione}
        {" "}· Attacco {v.attacco} · Difesa {v.difesa} · movimento {d.movimento} m
        {d.armatura && <> · {d.armatura.nome}: {st.puntiArmatura ?? d.armatura.puntiArmatura} PA, soglia {d.armatura.soglia}</>}
      </p>
      <div className="riga-azioni">
        <button className="bottone piccolo" onClick={() => setStato({
          riserva: d.riserva ?? undefined, tempra: d.tempra, puntiVita: Math.min(d.puntiVita, pv + d.recuperoNottePv),
        })} title={`Riserva piena, Tempra piena, +${d.recuperoNottePv} punti vita (cap. 32 e 39)`}>Notte di sonno</button>
        <label className="piccolo"><input type="checkbox" checked={nascosto} onChange={(e) => setNascosto(e.target.checked)} /> tiri solo al Master</label>
      </div>
      {errore && <p className="errore piccolo">{errore}</p>}

      <Attacchi pg={pg} d={d} v={v} tira={tira} />
      {d.magia && <Incantesimi pg={pg} d={d} v={v} inRound={inRound} riserva={riserva} tempra={tempra} pv={pv} tira={tira} setStato={setStato} />}
    </>
  );
}

function Contatore({ nome, valore, max, min, nota, onCambia }: { nome: string; valore: number; max: number; min: number; nota?: string; onCambia: (n: number) => void }) {
  const giusto = (n: number) => Math.max(min, Math.min(max, n));
  const quota = max > 0 ? Math.max(0, valore) / max : 0;
  return (
    <div className="contatore">
      <div className="contatore-testa"><span>{nome}</span><b>{valore}<span className="tenue">/{max}</span></b></div>
      <div className="barra"><span style={{ width: `${quota * 100}%` }} /></div>
      <div className="contatore-bottoni">
        <button className="bottone tondo piccolo" aria-label={`${nome} meno 5`} onClick={() => onCambia(giusto(valore - 5))}>−5</button>
        <button className="bottone tondo piccolo" aria-label={`${nome} meno 1`} onClick={() => onCambia(giusto(valore - 1))}>−</button>
        <button className="bottone tondo piccolo" aria-label={`${nome} più 1`} onClick={() => onCambia(giusto(valore + 1))}>+</button>
        {nota && <span className="errore piccolo">{nota}</span>}
      </div>
    </div>
  );
}

type Tira = (r: T.RichiestaTiro) => Promise<T.Tiro | null>;
type D = ReturnType<typeof derivati>;
type V = ReturnType<typeof valori>;

/** Bersaglio comune ad armi e incantesimi: Schermo e Difesa li dice il Master (o si sanno). */
function useBersaglio() {
  const [schermo, setSchermo] = useState(0);
  const [difesa, setDifesa] = useState(0);
  return { schermo, difesa, campi: (etichetta: string) => (
    <div className="dadi-campi">
      <label className="campo">{etichetta}<input type="number" value={schermo} onChange={(e) => setSchermo(Number(e.target.value))} /></label>
      <label className="campo">Difesa del bersaglio<input type="number" min={0} value={difesa} onChange={(e) => setDifesa(Math.max(0, Number(e.target.value)))} /></label>
    </div>
  ) };
}

function Attacchi({ pg, d, v, tira }: { pg: Personaggio; d: D; v: V; tira: Tira }) {
  const b = useBersaglio();
  const [mirare, setMirare] = useState(false);
  const [ultimo, setUltimo] = useState<{ arma: number; t: T.Tiro } | null>(null);
  if (!d.armi.length) return null;
  const posa = pg.stato.posaAttiva && pg.stato.posaAttiva !== "neutra" ? EFFETTI_POSA[pg.stato.posaAttiva] : undefined;
  const nomePosa = A.pose.find((p) => p.id === pg.stato.posaAttiva)?.nome;
  void v;
  return (
    <section className="mio-blocco">
      <h3>Armi</h3>
      {b.campi("Schermo del bersaglio")}
      <label className="piccolo"><input type="checkbox" checked={mirare} onChange={(e) => setMirare(e.target.checked)} /> Mirare (+1, 1 punto azione)</label>
      {posa && <p className="tenue piccolo">Posa {nomePosa}: {[posa.colpire && `${posa.colpire > 0 ? "+" : ""}${posa.colpire} a colpire`, posa.dadi && `+${posa.dadi} dadi`, posa.danno && `+${posa.danno} danno`, posa.nota].filter(Boolean).join(", ")}</p>}
      <ul className="lista-azioni">
        {d.armi.map((w, i) => {
          const mod = -b.schermo + (mirare ? 1 : 0) + (posa?.colpire ?? 0);
          const mio = ultimo?.arma === i ? ultimo.t : null;
          const nDadi = Math.max(0, w.dadi + (posa?.dadi ?? 0) - b.difesa);
          return (
            <li key={i}>
              <div><b>{w.nome}</b> <span className="tenue piccolo">valore {w.valore} · {w.dadi}d6{w.danno ? ` +${w.danno}` : ""} · colpisce sotto {w.valore + mod}</span></div>
              <div className="riga-azioni">
                <button className="bottone sigillo piccolo" onClick={async () => {
                  const t = await tira({ tipo: "attacco", n: 2, valore: w.valore, modificatore: mod, etichetta: `${pg.nome}: ${w.nome}` });
                  if (t) setUltimo({ arma: i, t });
                }}>Attacca (2 PA)</button>
                {mio?.riuscito && (
                  <button className="bottone piccolo" onClick={async () => {
                    await tira({ tipo: "danno", n: nDadi, modificatore: (mio.margine ?? 0) + (w.danno ?? 0) + (posa?.danno ?? 0), perDue: mio.critico, etichetta: `${pg.nome}: danno ${w.nome}${mio.critico ? " (critico)" : ""}` });
                    setUltimo(null);
                  }}>Tira il danno: margine {mio.margine} + {nDadi}d6{mio.critico ? " × 2" : ""}</button>
                )}
                {mio && !mio.riuscito && <span className="tenue piccolo">{mio.tenuti.join("-") === "6-6" ? "6-6: fallisce sempre." : "Mancato."}</span>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Incantesimi({ pg, d, v, inRound, riserva, tempra, pv, tira, setStato }: {
  pg: Personaggio; d: D; v: V; inRound: boolean; riserva: number; tempra: number; pv: number; tira: Tira; setStato: (p: Partial<Personaggio["stato"]>) => Promise<void>;
}) {
  const m = d.magia!;
  const b = useBersaglio();
  const [combatte, setCombatte] = useState(inRound);
  useEffect(() => setCombatte(inRound), [inRound]);
  const [altro, setAltro] = useState(0);
  const [cerca, setCerca] = useState("");
  const [ultimo, setUltimo] = useState<{ id: string; t: T.Tiro; nota: string } | null>(null);
  const noti = A.incantesimi.filter((i) => v.incantesimi.includes(i.id) && (!cerca || i.nome.toLowerCase().includes(cerca.toLowerCase())));
  const situazione = (combatte ? -1 : 0) + altro;

  const lancia = async (i: (typeof A.incantesimi)[number]) => {
    const g = A.gradiniR.find((x) => x.r === i.r)!;
    if (i.r > m.rMassimo && !confirm(`${i.nome} è sopra il tuo R massimo (${m.rMassimo}): si lancia solo tramite la determinazione (cap. 38). Lanciarlo lo stesso?`)) return;
    // si paga prima di tirare: il prezzo si paga anche se l'attivazione fallisce (cap. 39)
    let nota = "";
    if (!g.trucchetto && g.costo_riserva > 0) {
      const r = pagaCosto({ riserva, tempra, puntiVita: pv }, d, g.costo_riserva);
      await setStato({ riserva: r.riserva, tempra: r.tempra, puntiVita: r.puntiVita });
      nota = `Pagati ${g.costo_riserva}: ${r.daRiserva} di riserva${r.daTempra ? `, ${r.daTempra} di Tempra` : ""}${r.daPuntiVita ? `, ${r.daPuntiVita} punti vita` : ""}.`;
    }
    const modo = (i.modo ?? m.modoDominante) as ModoId;
    const t = await tira({ tipo: "incantesimo", n: 2, valore: m.attivazione[modo], modificatore: malusR(i.r) + situazione, etichetta: `${pg.nome}: ${i.nome} (R ${i.r})` });
    if (t) setUltimo({ id: i.id, t, nota: t.riuscito ? nota : `${nota} Attivazione fallita: il Master tira il contraccolpo (cap. 40).` });
  };

  return (
    <section className="mio-blocco">
      <h3>Incantesimi</h3>
      <p className="tenue piccolo">Riserva {riserva}/{d.riserva} · R massimo {m.rMassimo} · si paga con la riserva, poi la Tempra, poi i punti vita.</p>
      {b.campi("Schermo magico del bersaglio")}
      <div className="riga-azioni piccolo">
        <label><input type="checkbox" checked={combatte} onChange={(e) => setCombatte(e.target.checked)} /> nemico in mischia (−1)</label>
        <label className="campo in-riga">altro <input type="number" value={altro} onChange={(e) => setAltro(Number(e.target.value))} style={{ width: 64 }} title="Ferito −1/−2, concentrarsi un round +1, rituale +2…" /></label>
        {v.incantesimi.length > 6 && <input type="search" placeholder="cerca" value={cerca} onChange={(e) => setCerca(e.target.value)} style={{ flex: 1, minWidth: 90 }} />}
      </div>
      <ul className="lista-azioni">
        {noti.map((i) => {
          const g = A.gradiniR.find((x) => x.r === i.r)!;
          const modo = (i.modo ?? m.modoDominante) as ModoId;
          const val = m.attivazione[modo];
          const parte = val + malusR(i.r) + situazione;
          const mio = ultimo?.id === i.id ? ultimo : null;
          const attacco = i.tipo === "attacco";
          // il margine del danno si conta sul valore senza il malus, meno lo Schermo magico (cap. 38)
          const margineDanno = mio?.t.riuscito ? Math.max(0, val - b.schermo - mio.t.totale) : 0;
          const nDadi = g.trucchetto ? 1 : Math.max(0, ((i as { dadi_numero?: number | null }).dadi_numero ?? 0) + m.dadiExtra + v.attacco - b.difesa);
          return (
            <li key={i.id} className={i.r > m.rMassimo ? "oltre" : ""}>
              <div>
                <b>{i.nome}</b> <span className="tenue piccolo">R {i.r} · {g.trucchetto ? "gratis" : `costa ${g.costo_riserva}`} · {MODI[modo]} · parte sotto {parte}{attacco && i.dadi ? ` · ${i.dadi}` : ""}</span>
              </div>
              <div className="tenue piccolo effetto">{i.effetto}{i.gittata ? ` · ${i.gittata}` : ""}{i.durata ? ` · ${i.durata}` : ""}</div>
              <div className="riga-azioni">
                <button className="bottone sigillo piccolo" onClick={() => void lancia(i)}>Lancia</button>
                {mio?.t.riuscito && attacco && (
                  <button className="bottone piccolo" onClick={async () => {
                    await tira({ tipo: "danno", n: nDadi, modificatore: margineDanno + m.dannoExtra, etichetta: `${pg.nome}: danno ${i.nome}` });
                    setUltimo(null);
                  }}>Tira il danno: margine {margineDanno} + {nDadi}d6{m.dannoExtra ? ` + ${m.dannoExtra}` : ""}</button>
                )}
                {mio && mio.t.riuscito && attacco && val - b.schermo - mio.t.totale <= 0 && <span className="tenue piccolo">Parte, ma lo Schermo assorbe il margine.</span>}
              </div>
              {mio?.nota && <p className="avviso piccolo">{mio.nota}</p>}
            </li>
          );
        })}
        {!noti.length && <li className="tenue piccolo">{v.incantesimi.length ? "Nessun incantesimo con questo nome." : "Nessun incantesimo: si scelgono in Crescita, sulla scheda."}</li>}
      </ul>
    </section>
  );
}
