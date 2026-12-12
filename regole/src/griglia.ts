// La griglia di combattimento: distanze e movimento in caselle. Funzioni pure, usate dal tavolo di gioco.
// Proposte (il manuale non dice nulla di griglie):
// - 1 casella = 1 metro: la lancia "colpisce a 2 metri, −1 contro chi ti è accanto" (cap. 45) distingue 1 e 2 metri.
// - diagonali alternate da 1 e da 2 caselle: il movimento è in metri (cap. 30) e una diagonale vale circa 1,4.

export interface Casella { x: number; y: number }

/** Distanza in caselle con le diagonali alternate (1, 2, 1, 2...). */
export function distanza(a: Casella, b: Casella): number {
  const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y);
  return Math.max(dx, dy) + Math.floor(Math.min(dx, dy) / 2);
}

/** Caselle percorribili in un round: movimento in metri diviso il lato della casella. */
export function passi(movimentoMetri: number, metriCasella = 1): number {
  return Math.max(0, Math.floor(movimentoMetri / metriCasella + 1e-9));
}

/** Distanza in metri tra due caselle. */
export const metri = (a: Casella, b: Casella, metriCasella = 1) => distanza(a, b) * metriCasella;

/** Le caselle raggiungibili da una posizione (senza ostacoli), dentro la griglia. */
export function raggiungibili(da: Casella, nPassi: number, colonne: number, righe: number): Casella[] {
  const out: Casella[] = [];
  for (let y = Math.max(0, da.y - nPassi); y <= Math.min(righe - 1, da.y + nPassi); y++)
    for (let x = Math.max(0, da.x - nPassi); x <= Math.min(colonne - 1, da.x + nPassi); x++)
      if (distanza(da, { x, y }) <= nPassi) out.push({ x, y });
  return out;
}

/** Ordine dei turni: iniziativa più alta, poi Agilità più alta, poi a caso (proposta per i pareggi). Gli oggetti di scena non agiscono. */
export function ordineTurni<T extends { id: string; tipo: string; iniziativa: number | null; agilita: number; spareggio?: number }>(pedine: T[]): T[] {
  return pedine
    .filter((p) => p.tipo !== "oggetto")
    .sort((a, b) => (b.iniziativa ?? -99) - (a.iniziativa ?? -99) || b.agilita - a.agilita || (a.spareggio ?? 0) - (b.spareggio ?? 0) || (a.id < b.id ? -1 : 1));
}
