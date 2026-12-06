// Dove si salvano i personaggi. Oggi nel browser; domani anche online (Supabase) con la stessa interfaccia.
import type { Personaggio } from "@eryda/regole";

export interface Magazzino {
  elenco(): Promise<Personaggio[]>;
  salva(pg: Personaggio): Promise<void>;
  elimina(id: string): Promise<void>;
}

const CHIAVE = "eryda.personaggi.v1";

export const magazzinoLocale: Magazzino = {
  async elenco() {
    try {
      return JSON.parse(localStorage.getItem(CHIAVE) ?? "[]") as Personaggio[];
    } catch {
      return [];
    }
  },
  async salva(pg) {
    const tutti = (await this.elenco()).filter((x) => x.id !== pg.id);
    localStorage.setItem(CHIAVE, JSON.stringify([...tutti, pg]));
  },
  async elimina(id) {
    const tutti = (await this.elenco()).filter((x) => x.id !== id);
    localStorage.setItem(CHIAVE, JSON.stringify(tutti));
  },
};

export function esportaFile(pg: Personaggio) {
  const blob = new Blob([JSON.stringify(pg, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${pg.nome.replace(/[^\p{L}\p{N}]+/gu, "_") || "personaggio"}.eryda.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export async function importaFile(file: File): Promise<Personaggio> {
  const pg = JSON.parse(await file.text()) as Personaggio;
  if (pg.formato !== 1 || !pg.id || !Array.isArray(pg.registro)) throw new Error("Non è un file personaggio di Eryda");
  return pg;
}

/** Riduce un'immagine caricata a un data URL leggero, per non riempire il salvataggio del browser. */
export function immagineRidotta(file: File, lato = 640): Promise<string> {
  return new Promise((ok, ko) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, lato / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      ok(c.toDataURL("image/jpeg", 0.85));
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => ko(new Error("Immagine non leggibile"));
    img.src = URL.createObjectURL(file);
  });
}
