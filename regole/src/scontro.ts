// Simulatore di scontri per i test di bilanciamento: due schieramenti si affrontano round dopo round
// con le regole del cap. 30-31 e 38-39 (iniziativa, 4 punti azione, Schermo, danno, armatura, pose, magia).
// È una semplificazione: niente movimento sulla griglia, niente manovre, niente contraccolpi.
import { applicaArmatura, pagaCosto, risolviAttacco, tiraDadi, type Dado, type Protezione } from "./attacco";
import { derivati, valori, type Derivati } from "./calcoli";
import type { Personaggio } from "./personaggio";
import { archivio as A, type Archivio, type ModoId } from "./archivio";

/** Generatore pseudo-casuale con seme (mulberry32), per simulazioni ripetibili. */
export function generatore(seme: number): () => number {
  let s = seme >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Come combatte: la posa tenuta e se si mira prima dell'attacco. */
export type Tattica = "neutra" | "colpi_possenti" | "assalto" | "furia" | "furia_di_lame" | "magia";

export interface IncantesimoPronto {
  /** Valore di attivazione (Elemento + Modo + abilità + Controllo), senza il malus dell'R. */
  attivazione: number;
  malusR: number;
  dadi: number;
  danno: number;
  costo: number;
  modo: ModoId;
}

export interface Combattente {
  nome: string;
  puntiVita: number;
  tempra: number;
  riserva: number;
  colpire: number;
  /** Dadi di danno dell'arma, già con Attacco e talenti. */
  dadi: number;
  danno: number;
  schermo: number;
  difesa: number;
  schermoMagico: Record<ModoId, number>;
  armatura?: Protezione;
  /** Malus che lo scudo dà a chi attacca (negativo). */
  scudo?: number;
  iniziativa: { dadi: number; modificatore: number };
  tattica: Tattica;
  incantesimo?: IncantesimoPronto;
  /** Le armi perdono dadi contro di lui (ossa, legno, pietra). */
  menoDadiArmi?: number;
  /** Combatte in mischia: i suoi incantesimi hanno −1 in combattimento (cap. 38). */
  mischia?: boolean;
  /** Cade al primo colpo che lo ferisce. */
  gregario?: boolean;
}

interface Stato {
  c: Combattente;
  pv: number;
  tempra: number;
  riserva: number;
  armatura?: Protezione;
  posaPresa: boolean;
  lato: 0 | 1;
  attacchi: number;
  colpi: number;
  dannoFatto: number;
}

export interface EsitoScontro {
  vincitore: 0 | 1 | null;
  round: number;
  /** Per lato: attacchi tentati, colpi a segno, danno inflitto, punti vita rimasti (somma dei vivi). */
  lati: { attacchi: number; colpi: number; danno: number; pvRimasti: number; pvIniziali: number; tempraUsata: number; riservaUsata: number }[];
}

const SCHERMO_POSA: Partial<Record<Tattica, number>> = { colpi_possenti: -1, furia: -2 };
const DADI_POSA: Partial<Record<Tattica, number>> = { colpi_possenti: 1, furia: 2 };

function vivo(s: Stato) {
  return s.pv > 0;
}

function schermoDi(s: Stato) {
  return s.c.schermo + (s.posaPresa ? SCHERMO_POSA[s.c.tattica] ?? 0 : 0);
}

/** Un colpo di `a` contro `b`; restituisce true se a segno. */
function colpisci(a: Stato, b: Stato, modificatore: number, rng: () => number, incantesimo?: IncantesimoPronto): boolean {
  const d = (): Dado => (Math.floor(rng() * 6) + 1) as Dado;
  a.attacchi++;
  let esito;
  if (incantesimo) {
    esito = risolviAttacco(
      {
        valore: incantesimo.attivazione,
        dadi: incantesimo.dadi,
        danno: incantesimo.danno,
        schermo: b.c.schermoMagico[incantesimo.modo],
        difesa: b.c.difesa,
        modificatore,
        malusAttivazione: incantesimo.malusR - (a.c.mischia ? 1 : 0), // −1 con un nemico in mischia
        incantesimo: true,
      },
      [d(), d()],
      tiraDadi(incantesimo.dadi + 2, rng),
    );
  } else {
    const fl = a.c.tattica === "furia_di_lame" && a.posaPresa;
    const dadi = a.c.dadi + (a.posaPresa ? DADI_POSA[a.c.tattica] ?? 0 : 0) - (b.c.menoDadiArmi ?? 0);
    esito = risolviAttacco(
      {
        valore: a.c.colpire,
        dadi,
        danno: a.c.danno + (fl ? 1 : 0),
        schermo: schermoDi(b),
        difesa: b.c.difesa,
        scudo: b.c.scudo,
        modificatore: modificatore + (fl ? 1 : 0),
      },
      [d(), d()],
      tiraDadi(Math.max(0, dadi), rng),
    );
  }
  if (!esito.colpito) return false;
  a.colpi++;
  const arm = b.armatura ? applicaArmatura(esito.danno, b.armatura) : { aPuntiVita: esito.danno, puntiArmatura: 0 };
  if (b.armatura) b.armatura = { ...b.armatura, puntiArmatura: arm.puntiArmatura };
  a.dannoFatto += arm.aPuntiVita;
  b.pv -= arm.aPuntiVita;
  if (b.c.gregario && arm.aPuntiVita > 0) b.pv = Math.min(b.pv, 0);
  return true;
}

/** Paga la posa del round: 1 Tempra (avanzata) o 1 punto vita (mortale); senza Tempra si paga in punti vita (Sfinito). */
function pagaPosa(s: Stato) {
  const t = s.c.tattica;
  if (!s.posaPresa) return;
  if (t === "assalto") {
    if (s.tempra > 0) s.tempra--;
    else s.pv--;
  } else if (t === "furia" || t === "furia_di_lame") s.pv--;
}

function turno(a: Stato, nemici: Stato[], rng: () => number) {
  let pa = 4;
  const bersaglio = () => nemici.filter(vivo).sort((x, y) => x.pv - y.pv)[0];
  const t = a.c.tattica;
  if (t !== "neutra" && t !== "magia" && !a.posaPresa) {
    a.posaPresa = true;
    pa--;
  }
  pagaPosa(a);
  if (!vivo(a)) return;
  if (t === "magia" && a.c.incantesimo) {
    const inc = a.c.incantesimo;
    const b = bersaglio();
    if (!b) return;
    // lancia il suo incantesimo più forte finché riserva e Tempra bastano; poi il trucchetto (1d6, senza Attacco)
    if (a.riserva + a.tempra >= inc.costo) {
      const p = pagaCosto({ riserva: a.riserva, tempra: a.tempra, puntiVita: a.pv }, { riserva: 0, tempra: 0, puntiVita: 0 }, inc.costo);
      a.riserva = p.riserva;
      a.tempra = p.tempra;
      colpisci(a, b, 1, rng, inc);
    } else colpisci(a, b, 1, rng, { ...inc, malusR: 0, dadi: 1, costo: 0 });
    return;
  }
  if (t === "assalto" || t === "furia_di_lame") {
    // attacchi da 1 punto, dal secondo −2 cumulativo; si smette quando il colpo è quasi impossibile
    let n = 0;
    while (pa > 0) {
      const b = bersaglio();
      if (!b) return;
      const malus = -2 * n;
      const soglia = a.c.colpire - schermoDi(b) + (b.c.scudo ?? 0) + malus + (t === "furia_di_lame" ? 1 : 0);
      if (n > 0 && soglia < 5) break;
      colpisci(a, b, malus, rng);
      n++;
      pa--;
    }
    return;
  }
  // Mirare (1 punto) e attaccare (2 punti): un attacco a round
  const b = bersaglio();
  if (!b) return;
  colpisci(a, b, pa >= 3 ? 1 : 0, rng);
}

/** Uno scontro fino alla caduta di uno schieramento (o al round massimo). */
export function scontro(lato0: Combattente[], lato1: Combattente[], rng: () => number = Math.random, maxRound = 40): EsitoScontro {
  const st: Stato[] = [...lato0.map((c) => [c, 0] as const), ...lato1.map((c) => [c, 1] as const)].map(([c, lato]) => ({
    c,
    pv: c.puntiVita,
    tempra: c.tempra,
    riserva: c.riserva,
    armatura: c.armatura ? { ...c.armatura } : undefined,
    posaPresa: false,
    lato,
    attacchi: 0,
    colpi: 0,
    dannoFatto: 0,
  }));
  let round = 0;
  let vincitore: 0 | 1 | null = null;
  while (round < maxRound) {
    round++;
    const ordine = st
      .filter(vivo)
      .map((s) => ({ s, ini: tiraDadi(s.c.iniziativa.dadi, rng).reduce((x, y) => x + y, 0) + s.c.iniziativa.modificatore + rng() * 0.5 }))
      .sort((x, y) => y.ini - x.ini);
    for (const { s } of ordine) {
      if (!vivo(s)) continue;
      const nemici = st.filter((x) => x.lato !== s.lato && vivo(x));
      if (!nemici.length) break;
      turno(s, nemici, rng);
    }
    const vivi0 = st.some((s) => s.lato === 0 && vivo(s));
    const vivi1 = st.some((s) => s.lato === 1 && vivo(s));
    if (!vivi0 || !vivi1) {
      vincitore = vivi0 ? 0 : vivi1 ? 1 : null;
      break;
    }
  }
  const lati = ([0, 1] as const).map((l) => {
    const mie = st.filter((s) => s.lato === l);
    return {
      attacchi: mie.reduce((t, s) => t + s.attacchi, 0),
      colpi: mie.reduce((t, s) => t + s.colpi, 0),
      danno: mie.reduce((t, s) => t + s.dannoFatto, 0),
      pvRimasti: mie.filter(vivo).reduce((t, s) => t + s.pv, 0),
      pvIniziali: mie.reduce((t, s) => t + s.c.puntiVita, 0),
      tempraUsata: mie.reduce((t, s) => t + s.c.tempra - s.tempra, 0),
      riservaUsata: mie.reduce((t, s) => t + s.c.riserva - s.riserva, 0),
    };
  });
  return { vincitore, round, lati };
}

export interface Statistiche {
  scontri: number;
  vittorie: number;
  sconfitte: number;
  pareggi: number;
  tassoVittoria: number;
  roundMedi: number;
  /** Quota di attacchi a segno di ciascun lato. */
  colpiti: [number, number];
  /** Punti vita rimasti al lato 0 quando vince, in proporzione ai suoi iniziali. */
  pvRimastiVincendo: number;
  attacchiPerVincere: number;
}

/** Ripete lo scontro `n` volte e riassume. */
export function simula(lato0: Combattente[], lato1: Combattente[], n = 2000, seme = 1): Statistiche {
  const rng = generatore(seme);
  let v = 0, s = 0, p = 0, round = 0, pvR = 0, att = 0;
  const at = [0, 0], co = [0, 0];
  for (let i = 0; i < n; i++) {
    const e = scontro(lato0, lato1, rng);
    round += e.round;
    for (const l of [0, 1]) { at[l] += e.lati[l].attacchi; co[l] += e.lati[l].colpi; }
    if (e.vincitore === 0) { v++; pvR += e.lati[0].pvRimasti / e.lati[0].pvIniziali; att += e.lati[0].attacchi; }
    else if (e.vincitore === 1) s++;
    else p++;
  }
  return {
    scontri: n,
    vittorie: v,
    sconfitte: s,
    pareggi: p,
    tassoVittoria: v / n,
    roundMedi: round / n,
    colpiti: [co[0] / Math.max(1, at[0]), co[1] / Math.max(1, at[1])],
    pvRimastiVincendo: v ? pvR / v : 0,
    attacchiPerVincere: v ? att / v : 0,
  };
}

/** Converte un personaggio della scheda in un combattente, con la prima arma e la tattica scelta. */
export function daPersonaggio(pg: Personaggio, tattica: Tattica = "neutra", a: Archivio = A, d: Derivati = derivati(pg, a)): Combattente {
  const arma = d.armi[0];
  const v = valori(pg, a);
  let incantesimo: IncantesimoPronto | undefined;
  if (d.magia) {
    const r = d.magia.rMassimo;
    const g = a.gradiniR.find((x) => x.r === r)!;
    // il colpo singolo più forte del gradino: i dadi guida della tabella (cap. 38), più talenti e Attacco
    incantesimo = {
      attivazione: d.magia.attivazione.azione,
      malusR: g.malus_attivazione,
      dadi: g.dadi_guida + d.magia.dadiExtra + v.attacco,
      danno: d.magia.dannoExtra,
      costo: g.costo_riserva,
      modo: "azione",
    };
  }
  return {
    nome: pg.nome,
    puntiVita: d.puntiVita,
    tempra: d.tempra,
    riserva: d.riserva ?? 0,
    colpire: arma?.valore ?? 0,
    dadi: arma?.dadi ?? 1,
    danno: arma?.danno ?? 0,
    schermo: d.schermoFisico.migliore,
    difesa: v.difesa,
    schermoMagico: d.schermoMagico,
    armatura: d.armatura ? { soglia: d.armatura.soglia, massimo: d.armatura.massimo, puntiArmatura: d.armatura.puntiArmatura } : undefined,
    scudo: d.scudo?.malusAttaccante,
    iniziativa: d.iniziativa,
    tattica,
    incantesimo,
    // chi ha un'arma da mischia e non lancia da lontano sta in mischia
    mischia: tattica !== "magia" || !!(arma && !a.armi.find((w) => w.id === arma.id)?.distanza && d.armatura),
  };
}
