import { archivio, derivati, valori, type Derivati, type Personaggio, type Valori } from "@eryda/regole";
import { useMemo, useState } from "react";
import { esportaFile } from "./magazzino";
import { Schermo } from "./Schermo";
import { Abilita, Combattimento, Crescita, Equipaggiamento, Magia, Personaggio as SezPersonaggio, Promesse } from "./sezioni";

export interface Ctx {
  pg: Personaggio;
  v: Valori;
  d: Derivati;
  aggiorna: (f: (pg: Personaggio) => Personaggio) => void;
}

const SCHEDE = [
  ["personaggio", "Personaggio"],
  ["combattimento", "Combattimento"],
  ["abilita", "Abilità"],
  ["magia", "Magia"],
  ["promesse", "Promesse"],
  ["equipaggiamento", "Equipaggiamento"],
  ["schermo", "Schermo rapido"],
  ["crescita", "Crescita"],
] as const;
type Id = (typeof SCHEDE)[number][0];

export function Scheda({ pg, salva }: { pg: Personaggio; salva: (pg: Personaggio) => Promise<void> }) {
  const [scheda, setScheda] = useState<Id>(pg.registro.length ? "personaggio" : "crescita");
  const v = useMemo(() => valori(pg), [pg]);
  const d = useMemo(() => derivati(pg, archivio, v), [pg, v]);
  const ctx: Ctx = { pg, v, d, aggiorna: (f) => salva(f(pg)) };
  const popolo = archivio.popoli.find((p) => p.id === pg.popolo)?.nome;
  const segno = archivio.segni.find((s) => s.id === pg.segno);

  const sezione = (id: Id) => {
    switch (id) {
      case "personaggio": return <SezPersonaggio {...ctx} />;
      case "combattimento": return <Combattimento {...ctx} />;
      case "abilita": return <Abilita {...ctx} />;
      case "magia": return <Magia {...ctx} />;
      case "promesse": return <Promesse {...ctx} />;
      case "equipaggiamento": return <Equipaggiamento {...ctx} />;
      case "schermo": return <Schermo {...ctx} />;
      case "crescita": return <Crescita {...ctx} />;
    }
  };

  return (
    <div className="pagina">
      <header className="testata">
        <a href="#" className="bottone non-stampare">← Personaggi</a>
        <div>
          <div className="marchio">ERYDA · SCHEDA DEL PERSONAGGIO</div>
          <h1>{pg.nome}</h1>
          <div className="tenue">
            {popolo} · livello {v.livello}{segno ? ` · nato sotto ${segno.titolo}` : ""}{pg.giocatore ? ` · ${pg.giocatore}` : ""}
          </div>
        </div>
        <div className="spazio" />
        <div className="medaglione cera non-stampare" title="Punti di crescita da spendere">
          <div className="v">{d.puntiDisponibili}</div>
          <div className="n">punti</div>
        </div>
        <button className="bottone" onClick={() => esportaFile(pg)}>Esporta</button>
        <button className="bottone" onClick={() => window.print()}>Stampa</button>
      </header>

      <nav className="schede">
        {SCHEDE.map(([id, nome]) => (
          <button key={id} className={scheda === id ? "attiva" : ""} onClick={() => setScheda(id)}>{nome}</button>
        ))}
      </nav>

      <div className="non-stampare">{sezione(scheda)}</div>

      {/* in stampa escono tutte le sezioni, una dopo l'altra */}
      <div className="solo-stampa">
        {SCHEDE.filter(([id]) => id !== "crescita" && id !== "schermo").map(([id]) => (
          <div key={id} className={id === "personaggio" ? "" : "sezione-stampa"}>{sezione(id)}</div>
        ))}
      </div>
    </div>
  );
}
