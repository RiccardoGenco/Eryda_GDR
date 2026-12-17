// Valori del personaggio ricavati dal registro, e valori derivati (punti vita, Schermo, attivazione...).
import { archivio as A, ELEMENTI, MODI, trova, type Archivio, type ElementoId, type ModoId } from "./archivio";
import { chiaveAbilita, type Personaggio } from "./personaggio";

export interface Valori {
  livello: number;
  elementi: Record<ElementoId, number>;
  modi: Record<ModoId, number>;
  /** Grado per chiave d'abilità ("scherma", "lingue:antica"); l'origine è già inclusa. */
  abilita: Record<string, number>;
  attacco: number;
  difesa: number;
  agilita: number;
  puntiVitaComprati: number;
  tempraComprata: number;
  riservaComprata: number;
  tradizione: string | null;
  incantesimi: string[];
  tecniche: string[];
  pose: string[];
  puntiRicevuti: number;
  /** Punti dati dal Master (fine sessione o premi). */
  puntiDonati: number;
  puntiSpesi: number;
}

export function puntiPerLivello(livello: number, a: Archivio = A): number {
  const p = a.regole.punti;
  let tot = p.creazione;
  for (let l = 1; l <= livello; l++) tot += l >= p.dal_livello ? p.per_livello_dal_14 : p.per_livello;
  return tot;
}

/** Rilegge il registro e restituisce i valori attuali. */
export function valori(pg: Personaggio, a: Archivio = A): Valori {
  const v: Valori = {
    livello: pg.livelloIniziale,
    elementi: { corpo: 3, istinto: 3, cuore: 3, mente: 3 },
    modi: { azione: 0, resistenza: 0, percezione: 0 },
    abilita: {},
    attacco: 0,
    difesa: 0,
    agilita: 0,
    puntiVitaComprati: 0,
    tempraComprata: 0,
    riservaComprata: 0,
    tradizione: null,
    incantesimi: [],
    tecniche: [],
    pose: [],
    puntiRicevuti: 0,
    puntiDonati: 0,
    puntiSpesi: 0,
  };
  for (const o of pg.abilitaOrigine) {
    const k = chiaveAbilita(o.abilita, o.specializzazione);
    v.abilita[k] = (v.abilita[k] ?? 0) + a.regole.origine.grado;
  }
  for (const voce of pg.registro) {
    const q = voce.acquisto;
    v.puntiSpesi += voce.costo;
    switch (q.tipo) {
      case "elemento": v.elementi[q.chiave]++; break;
      case "modo": v.modi[q.chiave]++; break;
      case "abilita": {
        const k = chiaveAbilita(q.chiave, q.specializzazione);
        v.abilita[k] = (v.abilita[k] ?? 0) + 1;
        break;
      }
      case "attacco": v.attacco++; break;
      case "difesa": v.difesa++; break;
      case "agilita": v.agilita++; break;
      case "punti_vita": v.puntiVitaComprati += 2; break;
      case "tempra": v.tempraComprata++; break;
      case "riserva": v.riservaComprata++; break;
      case "tradizione": v.tradizione = q.chiave; break;
      case "incantesimo": v.incantesimi.push(q.chiave); break;
      case "tecnica": v.tecniche.push(q.chiave); break;
      case "posa": v.pose.push(q.chiave); break;
      case "livello": v.livello++; break;
      case "punti": v.puntiDonati += q.quantita; break;
    }
  }
  // all'arcano ogni livello porta i suoi punti; a sessione contano solo quelli del Master
  const livelloPunti = (pg.crescita ?? "arcano") === "arcano" ? v.livello : pg.livelloIniziale;
  v.puntiRicevuti = puntiPerLivello(livelloPunti, a) + v.puntiDonati;
  return v;
}

export function grado(v: Valori, abilita: string): number {
  // per le abilità multiple (Lingue, Artigianato) senza specializzazione conta la migliore
  if (v.abilita[abilita] !== undefined) return v.abilita[abilita];
  let best = 0;
  for (const [k, g] of Object.entries(v.abilita)) if (k.startsWith(abilita + ":")) best = Math.max(best, g);
  return best;
}

/** Somma degli effetti dei talenti raggiunti (tradizioni: talenti_tradizione; armi e armatura: talenti_abilita). */
export function talenti(abilitaId: string, g: number, a: Archivio = A): Record<string, number> {
  const tab = a.tradizioni.some((t) => t.abilita === abilitaId)
    ? a.talentiTradizione
    : a.talentiAbilita.filter((t) => t.abilita === abilitaId);
  const out: Record<string, number> = {};
  for (const t of tab) {
    if (t.grado > g) continue;
    for (const [k, n] of Object.entries(t.effetti)) if (k !== "tecnica") out[k] = (out[k] ?? 0) + n;
  }
  return out;
}

export function tetti(livello: number, a: Archivio = A) {
  const t = a.regole.tetti;
  return {
    abilita: 1 + Math.floor(livello / 4),
    attaccoDifesaAgilita: 1 + Math.floor(livello / 6),
    modo: livello >= t.modo.dal_livello ? t.modo.poi : t.modo.prima,
    elemento: livello >= t.elemento.dal_livello ? t.elemento.poi : t.elemento.prima,
    tempraComprata: 1 + Math.floor(livello / 2),
    riservaComprata: 1 + Math.floor(livello / 2),
    /** Acquisti da +2 punti vita (G3): 4 + livello. */
    acquistiPuntiVita: 4 + livello,
  };
}

/** Gradino R massimo lanciabile con la riserva (oltre, solo con la determinazione). */
export function rMassimo(pg: Personaggio, livello: number, a: Archivio = A): number {
  if (pg.rMassimo !== undefined) return pg.rMassimo;
  const tab = a.regole.r_massimo_per_livello;
  return tab ? tab[String(Math.min(livello, a.regole.livelli.max))] ?? 1 : 1;
}

export interface ArmaPronta {
  id: string;
  nome: string;
  abilita: string;
  valore: number;
  dadi: number;
  /** Danno fisso in più (talento +5). */
  danno: number;
  proprieta: string;
}

export interface Derivati {
  puntiVita: number;
  tempra: number;
  riserva: number | null;
  movimento: number;
  /** Iniziativa (cap. 23, 30): si tirano `dadi` d6 (1 + Agilità), si sommano e si aggiunge `modificatore`. */
  iniziativa: { dadi: number; modificatore: number };
  agilita: number;
  schermoFisico: { schivata: number; parataScherma: number; parataArmiPesanti: number; migliore: number };
  schermoMagico: Record<ModoId, number>;
  soglie: { svenuto: number; feritaGrave: number; morte: number };
  recuperoNottePv: number;
  determinazione: { caselle: number; utilizzabili: number; impegnate: number; ossessione: boolean; recuperoGiorni: number };
  /** Elemento + Modo, la base di ogni test (la griglia dei Dodici). */
  griglia: Record<ElementoId, Record<ModoId, number>>;
  magia: null | {
    tradizione: string;
    forma: ElementoId;
    fonte: ElementoId;
    modoDominante: ModoId;
    grado: number;
    attivazione: Record<ModoId, number>;
    dadiExtra: number;
    dannoExtra: number;
    rMassimo: number;
  };
  armi: ArmaPronta[];
  armatura: null | { nome: string; soglia: number; massimo: number; puntiArmatura: number; limite: string };
  scudo: null | { nome: string; malusAttaccante: number };
  tetti: ReturnType<typeof tetti>;
  puntiDisponibili: number;
}

export function derivati(pg: Personaggio, a: Archivio = A, v: Valori = valori(pg, a)): Derivati {
  const E = v.elementi;
  const M = v.modi;
  const g = (id: string) => grado(v, id);
  const armatura = pg.equipaggiamento.armatura ? trova(a.armature, pg.equipaggiamento.armatura, "armatura") : null;
  const scudo = pg.equipaggiamento.scudo ? trova(a.scudi, pg.equipaggiamento.scudo, "scudo") : null;
  const talArm = talenti("armatura", g("armatura"), a);
  const inamovibile = v.tecniche.includes("inamovibile");

  const griglia = {} as Derivati["griglia"];
  for (const e of ELEMENTI) {
    griglia[e] = {} as Record<ModoId, number>;
    for (const m of MODI) griglia[e][m] = E[e] + M[m];
  }

  let magia: Derivati["magia"] = null;
  if (v.tradizione) {
    const t = trova(a.tradizioni, v.tradizione, "tradizione");
    const gt = g(t.abilita);
    const tal = talenti(t.abilita, gt, a);
    const att = {} as Record<ModoId, number>;
    for (const m of MODI) att[m] = E[t.forma] + M[m] + gt + (tal.attivazione ?? 0);
    magia = {
      tradizione: t.id,
      forma: t.forma,
      fonte: t.fonte,
      modoDominante: t.modo_dominante,
      grado: gt,
      attivazione: att,
      dadiExtra: tal.dadi_incantesimi ?? 0,
      dannoExtra: tal.danno ?? 0,
      rMassimo: rMassimo(pg, v.livello, a),
    };
  }

  const armi: ArmaPronta[] = pg.equipaggiamento.armi.map((id) => {
    const w = trova(a.armi, id, "arma");
    const ga = g(w.abilita);
    const tal = talenti(w.abilita, ga, a);
    const modo = w.abilita === "tiro" ? M.percezione : M.azione;
    return {
      id: w.id,
      nome: w.nome,
      abilita: w.abilita,
      valore: E.istinto + modo + ga + (tal.colpire ?? 0),
      dadi: w.dadi + v.attacco + (tal.dadi_danno ?? 0),
      danno: tal.danno ?? 0,
      proprieta: w.proprieta,
    };
  });

  // talenti difensivi (G2): +1 allo Schermo ai gradi +2 e +5 dell'abilità con cui si para o si schiva
  const difensivo = (id: string) => talenti(id, g(id), a).schermo ?? 0;
  const parataS = g("scherma") + v.agilita + difensivo("scherma");
  const parataAP = g("armi_pesanti") + v.agilita + difensivo("armi_pesanti");
  const schivata = g("schivata") + v.agilita + difensivo("schivata");
  const impegnate = pg.stato.caselleImpegnate;

  return {
    puntiVita: (E.corpo + M.resistenza) * 3 + v.puntiVitaComprati,
    tempra: E.corpo + M.azione + v.tempraComprata,
    riserva: magia ? E[magia.fonte] + M.resistenza + v.riservaComprata : null,
    movimento: (E.corpo + M.azione + g("atletica")) * 2 + (armatura && !inamovibile ? armatura.movimento : 0),
    iniziativa: { dadi: 1 + v.agilita, modificatore: scudo?.id === "scudo_grande" ? -1 : 0 },
    agilita: v.agilita,
    schermoFisico: { schivata, parataScherma: parataS, parataArmiPesanti: parataAP, migliore: Math.max(schivata, parataS, parataAP) },
    schermoMagico: { azione: g("fermezza") + M.azione, resistenza: g("fermezza") + M.resistenza, percezione: g("fermezza") + M.percezione },
    soglie: { svenuto: 0, feritaGrave: -E.corpo, morte: -(E.corpo * 2) },
    recuperoNottePv: M.resistenza,
    determinazione: {
      caselle: 10,
      utilizzabili: E.cuore,
      impegnate,
      ossessione: impegnate > E.cuore,
      recuperoGiorni: 10 - E.cuore,
    },
    griglia,
    magia,
    armi,
    armatura: armatura
      ? {
          nome: armatura.nome,
          soglia: armatura.soglia + (talArm.soglia ?? 0),
          massimo: armatura.massimo,
          puntiArmatura: armatura.punti_armatura + (talArm.punti_armatura ?? 0),
          limite: armatura.limite,
        }
      : null,
    scudo: scudo ? { nome: scudo.nome, malusAttaccante: scudo.malus_attaccante } : null,
    tetti: tetti(v.livello, a),
    puntiDisponibili: v.puntiRicevuti - v.puntiSpesi,
  };
}
