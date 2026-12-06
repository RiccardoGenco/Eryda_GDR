// Il tiro d'attacco e il colpo subito, calcolati da scheda ed equipaggiamento.
// Solo logica e struttura: i calcoli sono in @eryda/regole (attacco.ts), l'aspetto nel CSS (.tiro-*).
import { applicaArmatura, archivio as A, EFFETTI_POSA, malusR, pagaCosto, risolviAttacco, type EsitoAttacco, type ModoId } from "@eryda/regole";
import { useState } from "react";
import type { Ctx } from "./Scheda";

type Fonte = { tipo: "arma"; i: number } | { tipo: "incantesimo"; id: string };

export function TiroAttacco({ pg, v, d, aggiorna }: Ctx) {
  const noti = d.magia ? A.incantesimi.filter((i) => v.incantesimi.includes(i.id) && i.tipo === "attacco") : [];
  const [scelta, setFonte] = useState<Fonte | null>(null);
  // la scelta resta valida anche se armi o incantesimi cambiano; altrimenti si prende il primo disponibile
  const valida = (f: Fonte | null) => !!f && (f.tipo === "arma" ? f.i < d.armi.length : noti.some((i) => i.id === f.id));
  const fonte: Fonte | null = valida(scelta) ? scelta : d.armi.length ? { tipo: "arma", i: 0 } : noti.length ? { tipo: "incantesimo", id: noti[0].id } : null;
  const [schermo, setSchermo] = useState(2);
  const [difesa, setDifesa] = useState(0);
  const [scudo, setScudo] = useState(0);
  const [mirare, setMirare] = useState(false);
  const [altro, setAltro] = useState(0);
  const [paga, setPaga] = useState(true);
  const [esito, setEsito] = useState<EsitoAttacco | null>(null);
  const [nota, setNota] = useState("");
  const posa = pg.stato.posaAttiva && pg.stato.posaAttiva !== "neutra" ? pg.stato.posaAttiva : undefined;
  const effettoPosa = posa ? EFFETTI_POSA[posa] : undefined;

  const tira = () => {
    if (!fonte) return;
    const modificatore = (mirare ? 1 : 0) + altro;
    if (fonte.tipo === "arma") {
      const w = d.armi[fonte.i];
      if (!w) return;
      setEsito(risolviAttacco({ valore: w.valore, dadi: w.dadi, danno: w.danno, schermo, difesa, scudo, modificatore, posa }));
      setNota("");
    } else {
      const i = A.incantesimi.find((x) => x.id === fonte.id)!;
      const m = d.magia!;
      const modo = (i.modo ?? m.modoDominante) as ModoId;
      const g = A.gradiniR.find((x) => x.r === i.r)!;
      // i trucchetti di danno fanno 1d6, senza Attacco (cap. 38)
      const dadi = g.trucchetto ? 1 : ((i as { dadi_numero?: number | null }).dadi_numero ?? 0) + m.dadiExtra + v.attacco;
      const e = risolviAttacco({ valore: m.attivazione[modo], dadi, danno: m.dannoExtra, schermo, difesa, modificatore, malusAttivazione: malusR(i.r), incantesimo: true });
      setEsito(e);
      if (paga && g.costo_riserva > 0) {
        const r = pagaCosto(pg.stato, d, g.costo_riserva);
        aggiorna((p) => ({ ...p, stato: { ...p.stato, riserva: r.riserva, tempra: r.tempra, puntiVita: r.puntiVita } }));
        setNota(`Pagati ${g.costo_riserva}: ${r.daRiserva} di riserva${r.daTempra ? `, ${r.daTempra} di Tempra` : ""}${r.daPuntiVita ? `, ${r.daPuntiVita} punti vita` : ""}.${e.partito ? "" : " Attivazione fallita: il Master tira il contraccolpo."}`);
      } else setNota(e.partito ? "" : "Attivazione fallita: il Master tira il contraccolpo.");
    }
  };

  const valoreFonte = (f: Fonte) => (f.tipo === "arma" ? `arma:${f.i}` : `inc:${f.id}`);
  return (
    <div className="tiro-attacco">
      {!fonte ? <p className="tenue piccolo">Aggiungi un'arma qui sopra (o scegli un incantesimo d'attacco in Crescita) per tirare.</p> : (
        <>
          <div className="tiro-campi">
            <label className="campo">Con
              <select value={valoreFonte(fonte)} onChange={(e) => {
                const [t, x] = e.target.value.split(":");
                setFonte(t === "arma" ? { tipo: "arma", i: Number(x) } : { tipo: "incantesimo", id: x });
                setEsito(null);
              }}>
                {d.armi.map((w, i) => <option key={`a${i}`} value={`arma:${i}`}>{w.nome} (valore {w.valore}, {w.dadi}d6)</option>)}
                {noti.map((i) => <option key={i.id} value={`inc:${i.id}`}>{i.nome} (R {i.r})</option>)}
              </select>
            </label>
            <label className="campo">{fonte.tipo === "arma" ? "Schermo del bersaglio" : "Schermo magico del bersaglio"}
              <input type="number" value={schermo} onChange={(e) => setSchermo(Number(e.target.value))} />
            </label>
            <label className="campo">Difesa del bersaglio<input type="number" min={0} value={difesa} onChange={(e) => setDifesa(Number(e.target.value))} /></label>
            {fonte.tipo === "arma" && (
              <label className="campo">Scudo del bersaglio
                <select value={scudo} onChange={(e) => setScudo(Number(e.target.value))}>
                  <option value={0}>nessuno</option>
                  {A.scudi.map((s) => <option key={s.id} value={s.malus_attaccante}>{s.nome} ({s.malus_attaccante})</option>)}
                </select>
              </label>
            )}
            <label className="campo">Altri modificatori<input type="number" value={altro} onChange={(e) => setAltro(Number(e.target.value))} /></label>
          </div>
          <div className="tiro-opzioni piccolo">
            <label><input type="checkbox" checked={mirare} onChange={(e) => setMirare(e.target.checked)} /> Mirare (+1, costa 1 punto azione)</label>
            {fonte.tipo === "incantesimo" && <label><input type="checkbox" checked={paga} onChange={(e) => setPaga(e.target.checked)} /> paga il costo (riserva, poi Tempra, poi punti vita)</label>}
            {fonte.tipo === "arma" && posa && <span className="tenue">Posa: {A.pose.find((p) => p.id === posa)?.nome}{effettoPosa?.nota ? ` (${effettoPosa.nota})` : ""}</span>}
          </div>
          <button className="bottone sigillo" onClick={tira}>Tira</button>
          {esito && (
            <div className={`tiro-esito ${esito.colpito ? "colpito" : "mancato"}`} aria-live="polite">
              <div className="tiro-dadi">
                {esito.tiro.map((x, i) => <span key={i} className="dado">{x}</span>)}
                <b>{esito.critico ? "Critico!" : esito.colpito ? `Colpito: ${esito.danno} danni` : esito.fallimentoCerto ? "6-6: fallisce" : !esito.partito ? "Non parte" : "Mancato"}</b>
              </div>
              <ul className="piccolo">{esito.spiegazione.map((s, i) => <li key={i}>{s}</li>)}</ul>
              {nota && <p className="avviso piccolo">{nota}</p>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Colpo subito: l'armatura para, prende punti armatura, il resto va ai punti vita. */
export function ColpoSubito({ pg, d, aggiorna }: Ctx) {
  const [danno, setDanno] = useState(0);
  const [ignora, setIgnora] = useState(false);
  const [ultimo, setUltimo] = useState("");
  const prot = d.armatura ? { soglia: d.armatura.soglia, massimo: d.armatura.massimo, puntiArmatura: pg.stato.puntiArmatura ?? d.armatura.puntiArmatura } : null;
  const anteprima = applicaArmatura(danno, prot, ignora);
  const applica = () => {
    const pv = (pg.stato.puntiVita ?? d.puntiVita) - anteprima.aPuntiVita;
    aggiorna((p) => ({ ...p, stato: { ...p.stato, puntiVita: pv, ...(prot ? { puntiArmatura: anteprima.puntiArmatura } : {}) } }));
    const s = pv <= d.soglie.morte ? " Morte." : pv <= d.soglie.feritaGrave ? " Ferita grave: tira 2d6." : pv <= 0 ? " Svieni." : "";
    setUltimo(`${danno} danni: ${anteprima.aArmatura} all'armatura, ${anteprima.aPuntiVita} ai punti vita (ora ${pv}).${anteprima.rotta ? " L'armatura si è rotta." : ""}${s}`);
    setDanno(0);
  };
  return (
    <div className="colpo-subito">
      <div className="tiro-campi">
        <label className="campo">Danno ricevuto<input type="number" min={0} value={danno} onChange={(e) => setDanno(Math.max(0, Number(e.target.value)))} /></label>
        {prot && <label className="piccolo" style={{ alignSelf: "end" }}><input type="checkbox" checked={ignora} onChange={(e) => setIgnora(e.target.checked)} /> ignora la soglia (Punto vitale)</label>}
      </div>
      <p className="piccolo">
        {prot ? `Armatura: soglia ${prot.soglia}, massimo ${prot.massimo}, ${prot.puntiArmatura} punti armatura. ` : "Nessuna armatura. "}
        {danno > 0 && `Andrebbero ${anteprima.aArmatura} all'armatura e ${anteprima.aPuntiVita} ai punti vita.`}
      </p>
      <button className="bottone" disabled={danno <= 0} onClick={applica}>Applica il colpo</button>
      {ultimo && <p className="avviso piccolo">{ultimo}</p>}
    </div>
  );
}
