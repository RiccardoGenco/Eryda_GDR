// Costi, tetti e level up: cosa si può comprare, quanto costa, e come si registra la spesa.
import { archivio as A, ELEMENTI, MODI, trova, type Archivio } from "./archivio";
import { grado, rMassimo, tetti, valori, type Valori } from "./calcoli";
import { chiaveAbilita, type Acquisto, type Personaggio } from "./personaggio";

export interface Esito {
  costo: number;
  ammesso: boolean;
  motivo?: string;
  /** Solo per gli incantesimi: preso con uno dei posti gratuiti. */
  gratis?: boolean;
}

const no = (costo: number, motivo: string): Esito => ({ costo, ammesso: false, motivo });

/** Posti gratuiti per gli incantesimi: 2 per ogni gradino da R 3 al massimo lanciabile; i trucchetti sono sempre gratis. */
export function postiGratuiti(pg: Personaggio, v: Valori = valori(pg), a: Archivio = A) {
  const rMax = rMassimo(pg, v.livello, a);
  const posti: Record<number, { totali: number; usati: number }> = {};
  for (const g of a.gradiniR) if (!g.trucchetto && g.r <= rMax) posti[g.r] = { totali: 2, usati: 0 };
  for (const voce of pg.registro) {
    const q = voce.acquisto;
    if (q.tipo !== "incantesimo" || voce.costo !== 0) continue;
    const inc = a.incantesimi.find((i) => i.id === q.chiave);
    if (inc && posti[inc.r]) posti[inc.r].usati++;
  }
  return posti;
}

/** Costo e grado minimo per imparare le pose comuni a tutti (cap. 31). */
export const REQUISITI_POSE_COMUNI: Record<string, { costo: number; grado: number }> = {
  avanzata: { costo: 2, grado: 1 },
  mortale: { costo: 4, grado: 3 },
  occulta: { costo: 6, grado: 5 },
};
/** Abilità che aprono le pose comuni: le abilità d'arma, Lotta e Schivata. */
const ABILITA_POSE = ["scherma", "armi_pesanti", "tiro", "lotta", "schivata"];

/** La posa da cui ne parte un'altra ("come Valanga, e..."): va conosciuta prima. */
export function posaDiPartenza(p: Archivio["pose"][number], a: Archivio = A) {
  const m = /^come ([^,]+?)(?:,| e | ma |$)/i.exec(p.effetto);
  if (!m) return undefined;
  const nome = m[1].trim().toLowerCase();
  return a.pose.find((x) => x.id !== p.id && x.nome.toLowerCase() === nome);
}

export function costoAcquisto(pg: Personaggio, q: Acquisto, a: Archivio = A): Esito {
  const v = valori(pg, a);
  const T = tetti(v.livello, a);
  const saldo = v.puntiRicevuti - v.puntiSpesi;
  const conSaldo = (costo: number, extra?: Partial<Esito>): Esito =>
    costo > saldo ? { costo, ammesso: false, motivo: `servono ${costo} punti, ne restano ${saldo}`, ...extra } : { costo, ammesso: true, ...extra };

  switch (q.tipo) {
    case "elemento": {
      const nuovo = v.elementi[q.chiave] + 1;
      if (nuovo > T.elemento) return no(nuovo * 2, `Elemento al massimo (${T.elemento}) per il livello ${v.livello}`);
      return conSaldo(nuovo * 2);
    }
    case "modo": {
      const nuovo = v.modi[q.chiave] + 1;
      if (nuovo > T.modo) return no(nuovo * 2, `Modo al massimo (${T.modo}) per il livello ${v.livello}`);
      return conSaldo(nuovo * 2);
    }
    case "abilita": {
      const ab = trova(a.abilita, q.chiave, "abilità");
      if (ab.multipla && !q.specializzazione) return no(0, `${ab.nome}: indica ${ab.specializzazione === "lingua" ? "la lingua" : "il mestiere"}`);
      const k = chiaveAbilita(q.chiave, q.specializzazione);
      const nuovo = (v.abilita[k] ?? 0) + 1;
      if (nuovo > Math.min(T.abilita, ab.max)) return no(nuovo, `abilità al massimo (+${Math.min(T.abilita, ab.max)}) per il livello ${v.livello}`);
      if (ab.tradizione && v.tradizione && ab.tradizione !== v.tradizione && nuovo === 1)
        return conSaldo(nuovo, { motivo: "seconda tradizione: possibile, ma riserva e attivazione seguono la prima scelta" });
      return conSaldo(nuovo);
    }
    case "attacco":
    case "difesa":
    case "agilita": {
      const nuovo = v[q.tipo] + 1;
      if (nuovo > T.attaccoDifesaAgilita) return no(nuovo * 3, `al massimo ${T.attaccoDifesaAgilita} per il livello ${v.livello}`);
      return conSaldo(nuovo * 3);
    }
    case "punti_vita":
      if (v.puntiVitaComprati / 2 + 1 > T.acquistiPuntiVita)
        return no(1, `punti vita comprati al massimo (${T.acquistiPuntiVita} acquisti da +2): 4 + livello`);
      return conSaldo(1);
    case "tempra":
      if (v.tempraComprata + 1 > T.tempraComprata) return no(1, `Tempra comprata al massimo (${T.tempraComprata}): 1 + metà del livello`);
      return conSaldo(1);
    case "riserva":
      if (!v.tradizione) return no(1, "serve una tradizione magica");
      if (v.riservaComprata + 1 > T.riservaComprata) return no(1, `riserva comprata al massimo (${T.riservaComprata}): 1 + metà del livello`);
      return conSaldo(1);
    case "tradizione":
      if (v.tradizione) return no(0, "la tradizione è già scelta");
      trova(a.tradizioni, q.chiave, "tradizione");
      return { costo: 0, ammesso: true };
    case "incantesimo": {
      const inc = trova(a.incantesimi, q.chiave, "incantesimo");
      if (v.incantesimi.includes(inc.id)) return no(0, "già conosciuto");
      if (!v.tradizione) return no(0, "serve una tradizione magica");
      if (inc.tradizione !== v.tradizione) return no(0, "incantesimo di un'altra tradizione");
      if (inc.solo_gruppo) return no(0, "si lancia solo in gruppo: si impara giocando");
      const g = a.gradiniR.find((x) => x.r === inc.r)!;
      if (g.trucchetto) return { costo: 0, ammesso: true, gratis: true };
      const posto = postiGratuiti(pg, v, a)[inc.r];
      if (posto && posto.usati < posto.totali) return { costo: 0, ammesso: true, gratis: true };
      const sopra = inc.r > rMassimo(pg, v.livello, a);
      return conSaldo(g.costo_punti, sopra ? { motivo: "sopra il tuo gradino: da solo lo lanci solo con la determinazione" } : {});
    }
    case "tecnica": {
      const t = trova(a.tecniche, q.chiave, "tecnica");
      if (v.tecniche.includes(t.id)) return no(0, "già scelta");
      const g = grado(v, t.abilita);
      if (g < t.grado) return no(0, `serve ${t.abilita} +${t.grado}`);
      const gia = v.tecniche.map((id) => a.tecniche.find((x) => x.id === id)!).filter((x) => x.abilita === t.abilita && x.grado === t.grado);
      if (gia.length) return no(0, `tecnica di grado +${t.grado} già scelta: ${gia[0].nome}`);
      return { costo: 0, ammesso: true };
    }
    case "posa": {
      const p = trova(a.pose, q.chiave, "posa");
      if (v.pose.includes(p.id)) return no(0, "già presa");
      const base = posaDiPartenza(p, a);
      if (base && !v.pose.includes(base.id) && !(base.livello === "base" && !base.popolo))
        return no(0, `serve prima la posa ${base.nome}`);
      if (!p.popolo) {
        // Pose comuni (cap. 31): le base sono di tutti; le altre si imparano con i requisiti e i punti.
        if (p.livello === "base") return no(0, "le pose base comuni sono di tutti: non si comprano");
        const req = REQUISITI_POSE_COMUNI[p.livello];
        if (!req) return no(0, "posa non acquistabile");
        const migliore = Math.max(...ABILITA_POSE.map((id) => grado(v, id)));
        if (migliore < req.grado) return no(req.costo, `serve un'abilità d'arma, Lotta o Schivata almeno +${req.grado}`);
        return conSaldo(req.costo);
      }
      if (p.popolo !== pg.popolo) return no(0, "posa di un altro popolo: si impara da un maestro");
      const prese = v.pose.map((id) => a.pose.find((x) => x.id === id)!).filter((x) => x.popolo === pg.popolo);
      const n = (liv: string) => prese.filter((x) => x.livello === liv).length + (p.livello === liv ? 1 : 0);
      const L = v.livello;
      const ok =
        p.livello === "base" ? n("base") <= 1
        : p.livello === "occulta" ? L >= 20 && n("occulta") <= 1
        : n("avanzata") <= (L >= 5 ? 1 : 0) + (L >= 15 ? 1 : 0) &&
          n("mortale") <= (L >= 10 ? 1 : 0) + (L >= 15 ? 1 : 0) &&
          n("avanzata") + n("mortale") <= (L >= 5 ? 1 : 0) + (L >= 10 ? 1 : 0) + (L >= 15 ? 1 : 0);
      if (!ok) return no(0, L < (p.sblocco_livello ?? 0) ? `si sblocca al livello ${p.sblocco_livello}` : "nessuna posa di questo livello ancora da scegliere");
      return { costo: 0, ammesso: true };
    }
    case "livello":
      if (v.livello >= a.regole.livelli.max) return no(0, "livello massimo");
      return { costo: 0, ammesso: true };
    case "punti":
      if (!Number.isInteger(q.quantita) || q.quantita === 0) return no(0, "quantità non valida");
      if (v.puntiRicevuti + q.quantita < v.puntiSpesi) return no(0, "non si possono togliere punti già spesi");
      return { costo: 0, ammesso: true };
  }
}

/** Registra un acquisto; lancia un errore se non è ammesso. Restituisce un nuovo personaggio. */
export function acquista(pg: Personaggio, q: Acquisto, a: Archivio = A, quando = new Date().toISOString()): Personaggio {
  const e = costoAcquisto(pg, q, a);
  if (!e.ammesso) throw new Error(e.motivo ?? "acquisto non ammesso");
  const v = valori(pg, a);
  return { ...pg, registro: [...pg.registro, { acquisto: q, livello: v.livello, costo: e.costo, quando }] };
}

/** Annulla l'ultima voce del registro, se non è confermata. */
export function annullaUltimo(pg: Personaggio): Personaggio {
  if (pg.registro.at(-1)?.confermata) return pg;
  return { ...pg, registro: pg.registro.slice(0, -1) };
}

/** Le scelte non ancora confermate. */
export function bozza(pg: Personaggio) {
  return pg.registro.map((voce, indice) => ({ voce, indice })).filter((x) => !x.voce.confermata);
}

/** Conferma tutte le scelte in bozza: da qui in poi non si possono togliere. */
export function conferma(pg: Personaggio): Personaggio {
  return { ...pg, registro: pg.registro.map((v) => (v.confermata ? v : { ...v, confermata: true })) };
}

export const stessoAcquisto = (x: Acquisto, y: Acquisto) =>
  x.tipo === y.tipo &&
  ("chiave" in x ? x.chiave : undefined) === ("chiave" in y ? y.chiave : undefined) &&
  ("specializzazione" in x ? x.specializzazione?.trim().toLowerCase() : undefined) ===
    ("specializzazione" in y ? y.specializzazione?.trim().toLowerCase() : undefined);

const descrizioneBreve = (q: Acquisto) => ("chiave" in q ? `${q.tipo} ${q.chiave}` : q.tipo);

/**
 * Toglie una scelta in bozza. Le scelte successive vengono riapplicate e ricalcolate
 * (i costi possono cambiare); se una di esse non sta più in piedi, si rifiuta e dice quale togliere prima.
 */
export function togli(pg: Personaggio, indice: number, a: Archivio = A): Personaggio {
  const voce = pg.registro[indice];
  if (!voce) throw new Error("scelta inesistente");
  if (voce.confermata) throw new Error("scelta già confermata: non si può togliere");
  let nuovo: Personaggio = { ...pg, registro: pg.registro.slice(0, indice) };
  for (const dopo of pg.registro.slice(indice + 1)) {
    const e = costoAcquisto(nuovo, dopo.acquisto, a);
    if (!e.ammesso) throw new Error(`prima togli la scelta successiva che dipende da questa (${descrizioneBreve(dopo.acquisto)}: ${e.motivo})`);
    const lv = valori(nuovo, a).livello;
    nuovo = { ...nuovo, registro: [...nuovo.registro, { ...dopo, livello: lv, costo: e.costo }] };
  }
  return nuovo;
}

/** Toglie l'ultima scelta in bozza uguale a questa (il "−" accanto a "+1"). */
export function togliUltima(pg: Personaggio, q: Acquisto, a: Archivio = A): Personaggio {
  const b = bozza(pg).filter((x) => stessoAcquisto(x.voce.acquisto, q));
  if (!b.length) throw new Error("niente da togliere: nessuna scelta in bozza di questo tipo");
  return togli(pg, b[b.length - 1].indice, a);
}

/** Tutto ciò che si può comprare adesso, con costo e motivo se non è ammesso. */
export function opzioni(pg: Personaggio, a: Archivio = A) {
  const v = valori(pg, a);
  const out: { acquisto: Acquisto; nome: string; esito: Esito }[] = [];
  const add = (acquisto: Acquisto, nome: string) => out.push({ acquisto, nome, esito: costoAcquisto(pg, acquisto, a) });
  for (const e of ELEMENTI) add({ tipo: "elemento", chiave: e }, a.elementi.find((x) => x.id === e)!.nome);
  for (const m of MODI) add({ tipo: "modo", chiave: m }, a.modi.find((x) => x.id === m)!.nome);
  for (const ab of a.abilita) {
    if (ab.multipla) {
      for (const k of Object.keys(v.abilita).filter((k) => k.startsWith(ab.id + ":")))
        add({ tipo: "abilita", chiave: ab.id, specializzazione: k.split(":")[1] }, `${ab.nome} (${k.split(":")[1]})`);
    } else add({ tipo: "abilita", chiave: ab.id }, ab.nome);
  }
  add({ tipo: "attacco" }, "Attacco");
  add({ tipo: "difesa" }, "Difesa");
  add({ tipo: "agilita" }, "Agilità");
  add({ tipo: "punti_vita" }, "+2 punti vita");
  add({ tipo: "tempra" }, "+1 Tempra");
  if (v.tradizione) add({ tipo: "riserva" }, "+1 riserva");
  if (!v.tradizione) for (const t of a.tradizioni) add({ tipo: "tradizione", chiave: t.id }, t.nome);
  else
    for (const i of a.incantesimi.filter((i) => i.tradizione === v.tradizione && !v.incantesimi.includes(i.id)))
      add({ tipo: "incantesimo", chiave: i.id }, `${i.nome} (R ${i.r})`);
  for (const t of a.tecniche.filter((t) => grado(v, t.abilita) >= t.grado && !v.tecniche.includes(t.id)))
    add({ tipo: "tecnica", chiave: t.id }, t.nome);
  for (const p of a.pose.filter((p) => p.popolo === pg.popolo && !v.pose.includes(p.id))) add({ tipo: "posa", chiave: p.id }, p.nome);
  // le pose comuni oltre le base si imparano con i punti (cap. 31)
  for (const p of a.pose.filter((p) => !p.popolo && p.livello !== "base" && !v.pose.includes(p.id))) add({ tipo: "posa", chiave: p.id }, p.nome);
  return out;
}
