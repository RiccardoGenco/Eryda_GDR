"""Schemi JSON dell'archivio e controlli di coerenza tra le tabelle.

    python3 strumenti/schemi.py scrivi   # rigenera dati/schema/*.schema.json
    python3 strumenti/schemi.py valida   # valida dati/*.json (esce con errore se qualcosa non va)
"""
import json
import sys
from pathlib import Path

import jsonschema

ROOT = Path(__file__).resolve().parent.parent
DATI = ROOT / "dati"

S = {"type": "string"}
SN = {"type": ["string", "null"]}
I = {"type": "integer"}
IN = {"type": ["integer", "null"]}
B = {"type": "boolean"}
ID = {"type": "string", "pattern": "^[a-z0-9_]+$"}
DD = {"type": "array", "items": {"type": "string", "pattern": "^Q_[A-Z0-9_]+$"}}
ELEM = {"enum": ["corpo", "istinto", "cuore", "mente"]}
MODO = {"enum": ["azione", "resistenza", "percezione"]}


def tab(props, required=None, extra=False):
    return {
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "array",
        "items": {
            "type": "object",
            "properties": {**props, "da_decidere": DD},
            "required": required if required is not None else list(props),
            "additionalProperties": extra,
        },
    }


SCHEMI = {
    "questioni_aperte": tab({"id": {"type": "string", "pattern": "^Q_"}, "titolo": S, "testo": S,
                             "capitoli": {"type": "array", "items": I},
                             "stato": {"enum": ["aperta", "dedotta", "proposta", "decisa"]},
                             "proposta": S, "alternativa": S, "decisione": S},
                            ["id", "titolo", "testo", "capitoli", "stato"]),
    "elementi": tab({"id": ELEM, "nome": S, "simbolo": S, "min": I, "max": I, "iniziale": I}),
    "modi": tab({"id": MODO, "nome": S, "qualita": S, "difesa": S, "min": I, "max": I, "iniziale": I}),
    "scuole": tab({"id": ID, "nome": S, "plasma": S}),
    "tradizioni": tab({"id": ID, "nome": S, "abilita": ID, "scuole": {"type": "array", "items": ID}, "scuole_testo": S,
                       "forma": ELEM, "forma_motivo": S, "fonte": ELEM, "fonte_motivo": S, "modo_dominante": MODO,
                       "praticanti": S, "segno": S, "legge": S}),
    "gradini_r": tab({"r": I, "grado": I, "trucchetto": B, "malus_attivazione": I, "costo_riserva": I,
                      "costo_punti": I, "dadi_guida": I}),
    "talenti_tradizione": tab({"grado": I, "testo": S, "effetti": {"type": "object", "additionalProperties": I}}),
    "abilita": tab({"id": ID, "nome": S, "multipla": B, "specializzazione": SN, "comprende": S,
                    "test_tipico": {"type": ["object", "null"], "properties": {
                        "elemento": {"enum": ["corpo", "istinto", "cuore", "mente", "forma"]},
                        "modo": {"enum": ["azione", "resistenza", "percezione", "incantesimo"]}},
                        "required": ["elemento", "modo"], "additionalProperties": False},
                    "test_tipico_testo": S, "richiede_addestramento": {"enum": ["no", "in parte", "sempre"]},
                    "richiede_testo": SN, "categoria": S, "difensiva": B, "tradizione": SN, "min": I, "max": I}),
    "tecniche": tab({"id": ID, "nome": S, "abilita": ID, "variante": SN, "tradizione": SN,
                     "grado": {"enum": [3, 6]}, "effetto": S}),
    "popoli": tab({"id": ID, "nome": S, "detto": SN, "descrizione": S, "nomi_tipici": {"type": "array", "items": S},
                   "magia": SN, "giocabile": B}, ["id", "nome", "descrizione", "giocabile"]),
    "pose": tab({"id": ID, "nome": S, "livello": {"enum": ["base", "avanzata", "mortale", "occulta"]}, "popolo": SN,
                 "ruolo": {"enum": ["lama", "scudo", "passo", None]}, "effetto": S, "prezzo": S, "sblocco_livello": IN}),
    "sblocchi_pose_popolo": tab({"livello": I, "cosa": S, "livelli_posa": {"type": "array", "items": S}, "prezzo": S}),
    "manovre": tab({"id": ID, "nome": S, "attacco": S, "difesa": S, "effetto": S, "punti_azione": I,
                    "conta_come_attacco": B}),
    "azioni": tab({"id": ID, "azione": S, "punti_azione": I, "nota": SN}),
    "armi": tab({"id": ID, "nome": S, "dadi": I, "mani": SN, "abilita": ID, "proprieta": S, "prezzo": SN, "distanza": B}),
    "armature": tab({"id": ID, "nome": S, "soglia": I, "massimo": I, "punti_armatura": I, "limite": S,
                     "furtivita": I, "movimento": I, "prezzo": S}),
    "scudi": tab({"id": ID, "nome": S, "malus_attaccante": I, "limite": S, "prezzo": S}),
    "oggetti": tab({"id": ID, "nome": S, "prezzo": S, "categoria": S, "effetto": S, "proposta": B}),
    "monete": tab({"id": ID, "nome": S, "valore_chiodi": I}),
    "oggetti_magici": tab({"id": ID, "tipo": S, "cosa": S, "al_tavolo": S}),
    "ferite_gravi": tab({"tiro": I, "nome": S, "effetto": S}),
    "condizioni": tab({"id": ID, "nome": S, "effetto": S, "fine": S}),
    "follie": tab({"tiro": I, "nome": S, "effetto": S}),
    "livelli_promessa": tab({"id": ID, "nome": S, "impegna": S, "esempio": S}),
    "effetti_casella": tab({"situazione": S, "effetto": S}),
    "gradi_violazione": tab({"id": ID, "grado": S, "significato": S, "grave_se_cifra_minore_di": I, "esempio": S}),
    "difficolta": tab({"nome": S, "modificatore": I}),
    "modificatori_attivazione": tab({"situazione": S, "modificatore": S}),
    "segni": tab({"id": ID, "titolo": S, "nome": S, "domini": S, "dove_forte": S, "con_impero": S,
                  "elemento": {"enum": ["corpo", "istinto", "cuore", "mente", None]},
                  "modo": {"enum": ["azione", "resistenza", "percezione", None]}}),
    "incantesimi": tab({"id": ID, "nome": S, "tradizione": ID, "scuola": ID, "sezione": S, "r": I, "solo_gruppo": B,
                        "tipo": {"enum": ["attacco", "utilita", "lungo", "rituale"]}, "effetto": S, "dadi": SN,
                        "dadi_numero": IN, "area": B, "modo": {"enum": ["azione", "resistenza", "percezione", None]},
                        "modo_nota": SN, "ramo": {"enum": ["cura", "crescita", "oscura", None]},
                        "gittata": S, "durata": S, "concentrazione": {"enum": ["piena", "leggera", None]}}),
    "lingue": tab({"id": ID, "nome": S, "di": S, "gratuita": SN}),
    "talenti_abilita": tab({"abilita": ID, "grado": I, "testo": S, "effetti": {"type": "object", "additionalProperties": I}}),
    "schermo": tab({"id": ID, "titolo": S, "capitoli": {"type": "array", "items": I},
                    "testo": {"type": "array", "items": S}, "tabelle": {"type": "array", "items": ID}},
                   ["id", "titolo", "capitoli", "testo"]),
    "regole": {"$schema": "https://json-schema.org/draft/2020-12/schema", "type": "object",
               "required": ["livelli", "punti", "costi", "tetti", "formule"]},
}


def carica(nome):
    return json.loads((DATI / f"{nome}.json").read_text(encoding="utf-8"))


def riferimenti(d):
    """Controlli tra tabelle: ogni rimando punta a qualcosa che esiste."""
    err = []
    ids = {k: {x["id"] for x in v} for k, v in d.items() if isinstance(v, list) and v and "id" in v[0]}
    for k, v in d.items():
        if isinstance(v, list) and v and "id" in v[0]:
            visti = [x["id"] for x in v]
            doppi = {i for i in visti if visti.count(i) > 1}
            if doppi and k not in ("tecniche",):
                err.append(f"{k}: id ripetuti {sorted(doppi)}")
    q = ids["questioni_aperte"]

    def chk(tab, campo, dove, nullable=True):
        for x in d[tab]:
            val = x.get(campo)
            if val is None and nullable:
                continue
            if val not in ids[dove]:
                err.append(f"{tab}.{x.get('id', x)}: {campo}={val!r} non esiste in {dove}")

    chk("tradizioni", "abilita", "abilita", False)
    for t in d["tradizioni"]:
        for s in t["scuole"]:
            if s not in ids["scuole"]:
                err.append(f"tradizioni.{t['id']}: scuola {s} sconosciuta")
    chk("tecniche", "abilita", "abilita", False)
    chk("pose", "popolo", "popoli")
    chk("armi", "abilita", "abilita", False)
    chk("talenti_abilita", "abilita", "abilita", False)
    chk("incantesimi", "tradizione", "tradizioni", False)
    chk("incantesimi", "scuola", "scuole", False)
    gradini = {g["r"] for g in d["gradini_r"]}
    for s in d["incantesimi"]:
        if s["r"] not in gradini and not s["solo_gruppo"]:
            err.append(f"incantesimi.{s['id']}: R {s['r']} non è un gradino")
        t = next(t for t in d["tradizioni"] if t["id"] == s["tradizione"])
        if s["scuola"] not in t["scuole"]:
            err.append(f"incantesimi.{s['id']}: scuola {s['scuola']} fuori dalla tradizione {t['id']}")

    def dd(obj, where):
        if isinstance(obj, dict):
            for k2, v2 in obj.items():
                if k2 == "da_decidere":
                    for qq in v2:
                        if qq not in q:
                            err.append(f"{where}: questione {qq} inesistente")
                else:
                    dd(v2, where)
        elif isinstance(obj, list):
            for x in obj:
                dd(x, where)

    for k, v in d.items():
        dd(v, k)
    return err


def main(cmd):
    if cmd == "scrivi":
        (DATI / "schema").mkdir(exist_ok=True)
        for k, s in SCHEMI.items():
            (DATI / "schema" / f"{k}.schema.json").write_text(json.dumps(s, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"{len(SCHEMI)} schemi scritti")
        return 0
    indice = carica("indice")
    mancanti = set(indice["file"]) ^ set(SCHEMI)
    if mancanti:
        print("file senza schema o schema senza file:", sorted(mancanti))
        return 1
    d = {k: carica(k) for k in indice["file"]}
    errori = []
    for k, v in d.items():
        for e in jsonschema.Draft202012Validator(SCHEMI[k]).iter_errors(v):
            errori.append(f"{k}: {'/'.join(map(str, e.path))}: {e.message}")
    errori += riferimenti(d)
    for e in errori:
        print("ERRORE", e)
    n = sum(len(v) for v in d.values() if isinstance(v, list))
    print(f"{len(d)} tabelle, {n} voci, {len(errori)} errori")
    return 1 if errori else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "valida"))
