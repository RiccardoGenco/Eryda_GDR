import { archivio, nuovoPersonaggio, valori, type Personaggio } from "@eryda/regole";
import { useEffect, useState } from "react";
import { esportaFile, importaFile, magazzinoLocale as magazzino } from "./magazzino";
import { Scheda } from "./Scheda";

function useHash() {
  const [h, setH] = useState(location.hash);
  useEffect(() => {
    const f = () => setH(location.hash);
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  return h;
}

export function App() {
  const [pgs, setPgs] = useState<Personaggio[] | null>(null);
  const hash = useHash();
  const id = hash.startsWith("#/pg/") ? decodeURIComponent(hash.slice(5)) : null;

  useEffect(() => {
    magazzino.elenco().then(setPgs);
  }, []);

  const salva = async (pg: Personaggio) => {
    await magazzino.salva(pg);
    setPgs((l) => [...(l ?? []).filter((x) => x.id !== pg.id), pg]);
  };

  if (!pgs) return null;
  const pg = id ? pgs.find((x) => x.id === id) : undefined;
  if (id && pg) return <Scheda pg={pg} salva={salva} />;
  return <Elenco pgs={pgs} salva={salva} elimina={async (x) => { await magazzino.elimina(x); setPgs((l) => (l ?? []).filter((p) => p.id !== x)); }} />;
}

function Elenco({ pgs, salva, elimina }: { pgs: Personaggio[]; salva: (p: Personaggio) => Promise<void>; elimina: (id: string) => Promise<void> }) {
  const [nome, setNome] = useState("");
  const [giocatore, setGiocatore] = useState("");
  const [popolo, setPopolo] = useState(archivio.popoli[0].id);
  const [errore, setErrore] = useState("");

  const crea = async () => {
    const pg = nuovoPersonaggio({ id: crypto.randomUUID(), nome: nome.trim() || "Senza nome", popolo, giocatore: giocatore.trim() || undefined });
    await salva(pg);
    location.hash = `#/pg/${pg.id}`;
  };

  return (
    <div className="pagina">
      <header className="testata">
        <div>
          <div className="marchio">ERYDA</div>
          <h1>I personaggi</h1>
        </div>
      </header>

      <div className="elenco-pg">
        {pgs.map((p) => {
          const v = valori(p);
          const pop = archivio.popoli.find((x) => x.id === p.popolo)?.nome;
          return (
            <div key={p.id} className="riquadro pg-card" onClick={() => (location.hash = `#/pg/${p.id}`)}>
              <h3>{pop} · livello {v.livello}</h3>
              <div style={{ fontFamily: "var(--titoli)", fontSize: "1.3rem", margin: "6px 0" }}>{p.nome}</div>
              <div className="tenue piccolo">{p.giocatore ? `di ${p.giocatore} · ` : ""}{v.puntiRicevuti - v.puntiSpesi} punti da spendere</div>
              <div style={{ display: "flex", gap: 6, marginTop: 10 }} onClick={(e) => e.stopPropagation()}>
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
            <label className="campo">Giocatore<input type="text" value={giocatore} onChange={(e) => setGiocatore(e.target.value)} /></label>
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
      <p className="tenue piccolo" style={{ marginTop: 24 }}>
        I personaggi sono salvati in questo browser. Esportali in un file per non perderli o per spostarli su un altro dispositivo.
      </p>
    </div>
  );
}
