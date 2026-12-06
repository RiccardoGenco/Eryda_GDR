// I personaggi di una campagna su Supabase, con la stessa interfaccia del magazzino nel browser.
// Il giocatore riceve solo i suoi, il Master tutti: lo decidono le regole del database, non questo codice.
import type { Personaggio } from "@eryda/regole";
import type { Magazzino } from "../magazzino";
import { supabase } from "./client";

export interface PersonaggioOnline extends Personaggio { proprietario?: string }

export function magazzinoCampagna(campagna: string): Magazzino {
  const sb = supabase!;
  return {
    async elenco() {
      const { data, error } = await sb.from("personaggi").select("id, dati, proprietario_id").eq("campagna_id", campagna);
      if (error) throw new Error(error.message);
      return (data ?? []).map((r) => ({ ...(r.dati as Personaggio), id: r.id, proprietario: r.proprietario_id }) as PersonaggioOnline);
    },
    async salva(pg) {
      const { proprietario: _p, ...dati } = pg as PersonaggioOnline;
      void _p;
      const { error } = await sb.from("personaggi").upsert({ id: pg.id, campagna_id: campagna, dati }, { onConflict: "id" });
      if (error) throw new Error(/scelte confermate/.test(error.message) ? "Le scelte confermate non si cambiano." : error.message);
    },
    async elimina(id) {
      const { error } = await sb.from("personaggi").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
  };
}
