// Personaggi d'esempio per i test.
import { acquista, nuovoPersonaggio, type Acquisto, type Personaggio } from "../src";

export function hilde(): Personaggio {
  let pg = nuovoPersonaggio({ id: "hilde", nome: "Hilde di Frostald", popolo: "hrimir" });
  pg = { ...pg, segno: "la_madre_misericordiosa", abilitaOrigine: [{ abilita: "erudizione" }, { abilita: "medicina" }] };
  const spese: Acquisto[] = [
    ...Array(3).fill({ tipo: "elemento", chiave: "cuore" }),
    ...Array(2).fill({ tipo: "elemento", chiave: "corpo" }),
    { tipo: "elemento", chiave: "istinto" },
    { tipo: "elemento", chiave: "mente" },
    ...Array(3).fill({ tipo: "modo", chiave: "resistenza" }),
    ...Array(2).fill({ tipo: "modo", chiave: "azione" }),
    { tipo: "modo", chiave: "percezione" },
    { tipo: "tradizione", chiave: "divina" },
    ...["divina", "fermezza", "armi_pesanti", "armatura", "allerta", "persuasione", "comando"].map((k) => ({ tipo: "abilita", chiave: k }) as Acquisto),
    { tipo: "attacco" },
    { tipo: "difesa" },
    { tipo: "agilita" },
    ...Array(5).fill({ tipo: "punti_vita" }),
    { tipo: "posa", chiave: "scudo_degli_avi" },
    { tipo: "incantesimo", chiave: "lenire" },
    { tipo: "incantesimo", chiave: "benedizione" },
  ];
  for (const q of spese) pg = acquista(pg, q, undefined, "2026-12-06T00:00:00Z");
  return {
    ...pg,
    equipaggiamento: { ...pg.equipaggiamento, armi: ["mazza"], armatura: "cuoio", scudo: "scudo_piccolo" },
  };
}

