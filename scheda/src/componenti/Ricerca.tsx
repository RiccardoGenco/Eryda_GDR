// Menu a tendina con ricerca di testo (combobox): si scrive, la lista si filtra, si sceglie
// con il dito, il mouse o le frecce + Invio. Solo logica e struttura: l'aspetto è nel CSS (.ricerca).
import { useId, useMemo, useRef, useState, type ReactNode } from "react";

export interface VoceRicerca {
  id: string;
  testo: string;
  /** Riga secondaria, piccola (effetto, dadi, prezzo...). */
  dettaglio?: string;
  /** Intestazione di gruppo (tradizione, abilità...). */
  gruppo?: string;
  /** A destra: costo o etichetta d'azione. */
  destra?: ReactNode;
  disabilitata?: boolean;
  /** Perché non si può scegliere, mostrato sotto. */
  motivo?: string;
  /** Testo in più su cui cercare, non mostrato. */
  chiavi?: string;
}

const norma = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function Ricerca({
  voci,
  onScegli,
  segnaposto = "cerca…",
  massimo = 60,
  nascondiDisabilitate = false,
  libera,
}: {
  voci: VoceRicerca[];
  onScegli: (id: string) => void;
  segnaposto?: string;
  massimo?: number;
  nascondiDisabilitate?: boolean;
  /** Se c'è, propone in fondo "Aggiungi «testo»" per voci non in archivio. */
  libera?: (testo: string) => void;
}) {
  const [q, setQ] = useState("");
  const [aperta, setAperta] = useState(false);
  const [attiva, setAttiva] = useState(0);
  const [soloDisponibili, setSoloDisponibili] = useState(nascondiDisabilitate);
  const lista = useRef<HTMLUListElement>(null);
  const base = useId();

  const trovate = useMemo(() => {
    const parole = norma(q).split(/\s+/).filter(Boolean);
    const ok = voci.filter((v) => {
      if (soloDisponibili && v.disabilitata) return false;
      const t = norma(`${v.testo} ${v.dettaglio ?? ""} ${v.gruppo ?? ""} ${v.chiavi ?? ""}`);
      return parole.every((p) => t.includes(p));
    });
    // prima quelle il cui nome comincia con la ricerca
    // senza rompere i gruppi, che restano nell'ordine dato
    if (parole.length) {
      const ordineGruppo = new Map<string | undefined, number>();
      voci.forEach((v) => ordineGruppo.has(v.gruppo) || ordineGruppo.set(v.gruppo, ordineGruppo.size));
      const inizia = (v: VoceRicerca) => Number(norma(v.testo).startsWith(parole[0]));
      ok.sort((a, b) => ordineGruppo.get(a.gruppo)! - ordineGruppo.get(b.gruppo)! || inizia(b) - inizia(a));
    }
    return ok;
  }, [voci, q, soloDisponibili]);
  const mostrate = trovate.slice(0, massimo);
  const conLibera = libera && q.trim() && !voci.some((v) => norma(v.testo) === norma(q.trim()));
  const totale = mostrate.length + (conLibera ? 1 : 0);

  const scegli = (i: number) => {
    if (i < mostrate.length) {
      const v = mostrate[i];
      if (v.disabilitata) return;
      onScegli(v.id);
    } else if (conLibera) libera!(q.trim());
    else return;
    setQ("");
    setAperta(false);
  };
  const muovi = (n: number) => {
    const i = Math.max(0, Math.min(totale - 1, attiva + n));
    setAttiva(i);
    lista.current?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: "nearest" });
  };

  let gruppo: string | undefined;
  return (
    <div className="ricerca" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setAperta(false)}>
      <div className="ricerca-campo">
        <input
          type="search"
          role="combobox"
          aria-expanded={aperta}
          aria-controls={`${base}-lista`}
          aria-activedescendant={aperta && totale ? `${base}-${attiva}` : undefined}
          aria-autocomplete="list"
          placeholder={segnaposto}
          value={q}
          onFocus={() => setAperta(true)}
          onChange={(e) => { setQ(e.target.value); setAperta(true); setAttiva(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setAperta(true); muovi(1); }
            else if (e.key === "ArrowUp") { e.preventDefault(); muovi(-1); }
            else if (e.key === "Enter") { e.preventDefault(); scegli(attiva); }
            else if (e.key === "Escape") setAperta(false);
          }}
        />
        <button type="button" className="ricerca-apri" aria-label={aperta ? "Chiudi l'elenco" : "Apri l'elenco"} tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()} onClick={() => setAperta(!aperta)}>▾</button>
      </div>
      {aperta && (
        <div className="ricerca-tendina">
          {voci.some((v) => v.disabilitata) && (
            <label className="ricerca-filtro piccolo">
              <input type="checkbox" checked={soloDisponibili} onChange={(e) => setSoloDisponibili(e.target.checked)} /> solo quelle che puoi scegliere ora
            </label>
          )}
          <ul role="listbox" id={`${base}-lista`} ref={lista}>
            {mostrate.map((v, i) => {
              const intest = v.gruppo && v.gruppo !== gruppo ? v.gruppo : null;
              gruppo = v.gruppo;
              return (
                <li key={v.id} role="presentation">
                  {intest && <div className="ricerca-gruppo">{intest}</div>}
                  <div
                    role="option"
                    id={`${base}-${i}`}
                    data-i={i}
                    aria-selected={i === attiva}
                    aria-disabled={v.disabilitata || undefined}
                    className={`ricerca-voce${i === attiva ? " attiva" : ""}${v.disabilitata ? " disabilitata" : ""}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setAttiva(i)}
                    onClick={() => scegli(i)}
                  >
                    <div className="ricerca-testo">
                      <span>{v.testo}</span>
                      {v.dettaglio && <small>{v.dettaglio}</small>}
                      {v.motivo && <small className="ricerca-motivo">{v.motivo}</small>}
                    </div>
                    {v.destra && <span className="ricerca-destra">{v.destra}</span>}
                  </div>
                </li>
              );
            })}
            {conLibera && (
              <li role="presentation">
                <div role="option" id={`${base}-${mostrate.length}`} data-i={mostrate.length} aria-selected={attiva === mostrate.length}
                  className={`ricerca-voce${attiva === mostrate.length ? " attiva" : ""}`}
                  onMouseDown={(e) => e.preventDefault()} onClick={() => scegli(mostrate.length)}>
                  <div className="ricerca-testo"><span>Aggiungi «{q.trim()}»</span><small>non è nell'archivio</small></div>
                </div>
              </li>
            )}
          </ul>
          {totale === 0 && <div className="ricerca-vuota piccolo">Niente trovato.</div>}
          {trovate.length > massimo && <div className="ricerca-vuota piccolo">Altre {trovate.length - massimo}: scrivi per restringere.</div>}
        </div>
      )}
    </div>
  );
}
