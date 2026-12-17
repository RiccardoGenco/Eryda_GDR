// Il tavolo di gioco della campagna: dadi condivisi a sinistra, griglia di combattimento in finto 3D al centro.
// Tutto passa dal database (supabase/tavolo.sql): i dadi li tira lui, e le sue regole decidono chi vede cosa.
import { archivio, derivati, ordineTurni, passi, distanza, raggiungibili, type Casella, type Personaggio } from "@eryda/regole";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { magazzinoCampagna, type PersonaggioOnline } from "../nuvola/magazzino";
import { campagne, membri, type Campagna } from "../nuvola/sessione";
import * as T from "../nuvola/tavolo";
import { MAPPE, STILI } from "./mappe";
import { Comandi, Diario, Esito, FilaTurni, Ritratto, usaPg, COSTI } from "./Hud";
import { MioPersonaggio } from "./MioPersonaggio";
import { creaScena, type EventiScena, type Scena } from "./scena";
import "./tavolo.css";
import "./hud.css";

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

// ------------------------------------------------------------------ il tavolo: la griglia riempie lo schermo, il resto le sta sopra
type Strumento = "muovi" | "righello" | "copri" | "scopri";
type Scheda = "pg" | "dadi" | "turni" | "pedina" | "scena";
const TASTI: [string, string][] = [
  ["M", "muovi e seleziona"], ["R", "righello"], ["N", "copri caselle (Master)"], ["B", "scopri caselle (Master)"],
  ["Q / E", "ruota la vista"], ["T", "vista dall'alto / inclinata"], ["C", "centra la vista"], ["+ / −", "avvicina / allontana"],
  ["1 – 6", "muovi, attacca, magia, posa, oggetto, prova"], ["P", "il mio personaggio"], ["D", "dadi"], ["I", "turni"], ["S", "scena (Master)"], ["Spazio", "passa il turno"], ["Esc", "deseleziona, chiudi"],
];

function Tavolo({ info, utente, pgs, salvaPg }: { info: Info; utente: string; pgs: PersonaggioOnline[]; salvaPg: (pg: Personaggio) => Promise<void> }) {
  const master = info.ruolo === "master";
  const [scontro, setScontro] = useState<T.Scontro | null | undefined>(undefined);
  const [lista, setLista] = useState<T.Pedina[]>([]);
  const [minis, setMinis] = useState<T.Miniatura[]>([]);
  const [url, setUrl] = useState<Map<string, string>>(new Map());
  const [sfondo, setSfondo] = useState<string | null>(null);
  const [scelta, setScelta] = useState<string | null>(null);
  const [strumento, setStrumento] = useState<Strumento>("muovi");
  const [scheda, setScheda] = useState<Scheda | null>(null);
  const [aiuto, setAiuto] = useState(false);
  const [errore, setErrore] = useState("");
  const [senza3d, setSenza3d] = useState(false);
  const [tiri, setTiri] = useState<T.Tiro[]>([]);
  const [avvisi, setAvvisi] = useState<T.Tiro[]>([]);
  const [rapidoNascosto, setRapidoNascosto] = useState(false);
  const [avviso, setAvviso] = useState("");
  const [sistema, setSistema] = useState(false);
  const [diario, setDiario] = useState(() => matchMedia("(min-width: 900px)").matches);
  const [banner, setBanner] = useState<{ testo: string; sotto: string; chiave: string } | null>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const scena = useRef<Scena | null>(null);
  const salvaCoperte = useRef<number>(0);
  const visti = useRef<Set<string> | null>(null);

  const sbaglio = (e: unknown) => setErrore((e as Error).message);
  useEffect(() => { if (!errore) return; const t = setTimeout(() => setErrore(""), 6000); return () => clearTimeout(t); }, [errore]);
  useEffect(() => { if (!avviso) return; const t = setTimeout(() => setAvviso(""), 4000); return () => clearTimeout(t); }, [avviso]);

  // ---- dati: scontro, pedine, miniature (in tempo reale)
  const leggi = useCallback(async () => {
    try {
      const s = await T.scontroAttivo(info.id);
      setScontro((prima) => (prima && s && prima.id === s.id && salvaCoperte.current ? { ...s, coperte: prima.coperte } : s));
      setLista(s ? await T.pedine(s.id) : []);
      setMinis(await T.miniature(info.id));
    } catch (e) { sbaglio(e); setScontro((x) => x ?? null); }
  }, [info.id]);
  useEffect(() => { void leggi(); return T.ascoltaScontri(info.id, () => void leggi()); }, [info.id, leggi]);

  // ---- tiri: registro e avvisi sul tavolo per ogni tiro nuovo (anche degli altri)
  const mostra = useCallback((nuovi: T.Tiro[]) => {
    if (!nuovi.length) return;
    setAvvisi((a) => [...nuovi, ...a.filter((x) => !nuovi.some((n) => n.id === x.id))].slice(0, 3));
    for (const t of nuovi) setTimeout(() => setAvvisi((a) => a.filter((x) => x.id !== t.id)), 4500);
  }, []);
  const leggiTiri = useCallback(() => T.tiri(info.id).then((l) => {
    if (visti.current) mostra(l.filter((t) => !visti.current!.has(t.id)));
    visti.current = new Set(l.map((t) => t.id));
    setTiri(l);
  }).catch(sbaglio), [info.id, mostra]);
  useEffect(() => { void leggiTiri(); return T.ascoltaTiri(info.id, () => void leggiTiri()); }, [info.id, leggiTiri]);
  const aggiungiTiro = (t: T.Tiro) => {
    if (!visti.current?.has(t.id)) { visti.current?.add(t.id); mostra([t]); }
    setTiri((l) => [t, ...l.filter((x) => x.id !== t.id)]);
  };

  // ---- immagini dagli archivi privati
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

  // ---- regole di movimento
  const pedina = (id: string | null) => lista.find((p) => p.id === id);
  const sel = pedina(scelta);
  const mia = (p: T.Pedina) => p.giocatore_id === utente;
  const puoiMuovere = (p: T.Pedina) => !!scontro && (master || (mia(p) && (scontro.round === 0 || scontro.turno === p.id)));
  const raggio: Casella[] = useMemo(() => {
    if (!sel || !scontro || sel.tipo === "oggetto" || !puoiMuovere(sel) || strumento !== "muovi") return [];
    return raggiungibili(sel, passi(sel.movimento, scontro.metri_casella), scontro.colonne, scontro.righe);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, scontro, strumento]);
  const sposta = (id: string, c: Casella) => {
    const p = pedina(id);
    if (!p || !scontro || !puoiMuovere(p)) return false;
    if (p.x === c.x && p.y === c.y) return false;
    if (!master && scontro.round > 0 && distanza(p, c) > passi(p.movimento, scontro.metri_casella)) { setErrore(`Troppo lontano: ti muovi di ${passi(p.movimento, scontro.metri_casella)} caselle a round.`); return false; }
    // nei round, per chi gioca, muoversi costa un punto azione (cap. 30)
    const paga = !master && scontro.round > 0;
    if (paga && p.punti_azione < COSTI.muovere) { setErrore("Non ti restano punti azione per muoverti."); return false; }
    const campi = { x: c.x, y: c.y, ...(paga ? { punti_azione: p.punti_azione - COSTI.muovere } : {}) };
    setLista((l) => l.map((x) => (x.id === id ? { ...x, ...campi } : x)));
    T.cambiaPedina(id, campi).catch((e) => { sbaglio(e); void leggi(); });
    return true;
  };
  const dipingi = (c: Casella) => {
    if (!scontro || (strumento !== "copri" && strumento !== "scopri")) return;
    const k = `${c.x}_${c.y}`;
    const s = new Set(scontro.coperte);
    if (strumento === "copri") s.add(k); else s.delete(k);
    const coperte = [...s];
    setScontro({ ...scontro, coperte });
    clearTimeout(salvaCoperte.current);
    salvaCoperte.current = window.setTimeout(() => { salvaCoperte.current = 0; T.cambiaScontro(scontro.id, { coperte }).catch(sbaglio); }, 350);
  };

  // ---- la scena 3D
  const eventi = useRef<EventiScena | null>(null);
  eventi.current = {
    casella: (c, trascinando) => {
      if (strumento === "copri" || strumento === "scopri") return dipingi(c);
      if (trascinando) return;
      if (sel && puoiMuovere(sel) && sel.tipo !== "oggetto") { sposta(sel.id, c); return; }
      setScelta(null);
    },
    pedina: (id) => setScelta((s) => (s === id ? null : id)),
    sposta: (id, c) => { setScelta(id); return sposta(id, c); },
    puoiMuovere: (id) => { const p = pedina(id); return !!p && puoiMuovere(p) && strumento === "muovi"; },
    menu: (id) => { setScelta(id); setScheda("pedina"); },
  };
  useEffect(() => {
    if (!cv.current || !scontro) return;
    const s = creaScena(cv.current, {
      casella: (c, t) => eventi.current?.casella(c, t),
      pedina: (id) => eventi.current?.pedina(id),
      sposta: (id, c) => eventi.current?.sposta(id, c) ?? false,
      puoiMuovere: (id) => eventi.current?.puoiMuovere(id) ?? false,
      menu: (id) => eventi.current?.menu?.(id),
    });
    if (!s) { setSenza3d(true); return; }
    scena.current = s;
    return () => { s.smonta(); scena.current = null; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scontro?.id]);
  useEffect(() => {
    if (scontro) scena.current?.aggiorna({
      scontro, pedine: lista, master, selezionata: scelta, raggio, sfondo, miniature: url,
      pennello: strumento === "copri" || strumento === "scopri" ? strumento : null, righello: strumento === "righello",
    });
  }, [scontro, lista, master, scelta, raggio, sfondo, url, strumento]);
  useEffect(() => { scena.current?.segui(sel ? sel.id : null, menuRef.current); }, [sel, scontro?.id]);

  const ordine = ordineTurni(lista);
  const diTurno = scontro?.turno ? pedina(scontro.turno) : undefined;
  const mioTurno = !!diTurno && mia(diTurno);
  const inRound = !!scontro && scontro.round > 0;

  // ---- chi agisce e contro chi: la pedina di turno (se è tua, o se sei il Master), altrimenti la tua
  const miePedine = lista.filter((p) => p.tipo !== "oggetto" && mia(p));
  const attore: T.Pedina | undefined = master
    ? (diTurno ?? (sel && sel.tipo !== "oggetto" ? sel : undefined))
    : (mioTurno ? diTurno : (sel && mia(sel) && sel.tipo !== "oggetto" ? sel : miePedine[0]));
  const pgDi = (p: T.Pedina | undefined) => (p?.personaggio_id ? pgs.find((x) => x.id === p.personaggio_id) : undefined);
  const mioPg = master ? pgDi(attore) : (pgDi(attore) ?? pgs.find((x) => x.proprietario === utente));
  const pronto = usaPg(mioPg);
  const bersaglio = sel && sel.id !== attore?.id && sel.tipo !== "oggetto" ? sel : undefined;
  const attivo = !scontro || !inRound ? true : master ? true : mioTurno;
  const inMischia = !!attore && lista.some((p) => p.tipo !== "oggetto" && p.id !== attore.id && p.visibile && (p.tipo === "pg") !== (attore.tipo === "pg") && distanza(p, attore) <= 1);
  const immagine = (p: T.Pedina | undefined) => (p?.miniatura_id ? url.get(p.miniatura_id) : undefined);
  const spendi = async (n: number) => {
    if (!attore || !inRound) return true;
    if (!master && attore.punti_azione < n) { setErrore(`Servono ${n} punti azione: te ne restano ${attore.punti_azione}.`); return false; }
    const resto = Math.max(0, attore.punti_azione - n);
    setLista((l) => l.map((x) => (x.id === attore.id ? { ...x, punti_azione: resto } : x)));
    await T.cambiaPedina(attore.id, { punti_azione: resto });
    return true;
  };
  const passa = scontro && inRound && scontro.turno && (master || mioTurno) ? () => void T.passaTurno(scontro.id).catch(sbaglio) : null;

  // ---- annuncio del turno: grande quando tocca a te, piccolo per gli altri
  const chiaveTurno = scontro && inRound ? `${scontro.id}:${scontro.round}:${scontro.turno}` : "";
  useEffect(() => {
    if (!chiaveTurno) { setBanner(null); return; }
    if (mioTurno && diTurno) setBanner({ testo: "Il tuo turno", sotto: `${diTurno.nome} · ${diTurno.punti_azione} punti azione`, chiave: chiaveTurno });
    else if (master && diTurno) setBanner({ testo: `Turno di ${diTurno.nome}`, sotto: diTurno.tipo === "pg" ? "tocca al giocatore" : "tocca a te, Master", chiave: chiaveTurno });
    else setBanner(null);
    const t = setTimeout(() => setBanner(null), 2200);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chiaveTurno, !!diTurno]);

  // ---- scorciatoie da tastiera
  const apri = (k: Scheda) => setScheda((s) => (s === k ? null : k));
  useEffect(() => {
    const giu = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]") || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      const fatto = () => e.preventDefault();
      if (k === "m") { setStrumento("muovi"); fatto(); }
      else if (k === "r") { setStrumento((s) => (s === "righello" ? "muovi" : "righello")); fatto(); }
      else if (k === "n" && master) { setStrumento((s) => (s === "copri" ? "muovi" : "copri")); fatto(); }
      else if (k === "b" && master) { setStrumento((s) => (s === "scopri" ? "muovi" : "scopri")); fatto(); }
      else if (k === "q") { scena.current?.ruota(-1); fatto(); }
      else if (k === "e") { scena.current?.ruota(1); fatto(); }
      else if (k === "t") { scena.current?.alternaAlto(); fatto(); }
      else if (k === "c") { scena.current?.centra(scelta); fatto(); }
      else if (k === "+" || k === "=") { scena.current?.avvicina(1); fatto(); }
      else if (k === "-") { scena.current?.avvicina(-1); fatto(); }
      else if (k === "p") { apri("pg"); fatto(); }
      else if (k === "d") { apri("dadi"); fatto(); }
      else if (k === "i") { apri("turni"); fatto(); }
      else if (k === "s" && master) { apri("scena"); fatto(); }
      else if (k === "?") { setAiuto((a) => !a); fatto(); }
      else if (k === " " && scontro && inRound && scontro.turno && (master || mioTurno)) { T.passaTurno(scontro.id).catch(sbaglio); fatto(); }
      else if (k === "escape") { if (sistema) setSistema(false); else if (aiuto) setAiuto(false); else if (strumento !== "muovi") setStrumento("muovi"); else if (scelta) setScelta(null); else setScheda(null); }
    };
    addEventListener("keydown", giu);
    return () => removeEventListener("keydown", giu);
  });

  const SCHEDE: [Scheda, string, string][] = [
    ["pg", master ? "Personaggi" : "Personaggio", "P"], ["dadi", "Dadi", "D"], ["turni", "Turni", "I"],
    ...(sel ? [["pedina", sel.nome, ""] as [Scheda, string, string]] : []),
    ...(master ? [["scena", "Scena", "S"] as [Scheda, string, string]] : []),
  ];
  const schedaAperta = scheda === "pedina" && !sel ? null : scheda;

  const strumenti = scontro && (
    <>
      <Strumento attivo={strumento === "righello"} icona="📏" nome="Righello" tasto="R" onClick={() => setStrumento((s) => (s === "righello" ? "muovi" : "righello"))} />
      {master && <Strumento attivo={strumento === "copri"} icona="🌫" nome="Copri" tasto="N" onClick={() => setStrumento((s) => (s === "copri" ? "muovi" : "copri"))} />}
      {master && <Strumento attivo={strumento === "scopri"} icona="🕯" nome="Scopri" tasto="B" onClick={() => setStrumento((s) => (s === "scopri" ? "muovi" : "scopri"))} />}
      <Strumento icona="⟲" nome="Ruota" tasto="Q" onClick={() => scena.current?.ruota(-1)} />
      <Strumento icona="⟳" nome="Ruota" tasto="E" onClick={() => scena.current?.ruota(1)} />
      <Strumento icona="⬒" nome="Dall'alto" tasto="T" onClick={() => scena.current?.alternaAlto()} />
      <Strumento icona="◎" nome="Centra" tasto="C" onClick={() => scena.current?.centra(scelta)} />
    </>
  );

  return (
    <div className={`gioco gv${schedaAperta ? " con-cassetto" : ""}${avvisi.length ? " con-esito" : ""}`}>
      {/* la griglia, a tutto schermo */}
      <div className={`gioco-scena strumento-${strumento}`}>
        {scontro && !senza3d && <canvas ref={cv} aria-label="Griglia di combattimento" />}
        {senza3d && <p className="gioco-vuoto tenue">Questo browser non mostra la grafica 3D (WebGL).</p>}
        {scontro === null && (
          <div className="gioco-vuoto riquadro">
            <h2>Il tavolo è vuoto</h2>
            {master ? <NuovoScontro campagna={info.id} onFatto={leggi} onErrore={sbaglio} /> : <p className="tenue">Il Master non ha ancora preparato uno scontro. Intanto hai la tua scheda e i dadi nel menu ☰ in alto a destra.</p>}
          </div>
        )}
        <div className="gv-vignetta" />
      </div>

      {/* in alto: il round e la fila dei turni */}
      <header className="gv-alto">
        <a className="hud-indietro" href={`#/c/${info.id}`} title={`Torna alla campagna ${info.nome}`}>←</a>
        {scontro && (
          <div className="gv-round" title={`${scontro.nome} · 1 casella = ${scontro.metri_casella} m`}>
            {inRound ? <><span>Round</span><b>{scontro.round}</b></> : <span className="gv-round-fuori">fuori dai round</span>}
          </div>
        )}
        {master && scontro && (
          <div className="gv-master">
            <button className="bottone piccolo sigillo" onClick={() => T.nuovoRound(scontro.id).catch(sbaglio)} title="Tira l'iniziativa di tutti e ridà 4 punti azione">{inRound ? "Nuovo round" : "Inizia i round"}</button>
            {inRound && <button className="bottone piccolo" onClick={() => T.fineRound(scontro.id).catch(sbaglio)} title="Fine dello scontro: si esce dai round">Fine</button>}
          </div>
        )}
        {scontro ? <FilaTurni ordine={ordine} scontro={scontro} scelta={scelta} immagine={immagine} onScegli={(id) => { setScelta(id); scena.current?.centra(id); }} />
          : <div className="gv-fila gv-titolo"><b>{info.nome}</b></div>}
        <span className={`ruolo-etichetta ${info.ruolo}`}>{master ? "Master" : "Giocatore"}</span>
        <div className="gv-sistema">
          <button className="gv-menu-sistema" aria-expanded={sistema} onClick={() => setSistema((x) => !x)} title="Pannelli, strumenti e scorciatoie">☰</button>
          {sistema && (
            <div className="gv-tendina" role="menu" onClick={() => setSistema(false)}>
              <h4>Pannelli</h4>
              {SCHEDE.map(([k, nome, tasto]) => (
                <button key={k} role="menuitem" className={schedaAperta === k ? "attiva" : ""} onClick={() => apri(k)}>{nome}{tasto && <kbd>{tasto}</kbd>}</button>
              ))}
              {scontro && <><h4>Strumenti e vista</h4><div className="gv-tendina-strumenti">{strumenti}</div></>}
              <button role="menuitem" onClick={() => setAiuto((a) => !a)}>Scorciatoie<kbd>?</kbd></button>
            </div>
          )}
        </div>
      </header>
      {banner && <div key={banner.chiave} className={`gv-banner${mioTurno ? "" : " altri"}`}><span>{banner.testo}</span><small>{banner.sotto}</small></div>}
      {inRound && diTurno && !mioTurno && !banner && <div className="gv-turno-di">Turno di <b>{diTurno.nome}</b></div>}
      {inRound && scontro?.turno && !diTurno && !banner && <div className="gv-turno-di">Qualcuno si muove nell'ombra…</div>}

      {/* il Master tiene gli strumenti a sinistra: la nebbia si dipinge spesso */}
      {scontro && master && (
        <nav className="hud-strumenti" aria-label="Strumenti">
          <Strumento attivo={strumento === "muovi"} icona="✋" nome="Muovi" tasto="M" onClick={() => setStrumento("muovi")} />
          {strumenti}
          <span className="hud-separa" />
          <Strumento icona="?" nome="Tasti" tasto="?" attivo={aiuto} onClick={() => setAiuto((a) => !a)} />
        </nav>
      )}
      {scontro && strumento !== "muovi" && (
        <div className="hud-suggerimento">
          {strumento === "righello" ? "Trascina da una casella all'altra per misurare" : strumento === "copri" ? "Trascina sulle caselle per coprirle" : "Trascina sulle caselle per scoprirle"}
          <button className="link piccolo" onClick={() => setStrumento("muovi")}>fatto (Esc)</button>
        </div>
      )}
      {aiuto && (
        <div className="hud-aiuto riquadro" role="dialog" aria-label="Scorciatoie">
          <h3>Scorciatoie</h3>
          <dl>{TASTI.filter(([, d]) => master || !d.includes("Master")).map(([k, d]) => <div key={k}><dt>{k}</dt><dd>{d}</dd></div>)}</dl>
          <p className="tenue piccolo">Trascina il tavolo per girarlo, rotella o due dita per lo zoom, doppio clic per centrare. Trascina una pedina per muoverla; clic destro per le sue opzioni.</p>
          <button className="link piccolo" onClick={() => setAiuto(false)}>chiudi</button>
        </div>
      )}

      {/* la pedina scelta: un cartellino che la segue sul tavolo */}
      <div ref={menuRef} className={`menu-pedina${bersaglio && sel && !mia(sel) && sel.tipo !== "pg" ? " nemica" : ""}`} style={{ visibility: "hidden" }}>
        {sel && scontro && (
          <>
            <div className="menu-testa">
              <b>{sel.nome}</b>
              {sel.tipo !== "oggetto" && <span className="pa" title="Punti azione">{"●".repeat(sel.punti_azione)}<span className="tenue">{"○".repeat(Math.max(0, 4 - sel.punti_azione))}</span></span>}
              {!sel.visibile && <span className="velo-etichetta">nascosta</span>}
            </div>
            {bersaglio && attore && <div className="menu-distanza piccolo">a {distanza(attore, sel) * scontro.metri_casella} m da {attore.nome}</div>}
            {master && (
              <div className="menu-azioni">
                {sel.tipo !== "oggetto" && sel.punti_azione > 0 && <button onClick={() => T.cambiaPedina(sel.id, { punti_azione: sel.punti_azione - 1 }).catch(sbaglio)} title="Spendi un punto azione">−1 PA</button>}
                <button onClick={() => T.cambiaPedina(sel.id, { visibile: !sel.visibile }).catch(sbaglio)}>{sel.visibile ? "Nascondi" : "Mostra"}</button>
                {inRound && sel.tipo !== "oggetto" && scontro.turno !== sel.id && <button onClick={() => T.daiTurno(scontro.id, sel.id).catch(sbaglio)}>Dai il turno</button>}
                <button onClick={() => setScheda("pedina")}>Dettagli</button>
                <button className="pericolo" onClick={() => T.togliPedina(sel.id).then(() => setScelta(null)).catch(sbaglio)} title="Togli dalla griglia">✕</button>
              </div>
            )}
            {!master && mia(sel) && <div className="menu-azioni"><button onClick={() => setScheda("pedina")}>Dettagli</button></div>}
          </>
        )}
      </div>

      {/* l'esito dei tiri, grande al centro, per tutti */}
      <Esito avvisi={avvisi} />

      {/* in basso: ritratto, comandi, diario */}
      <div className="gv-basso"><div className="gv-basso-dentro">
        <Ritratto pronto={pronto} pedina={attore} immagine={immagine(attore)} onApri={() => apri("pg")} />
        <Comandi campagna={info.id} scontro={scontro ?? null} master={master} attore={attore} pronto={pronto}
          bersaglio={bersaglio} pgBersaglio={pgDi(bersaglio)} inMischia={inMischia} attivo={attivo} spendi={spendi} salva={salvaPg} onTiro={aggiungiTiro}
          onMuovi={() => { if (!attore) return; setStrumento("muovi"); setScelta(attore.id); scena.current?.centra(attore.id); setAvviso(inRound && !master ? `Trascina ${attore.nome} o clicca una casella illuminata (${COSTI.muovere} punto azione).` : `Trascina ${attore.nome} o clicca una casella illuminata.`); }}
          onFine={passa} onDadi={() => setScheda("dadi")} onErrore={setErrore} onAvviso={setAvviso} nascosto={rapidoNascosto} setNascosto={setRapidoNascosto} />
        <Diario tiri={tiri} aperto={diario} onAlterna={() => setDiario((x) => !x)} />
      </div></div>
      {avviso && <div className="gv-avviso-tavolo" role="status">{avviso}</div>}
      {errore && <div className="hud-errore" role="alert">{errore}</div>}

      {/* a destra: il cassetto dei pannelli, aperto dal menu ☰ o coi tasti */}
      <aside className="cassetto" hidden={!schedaAperta} aria-label="Pannello">
        <button className="cassetto-chiudi" onClick={() => setScheda(null)} aria-label="Chiudi il pannello">×</button>
        <div hidden={schedaAperta !== "pg"}>
          <MioPersonaggio campagna={info.id} pgs={pgs} utente={utente} master={master} inRound={inRound} salva={salvaPg} onTiro={aggiungiTiro} />
          {!master && <Miniature campagna={info.id} minis={minis} url={url} master={master} utente={utente} onCambio={leggi} onErrore={sbaglio} />}
        </div>
        <div hidden={schedaAperta !== "dadi"}>
          <Dadi campagna={info.id} master={master} utente={utente} lista={tiri} aggiungi={aggiungiTiro} ricarica={() => void leggiTiri()} />
        </div>
        {schedaAperta === "turni" && scontro && <Turni scontro={scontro} ordine={ordine} master={master} mioTurno={mioTurno} scelta={scelta} onScegli={(id) => { setScelta(id); scena.current?.centra(id); }} onErrore={sbaglio} />}
        {schedaAperta === "turni" && !scontro && <p className="tenue piccolo">Nessuno scontro preparato.</p>}
        {schedaAperta === "pedina" && sel && <SchedaPedina p={sel} master={master} mia={mia(sel)} membri={info.membri} minis={minis} url={url} utente={utente} onErrore={sbaglio} onTogli={() => setScelta(null)} />}
        {schedaAperta === "scena" && master && scontro && (
          <>
            <StrumentiMaster scontro={scontro} lista={lista} pgs={pgs} onCambio={leggi} onErrore={sbaglio} onSfondo={() => setVersioneSfondo((v) => v + 1)} onScelta={(id) => { setScelta(id); }} />
            <Miniature campagna={info.id} minis={minis} url={url} master={master} utente={utente} onCambio={leggi} onErrore={sbaglio} />
          </>
        )}
        {schedaAperta === "scena" && master && !scontro && <p className="tenue piccolo">Prepara prima una griglia, al centro del tavolo.</p>}
      </aside>
    </div>
  );
}

function Strumento({ icona, nome, tasto, attivo, onClick }: { icona: string; nome: string; tasto: string; attivo?: boolean; onClick: () => void }) {
  return (
    <button className={`strumento${attivo ? " attivo" : ""}`} aria-pressed={attivo} onClick={onClick} title={`${nome} (${tasto})`}>
      <span className="strumento-icona" aria-hidden>{icona}</span>
      <span className="strumento-nome">{nome}</span>
    </button>
  );
}


// ------------------------------------------------------------------ dadi
const DIFFICOLTA: [string, number][] = [["Molto facile", 4], ["Facile", 2], ["Agevole", 1], ["Normale", 0], ["Arduo", -1], ["Difficile", -2], ["Molto difficile", -4]];

function Dadi({ campagna, master, utente, lista, aggiungi, ricarica }: {
  campagna: string; master: boolean; utente: string; lista: T.Tiro[]; aggiungi: (t: T.Tiro) => void; ricarica: () => void;
}) {
  const [errore, setErrore] = useState("");
  const [tipo, setTipo] = useState<T.TipoTiro>("test");
  const [n, setN] = useState(2);
  const [valore, setValore] = useState(9);
  const [mod, setMod] = useState(0);
  const [agil, setAgil] = useState(0);
  const [etichetta, setEtichetta] = useState("");
  const [nascosto, setNascosto] = useState(false);
  const [invio, setInvio] = useState(false);


  const tira = async (t: Parameters<typeof T.tira>[1]) => {
    setInvio(true);
    try { aggiungi(await T.tira(campagna, t)); setErrore(""); }
    catch (e) { setErrore((e as Error).message); }
    finally { setInvio(false); }
  };
  const conValore = tipo === "test" || tipo === "attacco" || tipo === "incantesimo";
  const dadi = conValore ? 2 : tipo === "iniziativa" ? 1 + Math.max(0, agil) : n;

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
        {(tipo === "danno" || tipo === "libero") && <label className="campo">Dadi<input type="number" min={1} max={20} value={n} onChange={(e) => setN(Math.max(1, Math.min(20, Number(e.target.value))))} /></label>}
        {tipo === "iniziativa" && <label className="campo">Agilità<input type="number" min={0} max={19} value={agil} onChange={(e) => setAgil(Math.max(0, Math.min(19, Number(e.target.value))))} title="1d6 più 1d6 per punto di Agilità (cap. 23)" /></label>}
        {(tipo === "danno" || tipo === "libero" || tipo === "iniziativa") && (
          <label className="campo">{tipo === "iniziativa" ? "Modificatore" : "Da aggiungere"}<input type="number" value={mod} onChange={(e) => setMod(Number(e.target.value))} title={tipo === "iniziativa" ? "Scudo grande −1, armi" : undefined} /></label>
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
      {master && lista.length > 0 && <button className="link piccolo" onClick={() => confirm("Cancellare tutti i tiri della campagna?") && void T.pulisciTiri(campagna).then(ricarica)}>Cancella il registro</button>}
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
          <label className="campo">Agilità<input type="number" defaultValue={p.agilita} onBlur={(e) => Number(e.target.value) !== p.agilita && cambia({ agilita: Number(e.target.value) })} title="Iniziativa: 1d6 più 1d6 per punto di Agilità" /></label>
          <label className="campo">Bonus iniziativa<input type="number" defaultValue={p.bonus_iniziativa ?? 0} onBlur={(e) => Number(e.target.value) !== (p.bonus_iniziativa ?? 0) && cambia({ bonus_iniziativa: Number(e.target.value) })} title="Scudo grande −1, armi" /></label>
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
          agilita: d.agilita, ...(d.iniziativa.modificatore ? { bonus_iniziativa: d.iniziativa.modificatore } : {}), movimento: Math.max(0, Math.min(200, d.movimento)), ...libera(),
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
