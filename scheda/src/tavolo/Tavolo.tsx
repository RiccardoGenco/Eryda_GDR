// Il tavolo di gioco della campagna: dadi condivisi a sinistra, griglia di combattimento in finto 3D al centro.
// Tutto passa dal database (supabase/tavolo.sql): i dadi li tira lui, e le sue regole decidono chi vede cosa.
import { archivio, derivati, ordineTurni, passi, distanza, raggiungibili, type Casella, type Personaggio } from "@eryda/regole";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { magazzinoCampagna, type PersonaggioOnline } from "../nuvola/magazzino";
import { campagne, membri, type Campagna } from "../nuvola/sessione";
import * as T from "../nuvola/tavolo";
import { MAPPE, STILI } from "./mappe";
import { MioPersonaggio } from "./MioPersonaggio";
import { creaScena, type EventiScena, type Scena } from "./scena";
import "./tavolo.css";

type Membro = { utente_id: string; ruolo: string; nome: string };
interface Info extends Campagna { membri: Membro[] }

/** Pagina #/c/<campagna>/tavolo: carica campagna, membri e personaggi, poi monta il tavolo. */
export function VistaTavolo({ id, utente }: { id: string; utente: string }) {
  const [info, setInfo] = useState<Info | null | undefined>(undefined);
  const [pgs, setPgs] = useState<PersonaggioOnline[]>([]);
  useEffect(() => {
    Promise.all([campagne(), membri(id)])
      .then(([cs, ms]) => { const c = cs.find((x) => x.id === id); setInfo(c ? { ...c, membri: ms } : null); })
      .catch(() => setInfo(null));
    magazzinoCampagna(id).elenco().then((l) => setPgs(l as PersonaggioOnline[])).catch(() => setPgs([]));
  }, [id]);
  if (info === undefined) return <div className="pagina"><p className="tenue">Un momento…</p></div>;
  if (info === null) return <div className="pagina"><h1>Campagna non trovata</h1><p>Non fai parte di questa campagna. <a href="#">Torna alle campagne</a></p></div>;
  const salvaPg = async (pg: Personaggio) => {
    const vecchio = pgs.find((p) => p.id === pg.id);
    const nuovo = { ...pg, proprietario: vecchio?.proprietario } as PersonaggioOnline;
    setPgs((l) => l.map((p) => (p.id === pg.id ? nuovo : p)));
    try { await magazzinoCampagna(id).salva(nuovo); }
    catch (e) { if (vecchio) setPgs((l) => l.map((p) => (p.id === pg.id ? vecchio : p))); throw e; }
  };
  return <Tavolo info={info} utente={utente} pgs={pgs} salvaPg={salvaPg} />;
}

function Tavolo({ info, utente, pgs, salvaPg }: { info: Info; utente: string; pgs: PersonaggioOnline[]; salvaPg: (pg: Personaggio) => Promise<void> }) {
  const master = info.ruolo === "master";
  const [lato, setLato] = useState<"dadi" | "pg">(master ? "dadi" : "pg");
  const [inRound, setInRound] = useState(false);
  const [nuovoTiro, setNuovoTiro] = useState<T.Tiro | null>(null);
  return (
    <div className="tavolo-pagina">
      <header className="tavolo-testa">
        <a href={`#/c/${info.id}`}>← {info.nome}</a>
        <span className="marchio">ERYDA · il tavolo</span>
        <span className={`ruolo-etichetta ${info.ruolo}`}>{master ? "Master" : "Giocatore"}</span>
      </header>
      <div className="tavolo">
        <aside className="riquadro lato">
          <div className="lato-schede" role="tablist">
            <button role="tab" aria-selected={lato === "pg"} className={lato === "pg" ? "attiva" : ""} onClick={() => setLato("pg")}>{master ? "Personaggi" : "Il mio personaggio"}</button>
            <button role="tab" aria-selected={lato === "dadi"} className={lato === "dadi" ? "attiva" : ""} onClick={() => setLato("dadi")}>I dadi</button>
          </div>
          <div hidden={lato !== "pg"}>
            <MioPersonaggio campagna={info.id} pgs={pgs} utente={utente} master={master} inRound={inRound} salva={salvaPg} onTiro={setNuovoTiro} />
            {nuovoTiro && <ol className="registro-tiri ultimo"><RigaTiro t={nuovoTiro} nuovo puoiRivelare={false} onErrore={() => {}} /></ol>}
          </div>
          <div hidden={lato !== "dadi"} className="lato-dadi">
            <Dadi campagna={info.id} master={master} utente={utente} nuovo={nuovoTiro} />
          </div>
        </aside>
        <Griglia info={info} utente={utente} pgs={pgs} onRound={setInRound} />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ dadi
const DIFFICOLTA: [string, number][] = [["Molto facile", 4], ["Facile", 2], ["Agevole", 1], ["Normale", 0], ["Arduo", -1], ["Difficile", -2], ["Molto difficile", -4]];

function Dadi({ campagna, master, utente, nuovo }: { campagna: string; master: boolean; utente: string; nuovo: T.Tiro | null }) {
  const [lista, setLista] = useState<T.Tiro[]>([]);
  const [errore, setErrore] = useState("");
  const [tipo, setTipo] = useState<T.TipoTiro>("test");
  const [extra, setExtra] = useState(0);
  const [n, setN] = useState(2);
  const [valore, setValore] = useState(9);
  const [mod, setMod] = useState(0);
  const [etichetta, setEtichetta] = useState("");
  const [nascosto, setNascosto] = useState(false);
  const [invio, setInvio] = useState(false);

  const leggi = useCallback(() => T.tiri(campagna).then((l) => { setLista(l); setErrore(""); }).catch((e) => setErrore((e as Error).message)), [campagna]);
  useEffect(() => { void leggi(); return T.ascoltaTiri(campagna, () => void leggi()); }, [campagna, leggi]);
  useEffect(() => { if (nuovo) setLista((l) => [nuovo, ...l.filter((x) => x.id !== nuovo.id)]); }, [nuovo]);

  const tira = async (t: Parameters<typeof T.tira>[1]) => {
    setInvio(true);
    try { const r = await T.tira(campagna, t); setLista((l) => [r, ...l.filter((x) => x.id !== r.id)]); setErrore(""); }
    catch (e) { setErrore((e as Error).message); }
    finally { setInvio(false); }
  };
  const conValore = tipo === "test" || tipo === "attacco" || tipo === "incantesimo";
  const dadi = conValore ? 2 + extra : tipo === "iniziativa" ? 1 : n;

  return (
    <div className="dadi">
      <div className="dadi-tipo segmento" role="group" aria-label="Tipo di tiro">
        {([["test", "Test"], ["attacco", "Attacco"], ["incantesimo", "Incantesimo"], ["danno", "Danno"], ["libero", "Libero"], ["iniziativa", "Iniziativa"]] as const).map(([k, nome]) => (
          <button key={k} className="bottone piccolo" aria-pressed={tipo === k} onClick={() => setTipo(k)}>{nome}</button>
        ))}
      </div>
      <div className="dadi-campi">
        {conValore && <label className="campo">Valore<input type="number" value={valore} onChange={(e) => setValore(Number(e.target.value))} /></label>}
        {tipo === "test" && (
          <label className="campo">Difficoltà
            <select value={mod} onChange={(e) => setMod(Number(e.target.value))}>
              {DIFFICOLTA.map(([nome, m]) => <option key={nome} value={m}>{nome} ({m >= 0 ? `+${m}` : `−${-m}`})</option>)}
            </select>
          </label>
        )}
        {(tipo === "attacco" || tipo === "incantesimo") && <label className="campo">Modificatore<input type="number" value={mod} onChange={(e) => setMod(Number(e.target.value))} title="Già sottratto lo Schermo del bersaglio? Altrimenti mettilo qui, negativo." /></label>}
        {conValore && <label className="campo">Dadi in più<input type="number" min={0} max={6} value={extra} onChange={(e) => setExtra(Math.max(0, Number(e.target.value)))} title="Si tirano più dadi e si tengono i due più bassi (cap. 27)" /></label>}
        {(tipo === "danno" || tipo === "libero") && <label className="campo">Dadi<input type="number" min={1} max={20} value={n} onChange={(e) => setN(Math.max(1, Math.min(20, Number(e.target.value))))} /></label>}
        {(tipo === "danno" || tipo === "libero" || tipo === "iniziativa") && (
          <label className="campo">{tipo === "iniziativa" ? "Agilità" : "Da aggiungere"}<input type="number" value={mod} onChange={(e) => setMod(Number(e.target.value))} /></label>
        )}
        <label className="campo largo">Per cosa<input type="text" maxLength={80} placeholder="Atletica, spada contro il lupo…" value={etichetta} onChange={(e) => setEtichetta(e.target.value)} /></label>
      </div>
      <label className="piccolo nascondi"><input type="checkbox" checked={nascosto} onChange={(e) => setNascosto(e.target.checked)} /> {master ? "Tiro nascosto (lo vedi solo tu)" : "Solo al Master"}</label>
      <div className="riga-azioni">
        <button className="bottone sigillo" disabled={invio} onClick={() => void tira({ tipo, n: dadi, valore: conValore ? valore : null, modificatore: mod, etichetta, nascosto })}>
          Tira {dadi}d6
        </button>
        <button className="bottone piccolo" disabled={invio} onClick={() => void tira({ tipo: "libero", n: 1, nascosto })}>1d6</button>
        <button className="bottone piccolo" disabled={invio} onClick={() => void tira({ tipo: "libero", n: 2, nascosto })}>2d6</button>
      </div>
      {errore && <p className="errore piccolo">{errore}</p>}
      <ol className="registro-tiri" aria-live="polite">
        {lista.map((t, i) => <RigaTiro key={t.id} t={t} nuovo={i === 0} puoiRivelare={t.nascosto && (master || t.autore_id === utente)} onErrore={setErrore} />)}
        {!lista.length && !errore && <li className="tenue piccolo">Ancora nessun tiro in questa campagna.</li>}
      </ol>
      {master && lista.length > 0 && <button className="link piccolo" onClick={() => confirm("Cancellare tutti i tiri della campagna?") && void T.pulisciTiri(campagna).then(leggi)}>Cancella il registro</button>}
    </div>
  );
}

function RigaTiro({ t, nuovo, puoiRivelare, onErrore }: { t: T.Tiro; nuovo: boolean; puoiRivelare: boolean; onErrore: (m: string) => void }) {
  // i dadi tenuti (i due più bassi nei test) restano accesi, gli altri si spengono
  const resto = [...t.tenuti];
  const facce = t.dadi.map((d) => { const k = resto.indexOf(d); if (k >= 0) { resto.splice(k, 1); return { d, tenuto: true }; } return { d, tenuto: false }; });
  const soglia = t.valore !== null ? t.valore + t.modificatore : null;
  let esito = "";
  if (t.tipo === "incantesimo") {
    if (t.tenuti[0] === 6 && t.tenuti[1] === 6) esito = "6-6: non parte";
    else if (soglia !== null) esito = `${t.totale} contro ${soglia}: ${t.riuscito ? "parte" : "non parte, contraccolpo"}`;
    else esito = `${t.totale}`;
  } else if (t.tipo === "test" || t.tipo === "attacco") {
    if (t.critico) esito = "Critico! Colpisce sempre, i dadi di danno valgono il doppio";
    else if (t.tipo === "attacco" && t.tenuti[0] === 6 && t.tenuti[1] === 6) esito = "6-6: fallisce sempre";
    else if (soglia !== null) esito = `${t.totale} contro ${soglia}: ${t.riuscito ? `riesce, margine ${t.margine}` : "fallisce"}`;
    else esito = `${t.totale}`;
    if (t.doppio && t.tipo === "test") esito += " · doppio";
  } else if (t.tipo === "iniziativa") esito = `iniziativa ${t.totale}`;
  else esito = t.per_due ? `totale ${t.totale} (dadi × 2, critico)` : `totale ${t.totale}`;
  const ora = new Date(t.creato).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
  return (
    <li className={`tiro${nuovo ? " nuovo" : ""}${t.nascosto ? " velato" : ""}${t.riuscito === true ? " riuscito" : t.riuscito === false ? " fallito" : ""}`}>
      <div className="tiro-chi piccolo">
        <b>{t.autore || "?"}</b>{t.etichetta && <> · {t.etichetta}</>} <span className="tenue">{ora}</span>
        {t.nascosto && <span className="velo-etichetta">nascosto</span>}
      </div>
      <div className="tiro-facce">
        {facce.map((f, i) => <span key={i} className={`dado${f.tenuto ? "" : " scartato"}`} style={{ animationDelay: `${i * 60}ms` }}>{f.d}</span>)}
        {t.modificatore !== 0 && (t.tipo === "danno" || t.tipo === "libero" || t.tipo === "iniziativa") && <span className="tenue">{t.modificatore > 0 ? `+${t.modificatore}` : `−${-t.modificatore}`}</span>}
      </div>
      <div className="tiro-esito-riga">{esito}</div>
      {puoiRivelare && <button className="link piccolo" onClick={() => void T.rivela(t.id).catch((e) => onErrore((e as Error).message))}>Mostra a tutti</button>}
    </li>
  );
}

// ------------------------------------------------------------------ griglia
const COLORI = ["#8c1d22", "#2f5d8a", "#3d7a4a", "#8a6a2f", "#6b3d8a", "#2f7a7a", "#a4a09a", "#c0444a"];

function Griglia({ info, utente, pgs, onRound }: { info: Info; utente: string; pgs: PersonaggioOnline[]; onRound: (inRound: boolean) => void }) {
  const master = info.ruolo === "master";
  const [scontro, setScontro] = useState<T.Scontro | null | undefined>(undefined);
  const [lista, setLista] = useState<T.Pedina[]>([]);
  const [minis, setMinis] = useState<T.Miniatura[]>([]);
  const [url, setUrl] = useState<Map<string, string>>(new Map());
  const [sfondo, setSfondo] = useState<string | null>(null);
  const [scelta, setScelta] = useState<string | null>(null);
  const [pennello, setPennello] = useState<"copri" | "scopri" | null>(null);
  const [righello, setRighello] = useState(false);
  const [errore, setErrore] = useState("");
  const [senza3d, setSenza3d] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null);
  const scena = useRef<Scena | null>(null);
  const salvaCoperte = useRef<number>(0);

  const sbaglio = (e: unknown) => setErrore((e as Error).message);
  const leggi = useCallback(async () => {
    try {
      const s = await T.scontroAttivo(info.id);
      setScontro((prima) => (prima && s && prima.id === s.id && salvaCoperte.current ? { ...s, coperte: prima.coperte } : s));
      setLista(s ? await T.pedine(s.id) : []);
      setMinis(await T.miniature(info.id));
      setErrore("");
    } catch (e) { sbaglio(e); setScontro((x) => x ?? null); }
  }, [info.id]);
  useEffect(() => { void leggi(); return T.ascoltaScontri(info.id, () => void leggi()); }, [info.id, leggi]);

  // indirizzi locali delle miniature e dello sfondo (archivi privati)
  useEffect(() => {
    let vivo = true;
    void Promise.all(minis.map(async (m) => [m.id, await T.immagine("miniature", m.percorso)] as const)).then((coppie) => {
      if (vivo) setUrl(new Map(coppie.filter((c): c is readonly [string, string] => !!c[1])));
    });
    return () => { vivo = false; };
  }, [minis]);
  const chiaveSfondo = scontro?.sfondo && (master || scontro.sfondo_visibile) ? `${scontro.sfondo}` : null;
  const [versioneSfondo, setVersioneSfondo] = useState(0);
  useEffect(() => {
    if (!chiaveSfondo) { setSfondo(null); return; }
    let vivo = true;
    void T.immagine("scontri", chiaveSfondo, String(versioneSfondo)).then((u) => vivo && setSfondo(u));
    return () => { vivo = false; };
  }, [chiaveSfondo, versioneSfondo]);

  useEffect(() => onRound(!!scontro && scontro.round > 0), [scontro, onRound]);
  const pedina = (id: string | null) => lista.find((p) => p.id === id);
  const sel = pedina(scelta);
  const mia = (p: T.Pedina) => p.giocatore_id === utente;
  const puoiMuovere = (p: T.Pedina) => !!scontro && (master || (mia(p) && (scontro.round === 0 || scontro.turno === p.id)));
  const raggio: Casella[] = useMemo(() => {
    if (!sel || !scontro || sel.tipo === "oggetto" || !puoiMuovere(sel)) return [];
    return raggiungibili(sel, passi(sel.movimento, scontro.metri_casella), scontro.colonne, scontro.righe);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, scontro]);

  const sposta = (id: string, c: Casella) => {
    const p = pedina(id);
    if (!p || !scontro || !puoiMuovere(p)) return false;
    if (!master && scontro.round > 0 && distanza(p, c) > passi(p.movimento, scontro.metri_casella)) { setErrore("Troppo lontano per un movimento."); return false; }
    setLista((l) => l.map((x) => (x.id === id ? { ...x, x: c.x, y: c.y } : x)));
    T.cambiaPedina(id, { x: c.x, y: c.y }).catch((e) => { sbaglio(e); void leggi(); });
    return true;
  };
  const dipingi = (c: Casella) => {
    if (!scontro || !pennello) return;
    const k = `${c.x}_${c.y}`;
    const s = new Set(scontro.coperte);
    if (pennello === "copri") s.add(k); else s.delete(k);
    const coperte = [...s];
    setScontro({ ...scontro, coperte });
    clearTimeout(salvaCoperte.current);
    salvaCoperte.current = window.setTimeout(() => { salvaCoperte.current = 0; T.cambiaScontro(scontro.id, { coperte }).catch(sbaglio); }, 350);
  };

  const eventi = useRef<EventiScena | null>(null);
  eventi.current = {
    casella: (c, trascinando) => {
      if (pennello) return dipingi(c);
      if (trascinando) return;
      if (sel && puoiMuovere(sel) && sel.tipo !== "oggetto") { sposta(sel.id, c); return; }
      setScelta(null);
    },
    pedina: (id) => setScelta((s) => (s === id ? null : id)),
    sposta: (id, c) => { setScelta(id); return sposta(id, c); },
    puoiMuovere: (id) => { const p = pedina(id); return !!p && puoiMuovere(p); },
  };

  useEffect(() => {
    if (!cv.current || !scontro) return;
    const s = creaScena(cv.current, {
      casella: (c, t) => eventi.current?.casella(c, t),
      pedina: (id) => eventi.current?.pedina(id),
      sposta: (id, c) => eventi.current?.sposta(id, c) ?? false,
      puoiMuovere: (id) => eventi.current?.puoiMuovere(id) ?? false,
    });
    if (!s) { setSenza3d(true); return; }
    scena.current = s;
    return () => { s.smonta(); scena.current = null; };
  // la scena si monta una volta per scontro; i dati arrivano con aggiorna()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scontro?.id]);
  useEffect(() => {
    if (scontro) scena.current?.aggiorna({ scontro, pedine: lista, master, selezionata: scelta, raggio, sfondo, miniature: url, pennello, righello });
  }, [scontro, lista, master, scelta, raggio, sfondo, url, pennello, righello]);

  if (scontro === undefined) return <section className="riquadro griglia-r"><p className="tenue">Un momento…</p>{errore && <p className="errore piccolo">{errore}</p>}</section>;
  if (scontro === null) return (
    <section className="riquadro griglia-r">
      <h2>La griglia</h2>
      {errore && <p className="errore piccolo">{errore}</p>}
      {master ? <NuovoScontro campagna={info.id} onFatto={leggi} onErrore={sbaglio} /> : <p className="tenue">Il Master non ha ancora preparato uno scontro. Quando lo farà, comparirà qui.</p>}
    </section>
  );

  const ordine = ordineTurni(lista);
  const diTurno = scontro.turno ? pedina(scontro.turno) : undefined;
  const mioTurno = !!diTurno && mia(diTurno);

  return (
    <section className="riquadro griglia-r">
      <div className="griglia-testa">
        <h2>{scontro.nome}</h2>
        <p className="tenue piccolo">
          {scontro.round > 0 ? <>Round {scontro.round} · {diTurno ? <>turno di <b>{diTurno.nome}</b>{mioTurno && " (tocca a te)"}</> : scontro.turno ? "turno di qualcuno nell'ombra" : "tutti hanno agito"}</> : "Fuori dai round: le pedine si muovono liberamente."}
          {" "}· 1 casella = {scontro.metri_casella} m
        </p>
      </div>
      <div className="griglia-strumenti" role="toolbar" aria-label="Vista">
        <button className="bottone piccolo" onClick={() => scena.current?.ruota(-1)} aria-label="Ruota a sinistra">⟲ 90°</button>
        <button className="bottone piccolo" onClick={() => scena.current?.ruota(1)} aria-label="Ruota a destra">90° ⟳</button>
        <button className="bottone piccolo" onClick={() => scena.current?.dallAlto()}>Dall'alto</button>
        <button className="bottone piccolo" onClick={() => scena.current?.inclinata()}>Inclinata</button>
        <button className="bottone piccolo" onClick={() => scena.current?.avvicina(1)} aria-label="Avvicina">+</button>
        <button className="bottone piccolo" onClick={() => scena.current?.avvicina(-1)} aria-label="Allontana">−</button>
        <button className="bottone piccolo" aria-pressed={righello} onClick={() => { setRighello((r) => !r); setPennello(null); }}>📏 Righello</button>
        {master && (
          <span className="segmento" role="group" aria-label="Pennello della nebbia">
            <button className="bottone piccolo" aria-pressed={pennello === "copri"} onClick={() => { setPennello((p) => (p === "copri" ? null : "copri")); setRighello(false); }}>Copri caselle</button>
            <button className="bottone piccolo" aria-pressed={pennello === "scopri"} onClick={() => { setPennello((p) => (p === "scopri" ? null : "scopri")); setRighello(false); }}>Scopri caselle</button>
          </span>
        )}
      </div>
      <div className={`griglia-box${pennello || righello ? " pennello" : ""}`}>
        {senza3d ? <p className="tenue">Questo browser non mostra la grafica 3D (WebGL).</p> : <canvas ref={cv} aria-label="Griglia di combattimento: trascina per ruotare la vista, trascina una pedina per muoverla" />}
      </div>
      <p className="tenue piccolo suggerimento-griglia">
        {righello ? `Trascina da una casella all'altra per misurare (diagonali alternate 1 e 2; 1 casella = ${scontro.metri_casella} m). Premi di nuovo Righello per tornare a ruotare la vista.`
          : pennello ? "Trascina sulle caselle per coprirle o scoprirle. Premi di nuovo il pulsante per tornare a ruotare la vista."
          : "Trascina il tavolo per girarlo, la rotella o due dita per avvicinarti. Trascina una pedina (o selezionala e tocca una casella) per muoverla."}
      </p>
      {errore && <p className="errore piccolo" aria-live="polite">{errore}</p>}

      <div className="griglia-sotto">
        <Turni scontro={scontro} ordine={ordine} master={master} mioTurno={mioTurno} scelta={scelta} onScegli={setScelta} onErrore={sbaglio} />
        {sel && <SchedaPedina p={sel} master={master} mia={mia(sel)} membri={info.membri} minis={minis} url={url} utente={utente} onErrore={sbaglio} onTogli={() => setScelta(null)} />}
        {master && <StrumentiMaster scontro={scontro} lista={lista} pgs={pgs} onCambio={leggi} onErrore={sbaglio} onSfondo={() => setVersioneSfondo((v) => v + 1)} onScelta={setScelta} />}
        <Miniature campagna={info.id} minis={minis} url={url} master={master} utente={utente} onCambio={leggi} onErrore={sbaglio} />
      </div>
    </section>
  );
}

function NuovoScontro({ campagna, onFatto, onErrore, annulla }: { campagna: string; onFatto: () => void; onErrore: (e: unknown) => void; annulla?: () => void }) {
  const [nome, setNome] = useState("Scontro");
  const [colonne, setColonne] = useState(24);
  const [righe, setRighe] = useState(16);
  const [mappa, setMappa] = useState("");
  const [stile, setStile] = useState("pietra");
  const [lavoro, setLavoro] = useState(false);
  const pronta = MAPPE.find((m) => m.id === mappa);
  const prepara = async () => {
    setLavoro(true);
    try {
      const misura = (n: number) => Math.max(4, Math.min(80, n));
      const s = pronta
        ? await T.nuovoScontro(campagna, nome.trim() && nome !== "Scontro" ? nome.trim() : pronta.nome, pronta.colonne, pronta.righe, { stile: pronta.stile, semi: pronta.semi })
        : await T.nuovoScontro(campagna, nome.trim() || "Scontro", misura(colonne), misura(righe), stile === "pietra" ? {} : { stile, semi: Math.floor(Math.random() * 1000) });
      if (pronta) await T.nuovePedine(pronta.oggetti.map((o) => ({ scontro_id: s.id, campagna_id: campagna, nome: o.nome, tipo: "oggetto" as const, colore: "#5a5650", x: o.x, y: o.y })));
      onFatto();
    } catch (e) { onErrore(e); }
    finally { setLavoro(false); }
  };
  return (
    <div className="nuovo-scontro">
      <p className="piccolo">Prepara la griglia, vuota o da una mappa pronta: poi aggiungi i personaggi e le pedine dei nemici, e decidi cosa vedono i giocatori.</p>
      <div className="mappe-pronte">
        <button className={`mappa-pronta${!mappa ? " attiva" : ""}`} onClick={() => setMappa("")}><b>Vuota</b><span className="tenue piccolo">scegli misura e terreno</span></button>
        {MAPPE.map((m) => (
          <button key={m.id} className={`mappa-pronta${mappa === m.id ? " attiva" : ""}`} onClick={() => setMappa(m.id)}>
            <b>{m.nome}</b><span className="tenue piccolo">{m.descrizione} {m.colonne}×{m.righe}</span>
          </button>
        ))}
      </div>
      <div className="dadi-campi">
        <label className="campo largo">Nome<input type="text" maxLength={80} value={pronta && nome === "Scontro" ? pronta.nome : nome} onChange={(e) => setNome(e.target.value)} /></label>
        {!pronta && <>
          <label className="campo">Colonne<input type="number" min={4} max={80} value={colonne} onChange={(e) => setColonne(Number(e.target.value))} /></label>
          <label className="campo">Righe<input type="number" min={4} max={80} value={righe} onChange={(e) => setRighe(Number(e.target.value))} /></label>
          <label className="campo">Terreno
            <select value={stile} onChange={(e) => setStile(e.target.value)}>{STILI.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
          </label>
        </>}
      </div>
      <div className="riga-azioni">
        <button className="bottone sigillo" disabled={lavoro} onClick={() => void prepara()}>{lavoro ? "Preparo…" : "Prepara la griglia"}</button>
        {annulla && <button className="bottone" onClick={annulla}>Annulla</button>}
      </div>
    </div>
  );
}

function Turni({ scontro, ordine, master, mioTurno, scelta, onScegli, onErrore }: {
  scontro: T.Scontro; ordine: T.Pedina[]; master: boolean; mioTurno: boolean; scelta: string | null; onScegli: (id: string) => void; onErrore: (e: unknown) => void;
}) {
  return (
    <div className="turni">
      <h3>Turni</h3>
      <div className="riga-azioni">
        {master && <button className="bottone sigillo piccolo" onClick={() => T.nuovoRound(scontro.id).catch(onErrore)}>{scontro.round ? "Nuovo round" : "Inizia i round"}</button>}
        {(master || mioTurno) && scontro.round > 0 && scontro.turno && <button className="bottone piccolo" onClick={() => T.passaTurno(scontro.id).catch(onErrore)}>Passa il turno</button>}
        {master && scontro.round > 0 && <button className="bottone piccolo" onClick={() => T.fineRound(scontro.id).catch(onErrore)}>Fine dei round</button>}
      </div>
      {scontro.round > 0 && <p className="tenue piccolo">Iniziativa 1d6 + Agilità, tirata dal database a ogni round. Pareggi: Agilità più alta, poi a caso.</p>}
      <ol className="ordine">
        {ordine.map((p) => (
          <li key={p.id} className={`${scontro.turno === p.id ? "di-turno" : ""}${scelta === p.id ? " scelta" : ""}${p.visibile ? "" : " velata"}`}>
            <button className="link" onClick={() => onScegli(p.id)}>
              <span className="pallino-colore" style={{ background: p.colore }} />{p.nome}
            </button>
            <span className="tenue piccolo">{p.iniziativa ?? "–"}</span>
            <span className="pa" aria-label={`${p.punti_azione} punti azione`}>{"●".repeat(p.punti_azione)}<span className="tenue">{"○".repeat(Math.max(0, 4 - p.punti_azione))}</span></span>
            {master && scontro.round > 0 && scontro.turno !== p.id && <button className="link piccolo" onClick={() => T.daiTurno(scontro.id, p.id).catch(onErrore)}>dai il turno</button>}
          </li>
        ))}
        {!ordine.length && <li className="tenue piccolo">Nessuna pedina.</li>}
      </ol>
    </div>
  );
}

function SchedaPedina({ p, master, mia, membri, minis, url, utente, onErrore, onTogli }: {
  p: T.Pedina; master: boolean; mia: boolean; membri: Membro[]; minis: T.Miniatura[]; url: Map<string, string>; utente: string; onErrore: (e: unknown) => void; onTogli: () => void;
}) {
  const cambia = (c: Partial<T.Pedina>) => T.cambiaPedina(p.id, c).catch(onErrore);
  const mieMini = minis.filter((m) => master || m.caricata_da === utente);
  return (
    <div className="scheda-pedina">
      <h3>{p.nome}{!p.visibile && <span className="velo-etichetta">nascosta</span>}</h3>
      {p.tipo !== "oggetto" && (
        <div className="pa-riga">
          Punti azione
          {Array.from({ length: 4 }, (_, i) => (
            <button key={i} className={`pa-bottone${i < p.punti_azione ? " pieno" : ""}`} disabled={!master && !mia}
              aria-label={`Punto azione ${i + 1}`} onClick={() => cambia({ punti_azione: i < p.punti_azione ? i : i + 1 })} />
          ))}
          <span className="tenue piccolo">movimento {p.movimento} m · Agilità {p.agilita}</span>
        </div>
      )}
      {master ? (
        <div className="dadi-campi">
          <label className="campo largo">Nome<input type="text" maxLength={40} defaultValue={p.nome} onBlur={(e) => e.target.value.trim() && e.target.value !== p.nome && cambia({ nome: e.target.value.trim() })} /></label>
          <label className="campo">Tipo
            <select value={p.tipo} onChange={(e) => cambia({ tipo: e.target.value as T.TipoPedina })}>
              <option value="pg">Personaggio</option><option value="png">Nemico o PNG</option><option value="oggetto">Oggetto di scena</option>
            </select>
          </label>
          <label className="campo">Colore<input type="color" value={p.colore} onChange={(e) => cambia({ colore: e.target.value })} /></label>
          <label className="campo">Taglia
            <select value={p.taglia} onChange={(e) => cambia({ taglia: Number(e.target.value) })}>
              {[1, 2, 3, 4].map((t) => <option key={t} value={t}>{t}×{t}</option>)}
            </select>
          </label>
          <label className="campo">Agilità<input type="number" defaultValue={p.agilita} onBlur={(e) => Number(e.target.value) !== p.agilita && cambia({ agilita: Number(e.target.value) })} /></label>
          <label className="campo">Movimento (m)<input type="number" min={0} max={200} defaultValue={p.movimento} onBlur={(e) => Number(e.target.value) !== p.movimento && cambia({ movimento: Number(e.target.value) })} /></label>
          <label className="campo">Chi la muove
            <select value={p.giocatore_id ?? ""} onChange={(e) => cambia({ giocatore_id: e.target.value || null })}>
              <option value="">solo il Master</option>
              {membri.filter((m) => m.ruolo === "giocatore").map((m) => <option key={m.utente_id} value={m.utente_id}>{m.nome || "giocatore"}</option>)}
            </select>
          </label>
        </div>
      ) : null}
      {(master || mia) && (
        <div className="scegli-mini">
          <span className="piccolo">Miniatura</span>
          <button className={`mini-scelta${!p.miniatura_id ? " attiva" : ""}`} onClick={() => cambia({ miniatura_id: null })}>sagoma</button>
          {mieMini.map((m) => url.get(m.id) && (
            <button key={m.id} className={`mini-scelta${p.miniatura_id === m.id ? " attiva" : ""}`} title={m.nome} onClick={() => cambia({ miniatura_id: m.id })}>
              <img src={url.get(m.id)} alt={m.nome} />
            </button>
          ))}
        </div>
      )}
      {master && (
        <div className="riga-azioni">
          <button className="bottone piccolo" onClick={() => cambia({ visibile: !p.visibile })}>{p.visibile ? "Nascondi ai giocatori" : "Mostra ai giocatori"}</button>
          <button className="bottone piccolo" onClick={() => confirm(`Togliere ${p.nome} dalla griglia?`) && T.togliPedina(p.id).then(onTogli).catch(onErrore)}>Togli</button>
        </div>
      )}
    </div>
  );
}

function StrumentiMaster({ scontro, lista, pgs, onCambio, onErrore, onSfondo, onScelta }: {
  scontro: T.Scontro; lista: T.Pedina[]; pgs: PersonaggioOnline[]; onCambio: () => void; onErrore: (e: unknown) => void; onSfondo: () => void; onScelta: (id: string) => void;
}) {
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<T.TipoPedina>("png");
  const [nascosta, setNascosta] = useState(false);
  const [nuovo, setNuovo] = useState(false);
  const [lavoro, setLavoro] = useState("");
  const occupate = new Set(lista.map((p) => `${p.x}_${p.y}`));
  const libera = (da = 0): Casella => {
    for (let i = da; i < scontro.colonne * scontro.righe; i++) {
      const c = { x: i % scontro.colonne, y: Math.floor(i / scontro.colonne) };
      if (!occupate.has(`${c.x}_${c.y}`)) { occupate.add(`${c.x}_${c.y}`); return c; }
    }
    return { x: 0, y: 0 };
  };
  const senzaPedina = pgs.filter((pg) => !lista.some((p) => p.personaggio_id === pg.id));
  const aggiungiPg = async () => {
    try {
      for (const [i, pg] of senzaPedina.entries()) {
        const d = derivati(pg as Personaggio, archivio);
        await T.nuovaPedina({
          scontro_id: scontro.id, campagna_id: scontro.campagna_id, nome: pg.nome.slice(0, 40) || "PG", tipo: "pg",
          colore: COLORI[(i + 1) % COLORI.length], giocatore_id: pg.proprietario ?? null, personaggio_id: pg.id,
          agilita: d.iniziativa, movimento: Math.max(0, Math.min(200, d.movimento)), ...libera(),
        });
      }
    } catch (e) { onErrore(e); }
  };
  if (nuovo) return <div className="strumenti-master"><h3>Nuova griglia</h3><NuovoScontro campagna={scontro.campagna_id} onFatto={() => { setNuovo(false); onCambio(); }} onErrore={onErrore} annulla={() => setNuovo(false)} /></div>;
  return (
    <div className="strumenti-master">
      <h3>Strumenti del Master</h3>
      <div className="riga-azioni">
        <input type="text" placeholder="nome: Lupo, Albero, Roccia, Cassa…" maxLength={40} value={nome} onChange={(e) => setNome(e.target.value)} style={{ flex: 1, minWidth: 140 }} />
        <select value={tipo} onChange={(e) => setTipo(e.target.value as T.TipoPedina)}>
          <option value="png">Nemico o PNG</option><option value="oggetto">Oggetto di scena</option><option value="pg">Personaggio</option>
        </select>
        <label className="piccolo"><input type="checkbox" checked={nascosta} onChange={(e) => setNascosta(e.target.checked)} /> nascosta</label>
        <button className="bottone sigillo piccolo" disabled={!nome.trim()} onClick={() => T.nuovaPedina({
          scontro_id: scontro.id, campagna_id: scontro.campagna_id, nome: nome.trim(), tipo, visibile: !nascosta,
          colore: tipo === "oggetto" ? "#5a5650" : COLORI[0], ...libera(),
        }).then((p) => { setNome(""); onScelta(p.id); }).catch(onErrore)}>Aggiungi</button>
      </div>
      {senzaPedina.length > 0 && <button className="bottone piccolo" onClick={() => void aggiungiPg()}>Aggiungi i personaggi della campagna ({senzaPedina.length})</button>}
      <div className="riga-azioni">
        <button className="bottone piccolo" onClick={() => T.cambiaScontro(scontro.id, { coperte: Array.from({ length: scontro.colonne * scontro.righe }, (_, i) => `${i % scontro.colonne}_${Math.floor(i / scontro.colonne)}`) }).catch(onErrore)}>Copri tutto</button>
        <button className="bottone piccolo" onClick={() => T.cambiaScontro(scontro.id, { coperte: [] }).catch(onErrore)}>Scopri tutto</button>
        <label className="campo in-riga piccolo">Terreno
          <select value={scontro.stile ?? "pietra"} onChange={(e) => T.cambiaScontro(scontro.id, { stile: e.target.value }).catch(onErrore)}>
            {STILI.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
        </label>
        <label className="campo in-riga piccolo">Metri per casella
          <select value={scontro.metri_casella} onChange={(e) => T.cambiaScontro(scontro.id, { metri_casella: Number(e.target.value) }).catch(onErrore)}>
            {[1, 1.5, 2, 3, 5].map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
      </div>
      <div className="riga-azioni">
        <label className="bottone piccolo">Carica lo sfondo
          <input type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setLavoro("Carico lo sfondo…");
            try { await T.caricaSfondo(scontro, f); onSfondo(); setLavoro(""); } catch (err) { setLavoro(""); onErrore(err); }
          }} />
        </label>
        {scontro.sfondo && <button className="bottone piccolo" onClick={() => T.cambiaScontro(scontro.id, { sfondo_visibile: !scontro.sfondo_visibile }).catch(onErrore)}>{scontro.sfondo_visibile ? "Nascondi lo sfondo" : "Mostra lo sfondo ai giocatori"}</button>}
        {scontro.sfondo && <button className="bottone piccolo" onClick={() => T.cambiaScontro(scontro.id, { sfondo: null, sfondo_visibile: false }).catch(onErrore)}>Togli lo sfondo</button>}
        <button className="bottone piccolo" onClick={() => setNuovo(true)}>Nuova griglia</button>
        {lavoro && <span className="avviso piccolo">{lavoro}</span>}
      </div>
      <p className="tenue piccolo">Le pedine nascoste e quelle su caselle coperte non arrivano ai giocatori. Gli oggetti di scena prendono la forma dal nome finché non dai loro una miniatura: albero, abete, cespuglio, ceppo, tenda, cassa, barile, fuoco, braciere, ossa come sagome; muro, palizzata, masso, colonna, sarcofago come solidi.</p>
    </div>
  );
}

function Miniature({ campagna, minis, url, master, utente, onCambio, onErrore }: {
  campagna: string; minis: T.Miniatura[]; url: Map<string, string>; master: boolean; utente: string; onCambio: () => void; onErrore: (e: unknown) => void;
}) {
  const [lavoro, setLavoro] = useState("");
  const mie = minis.filter((m) => master || m.caricata_da === utente);
  return (
    <div className="miniature">
      <h3>Miniature</h3>
      <p className="tenue piccolo">Immagini PNG o WebP di una figura in piedi, meglio con lo sfondo trasparente. Restano nell'archivio privato della campagna: i giocatori vedono solo quelle delle pedine che possono vedere.</p>
      <div className="mini-griglia">
        {mie.map((m) => (
          <figure key={m.id} className="mini">
            {url.get(m.id) ? <img src={url.get(m.id)} alt={m.nome} /> : <span className="tenue piccolo">…</span>}
            <figcaption className="piccolo">{m.nome || "senza nome"}</figcaption>
            <button className="link piccolo" onClick={() => confirm(`Togliere la miniatura ${m.nome}?`) && T.togliMiniatura(m).then(onCambio).catch(onErrore)}>togli</button>
          </figure>
        ))}
      </div>
      <label className="bottone piccolo">Carica miniature
        <input type="file" accept="image/png,image/webp,image/jpeg" multiple hidden onChange={async (e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          try {
            for (const [i, f] of files.entries()) {
              setLavoro(`Carico ${i + 1} di ${files.length}…`);
              await T.caricaMiniatura(campagna, f, f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
            }
            onCambio();
          } catch (err) { onErrore(err); }
          finally { setLavoro(""); }
        }} />
      </label>
      {lavoro && <span className="avviso piccolo"> {lavoro}</span>}
    </div>
  );
}
