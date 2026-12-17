// Hilde, il personaggio d'esempio del capitolo 26: ogni numero qui viene dal manuale.
import { describe, expect, it } from "vitest";
import { hilde } from "./personaggi";
import { acquista, annullaUltimo, bozza, conferma, costoAcquisto, togli, togliUltima, derivati, nuovoPersonaggio, opzioni, postiGratuiti, valori, type Acquisto, type Personaggio } from "../src";

describe("Hilde (cap. 26)", () => {
  const pg = hilde();
  const v = valori(pg);
  const d = derivati(pg);

  it("spende esattamente i 105 punti del livello 1", () => {
    expect(v.livello).toBe(1);
    expect(v.puntiRicevuti).toBe(105);
    expect(v.puntiSpesi).toBe(105);
    expect(d.puntiDisponibili).toBe(0);
  });

  it("ha i valori della tabella", () => {
    expect(d.puntiVita).toBe(34);
    expect(d.tempra).toBe(7);
    expect(d.riserva).toBe(8);
    expect(d.movimento).toBe(14);
    expect(d.schermoFisico.parataArmiPesanti).toBe(2);
    expect(d.schermoMagico).toEqual({ azione: 3, resistenza: 4, percezione: 2 });
    expect(d.determinazione.utilizzabili).toBe(6);
    expect(d.determinazione.recuperoGiorni).toBe(4);
    expect(d.magia?.attivazione).toEqual({ resistenza: 10, azione: 9, percezione: 8 });
    expect(d.soglie).toEqual({ svenuto: 0, feritaGrave: -5, morte: -10 });
  });

  it("colpisce con la mazza a valore 7, con 2d6 + 1 dado del talento + 1 di Attacco", () => {
    expect(d.armi[0]).toMatchObject({ id: "mazza", valore: 7, dadi: 4 });
  });

  it("prende Lenire e Benedizione con i due posti gratuiti di R 3", () => {
    expect(postiGratuiti(pg)[3]).toEqual({ totali: 2, usati: 2 });
    expect(costoAcquisto(pg, { tipo: "incantesimo", chiave: "luce" })).toMatchObject({ costo: 0, gratis: true });
  });
});

describe("crescita", () => {
  it("rispetta i tetti del livello 1", () => {
    const pg = hilde();
    expect(costoAcquisto(pg, { tipo: "attacco" })).toMatchObject({ ammesso: false });
    expect(costoAcquisto(pg, { tipo: "abilita", chiave: "divina" })).toMatchObject({ ammesso: false });
  });

  it("il nuovo arcano porta 10 punti e fa salire i tetti al livello 6", () => {
    let pg = hilde();
    for (let i = 0; i < 5; i++) pg = acquista(pg, { tipo: "livello" });
    const v = valori(pg);
    expect(v.livello).toBe(6);
    expect(derivati(pg).puntiDisponibili).toBe(50);
    expect(costoAcquisto(pg, { tipo: "attacco" })).toMatchObject({ ammesso: true, costo: 6 });
    expect(costoAcquisto(pg, { tipo: "modo", chiave: "percezione" })).toMatchObject({ ammesso: true, costo: 4 });
    // Modo 4 solo dal livello 7
    expect(costoAcquisto(pg, { tipo: "modo", chiave: "resistenza" })).toMatchObject({ ammesso: false });
    expect(costoAcquisto(acquista(pg, { tipo: "livello" }), { tipo: "modo", chiave: "resistenza" })).toMatchObject({ ammesso: true, costo: 8 });
  });

  it("dal livello 14 ogni arcano vale 12 punti", () => {
    let pg = nuovoPersonaggio({ id: "x", nome: "x", popolo: "umani" });
    for (let i = 0; i < 13; i++) pg = acquista(pg, { tipo: "livello" });
    expect(valori(pg).puntiRicevuti).toBe(95 + 13 * 10 + 12);
  });

  it("propone le pose del popolo solo quando sbloccate", () => {
    const pg = hilde();
    const pose = opzioni(pg).filter((o) => o.acquisto.tipo === "posa");
    expect(pose.every((o) => !o.esito.ammesso)).toBe(true);
  });

  it("le abilità multiple chiedono la specializzazione", () => {
    const pg = hilde();
    expect(costoAcquisto(pg, { tipo: "abilita", chiave: "lingue" })).toMatchObject({ ammesso: false });
  });

  it("a fine sessione l'arcano alza il livello ma i punti li dà il Master", () => {
    let pg: Personaggio = { ...nuovoPersonaggio({ id: "x", nome: "x", popolo: "umani" }), crescita: "sessione" };
    pg = acquista(pg, { tipo: "punti", quantita: 3, motivo: "sessione 1" });
    pg = acquista(pg, { tipo: "punti", quantita: 4, motivo: "sessione 2" });
    pg = acquista(pg, { tipo: "livello" });
    const v = valori(pg);
    expect(v.livello).toBe(2);
    expect(v.puntiDonati).toBe(7);
    expect(v.puntiRicevuti).toBe(105 + 7);
  });

  it("all'arcano i premi del Master si sommano ai punti del livello", () => {
    let pg = acquista(nuovoPersonaggio({ id: "x", nome: "x", popolo: "umani" }), { tipo: "livello" });
    pg = acquista(pg, { tipo: "punti", quantita: 2, motivo: "promessa mantenuta" });
    expect(valori(pg).puntiRicevuti).toBe(115 + 2);
  });

  it("non si tolgono punti già spesi", () => {
    expect(costoAcquisto(hilde(), { tipo: "punti", quantita: -1 })).toMatchObject({ ammesso: false });
  });

  it("le scelte in bozza si tolgono e i costi si ricalcolano; quelle confermate no", () => {
    let pg = conferma(hilde());
    expect(bozza(pg)).toHaveLength(0);
    const n = pg.registro.length;
    pg = acquista(pg, { tipo: "livello" }); // +10
    pg = acquista(pg, { tipo: "elemento", chiave: "mente" }); // 4 -> 5: 10 punti
    pg = acquista(pg, { tipo: "punti", quantita: 3 });
    pg = acquista(pg, { tipo: "abilita", chiave: "atletica" }); // 1 punto
    expect(bozza(pg)).toHaveLength(4);
    // senza l'arcano non ci sono i punti per la Mente
    expect(() => togli(pg, n)).toThrow(/prima togli/);
    pg = togliUltima(pg, { tipo: "elemento", chiave: "mente" });
    expect(valori(pg).elementi.mente).toBe(4);
    expect(valori(pg).abilita.atletica).toBe(1);
    expect(derivati(pg).puntiDisponibili).toBe(12);
    expect(() => togli(pg, 0)).toThrow(/confermata/);
    expect(annullaUltimo(conferma(pg)).registro).toHaveLength(pg.registro.length);
  });
});

describe("Regole chiuse con il manuale (dic 2026)", () => {
  it("Tempra e riserva comprate: al massimo 1 + metà del livello", () => {
    const pg = hilde();
    expect(costoAcquisto(pg, { tipo: "tempra" }).motivo ?? "").not.toMatch(/al massimo/);
    let alto = pg;
    for (let i = 0; i < 3; i++) alto = acquista(alto, { tipo: "livello" });
    expect(valori(alto).livello).toBe(4);
    for (let i = 0; i < 3; i++) alto = acquista(alto, { tipo: "tempra" });
    expect(costoAcquisto(alto, { tipo: "tempra" })).toMatchObject({ ammesso: false });
  });

  it("l'iniziativa è 1d6 più 1d6 per punto di Agilità; lo scudo grande toglie 1", () => {
    const d = derivati(hilde());
    expect(d.iniziativa).toEqual({ dadi: 1 + d.agilita, modificatore: 0 });
  });

  it("si arriva al livello 22, con R 25", () => {
    let pg = nuovoPersonaggio({ id: "x", nome: "x", popolo: "umani" });
    for (let i = 0; i < 21; i++) pg = acquista(pg, { tipo: "livello" });
    expect(valori(pg).livello).toBe(22);
    expect(costoAcquisto(pg, { tipo: "livello" })).toMatchObject({ ammesso: false });
  });

  it("le pose comuni si imparano con i requisiti e i punti", () => {
    let pg = hilde();
    pg = acquista(pg, { tipo: "livello" });
    // Hilde ha Armi pesanti +1: la posa avanzata comune costa 2 punti
    expect(costoAcquisto(pg, { tipo: "posa", chiave: "assalto" })).toMatchObject({ ammesso: true, costo: 2 });
    // la mortale chiede almeno +3
    expect(costoAcquisto(pg, { tipo: "posa", chiave: "furia" })).toMatchObject({ ammesso: false, costo: 4 });
    // le base comuni sono di tutti
    expect(costoAcquisto(pg, { tipo: "posa", chiave: "guardia" })).toMatchObject({ ammesso: false });
  });

  it("una posa «come» un'altra richiede di conoscere quella", () => {
    let pg = hilde();
    for (let i = 0; i < 14; i++) pg = acquista(pg, { tipo: "livello" });
    const esito = costoAcquisto(pg, { tipo: "posa", chiave: "la_montagna_cade" });
    expect(esito).toMatchObject({ ammesso: false, motivo: "serve prima la posa La frana" });
  });
});
