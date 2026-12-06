// Il file del personaggio: scelte iniziali, registro delle spese e stato di gioco.
// Tutti i valori (Elementi, abilità, punti vita...) si ricavano rileggendo il registro.
import type { ElementoId, ModoId } from "./archivio";

export type Acquisto =
  | { tipo: "elemento"; chiave: ElementoId }
  | { tipo: "modo"; chiave: ModoId }
  | { tipo: "abilita"; chiave: string; specializzazione?: string }
  | { tipo: "attacco" | "difesa" | "agilita" }
  /** +2 punti vita */
  | { tipo: "punti_vita" }
  | { tipo: "tempra" }
  | { tipo: "riserva" }
  | { tipo: "tradizione"; chiave: string }
  | { tipo: "incantesimo"; chiave: string }
  | { tipo: "tecnica"; chiave: string }
  | { tipo: "posa"; chiave: string }
  /** Un nuovo arcano: +1 livello, porta nuovi punti. */
  | { tipo: "livello"; arcano?: string }
  /** Punti di crescita dati dal Master (fine sessione o premio). */
  | { tipo: "punti"; quantita: number; motivo?: string };

/** Come il Master dà i punti: tutti all'arcano, oppure a fine sessione. */
export type ModoCrescita = "arcano" | "sessione";

export interface VoceRegistro {
  acquisto: Acquisto;
  /** Livello del personaggio al momento della spesa. */
  livello: number;
  costo: number;
  quando: string;
  nota?: string;
  /** Confermata: non si può più togliere. Le voci non confermate sono la bozza. */
  confermata?: boolean;
}

export interface Promessa {
  id: string;
  livello: string; // livelli_promessa.id
  a_chi: string;
  cosa: string;
  caselle: number;
  stato: "attiva" | "mantenuta" | "violata";
}

export interface Personaggio {
  formato: 1;
  id: string;
  nome: string;
  giocatore?: string;
  popolo: string;
  segno?: string;
  origine?: string;
  /** Le due abilità a +1 concesse dal Master per l'origine: gratuite. */
  abilitaOrigine: { abilita: string; specializzazione?: string }[];
  livelloIniziale: number;
  /** Come arrivano i punti dopo la creazione (scelta del Master). Se manca: "arcano". */
  crescita?: ModoCrescita;
  /** Gradino R massimo scelto a mano, finché il manuale non lo stabilisce (Q_R_MAX). */
  rMassimo?: number;
  registro: VoceRegistro[];
  equipaggiamento: {
    armi: string[];
    armatura?: string;
    scudo?: string;
    oggetti: { nome: string; quantita: number }[];
    monete: { corone: number; scudi: number; chiodi: number };
  };
  stato: {
    puntiVita?: number;
    tempra?: number;
    riserva?: number;
    puntiArmatura?: number;
    caselleImpegnate: number;
    condizioni: string[];
    feriteGravi: { nome: string; effetto: string; fino_a?: string }[];
    posaAttiva?: string;
  };
  promesse: Promessa[];
  aspetto?: string;
  storia?: string;
  note?: string;
  /** Ritratto come data URL (png/jpeg) o link. */
  ritratto?: string;
}

export function nuovoPersonaggio(dati: { id: string; nome: string; popolo: string; giocatore?: string }): Personaggio {
  return {
    formato: 1,
    id: dati.id,
    nome: dati.nome,
    giocatore: dati.giocatore,
    popolo: dati.popolo,
    abilitaOrigine: [],
    livelloIniziale: 1,
    registro: [],
    equipaggiamento: { armi: [], oggetti: [], monete: { corone: 0, scudi: 0, chiodi: 0 } },
    stato: { caselleImpegnate: 0, condizioni: [], feriteGravi: [] },
    promesse: [],
  };
}

/** Chiave di un'abilità con specializzazione: "lingue:antica", "artigianato:fabbro". */
export function chiaveAbilita(abilita: string, specializzazione?: string): string {
  return specializzazione ? `${abilita}:${specializzazione.trim().toLowerCase()}` : abilita;
}
