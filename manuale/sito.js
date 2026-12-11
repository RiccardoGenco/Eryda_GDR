// Indice a scomparsa sul telefono, ricerca nel manuale ed evidenziazione della parola cercata.
(() => {
  const base = document.body.dataset.base || "";
  // un carattere resta un carattere (à → a), così le posizioni coincidono con il testo originale
  const norm = (s) => s.split("").map((c) => c.normalize("NFKD")[0].toLowerCase()[0] ?? c).join("");

  // indice laterale sul telefono
  const bottone = document.querySelector(".apri-indice");
  if (bottone) {
    const chiudi = () => { document.body.classList.remove("indice-aperto"); bottone.setAttribute("aria-expanded", "false"); };
    bottone.addEventListener("click", () => {
      const aperto = document.body.classList.toggle("indice-aperto");
      bottone.setAttribute("aria-expanded", String(aperto));
    });
    document.querySelector(".contenuto")?.addEventListener("click", chiudi);
    addEventListener("keydown", (e) => e.key === "Escape" && chiudi());
  }
  document.querySelector('.laterale [aria-current="page"]')?.scrollIntoView({ block: "center" });

  // ricerca
  let dati;
  const carica = () => (dati ??= fetch(base + "manuale/cerca.json").then((r) => r.json()));
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  function evidenzia(testo, termini) {
    const n = norm(testo);
    const segni = new Array(testo.length).fill(false);
    for (const t of termini) for (let i = n.indexOf(t); i >= 0; i = n.indexOf(t, i + 1)) for (let j = i; j < i + t.length; j++) segni[j] = true;
    let out = "", aperto = false;
    for (let i = 0; i < testo.length; i++) {
      if (segni[i] && !aperto) { out += "<mark>"; aperto = true; }
      if (!segni[i] && aperto) { out += "</mark>"; aperto = false; }
      out += esc(testo[i]);
    }
    return out + (aperto ? "</mark>" : "");
  }
  function ritaglio(b, termini) {
    const i = Math.max(0, norm(b).indexOf(termini[0]) - 80);
    const pezzo = (i > 0 ? "…" : "") + b.slice(i, i + 240) + (b.length > i + 240 ? "…" : "");
    return evidenzia(pezzo, termini);
  }
  function cerca(q) {
    const termini = norm(q).split(/\s+/).filter((t) => t.length > 1);
    if (!termini.length) return [];
    const esiti = [];
    for (const pag of dati) {
      const titolo = norm(pag.t);
      const blocchi = pag.b.filter((b) => { const n = norm(b); return termini.every((t) => n.includes(t)); });
      const nelTitolo = termini.every((t) => titolo.includes(t));
      if (!blocchi.length && !nelTitolo) continue;
      esiti.push({ pag, blocchi, punti: (nelTitolo ? 50 : 0) + blocchi.length });
    }
    return esiti.sort((a, b) => b.punti - a.punti).map((e) => ({ ...e, termini }));
  }

  const pagina = document.getElementById("risultati");
  if (pagina) {
    const campo = document.getElementById("q2");
    const esito = document.getElementById("esito");
    const mostra = async () => {
      const q = campo.value.trim();
      history.replaceState(null, "", q ? `?q=${encodeURIComponent(q)}` : location.pathname);
      if (!q) { pagina.innerHTML = ""; esito.textContent = ""; return; }
      await carica().then((d) => (dati = d));
      const esiti = cerca(q);
      esito.textContent = esiti.length ? `${esiti.length} ${esiti.length === 1 ? "pagina" : "pagine"}` : "Nessun risultato. Prova con un'altra parola.";
      pagina.innerHTML = esiti.slice(0, 40).map(({ pag, blocchi, termini }) =>
        `<li><a href="${pag.u}?q=${encodeURIComponent(q)}">${evidenzia(pag.t, termini)}</a>${blocchi.slice(0, 2).map((b) => `<p>${ritaglio(b, termini)}</p>`).join("")}${blocchi.length > 2 ? `<p class="tenue piccolo">${blocchi.length === 3 ? "e un altro passaggio" : `e altri ${blocchi.length - 2} passaggi`}</p>` : ""}</li>`).join("");
    };
    campo.value = new URLSearchParams(location.search).get("q") ?? "";
    let attesa;
    campo.addEventListener("input", () => { clearTimeout(attesa); attesa = setTimeout(mostra, 150); });
    campo.form.addEventListener("submit", (e) => { e.preventDefault(); mostra(); });
    mostra();
  }

  // arrivando da una ricerca: porta al primo passaggio e lo illumina
  const q = new URLSearchParams(location.search).get("q");
  const articolo = document.querySelector(".capitolo, .popolo");
  if (q && articolo && !pagina) {
    const termini = norm(q).split(/\s+/).filter((t) => t.length > 1);
    const blocco = [...articolo.querySelectorAll("p, li, td, h2, h3, h4")].find((el) => { const n = norm(el.textContent); return termini.every((t) => n.includes(t)); });
    if (blocco) { blocco.classList.add("cercato"); blocco.scrollIntoView({ block: "center" }); }
  }
})();
