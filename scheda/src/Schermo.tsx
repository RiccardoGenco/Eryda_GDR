// Lo schermo rapido: le regole che servono al tavolo, con i numeri del personaggio già calcolati.
// I testi vengono da dati/schermo.json, le tabelle dall'archivio.
import { archivio as A, MODI } from "@eryda/regole";
import { useState, type ReactNode } from "react";
import type { Ctx } from "./Scheda";

type Riga = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Colonne = [string, (r: Riga) => ReactNode, string?][];
const segno = (n: unknown) => (typeof n === "number" ? (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0") : String(n ?? "—").replace("-", "−"));

const TABELLE: Record<string, { titolo: string; righe: Riga[]; colonne: Colonne }> = {
  difficolta: { titolo: "Difficoltà", righe: A.difficolta, colonne: [["Difficoltà", (r) => r.nome], ["Mod.", (r) => segno(r.modificatore), "num"]] },
  livelli_promessa: { titolo: "Livelli della promessa", righe: A.livelliPromessa, colonne: [["Livello", (r) => r.nome], ["Cosa impegna", (r) => r.impegna], ["Esempio", (r) => r.esempio]] },
  azioni: { titolo: "Punti azione", righe: A.azioni, colonne: [["Azione", (r) => r.azione], ["Punti", (r) => r.punti_azione, "num"], ["Nota", (r) => r.nota]] },
  manovre: { titolo: "Manovre (2 punti, contrastate)", righe: A.manovre, colonne: [["Manovra", (r) => r.nome], ["Chi attacca / chi difende", (r) => `${r.attacco} contro ${r.difesa}`], ["Se riesce", (r) => r.effetto]] },
  condizioni: { titolo: "Condizioni", righe: A.condizioni, colonne: [["Condizione", (r) => r.nome], ["Effetto", (r) => r.effetto], ["Finisce", (r) => r.fine]] },
  ferite_gravi: { titolo: "Ferite gravi (2d6)", righe: A.feriteGravi, colonne: [["2d6", (r) => r.tiro, "num"], ["Ferita", (r) => r.nome], ["Effetto", (r) => r.effetto]] },
  gradini_r: { titolo: "Gradini R", righe: A.gradiniR as unknown as Riga[], colonne: [["R", (r) => r.r, "num"], ["Malus", (r) => (r.trucchetto ? "—" : segno(r.malus_attivazione)), "num"], ["Dadi guida", (r) => (r.trucchetto ? "1d6" : r.dadi_guida), "num"], ["Costo", (r) => r.costo_riserva, "num"]] },
  modificatori_attivazione: { titolo: "Situazioni (attivazione)", righe: A.modificatoriAttivazione, colonne: [["Situazione", (r) => r.situazione], ["Mod.", (r) => segno(r.modificatore), "num"]] },
};

const norma = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function Schermo({ v, d }: Ctx) {
  const [q, setQ] = useState("");
  const parole = norma(q).split(/\s+/).filter(Boolean);
  const trova = (t: string) => parole.every((p) => norma(t).includes(p));
  const testoTabella = (id: string) => TABELLE[id] ? TABELLE[id].righe.map((r) => TABELLE[id].colonne.map(([, f]) => String(f(r) ?? "")).join(" ")).join(" ") : "";
  const sezioni = A.schermo.filter((s) => !parole.length || trova(`${s.titolo} ${s.testo.join(" ")} ${(s.tabelle ?? []).map(testoTabella).join(" ")}`));

  return (
    <div className="griglia schermo">
      <section className="riquadro">
        <h2>I tuoi numeri</h2>
        <div className="numeri-rapidi">
          <Numero n="Iniziativa" v={`${d.iniziativa.dadi}d6${d.iniziativa.modificatore ? ` ${segno(d.iniziativa.modificatore)}` : ""}`} />
          <Numero n="Movimento" v={`${d.movimento} m`} />
          <Numero n="Schermo fisico" v={d.schermoFisico.migliore} />
          {MODI.map((m) => <Numero key={m} n={`Schermo magico · ${A.modi.find((x) => x.id === m)?.nome}`} v={d.schermoMagico[m]} />)}
          <Numero n="Punti vita" v={`${d.puntiVita} · svieni 0 · grave ${d.soglie.feritaGrave} · morte ${d.soglie.morte}`} />
          <Numero n="Tempra" v={d.tempra} />
          {d.riserva !== null && <Numero n="Riserva" v={d.riserva} />}
          <Numero n="Determinazione" v={`${d.determinazione.utilizzabili} caselle prima dell'ossessione`} />
          {d.armi.map((w) => <Numero key={w.id} n={w.nome} v={`${w.valore} · ${w.dadi}d6 (+${v.attacco} Attacco)`} />)}
          {d.magia && MODI.map((m) => <Numero key={m} n={`Attivazione · ${A.modi.find((x) => x.id === m)?.nome}`} v={`${d.magia!.attivazione[m]} · fino a R ${d.magia!.rMassimo}`} />)}
        </div>
      </section>

      <div className="non-stampare">
        <input type="search" placeholder="cerca nelle regole: critico, afferrare, riserva, sanguinante…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: "100%" }} />
        <nav className="indice-schermo">
          {sezioni.map((s) => <a key={s.id} href={`#schermo-${s.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(`schermo-${s.id}`)?.scrollIntoView({ behavior: "smooth" }); }}>{s.titolo}</a>)}
        </nav>
      </div>

      <div className="griglia g2">
        {sezioni.map((s) => (
          <section key={s.id} id={`schermo-${s.id}`} className="riquadro">
            <h2>{s.titolo}</h2>
            <div className="tenue piccolo" style={{ textAlign: "center" }}>capitol{s.capitoli.length > 1 ? "i" : "o"} {s.capitoli.join(", ")}</div>
            <ul className="regole-rapide">{s.testo.map((t, i) => <li key={i} className={parole.length && trova(t) ? "evidenzia" : ""}>{t}</li>)}</ul>
            {(s.tabelle ?? []).map((id) => {
              const t = TABELLE[id];
              if (!t) return null;
              return (
                <table key={id}>
                  <caption>{t.titolo}</caption>
                  <thead><tr>{t.colonne.map(([n, , c]) => <th key={n} className={c}>{n}</th>)}</tr></thead>
                  <tbody>
                    {t.righe.map((r, i) => {
                      const celle = t.colonne.map(([, f]) => f(r));
                      const hit = parole.length > 0 && trova(celle.map(String).join(" "));
                      return <tr key={i} className={hit ? "evidenzia" : ""}>{celle.map((c, j) => <td key={j} className={t.colonne[j][2]}>{c}</td>)}</tr>;
                    })}
                  </tbody>
                </table>
              );
            })}
          </section>
        ))}
        {!sezioni.length && <p className="tenue">Niente trovato.</p>}
      </div>
    </div>
  );
}

function Numero({ n, v }: { n: string; v: ReactNode }) {
  return <div className="numero-rapido"><span className="tenue piccolo">{n}</span><b>{v}</b></div>;
}
