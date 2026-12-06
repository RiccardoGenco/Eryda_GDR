// La mappa della campagna su Supabase: l'immagine divisa in tasselli in un archivio privato, la nebbia nel database.
// Il giocatore riceve solo i tasselli delle celle scoperte (regole dell'archivio), poi la nebbia copre il resto.
import { MW, MH, caricaImg, riduci, type FonteMappa } from "../veglia/mappa";
import { supabase } from "./client";

const LATO = 150;

interface RigaMappa { larghezza: number; altezza: number; lato: number; colonne: number; righe: number; maschera: string | null }

/** Le celle della griglia che la maschera tocca anche solo in parte (con un margine per la sfumatura). */
export function celleScoperte(maschera: HTMLCanvasElement, colonne: number, righe: number): string[] {
  const d = maschera.getContext("2d")!.getImageData(0, 0, MW, MH).data;
  const out: string[] = [];
  const margine = 3;
  for (let r = 0; r < righe; r++) for (let c = 0; c < colonne; c++) {
    const x0 = Math.max(0, Math.floor((c * MW) / colonne) - margine), x1 = Math.min(MW, Math.ceil(((c + 1) * MW) / colonne) + margine);
    const y0 = Math.max(0, Math.floor((r * MH) / righe) - margine), y1 = Math.min(MH, Math.ceil(((r + 1) * MH) / righe) + margine);
    let trovato = false;
    for (let y = y0; y < y1 && !trovato; y++) for (let x = x0; x < x1; x++) if (d[(y * MW + x) * 4 + 3] > 8) { trovato = true; break; }
    if (trovato) out.push(`${c}_${r}`);
  }
  return out;
}

export function fonteCampagna(campagna: string, master: boolean): FonteMappa {
  const sb = supabase!;
  const riga = async () => (await sb.from("mappe").select("*").eq("campagna_id", campagna).maybeSingle()).data as RigaMappa | null;
  const tassello = async (c: number, r: number) => {
    const { data } = await sb.storage.from("mappe").download(`${campagna}/${c}_${r}.webp`);
    if (!data) return null;
    const url = URL.createObjectURL(data);
    try { return await caricaImg(url); } finally { URL.revokeObjectURL(url); }
  };
  return {
    async immagine() {
      const m = await riga();
      if (!m || !m.colonne) return null;
      let celle: string[];
      if (master) celle = Array.from({ length: m.colonne * m.righe }, (_, i) => `${i % m.colonne}_${Math.floor(i / m.colonne)}`);
      else celle = ((await sb.from("celle_scoperte").select("cella").eq("campagna_id", campagna)).data ?? []).map((x) => x.cella as string);
      const tela = document.createElement("canvas");
      tela.width = m.larghezza; tela.height = m.altezza;
      const ctx = tela.getContext("2d")!;
      ctx.fillStyle = "#0c0d10";
      ctx.fillRect(0, 0, m.larghezza, m.altezza);
      await Promise.all(celle.map(async (k) => {
        const [c, r] = k.split("_").map(Number);
        const img = await tassello(c, r).catch(() => null);
        if (img) ctx.drawImage(img, c * m.lato, r * m.lato);
      }));
      return tela;
    },
    async maschera() {
      return (await riga())?.maschera ?? null;
    },
    ...(master ? {
      async salvaMaschera(png: string, maschera: HTMLCanvasElement) {
        const m = await riga();
        if (!m) {
          // ancora nessuna immagine: si salva solo la nebbia sulla mappa d'esempio
          await sb.from("mappe").upsert({ campagna_id: campagna, larghezza: 0, altezza: 0, lato: LATO, colonne: 0, righe: 0, maschera: png });
          return;
        }
        await sb.from("mappe").update({ maschera: png, aggiornata: new Date().toISOString() }).eq("campagna_id", campagna);
        await sb.rpc("imposta_celle", { c: campagna, celle: celleScoperte(maschera, m.colonne, m.righe) });
      },
      async caricaImmagine(file: File) {
        const tela = await riduci(file);
        const colonne = Math.ceil(tela.width / LATO), righe = Math.ceil(tela.height / LATO);
        const pezzo = document.createElement("canvas");
        pezzo.width = LATO; pezzo.height = LATO;
        const p = pezzo.getContext("2d")!;
        for (let r = 0; r < righe; r++) for (let c = 0; c < colonne; c++) {
          p.clearRect(0, 0, LATO, LATO);
          p.drawImage(tela, -c * LATO, -r * LATO);
          const blob = await new Promise<Blob>((ok) => pezzo.toBlob((b) => ok(b!), "image/webp", 0.85));
          const { error } = await sb.storage.from("mappe").upload(`${campagna}/${c}_${r}.webp`, blob, { upsert: true, contentType: "image/webp" });
          if (error) throw new Error(error.message);
        }
        const { error } = await sb.from("mappe").upsert({ campagna_id: campagna, larghezza: tela.width, altezza: tela.height, lato: LATO, colonne, righe });
        if (error) throw new Error(error.message);
        return tela;
      },
      async togliImmagine() {
        await sb.from("mappe").update({ larghezza: 0, altezza: 0, colonne: 0, righe: 0 }).eq("campagna_id", campagna);
        await sb.rpc("imposta_celle", { c: campagna, celle: [] });
      },
    } : {}),
    ascolta(f) {
      const canale = sb.channel(`mappa-${campagna}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "mappe", filter: `campagna_id=eq.${campagna}` }, () => f())
        .subscribe();
      return () => void sb.removeChannel(canale);
    },
  };
}
