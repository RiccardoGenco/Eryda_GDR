import { archivio, nuovoPersonaggio, valori, type Personaggio } from "@eryda/regole";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { esportaFile, importaFile, magazzinoLocale, type Magazzino } from "./magazzino";
import { online } from "./nuvola/client";
import { magazzinoCampagna } from "./nuvola/magazzino";
import { fonteCampagna } from "./nuvola/mappa";
import { campagne, creaCampagna, esci, entra, membri, nomeUtente, registrati, unisciti, useSessione, type Campagna } from "./nuvola/sessione";
import { Scheda } from "./Scheda";
import type { InfoCampagna } from "./veglia/Campagna";
import { fonteLocale } from "./veglia/mappa";
import { VistaTavolo } from "./tavolo/Tavolo";

function useHash() {
  const [h, setH] = useState(location.hash);
  useEffect(() => {
    const f = () => setH(location.hash);
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  return h;
}

/** Percorsi: #/pg/<id> (nel browser) · #/locale · #/c/<campagna> · #/c/<campagna>/pg/<id> · #/c/<campagna>/tavolo */
function percorso(h: string) {
  const p = h.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
  if (p[0] === "c" && p[1]) return { campagna: p[1], pg: p[2] === "pg" ? p[3] : undefined, tavolo: p[2] === "tavolo" };
  if (p[0] === "pg" && p[1]) return { locale: true, pg: p[1] };
  if (p[0] === "locale") return { locale: true };
  if (p[0] === "accesso") return { accesso: true };
  return {};
}

export function App() {
  const hash = useHash();
  const sessione = useSessione();
  const r = percorso(hash);

  if (r.accesso && (!online || !sessione)) return <Accesso />;
  if (!online || r.locale) return <Personaggi magazzino={magazzinoLocale} pgId={r.pg} base="#/pg/" indietro={online ? "#" : "#"} />;
  if (sessione === undefined) return <Pagina><p className="tenue">Un momento…</p></Pagina>;
  if (!sessione) return <Accesso />;
  if (r.campagna && r.tavolo) return <VistaTavolo id={r.campagna} utente={sessione.user.id} />;
  if (r.campagna) return <VistaCampagna id={r.campagna} pgId={r.pg} utente={sessione.user.id} />;
  return <Campagne email={nomeUtente(sessione)} />;
}

// ------------------------------------------------------------------ archivio con salvataggio in coda
function useArchivio(magazzino: Magazzino) {
  const [pgs, setPgs] = useState<Personaggio[] | null>(null);
  const [errore, setErrore] = useState("");
  const coda = useRef(Promise.resolve());
  const ricarica = useCallback(() => magazzino.elenco().then(setPgs).catch((e) => { setErrore((e as Error).message); setPgs([]); }), [magazzino]);
  useEffect(() => { setPgs(null); void ricarica(); }, [ricarica]);
  const salva = (pg: Personaggio) => {
    setPgs((l) => [...(l ?? []).filter((x) => x.id !== pg.id), pg]);
    coda.current = coda.current.then(() => magazzino.salva(pg)).then(() => setErrore("")).catch((e) => { setErrore((e as Error).message); void ricarica(); });
    return coda.current;
  };
  const elimina = async (id: string) => { await magazzino.elimina(id); setPgs((l) => (l ?? []).filter((p) => p.id !== id)); };
  return { pgs, salva, elimina, errore };
}

function Personaggi({ magazzino, pgId, base, indietro }: { magazzino: Magazzino; pgId?: string; base: string; indietro: string }) {
  const { pgs, salva, elimina, errore } = useArchivio(magazzino);
  if (!pgs) return null;
  const pg = pgId ? pgs.find((x) => x.id === pgId) : undefined;
  if (pg) return <Scheda pg={pg} salva={salva} ruolo="locale" campagna={null} personaggi={pgs} fonteMappa={fonteLocale} indietro={online ? "#/locale" : "#"} errore={errore} />;
  return (
    <Pagina titolo="I personaggi" angolo={<a className="bottone sigillo accedi" href={online ? indietro : "#/accesso"}>{online ? "Accedi · campagne" : "Accedi"}</a>}>
      <Elenco pgs={pgs} salva={salva} elimina={elimina} base={base} />
      <p className="tenue piccolo">I personaggi sono salvati in questo browser. Esportali in un file per non perderli o per spostarli su un altro dispositivo.</p>
    </Pagina>
  );
}

// ------------------------------------------------------------------ pagine semplici
function Pagina({ titolo, sopra, angolo, children }: { titolo?: string; sopra?: React.ReactNode; angolo?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="pagina">
      <header className="testata">
        <div>
          {sopra && <div className="piccolo">{sopra}</div>}
          <div className="marchio">ERYDA <nav className="sito-nav"><a href="manuale/">Manuale</a><a href="popoli/">Popoli</a></nav></div>
          {titolo && <h1>{titolo}</h1>}
        </div>
        {angolo && <div className="angolo">{angolo}</div>}
      </header>
      {children}
    </div>
  );
}

function Accesso() {
  const [modo, setModo] = useState<"entra" | "registrati">("entra");
  const [nome, setNome] = useState("");
  const [password, setPassword] = useState("");
  const [ripeti, setRipeti] = useState("");
  const [invio, setInvio] = useState(false);
  const [errore, setErrore] = useState("");
  const nuovo = modo === "registrati";
  return (
    <Pagina titolo="Entra nella veglia" sopra={<a href="#/locale">← Personaggi in questo browser</a>}>
      <div className="riquadro accesso">
        {!online ? (
          <>
            <h2>Accesso</h2>
            <p><b>Il login non è attivo in questa versione.</b> I personaggi restano salvati in questo browser.</p>
          </>
        ) : (
          <>
            <div className="scelta-accesso" role="tablist">
              <button role="tab" aria-selected={!nuovo} className={!nuovo ? "attiva" : ""} onClick={() => { setModo("entra"); setErrore(""); }}>Entra</button>
              <button role="tab" aria-selected={nuovo} className={nuovo ? "attiva" : ""} onClick={() => { setModo("registrati"); setErrore(""); }}>Registrati</button>
            </div>
            <form onSubmit={async (e) => {
              e.preventDefault();
              setErrore("");
              if (nuovo && password !== ripeti) { setErrore("Le due password non coincidono."); return; }
              setInvio(true);
              try { await (nuovo ? registrati(nome, password) : entra(nome, password)); location.hash = "#"; }
              catch (err) { setErrore((err as Error).message); }
              finally { setInvio(false); }
            }}>
              <label className="campo">Nome<input required autoComplete="username" autoCapitalize="none" value={nome} onChange={(e) => setNome(e.target.value)} /></label>
              <label className="campo">Password<input type="password" required minLength={6} autoComplete={nuovo ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
              {nuovo && <label className="campo">Ripeti la password<input type="password" required minLength={6} autoComplete="new-password" value={ripeti} onChange={(e) => setRipeti(e.target.value)} /></label>}
              <button className="bottone sigillo" disabled={invio} style={{ marginTop: 12 }}>{invio ? "Un momento…" : nuovo ? "Crea l'accesso" : "Entra"}</button>
              {errore && <p className="errore piccolo">{errore}</p>}
              <p className="tenue piccolo">{nuovo
                ? "Scegli un nome e una password di almeno 6 caratteri: niente email da confermare. Poi crei una campagna (se sei il Master) o ti unisci con il codice che ti dà il Master."
                : "Con l'accesso vedi i tuoi personaggi da ogni dispositivo; il Master vede quelli di tutta la campagna e scopre la mappa."}</p>
            </form>
          </>
        )}
      </div>
      <p className="piccolo"><a href="#/locale">Usa la scheda senza accesso</a> <span className="tenue">(i personaggi restano solo in questo browser)</span></p>
    </Pagina>
  );
}

function Campagne({ email }: { email: string }) {
  const [lista, setLista] = useState<Campagna[] | null>(null);
  const [nome, setNome] = useState("");
  const [mioNome, setMioNome] = useState(email.split("@")[0]);
  const [codice, setCodice] = useState("");
  const [errore, setErrore] = useState("");
  const leggi = () => campagne().then(setLista).catch((e) => setErrore((e as Error).message));
  useEffect(() => { void leggi(); }, []);
  const prova = async (f: () => Promise<string>) => { try { setErrore(""); location.hash = `#/c/${await f()}`; } catch (e) { setErrore((e as Error).message); } };
  return (
    <Pagina titolo="Le tue campagne" sopra={<><span className="tenue">{email}</span> · <button className="link" onClick={() => void esci()}>Esci</button></>}>
      <div className="griglia g2">
        <div className="riquadro">
          <h2>Campagne</h2>
          {lista === null ? <p className="tenue">Un momento…</p> : lista.length === 0 ? <p className="tenue piccolo">Ancora nessuna: creane una come Master, o entra con il codice che ti ha dato il Master.</p> : (
            <div className="campagna">
              {lista.map((c) => (
                <div key={c.id} className="pg-scheda campagna-riga">
                  <a href={`#/c/${c.id}`}><b>{c.nome}</b>
                    <span>{c.ruolo === "master" ? `Sei il Master · codice ${c.codice}` : "Sei un giocatore"}</span></a>
                  <span className="riga-azioni">
                    <a className="bottone sigillo piccolo" href={`#/c/${c.id}/tavolo`}>Al tavolo</a>
                    <a className="bottone piccolo" href={`#/c/${c.id}`}>Personaggi</a>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="riquadro">
          <h2>Nuova o con un codice</h2>
          <label className="campo">Il tuo nome nella campagna<input type="text" value={mioNome} onChange={(e) => setMioNome(e.target.value)} /></label>
          <div className="riga-azioni">
            <input type="text" placeholder="codice d'invito" value={codice} onChange={(e) => setCodice(e.target.value)} style={{ flex: 1, minWidth: 140 }} />
            <button className="bottone sigillo" disabled={!codice.trim()} onClick={() => prova(() => unisciti(codice, mioNome))}>Entra come giocatore</button>
          </div>
          <div className="riga-azioni">
            <input type="text" placeholder="nome della nuova campagna" value={nome} onChange={(e) => setNome(e.target.value)} style={{ flex: 1, minWidth: 140 }} />
            <button className="bottone" disabled={!nome.trim()} onClick={() => prova(async () => (await creaCampagna(nome.trim(), mioNome)).id)}>Crea e fai il Master</button>
          </div>
          {errore && <p className="errore piccolo">{errore}</p>}
        </div>
      </div>
      <p className="piccolo"><a href="#/locale">I personaggi in questo browser</a> <span className="tenue">(senza accesso)</span></p>
    </Pagina>
  );
}

function VistaCampagna({ id, pgId, utente }: { id: string; pgId?: string; utente: string }) {
  const magazzino = useMemo(() => magazzinoCampagna(id), [id]);
  const { pgs, salva, elimina, errore } = useArchivio(magazzino);
  const [info, setInfo] = useState<(InfoCampagna & { ruolo: Campagna["ruolo"] }) | null | undefined>(undefined);
  useEffect(() => {
    Promise.all([campagne(), membri(id)])
      .then(([cs, ms]) => { const c = cs.find((x) => x.id === id); setInfo(c ? { ...c, membri: ms } : null); })
      .catch(() => setInfo(null));
  }, [id]);
  const master = info?.ruolo === "master";
  const fonte = useMemo(() => fonteCampagna(id, master), [id, master]);
  if (info === undefined || !pgs) return <Pagina><p className="tenue">Un momento…</p></Pagina>;
  if (info === null) return <Pagina titolo="Campagna non trovata"><p>Non fai parte di questa campagna. <a href="#">Torna alle campagne</a></p></Pagina>;
  const mio = info.membri.find((m) => m.utente_id === utente);
  const pg = pgId ? pgs.find((x) => x.id === pgId) : undefined;
  if (pg) return <Scheda pg={pg} salva={salva} ruolo={info.ruolo} campagna={info} personaggi={pgs} fonteMappa={fonte} indietro={`#/c/${id}`} onEsci={() => void esci().then(() => (location.hash = "#"))} errore={errore} />;
  return (
    <Pagina titolo={info.nome} sopra={<><a href="#">← Campagne</a> · <span className="tenue">{master ? `Sei il Master · codice d'invito ${info.codice}` : "Sei un giocatore"}</span></>}
      angolo={<a className="bottone sigillo" href={`#/c/${id}/tavolo`}>Al tavolo · dadi e griglia</a>}>
      <Elenco pgs={pgs} salva={salva} elimina={elimina} base={`#/c/${id}/pg/`} giocatore={mio?.nome} nomeDi={(p) => info.membri.find((m) => m.utente_id === (p as { proprietario?: string }).proprietario)?.nome} />
      {errore && <p className="errore piccolo">{errore}</p>}
      <PortaDaBrowser salva={salva} />
      <p className="tenue piccolo">{master ? "Come Master vedi e correggi le schede di tutti i giocatori della campagna." : "Vedi solo i tuoi personaggi. Il Master vede anche quelli degli altri."}</p>
    </Pagina>
  );
}

function PortaDaBrowser({ salva }: { salva: (pg: Personaggio) => Promise<void> }) {
  const [locali, setLocali] = useState<Personaggio[]>([]);
  useEffect(() => { void magazzinoLocale.elenco().then(setLocali); }, []);
  if (!locali.length) return null;
  return (
    <div className="riquadro">
      <h2>Porta un personaggio da questo browser</h2>
      <div className="riga-azioni">
        {locali.map((p) => (
          <button key={p.id} className="bottone" onClick={() => void salva({ ...p, id: crypto.randomUUID() })}>{p.nome}</button>
        ))}
      </div>
      <p className="tenue piccolo">Ne fa una copia nella campagna; quella nel browser resta dov'è.</p>
    </div>
  );
}

function Elenco({ pgs, salva, elimina, base, giocatore, nomeDi }: {
  pgs: Personaggio[]; salva: (p: Personaggio) => Promise<void>; elimina: (id: string) => Promise<void>; base: string; giocatore?: string; nomeDi?: (p: Personaggio) => string | undefined;
}) {
  const [nome, setNome] = useState("");
  const [gioc, setGioc] = useState(giocatore ?? "");
  const [popolo, setPopolo] = useState(archivio.popoli[0].id);
  const [errore, setErrore] = useState("");

  const crea = async () => {
    const pg = nuovoPersonaggio({ id: crypto.randomUUID(), nome: nome.trim() || "Senza nome", popolo, giocatore: gioc.trim() || undefined });
    await salva(pg);
    location.hash = `${base}${pg.id}`;
  };

  return (
    <div className="elenco-pg">
      {pgs.map((p) => {
        const v = valori(p);
        const pop = archivio.popoli.find((x) => x.id === p.popolo)?.nome;
        const di = nomeDi?.(p) || p.giocatore;
        return (
          <div key={p.id} className="riquadro pg-card" onClick={() => (location.hash = `${base}${encodeURIComponent(p.id)}`)}>
            <h3>{pop} · livello {v.livello}</h3>
            <div className="nome-pg">{p.nome}</div>
            <div className="tenue piccolo">{di ? `di ${di} · ` : ""}{v.puntiRicevuti - v.puntiSpesi} punti da spendere</div>
            <div className="riga-azioni" onClick={(e) => e.stopPropagation()}>
              <button className="bottone piccolo" onClick={() => esportaFile(p)}>Esporta</button>
              <button className="bottone piccolo" onClick={() => confirm(`Eliminare ${p.nome}? Non si torna indietro.`) && elimina(p.id)}>Elimina</button>
            </div>
          </div>
        );
      })}

      <div className="riquadro">
        <h2>Nuovo personaggio</h2>
        <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
          <label className="campo">Nome<input type="text" value={nome} onChange={(e) => setNome(e.target.value)} /></label>
          <label className="campo">Giocatore<input type="text" value={gioc} onChange={(e) => setGioc(e.target.value)} /></label>
          <label className="campo">Popolo
            <select value={popolo} onChange={(e) => setPopolo(e.target.value)}>
              {archivio.popoli.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
          </label>
          <button className="bottone sigillo" onClick={crea}>Crea</button>
          <label className="bottone" style={{ textAlign: "center" }}>
            Importa da file
            <input type="file" accept=".json,application/json" hidden onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try { const pg = await importaFile(f); await salva(pg); setErrore(""); }
              catch (err) { setErrore((err as Error).message); }
            }} />
          </label>
          {errore && <div className="errore piccolo">{errore}</div>}
        </div>
      </div>
    </div>
  );
}
