# Eryda GdR

Archivio delle regole, scheda del personaggio e (in futuro) sito di gioco per **Eryda**, gioco di ruolo dark fantasy.

## Com'è fatto

| Cartella | Cosa contiene |
| --- | --- |
| `dati/` | l'archivio: un file JSON per tabella (abilità, pose, incantesimi, armi...). È **l'unica fonte**. |
| `dati/schema/` | gli schemi JSON che controllano ogni file dell'archivio |
| `strumenti/` | script per validare l'archivio ed esportarlo in SQLite ed Excel |
| `export/` | file generati (non versionati): `eryda.sqlite`, `eryda.xlsx` |

In arrivo: `regole/` (calcoli in TypeScript), `scheda/` (scheda web), `pdf/` (scheda PDF compilabile).

L'archivio contiene solo il materiale per i giocatori (Parti III–VI del manuale e gli incantesimi). Bestiario, Guida del Master, avventura e contraccolpi non sono qui.

## Archivio

Ogni voce ha un `id` stabile; le tabelle si richiamano per id (`incantesimi.tradizione` → `tradizioni.id`, `pose.popolo` → `popoli.id`, `armi.abilita` → `abilita.id`...).
Quando il manuale non stabilisce un valore, la voce ha `"da_decidere": ["Q_..."]` e la questione è descritta in `dati/questioni_aperte.json`.

| Tabella | Voci |
| --- | --- |
| incantesimi | 281 |
| pose (comuni e dei popoli) | 92 |
| tecniche (abilità e tradizioni) | 34 |
| abilità | 32 |
| armi, armature, scudi | 16, 3, 2 |
| popoli, segni (i Dodici) | 7, 12 |
| condizioni, ferite gravi, follie | 10, 11, 11 |
| altre tabelle di regole | `dati/indice.json` |

### Comandi

```sh
pip install jsonschema openpyxl
python3 strumenti/schemi.py valida    # controlla schemi e rimandi tra tabelle
python3 strumenti/esporta.py          # genera export/eryda.sqlite ed export/eryda.xlsx
python3 strumenti/schemi.py scrivi    # rigenera dati/schema/ dopo aver cambiato gli schemi
```

Ogni push che tocca `dati/` viene validato da GitHub Actions, che allega SQLite ed Excel ai risultati.

### Da dove viene

`strumenti/estrai_dal_manuale.py` ha creato l'archivio dall'export Markdown del manuale. Da qui in poi si modificano i JSON; rilanciare l'estrazione sovrascrive le modifiche, quindi va fatto solo confrontando le differenze.
