// Costruisce le pagine pubbliche del manuale e dei popoli dentro scheda/dist.
// Uso: node manuale/costruisci.mjs [cartella di uscita]   (di solito dopo la build della scheda)
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";

const qui = dirname(fileURLToPath(import.meta.url));
const radice = join(qui, "..");
const uscita = process.argv[2] ?? join(radice, "scheda", "dist");
const leggi = (p) => readFileSync(join(radice, p), "utf8");
const json = (p) => JSON.parse(leggi(p));

const indice = json("manuale/indice.json");
const analitico = json("manuale/indice-analitico.json");
const popoli = json("dati/popoli.json").filter((p) => p.giocabile);
const pose = json("dati/pose.json");
const lingue = json("dati/lingue.json");

// ------------------------------------------------------------------ guardia contro i segreti del Master
// Le frasi vietate sono salvate solo come impronte, così il repository pubblico non le contiene.
const guardia = json("manuale/guardia.json");
const norm = (s) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
const impronta = (frase) => createHash("sha256").update(guardia.sale + frase).digest("hex").slice(0, 16);
const vietate = new Set(guardia.impronte);
function controlla(nome, testo) {
  const parole = norm(testo).split(/[^a-z0-9]+/).filter(Boolean);
  for (let n = 1; n <= 3; n++)
    for (let i = 0; i + n <= parole.length; i++) {
      const frase = parole.slice(i, i + n).join(" ");
      if (vietate.has(impronta(frase))) throw new Error(`${nome}: contiene una frase riservata al Master (parole ${i + 1}–${i + n})`);
    }
  for (const m of testo.matchAll(/capitol[oi] ([\d][\d,\s e–-]*)/g))
    for (const x of m[1].match(/\d+/g) ?? [])
      if (+x > 48) throw new Error(`${nome}: rimanda al capitolo ${x}, che è riservato al Master`);
}

// ------------------------------------------------------------------ pagine del manuale
const pagine = indice.parti.flatMap((p) => p.capitoli.map((c) => ({ ...c, parte: p })));
const perNumero = new Map(pagine.filter((c) => c.numero).map((c) => [c.numero, c]));
const titoloPagina = (c) => (c.numero ? `${c.numero}. ${c.titolo}` : c.titolo);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** "capitolo 21", "capitoli 23, 24 e 39", "capitoli 45–47": ogni numero diventa un link */
function collegaCapitoli(html, base) {
  html = html.replace(/capitolo (\d+)(?![\d–])(?!(?:, | e )\d)/g, (tutto, n) => (perNumero.has(+n) ? `<a href="${base}manuale/${perNumero.get(+n).file}.html">${tutto}</a>` : tutto));
  return html.replace(/(?<!>)(capitol[oi]) ((?:\d+(?:–\d+)?)(?:(?:, | e )\d+(?:–\d+)?)*)/g, (_, parola, numeri) =>
    `${parola} ` + numeri.replace(/\d+/g, (n) => (perNumero.has(+n) ? `<a href="${base}manuale/${perNumero.get(+n).file}.html">${n}</a>` : n)),
  );
}

marked.use({ gfm: true });
function md(testo, base) {
  let html = marked.parse(testo);
  html = html.replace(/<table>/g, '<div class="tabella"><table>').replace(/<\/table>/g, "</table></div>");
  html = html.replace(/<strong>\(bozza\)<\/strong>|\(bozza\)/g, '<span class="bozza">bozza</span>');
  html = html.replace(/<p><strong>Da scrivere:<\/strong>/g, '<p class="da-scrivere"><strong>Da scrivere:</strong>');
  return collegaCapitoli(html, base);
}

// ------------------------------------------------------------------ cornice comune
const icona = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpath d='M16 3c3 5 5 7 5 11a5 5 0 0 1-10 0c0-4 2-6 5-11z' fill='%23f0b45a'/%3E%3Crect x='12' y='18' width='8' height='12' rx='1' fill='%23ece6da'/%3E%3C/svg%3E";
function cornice({ titolo, base, sezione, laterale = "", corpo, descrizione = "" }) {
  const voce = (id, href, testo) => `<a href="${base}${href}"${sezione === id ? ' aria-current="page"' : ""}>${testo}</a>`;
  return `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titolo)} · Eryda</title>
${descrizione ? `<meta name="description" content="${esc(descrizione)}">` : ""}
<link rel="icon" href="${icona}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Marcellus&family=Marcellus+SC&family=Spectral:ital,wght@0,400;0,500;0,600;1,400&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${base}sito/sito.css">
</head>
<body data-base="${base}">
<header class="barra">
  <a class="marchio" href="${base}manuale/">ERYDA</a>
  <nav>${voce("manuale", "manuale/", "Manuale")}${voce("popoli", "popoli/", "Popoli")}${voce("scheda", "", "Scheda")}</nav>
  ${laterale ? '<button class="apri-indice" aria-expanded="false" aria-controls="laterale">Indice</button>' : ""}
</header>
<div class="corpo${laterale ? " con-laterale" : ""}">
${laterale ? `<aside id="laterale" class="laterale">${laterale}</aside>` : ""}
<main class="contenuto">
${corpo}
</main>
</div>
<script src="${base}sito/sito.js" defer></script>
</body>
</html>
`;
}

function laterale(base, attuale) {
  const parti = indice.parti
    .map((p) => {
      const voci = p.capitoli
        .map((c) => `<li><a href="${base}manuale/${c.file}.html"${c.file === attuale ? ' aria-current="page"' : ""}>${c.numero ? `<span class="num">${c.numero}</span>` : ""}${esc(c.titolo)}</a></li>`)
        .join("");
      const aperta = p.capitoli.some((c) => c.file === attuale) || attuale === null;
      return `<details${aperta ? " open" : ""}><summary>${p.numero ? `<span class="parte">${p.numero}</span>` : ""}${esc(p.titolo)}</summary><ol>${voci}</ol></details>`;
    })
    .join("");
  return `<form class="cerca" role="search" action="${base}manuale/cerca.html"><label for="q" class="nascosto">Cerca nel manuale</label><input id="q" name="q" type="search" placeholder="Cerca nel manuale" autocomplete="off"></form>
<nav class="indice" aria-label="Capitoli">${parti}<p class="voce-extra"><a href="${base}manuale/indice-analitico.html"${attuale === "indice-analitico" ? ' aria-current="page"' : ""}>Indice analitico</a></p></nav>`;
}

// ------------------------------------------------------------------ scrittura
const scritti = [];
function scrivi(percorso, html) {
  controlla(percorso, html.replace(/<[^>]+>/g, " "));
  const p = join(uscita, percorso);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, html);
  scritti.push(percorso);
}

// risorse comuni
mkdirSync(join(uscita, "sito"), { recursive: true });
copyFileSync(join(qui, "sito.css"), join(uscita, "sito", "sito.css"));
copyFileSync(join(qui, "sito.js"), join(uscita, "sito", "sito.js"));

const ricerca = [];
const nomiPopolo = new Map(popoli.map((p) => [p.id, p.nome]));

pagine.forEach((c, i) => {
  const base = "../";
  const testo = readFileSync(join(qui, "capitoli", `${c.file}.md`), "utf8");
  const corpoMd = testo.replace(/^# .*\n+/, "");
  const prima = pagine[i - 1], dopo = pagine[i + 1];
  let extra = "";
  if (c.numero === 13 || c.numero === 19)
    extra = `<aside class="rimando"><b>Ogni popolo ha la sua pagina:</b> ${popoli.map((p) => `<a href="${base}popoli/${p.id}.html">${esc(p.nome)}</a>`).join(" · ")}</aside>`;
  if (c.numero === 18) extra = `<aside class="rimando">Puoi creare il personaggio direttamente nella <a href="${base}">scheda web</a>: tiene i conti dei punti per te.</aside>`;
  const corpo = `<article class="capitolo">
<p class="sopratitolo">${c.parte.numero ? `${c.parte.numero} · ` : ""}${esc(c.parte.titolo)}</p>
<h1>${esc(titoloPagina(c))}${c.bozza ? ' <span class="bozza">bozza</span>' : ""}</h1>
${extra}
${md(corpoMd, base)}
</article>
<nav class="sfoglia" aria-label="Capitolo precedente e successivo">
${prima ? `<a class="prec" href="${prima.file}.html"><span>Precedente</span>${esc(titoloPagina(prima))}</a>` : "<span></span>"}
${dopo ? `<a class="succ" href="${dopo.file}.html"><span>Successivo</span>${esc(titoloPagina(dopo))}</a>` : "<span></span>"}
</nav>`;
  scrivi(`manuale/${c.file}.html`, cornice({ titolo: titoloPagina(c), base, sezione: "manuale", laterale: laterale(base, c.file), corpo }));
  // voci di ricerca: un blocco per paragrafo, riga di tabella o voce d'elenco
  const blocchi = corpoMd.split(/\n+/).map((r) => r.replace(/^[-*>\d.|\s]+/, "").replace(/\*\*|\||`/g, " ").replace(/\s+/g, " ").trim()).filter((r) => r.length > 2 && !/^-+( -+)*$/.test(r));
  ricerca.push({ t: titoloPagina(c), u: `${c.file}.html`, b: blocchi });
});

// popoli nella ricerca
for (const p of popoli) ricerca.push({ t: `Popolo: ${p.nome}`, u: `../popoli/${p.id}.html`, b: [p.descrizione, p.magia] });

// pagina iniziale del manuale
{
  const base = "../";
  const parti = indice.parti
    .map((p) => `<section class="parte-card"><h2>${p.numero ? `<span>${p.numero}</span> ` : ""}${esc(p.titolo)}</h2><ol>${p.capitoli
      .map((c) => `<li><a href="${c.file}.html">${c.numero ? `<span class="num">${c.numero}</span>` : ""}${esc(c.titolo)}</a>${c.bozza ? ' <span class="bozza">bozza</span>' : ""}</li>`)
      .join("")}</ol></section>`)
    .join("");
  const corpo = `<header class="apertura">
<p class="sopratitolo">Manuale di gioco · edizione per i giocatori</p>
<h1>Eryda</h1>
<p class="motto">«Il mondo non è stato fatto: è stato promesso.»</p>
<p>Il manuale completo per chi gioca: il mondo, il personaggio, le regole, la magia e l'equipaggiamento. Il bestiario, la Guida del Master e l'avventura introduttiva restano al Master.</p>
<p class="azioni"><a class="bottone" href="01-benvenuti-a-eryda.html">Comincia a leggere</a> <a class="bottone secondario" href="../popoli/">I popoli di Eryda</a></p>
</header>
<div class="parti">${parti}</div>
<p class="nota">Il libro è ancora in lavorazione: ciò che è segnato <span class="bozza">bozza</span> può cambiare.</p>`;
  scrivi("manuale/index.html", cornice({ titolo: "Manuale di gioco", base, sezione: "manuale", laterale: laterale(base, null), corpo, descrizione: "Eryda, gioco di ruolo dark fantasy: il manuale per i giocatori." }));
}

// indice analitico
{
  const base = "../";
  const righe = analitico
    .slice()
    .sort((a, b) => a[0].localeCompare(b[0], "it"))
    .map(([voce, capitoli]) => `<li><span class="voce">${esc(voce)}</span> <span class="rimandi">${capitoli
      .map((n) => {
        const c = typeof n === "number" ? perNumero.get(n) : pagine.find((x) => x.file === n);
        if (!c) throw new Error(`indice analitico: «${voce}» rimanda a ${n}, che non è nel manuale pubblico`);
        return `<a href="${c.file}.html" title="${esc(titoloPagina(c))}">${c.numero ?? esc(c.titolo)}</a>`;
      })
      .join(", ")}</span></li>`)
    .join("");
  const corpo = `<article class="capitolo"><p class="sopratitolo">Appendici</p><h1>Indice analitico</h1><p>I numeri sono i capitoli.</p><ul class="analitico">${righe}</ul></article>`;
  scrivi("manuale/indice-analitico.html", cornice({ titolo: "Indice analitico", base, sezione: "manuale", laterale: laterale(base, "indice-analitico"), corpo }));
}

// pagina di ricerca
{
  const base = "../";
  const corpo = `<article class="capitolo"><h1>Cerca nel manuale</h1>
<form class="cerca grande" role="search"><label for="q2" class="nascosto">Parole da cercare</label><input id="q2" name="q" type="search" placeholder="Per esempio: posa, Tempra, Lymara" autofocus></form>
<p id="esito" class="tenue" aria-live="polite"></p><ol id="risultati" class="risultati"></ol></article>`;
  scrivi("manuale/cerca.html", cornice({ titolo: "Cerca", base, sezione: "manuale", laterale: laterale(base, null), corpo }));
  const s = JSON.stringify(ricerca);
  controlla("manuale/cerca.json", s);
  writeFileSync(join(uscita, "manuale", "cerca.json"), s);
}

// ------------------------------------------------------------------ popoli
const regioni = {
  umani: ["Elyria, l'Impero", "Lymara, la Città del Concilio", "Shiran, l'Isola Orientale"],
  eldhari: ["Aelmyr, la Foresta Antica"],
  aretai: ["Il Nido del Drago (Sha'zel)"],
  mavarani: ["Mavari, la Giungla"],
  nerei: ["Skerra, l'Arcipelago Spezzato"],
  hrimir: ["Hrimvald, i Monti del Nord"],
  saahri: ["Dro'mar, il Deserto"],
};
const terre = readFileSync(join(qui, "capitoli", "12-le-terre-di-eryda.md"), "utf8");
function schedaRegione(nome) {
  const righe = terre.split("\n");
  const i = righe.findIndex((r) => r.startsWith(`**${nome}**`));
  if (i < 0) throw new Error(`regione non trovata nel capitolo 12: ${nome}`);
  const blocco = [righe[i]];
  for (let j = i + 1; j < righe.length && !/^\*\*[^*]+\*\*( ·.*)?$/.test(righe[j]); j++) blocco.push(righe[j]);
  return blocco.join("\n").trim();
}
const LIVELLI = [["base", "Pose base", "alla creazione, gratis"], ["avanzata", "Pose avanzate", "dal livello 5, 1 Tempra a round"], ["mortale", "Pose mortali", "dal livello 10, 1 punto vita a round"], ["occulta", "Posa occulta", "dal livello 20, caselle di determinazione"]];
const RUOLI = [["lama", "Lama", "attaccare"], ["scudo", "Scudo", "proteggere"], ["passo", "Passo", "muoversi"]];
const immagine = (p, base) => existsSync(join(radice, "scheda", "public", "popoli", `${p.id}.webp`))
  ? `<img src="${base}popoli/${p.id}.webp" alt="${esc(p.nome)}" width="400" height="600">`
  : `<div class="segnaposto" aria-hidden="true"><span>${esc(p.nome[0])}</span></div>`;
const senzaNomi = (d) => d.replace(/\s*Nomi tipici[^.]*\./, "").trim();

for (const p of popoli) {
  const base = "../";
  const sue = pose.filter((x) => x.popolo === p.id);
  const posaHtml = (x) => `<b>${esc(x.nome)}:</b> ${esc(x.effetto.replace(/-(\d)/g, "−$1"))}`;
  const tabelle = LIVELLI.map(([liv, titolo, quando]) => {
    const qui = sue.filter((x) => x.livello === liv);
    if (!qui.length) return "";
    if (liv === "occulta") return `<section class="pose"><h3>${titolo} <small>${quando}</small></h3><p>${posaHtml(qui[0])}</p></section>`;
    return `<section class="pose"><h3>${titolo} <small>${quando}</small></h3><div class="pose-ruoli">${RUOLI.map(([r, nome, cosa]) => {
      const x = qui.find((y) => y.ruolo === r);
      return x ? `<div class="posa"><span class="ruolo">${nome} · ${cosa}</span><p>${posaHtml(x)}</p></div>` : "";
    }).join("")}</div></section>`;
  }).join("");
  const lingua = lingue.find((l) => l.gratuita === p.id) ?? lingue.find((l) => l.id === "impero");
  const terreHtml = regioni[p.id].map((r) => `<div class="regione">${md(schedaRegione(r), base)}</div>`).join("");
  const altri = popoli.filter((x) => x.id !== p.id).map((x) => `<a href="${x.id}.html">${esc(x.nome)}</a>`).join(" · ");
  const corpo = `<article class="popolo">
<header class="popolo-testa">
  <figure class="ritratto">${immagine(p, base)}</figure>
  <div>
    <p class="sopratitolo"><a href="./">I popoli di Eryda</a></p>
    <h1>${esc(p.nome)}</h1>
    ${p.detto ? `<p class="detto">${esc(p.detto)}</p>` : ""}
    <p class="descrizione">${esc(senzaNomi(p.descrizione))}</p>
    <p class="nomi"><span>Nomi tipici</span> ${p.nomi_tipici.map((n) => `<i>${esc(n)}</i>`).join(" ")}</p>
  </div>
</header>
<section><h2>La magia</h2><p>${esc(p.magia)}</p></section>
<section><h2>Le terre</h2>${terreHtml}<p class="tenue piccolo">Dal <a href="${base}manuale/12-le-terre-di-eryda.html">capitolo 12</a>.</p></section>
<section><h2>La lingua</h2><p>${esc(lingua.nome)}, oltre alla lingua dell'Impero che parlano tutti. <span class="bozza">bozza</span></p></section>
<section><h2>Le pose del popolo</h2><p>Il popolo dà il sapore, non il ruolo: a ogni sblocco si sceglie una delle tre pose, una per ruolo (<a href="${base}manuale/19-popolo-e-origine.html">capitolo 19</a>).</p>${tabelle}</section>
<p class="azioni"><a class="bottone" href="${base}#/locale">Crea un personaggio ${esc(p.nome.toLowerCase() === "umani" ? "umano" : "di questo popolo")}</a></p>
<nav class="altri">Altri popoli: ${altri}</nav>
</article>`;
  scrivi(`popoli/${p.id}.html`, cornice({ titolo: p.nome, base, sezione: "popoli", corpo, descrizione: senzaNomi(p.descrizione) }));
}

{
  const base = "../";
  const carte = popoli.map((p) => `<a class="carta-popolo" href="${p.id}.html"><figure>${immagine(p, base)}</figure><div><h2>${esc(p.nome)}</h2>${p.detto ? `<p class="detto">${esc(p.detto)}</p>` : ""}<p>${esc(senzaNomi(p.descrizione).split(/(?<=\.)\s/)[0])}</p></div></a>`).join("");
  const corpo = `<header class="apertura"><p class="sopratitolo">Eryda</p><h1>I popoli</h1>
<p>Eryda ha sette popoli giocabili, con gli umani, e un ottavo popolo segreto che non si sceglie in creazione: si scopre durante la campagna.</p></header>
<div class="griglia-popoli">${carte}</div>
<p class="nota">Più dettagli nel manuale: <a href="../manuale/13-i-popoli.html">capitolo 13</a> e <a href="../manuale/19-popolo-e-origine.html">capitolo 19</a>.</p>`;
  scrivi("popoli/index.html", cornice({ titolo: "I popoli", base, sezione: "popoli", corpo, descrizione: "I sette popoli giocabili di Eryda." }));
}

console.log(`manuale e popoli: ${scritti.length} pagine in ${uscita}`);
