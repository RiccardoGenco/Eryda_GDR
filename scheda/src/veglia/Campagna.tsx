// La scheda Campagna, solo per il Master: tutte le schede del gruppo, il codice d'invito, chi gioca.
import { archivio as A, derivati, valori, type Personaggio } from "@eryda/regole";

export interface InfoCampagna { id: string; nome: string; codice: string; membri: { utente_id: string; ruolo: string; nome: string }[] }

export function Campagna({ info, personaggi, attuale }: { info: InfoCampagna | null; personaggi: (Personaggio & { proprietario?: string })[]; attuale: string }) {
  return (
    <section className="riquadro">
      <h2>La campagna{info ? `: ${info.nome}` : ""}</h2>
      {info ? (
        <p className="piccolo">Codice d'invito per i giocatori: <b className="codice">{info.codice}</b> · {info.membri.length} {info.membri.length === 1 ? "membro" : "membri"}</p>
      ) : (
        <p className="tenue piccolo">Senza login vedi i personaggi di questo browser. Con il login il Master vede le schede di tutti i giocatori della campagna.</p>
      )}
      <div className="campagna">
        {personaggi.map((p) => {
          const v = valori(p);
          let d;
          try { d = derivati(p, A, v); } catch { d = null; }
          const chi = info?.membri.find((m) => m.utente_id === p.proprietario);
          const pv = d ? (p.stato.puntiVita ?? d.puntiVita) : null;
          return (
            <a key={p.id} className={`pg-scheda${p.id === attuale ? " attuale" : ""}`} href={info ? `#/c/${info.id}/pg/${encodeURIComponent(p.id)}` : `#/pg/${encodeURIComponent(p.id)}`}>
              <b>{p.nome}</b>
              <span>{A.popoli.find((x) => x.id === p.popolo)?.nome} · livello {v.livello}{chi?.nome ? ` · di ${chi.nome}` : p.giocatore ? ` · di ${p.giocatore}` : ""}</span>
              {d && <span>Punti vita {pv}/{d.puntiVita} · Determinazione {d.determinazione.impegnate}/{d.determinazione.caselle} · {d.puntiDisponibili} punti da spendere</span>}
            </a>
          );
        })}
      </div>
    </section>
  );
}
