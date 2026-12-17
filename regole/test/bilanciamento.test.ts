import { describe, expect, it } from "vitest";
import { acquista, costoAcquisto, derivati, malusR, risolviAttacco, EFFETTI_POSA, tetti, type Personaggio } from "../src";
import { hilde } from "./personaggi";

describe("correzioni del test di bilanciamento", () => {
  it("punti vita comprati: al massimo 4 + livello acquisti", () => {
    const pg = hilde(); // ne ha già comprati 5 al livello 1
    expect(tetti(1).acquistiPuntiVita).toBe(5);
    expect(costoAcquisto(pg, { tipo: "punti_vita" })).toMatchObject({ ammesso: false });
    const su = acquista(pg, { tipo: "livello" });
    expect(costoAcquisto(su, { tipo: "punti_vita" })).toMatchObject({ ammesso: true, costo: 1 });
  });

  it("talenti difensivi: +1 allo Schermo ai gradi +2 e +5 di parata e schivata", () => {
    let pg: Personaggio = hilde();
    for (let i = 0; i < 3; i++) pg = acquista(pg, { tipo: "livello" });
    const prima = derivati(pg).schermoFisico.parataArmiPesanti;
    pg = acquista(pg, { tipo: "abilita", chiave: "armi_pesanti" }); // +2
    expect(derivati(pg).schermoFisico.parataArmiPesanti).toBe(prima + 2);
  });

  it("Colpi possenti: −1 allo Schermo", async () => {
    const { EFFETTI_POSA } = await import("../src/attacco");
    expect(EFFETTI_POSA.colpi_possenti.schermo).toBe(-1);
    expect(risolviAttacco({ valore: 9, schermo: 2, dadi: 3, posa: "colpi_possenti" }, [1, 2]).dadiDanno).toBe(4);
  });

  it("malus dei gradini alti più leggeri", () => {
    expect([16, 20, 25, 30].map((r) => malusR(r))).toEqual([-5, -6, -7, -8]);
  });
});

describe("pose difensive a valore fisso (strategia)", () => {
  it("Guardia toglie 1 a colpire a chi la tiene", () => {
    expect(EFFETTI_POSA.guardia.colpire).toBe(-1);
  });
});
