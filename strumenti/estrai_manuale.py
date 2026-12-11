"""Estrae dal manuale esportato (Markdown del documento di lavoro) i soli capitoli per i giocatori.

Uso: python strumenti/estrai_manuale.py manuale-esportato.md incantesimi-esportati.md manuale/capitoli [riscritture.json]
Passano solo le Parti I-VI, Glossario, Tabelle riassuntive, Scheda del personaggio e gli Incantesimi:
il resto (bestiario, Guida del Master, avventura, contraccolpi) non viene mai letto nelle pagine pubbliche.
"""
import json, re, sys, unicodedata, pathlib
src = pathlib.Path(sys.argv[1]); inc = pathlib.Path(sys.argv[2]); out = pathlib.Path(sys.argv[3]); risc = json.load(open(sys.argv[4])) if len(sys.argv) > 4 else []
testo = src.read_text()
righe = testo.split("\n")

def slug(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")

# parti e capitoli
parti, cur_parte, cap = [], None, None
for r in righe:
    m = re.match(r"^## (Parte [IVX]+) · (.+)$", r)
    if m:
        cur_parte = {"numero": m.group(1), "titolo": m.group(2).strip(), "capitoli": []}; parti.append(cur_parte); cap = None; continue
    if r.startswith("## "):
        cur_parte = {"numero": None, "titolo": r[3:].strip(), "capitoli": []}; parti.append(cur_parte); cap = None; continue
    m = re.match(r"^### (.+)$", r)
    if m and cur_parte is not None:
        cap = {"titolo": m.group(1).strip(), "righe": []}; cur_parte["capitoli"].append(cap); continue
    if cap is not None:
        cap["righe"].append(r)

LISTA_BIANCA_PARTI = ["Parte I", "Parte II", "Parte III", "Parte IV", "Parte V", "Parte VI"]
APPENDICI = {"Glossario": "glossario", "Tabelle riassuntive": "tabelle", "Scheda del personaggio": "scheda"}

out.mkdir(parents=True, exist_ok=True)
for f in out.glob("*.md"): f.unlink()
indice = {"parti": []}
usate = set()
def applica(nome, corpo):
    for i, r in enumerate(risc):
        if r["dove"] == nome:
            n = corpo.count(r["prima"])
            if n != 1: sys.exit(f"riscrittura {i} ({nome}): trovata {n} volte")
            corpo = corpo.replace(r["prima"], r["dopo"]); usate.add(i)
    return corpo

for p in parti:
    if p["numero"] in LISTA_BIANCA_PARTI:
        voce = {"numero": p["numero"], "titolo": p["titolo"], "capitoli": []}
        for c in p["capitoli"]:
            m = re.match(r"^(\d+)\. (.+)$", c["titolo"])
            num, tit = int(m.group(1)), m.group(2)
            bozza = "(bozza)" in tit; tit = tit.replace("(bozza)", "").strip()
            corpo = applica(str(num), "\n".join(c["righe"]).strip())
            nome = f"{num:02d}-{slug(tit)}"
            (out / f"{nome}.md").write_text(f"# {num}. {tit}\n\n{corpo}\n")
            voce["capitoli"].append({"numero": num, "titolo": tit, "file": nome, "bozza": bozza})
        indice["parti"].append(voce)
    elif p["titolo"] == "Appendici":
        voce = {"numero": None, "titolo": "Appendici", "capitoli": []}
        for c in p["capitoli"]:
            if c["titolo"] not in APPENDICI: continue
            corpo = applica(c["titolo"], "\n".join(c["righe"]).strip())
            nome = APPENDICI[c["titolo"]]
            (out / f"{nome}.md").write_text(f"# {c['titolo']}\n\n{corpo}\n")
            voce["capitoli"].append({"numero": None, "titolo": c["titolo"], "file": nome, "bozza": "(bozza)" in corpo[:40]})
        # incantesimi dalla seconda scheda del documento
        t = inc.read_text().strip().split("\n")
        corpo = "\n".join(t[1:]).strip()
        corpo = re.sub(r"^### ", "#### ", corpo, flags=re.M); corpo = re.sub(r"^## ", "### ", corpo, flags=re.M)
        corpo = applica("Incantesimi", corpo)
        (out / "incantesimi.md").write_text(f"# Incantesimi\n\n{corpo}\n")
        voce["capitoli"].insert(1, {"numero": None, "titolo": "Incantesimi", "file": "incantesimi", "bozza": True})
        indice["parti"].append(voce)

mancanti = [i for i in range(len(risc)) if i not in usate]
if mancanti: sys.exit(f"riscritture non applicate: {mancanti}")
(out.parent / "indice.json").write_text(json.dumps(indice, ensure_ascii=False, indent=2) + "\n")
print(sum(len(p["capitoli"]) for p in indice["parti"]), "pagine")
