import { describe, expect, it } from "vitest";
import { daPersonaggio, generatore, scontro, simula } from "../src";
import { hilde } from "./personaggi";

describe("simulatore di scontri", () => {
  it("è ripetibile con lo stesso seme", () => {
    const h = daPersonaggio(hilde());
    expect(scontro([h], [h], generatore(3))).toEqual(scontro([h], [h], generatore(3)));
  });

  it("legge Hilde dalla scheda", () => {
    const h = daPersonaggio(hilde());
    expect(h).toMatchObject({ puntiVita: 34, colpire: 7, dadi: 4, schermo: 2, difesa: 1, scudo: -1 });
    expect(h.armatura).toEqual({ soglia: 2, massimo: 5, puntiArmatura: 8 });
    expect(h.incantesimo).toMatchObject({ malusR: -1, costo: 2 });
  });

  it("allo specchio vince circa metà delle volte", () => {
    const h = daPersonaggio(hilde());
    const s = simula([h], [h], 2000, 5);
    expect(s.tassoVittoria).toBeGreaterThan(0.4);
    expect(s.tassoVittoria).toBeLessThan(0.6);
  });

  it("chi ha molti più punti vita vince quasi sempre (o pareggia al 40° round)", () => {
    const h = daPersonaggio(hilde());
    expect(simula([{ ...h, puntiVita: 200 }], [h], 500, 2).tassoVittoria).toBeGreaterThan(0.85);
  });
});
