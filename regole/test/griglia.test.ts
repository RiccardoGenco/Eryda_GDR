import { describe, expect, it } from "vitest";
import { distanza, ordineTurni, passi, raggiungibili } from "../src";

describe("griglia", () => {
  it("diagonali alternate da 1 e 2", () => {
    expect(distanza({ x: 0, y: 0 }, { x: 3, y: 0 })).toBe(3);
    expect(distanza({ x: 0, y: 0 }, { x: 1, y: 1 })).toBe(1);
    expect(distanza({ x: 0, y: 0 }, { x: 2, y: 2 })).toBe(3);
    expect(distanza({ x: 0, y: 0 }, { x: 4, y: 4 })).toBe(6);
    expect(distanza({ x: 5, y: 2 }, { x: 1, y: 5 })).toBe(5);
  });
  it("passi dal movimento in metri", () => {
    expect(passi(14)).toBe(14);
    expect(passi(14, 2)).toBe(7);
    expect(passi(15, 2)).toBe(7);
  });
  it("caselle raggiungibili restano nella griglia", () => {
    const r = raggiungibili({ x: 0, y: 0 }, 2, 10, 10);
    expect(r).toHaveLength(8); // 3×3 senza (2,2), che costa 3
    expect(r.some((c) => c.x === 2 && c.y === 2)).toBe(false);
  });
  it("ordine dei turni: iniziativa, poi Agilità; gli oggetti restano fuori", () => {
    const o = ordineTurni([
      { id: "a", tipo: "png", iniziativa: 5, agilita: 1 },
      { id: "b", tipo: "pg", iniziativa: 5, agilita: 3 },
      { id: "c", tipo: "oggetto", iniziativa: null, agilita: 0 },
      { id: "d", tipo: "png", iniziativa: 7, agilita: 0 },
    ]);
    expect(o.map((p) => p.id)).toEqual(["d", "b", "a"]);
  });
});
