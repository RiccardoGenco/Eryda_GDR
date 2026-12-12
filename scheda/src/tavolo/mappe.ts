// Mappe pronte per la griglia: un terreno disegnato (stile + seme, sempre uguale) e gli oggetti di scena già piazzati.
// Il Master ne sceglie una, poi sposta, toglie o aggiunge oggetti come su qualsiasi griglia.

export type Stile = "pietra" | "erba" | "fiume" | "roccia" | "terra" | "cripta";
export const STILI: [Stile, string][] = [
  ["pietra", "Lastre di pietra"], ["erba", "Prato"], ["fiume", "Prato con un fiume"], ["roccia", "Roccia di montagna"], ["terra", "Terra battuta"], ["cripta", "Cripta"],
];

export interface OggettoPronto { nome: string; x: number; y: number }
export interface MappaPronta { id: string; nome: string; descrizione: string; colonne: number; righe: number; stile: Stile; semi: number; oggetti: OggettoPronto[] }

/** Numeri casuali ripetibili dal seme. */
export function casuale(semi: number) {
  let s = (semi * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/** Le caselle d'acqua di una mappa con il fiume: una striscia che serpeggia da sinistra a destra. */
export function acqua(stile: string, semi: number, colonne: number, righe: number): Set<string> {
  const out = new Set<string>();
  if (stile !== "fiume") return out;
  const r = casuale(semi + 7);
  const fase = r() * 6, ampiezza = righe * (0.12 + r() * 0.1), largo = 1.4 + r() * 0.8;
  for (let x = 0; x < colonne; x++) {
    const centro = righe / 2 + Math.sin(x / colonne * Math.PI * 2 + fase) * ampiezza;
    for (let y = 0; y < righe; y++) if (Math.abs(y + 0.5 - centro) < largo) out.add(`${x}_${y}`);
  }
  return out;
}

function costruisci(base: Omit<MappaPronta, "oggetti">, piazza: (metti: (nome: string, x: number, y: number) => void, r: () => number, libera: (x: number, y: number) => boolean) => void): MappaPronta {
  const presi = new Set<string>();
  const acque = acqua(base.stile, base.semi, base.colonne, base.righe);
  const oggetti: OggettoPronto[] = [];
  const libera = (x: number, y: number) => x >= 0 && y >= 0 && x < base.colonne && y < base.righe && !presi.has(`${x}_${y}`) && !acque.has(`${x}_${y}`);
  const metti = (nome: string, x: number, y: number) => {
    x = Math.round(x); y = Math.round(y);
    if (!libera(x, y)) return;
    presi.add(`${x}_${y}`);
    oggetti.push({ nome, x, y });
  };
  piazza(metti, casuale(base.semi), libera);
  return { ...base, oggetti };
}

function radura(): MappaPronta {
  return costruisci({ id: "radura", nome: "Radura nel bosco", descrizione: "Un cerchio d'erba tra querce e abeti, con un fuoco al centro.", colonne: 22, righe: 16, stile: "erba", semi: 11 }, (metti, r) => {
    const cx = 11, cy = 8;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 22; x++) {
      const d = Math.hypot((x - cx) / 1.3, y - cy);
      if (d > 7 && r() < 0.45) metti(r() < 0.5 ? "Albero" : "Abete", x, y);
      else if (d > 5 && d <= 7 && r() < 0.18) metti("Cespuglio", x, y);
    }
    metti("Fuoco", cx, cy);
    metti("Ceppo", cx + 2, cy + 1); metti("Ceppo", cx - 2, cy - 1);
    metti("Masso", cx + 4, cy - 3); metti("Masso", cx - 5, cy + 3);
  });
}

function rovine(): MappaPronta {
  return costruisci({ id: "rovine", nome: "Rovine del tempio", descrizione: "Muri crollati, colonne in fila e macerie su lastre di pietra.", colonne: 20, righe: 16, stile: "pietra", semi: 23 }, (metti, r) => {
    // il recinto, con brecce
    for (let x = 3; x <= 16; x++) { if (r() > 0.25) metti("Muro", x, 2); if (r() > 0.3) metti("Muro", x, 13); }
    for (let y = 3; y <= 12; y++) { if (r() > 0.25 && (y < 7 || y > 8)) metti("Muro", 3, y); if (r() > 0.3) metti("Muro", 16, y); }
    for (let x = 6; x <= 13; x += 2) { metti("Colonna", x, 5); if (r() > 0.3) metti("Colonna", x, 10); }
    for (let i = 0; i < 10; i++) metti("Masso", 4 + r() * 12, 3 + r() * 10);
    metti("Cassa", 14, 11); metti("Cassa", 15, 11); metti("Barile", 15, 12);
    for (let i = 0; i < 8; i++) metti(r() < 0.5 ? "Cespuglio" : "Albero", r() * 20, r() < 0.5 ? r() * 2 : 14 + r() * 2);
  });
}

function guado(): MappaPronta {
  return costruisci({ id: "guado", nome: "Guado del fiume", descrizione: "Un fiume da attraversare, sassi per guadarlo, alberi sulle rive.", colonne: 24, righe: 16, stile: "fiume", semi: 5 }, (metti, r, libera) => {
    for (let i = 0; i < 70; i++) {
      const x = Math.floor(r() * 24), y = Math.floor(r() * 16);
      // sulle rive (una casella da un'acqua) cespugli e alberi; lontano alberi radi
      const riva = !libera(x, y - 1) || !libera(x, y + 1) || !libera(x, y - 2) || !libera(x, y + 2);
      if (riva) metti(r() < 0.6 ? "Cespuglio" : "Albero", x, y);
      else if (r() < 0.35) metti(r() < 0.5 ? "Albero" : "Abete", x, y);
    }
    for (let i = 0; i < 6; i++) metti("Masso", r() * 24, r() * 16);
  });
}

function passo(): MappaPronta {
  return costruisci({ id: "passo", nome: "Passo di montagna", descrizione: "Un sentiero stretto tra pareti di massi, qualche abete abbarbicato.", colonne: 22, righe: 14, stile: "roccia", semi: 31 }, (metti, r) => {
    for (let x = 0; x < 22; x++) {
      const centro = 7 + Math.sin(x / 3.5) * 2.2;
      for (let y = 0; y < 14; y++) {
        const d = Math.abs(y - centro);
        if (d > 3.2 && r() < 0.6) metti("Masso", x, y);
        else if (d > 2.4 && r() < 0.15) metti("Abete", x, y);
      }
    }
    metti("Masso", 11, 7); metti("Ceppo", 6, 8);
  });
}

function accampamento(): MappaPronta {
  return costruisci({ id: "accampamento", nome: "Accampamento", descrizione: "Tende intorno al fuoco dentro una palizzata, casse e barili.", colonne: 20, righe: 16, stile: "terra", semi: 47 }, (metti, r) => {
    for (let x = 2; x <= 17; x++) { metti("Palizzata", x, 1); if (x < 9 || x > 11) metti("Palizzata", x, 14); }
    for (let y = 2; y <= 13; y++) { metti("Palizzata", 2, y); metti("Palizzata", 17, y); }
    metti("Fuoco", 10, 8);
    [[6, 4], [13, 4], [6, 11], [14, 11], [9, 4]].forEach(([x, y]) => metti("Tenda", x, y));
    for (let i = 0; i < 7; i++) metti(r() < 0.5 ? "Cassa" : "Barile", 4 + r() * 12, 3 + r() * 10);
    for (let i = 0; i < 14; i++) metti(r() < 0.5 ? "Albero" : "Cespuglio", r() * 20, r() < 0.5 ? 0 : 15);
  });
}

function cripta(): MappaPronta {
  return costruisci({ id: "cripta", nome: "Cripta", descrizione: "Corridoi di pietra, una sala con colonne e sarcofagi.", colonne: 18, righe: 18, stile: "cripta", semi: 59 }, (metti) => {
    const pieno = (x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) metti("Muro", x, y); };
    // tutto muro, tranne corridoi e sala: si piazzano i muri dove non si cammina
    const vuoto = new Set<string>();
    const scava = (x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) vuoto.add(`${x}_${y}`); };
    scava(1, 8, 16, 9);      // corridoio est-ovest
    scava(8, 1, 9, 16);      // corridoio nord-sud
    scava(4, 3, 13, 6);      // sala nord
    scava(11, 11, 16, 16);   // camera dei sarcofagi
    scava(1, 12, 6, 16);     // ossario
    for (let y = 0; y < 18; y++) for (let x = 0; x < 18; x++) if (!vuoto.has(`${x}_${y}`)) pieno(x, y, x, y);
    for (let x = 5; x <= 12; x += 2) { metti("Colonna", x, 3); metti("Colonna", x, 6); }
    metti("Sarcofago", 12, 13); metti("Sarcofago", 14, 13); metti("Sarcofago", 12, 15); metti("Sarcofago", 14, 15);
    metti("Ossa", 2, 13); metti("Ossa", 4, 15); metti("Ossa", 5, 13);
    metti("Braciere", 8, 4); metti("Braciere", 9, 4);
  });
}

export const MAPPE: MappaPronta[] = [radura(), rovine(), guado(), passo(), accampamento(), cripta()];
