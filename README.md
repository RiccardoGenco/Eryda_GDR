# Eryda GdR

Archivio delle regole, scheda del personaggio e (in futuro) sito di gioco per **Eryda**, gioco di ruolo dark fantasy.

## Com'è fatto

| Cartella | Cosa contiene |
| --- | --- |
| `dati/` | l'archivio: un file JSON per tabella (abilità, pose, incantesimi, armi...). È **l'unica fonte**. |
| `dati/schema/` | gli schemi JSON che controllano ogni file dell'archivio |
| `strumenti/` | script per validare l'archivio ed esportarlo in SQLite ed Excel |
| `export/` | file generati (non versionati): `eryda.sqlite`, `eryda.xlsx` |
| `regole/` | i calcoli in TypeScript: valori, derivati, costi, tetti e crescita, con i test |
| `scheda/` | la scheda web del personaggio (React), pubblicata su GitHub Pages |

| `supabase/` | schema del database per login, campagne, mappa con nebbia e tavolo di gioco, con la prova delle regole di accesso |

In arrivo: scheda PDF compilabile.

## Scheda web

Ogni personaggio è un file JSON con le scelte iniziali e il **registro** delle spese: tutti i valori si ricalcolano rileggendolo, e "Annulla" toglie l'ultima voce.
Senza login i personaggi restano nel browser; si esportano e importano come file.

Punti di crescita: alla creazione 95 più i punti del livello iniziale. Dopo, il Master sceglie il ritmo:
- **pietra miliare all'arcano**: ogni arcano porta tutti insieme i punti del livello (10, 12 dal 14°);
- **fine sessione**: l'arcano alza il livello e i tetti, i punti li dà il Master a ogni sessione, con la tabella consigliata in `dati/regole.json` (`punti.esperienza`).

In entrambi i casi il Master può aggiungere premi dalla scheda Crescita.

Ogni spesa resta **in bozza** finché non si preme "Conferma le scelte": prima si può togliere (con "−" o "×"), e le scelte successive si ricalcolano. Dopo la conferma entra nel registro e non si cambia più.

Immagini dei popoli: un file per popolo in `scheda/public/popoli/<id>.webp` (`umani.webp`, `eldhari.webp`, `aretai.webp`, `mavarani.webp`, `nerei.webp`, `hrimir.webp`, `saahri.webp`), in verticale (circa 2:3). Se manca, la scheda mostra una carta con l'iniziale.

```sh
npm install
npm test          # test delle regole
npm run scheda    # scheda in locale
npm run build     # build di regole e scheda
```

L'archivio contiene solo il materiale per i giocatori (Parti III–VI del manuale e gli incantesimi). Bestiario, Guida del Master, avventura e contraccolpi non sono qui.

## Manuale e popoli

Il sito ha due sezioni pubbliche, senza login: **Manuale** (`/manuale/`) e **Popoli** (`/popoli/`).
Contengono solo la parte per i giocatori: Parti I–VI, glossario, tabelle riassuntive, scheda da copiare e incantesimi. Bestiario, Guida del Master, avventura e contraccolpi non entrano mai nel repository.

| File | Cosa contiene |
| --- | --- |
| `manuale/capitoli/*.md` | un file per capitolo: è il testo pubblicato |
| `manuale/indice.json` | parti e capitoli, nell'ordine dell'indice laterale |
| `manuale/indice-analitico.json` | le voci dell'indice analitico, solo verso capitoli pubblici |
| `manuale/costruisci.mjs` | genera le pagine in `scheda/dist` (dopo la build della scheda) |
| `manuale/guardia.json` | impronte delle frasi riservate al Master: se una pagina le contiene, la build si ferma |

Le pagine dei popoli si generano da `dati/popoli.json`, `dati/pose.json`, `dati/lingue.json` e dalle schede delle regioni del capitolo 12; il ritratto è `scheda/public/popoli/<id>.webp` (se manca, una carta con l'iniziale).
Per aggiornare i capitoli dal documento di lavoro: esportarlo in Markdown e lanciare `python strumenti/estrai_manuale.py`.

```sh
npm run build     # scheda, poi manuale e popoli in scheda/dist
npx vite preview --outDir scheda/dist   # oppure qualsiasi server statico su scheda/dist
```

## Login e campagne

Con il login (nome e password, senza email da confermare) ogni giocatore vede solo i suoi personaggi; il Master vede tutta la campagna e scopre la mappa a pennello.
Le password le custodisce Supabase Auth (cifrate): nessuno, nemmeno il Master, le legge in chiaro; se qualcuno la dimentica si reimposta dal pannello di Supabase.
La mappa è divisa in tasselli in un contenitore privato: un giocatore scarica solo i tasselli delle zone già scoperte, quindi ciò che non conosce non arriva mai al suo browser.

Configurazione (una volta sola, nel pannello Supabase):
1. SQL Editor: eseguire `supabase/schema.sql`, poi `supabase/registrazione.sql`, poi `supabase/tavolo.sql`;
2. Authentication > Sign In / Providers > Email: disattivare **Confirm email** (serve solo a chi si registra con una vera email).

Chi si registra con un nome riceve un indirizzo interno `nome@giocatori.eryda.it` che non riceve posta: Supabase rifiuta gli indirizzi inventati in registrazione, quindi l'utente lo crea la funzione `registra` (già confermato, password cifrata).

Indirizzo del progetto e chiave pubblica (*publishable*) sono in `scheda/src/nuvola/client.ts`: sono pubblici per costruzione, perché ogni tabella ha le sue regole di accesso. Mai mettere nel repository la chiave segreta o la password del database.
Con `VITE_SUPABASE_URL=locale` la scheda funziona solo nel browser.
`npm run prova:database` controlla le regole di accesso su un Postgres in memoria.

## Il tavolo di gioco

Dalla lista delle campagne, dalla campagna o dalla scheda, **Al tavolo** apre il tavolo di gioco (`#/c/<campagna>/tavolo`). Tutto è in tempo reale.

La griglia riempie lo schermo e il resto le sta sopra, come in un videogioco: in alto il round e la fila dei ritratti in ordine di iniziativa (un tocco porta la vista sulla pedina), con l'annuncio "Il tuo turno"; in basso a sinistra il ritratto del personaggio con punti vita, Tempra, riserva, punti azione e determinazione; in basso al centro i comandi (1 Muovi, 2 Attacca, 3 Magia, 4 Posa, 5 Oggetto, 6 Prova, Fine turno), ognuno con il suo costo in punti azione (cap. 30) e un menu con armi, incantesimi, pose e oggetti della scheda e la probabilità di riuscita; a destra il diario della battaglia. I tiri appaiono grandi al centro per tutti; se un attacco colpisce, il danno si tira da solo. Nei round i punti azione si scalano da soli (muoversi compreso). Lo Schermo di un bersaglio con scheda si calcola, quello dei mostri si inserisce una volta e il browser lo ricorda. Il menu ☰ apre i pannelli (personaggio, dadi, turni, pedina scelta, scena) e gli strumenti (righello, ruota, dall'alto, centra); il Master tiene gli strumenti anche a sinistra, con copri e scopri caselle. La pedina scelta ha un cartellino che la segue (distanza; per il Master punti azione, nascondi, dai il turno, dettagli, togli).
Scorciatoie: 1–6 i comandi, M muovi, R righello, N/B copri/scopri, Q/E ruota, T dall'alto, C centra, P/D/I/S pannelli, Spazio passa il turno, Esc chiude, ? le mostra tutte.

**Dadi.** Li tira il database (`tira` in `supabase/tavolo.sql`, numeri casuali crittografici), non il browser: nessuno li trucca dalla console.
- Test: 2d6 sotto il valore più la difficoltà; con dadi in più si tengono i due più bassi (cap. 27). Il doppio viene segnalato.
- Attacco: come il test, ma 1-1 è critico e 6-6 fallisce sempre (cap. 30).
- Danno e libero: somma dei dadi più un fisso. Iniziativa: 1d6 + Agilità.
- Un tiro **nascosto** lo vedono solo il Master e chi l'ha fatto ("Solo al Master" per i giocatori), finché non lo mostrano a tutti.

**Il mio personaggio.** Accanto ai dadi, ogni giocatore ha la sua scheda a portata di mano (il Master tutte): punti vita, Tempra, riserva e determinazione si cambiano con un tocco e si salvano sulla scheda; "Notte di sonno" riempie riserva e Tempra e rende punti vita pari alla Resistenza (cap. 32 e 39).
- Armi: "Attacca" tira 2d6 sotto valore − Schermo del bersaglio (+1 se miri, più la posa); se colpisce, "Tira il danno" tira margine + dadi (Difesa del bersaglio in meno), con i dadi raddoppiati sul critico.
- Incantesimi: "Lancia" paga il costo (riserva, poi Tempra, poi punti vita; i trucchetti sono gratis) e tira l'attivazione sotto il valore + il malus del gradino R (−1 in combattimento, spuntato da solo durante i round). Il danno si conta sul valore senza il malus meno lo Schermo magico (cap. 38). Sopra il proprio R massimo chiede conferma: si lancia solo con la determinazione.
- Tutti questi tiri passano dai dadi condivisi: li vede la campagna, o solo il Master se spunti "tiri solo al Master".

**Griglia.** Una scena 3D vista dall'alto e di sbieco: le miniature sono sagome in piedi sulle caselle che si girano verso chi guarda; la vista ruota trascinando o a scatti di 90°, si avvicina con la rotella o con due dita, e c'è la vista dall'alto.
- Il Master prepara la griglia, aggiunge le pedine (i personaggi della campagna in un colpo, nemici, oggetti di scena), le nasconde, copre e scopre caselle a pennello, carica uno sfondo e decide quando mostrarlo.
- Un giocatore riceve dal database solo le pedine visibili su caselle scoperte (più la sua) e muove solo la sua: fuori dai round liberamente, nei round solo nel suo turno.
- Round: "Nuovo round" fa tirare al database l'iniziativa di tutti (1d6 + Agilità) e ridà 4 punti azione; il turno passa in ordine, e il Master può darlo a chiunque (turno spezzato).
- Righello: trascinando da una casella all'altra mostra caselle e metri, con le stesse diagonali del movimento.
- Mappe pronte (`scheda/src/tavolo/mappe.ts`): Radura nel bosco, Rovine del tempio, Guado del fiume, Passo di montagna, Accampamento, Cripta. Ognuna ha il suo terreno disegnato (prato, fiume, pietra, roccia, terra, cripta) e gli oggetti di scena già piazzati, che poi si spostano o tolgono come gli altri. Muri, palizzate, massi, colonne e sarcofagi sono solidi 3D; alberi, abeti, cespugli, ceppi, tende, casse, barili, fuochi, bracieri e ossa sono sagome.
- Proposte, il manuale non parla di griglie (`regole/src/griglia.ts`): **1 casella = 1 metro** (la lancia "colpisce a 2 metri, −1 contro chi ti è accanto", cap. 45, distingue 1 e 2 metri; il Master può cambiare scala); **diagonali alternate da 1 e 2** (il movimento è in metri, cap. 30, e la diagonale vale circa 1,4); **pareggi d'iniziativa** all'Agilità più alta, poi a caso.

**Miniature.** Immagini PNG o WebP di una figura in piedi, meglio con lo sfondo trasparente: il sito le riduce e le salva nell'archivio privato `miniature` di Supabase, mai nel repository. Un giocatore vede solo quelle delle pedine che può vedere; può caricarne di sue e metterle sulla sua pedina. Senza miniatura una pedina è una figura incappucciata del suo colore; gli oggetti di scena prendono la sagoma dal nome (albero, roccia, cassa, muro, fuoco).

Lo sfondo della griglia, quando il Master lo mostra, arriva intero ai giocatori: le caselle coperte lo nascondono a schermo, ma non nel file. Per segreti sulla mappa usare la mappa a nebbia, che è divisa in tasselli.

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
