import { describe, expect, it } from "vitest";
import { applicaArmatura, derivati, risolviAttacco, type Dado } from "../src";
import { hilde } from "./personaggi";

describe("attacco", () => {
  it("colpisce sotto valore − Schermo, il danno è margine + dadi", () => {
    const e = risolviAttacco({ valore: 9, schermo: 2, dadi: 3, difesa: 1 }, [2, 3], [4, 5, 6]);
    expect(e.bersaglio).toBe(7);
    expect(e.colpito).toBe(true);
    expect(e.margine).toBe(2);
    expect(e.dadiDanno).toBe(2); // 3 − Difesa 1
    expect(e.danno).toBe(2 + 4 + 5);
  });
  it("in pareggio manca; 6-6 fallisce sempre; 1-1 è critico e raddoppia il valore dei dadi", () => {
    expect(risolviAttacco({ valore: 9, schermo: 2, dadi: 3 }, [3, 4]).colpito).toBe(false);
    expect(risolviAttacco({ valore: 20, schermo: 0, dadi: 3 }, [6, 6]).colpito).toBe(false);
    const c = risolviAttacco({ valore: 3, schermo: 5, dadi: 2, danno: 1 }, [1, 1], [3, 5] as Dado[]);
    expect(c.critico && c.colpito).toBe(true);
    expect(c.dadiDanno).toBe(2);
    expect(c.danno).toBe(0 + (3 + 5) * 2 + 1); // margine 0, dadi raddoppiati, danno fisso no
  });
  it("le pose cambiano dadi e colpire; scudo e Mirare il bersaglio", () => {
    expect(risolviAttacco({ valore: 9, schermo: 2, dadi: 3, posa: "colpi_possenti" }, [1, 2]).dadiDanno).toBe(4);
    expect(risolviAttacco({ valore: 9, schermo: 2, dadi: 3, posa: "mobilita", scudo: -1, modificatore: 1 }, [1, 2]).bersaglio).toBe(6);
  });
  it("gli incantesimi partono col malus dell'R, ma il margine si conta senza", () => {
    const e = risolviAttacco({ valore: 10, schermo: 4, dadi: 3, malusAttivazione: -2, incantesimo: true }, [3, 2], [1, 1, 1]);
    expect(e.partito).toBe(true); // 5 < 8
    expect(e.margine).toBe(1); // 6 − 5
    const f = risolviAttacco({ valore: 10, schermo: 0, dadi: 3, malusAttivazione: -2, incantesimo: true }, [1, 1]);
    expect(f.critico).toBe(false);
  });
  it("armatura: l'esempio delle piastre del capitolo 30", () => {
    const piastre = { soglia: 5, massimo: 10, puntiArmatura: 15 };
    expect(applicaArmatura(4, piastre)).toMatchObject({ aArmatura: 0, aPuntiVita: 0 });
    expect(applicaArmatura(7, piastre)).toMatchObject({ aArmatura: 2, aPuntiVita: 0 });
    expect(applicaArmatura(14, piastre)).toMatchObject({ aArmatura: 5, aPuntiVita: 4 });
    expect(applicaArmatura(9, { ...piastre, puntiArmatura: 2 })).toMatchObject({ aArmatura: 2, aPuntiVita: 2, rotta: true });
    expect(applicaArmatura(4, piastre, true)).toMatchObject({ aArmatura: 4 });
  });
  it("Hilde con la mazza: valore 7, 4 dadi", () => {
    const m = derivati(hilde()).armi[0];
    expect([m.valore, m.dadi, m.danno]).toEqual([7, 4, 0]);
  });
});
