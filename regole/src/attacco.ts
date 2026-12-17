// Risolvere un attacco al tavolo: tiro per colpire, danno, armatura. Funzioni pure:
// i dadi si passano dall'esterno (o si tirano con tiraD6), così i test sono ripetibili.
import { archivio as A, type Archivio } from "./archivio";

export type Dado = 1 | 2 | 3 | 4 | 5 | 6;
export const tiraD6 = (rng: () => number = Math.random): Dado => (Math.floor(rng() * 6) + 1) as Dado;
export const tiraDadi = (n: number, rng?: () => number): Dado[] => Array.from({ length: Math.max(0, n) }, () => tiraD6(rng));

/** Cosa cambia ogni posa per chi attacca (cap. 31). Lo Schermo è quello di chi tiene la posa. */
export const EFFETTI_POSA: Record<string, { colpire?: number; dadi?: number; danno?: number; schermo?: number; ignoraSoglia?: boolean; nota?: string }> = {
  colpi_possenti: { dadi: 1, schermo: -1 },
  mobilita: { colpire: -1, nota: "+1 allo Schermo contro gli attacchi a distanza" },
  guardia: { colpire: -1, nota: "il primo attacco contro di te nel round ha −2, i successivi +1" },
  difesa_totale: { nota: "tutti gli attacchi contro di te hanno −3; non puoi attaccare" },
  ritorsione: { nota: "il contrattacco ha +2 a colpire" },
  assalto: { nota: "attacchi a 1 punto; dal secondo −2 cumulativo" },
  affondo: { dadi: 1, nota: "muovi fino al doppio e attacchi, 3 punti" },
  furia: { dadi: 2, schermo: -2 },
  punto_vitale: { ignoraSoglia: true },
  furia_di_lame: { colpire: 1, danno: 1, nota: "come Assalto" },
};

export interface Attacco {
  /** Valore dell'arma (o dell'attivazione, per la magia). */
  valore: number;
  /** Dadi di danno di chi attacca (arma + Attacco + talenti, o incantesimo + Attacco). */
  dadi: number;
  /** Danno fisso in più (talenti). */
  danno?: number;
  /** Schermo del bersaglio (fisico o magico). */
  schermo: number;
  /** Difesa del bersaglio: dadi in meno. */
  difesa?: number;
  /** Malus dello scudo del bersaglio (negativo). */
  scudo?: number;
  /** Altri modificatori a colpire: Mirare +1, Assalto −2... */
  modificatore?: number;
  posa?: string;
  /** Malus di attivazione del gradino R: conta per far partire l'incantesimo, non per il margine. */
  malusAttivazione?: number;
  /** Gli incantesimi non fanno critico. */
  incantesimo?: boolean;
}

export interface EsitoAttacco {
  tiro: [Dado, Dado];
  /** Il tiro deve essere minore di questo per colpire. */
  bersaglio: number;
  colpito: boolean;
  /** Per gli incantesimi: l'incantesimo è partito (sotto il valore meno il malus dell'R). */
  partito: boolean;
  critico: boolean;
  fallimentoCerto: boolean;
  margine: number;
  dadiDanno: number;
  dadiTirati: Dado[];
  danno: number;
  spiegazione: string[];
}

/**
 * 2d6 sotto il valore − Schermo (+ scudo, posa, modificatori). 1-1 critico, 6-6 fallisce sempre.
 * Danno = margine + dadi (arma + Attacco − Difesa) + danno fisso. Critico: colpisce sempre e il valore dei dadi di danno raddoppia (Q_CRITICO).
 */
export function risolviAttacco(at: Attacco, tiro: [Dado, Dado] = [tiraD6(), tiraD6()], dadiDanno?: Dado[]): EsitoAttacco {
  const posa = at.posa ? EFFETTI_POSA[at.posa] ?? {} : {};
  const sp: string[] = [];
  const mod = (at.modificatore ?? 0) + (posa.colpire ?? 0) + (at.scudo ?? 0);
  const bersaglio = at.valore - at.schermo + mod;
  sp.push(`valore ${at.valore} − Schermo ${at.schermo}${mod ? ` ${mod > 0 ? "+" : "−"} ${Math.abs(mod)}` : ""} = ${bersaglio}`);
  const somma = tiro[0] + tiro[1];
  const critico = !at.incantesimo && tiro[0] === 1 && tiro[1] === 1;
  const fallimentoCerto = tiro[0] === 6 && tiro[1] === 6;
  const partito = !fallimentoCerto && (at.malusAttivazione === undefined || somma < at.valore + at.malusAttivazione);
  if (at.malusAttivazione !== undefined)
    sp.push(`attivazione: ${somma} contro ${at.valore + at.malusAttivazione}${at.malusAttivazione ? ` (${at.valore} − ${-at.malusAttivazione} del gradino R)` : ""}${partito ? ", parte" : ", fallisce"}`);
  const colpito = partito && !fallimentoCerto && (critico || somma < bersaglio);
  const margine = colpito ? Math.max(0, bersaglio - somma) : 0;
  sp.push(`tiro ${tiro[0]}+${tiro[1]} = ${somma}${critico ? ": critico" : fallimentoCerto ? ": 6-6, fallisce sempre" : colpito ? `: colpito, margine ${margine}` : ": mancato"}`);
  const nDadi = Math.max(0, at.dadi + (posa.dadi ?? 0) - (at.difesa ?? 0));
  let dadiTirati: Dado[] = [];
  let danno = 0;
  if (colpito) {
    dadiTirati = dadiDanno ? dadiDanno.slice(0, nDadi) : tiraDadi(nDadi);
    const fisso = (at.danno ?? 0) + (posa.danno ?? 0);
    const sommaDadi = dadiTirati.reduce((t, d) => t + d, 0) * (critico ? 2 : 1);
    danno = margine + sommaDadi + fisso;
    sp.push(`danno ${margine} + ${nDadi}d6 [${dadiTirati.join(", ")}]${critico ? " × 2 (critico)" : ""}${fisso ? ` + ${fisso}` : ""} = ${danno}${at.difesa ? ` (Difesa −${at.difesa} dadi)` : ""}`);
  }
  return { tiro, bersaglio, colpito, partito, critico, fallimentoCerto, margine, dadiDanno: nDadi, dadiTirati, danno, spiegazione: sp };
}

export interface Protezione {
  soglia: number;
  massimo: number;
  /** Punti armatura rimasti. */
  puntiArmatura: number;
}

/**
 * Armatura (cap. 30): sotto la soglia para tutto; tra soglia e massimo l'eccedenza toglie punti armatura;
 * oltre il massimo il resto passa ai punti vita. L'eccedenza che supera i punti armatura rimasti rompe l'armatura e passa ai punti vita.
 * Esempio del manuale: soglia 5, massimo 10, colpo da 14 → 5 all'armatura, 4 ai punti vita.
 */
export function applicaArmatura(danno: number, p: Protezione | null, ignoraSoglia = false) {
  if (!p || p.puntiArmatura <= 0) return { aArmatura: 0, aPuntiVita: danno, rotta: !!p, puntiArmatura: p?.puntiArmatura ?? 0 };
  const soglia = ignoraSoglia ? 0 : p.soglia;
  if (danno < soglia) return { aArmatura: 0, aPuntiVita: 0, rotta: false, puntiArmatura: p.puntiArmatura };
  const fascia = Math.min(danno, p.massimo) - soglia;
  const aArmatura = Math.min(Math.max(0, fascia), p.puntiArmatura);
  const oltre = Math.max(0, danno - p.massimo) + (Math.max(0, fascia) - aArmatura);
  const rimasti = p.puntiArmatura - aArmatura;
  return { aArmatura, aPuntiVita: oltre, rotta: rimasti <= 0 && fascia >= p.puntiArmatura, puntiArmatura: rimasti };
}

/** Malus di attivazione del gradino R di un incantesimo. */
export function malusR(r: number, a: Archivio = A): number {
  return a.gradiniR.find((g) => g.r === r)?.malus_attivazione ?? 0;
}

/** Paga un incantesimo: prima la riserva, poi la Tempra 1 a 1, poi i punti vita (cap. 39). */
export function pagaCosto(
  stato: { riserva?: number; tempra?: number; puntiVita?: number },
  massimi: { riserva: number | null; tempra: number; puntiVita: number },
  costo: number,
) {
  let ris = stato.riserva ?? massimi.riserva ?? 0;
  let tem = stato.tempra ?? massimi.tempra;
  let pv = stato.puntiVita ?? massimi.puntiVita;
  let resto = costo;
  const daRis = Math.min(resto, Math.max(0, ris)); ris -= daRis; resto -= daRis;
  const daTem = Math.min(resto, Math.max(0, tem)); tem -= daTem; resto -= daTem;
  pv -= resto;
  return { riserva: ris, tempra: tem, puntiVita: pv, daRiserva: daRis, daTempra: daTem, daPuntiVita: resto };
}
