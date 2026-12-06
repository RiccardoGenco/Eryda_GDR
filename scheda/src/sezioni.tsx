import {
  acquista,
  pagaCosto,
  bozza,
  conferma,
  stessoAcquisto,
  togli,
  togliUltima,
  archivio as A,
  chiaveAbilita,
  ELEMENTI,
  grado,
  MODI,
  opzioni,
  postiGratuiti,
  type Acquisto,
  type ModoId,
  type Personaggio as PG,
  type Promessa,
} from "@eryda/regole";
import { useState, type ReactNode } from "react";
import type { Ctx } from "./Scheda";
import { immagineRidotta } from "./magazzino";
import { ImmaginePopolo, SceltaPopolo } from "./SceltaPopolo";
import { Ricerca, type VoceRicerca } from "./componenti/Ricerca";
import { ColpoSubito, TiroAttacco } from "./TiroAttacco";

const nomeEl = (id: string) => A.elementi.find((e) => e.id === id)?.nome ?? id;
const nomeModo = (id: string) => A.modi.find((m) => m.id === id)?.nome ?? id;
const segnoMeno = (n: number) => (n < 0 ? `−${-n}` : n > 0 ? `+${n}` : "0");
const ROMANI = ["0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI"];

function Riquadro({ titolo, children, style }: { titolo?: string; children: ReactNode; style?: React.CSSProperties }) {
  return (
    <section className="riquadro" style={style}>
      {titolo && <h2>{titolo}</h2>}
      <div style={{ marginTop: titolo ? 10 : 0 }}>{children}</div>
    </section>
  );
}

function Medaglione({ v, n, s, cera }: { v: ReactNode; n: string; s?: string; cera?: boolean }) {
  return (
    <div className={`medaglione${cera ? " cera" : ""}`}>
      <div className="v">{v}</div>
      <div className="n">{n}</div>
      {s && <div className="s">{s}</div>}
    </div>
  );
}

function SimboloElemento({ id }: { id: string }) {
  // i triangoli alchemici: fuoco ▲, acqua ▼, aria ▲ barrato, terra ▼ barrato
  const su = id === "istinto" || id === "mente";
  const barra = id === "mente" || id === "corpo";
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" style={{ verticalAlign: "-3px", marginRight: 6 }}>
      <path d={su ? "M10 2 L18 17 H2 Z" : "M10 18 L18 3 H2 Z"} fill="none" stroke="currentColor" strokeWidth="1.5" />
      {barra && <line x1="5" x2="15" y1={su ? 12 : 8} y2={su ? 12 : 8} stroke="currentColor" strokeWidth="1.5" />}
    </svg>
  );
}

// ------------------------------------------------------------------ Personaggio
export function Personaggio({ pg, v, d, aggiorna }: Ctx) {
  const set = (patch: Partial<PG>) => aggiorna((p) => ({ ...p, ...patch }));
  const setStato = (patch: Partial<PG["stato"]>) => aggiorna((p) => ({ ...p, stato: { ...p.stato, ...patch } }));
  const [finestraPopolo, setFinestraPopolo] = useState(false);
  const [avvisoPopolo, setAvvisoPopolo] = useState("");
  const popolo = A.popoli.find((p) => p.id === pg.popolo);
  const scegliPopolo = (id: string) => {
    // le pose del vecchio popolo vanno tolte prima (in bozza si tolgono in Crescita)
    const pose = pg.registro.filter((r) => r.acquisto.tipo === "posa" && A.pose.find((x) => x.id === (r.acquisto as { chiave: string }).chiave)?.popolo === pg.popolo);
    if (pose.length) {
      setAvvisoPopolo(pose.some((r) => r.confermata)
        ? "Hai già confermato una posa del tuo popolo: il popolo non si può più cambiare."
        : "Prima togli in Crescita le pose del popolo che hai in bozza.");
      setFinestraPopolo(false);
      return;
    }
    set({ popolo: id });
    setAvvisoPopolo("");
    setFinestraPopolo(false);
  };
  const segno = A.segni.find((s) => s.id === pg.segno) as (typeof A.segni)[number] & { elemento?: string; modo?: string } | undefined;

  return (
    <div className="griglia">
      <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
        <Ritratto pg={pg} livello={v.livello} onChange={(ritratto) => set({ ritratto })} />
        <Riquadro titolo="Chi è" style={{ flex: 1, minWidth: 300 }}>
          <div className="griglia g2" style={{ gap: 10 }}>
            <label className="campo">Nome<input type="text" value={pg.nome} onChange={(e) => set({ nome: e.target.value })} /></label>
            <label className="campo">Giocatore<input type="text" value={pg.giocatore ?? ""} onChange={(e) => set({ giocatore: e.target.value })} /></label>
            <div className="campo">
              <span className="tenue piccolo">Popolo</span>
              <button className="bottone scelta-popolo" title="Apri la scheda dei popoli" onClick={() => setFinestraPopolo(true)}>
                {popolo && <ImmaginePopolo popolo={popolo} />}
                <span>{popolo?.nome ?? "scegli"}<br /><span className="tenue piccolo">cambia o leggi i popoli</span></span>
              </button>
            </div>
            <label className="campo">Segno (uno dei Dodici)
              <select value={pg.segno ?? ""} onChange={(e) => set({ segno: e.target.value || undefined })}>
                <option value="">—</option>
                {A.segni.map((s) => <option key={s.id} value={s.id}>{s.titolo}</option>)}
              </select>
            </label>
          </div>
          {avvisoPopolo && <p className="errore piccolo">{avvisoPopolo}</p>}
          {finestraPopolo && <SceltaPopolo pg={pg} onScegli={scegliPopolo} onChiudi={() => setFinestraPopolo(false)} />}
          <label className="campo" style={{ marginTop: 10 }}>Origine: chi era prima del prologo
            <input type="text" value={pg.origine ?? ""} onChange={(e) => set({ origine: e.target.value })} />
          </label>
          <div className="campo" style={{ marginTop: 10 }}>
            <span className="tenue piccolo">Due abilità a +1 concesse dal Master per l'origine (gratis)</span>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {[0, 1].map((i) => {
                const o = pg.abilitaOrigine[i];
                const ab = A.abilita.find((a) => a.id === o?.abilita);
                const cambia = (val: { abilita: string; specializzazione?: string } | null) => {
                  const l = [...pg.abilitaOrigine];
                  if (val) l[i] = val; else l.splice(i, 1);
                  set({ abilitaOrigine: l.filter(Boolean) });
                };
                return (
                  <span key={i} style={{ display: "flex", gap: 4 }}>
                    <select value={o?.abilita ?? ""} onChange={(e) => cambia(e.target.value ? { abilita: e.target.value } : null)}>
                      <option value="">—</option>
                      {A.abilita.filter((a) => a.categoria !== "magia").map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
                    </select>
                    {ab?.multipla && (
                      <input type="text" placeholder={ab.specializzazione === "lingua" ? "quale lingua" : "quale mestiere"} value={o?.specializzazione ?? ""}
                        onChange={(e) => cambia({ abilita: ab.id, specializzazione: e.target.value })} style={{ width: 130 }} />
                    )}
                  </span>
                );
              })}
            </div>
          </div>
        </Riquadro>
      </div>

      <div className="griglia g2">
        <Riquadro titolo="Elementi e Modi">
          <div className="medaglioni">
            {ELEMENTI.map((e) => <Medaglione key={e} v={v.elementi[e]} n={nomeEl(e)} s={A.elementi.find((x) => x.id === e)!.simbolo} />)}
          </div>
          <div className="medaglioni" style={{ marginTop: 10 }}>
            {MODI.map((m) => <Medaglione key={m} cera v={v.modi[m]} n={nomeModo(m)} s={A.modi.find((x) => x.id === m)!.qualita} />)}
          </div>
          <p className="tenue piccolo">Si alzano nella scheda Crescita. Ogni test: Elemento + Modo + abilità + difficoltà, con 2d6 sotto il valore.</p>
        </Riquadro>

        <Riquadro titolo="La ruota dei Dodici">
          <div className="dodici">
            <span />
            {MODI.map((m) => <span key={m} className="intest">{nomeModo(m)}</span>)}
            {ELEMENTI.map((e) => (
              <Riga key={e}>
                <span className="intest" style={{ alignSelf: "center", textAlign: "left" }}><SimboloElemento id={e} />{nomeEl(e)}</span>
                {MODI.map((m) => {
                  const dio = (A.segni as { id: string; titolo: string; elemento?: string; modo?: string }[]).find((s) => s.elemento === e && s.modo === m);
                  return (
                    <div key={m} className={`cella${segno && dio?.id === segno.id ? " mio" : ""}`}>
                      <b>{d.griglia[e][m]}</b>
                      <span>{dio?.titolo}</span>
                    </div>
                  );
                })}
              </Riga>
            ))}
          </div>
          <p className="tenue piccolo">Elemento + Modo, la base di ogni test. Corrispondenza con i Dodici: proposta, da confermare.</p>
        </Riquadro>
      </div>

      <div className="griglia g2">
        <Riquadro titolo="Punti vita, Tempra, riserva">
          <Barra classe="" nome="Punti vita" max={d.puntiVita} ora={pg.stato.puntiVita} min={d.soglie.morte} onChange={(n) => setStato({ puntiVita: n })} />
          <Barra classe="tempra" nome="Tempra" max={d.tempra} ora={pg.stato.tempra} min={0} onChange={(n) => setStato({ tempra: n })} />
          {d.riserva !== null && <Barra classe="riserva" nome="Riserva" max={d.riserva} ora={pg.stato.riserva} min={0} onChange={(n) => setStato({ riserva: n })} />}
          <p className="tenue piccolo">
            A 0 punti vita si sviene; a {d.soglie.feritaGrave} ferita grave; a {d.soglie.morte} si muore. Una notte di riposo: +{d.recuperoNottePv} punti vita.
            La Tempra torna di 1 all'ora, solo a riposo. La riserva si ricarica con una notte di sonno.
          </p>
          <button className="bottone piccolo" onClick={() => setStato({ puntiVita: undefined, tempra: undefined, riserva: undefined })}>Tutto al massimo</button>
        </Riquadro>
        <Determinazione pg={pg} d={d} onChange={(n) => setStato({ caselleImpegnate: n })} />
      </div>

      <div className="griglia g3">
        <Riquadro titolo="Aspetto"><textarea value={pg.aspetto ?? ""} onChange={(e) => set({ aspetto: e.target.value })} /></Riquadro>
        <Riquadro titolo="Storia"><textarea value={pg.storia ?? ""} onChange={(e) => set({ storia: e.target.value })} /></Riquadro>
        <Riquadro titolo="Note"><textarea value={pg.note ?? ""} onChange={(e) => set({ note: e.target.value })} /></Riquadro>
      </div>
    </div>
  );
}

const Riga = ({ children }: { children: ReactNode }) => <>{children}</>;

function Ritratto({ pg, livello, onChange }: { pg: PG; livello: number; onChange: (r: string | undefined) => void }) {
  const [errore, setErrore] = useState("");
  return (
    <div className="carta">
      <div className="numero">{ROMANI[Math.min(livello, 21)]}</div>
      <label className="immagine" title="Carica un ritratto">
        {pg.ritratto ? <img src={pg.ritratto} alt={`Ritratto di ${pg.nome}`} /> : <span className="tenue piccolo non-stampare" style={{ padding: 12 }}>Tocca per caricare un ritratto, oppure disegnalo sulla stampa</span>}
        <input type="file" accept="image/*" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try { onChange(await immagineRidotta(f)); setErrore(""); } catch (err) { setErrore((err as Error).message); }
        }} />
      </label>
      <div className="nome">{pg.nome}</div>
      {errore && <div className="errore piccolo">{errore}</div>}
      {pg.ritratto && <button className="bottone piccolo non-stampare" onClick={() => onChange(undefined)}>Togli ritratto</button>}
    </div>
  );
}

function Barra({ nome, max, ora, min, onChange, classe }: { nome: string; max: number; ora?: number; min: number; onChange: (n: number) => void; classe: string }) {
  const val = ora ?? max;
  const pct = Math.max(0, Math.min(100, (val / Math.max(1, max)) * 100));
  return (
    <div className={`barra ${classe}`}>
      <span>{nome}</span>
      <div className="traccia"><div className="pieno" style={{ width: `${pct}%` }} /></div>
      <span style={{ display: "flex", gap: 4, alignItems: "center" }}>
        <button className="bottone piccolo non-stampare" onClick={() => onChange(Math.max(min, val - 1))}>−</button>
        <input type="number" value={val} style={{ width: 56, textAlign: "center" }} onChange={(e) => onChange(Number(e.target.value))} />
        <span className="tenue">/ {max}</span>
        <button className="bottone piccolo non-stampare" onClick={() => onChange(Math.min(max, val + 1))}>+</button>
      </span>
    </div>
  );
}

function Candela({ impegnata, oltre, onClick, n }: { impegnata: boolean; oltre: boolean; onClick: () => void; n: number }) {
  const h = impegnata ? 18 : 40;
  return (
    <button className={`candela${oltre ? " oltre" : ""}`} onClick={onClick} title={`Casella ${n}${impegnata ? ": impegnata" : ""}`}>
      <svg viewBox="0 0 34 70">
        {!impegnata && (
          <>
            <ellipse cx="17" cy={68 - h - 14} rx="7" ry="10" fill="#d99a3d" opacity="0.18" />
            <path d={`M17 ${68 - h - 20} C 21 ${68 - h - 12}, 21 ${68 - h - 6}, 17 ${68 - h - 3} C 13 ${68 - h - 6}, 13 ${68 - h - 12}, 17 ${68 - h - 20} Z`} fill="#e8b25a" />
            <path d={`M17 ${68 - h - 13} C 19 ${68 - h - 8}, 18 ${68 - h - 5}, 17 ${68 - h - 4} C 16 ${68 - h - 5}, 15 ${68 - h - 8}, 17 ${68 - h - 13} Z`} fill="#fff3d0" />
          </>
        )}
        <line x1="17" x2="17" y1={68 - h - 3} y2={68 - h} stroke="#2a2018" strokeWidth="1.5" />
        <rect x="10" y={68 - h} width="14" height={h} rx="2" fill={impegnata ? "#8e2a24" : "#efe3c8"} />
        <path d={`M10 ${68 - h + 3} q3 6 5 0 q2 9 5 2 q2 4 4 -1`} fill="none" stroke={impegnata ? "#b8453b" : "#c9b994"} strokeWidth="2" />
        <rect x="6" y="66" width="22" height="3" rx="1" fill="#6b4b24" />
      </svg>
    </button>
  );
}

function Determinazione({ pg, d, onChange }: { pg: PG; d: Ctx["d"]; onChange: (n: number) => void }) {
  const D = d.determinazione;
  const promesse = pg.promesse.filter((p) => p.stato === "attiva").reduce((s, p) => s + p.caselle, 0);
  return (
    <Riquadro titolo="Determinazione">
      <div className="candele">
        {Array.from({ length: D.caselle }, (_, i) => (
          <Candela key={i} n={i + 1} impegnata={i < D.impegnate} oltre={i >= D.utilizzabili} onClick={() => onChange(i < D.impegnate ? i : i + 1)} />
        ))}
      </div>
      <p className="piccolo">
        Il Cuore ({D.utilizzabili}) è il limite: impegnate <b>{D.impegnate}</b> di {D.caselle}. Si recupera 1 casella ogni {D.recuperoGiorni} giorni.
        {D.ossessione && <b className="errore"> Ossessione: hai impegnato più del tuo Cuore.</b>}
      </p>
      {promesse !== D.impegnate && promesse > 0 && <p className="avviso piccolo">Le promesse attive valgono {promesse} caselle.</p>}
      <p className="tenue piccolo">Una casella: +2 a un test; i dadi dell'arma contano di nuovo; punti vita temporanei pari al Corpo o +2 allo Schermo magico; un gradino di R in più.</p>
    </Riquadro>
  );
}

// ------------------------------------------------------------------ Combattimento
export function Combattimento({ pg, v, d, aggiorna }: Ctx) {
  const eq = pg.equipaggiamento;
  const setEq = (patch: Partial<PG["equipaggiamento"]>) => aggiorna((p) => ({ ...p, equipaggiamento: { ...p.equipaggiamento, ...patch } }));
  const setStato = (patch: Partial<PG["stato"]>) => aggiorna((p) => ({ ...p, stato: { ...p.stato, ...patch } }));
  const poseComuni = A.pose.filter((p) => !p.popolo);
  const posePopolo = A.pose.filter((p) => v.pose.includes(p.id));
  const posaAttiva = A.pose.find((p) => p.id === pg.stato.posaAttiva);

  return (
    <div className="griglia">
      <Riquadro titolo="In combattimento">
        <div className="medaglioni">
          <Medaglione cera v={v.attacco} n="Attacco" s="dadi in più" />
          <Medaglione cera v={v.difesa} n="Difesa" s="dadi in meno subiti" />
          <Medaglione cera v={v.agilita} n="Agilità" />
          <Medaglione v={`${d.iniziativa >= 0 ? "+" : ""}${d.iniziativa}`} n="Iniziativa" s="1d6 + questo" />
          <Medaglione v={d.movimento} n="Movimento" s="metri a round" />
          <Medaglione v={d.schermoFisico.migliore} n="Schermo fisico" s="il migliore" />
        </div>
        <table style={{ marginTop: 12 }}>
          <thead><tr><th>Schermo fisico</th><th className="num">Valore</th><th>Schermo magico (Fermezza + Modo)</th><th className="num">Valore</th></tr></thead>
          <tbody>
            <tr><td>Schivata + Agilità</td><td className="num">{d.schermoFisico.schivata}</td><td>Azione: sfuggire (fulmini, fuoco, proiettili)</td><td className="num">{d.schermoMagico.azione}</td></tr>
            <tr><td>Parata con Scherma + Agilità</td><td className="num">{d.schermoFisico.parataScherma}</td><td>Resistenza: sopportare (veleni, gelo, maledizioni)</td><td className="num">{d.schermoMagico.resistenza}</td></tr>
            <tr><td>Parata con Armi pesanti + Agilità</td><td className="num">{d.schermoFisico.parataArmiPesanti}</td><td>Percezione: vedere l'inganno (illusioni, charme)</td><td className="num">{d.schermoMagico.percezione}</td></tr>
          </tbody>
        </table>
        <p className="tenue piccolo">4 punti azione a round. Attaccare 2, muoversi 1, cambiare posa 1. Si colpisce con 2d6 sotto il valore meno lo Schermo del bersaglio; 1-1 è critico, 6-6 fallisce sempre.</p>
      </Riquadro>

      <Riquadro titolo="Armi">
        <table>
          <thead><tr><th>Arma</th><th className="num">Valore</th><th className="num">Dadi</th><th>Abilità</th><th>Proprietà</th><th /></tr></thead>
          <tbody>
            {d.armi.map((w, i) => (
              <tr key={i}>
                <td>{w.nome}</td><td className="num"><b>{w.valore}</b></td><td className="num">{w.dadi}d6</td>
                <td>{A.abilita.find((a) => a.id === w.abilita)?.nome} +{grado(v, w.abilita)}</td><td className="piccolo">{w.proprieta}</td>
                <td className="num non-stampare"><button className="bottone piccolo" onClick={() => setEq({ armi: eq.armi.filter((_, j) => j !== i) })}>×</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="non-stampare">
          <Ricerca segnaposto="aggiungi un'arma: cerca per nome, abilità, proprietà…" onScegli={(id) => setEq({ armi: [...eq.armi, id] })}
            voci={A.armi.map((w) => {
              const ab = A.abilita.find((a) => a.id === w.abilita)?.nome ?? w.abilita;
              return { id: w.id, testo: w.nome, gruppo: ab, dettaglio: [`${w.dadi}d6`, w.mani && `${w.mani} mano/i`, w.proprieta].filter(Boolean).join(" · "), destra: w.prezzo ?? "" };
            }).sort((a, b) => a.gruppo.localeCompare(b.gruppo))} />
        </div>
        <p className="tenue piccolo">Valore = Istinto + Azione (Percezione per Tiro) + abilità + talenti. Dadi = arma + Attacco + talenti; danno = margine + dadi.</p>
      </Riquadro>

      <div className="griglia g2 non-stampare">
        <Riquadro titolo="Tiro d'attacco"><TiroAttacco pg={pg} v={v} d={d} aggiorna={aggiorna} /></Riquadro>
        <Riquadro titolo="Colpo subito"><ColpoSubito pg={pg} v={v} d={d} aggiorna={aggiorna} /></Riquadro>
      </div>

      <div className="griglia g2">
        <Riquadro titolo="Armatura e scudo">
          <label className="campo">Armatura
            <select value={eq.armatura ?? ""} onChange={(e) => setEq({ armatura: e.target.value || undefined })}>
              <option value="">Nessuna</option>
              {A.armature.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </select>
          </label>
          {d.armatura && (
            <>
              <p>Blocca tutto sotto <b>{d.armatura.soglia}</b>; tra {d.armatura.soglia} e {d.armatura.massimo} perde punti armatura; oltre {d.armatura.massimo} il resto passa a te. {d.armatura.limite !== "nessuno" && <span className="tenue">Limite: {d.armatura.limite}.</span>}</p>
              <Barra classe="tempra" nome="Punti armatura" max={d.armatura.puntiArmatura} ora={pg.stato.puntiArmatura} min={0} onChange={(n) => setStato({ puntiArmatura: n })} />
            </>
          )}
          <label className="campo" style={{ marginTop: 8 }}>Scudo
            <select value={eq.scudo ?? ""} onChange={(e) => setEq({ scudo: e.target.value || undefined })}>
              <option value="">Nessuno</option>
              {A.scudi.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </select>
          </label>
          {d.scudo && <p>Chi ti attacca ha <b>{segnoMeno(d.scudo.malusAttaccante)}</b>.</p>}
        </Riquadro>

        <Riquadro titolo="Pose">
          <label className="campo">Posa che tieni
            <select value={pg.stato.posaAttiva ?? "neutra"} onChange={(e) => setStato({ posaAttiva: e.target.value })}>
              <optgroup label="Pose del tuo popolo">{posePopolo.map((p) => <option key={p.id} value={p.id}>{p.nome} ({p.livello})</option>)}</optgroup>
              <optgroup label="Pose di tutti">{poseComuni.map((p) => <option key={p.id} value={p.id}>{p.nome} ({p.livello})</option>)}</optgroup>
            </select>
          </label>
          {posaAttiva && <p><b>{posaAttiva.nome}:</b> {posaAttiva.effetto} <span className="tenue">Prezzo: {posaAttiva.prezzo}.</span></p>}
          <h3 style={{ marginTop: 10 }}>Del tuo popolo</h3>
          {posePopolo.length ? posePopolo.map((p) => <p key={p.id} className="piccolo"><b>{p.nome}</b> ({p.livello}, {p.ruolo}): {p.effetto}</p>)
            : <p className="tenue piccolo">Nessuna ancora: la posa base si sceglie in Crescita.</p>}
          <p className="tenue piccolo">Una posa alla volta; cambiarla costa 1 punto azione. Avanzate: 1 Tempra a round; mortali: 1 punto vita.</p>
        </Riquadro>
      </div>

      <div className="griglia g2">
        <Riquadro titolo="Condizioni">
          <div style={{ display: "grid", gap: 4 }}>
            {A.condizioni.map((c) => (
              <label key={c.id} className="piccolo" title={`${c.effetto}. Finisce: ${c.fine}`}>
                <input type="checkbox" checked={pg.stato.condizioni.includes(c.id)}
                  onChange={(e) => setStato({ condizioni: e.target.checked ? [...pg.stato.condizioni, c.id] : pg.stato.condizioni.filter((x) => x !== c.id) })} />{" "}
                <b>{c.nome}</b> <span className="tenue">{c.effetto}</span>
              </label>
            ))}
          </div>
        </Riquadro>
        <FeriteGravi pg={pg} setStato={setStato} />
      </div>
    </div>
  );
}

function FeriteGravi({ pg, setStato }: { pg: PG; setStato: (p: Partial<PG["stato"]>) => void }) {
  const [nuova, setNuova] = useState("");
  return (
    <Riquadro titolo="Ferite gravi">
      {pg.stato.feriteGravi.length === 0 && <p className="tenue piccolo">Nessuna. A −Corpo punti vita si tira 2d6 sulla tabella delle ferite gravi.</p>}
      {pg.stato.feriteGravi.map((f, i) => (
        <p key={i} className="piccolo">
          <b>{f.nome}</b>: {f.effetto}{" "}
          <button className="bottone piccolo non-stampare" onClick={() => setStato({ feriteGravi: pg.stato.feriteGravi.filter((_, j) => j !== i) })}>guarita</button>
        </p>
      ))}
      <div className="non-stampare" style={{ display: "flex", gap: 6 }}>
        <input type="text" placeholder="ferita ed effetto" value={nuova} onChange={(e) => setNuova(e.target.value)} style={{ flex: 1 }} />
        <button className="bottone piccolo" disabled={!nuova.trim()} onClick={() => {
          const [nome, ...resto] = nuova.split(":");
          setStato({ feriteGravi: [...pg.stato.feriteGravi, { nome: nome.trim(), effetto: resto.join(":").trim() }] });
          setNuova("");
        }}>Aggiungi</button>
      </div>
    </Riquadro>
  );
}

// ------------------------------------------------------------------ Abilità
export function Abilita({ pg, v }: Ctx) {
  const righe: { chiave: string; id: string; nome: string }[] = [];
  for (const a of A.abilita) {
    if (a.multipla) {
      const spec = Object.keys(v.abilita).filter((k) => k.startsWith(a.id + ":"));
      if (!spec.length) righe.push({ chiave: a.id, id: a.id, nome: a.nome });
      for (const k of spec) righe.push({ chiave: k, id: a.id, nome: `${a.nome} (${k.split(":")[1]})` });
    } else righe.push({ chiave: a.id, id: a.id, nome: a.nome });
  }
  const origine = new Set(pg.abilitaOrigine.map((o) => chiaveAbilita(o.abilita, o.specializzazione)));
  return (
    <Riquadro titolo="Abilità">
      <table>
        <thead><tr><th>Abilità</th><th>Test tipico</th><th className="num">Grado</th><th className="num">Valore</th><th>Talenti e tecniche</th></tr></thead>
        <tbody>
          {righe.map((r) => {
            const a = A.abilita.find((x) => x.id === r.id)!;
            const g = v.abilita[r.chiave] ?? 0;
            const tt = a.test_tipico;
            const val = tt && tt.elemento in v.elementi && tt.modo in v.modi
              ? v.elementi[tt.elemento as keyof typeof v.elementi] + v.modi[tt.modo as ModoId] + g : null;
            const serve = a.richiede_addestramento === "sempre" && g === 0;
            const tal = A.talentiAbilita.filter((t) => t.abilita === a.id && t.grado <= g && !t.effetti.tecnica).map((t) => t.testo);
            const tec = A.tecniche.filter((t) => t.abilita === a.id && v.tecniche.includes(t.id)).map((t) => t.nome);
            return (
              <tr key={r.chiave} className={g === 0 ? "spento" : ""}>
                <td>{r.nome}{origine.has(r.chiave) && <span className="etichetta" style={{ marginLeft: 6 }}>origine</span>}</td>
                <td className="piccolo">{tt ? `${tt.elemento === "forma" ? "Elemento della forma" : nomeEl(tt.elemento)} + ${tt.modo === "incantesimo" ? "Modo dell'incantesimo" : nomeModo(tt.modo)}` : "—"}</td>
                <td className="num">{g ? `+${g}` : "0"}</td>
                <td className="num"><b>{serve ? "—" : val ?? ""}</b></td>
                <td className="piccolo">{[...tal, ...tec].join("; ")}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="tenue piccolo">Valore = test tipico + grado; il Master può scegliere un altro Elemento o Modo. "—": senza l'abilità non si può tentare.</p>
    </Riquadro>
  );
}

// ------------------------------------------------------------------ Magia
export function Magia({ pg, v, d, aggiorna }: Ctx) {
  const m = d.magia;
  if (!m) return <Riquadro titolo="Magia"><p>Nessuna tradizione. Se il personaggio pratica la magia, sceglila nella scheda Crescita.</p></Riquadro>;
  const t = A.tradizioni.find((x) => x.id === m.tradizione)!;
  const noti = A.incantesimi.filter((i) => v.incantesimi.includes(i.id)).sort((a, b) => a.r - b.r || a.nome.localeCompare(b.nome));
  const tecniche = A.tecniche.filter((x) => x.tradizione === t.id && v.tecniche.includes(x.id));

  const lancia = (costo: number) =>
    aggiorna((p) => {
      const r = pagaCosto(p.stato, d, costo);
      return { ...p, stato: { ...p.stato, riserva: r.riserva, tempra: r.tempra, puntiVita: r.puntiVita } };
    });

  return (
    <div className="griglia">
      <Riquadro titolo={`Tradizione ${t.nome}`}>
        <div className="medaglioni">
          {MODI.map((mo) => <Medaglione key={mo} cera={mo === m.modoDominante} v={m.attivazione[mo]} n={`Attivazione ${nomeModo(mo)}`} s={mo === m.modoDominante ? "Modo dominante" : undefined} />)}
          <Medaglione v={d.riserva ?? 0} n="Riserva" s={`${nomeEl(m.fonte)} + Resistenza`} />
          <Medaglione v={`R ${m.rMassimo}`} n="Gradino massimo" s="oltre: determinazione" />
        </div>
        <p className="piccolo">
          Forma: {nomeEl(m.forma)} · grado +{m.grado} · dadi in più agli incantesimi: {m.dadiExtra}{m.dannoExtra ? ` · +${m.dannoExtra} al danno` : ""}
          {tecniche.length > 0 && <> · tecniche: {tecniche.map((x) => x.nome).join(", ")}</>}
        </p>
        <p className="tenue piccolo">L'incantesimo parte se 2d6 fa meno di attivazione − malus del gradino; il margine per il danno si conta senza malus, meno lo Schermo magico del bersaglio. Oltre la riserva si paga in Tempra, poi in punti vita.</p>
      </Riquadro>

      <Riquadro titolo="Incantesimi conosciuti">
        <table>
          <thead><tr><th className="num">R</th><th>Incantesimo</th><th>Tipo</th><th>Modo</th><th className="num">Parte sotto</th><th className="num">Costo</th><th>Dadi</th><th>Gittata · durata</th><th /></tr></thead>
          <tbody>
            {noti.map((i) => {
              const g = A.gradiniR.find((x) => x.r === i.r)!;
              const modo = (i.modo ?? m.modoDominante) as ModoId;
              return (
                <tr key={i.id} title={i.effetto} className={i.r > m.rMassimo ? "spento" : ""}>
                  <td className="num">{i.r}</td>
                  <td><b>{i.nome}</b><div className="tenue piccolo">{i.effetto}</div></td>
                  <td className="piccolo">{i.tipo}</td>
                  <td className="piccolo">{nomeModo(modo)}{!i.modo && " (dom.)"}</td>
                  <td className="num"><b>{m.attivazione[modo] + g.malus_attivazione}</b></td>
                  <td className="num">{g.costo_riserva}</td>
                  <td className="piccolo">{i.dadi ?? "—"}{i.dadi && m.dadiExtra ? ` +${m.dadiExtra}d6` : ""}</td>
                  <td className="piccolo">{i.gittata} · {i.durata}</td>
                  <td className="non-stampare">{g.costo_riserva > 0 && <button className="bottone piccolo" onClick={() => lancia(g.costo_riserva)}>Lancia</button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {noti.length === 0 && <p className="tenue">Nessuno: i trucchetti e gli incantesimi gratuiti si scelgono in Crescita.</p>}
      </Riquadro>
    </div>
  );
}

// ------------------------------------------------------------------ Promesse
export function Promesse({ pg, aggiorna }: Ctx) {
  const set = (l: Promessa[]) => aggiorna((p) => ({ ...p, promesse: l }));
  const cambia = (i: number, patch: Partial<Promessa>) => set(pg.promesse.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div className="griglia">
      <Riquadro titolo="Promesse, giuramenti, voti e patti">
        <table>
          <thead><tr><th>Livello</th><th>A chi</th><th>Cosa</th><th className="num">Caselle</th><th>Stato</th><th /></tr></thead>
          <tbody>
            {pg.promesse.map((x, i) => (
              <tr key={x.id}>
                <td><select value={x.livello} onChange={(e) => cambia(i, { livello: e.target.value })}>{A.livelliPromessa.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}</select></td>
                <td><input type="text" value={x.a_chi} onChange={(e) => cambia(i, { a_chi: e.target.value })} /></td>
                <td><input type="text" value={x.cosa} onChange={(e) => cambia(i, { cosa: e.target.value })} style={{ width: "100%" }} /></td>
                <td className="num"><input type="number" min={0} max={10} value={x.caselle} onChange={(e) => cambia(i, { caselle: Number(e.target.value) })} style={{ width: 52 }} /></td>
                <td><select value={x.stato} onChange={(e) => cambia(i, { stato: e.target.value as Promessa["stato"] })}><option value="attiva">attiva</option><option value="mantenuta">mantenuta</option><option value="violata">violata</option></select></td>
                <td className="non-stampare"><button className="bottone piccolo" onClick={() => set(pg.promesse.filter((_, j) => j !== i))}>×</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <button className="bottone non-stampare" style={{ marginTop: 8 }} onClick={() => set([...pg.promesse, { id: crypto.randomUUID(), livello: "promessa", a_chi: "", cosa: "", caselle: 1, stato: "attiva" }])}>+ Nuova promessa</button>
        <p className="tenue piccolo">Le promesse mantenute non danno contraccolpo: il prezzo sono le caselle. Chi viola una promessa subisce il contraccolpo del patto violato.</p>
      </Riquadro>
      <Riquadro titolo="I livelli della promessa">
        <table><tbody>{A.livelliPromessa.map((l) => <tr key={l.id}><td><b>{l.nome}</b></td><td>{l.impegna}</td><td className="tenue piccolo">{l.esempio}</td></tr>)}</tbody></table>
      </Riquadro>
    </div>
  );
}

// ------------------------------------------------------------------ Equipaggiamento
export function Equipaggiamento({ pg, aggiorna }: Ctx) {
  const eq = pg.equipaggiamento;
  const setEq = (patch: Partial<PG["equipaggiamento"]>) => aggiorna((p) => ({ ...p, equipaggiamento: { ...p.equipaggiamento, ...patch } }));
  const aggiungi = (nome: string) => {
    const i = eq.oggetti.findIndex((o) => o.nome.toLowerCase() === nome.toLowerCase());
    setEq({ oggetti: i >= 0 ? eq.oggetti.map((o, j) => (j === i ? { ...o, quantita: o.quantita + 1 } : o)) : [...eq.oggetti, { nome, quantita: 1 }] });
  };
  const tot = eq.monete.corone * 100 + eq.monete.scudi * 10 + eq.monete.chiodi;
  return (
    <div className="griglia g2">
      <Riquadro titolo="Borsa">
        <div className="medaglioni">
          {(["corone", "scudi", "chiodi"] as const).map((k) => (
            <label key={k} className="medaglione">
              <input className="v" type="number" min={0} value={eq.monete[k]} onChange={(e) => setEq({ monete: { ...eq.monete, [k]: Number(e.target.value) } })} style={{ textAlign: "center", width: 64 }} />
              <div className="n">{k}</div>
            </label>
          ))}
        </div>
        <p className="tenue piccolo">1 corona d'oro = 10 scudi d'argento = 100 chiodi di rame. In tutto: {tot} chiodi.</p>
      </Riquadro>
      <Riquadro titolo="Oggetti">
        {eq.oggetti.map((o, i) => (
          <div key={i} style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 4 }}>
            <input type="number" min={0} value={o.quantita} style={{ width: 56 }} onChange={(e) => setEq({ oggetti: eq.oggetti.map((x, j) => (j === i ? { ...x, quantita: Number(e.target.value) } : x)) })} />
            <input type="text" value={o.nome} style={{ flex: 1 }} onChange={(e) => setEq({ oggetti: eq.oggetti.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)) })} />
            <button className="bottone piccolo non-stampare" onClick={() => setEq({ oggetti: eq.oggetti.filter((_, j) => j !== i) })}>×</button>
          </div>
        ))}
        <div className="non-stampare">
          <Ricerca segnaposto="cerca nell'archivio o scrivi un oggetto (corda, torce…)" libera={aggiungi}
            onScegli={(id) => aggiungi([...A.oggetti.map((o) => ({ id: o.id, nome: o.nome })), ...A.oggettiMagici.map((o) => ({ id: o.id, nome: o.tipo }))].find((o) => o.id === id)!.nome)}
            voci={[
              ...[...A.oggetti].sort((a, b) => a.categoria.localeCompare(b.categoria)).map((o) => ({
                id: o.id, testo: o.nome, gruppo: o.categoria, destra: o.prezzo,
                dettaglio: [o.effetto, o.proposta && "proposta, da confermare"].filter(Boolean).join(" · ") || undefined,
              })),
              ...A.oggettiMagici.map((o) => ({ id: o.id, testo: o.tipo, gruppo: "Oggetti magici", dettaglio: `${o.cosa}. ${o.al_tavolo}` })),
            ]} />
        </div>
      </Riquadro>
    </div>
  );
}

// ------------------------------------------------------------------ Crescita
export function Crescita({ pg, v, d, aggiorna }: Ctx) {
  const [errore, setErrore] = useState("");
  const [lingua, setLingua] = useState("");
  const [sicuro, setSicuro] = useState(false);
  const prova = (f: (p: PG) => PG) => {
    try { const nuovo = f(pg); aggiorna(() => nuovo); setErrore(""); setSicuro(false); } catch (e) { setErrore((e as Error).message); }
  };
  const compra = (q: Acquisto) => prova((p) => acquista(p, q));
  const ops = opzioni(pg);
  const gruppo = (tipi: Acquisto["tipo"][]) => ops.filter((o) => tipi.includes(o.acquisto.tipo));
  const posti = postiGratuiti(pg);
  const inBozza = bozza(pg);
  const speseBozza = inBozza.reduce((t, x) => t + x.voce.costo, 0);
  const quanteInBozza = (q: Acquisto) => inBozza.filter((x) => stessoAcquisto(x.voce.acquisto, q)).length;

  /** Il valore attuale accanto al nome, per capire cosa si sta alzando. */
  const attuale = (q: Acquisto): string | null => {
    switch (q.tipo) {
      case "elemento": return String(v.elementi[q.chiave]);
      case "modo": return String(v.modi[q.chiave]);
      case "abilita": return `+${v.abilita[chiaveAbilita(q.chiave, q.specializzazione)] ?? 0}`;
      case "attacco": return String(v.attacco);
      case "difesa": return String(v.difesa);
      case "agilita": return String(v.agilita);
      case "punti_vita": return String(d.puntiVita);
      case "tempra": return String(d.tempra);
      case "riserva": return d.riserva === null ? null : String(d.riserva);
      default: return null;
    }
  };
  const etichetta = (o: (typeof ops)[number]) => {
    const unico = ["tradizione", "incantesimo", "tecnica", "posa"].includes(o.acquisto.tipo);
    const prezzo = o.esito.gratis || o.esito.costo === 0 ? "gratis" : `${o.esito.costo} ${o.esito.costo === 1 ? "punto" : "punti"}`;
    return unico ? `Scegli · ${prezzo}` : `${o.acquisto.tipo === "punti_vita" ? "+2" : "+1"} · ${prezzo}`;
  };

  type Unico = "posa" | "tecnica" | "incantesimo";
  const prezzo = (o: (typeof ops)[number]) => (o.esito.gratis || o.esito.costo === 0 ? "gratis" : `${o.esito.costo} ${o.esito.costo === 1 ? "punto" : "punti"}`);
  /** Le voci dell'archivio per il menu a tendina, con costo e motivo se non si possono prendere. */
  const vociRicerca = (tipo: Unico): VoceRicerca[] =>
    gruppo([tipo]).map((o) => {
      const id = (o.acquisto as { chiave: string }).chiave;
      const base = { id, destra: prezzo(o), disabilitata: !o.esito.ammesso, motivo: o.esito.ammesso ? undefined : o.esito.motivo };
      if (tipo === "incantesimo") {
        const i = A.incantesimi.find((x) => x.id === id)!;
        return { ...base, testo: i.nome, gruppo: `R ${i.r}`, dettaglio: `${i.tipo}${i.dadi ? ` · ${i.dadi}` : ""} · ${i.effetto}`, chiavi: `${i.scuola} ${i.sezione}`, r: i.r };
      }
      if (tipo === "posa") {
        const p = A.pose.find((x) => x.id === id)!;
        return { ...base, testo: p.nome, gruppo: p.livello, dettaglio: p.effetto };
      }
      const t = A.tecniche.find((x) => x.id === id)!;
      const ab = A.abilita.find((a) => a.id === t.abilita)?.nome ?? t.abilita;
      return { ...base, testo: t.nome, gruppo: `${ab} +${t.grado}`, dettaglio: t.effetto };
    }).sort((a, b) => ((a as { r?: number }).r ?? 0) - ((b as { r?: number }).r ?? 0));
  const compraDaRicerca = (tipo: Unico, chiave: string) => compra({ tipo, chiave } as Acquisto);

  /** Ciò che è già stato preso, con la × per togliere quello ancora in bozza. */
  const Prese = ({ tipo }: { tipo: Unico }) => {
    const voci = pg.registro.map((r, indice) => ({ r, indice })).filter((x) => x.r.acquisto.tipo === tipo);
    if (!voci.length) return null;
    const nome = (id: string) =>
      tipo === "incantesimo" ? A.incantesimi.find((x) => x.id === id)?.nome
      : tipo === "posa" ? A.pose.find((x) => x.id === id)?.nome
      : A.tecniche.find((x) => x.id === id)?.nome;
    return (
      <div className="prese">
        {voci.map(({ r, indice }) => (
          <span key={indice} className={`presa${r.confermata ? "" : " in-bozza"}`}>
            {nome((r.acquisto as { chiave: string }).chiave)}
            {!r.confermata && <button className="bottone piccolo" title="Togli (è ancora in bozza)" onClick={() => prova((p) => togli(p, indice))}>×</button>}
          </span>
        ))}
      </div>
    );
  };

  const Lista = ({ voci }: { voci: typeof ops }) => (
    <div>
      {voci.map((o, i) => {
        const n = quanteInBozza(o.acquisto);
        const ora = attuale(o.acquisto);
        return (
          <div key={i} className={`acquisto${n ? " in-bozza" : ""}`} title={o.esito.motivo}>
            <span>
              {o.nome}
              {ora !== null && <span className="tenue piccolo"> · ora {ora}</span>}
              {n > 0 && <span className="avviso piccolo"> · {n} in bozza</span>}
              {o.esito.motivo && <span className={`${o.esito.ammesso ? "avviso" : "tenue"} piccolo`}> · {o.esito.motivo}</span>}
            </span>
            <button className="bottone piccolo" disabled={!n} title="Togli l'ultima scelta di questo tipo ancora in bozza"
              onClick={() => prova((p) => togliUltima(p, o.acquisto))}>−</button>
            <button className="bottone piccolo" disabled={!o.esito.ammesso} onClick={() => compra(o.acquisto)}>{etichetta(o)}</button>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="griglia">
      <Riquadro titolo="Punti di crescita">
        <div style={{ display: "flex", gap: 24, alignItems: "center", flexWrap: "wrap" }}>
          <div><div className="saldo">{d.puntiDisponibili}</div><div className="tenue piccolo">da spendere</div></div>
          <div className="piccolo">
            Ricevuti {v.puntiRicevuti}{" "}
            ({v.puntiRicevuti - v.puntiDonati} {(pg.crescita ?? "arcano") === "arcano" ? "da creazione e arcani: 10 ad arcano, 12 dal 14°" : "alla creazione"}
            {v.puntiDonati ? ` + ${v.puntiDonati} dal Master` : ""}) · spesi {v.puntiSpesi}
          </div>
          <div className="spazio" />
          <button className="bottone" onClick={() => compra({ tipo: "livello" })} disabled={v.livello >= 21}>Nuovo arcano: livello {v.livello + 1}</button>
        </div>
        <p className="tenue piccolo">
          Come funziona: ogni pulsante <b>+1</b> o <b>Scegli</b> spende i punti indicati e mette la scelta in <b>bozza</b>.
          Finché è in bozza la puoi togliere con <b>−</b> o con la × qui sotto. Quando sei sicuro, <b>Conferma le scelte</b>:
          entrano nel registro e non si cambiano più.
        </p>
        <p className="tenue piccolo">
          Tetti al livello {v.livello}: abilità +{d.tetti.abilita}; Attacco, Difesa e Agilità {d.tetti.attaccoDifesaAgilita}; Modi {d.tetti.modo}; Elementi {d.tetti.elemento};
          Tempra e riserva comprate {d.tetti.tempraComprata}.
        </p>
        {errore && <p className="errore">{errore}</p>}
      </Riquadro>

      <Riquadro titolo={`Scelte in bozza${inBozza.length ? ` · ${inBozza.length}` : ""}`}>
        {inBozza.length === 0 ? (
          <p className="tenue piccolo">Nessuna scelta da confermare.</p>
        ) : (
          <>
            {inBozza.map(({ voce, indice }) => (
              <div key={indice} className="acquisto">
                <span>{descrivi(voce.acquisto)}</span>
                <span className="costo">{voce.costo ? `${voce.costo} ${voce.costo === 1 ? "punto" : "punti"}` : ""}</span>
                <button className="bottone piccolo" title="Togli questa scelta" onClick={() => prova((p) => togli(p, indice))}>×</button>
              </div>
            ))}
            <div style={{ display: "flex", gap: 8, marginTop: 10, alignItems: "center", flexWrap: "wrap" }}>
              <span className="piccolo">In tutto {speseBozza} punti.</span>
              <div className="spazio" />
              <button className="bottone" onClick={() => prova((p) => ({ ...p, registro: p.registro.filter((r) => r.confermata) }))}>Togli tutto</button>
              {!sicuro ? (
                <button className="bottone sigillo" onClick={() => setSicuro(true)}>Conferma le scelte</button>
              ) : (
                <>
                  <span className="avviso piccolo">Dopo non si potranno più togliere.</span>
                  <button className="bottone" onClick={() => setSicuro(false)}>Aspetta</button>
                  <button className="bottone sigillo" onClick={() => prova(conferma)}>Sì, conferma</button>
                </>
              )}
            </div>
          </>
        )}
      </Riquadro>

      <DonoDelMaster pg={pg} v={v} d={d} aggiorna={aggiorna} compra={compra} />

      <div className="griglia g2">
        <Riquadro titolo="Elementi e Modi"><Lista voci={gruppo(["elemento", "modo"])} /></Riquadro>
        <Riquadro titolo="Combattimento e resistenza"><Lista voci={gruppo(["attacco", "difesa", "agilita", "punti_vita", "tempra", "riserva"])} /></Riquadro>
      </div>

      <Riquadro titolo="Abilità">
        <Lista voci={gruppo(["abilita"])} />
        <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
          <input type="text" placeholder="nuova lingua o mestiere" value={lingua} onChange={(e) => setLingua(e.target.value)} />
          <button className="bottone piccolo" disabled={!lingua.trim()} onClick={() => compra({ tipo: "abilita", chiave: "lingue", specializzazione: lingua })}>Impara la lingua</button>
          <button className="bottone piccolo" disabled={!lingua.trim()} onClick={() => compra({ tipo: "abilita", chiave: "artigianato", specializzazione: lingua })}>Impara il mestiere</button>
        </div>
      </Riquadro>

      <div className="griglia g2">
        <Riquadro titolo="Pose del popolo">
          <Prese tipo="posa" />
          <Ricerca segnaposto="cerca una posa del tuo popolo…" voci={vociRicerca("posa")} onScegli={(id) => compraDaRicerca("posa", id)} />
        </Riquadro>
        <Riquadro titolo="Tecniche (gradi +3 e +6)">
          <Prese tipo="tecnica" />
          {gruppo(["tecnica"]).length
            ? <Ricerca segnaposto="cerca una tecnica…" voci={vociRicerca("tecnica")} onScegli={(id) => compraDaRicerca("tecnica", id)} />
            : <p className="tenue piccolo">Si sbloccano con un'abilità d'arma, l'Armatura o una tradizione a +3.</p>}
        </Riquadro>
      </div>

      <Riquadro titolo="Magia">
        {!v.tradizione ? <Lista voci={gruppo(["tradizione"])} /> : (
          <>
            <p className="piccolo">
              Gradino massimo R {d.magia?.rMassimo}. Posti gratuiti:{" "}
              {Object.entries(posti).map(([r, p]) => `R ${r}: ${p.totali - p.usati}`).join(" · ") || "nessuno"}. I trucchetti sono sempre gratis.
            </p>
            <Prese tipo="incantesimo" />
            <Ricerca segnaposto="cerca un incantesimo per nome, effetto, scuola…" nascondiDisabilitate
              voci={vociRicerca("incantesimo")} onScegli={(id) => compraDaRicerca("incantesimo", id)} />
          </>
        )}
      </Riquadro>

      <Riquadro titolo="Registro">
        <table>
          <thead><tr><th className="num">Liv.</th><th>Scelta</th><th className="num">Costo</th></tr></thead>
          <tbody>
            {[...pg.registro].reverse().map((r, i) => (
              <tr key={i}><td className="num">{r.livello}</td><td>{descrivi(r.acquisto)}</td><td className="num">{r.costo}</td></tr>
            ))}
          </tbody>
        </table>
      </Riquadro>
    </div>
  );
}

function descrivi(q: Acquisto): string {
  switch (q.tipo) {
    case "elemento": return `+1 ${nomeEl(q.chiave)}`;
    case "modo": return `+1 ${nomeModo(q.chiave)}`;
    case "abilita": return `+1 ${A.abilita.find((a) => a.id === q.chiave)?.nome}${q.specializzazione ? ` (${q.specializzazione})` : ""}`;
    case "attacco": return "+1 Attacco";
    case "difesa": return "+1 Difesa";
    case "agilita": return "+1 Agilità";
    case "punti_vita": return "+2 punti vita";
    case "tempra": return "+1 Tempra";
    case "riserva": return "+1 riserva";
    case "tradizione": return `Tradizione ${A.tradizioni.find((t) => t.id === q.chiave)?.nome}`;
    case "incantesimo": return `Incantesimo: ${A.incantesimi.find((i) => i.id === q.chiave)?.nome}`;
    case "tecnica": return `Tecnica: ${A.tecniche.find((t) => t.id === q.chiave)?.nome}`;
    case "posa": return `Posa: ${A.pose.find((p) => p.id === q.chiave)?.nome}`;
    case "livello": return "Nuovo arcano: un livello in più";
    case "punti": return `${q.quantita > 0 ? "+" : ""}${q.quantita} punti dal Master${q.motivo ? `: ${q.motivo}` : ""}`;
  }
}

/** Il Master sceglie il ritmo e dà i punti di fine sessione, con la tabella consigliata. */
function DonoDelMaster({ pg, v, aggiorna, compra }: Ctx & { compra: (q: Acquisto) => void }) {
  const esp = A.regole.punti.esperienza;
  const modo = pg.crescita ?? "arcano";
  const [quantita, setQuantita] = useState(3);
  const [motivo, setMotivo] = useState("");
  return (
    <Riquadro titolo="Punti dal Master">
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        {esp?.modi.map((m) => (
          <label key={m.id} className="piccolo" style={{ flex: "1 1 240px" }}>
            <input type="radio" name="crescita" checked={modo === m.id}
              onChange={() => aggiorna((p) => ({ ...p, crescita: m.id as PG["crescita"] }))} />{" "}
            <b>{m.nome}</b> <span className="tenue">{m.testo}</span>
          </label>
        ))}
      </div>
      <div className="non-stampare" style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap", alignItems: "center" }}>
        <input type="number" value={quantita} min={-v.puntiDonati} max={20} style={{ width: 64 }}
          onChange={(e) => setQuantita(Number(e.target.value))} />
        <input type="text" placeholder="motivo (es. sessione 4, promessa mantenuta)" value={motivo}
          onChange={(e) => setMotivo(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
        <button className="bottone piccolo" disabled={!quantita}
          onClick={() => { compra({ tipo: "punti", quantita, motivo: motivo.trim() || undefined }); setMotivo(""); }}>
          Dai i punti
        </button>
      </div>
      {esp && (
        <details style={{ marginTop: 8 }} open={modo === "sessione"}>
          <summary className="piccolo">Valori consigliati a fine sessione</summary>
          <table>
            <tbody>
              {esp.tabella_sessione.map((r) => (
                <tr key={r.voce}><td>{r.voce}</td><td className="num">{r.punti}</td><td className="tenue piccolo">{r.nota}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="tenue piccolo">{esp.ritmo_consigliato} Non più di {esp.massimo_consigliato_sessione} punti in una sessione.</p>
        </details>
      )}
    </Riquadro>
  );
}
