// Il tavolo come un videogioco: fila dei turni in alto, ritratto e barre in basso a sinistra,
// barra dei comandi in basso al centro (con i menu di Attacca, Magia, Posa, Oggetto, Prova), esito dei tiri
// grande al centro e diario della battaglia a destra. Le regole vengono da @eryda/regole e dai dati del manuale:
// costi in punti azione (cap. 30), tiro d'attacco e danno (cap. 30), attivazione e prezzo della magia (cap. 38-39).
import { archivio as A, derivati, distanza, EFFETTI_POSA, malusR, pagaCosto, valori, type ModoId, type Personaggio } from "@eryda/regole";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import * as T from "../nuvola/tavolo";

// ------------------------------------------------------------------ regole al tavolo
/** Punti azione dal capitolo 30 (dati/azioni.json). */
const costo = (id: string, altrimenti: number) => A.azioni.find((a) => a.id === id)?.punti_azione ?? altrimenti;
export const COSTI = {
  attacco: costo("attaccare_con_un_arma", 2),
  magia: costo("incantesimo_di_attacco", 2),
  mirare: costo("mirare_aiutare_disimpegnarsi", 1),
  muovere: costo("muoversi_fino_al_proprio_movimento", 1),
  posa: costo("cambiare_posa", 1),
  oggetto: costo("estrarre_raccogliere_usare_un_oggetto", 1),
};

/** Probabilità che 2d6 stiano sotto la soglia: 1-1 (critico) colpisce sempre se conta, 6-6 fallisce sempre. */
export function probabilita(soglia: number, critico = true) {
  let si = 0;
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) {
    if (a === 6 && b === 6) continue;
    if ((critico && a === 1 && b === 1) || a + b < soglia) si++;
  }
  return si / 36;
}
const percento = (p: number) => `${Math.round(p * 100)}%`;

/** Quel che serve di un personaggio al tavolo, calcolato una volta. */
export function usaPg(pg: Personaggio | undefined) {
  return useMemo(() => {
    if (!pg) return null;
    const v = valori(pg);
    const d = derivati(pg, A, v);
    const st = pg.stato;
    return { pg, v, d, pv: st.puntiVita ?? d.puntiVita, tempra: st.tempra ?? d.tempra, riserva: st.riserva ?? d.riserva ?? 0 };
  }, [pg]);
}
type Pronto = NonNullable<ReturnType<typeof usaPg>>;

/** Schermo e Difesa di un bersaglio che ha una scheda; posa compresa. */
function difeseDi(pg: Personaggio | undefined) {
  if (!pg) return null;
  const v = valori(pg);
  const d = derivati(pg, A, v);
  const posa = pg.stato.posaAttiva ? EFFETTI_POSA[pg.stato.posaAttiva] : undefined;
  return {
    schermo: d.schermoFisico.migliore + (posa?.schermo ?? 0),
    magico: d.schermoMagico,
    difesa: v.difesa,
    malus: pg.stato.posaAttiva === "difesa_totale" ? -3 : 0,
    posa: pg.stato.posaAttiva && pg.stato.posaAttiva !== "neutra" ? A.pose.find((p) => p.id === pg.stato.posaAttiva)?.nome : undefined,
  };
}

// ------------------------------------------------------------------ in alto: la fila dei turni
export function FilaTurni({ ordine, scontro, scelta, immagine, onScegli }: {
  ordine: T.Pedina[]; scontro: T.Scontro; scelta: string | null; immagine: (p: T.Pedina) => string | undefined; onScegli: (id: string) => void;
}) {
  const inRound = scontro.round > 0;
  const qui = ordine.findIndex((p) => p.id === scontro.turno);
  return (
    <ol className="gv-fila" aria-label="Ordine dei turni">
      {ordine.map((p, i) => {
        const img = immagine(p);
        return (
          <li key={p.id}>
            <button className={`gv-ritrattino ${p.tipo === "pg" ? "amico" : "nemico"}${scontro.turno === p.id ? " di-turno" : ""}${inRound && qui >= 0 && i < qui ? " fatto" : ""}${scelta === p.id ? " scelto" : ""}${p.visibile ? "" : " velato"}`}
              style={{ "--colore": p.colore } as React.CSSProperties} onClick={() => onScegli(p.id)}
              title={`${p.nome}${p.iniziativa != null ? ` · iniziativa ${p.iniziativa}` : ""} · ${p.punti_azione} punti azione`}>
              <span className="gv-faccia">{img ? <img src={img} alt="" /> : p.nome[0]?.toUpperCase()}</span>
              <span className="gv-nomino">{p.nome}</span>
              {inRound && p.iniziativa != null && <span className="gv-ini">{p.iniziativa}</span>}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

// ------------------------------------------------------------------ in basso a sinistra: ritratto e barre
export function Ritratto({ pronto, pedina, immagine, onApri }: { pronto: Pronto | null; pedina: T.Pedina | undefined; immagine?: string; onApri: () => void }) {
  if (!pronto && !pedina) return null;
  const nome = pronto?.pg.nome ?? pedina!.nome;
  const colore = pedina?.colore ?? "#2f5d8a";
  const pa = pedina?.punti_azione;
  const popolo = pronto && A.popoli.find((p) => p.id === pronto.pg.popolo)?.nome;
  const D = pronto?.d.determinazione;
  return (
    <section className="gv-pg" aria-label="Il tuo personaggio">
      <button className="gv-ritratto" style={{ "--colore": colore } as React.CSSProperties} onClick={onApri} title="Apri la scheda (P)">
        <span>{immagine ? <img src={immagine} alt="" /> : nome[0]?.toUpperCase()}</span>
        {pronto && <em title="Livello">{pronto.v.livello}</em>}
      </button>
      <div className="gv-pg-dati">
        <div className="gv-pg-nome"><b>{nome}</b>{popolo && <small>{popolo}</small>}</div>
        {pronto && (
          <>
            <Barra nome="PV" val={pronto.pv} max={pronto.d.puntiVita} cls="pv" />
            <Barra nome="Tempra" val={pronto.tempra} max={pronto.d.tempra} cls="tempra" />
            {pronto.d.magia && <Barra nome="Riserva" val={pronto.riserva} max={pronto.d.riserva ?? 0} cls="riserva" />}
          </>
        )}
        <div className="gv-pa">
          {pa != null && <><small>Azioni</small>{Array.from({ length: Math.max(4, pa) }, (_, i) => <i key={i} className={i < pa ? "pieno" : ""} />)}</>}
          {D && <small className="gv-dete" title={`Determinazione: ${D.impegnate} caselle impegnate su ${D.caselle}`}>✦ <span>{D.caselle <= 6 ? "▮".repeat(D.impegnate) + "▯".repeat(Math.max(0, D.caselle - D.impegnate)) : `${D.impegnate}/${D.caselle}`}</span></small>}
          {pronto?.pg.stato.posaAttiva && pronto.pg.stato.posaAttiva !== "neutra" && <small className="gv-posa-attiva">{A.pose.find((p) => p.id === pronto.pg.stato.posaAttiva)?.nome}</small>}
        </div>
      </div>
    </section>
  );
}
function Barra({ nome, val, max, cls }: { nome: string; val: number; max: number; cls: string }) {
  const q = max > 0 ? Math.max(0, Math.min(1, val / max)) : 0;
  return (
    <div className={`gv-barra ${cls}`}>
      <span className="gv-barra-nome">{nome}</span>
      <div className="gv-barra-fondo" role="meter" aria-label={nome} aria-valuenow={val} aria-valuemin={0} aria-valuemax={max}><span style={{ width: `${q * 100}%` }} /><b>{val}/{max}</b></div>
    </div>
  );
}

// ------------------------------------------------------------------ in basso al centro: i comandi
type Menu = "attacca" | "magia" | "posa" | "oggetto" | "prova";
export interface PropsComandi {
  campagna: string;
  scontro: T.Scontro | null;
  master: boolean;
  /** Chi agisce: la pedina di turno (o la tua). */
  attore: T.Pedina | undefined;
  pronto: Pronto | null;
  /** La pedina scelta sul tavolo, se non è chi agisce. */
  bersaglio: T.Pedina | undefined;
  pgBersaglio: Personaggio | undefined;
  /** Un nemico è in mischia con chi agisce: −1 all'attivazione della magia (cap. 38). */
  inMischia: boolean;
  /** Si può agire adesso? (il tuo turno, o fuori dai round) */
  attivo: boolean;
  spendi: (n: number) => Promise<boolean>;
  salva: (pg: Personaggio) => Promise<void>;
  onTiro: (t: T.Tiro) => void;
  onMuovi: () => void;
  onFine: (() => void) | null;
  onDadi: () => void;
  onErrore: (m: string) => void;
  /** Un messaggio breve sul tavolo (non un errore). */
  onAvviso: (m: string) => void;
  nascosto: boolean;
  setNascosto: (b: boolean) => void;
}

export function Comandi(p: PropsComandi) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [occupato, setOccupato] = useState(false);
  const { pronto, attore, scontro } = p;
  const inRound = !!scontro && scontro.round > 0;
  const pa = attore?.punti_azione ?? 0;
  const basta = (n: number) => !inRound || p.master || pa >= n;
  useEffect(() => {
    const giu = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]") || e.metaKey || e.ctrlKey || e.altKey) return;
      const tasti: Record<string, () => void> = {
        "1": p.onMuovi, "2": () => setMenu((m) => (m === "attacca" ? null : "attacca")), "3": () => setMenu((m) => (m === "magia" ? null : "magia")),
        "4": () => setMenu((m) => (m === "posa" ? null : "posa")), "5": () => setMenu((m) => (m === "oggetto" ? null : "oggetto")), "6": () => setMenu((m) => (m === "prova" ? null : "prova")),
      };
      if (tasti[e.key] && (p.attivo || e.key === "6")) { tasti[e.key](); e.preventDefault(); }
      else if (e.key === "Escape" && menu) { setMenu(null); e.stopImmediatePropagation(); }
    };
    addEventListener("keydown", giu, true);
    return () => removeEventListener("keydown", giu, true);
  });
  // a fine turno i menu si chiudono
  useEffect(() => { if (!p.attivo) setMenu((m) => (m === "prova" ? m : null)); }, [p.attivo]);

  const tira = async (r: T.RichiestaTiro) => {
    const t = await T.tira(p.campagna, { ...r, nascosto: p.nascosto });
    p.onTiro(t);
    return t;
  };
  /** Esegue un'azione: paga i punti azione, poi fa il resto. Un solo comando alla volta. */
  const fai = async (n: number, f: () => Promise<unknown>) => {
    if (occupato) return;
    setOccupato(true);
    try {
      if (!(await p.spendi(n))) return;
      await f();
      setMenu(null);
    } catch (e) { p.onErrore((e as Error).message); }
    finally { setOccupato(false); }
  };
  const apri = (m: Menu) => setMenu((x) => (x === m ? null : m));
  const conMagia = !!pronto?.d.magia && pronto.v.incantesimi.length > 0;

  return (
    <nav className={`gv-comandi${p.attivo ? "" : " spento"}`} aria-label="Azioni">
      {menu === "attacca" && <MenuAttacca {...p} basta={basta} fai={fai} tira={tira} occupato={occupato} />}
      {menu === "magia" && pronto && <MenuMagia {...p} pronto={pronto} basta={basta} fai={fai} tira={tira} occupato={occupato} />}
      {menu === "posa" && pronto && <MenuPosa {...p} pronto={pronto} basta={basta} fai={fai} />}
      {menu === "oggetto" && <MenuOggetto {...p} basta={basta} fai={fai} />}
      {menu === "prova" && <MenuProva {...p} tira={tira} chiudi={() => setMenu(null)} />}
      <div className="gv-barra-comandi">
        <Comando tasto="1" nome="Muovi" costo={attore && scontro ? `${attore.movimento} m` : ""} icona={<IcoPassi />} spento={!attore || !scontro || !basta(COSTI.muovere)} onClick={p.onMuovi} />
        <Comando tasto="2" nome="Attacca" costo={String(COSTI.attacco)} icona={<IcoSpada />} attivo={menu === "attacca"} spento={!attore && !pronto} onClick={() => apri("attacca")} />
        <Comando tasto="3" nome="Magia" costo={`${COSTI.magia}`} icona={<IcoStella />} attivo={menu === "magia"} spento={!conMagia} onClick={() => apri("magia")} />
        <Comando tasto="4" nome="Posa" costo={String(COSTI.posa)} icona={<IcoScudo />} attivo={menu === "posa"} spento={!pronto} onClick={() => apri("posa")} />
        <Comando tasto="5" nome="Oggetto" costo={String(COSTI.oggetto)} icona={<IcoSacca />} attivo={menu === "oggetto"} spento={!attore && !pronto} onClick={() => apri("oggetto")} />
        <Comando tasto="6" nome="Prova" costo="" icona={<IcoDadi />} attivo={menu === "prova"} sempre onClick={() => apri("prova")} />
        {p.onFine && <><span className="gv-separa" /><button className="gv-fine" onClick={p.onFine} title="Passa il turno (Spazio)"><span>Fine turno</span><small>Spazio</small></button></>}
      </div>
    </nav>
  );
}

function Comando({ tasto, nome, costo, icona, attivo, spento, sempre, onClick }: { tasto: string; nome: string; costo: string; icona: ReactNode; attivo?: boolean; spento?: boolean; sempre?: boolean; onClick: () => void }) {
  return (
    <button className={`gv-comando${attivo ? " attivo" : ""}${sempre ? " sempre" : ""}`} disabled={spento} aria-pressed={attivo} onClick={onClick} title={`${nome} (${tasto})${costo && /^\d+$/.test(costo) ? ` · ${costo} punti azione` : ""}`}>
      <kbd>{tasto}</kbd>
      {icona}
      <span className="gv-comando-nome">{nome}</span>
      {costo && <span className="gv-costo">{costo}</span>}
    </button>
  );
}

function Finestra({ titolo, children, nota }: { titolo: string; children: ReactNode; nota?: ReactNode }) {
  return (
    <div className="gv-sottomenu" role="dialog" aria-label={titolo}>
      <h4>{titolo}</h4>
      {children}
      {nota && <p className="gv-nota">{nota}</p>}
    </div>
  );
}
function Voce({ nome, costo, desc, prob, scelta, spento, onClick }: { nome: string; costo?: string; desc?: ReactNode; prob?: string; scelta?: boolean; spento?: boolean; onClick: () => void }) {
  return (
    <li>
      <button className={`gv-voce${scelta ? " scelta" : ""}`} disabled={spento} onClick={onClick}>
        <span className="gv-voce-nome">{nome}</span>
        {costo && <span className="gv-costo">{costo}</span>}
        {desc && <span className="gv-voce-desc">{desc}</span>}
        {prob && <span className="gv-voce-prob">{prob}</span>}
      </button>
    </li>
  );
}
function Passo({ nome, val, set, min = 0, titolo }: { nome: string; val: number; set: (n: number) => void; min?: number; titolo?: string }) {
  return (
    <span className="gv-passo" title={titolo}>
      {nome}
      <button onClick={() => set(Math.max(min, val - 1))} aria-label={`${nome} meno 1`}>−</button>
      <b>{val}</b>
      <button onClick={() => set(val + 1)} aria-label={`${nome} più 1`}>+</button>
    </span>
  );
}

type Fai = (n: number, f: () => Promise<unknown>) => Promise<void>;
type Tira = (r: T.RichiestaTiro) => Promise<T.Tiro>;

/** Lo Schermo dei bersagli senza scheda lo ricorda il browser, per pedina: lo dice il Master una volta. */
function useSchermoRicordato(id: string | undefined, tipo: "fisico" | "magico") {
  const chiave = id ? `eryda.schermo.${tipo}.${id}` : "";
  const [val, setVal] = useState(0);
  useEffect(() => { setVal(chiave ? Number(localStorage.getItem(chiave) ?? 0) || 0 : 0); }, [chiave]);
  return [val, (n: number) => { setVal(n); if (chiave) localStorage.setItem(chiave, String(n)); }] as const;
}

function TestaBersaglio({ bersaglio, attore, scontro }: { bersaglio: T.Pedina | undefined; attore: T.Pedina | undefined; scontro: T.Scontro | null }) {
  if (!bersaglio) return <p className="gv-avviso">Scegli il bersaglio: clicca una pedina sul tavolo o nella fila in alto.</p>;
  const metri = attore && scontro ? distanza(attore, bersaglio) * scontro.metri_casella : null;
  return <p className="gv-bersaglio-riga">Bersaglio: <b>{bersaglio.nome}</b>{metri != null && <span> · a {metri} m</span>}</p>;
}

function MenuAttacca(p: PropsComandi & { basta: (n: number) => boolean; fai: Fai; tira: Tira; occupato: boolean }) {
  const { pronto, bersaglio, pgBersaglio, scontro, attore } = p;
  const dif = useMemo(() => difeseDi(pgBersaglio), [pgBersaglio]);
  const [ricordato, setRicordato] = useSchermoRicordato(bersaglio?.id, "fisico");
  const [difesaB, setDifesaB] = useState(0);
  const [mirare, setMirare] = useState(false);
  const [valore, setValore] = useState(8);
  const [dadi, setDadi] = useState(2);
  const schermo = dif ? dif.schermo : ricordato;
  const difesa = dif ? dif.difesa : difesaB;
  const posa = pronto?.pg.stato.posaAttiva ? EFFETTI_POSA[pronto.pg.stato.posaAttiva] : undefined;
  const nomePosa = pronto?.pg.stato.posaAttiva && pronto.pg.stato.posaAttiva !== "neutra" ? A.pose.find((x) => x.id === pronto.pg.stato.posaAttiva)?.nome : undefined;
  const mod = -schermo + (mirare ? 1 : 0) + (posa?.colpire ?? 0) + (dif?.malus ?? 0);
  const prezzo = COSTI.attacco + (mirare ? COSTI.mirare : 0);
  const chi = pronto?.pg.nome ?? attore?.nome ?? "?";
  const contro = bersaglio ? ` → ${bersaglio.nome}` : "";

  const attacca = (nome: string, val: number, nDadi: number, fisso: number) => p.fai(prezzo, async () => {
    const t = await p.tira({ tipo: "attacco", n: 2, valore: val, modificatore: mod, etichetta: `${chi}${contro}: ${nome}` });
    if (t.riuscito) {
      const n = Math.max(0, nDadi + (posa?.dadi ?? 0) - difesa);
      const resto = (t.margine ?? 0) + fisso + (posa?.danno ?? 0);
      if (n === 0) p.onAvviso(`Danno ${resto}: la Difesa annulla tutti i dadi.`);
      else await p.tira({ tipo: "danno", n, modificatore: resto, perDue: t.critico, etichetta: `${chi}${contro}: danno ${nome}${t.critico ? " (critico)" : ""}` });
    }
  });

  return (
    <Finestra titolo="Attacca · scegli l'arma" nota={<>Si colpisce con 2d6 sotto il valore meno lo Schermo; 1-1 colpisce sempre, 6-6 manca sempre. Se colpisci, il danno si tira da solo. Esc per chiudere.</>}>
      <TestaBersaglio bersaglio={bersaglio} attore={attore} scontro={scontro} />
      <div className="gv-opzioni">
        {dif ? <span className="tenue">Schermo {schermo} · Difesa {difesa}{dif.posa ? ` · in ${dif.posa}` : ""}{dif.malus ? ` · ${dif.malus} a colpire` : ""}</span>
          : bersaglio && <>
            <Passo nome="Schermo" val={ricordato} set={setRicordato} titolo="Lo Schermo del bersaglio: chiedilo al Master, poi resta ricordato" />
            <Passo nome="Difesa" val={difesaB} set={setDifesaB} titolo="Dadi di danno in meno" />
          </>}
        <label title={`+1 a colpire, ${COSTI.mirare} punto azione in più`}><input type="checkbox" checked={mirare} onChange={(e) => setMirare(e.target.checked)} /> Mirare (+1)</label>
        {nomePosa && <span className="tenue">Posa {nomePosa}{posa?.colpire ? ` (${posa.colpire > 0 ? "+" : ""}${posa.colpire})` : ""}</span>}
      </div>
      <ul className="gv-voci">
        {pronto?.d.armi.map((w, i) => {
          const soglia = w.valore + mod;
          return <Voce key={i} nome={w.nome} costo={`${prezzo} PA`} scelta={i === 0}
            desc={`valore ${w.valore} · serve meno di ${soglia} · ${w.dadi}d6${w.danno ? ` +${w.danno}` : ""} danni`}
            prob={bersaglio ? `${percento(probabilita(soglia))}` : undefined}
            spento={!p.attivo || p.occupato || !p.basta(prezzo) || posa?.nota?.includes("non puoi attaccare")}
            onClick={() => void attacca(w.nome, w.valore, w.dadi, w.danno)} />;
        })}
        {pronto && !pronto.d.armi.length && <li className="tenue gv-vuoto">Nessuna arma nella scheda: aggiungila in Equipaggiamento.</li>}
        {!pronto && (
          <li className="gv-generico">
            <Passo nome="Valore" val={valore} set={setValore} />
            <Passo nome="Dadi" val={dadi} set={setDadi} min={1} />
            <button className="bottone sigillo piccolo" disabled={!p.attivo || p.occupato || !p.basta(prezzo)} onClick={() => void attacca("attacco", valore, dadi, 0)}>
              Attacca · {bersaglio ? percento(probabilita(valore + mod)) : `sotto ${valore + mod}`}
            </button>
          </li>
        )}
      </ul>
    </Finestra>
  );
}

function MenuMagia(p: PropsComandi & { pronto: Pronto; basta: (n: number) => boolean; fai: Fai; tira: Tira; occupato: boolean }) {
  const { pronto, bersaglio, pgBersaglio, scontro, attore } = p;
  const m = pronto.d.magia!;
  const dif = useMemo(() => difeseDi(pgBersaglio), [pgBersaglio]);
  const [ricordato, setRicordato] = useSchermoRicordato(bersaglio?.id, "magico");
  const [difesaB, setDifesaB] = useState(0);
  const [altro, setAltro] = useState(0);
  const situazione = (p.inMischia ? -1 : 0) + altro;
  const noti = A.incantesimi.filter((i) => pronto.v.incantesimi.includes(i.id));
  const contro = bersaglio ? ` → ${bersaglio.nome}` : "";

  const lancia = (i: (typeof A.incantesimi)[number]) => p.fai(COSTI.magia, async () => {
    const g = A.gradiniR.find((x) => x.r === i.r)!;
    // si paga prima di tirare: il prezzo si paga anche se l'attivazione fallisce (cap. 39)
    if (!g.trucchetto && g.costo_riserva > 0) {
      const r = pagaCosto({ riserva: pronto.riserva, tempra: pronto.tempra, puntiVita: pronto.pv }, pronto.d, g.costo_riserva);
      await p.salva({ ...pronto.pg, stato: { ...pronto.pg.stato, riserva: r.riserva, tempra: r.tempra, puntiVita: r.puntiVita } });
    }
    const modo = (i.modo ?? m.modoDominante) as ModoId;
    const val = m.attivazione[modo];
    const t = await p.tira({ tipo: "incantesimo", n: 2, valore: val, modificatore: malusR(i.r) + situazione, etichetta: `${pronto.pg.nome}${contro}: ${i.nome}` });
    if (t.riuscito && i.tipo === "attacco") {
      const schermo = dif ? dif.magico[modo] : ricordato;
      const difesa = dif ? dif.difesa : difesaB;
      // il margine del danno si conta sul valore senza il malus, meno lo Schermo magico (cap. 38)
      const margine = Math.max(0, val - schermo - t.totale);
      const n = g.trucchetto ? 1 : Math.max(1, ((i as { dadi_numero?: number | null }).dadi_numero ?? 0) + m.dadiExtra + pronto.v.attacco - difesa);
      await p.tira({ tipo: "danno", n, modificatore: margine + m.dannoExtra, etichetta: `${pronto.pg.nome}${contro}: danno ${i.nome}` });
    }
    if (!t.riuscito) p.onAvviso(`${i.nome} non parte: il Master tira il contraccolpo (cap. 40).`);
  });

  return (
    <Finestra titolo="Magia · scegli l'incantesimo" nota={<>Riserva {pronto.riserva}/{pronto.d.riserva} · si paga con la riserva, poi la Tempra, poi i punti vita, anche se non parte.{p.inMischia && " Nemico in mischia: −1."}</>}>
      <TestaBersaglio bersaglio={bersaglio} attore={attore} scontro={scontro} />
      <div className="gv-opzioni">
        {dif ? <span className="tenue">Schermo magico {dif.magico.azione}/{dif.magico.resistenza}/{dif.magico.percezione} · Difesa {dif.difesa}</span>
          : bersaglio && <>
            <Passo nome="Schermo magico" val={ricordato} set={setRicordato} titolo="Chiedilo al Master, poi resta ricordato" />
            <Passo nome="Difesa" val={difesaB} set={setDifesaB} />
          </>}
        <Passo nome="Altro" val={altro} set={setAltro} min={-6} titolo="Ferito −1/−2, concentrarsi un round +1, rituale +2…" />
      </div>
      <ul className="gv-voci scorre">
        {noti.map((i, k) => {
          const g = A.gradiniR.find((x) => x.r === i.r)!;
          const modo = (i.modo ?? m.modoDominante) as ModoId;
          const soglia = m.attivazione[modo] + malusR(i.r) + situazione;
          const oltre = i.r > m.rMassimo;
          return <Voce key={i.id} nome={i.nome} costo={`${COSTI.magia} PA`} scelta={k === 0}
            desc={<>R {i.r} · {g.trucchetto ? "gratis" : `costa ${g.costo_riserva}`} · {i.effetto}{oltre && " · sopra il tuo R massimo: solo con la determinazione"}</>}
            prob={`parte ${percento(probabilita(soglia, false))}`}
            spento={oltre || !p.attivo || p.occupato || !p.basta(COSTI.magia)} onClick={() => void lancia(i)} />;
        })}
      </ul>
    </Finestra>
  );
}

function MenuPosa(p: PropsComandi & { pronto: Pronto; basta: (n: number) => boolean; fai: Fai }) {
  const { pronto } = p;
  const attiva = pronto.pg.stato.posaAttiva ?? "neutra";
  const mie = ["neutra", ...pronto.v.pose.filter((x) => x !== "neutra")].map((id) => A.pose.find((x) => x.id === id)).filter((x): x is (typeof A.pose)[number] => !!x);
  return (
    <Finestra titolo="Posa · resta finché non la cambi" nota={<>Una posa alla volta; cambiarla costa {COSTI.posa} punto azione. Avanzate: 1 Tempra a round; mortali: 1 punto vita.</>}>
      <ul className="gv-voci scorre">
        {mie.map((x) => (
          <Voce key={x.id} nome={x.nome} costo={x.id === attiva ? "attiva" : `${COSTI.posa} PA`} scelta={x.id === attiva}
            desc={x.id === "neutra" ? "nessun effetto" : <>{x.effetto}{x.prezzo && x.prezzo !== "nessuno" ? <> · <i>prezzo: {x.prezzo}</i></> : null}</>}
            spento={x.id === attiva || !p.attivo || !p.basta(COSTI.posa)}
            onClick={() => void p.fai(COSTI.posa, () => p.salva({ ...pronto.pg, stato: { ...pronto.pg.stato, posaAttiva: x.id } }))} />
        ))}
        {mie.length === 1 && <li className="tenue gv-vuoto">Nessuna posa ancora: la posa base si sceglie in Crescita.</li>}
      </ul>
    </Finestra>
  );
}

function MenuOggetto(p: PropsComandi & { basta: (n: number) => boolean; fai: Fai }) {
  const ogg = p.pronto?.pg.equipaggiamento.oggetti ?? [];
  const usa = (nome: string, scala: boolean) => p.fai(COSTI.oggetto, async () => {
    if (scala && p.pronto) {
      const pg = p.pronto.pg;
      const oggetti = pg.equipaggiamento.oggetti.map((o) => (o.nome === nome ? { ...o, quantita: Math.max(0, o.quantita - 1) } : o)).filter((o) => o.quantita > 0);
      await p.salva({ ...pg, equipaggiamento: { ...pg.equipaggiamento, oggetti } });
    }
    p.onAvviso(`${p.pronto?.pg.nome ?? p.attore?.nome} ${nome}.`);
  });
  return (
    <Finestra titolo="Oggetto · estrai, raccogli o usa" nota="L'effetto lo racconti tu e lo decide il Master. Usare un oggetto consumabile ne toglie uno dalla scheda.">
      <ul className="gv-voci scorre">
        <Voce nome="Estrai o cambia arma" costo={`${COSTI.oggetto} PA`} spento={!p.attivo || !p.basta(COSTI.oggetto)} onClick={() => void usa("estrae l'arma", false)} />
        <Voce nome="Raccogli qualcosa" costo={`${COSTI.oggetto} PA`} spento={!p.attivo || !p.basta(COSTI.oggetto)} onClick={() => void usa("raccoglie qualcosa", false)} />
        {ogg.map((o) => <Voce key={o.nome} nome={`Usa: ${o.nome}`} costo={`${COSTI.oggetto} PA`} desc={`ne hai ${o.quantita}`} spento={!p.attivo || !p.basta(COSTI.oggetto)} onClick={() => void usa(`usa ${o.nome}`, true)} />)}
      </ul>
    </Finestra>
  );
}

function MenuProva(p: PropsComandi & { tira: Tira; chiudi: () => void }) {
  const chi = p.pronto?.pg.nome ?? p.attore?.nome ?? "";
  const tiraLibero = (n: number) => p.tira({ tipo: "libero", n, etichetta: chi }).then(p.chiudi).catch((e) => p.onErrore((e as Error).message));
  return (
    <Finestra titolo="Prova · tira i dadi" nota="Le prove di abilità, con valore e difficoltà, sono nel pannello dei dadi (tasto D).">
      <div className="gv-tiri-rapidi">
        <button className="bottone piccolo" onClick={() => void tiraLibero(1)}>1d6</button>
        <button className="bottone piccolo" onClick={() => void tiraLibero(2)}>2d6</button>
        <button className="bottone piccolo" onClick={() => void tiraLibero(3)}>3d6</button>
        <button className="bottone sigillo piccolo" onClick={() => { p.onDadi(); p.chiudi(); }}>Prova di abilità…</button>
        <label title={p.master ? "Lo vedi solo tu" : "Lo vede solo il Master"}><input type="checkbox" checked={p.nascosto} onChange={(e) => p.setNascosto(e.target.checked)} /> {p.master ? "nascosti" : "solo al Master"}</label>
      </div>
    </Finestra>
  );
}

// ------------------------------------------------------------------ al centro: l'esito del tiro, grande
export function Esito({ avvisi }: { avvisi: T.Tiro[] }) {
  const a = avvisi[0];
  if (!a) return null;
  // un danno che segue il suo attacco si mostra insieme all'attacco
  const prima = avvisi[1];
  const coppia = a.tipo === "danno" && prima && (prima.tipo === "attacco" || prima.tipo === "incantesimo") && prima.autore_id === a.autore_id && prima.riuscito ? prima : null;
  const base = coppia ?? a;
  const danno = a.tipo === "danno" ? a : null;
  const titolo = titoloTiro(base);
  const brutto = base.riuscito === false;
  return (
    <div className={`gv-esito${brutto ? " male" : ""}`} key={a.id} aria-live="polite">
      <div className="gv-esito-chi">{base.etichetta.includes(":") ? base.etichetta.replace(":", " ·") : [base.autore, base.etichetta].filter(Boolean).join(" · ")}{base.nascosto && " · nascosto"}</div>
      <div className="gv-dadi">{base.dadi.map((d, i) => <span key={i} className={`gv-dado${base.tenuti.includes(d) || base.tipo !== "test" ? "" : " scartato"}`} style={{ animationDelay: `${i * 80}ms` }}>{d}</span>)}</div>
      {titolo && <div className="gv-esito-titolo">{titolo}</div>}
      {danno && <div className="gv-esito-danno">{danno.totale} <small>danni</small></div>}
      <div className="gv-esito-conti">{contiTiro(base)}{danno && ` · danno ${danno.dadi.join("+")}${danno.per_due ? " ×2" : ""}${danno.modificatore ? ` + ${danno.modificatore}` : ""}`}</div>
    </div>
  );
}
function titoloTiro(t: T.Tiro) {
  const sei = t.tenuti[0] === 6 && t.tenuti[1] === 6;
  if (t.tipo === "attacco") return t.critico ? "Critico!" : sei ? "Mancato" : t.riuscito ? "Colpito!" : "Mancato";
  if (t.tipo === "incantesimo") return t.riuscito ? "Parte!" : "Non parte";
  if (t.tipo === "test") return t.critico ? "Critico!" : t.riuscito ? "Riuscito" : "Fallito";
  if (t.tipo === "iniziativa") return `Iniziativa ${t.totale}`;
  if (t.tipo === "danno") return "";
  return `${t.totale}`;
}
function contiTiro(t: T.Tiro) {
  const soglia = t.valore !== null ? t.valore + t.modificatore : null;
  if ((t.tipo === "attacco" || t.tipo === "test" || t.tipo === "incantesimo") && soglia !== null)
    return `${t.tenuti.join("+")} = ${t.totale}, serviva meno di ${soglia}${t.riuscito && t.margine != null && t.tipo !== "incantesimo" ? ` · margine ${t.margine}` : ""}`;
  return `${t.dadi.join("+")}${t.modificatore ? ` ${t.modificatore > 0 ? "+" : "−"} ${Math.abs(t.modificatore)}` : ""} = ${t.totale}`;
}

// ------------------------------------------------------------------ a destra: il diario
export function Diario({ tiri, aperto, onAlterna }: { tiri: T.Tiro[]; aperto: boolean; onAlterna: () => void }) {
  return (
    <aside className={`gv-diario${aperto ? "" : " chiuso"}`} aria-label="Diario della battaglia">
      <button className="gv-diario-testa" onClick={onAlterna} aria-expanded={aperto}>Diario <span>{aperto ? "▾" : "▸"}</span></button>
      {aperto && (
        <ol>
          {tiri.slice(0, 8).map((t, i) => <li key={t.id} className={i === 0 ? "nuovo" : ""}>{fraseTiro(t)}</li>)}
          {!tiri.length && <li className="tenue">Ancora nessun tiro.</li>}
        </ol>
      )}
    </aside>
  );
}
function fraseTiro(t: T.Tiro) {
  const cosa = t.etichetta ? t.etichetta.replace(/^[^:]*:\s*/, "") : "";
  const chi = <b>{t.etichetta?.includes(":") ? t.etichetta.split(":")[0] : t.autore}</b>;
  const velo = t.nascosto ? <span className="velo-etichetta">nascosto</span> : null;
  if (t.tipo === "danno") return <>{chi} {cosa ? <i>{cosa}</i> : "danno"}: <em className="danno">{t.totale} danni</em> {velo}</>;
  if (t.tipo === "attacco") return <>{chi} {cosa && <i>{cosa}</i>}: <em className={t.riuscito ? "bene" : "male"}>{titoloTiro(t).replace("!", "")}</em> {velo}</>;
  if (t.tipo === "incantesimo") return <>{chi} lancia {cosa && <i>{cosa}</i>}: <em className={t.riuscito ? "bene" : "male"}>{t.riuscito ? "parte" : "non parte"}</em> {velo}</>;
  if (t.tipo === "test") return <>{chi} {cosa && <i>{cosa}</i>}: <em className={t.riuscito ? "bene" : "male"}>{titoloTiro(t).toLowerCase()}</em> {velo}</>;
  if (t.tipo === "iniziativa") return <>{chi} iniziativa {t.totale} {velo}</>;
  return <>{chi} {cosa && <i>{cosa}</i>} tira {t.dadi.length}d6: {t.totale} {velo}</>;
}

// ------------------------------------------------------------------ icone
const Svg = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>;
const IcoSpada = () => <Svg><path d="M21 3 9.5 14.5M21 3h-5M21 3v5M6 13l5 5M4 19l2-2M3.5 16.5l4 4" /></Svg>;
const IcoStella = () => <Svg><path d="M12 2l2.2 6.6L21 9l-5.4 4.2L17.5 21 12 16.9 6.5 21l1.9-7.8L3 9l6.8-.4z" /><circle cx="12" cy="12" r="1.6" fill="currentColor" /></Svg>;
const IcoScudo = () => <Svg><path d="M12 2l8 3v6c0 5-3.4 9-8 11-4.6-2-8-6-8-11V5z" /><path d="M12 6v12M8 10h8" /></Svg>;
const IcoPassi = () => <Svg><path d="M7 4c1.7 0 3 2 3 4.5S8.7 13 7 13s-2.5-2-2.5-4.5S5.3 4 7 4zM5 15h4l-.5 3a2 2 0 0 1-3 0zM17 8c1.7 0 2.5 2 2.5 4.5S18.7 17 17 17s-3-2-3-4.5S15.3 8 17 8zM15 19h4l-.5 2.5a2 2 0 0 1-3 0z" /></Svg>;
const IcoSacca = () => <Svg><path d="M9 4h6l-1 3h-4zM10 7c-4 2-6 6-5 10 .5 2.5 2.5 4 7 4s6.5-1.5 7-4c1-4-1-8-5-10" /><path d="M9 13h6" /></Svg>;
const IcoDadi = () => <Svg><rect x="3" y="3" width="12" height="12" rx="2.5" /><path d="M9 21h9a3 3 0 0 0 3-3V9" /><circle cx="6.5" cy="6.5" r=".9" fill="currentColor" /><circle cx="11.5" cy="11.5" r=".9" fill="currentColor" /><circle cx="9" cy="9" r=".9" fill="currentColor" /></Svg>;
