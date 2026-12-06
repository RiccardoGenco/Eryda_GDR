"""Estrae l'archivio dei giocatori dal manuale di Eryda (export Markdown).

Uso:
    python3 strumenti/estrai_dal_manuale.py MANUALE.md INCANTESIMI.md dati/

Legge solo le Parti III-VI e la scheda degli incantesimi. La Guida del Master,
il bestiario, l'avventura e i contraccolpi NON vengono letti né scritti.
I valori che il manuale non definisce vengono segnati con "da_decidere": [id questione].
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

MANUALE, INCANTESIMI, OUT = (Path(p) for p in sys.argv[1:4])
md = MANUALE.read_text(encoding="utf-8").splitlines()
inc = INCANTESIMI.read_text(encoding="utf-8").splitlines()


# ---------------------------------------------------------------- utilità
def slug(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-zA-Z0-9]+", "_", s.lower()).strip("_")
    return s


def clean(s):
    s = s.replace("&#32;", " ").strip()
    s = re.sub(r"\*\*\(bozza\)\*\*\s*", "", s)
    s = re.sub(r"\s*\(bozza\)", "", s)
    s = s.replace("**", "").replace("*", "")
    return s.replace("−", "-").strip()


def num(s):
    s = clean(s).replace("+", "")
    m = re.match(r"^-?\d+", s)
    return int(m.group()) if m else None


def section(lines, title_prefix):
    """Righe di una sezione ### che inizia con title_prefix, fino alla prossima ### o ##."""
    start = None
    for i, l in enumerate(lines):
        if start is None and re.match(r"^#{2,3} " + re.escape(title_prefix), l):
            start = i + 1
        elif start is not None and re.match(r"^#{2,3} ", l):
            return lines[start:i]
    if start is None:
        raise SystemExit(f"sezione non trovata: {title_prefix}")
    return lines[start:]


def tables(lines):
    """Tutte le tabelle Markdown di un blocco: lista di (intestazione, righe, testo_prima)."""
    out, cur, before = [], None, ""
    for l in lines:
        if l.startswith("|"):
            cells = [c.strip() for c in l.strip().strip("|").split("|")]
            if cur is None:
                cur = {"head": cells, "rows": [], "before": before}
            elif set("".join(cells)) <= set("-: "):
                continue
            else:
                cur["rows"].append(cells)
        else:
            if cur is not None:
                out.append(cur)
                cur = None
            if l.strip():
                before = l.strip()
    if cur is not None:
        out.append(cur)
    return out


def nome_effetto(cell):
    """'**Nome:** effetto' -> (Nome, effetto)."""
    m = re.match(r"^\*\*(.+?):?\*\*:?\s*(.*)$", cell.strip())
    if not m:
        raise ValueError(cell)
    return clean(m.group(1).rstrip(":")), clean(m.group(2))


FONTE = "Eryda · Manuale di gioco"
ELEMENTI = {"Corpo": "corpo", "Istinto": "istinto", "Cuore": "cuore", "Mente": "mente"}
MODI = {"Azione": "azione", "Resistenza": "resistenza", "Percezione": "percezione"}
MODO_SIGLE = {"Az": "azione", "Res": "resistenza", "Per": "percezione", "—": None, "-": None}

dati = {}

# ---------------------------------------------------------------- questioni aperte
questioni = [
    {"id": "Q_PE", "titolo": "Punti esperienza",
     "testo": "Il manuale non ha punti esperienza: il livello è il numero di arcani raccolti e ogni livello dà 10 punti (12 dal 14°). La scheda usa un saldo di punti di crescita.",
     "capitoli": [36], "stato": "aperta"},
    {"id": "Q_R_MAX", "titolo": "Gradino R massimo per livello",
     "testo": "\"Gli incantesimi fino al proprio livello\": non è scritto come il livello (0-21) diventa un gradino R. Hilde al livello 1 lancia R 3. I gradi ordinali (R 3 = 1°, R 30 = 9°) non bastano a coprire 21 livelli.",
     "capitoli": [36, 38, 44], "stato": "aperta"},
    {"id": "Q_ARMATURA", "titolo": "Abilità Armatura",
     "testo": "Hilde compra \"Armatura +1\" e il cap. 31 dà tecniche per armatura leggera, media e pesante, ma l'abilità non è nella lista del cap. 22. Una sola abilità o tre?",
     "capitoli": [22, 26, 31], "stato": "aperta"},
    {"id": "Q_TALENTI_ARMI", "titolo": "Talenti delle abilità d'arma",
     "testo": "Il colpo di mazza di Hilde ha \"+1 dado del talento\" con Armi pesanti +1, e il cap. 31 rimanda al cap. 22 per i talenti, che però non li descrive. Cosa danno i gradi +1, +2, +4, +5 delle abilità non magiche?",
     "capitoli": [22, 26, 31], "stato": "aperta"},
    {"id": "Q_TETTI_BASE", "titolo": "Tetti di Modi ed Elementi prima dei livelli 7 e 14",
     "testo": "\"Modo 4 dal livello 7; Elemento 7 dal livello 14\": se ne deduce Modo massimo 3 ed Elemento massimo 6 prima. Va confermato.",
     "capitoli": [21, 36], "stato": "dedotta"},
    {"id": "Q_NOME_DETERMINAZIONE", "titolo": "Determinazione o Giuramento",
     "testo": "\"Determinazione (nome provvisorio: Giuramento)\": quale nome usa la scheda?",
     "capitoli": [24, 29], "stato": "aperta"},
    {"id": "Q_DODICI", "titolo": "I Dodici sulla griglia Elemento × Modo",
     "testo": "Ogni incrocio Elemento × Modo corrisponde a uno dei Dodici, ma la corrispondenza non è scritta.",
     "capitoli": [9, 21], "stato": "aperta"},
    {"id": "Q_POSA_15", "titolo": "Seconda posa del popolo al livello 15",
     "testo": "Al livello 15 si sceglie \"una seconda posa avanzata o mortale\": va scelta tra le tre del proprio popolo dello stesso livello? Non è scritto.",
     "capitoli": [19], "stato": "aperta"},
    {"id": "Q_INCANTESIMI_GRATIS", "titolo": "Incantesimi gratuiti a ogni gradino",
     "testo": "\"2 incantesimi per ogni gradino di R che puoi lanciare sono gratis\": dipende da Q_R_MAX; i gradini già raggiunti danno i 2 gratis una volta sola.",
     "capitoli": [18, 36], "stato": "dedotta"},
    {"id": "Q_LINGUE", "titolo": "Lingue dei popoli",
     "testo": "Il manuale dice \"Da scrivere: le lingue di ogni popolo\".",
     "capitoli": [13], "stato": "aperta"},
]
dati["questioni_aperte"] = questioni

# ---------------------------------------------------------------- elementi, modi
dati["elementi"] = [
    {"id": "corpo", "nome": "Corpo", "simbolo": "terra", "min": 3, "max": 7, "iniziale": 3},
    {"id": "istinto", "nome": "Istinto", "simbolo": "fuoco", "min": 3, "max": 7, "iniziale": 3},
    {"id": "cuore", "nome": "Cuore", "simbolo": "acqua", "min": 3, "max": 7, "iniziale": 3},
    {"id": "mente", "nome": "Mente", "simbolo": "aria", "min": 3, "max": 7, "iniziale": 3},
]
dati["modi"] = [
    {"id": "azione", "nome": "Azione", "qualita": "cardinale", "difesa": "sfuggire (fulmini, fuoco, proiettili)", "min": 0, "max": 4, "iniziale": 0},
    {"id": "resistenza", "nome": "Resistenza", "qualita": "fisso", "difesa": "sopportare (veleni, malattie, gelo, maledizioni, negromanzia)", "min": 0, "max": 4, "iniziale": 0},
    {"id": "percezione", "nome": "Percezione", "qualita": "mutevole", "difesa": "vedere l'inganno (illusioni, charme, sonno, dominio)", "min": 0, "max": 4, "iniziale": 0},
]

# ---------------------------------------------------------------- tradizioni e scuole
trad_tab = tables(section(md, "38. Lanciare"))
scuole_tab = tables(section(md, "37. Come funziona"))[0]
dati["scuole"] = [{"id": slug(r[0]), "nome": clean(r[0]), "plasma": clean(r[1])} for r in scuole_tab["rows"]]
scuola_ids = {s["nome"]: s["id"] for s in dati["scuole"]}

segni_tab = tables(section(md, "44. Gli incantesimi"))[0]
segno_trad = {clean(r[0]): (clean(r[1]), clean(r[2])) for r in segni_tab["rows"]}
forma_tab = trad_tab[1]
tradizioni = []
for r_sc, r_fo in zip(trad_tab[0]["rows"], forma_tab["rows"]):
    nome = clean(r_sc[0])
    forma_el = clean(r_fo[1]).split(":")[0]
    fonte_el = clean(r_fo[2]).split(":")[0]
    scuole = []
    for s in clean(r_sc[1]).split(","):
        s = s.strip()
        scuole.append({"Vita (cura)": "vita", "Vita (crescita)": "vita", "Vita oscura": "vita"}.get(s, scuola_ids.get(s, slug(s))))
    tradizioni.append({
        "id": slug(nome), "nome": nome, "abilita": slug(nome),
        "scuole": scuole, "scuole_testo": clean(r_sc[1]),
        "forma": ELEMENTI[forma_el], "forma_motivo": clean(r_fo[1]).split(":", 1)[1].strip(),
        "fonte": ELEMENTI[fonte_el], "fonte_motivo": clean(r_fo[2]).split(":", 1)[1].strip(),
        "modo_dominante": MODI[clean(r_fo[3])],
        "praticanti": clean(r_sc[2]),
        "segno": segno_trad[nome][0], "legge": segno_trad[nome][1],
    })
dati["tradizioni"] = tradizioni

# ---------------------------------------------------------------- gradini R
dati["gradini_r"] = []
ordinali = {1: 0, 3: 1, 5: 2, 8: 3, 10: 4, 13: 5, 16: 6, 20: 7, 25: 8, 30: 9}
malus = {1: 0, 3: -1, 5: -2, 8: -3, 10: -4, 13: -5, 16: -6, 20: -8, 25: -9, 30: -10}
dadi_guida = {1: 1, 3: 3, 5: 4, 8: 5, 10: 6, 13: 7, 16: 8, 20: 9, 25: 10, 30: 11}
costo = {1: 0, 3: 2, 5: 3, 8: 4, 10: 5, 13: 6, 16: 7, 20: 8, 25: 9, 30: 10}
for r in ordinali:
    dati["gradini_r"].append({
        "r": r, "grado": ordinali[r], "trucchetto": r == 1,
        "malus_attivazione": malus[r], "costo_riserva": costo[r], "costo_punti": costo[r],
        "dadi_guida": dadi_guida[r],
    })

# ---------------------------------------------------------------- talenti delle tradizioni
dati["talenti_tradizione"] = [
    {"grado": 1, "testo": "un dado in più agli incantesimi", "effetti": {"dadi_incantesimi": 1}},
    {"grado": 2, "testo": "Controllo: +1 ai tiri di attivazione", "effetti": {"attivazione": 1}},
    {"grado": 3, "testo": "una tecnica della tradizione, a scelta", "effetti": {"tecnica": 3}},
    {"grado": 4, "testo": "un altro dado agli incantesimi", "effetti": {"dadi_incantesimi": 1}},
    {"grado": 5, "testo": "Controllo +1 (totale +2) e +1 al danno", "effetti": {"attivazione": 1, "danno": 1}},
    {"grado": 6, "testo": "una tecnica magistrale, a scelta", "effetti": {"tecnica": 6}},
]

# ---------------------------------------------------------------- abilità
ab_tab = tables(section(md, "22. Le abilità"))[0]
abilita = []
CATEGORIA = {
    "atletica": "fisica", "lotta": "combattimento", "sopportazione": "fisica", "furtivita": "fisica",
    "artigianato": "mestiere", "medicina": "conoscenza", "scherma": "combattimento",
    "armi_pesanti": "combattimento", "tiro": "combattimento", "schivata": "combattimento",
    "animali": "fisica", "sopravvivenza": "conoscenza", "allerta": "percezione",
    "investigare": "conoscenza", "conoscenza_arcana": "conoscenza", "erudizione": "conoscenza",
    "lingue": "conoscenza", "navigazione": "conoscenza", "persuasione": "sociale",
    "inganno": "sociale", "comando": "sociale", "intuizione": "sociale", "esibizione": "sociale",
    "fermezza": "volonta", "arcana": "magia", "divina": "magia", "primordiale": "magia",
    "occulta": "magia", "punta_arcana": "magia", "trono": "magia", "sigilli": "magia",
}
for r in ab_tab["rows"]:
    nome = clean(r[0])
    multipla = "(uno per" in nome or "(una per" in nome
    base = re.sub(r"\s*\(un[oa] per .*\)", "", nome)
    aid = slug(base)
    test = clean(r[2])
    m = re.match(r"^(\w+) \+ (\w+)$", test)
    tt = None
    if m and m.group(1) in ELEMENTI and m.group(2) in MODI:
        tt = {"elemento": ELEMENTI[m.group(1)], "modo": MODI[m.group(2)]}
    elif re.match(r"^(\w+) \+ il Modo dell'incantesimo$", test):
        tt = {"elemento": ELEMENTI[test.split()[0]], "modo": "incantesimo"}
    elif test.startswith("Elemento della forma"):
        tt = {"elemento": "forma", "modo": "percezione"}
    elif test == "come la propria tradizione":
        tt = {"elemento": "forma", "modo": "incantesimo"}
    req = clean(r[3])
    abilita.append({
        "id": aid, "nome": base, "multipla": multipla,
        "specializzazione": ("mestiere" if aid == "artigianato" else "lingua" if aid == "lingue" else None),
        "comprende": clean(r[1]), "test_tipico": tt, "test_tipico_testo": test,
        "richiede_addestramento": ("sempre" if req.startswith("Sì") else "in parte" if req else "no"),
        "richiede_testo": req or None,
        "categoria": CATEGORIA.get(aid, "altro"),
        "difensiva": aid in ("scherma", "armi_pesanti", "schivata"),
        "tradizione": aid if aid in ("arcana", "divina", "primordiale", "occulta") else None,
        "min": 0, "max": 6,
    })
abilita.append({
    "id": "armatura", "nome": "Armatura", "multipla": False, "specializzazione": None,
    "comprende": "Portare l'armatura; tecniche per armatura leggera, media e pesante (cap. 31)",
    "test_tipico": None, "test_tipico_testo": "—", "richiede_addestramento": "no", "richiede_testo": None,
    "categoria": "combattimento", "difensiva": False, "tradizione": None, "min": 0, "max": 6,
    "da_decidere": ["Q_ARMATURA"],
})
dati["abilita"] = abilita

# ---------------------------------------------------------------- tecniche (abilità e tradizioni)
sec31 = section(md, "31. Pose")
t31 = tables(sec31)
tec = []
ab_alias = {"Scherma": "scherma", "Armi pesanti": "armi_pesanti", "Tiro": "tiro",
            "Armatura leggera": ("armatura", "leggera"), "Armatura media": ("armatura", "media"),
            "Armatura pesante": ("armatura", "pesante")}


def split_opzioni(cell):
    parts = re.split(r"\s*Oppure\s+", cell.strip())
    out = []
    for p in parts:
        n, e = nome_effetto(p)
        out.append((n, e))
    return out


tec_tab = [t for t in t31 if t["head"][0] == "Abilità"][0]
for r in tec_tab["rows"]:
    a = ab_alias[clean(r[0])]
    aid, variante = (a if isinstance(a, tuple) else (a, None))
    for grado, cell in ((3, r[1]), (6, r[2])):
        for n, e in split_opzioni(cell):
            tec.append({"id": slug(n), "nome": n, "abilita": aid, "variante": variante,
                        "tradizione": None, "grado": grado, "effetto": e})
trad_tec = [t for t in trad_tab if t["head"][0] == "Tradizione" and t["head"][1] == "+3"][0]
for r in trad_tec["rows"]:
    tid = slug(clean(r[0]))
    for grado, cell in ((3, r[1]), (6, r[2])):
        for n, e in split_opzioni(cell):
            tec.append({"id": slug(n), "nome": n, "abilita": tid, "variante": None,
                        "tradizione": tid, "grado": grado, "effetto": e})
dati["tecniche"] = tec

# ---------------------------------------------------------------- popoli
sec13 = section(md, "13. I popoli")
popoli = []
magia = {}
for l in sec13:
    m = re.match(r"^- \*\*(.+?)\.\*\*\s*(.*)$", l)
    if m and m.group(1) in ("Umani", "Hrimir", "Saahri", "Eldhari", "Mavarani", "Aretai", "Nerei"):
        magia[m.group(1)] = clean(m.group(2))
for l in sec13:
    m = re.match(r"^- \*\*(Gli|I) (.+?)( \((.+?)\))?\.\*\*\s*(.*)$", l)
    if m:
        nome = m.group(2)
        nome_pl = {"umani": "Umani"}.get(nome, nome)
        testo = clean(m.group(5))
        nomi = re.search(r"Nomi tipici[^:]*: ([^.]+)\.", testo)
        popoli.append({"id": slug(nome_pl), "nome": nome_pl.capitalize() if nome_pl == "umani" else nome_pl,
                       "detto": m.group(4), "descrizione": testo,
                       "nomi_tipici": [n.strip() for n in re.split(r"[;,]", nomi.group(1))] if nomi else [],
                       "magia": magia.get(nome_pl.capitalize() if nome_pl == "umani" else nome_pl),
                       "giocabile": True, "da_decidere": ["Q_LINGUE"]})
dati["popoli"] = popoli
pop_ids = {p["nome"]: p["id"] for p in popoli}

# ---------------------------------------------------------------- pose
pose = []
liv_pose = {"base": ("base", 0, "gratis"), "avanzata": ("avanzata", 5, "1 Tempra a round"),
            "mortale": ("mortale", 10, "1 punto vita a round"), "occulta": ("occulta", 20, "caselle di determinazione")}
# pose comuni
for t in t31:
    if t["head"][:2] != ["Posa", "Effetto"]:
        continue
    b = t["before"].lower()
    livello = ("base" if "base" in b else "avanzata" if "avanzat" in b else "mortale" if "mortal" in b else "occulta")
    for r in t["rows"]:
        n = clean(r[0])
        prezzo = clean(r[2]) if len(r) > 2 else {"base": "nessuno", "avanzata": "1 Tempra a ogni round in cui tieni la posa",
                                                "mortale": "1 punto vita", "occulta": "caselle di determinazione"}[livello]
        pose.append({"id": slug(n), "nome": n, "livello": livello, "popolo": None, "ruolo": None,
                     "effetto": clean(r[1]), "prezzo": prezzo, "sblocco_livello": None})
# se la tabella delle pose mortali continua dopo un'interruzione, la seconda ha la stessa intestazione:
# il testo prima è quello della prima, quindi il livello resta corretto.
sec19 = section(md, "19. Popolo")
for t in tables(sec19):
    if t["head"][0] != "Popolo":
        continue
    b = t["before"].lower()
    if "occult" in b:
        for r in t["rows"]:
            n, e = nome_effetto(r[1])
            pose.append({"id": slug(n), "nome": n, "livello": "occulta", "popolo": pop_ids[clean(r[0])], "ruolo": None,
                         "effetto": e, "prezzo": "caselle di determinazione, impegnate una volta per scontro",
                         "sblocco_livello": 20})
        continue
    livello = "base" if "base" in b else "avanzata" if "avanzat" in b else "mortale"
    for r in t["rows"]:
        for ruolo, cell in zip(("lama", "scudo", "passo"), r[1:4]):
            n, e = nome_effetto(cell)
            pose.append({"id": slug(n), "nome": n, "livello": livello, "popolo": pop_ids[clean(r[0])], "ruolo": ruolo,
                         "effetto": e, "prezzo": liv_pose[livello][2], "sblocco_livello": liv_pose[livello][1]})
dati["pose"] = pose
dati["sblocchi_pose_popolo"] = [
    {"livello": 0, "cosa": "una posa base del proprio popolo", "livelli_posa": ["base"], "prezzo": "gratis"},
    {"livello": 5, "cosa": "una posa avanzata", "livelli_posa": ["avanzata"], "prezzo": "1 Tempra a round"},
    {"livello": 10, "cosa": "una posa mortale", "livelli_posa": ["mortale"], "prezzo": "1 punto vita a round"},
    {"livello": 15, "cosa": "una seconda posa avanzata o mortale", "livelli_posa": ["avanzata", "mortale"], "prezzo": "come sopra", "da_decidere": ["Q_POSA_15"]},
    {"livello": 20, "cosa": "la posa occulta del popolo", "livelli_posa": ["occulta"], "prezzo": "caselle di determinazione, impegnate una volta per scontro"},
]

# ---------------------------------------------------------------- manovre
man = [t for t in t31 if t["head"][0] == "Manovra"][0]
dati["manovre"] = [{"id": slug(clean(r[0])), "nome": clean(r[0]), "attacco": clean(r[1]), "difesa": clean(r[2]),
                    "effetto": clean(r[3]), "punti_azione": 2, "conta_come_attacco": True} for r in man["rows"]]

# ---------------------------------------------------------------- azioni
az = tables(section(md, "30. Il combattimento"))[0]
dati["azioni"] = []
for r in az["rows"]:
    dati["azioni"].append({"id": slug(clean(r[0]).split("(")[0]), "azione": clean(r[0]), "punti_azione": num(r[1]),
                           "nota": clean(r[1]).split(";", 1)[1].strip() if ";" in r[1] else None})

# ---------------------------------------------------------------- armi, armature, oggetti
armi_t = tables(section(md, "45. Armi"))[0]
armi = []
for r in armi_t["rows"]:
    dadi = clean(r[1])
    mani = clean(r[2])
    armi.append({"id": slug(clean(r[0])), "nome": clean(r[0]), "dadi": int(dadi.split("d")[0]),
                 "mani": (None if mani == "—" else mani), "abilita": slug(clean(r[3])),
                 "proprieta": clean(r[4]), "prezzo": clean(r[5]) if clean(r[5]) != "—" else None,
                 "distanza": "Tiro" == clean(r[3]) or "si lancia" in r[4]})
dati["armi"] = armi
arm_t = tables(section(md, "46. Armature"))[0]
armature, scudi = [], []
for r in arm_t["rows"]:
    n = clean(r[0])
    if n.lower().startswith("scudo"):
        scudi.append({"id": slug(n), "nome": n, "malus_attaccante": num(r[1]), "limite": clean(r[4]), "prezzo": clean(r[5])})
    else:
        lim = clean(r[4])
        armature.append({"id": slug(n), "nome": n, "soglia": num(r[1]), "massimo": num(r[2]), "punti_armatura": num(r[3]),
                         "limite": lim, "furtivita": num(re.search(r"(-\d+) alla Furtività", lim).group(1)) if "Furtività" in lim else 0,
                         "movimento": num(re.search(r"(-\d+) metri", lim).group(1)) if "metri" in lim else 0,
                         "prezzo": clean(r[5])})
dati["armature"] = armature
dati["scudi"] = scudi
ogg_t = tables(section(md, "47. Oggetti"))
dati["oggetti"] = [{"id": slug(clean(r[0])), "nome": clean(r[0]), "prezzo": clean(r[1])} for r in ogg_t[0]["rows"]]
dati["monete"] = [
    {"id": "corona", "nome": "corona d'oro", "valore_chiodi": 100},
    {"id": "scudo", "nome": "scudo d'argento", "valore_chiodi": 10},
    {"id": "chiodo", "nome": "chiodo di rame", "valore_chiodi": 1},
]
om_t = tables(section(md, "48. Oggetti magici"))[0]
dati["oggetti_magici"] = [{"id": slug(clean(r[0])), "tipo": clean(r[0]), "cosa": clean(r[1]), "al_tavolo": clean(r[2])}
                          for r in om_t["rows"]]

# ---------------------------------------------------------------- condizioni, ferite, follie
t32 = tables(section(md, "32. Ferite"))
dati["ferite_gravi"] = [{"tiro": num(r[0]), "nome": clean(r[1]), "effetto": clean(r[2])} for r in t32[0]["rows"]]
t33 = tables(section(md, "33. Condizioni"))
dati["condizioni"] = [{"id": slug(clean(r[0]).split("(")[0]), "nome": clean(r[0]), "effetto": clean(r[1]), "fine": clean(r[2])}
                      for r in t33[0]["rows"]]
dati["follie"] = [{"tiro": num(r[0]), "nome": clean(r[1]), "effetto": clean(r[2])} for r in t33[1]["rows"]]

# ---------------------------------------------------------------- promesse
t29 = tables(section(md, "29. La promessa"))
dati["livelli_promessa"] = [{"id": slug(clean(r[0])), "nome": clean(r[0]), "impegna": clean(r[1]), "esempio": clean(r[2]).strip('"')}
                            for r in t29[0]["rows"]]
dati["effetti_casella"] = [{"situazione": clean(r[0]), "effetto": clean(r[1]).replace("*", "")} for r in t29[1]["rows"]]
t41 = tables(section(md, "41. Patti"))
dati["gradi_violazione"] = [{"id": slug(clean(r[0])), "grado": clean(r[0]), "significato": clean(r[1]),
                             "grave_se_cifra_minore_di": num(r[2]), "esempio": clean(r[3])} for r in t41[0]["rows"]]

# ---------------------------------------------------------------- difficoltà e modificatori
dati["difficolta"] = [{"nome": clean(r[0]), "modificatore": num(r[1])} for r in tables(section(md, "27. Il tiro"))[0]["rows"]]
dati["modificatori_attivazione"] = [{"situazione": clean(r[0]), "modificatore": clean(r[1])} for r in trad_tab[3]["rows"]]

# ---------------------------------------------------------------- segni (i Dodici)
d9 = tables(section(md, "9. I Dodici"))[0]
dati["segni"] = [{"id": slug(clean(r[0])), "titolo": clean(r[0]), "nome": clean(r[1]), "domini": clean(r[2]),
                  "dove_forte": clean(r[3]), "con_impero": clean(r[4]), "elemento": None, "modo": None,
                  "da_decidere": ["Q_DODICI"]} for r in d9["rows"]]

# ---------------------------------------------------------------- regole di crescita
dati["regole"] = {
    "fonte": FONTE,
    "livelli": {"min": 0, "max": 21, "iniziale": 1, "nota": "il livello è il numero di arcani maggiori raccolti"},
    "punti": {"creazione": 95, "per_livello": 10, "per_livello_dal_14": 12, "dal_livello": 14,
              "da_decidere": ["Q_PE"]},
    "costi": {
        "elemento": {"tipo": "nuovo_valore_per", "fattore": 2},
        "modo": {"tipo": "nuovo_valore_per", "fattore": 2},
        "abilita": {"tipo": "nuovo_valore_per", "fattore": 1},
        "attacco": {"tipo": "nuovo_valore_per", "fattore": 3},
        "difesa": {"tipo": "nuovo_valore_per", "fattore": 3},
        "agilita": {"tipo": "nuovo_valore_per", "fattore": 3},
        "punti_vita": {"tipo": "per_punto", "punti_vita_per_punto": 2},
        "tempra": {"tipo": "per_punto", "valore_per_punto": 1, "max": "livello/2"},
        "riserva": {"tipo": "per_punto", "valore_per_punto": 1, "max": "livello/2"},
        "incantesimo": {"tipo": "come_riserva", "gratis": "tutti i trucchetti della tradizione e 2 incantesimi per ogni gradino di R lanciabile",
                        "da_decidere": ["Q_INCANTESIMI_GRATIS", "Q_R_MAX"]},
    },
    "tetti": {
        "abilita": "1 + floor(livello/4)",
        "attacco_difesa_agilita": "1 + floor(livello/6)",
        "modo": {"prima": 3, "dal_livello": 7, "poi": 4, "da_decidere": ["Q_TETTI_BASE"]},
        "elemento": {"prima": 6, "dal_livello": 14, "poi": 7, "da_decidere": ["Q_TETTI_BASE"]},
        "tempra_comprata": "floor(livello/2)",
        "riserva_comprata": "floor(livello/2)",
    },
    "origine": {"abilita_gratuite": 2, "grado": 1},
    "formule": {
        "punti_vita": "(corpo + resistenza) * 3 + punti_vita_comprati",
        "tempra": "corpo + azione + tempra_comprata",
        "riserva": "elemento_fonte + resistenza + riserva_comprata",
        "movimento_m": "(corpo + azione + atletica) * 2",
        "iniziativa": "1d6 + agilita",
        "schermo_fisico": "abilita_difensiva + agilita",
        "schermo_magico": "fermezza + modo",
        "attivazione": "elemento_forma + modo_incantesimo + abilita_tradizione + controllo + malus_r",
        "determinazione_caselle": 10,
        "determinazione_utilizzabili": "cuore",
        "determinazione_recupero_giorni": "10 - cuore",
        "svenuto": 0, "ferita_grave": "-corpo", "morte": "-(corpo * 2)",
        "recupero_notte_pv": "resistenza",
    },
    "punti_azione_round": 4,
}

# ---------------------------------------------------------------- incantesimi
spells = []
trad = scuola = gruppo = None
SCUOLA_DA_TITOLO = {"Elementi": "elementi", "Illusione": "illusione", "Spazio": "spazio", "Trasmutazione": "trasmutazione",
                    "Sacro": "sacro", "Vita: la cura": "vita", "Natura": "natura", "Vita: la crescita": "vita",
                    "Mente": "mente", "Divinazione": "divinazione", "Vita oscura": "vita"}
TIPI = {"A": "attacco", "U": "utilita", "L": "lungo", "Rit": "rituale"}
visti = set()
for l in inc:
    if l.startswith("## "):
        trad = slug(l[3:])
    elif l.startswith("### "):
        titolo = l[4:].split("(")[0].strip()
        scuola = SCUOLA_DA_TITOLO[titolo]
        gruppo = l[4:].strip()
    elif l.startswith("| ") and not l.startswith("| R ") and not l.startswith("| ---"):
        c = [x.strip() for x in l.strip().strip("|").split("|")]
        r_txt = c[0]
        r = int(r_txt.rstrip("+"))
        durata = clean(c[7])
        conc = "piena" if "concentrazione piena" in durata else "leggera" if "concentrazione leggera" in durata else None
        dadi = clean(c[4])
        m = re.match(r"^(\d+)d6( area)?$", dadi)
        mm = re.match(r"^(Az|Res|Per|—|-)\s*(?:\((.+)\))?$", c[5].strip())
        modo, modo_nota = (MODO_SIGLE[mm.group(1)], mm.group(2)) if mm else (c[5], None)
        ramo = {"Vita: la cura": "cura", "Vita: la crescita": "crescita", "Vita oscura": "oscura"}.get(titolo)
        sid = slug(clean(c[1]))
        if sid in visti:
            sid = f"{sid}_{trad}"
        visti.add(sid)
        spells.append({
            "id": sid, "nome": clean(c[1]), "tradizione": trad, "scuola": scuola, "sezione": gruppo,
            "r": r, "solo_gruppo": r_txt.endswith("+"),
            "tipo": TIPI.get(c[2], c[2]), "effetto": clean(c[3]),
            "dadi": None if dadi in ("—", "-") else dadi,
            "dadi_numero": int(m.group(1)) if m else None, "area": bool(m and m.group(2)),
            "modo": modo, "modo_nota": modo_nota, "ramo": ramo, "gittata": clean(c[6]), "durata": durata,
            "concentrazione": conc,
        })
dati["incantesimi"] = spells

# ---------------------------------------------------------------- scrittura
OUT.mkdir(parents=True, exist_ok=True)
meta = {"fonte": FONTE, "parti": "III-VI e appendice Incantesimi; esclusi Bestiario, Guida del Master, Avventura e Contraccolpi",
        "file": sorted(dati)}
for k, v in dati.items():
    (OUT / f"{k}.json").write_text(json.dumps(v, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
(OUT / "indice.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
for k, v in dati.items():
    print(f"{k:24} {len(v) if isinstance(v, list) else '-'}")
