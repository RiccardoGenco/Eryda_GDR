"""Genera SQLite ed Excel dall'archivio JSON (che resta l'unica fonte).

    python3 strumenti/esporta.py            # scrive export/eryda.sqlite ed export/eryda.xlsx
"""
import json
import sqlite3
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parent.parent
DATI, EXPORT = ROOT / "dati", ROOT / "export"

# chiavi esterne: tabella.colonna -> tabella di arrivo
FK = {
    ("tradizioni", "abilita"): "abilita", ("tradizioni", "forma"): "elementi", ("tradizioni", "fonte"): "elementi",
    ("tradizioni", "modo_dominante"): "modi", ("tecniche", "abilita"): "abilita", ("tecniche", "tradizione"): "tradizioni",
    ("pose", "popolo"): "popoli", ("armi", "abilita"): "abilita", ("incantesimi", "tradizione"): "tradizioni",
    ("incantesimi", "scuola"): "scuole", ("incantesimi", "modo"): "modi", ("abilita", "tradizione"): "tradizioni", ("talenti_abilita", "abilita"): "abilita",
}
ORDINE = ["questioni_aperte", "elementi", "modi", "abilita", "tecniche", "tradizioni", "scuole", "talenti_tradizione",
          "gradini_r", "incantesimi", "popoli", "pose", "sblocchi_pose_popolo", "manovre", "azioni", "armi", "armature",
          "scudi", "oggetti", "oggetti_magici", "monete", "condizioni", "ferite_gravi", "follie", "livelli_promessa",
          "effetti_casella", "gradi_violazione", "difficolta", "modificatori_attivazione", "segni", "lingue", "talenti_abilita", "schermo"]


def piatto(v):
    if isinstance(v, (list, dict)):
        return json.dumps(v, ensure_ascii=False)
    if isinstance(v, bool):
        return int(v)
    return v


def tabelle():
    indice = json.loads((DATI / "indice.json").read_text(encoding="utf-8"))
    out = {}
    for nome in indice["file"]:
        v = json.loads((DATI / f"{nome}.json").read_text(encoding="utf-8"))
        if isinstance(v, list):
            cols = []
            for r in v:
                for k in r:
                    if k not in cols:
                        cols.append(k)
            out[nome] = (cols, v)
    return out


def sqlite(tabs):
    path = EXPORT / "eryda.sqlite"
    path.unlink(missing_ok=True)
    db = sqlite3.connect(path)
    db.execute("PRAGMA foreign_keys = ON")
    for nome in ORDINE[::-1]:
        db.execute(f'DROP TABLE IF EXISTS "{nome}"')
    # prima le tabelle senza dipendenze: l'ordine sotto rispetta le chiavi esterne
    crea = ["questioni_aperte", "elementi", "modi", "scuole", "popoli", "abilita", "tradizioni", "tecniche",
            "talenti_tradizione", "gradini_r", "incantesimi", "pose", "sblocchi_pose_popolo", "manovre", "azioni",
            "armi", "armature", "scudi", "oggetti", "oggetti_magici", "monete", "condizioni", "ferite_gravi", "follie",
            "livelli_promessa", "effetti_casella", "gradi_violazione", "difficolta", "modificatori_attivazione", "segni", "lingue", "talenti_abilita", "schermo"]
    for nome in crea:
        cols, rows = tabs[nome]
        defs = []
        for c in cols:
            d = f'"{c}"'
            if c == "id":
                d += " TEXT PRIMARY KEY"
            if (nome, c) in FK:
                d += f' REFERENCES "{FK[(nome, c)]}"(id)'
            defs.append(d)
        if nome == "abilita":  # la FK verso tradizioni crea un ciclo: la teniamo solo come indice
            defs = [d.replace(' REFERENCES "tradizioni"(id)', "") for d in defs]
        db.execute(f'CREATE TABLE "{nome}" ({", ".join(defs)})')
        db.executemany(f'INSERT INTO "{nome}" VALUES ({", ".join("?" * len(cols))})',
                       [[piatto(r.get(c)) for c in cols] for r in rows])
    # tabella ponte tradizione-scuola
    db.execute('CREATE TABLE tradizione_scuola (tradizione TEXT REFERENCES tradizioni(id), scuola TEXT REFERENCES scuole(id), PRIMARY KEY (tradizione, scuola))')
    db.executemany("INSERT INTO tradizione_scuola VALUES (?, ?)",
                   [(t["id"], s) for t in tabs["tradizioni"][1] for s in t["scuole"]])
    db.execute('CREATE TABLE regole (chiave TEXT PRIMARY KEY, valore TEXT)')
    regole = json.loads((DATI / "regole.json").read_text(encoding="utf-8"))
    db.executemany("INSERT INTO regole VALUES (?, ?)", [(k, json.dumps(v, ensure_ascii=False)) for k, v in regole.items()])
    db.commit()
    bad = db.execute("PRAGMA foreign_key_check").fetchall()
    db.close()
    if bad:
        raise SystemExit(f"chiavi esterne rotte: {bad[:5]}")
    return path


def excel(tabs):
    wb = Workbook()
    ws = wb.active
    ws.title = "LEGGIMI"
    righe = [
        "Archivio di Eryda, generato da dati/*.json. Questo file è solo per consultare:",
        "le modifiche vanno fatte nei JSON (o chieste), poi si rigenera con strumenti/esporta.py.",
        "",
        "Fogli: una tabella dell'archivio per foglio. Le colonne con [ ... ] o { ... } contengono liste o oggetti.",
        "La colonna da_decidere rimanda al foglio questioni_aperte: punti che il manuale non stabilisce.",
    ]
    for i, t in enumerate(righe, 1):
        ws.cell(i, 1, t)
    ws.column_dimensions["A"].width = 110
    head_fill = PatternFill("solid", fgColor="3B2A20")
    for nome in ORDINE:
        cols, rows = tabs[nome]
        sh = wb.create_sheet(nome[:31])
        sh.append(cols)
        for r in rows:
            sh.append([piatto(r.get(c)) for c in cols])
        for c in sh[1]:
            c.font = Font(bold=True, color="F5EBDD")
            c.fill = head_fill
        sh.freeze_panes = "B2"
        sh.auto_filter.ref = sh.dimensions
        for i, c in enumerate(cols, 1):
            longest = max([len(str(c))] + [len(str(piatto(r.get(c)) or "")) for r in rows])
            sh.column_dimensions[get_column_letter(i)].width = min(max(8, longest + 2), 60)
            if longest > 60:
                for cell in sh[get_column_letter(i)][1:]:
                    cell.alignment = Alignment(wrap_text=True, vertical="top")
    path = EXPORT / "eryda.xlsx"
    wb.save(path)
    return path


if __name__ == "__main__":
    EXPORT.mkdir(exist_ok=True)
    t = tabelle()
    print(sqlite(t))
    print(excel(t))
