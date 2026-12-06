// Tipi e caricamento dell'archivio (dati/*.json). L'archivio è l'unica fonte delle regole numeriche.
import abilita from "../../dati/abilita.json";
import armature from "../../dati/armature.json";
import armi from "../../dati/armi.json";
import condizioni from "../../dati/condizioni.json";
import elementi from "../../dati/elementi.json";
import gradiniR from "../../dati/gradini_r.json";
import incantesimi from "../../dati/incantesimi.json";
import livelliPromessa from "../../dati/livelli_promessa.json";
import modi from "../../dati/modi.json";
import popoli from "../../dati/popoli.json";
import pose from "../../dati/pose.json";
import questioni from "../../dati/questioni_aperte.json";
import regole from "../../dati/regole.json";
import scudi from "../../dati/scudi.json";
import segni from "../../dati/segni.json";
import sblocchiPose from "../../dati/sblocchi_pose_popolo.json";
import talentiAbilita from "../../dati/talenti_abilita.json";
import talentiTradizione from "../../dati/talenti_tradizione.json";
import lingue from "../../dati/lingue.json";
import tecniche from "../../dati/tecniche.json";
import tradizioni from "../../dati/tradizioni.json";
import schermo from "../../dati/schermo.json";
import difficolta from "../../dati/difficolta.json";
import azioni from "../../dati/azioni.json";
import manovre from "../../dati/manovre.json";
import feriteGravi from "../../dati/ferite_gravi.json";
import modificatoriAttivazione from "../../dati/modificatori_attivazione.json";
import oggetti from "../../dati/oggetti.json";
import oggettiMagici from "../../dati/oggetti_magici.json";

export type ElementoId = "corpo" | "istinto" | "cuore" | "mente";
export type ModoId = "azione" | "resistenza" | "percezione";
export const ELEMENTI: ElementoId[] = ["corpo", "istinto", "cuore", "mente"];
export const MODI: ModoId[] = ["azione", "resistenza", "percezione"];

export interface Abilita {
  id: string;
  nome: string;
  multipla: boolean;
  specializzazione: string | null;
  test_tipico: { elemento: string; modo: string } | null;
  richiede_addestramento: "no" | "in parte" | "sempre";
  categoria: string;
  difensiva: boolean;
  tradizione: string | null;
  min: number;
  max: number;
  da_decidere?: string[];
}
export interface Tradizione {
  id: string;
  nome: string;
  abilita: string;
  scuole: string[];
  forma: ElementoId;
  fonte: ElementoId;
  modo_dominante: ModoId;
}
export interface GradinoR {
  r: number;
  grado: number;
  trucchetto: boolean;
  malus_attivazione: number;
  costo_riserva: number;
  costo_punti: number;
  dadi_guida: number;
}
export interface Incantesimo {
  id: string;
  nome: string;
  tradizione: string;
  scuola: string;
  sezione: string;
  area: boolean;
  r: number;
  solo_gruppo: boolean;
  tipo: string;
  effetto: string;
  dadi: string | null;
  modo: ModoId | null;
  gittata: string;
  durata: string;
  concentrazione: string | null;
}
export interface Posa {
  id: string;
  nome: string;
  livello: "base" | "avanzata" | "mortale" | "occulta";
  popolo: string | null;
  ruolo: "lama" | "scudo" | "passo" | null;
  effetto: string;
  prezzo: string;
  sblocco_livello: number | null;
}
export interface Tecnica {
  id: string;
  nome: string;
  abilita: string;
  variante: string | null;
  tradizione: string | null;
  grado: 3 | 6;
  effetto: string;
}
export interface Arma {
  id: string;
  nome: string;
  dadi: number;
  mani: string | null;
  abilita: string;
  proprieta: string;
  prezzo: string | null;
  distanza: boolean;
}
export interface Armatura {
  id: string;
  nome: string;
  soglia: number;
  massimo: number;
  punti_armatura: number;
  limite: string;
  furtivita: number;
  movimento: number;
}
export interface Scudo {
  id: string;
  nome: string;
  malus_attaccante: number;
  limite: string;
}
export interface Popolo {
  id: string;
  nome: string;
  detto: string | null;
  descrizione: string;
  nomi_tipici: string[];
  magia: string | null;
  giocabile: boolean;
}

export interface Regole {
  livelli: { min: number; max: number; iniziale: number };
  punti: {
    creazione: number; per_livello: number; per_livello_dal_14: number; dal_livello: number;
    esperienza?: {
      nota: string;
      modi: { id: string; nome: string; testo: string }[];
      predefinito: string;
      tabella_sessione: { voce: string; punti: string; nota: string }[];
      ritmo_consigliato: string;
      massimo_consigliato_sessione: number;
    };
  };
  tetti: {
    modo: { prima: number; dal_livello: number; poi: number };
    elemento: { prima: number; dal_livello: number; poi: number };
  };
  origine: { abilita_gratuite: number; grado: number };
  /** Gradino R massimo lanciabile per livello. Assente finché il manuale non lo stabilisce (Q_R_MAX). */
  r_massimo_per_livello?: Record<string, number>;
}

export interface Archivio {
  elementi: typeof elementi;
  modi: typeof modi;
  abilita: Abilita[];
  tradizioni: Tradizione[];
  gradiniR: GradinoR[];
  talentiTradizione: { grado: number; testo: string; effetti: Record<string, number> }[];
  talentiAbilita: { abilita: string; grado: number; testo: string; effetti: Record<string, number> }[];
  lingue: typeof lingue;
  incantesimi: Incantesimo[];
  pose: Posa[];
  sblocchiPose: typeof sblocchiPose;
  tecniche: Tecnica[];
  popoli: Popolo[];
  segni: { id: string; titolo: string; nome: string }[];
  armi: Arma[];
  armature: Armatura[];
  scudi: Scudo[];
  condizioni: typeof condizioni;
  livelliPromessa: typeof livelliPromessa;
  questioni: typeof questioni;
  regole: Regole;
  /** Lo schermo rapido: le regole che servono al tavolo. */
  schermo: { id: string; titolo: string; capitoli: number[]; testo: string[]; tabelle?: string[] }[];
  difficolta: typeof difficolta;
  azioni: typeof azioni;
  manovre: typeof manovre;
  feriteGravi: typeof feriteGravi;
  modificatoriAttivazione: typeof modificatoriAttivazione;
  oggetti: typeof oggetti;
  oggettiMagici: typeof oggettiMagici;
}

export const archivio: Archivio = {
  elementi,
  modi,
  abilita: abilita as Abilita[],
  tradizioni: tradizioni as Tradizione[],
  gradiniR: gradiniR as GradinoR[],
  talentiTradizione: talentiTradizione as unknown as Archivio["talentiTradizione"],
  talentiAbilita: talentiAbilita as unknown as Archivio["talentiAbilita"],
  lingue,
  incantesimi: incantesimi as Incantesimo[],
  pose: pose as Posa[],
  sblocchiPose,
  tecniche: tecniche as Tecnica[],
  popoli,
  segni,
  armi: armi as Arma[],
  armature: armature as Armatura[],
  scudi: scudi as Scudo[],
  condizioni,
  livelliPromessa,
  questioni,
  regole: regole as unknown as Regole,
  schermo,
  difficolta,
  azioni,
  manovre,
  feriteGravi,
  modificatoriAttivazione,
  oggetti,
  oggettiMagici,
};

/** Cerca una voce per id; lancia un errore chiaro se manca. */
export function trova<T extends { id: string }>(lista: T[], id: string, cosa: string): T {
  const x = lista.find((v) => v.id === id);
  if (!x) throw new Error(`${cosa} sconosciuto: ${id}`);
  return x;
}
