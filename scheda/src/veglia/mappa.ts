// La mappa del mondo con la nebbia: il Master dipinge le zone scoperte, i giocatori vedono solo quelle.
// Dove stanno immagine e nebbia lo decide la FonteMappa: nel browser (senza login) o nella campagna (Supabase).
import { pocoMoto } from "./altare";

export const MW = 400, MH = 275; // risoluzione della maschera (rapporto 16:11 come le mappe di Eryda)

// ------------------------------------------------------------------ rumore per terre e nebbia
function rumore(semi: number) {
  const p = new Uint8Array(512);
  const base = Array.from({ length: 256 }, (_, i) => i);
  let s = semi;
  for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [base[i], base[j]] = [base[j], base[i]]; }
  for (let i = 0; i < 512; i++) p[i] = base[i & 255];
  const h = (x: number, y: number) => p[(p[x & 255] + y) & 255] / 255;
  return (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
const fbm = (n: (x: number, y: number) => number, x: number, y: number, ott = 5) => {
  let t = 0, amp = 0.5, f = 1;
  for (let o = 0; o < ott; o++) { t += n(x * f, y * f) * amp; amp *= 0.5; f *= 2; }
  return t;
};

/** Una mappa d'esempio dipinta dal codice, finché il Master non carica quella vera. */
let esempio: HTMLCanvasElement | null = null;
export function mappaEsempio() {
  if (esempio) return esempio;
  const c = document.createElement("canvas");
  c.width = MW * 2; c.height = MH * 2;
  const x = c.getContext("2d")!;
  const img = x.createImageData(c.width, c.height);
  const n = rumore(7), m = rumore(19);
  const alt = (i: number, j: number) => {
    const nx = i / c.width - 0.5, ny = j / c.height - 0.5;
    const dist = Math.hypot(nx * 1.1, ny * 1.4);
    return fbm(n, i / 90, j / 90) * 1.15 - dist * 1.3 + 0.32 + (fbm(m, i / 40, j / 40, 3) - 0.5) * 0.15;
  };
  for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) {
    const a = alt(i, j);
    const luce = (alt(i - 1, j - 1) - a) * 40; // ombreggiatura da nord-ovest
    let col: number[];
    if (a < 0.02) col = [22, 38, 48];
    else if (a < 0.08) col = [40, 64, 76];
    else if (a < 0.1) col = [176, 160, 120];
    else if (a < 0.2) col = [104, 116, 70];
    else if (a < 0.3) col = [62, 86, 52];
    else if (a < 0.4) col = [118, 102, 72];
    else if (a < 0.5) col = [140, 134, 124];
    else col = [226, 224, 216];
    const k = a < 0.08 ? 1 : 1 + Math.max(-0.35, Math.min(0.35, luce));
    const o = (j * c.width + i) * 4;
    img.data[o] = col[0] * k; img.data[o + 1] = col[1] * k; img.data[o + 2] = col[2] * k; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  // carta invecchiata sopra
  x.fillStyle = "rgba(120, 90, 50, 0.12)";
  x.fillRect(0, 0, c.width, c.height);
  x.font = "italic 600 18px Spectral, serif";
  x.fillStyle = "rgba(230, 236, 239, .75)";
  x.fillText("Mappa d'esempio: il Master carica quella vera", 18, c.height - 18);
  esempio = c;
  return c;
}

/** La trama della nebbia: due strati di nuvole scure che scorrono piano. */
let trama: HTMLCanvasElement | null = null;
function tramaNebbia() {
  if (trama) return trama;
  const c = document.createElement("canvas");
  c.width = 512; c.height = 512;
  const x = c.getContext("2d")!;
  const img = x.createImageData(512, 512);
  const n = rumore(3);
  for (let j = 0; j < 512; j++) for (let i = 0; i < 512; i++) {
    // rumore che si ripete ai bordi, così la trama si può affiancare
    const a = i / 512, b = j / 512;
    const v = fbm(n, a * 6, b * 6) * (1 - a) * (1 - b) + fbm(n, (a - 1) * 6, b * 6) * a * (1 - b) + fbm(n, a * 6, (b - 1) * 6) * (1 - a) * b + fbm(n, (a - 1) * 6, (b - 1) * 6) * a * b;
    const o = (j * 512 + i) * 4;
    img.data[o] = 18 + v * 40; img.data[o + 1] = 20 + v * 42; img.data[o + 2] = 26 + v * 46; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  trama = c;
  return c;
}


export type Base = HTMLImageElement | HTMLCanvasElement;

/** Dove stanno la mappa e la nebbia. La maschera è un PNG bianco dove la zona è scoperta. */
export interface FonteMappa {
  /** Immagine della mappa (per il giocatore: già composta solo con i tasselli scoperti). null = mappa d'esempio. */
  immagine(): Promise<Base | null>;
  maschera(): Promise<string | null>;
  /** Solo il Master. */
  salvaMaschera?(png: string, maschera: HTMLCanvasElement): Promise<void>;
  caricaImmagine?(file: File): Promise<Base>;
  togliImmagine?(): Promise<void>;
  /** Avvisa quando il Master cambia la nebbia (tempo reale). Restituisce la funzione per smettere. */
  ascolta?(f: () => void): () => void;
}

export const caricaImg = (src: string) => new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = ko; i.src = src; });

/** Riduce un'immagine caricata a 2400 px di lato. */
export async function riduci(file: File, lato = 2400): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const i = await caricaImg(url);
    const k = Math.min(1, lato / Math.max(i.width, i.height));
    const c = document.createElement("canvas");
    c.width = Math.round(i.width * k); c.height = Math.round(i.height * k);
    c.getContext("2d")!.drawImage(i, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}

const K_IMG = "eryda-mappa-immagine";
const K_NEB = "eryda-mappa-nebbia";
/** Senza login: tutto in questo browser, come nella bozza. */
export const fonteLocale: FonteMappa = {
  async immagine() { const s = localStorage.getItem(K_IMG); return s ? caricaImg(s) : null; },
  async maschera() { return localStorage.getItem(K_NEB); },
  async salvaMaschera(png) { try { localStorage.setItem(K_NEB, png); } catch { /* piena */ } },
  async caricaImmagine(file) { const c = await riduci(file); try { localStorage.setItem(K_IMG, c.toDataURL("image/jpeg", 0.85)); } catch { /* troppo grande: resta per questa visita */ } return c; },
  async togliImmagine() { localStorage.removeItem(K_IMG); },
};

export interface Pennello { modo: "scopri" | "copri"; r: number }

/** Monta la mappa su un canvas. Restituisce i comandi del Master e la funzione per smontarla. */
export function montaMappa(cv: HTMLCanvasElement, master: boolean, fonte: FonteMappa, pennello: Pennello) {
  const maschera = document.createElement("canvas");
  maschera.width = MW; maschera.height = MH;
  const mctx = maschera.getContext("2d")!;
  let immagine: Base | null = null;
  const leggiMaschera = async () => {
    const neb = await fonte.maschera().catch(() => null);
    if (neb) { const i = await caricaImg(neb); mctx.clearRect(0, 0, MW, MH); mctx.drawImage(i, 0, 0); return; }
    if (master && !neb) {
      // all'inizio è scoperta solo una zona: il luogo da cui parte il gruppo
      mctx.fillStyle = "#fff";
      for (const [x, y, r] of [[150, 120, 34], [180, 140, 26], [205, 128, 20], [170, 100, 18]]) { mctx.beginPath(); mctx.arc(x, y, r, 0, Math.PI * 2); mctx.fill(); }
    }
  };
  const leggiImmagine = async () => { immagine = await fonte.immagine().catch(() => null); };
  void leggiMaschera();
  void leggiImmagine();
  const smetti = fonte.ascolta?.(() => { void leggiMaschera(); void leggiImmagine(); });
  let salvaPronto: number | undefined;
  const salva = () => {
    clearTimeout(salvaPronto);
    salvaPronto = window.setTimeout(() => void fonte.salvaMaschera?.(maschera.toDataURL("image/png"), maschera), 400);
  };

  const ctx = cv.getContext("2d")!;
  const fog = document.createElement("canvas");
  const fctx = fog.getContext("2d")!;
  let W = 0, H = 0;
  const cursore = { x: -1, y: -1, dentro: false };
  let attivo = false;
  const misura = () => {
    const r = cv.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = r.width; H = r.height;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fog.width = Math.max(1, Math.round(W / 2)); fog.height = Math.max(1, Math.round(H / 2));
  };
  const oss = new ResizeObserver(misura);
  oss.observe(cv);
  misura();

  function dipingi(px: number, py: number, prima?: { x: number; y: number }) {
    mctx.save();
    mctx.globalCompositeOperation = pennello.modo === "scopri" ? "source-over" : "destination-out";
    mctx.fillStyle = "#fff";
    mctx.strokeStyle = "#fff";
    mctx.lineCap = "round";
    mctx.lineWidth = pennello.r * 2;
    if (prima) { mctx.beginPath(); mctx.moveTo(prima.x, prima.y); mctx.lineTo(px, py); mctx.stroke(); }
    mctx.beginPath(); mctx.arc(px, py, pennello.r, 0, Math.PI * 2); mctx.fill();
    mctx.restore();
  }
  const inMaschera = (e: PointerEvent) => {
    const r = cv.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * MW, y: ((e.clientY - r.top) / r.height) * MH };
  };
  let prima: { x: number; y: number } | undefined;
  const muovi = (e: PointerEvent) => {
    const r = cv.getBoundingClientRect();
    cursore.x = e.clientX - r.left; cursore.y = e.clientY - r.top; cursore.dentro = true;
    if (attivo && master) { const p = inMaschera(e); dipingi(p.x, p.y, prima); prima = p; }
  };
  const esci = () => (cursore.dentro = false);
  const giu = (e: PointerEvent) => { if (!master) return; attivo = true; cv.setPointerCapture(e.pointerId); const p = inMaschera(e); dipingi(p.x, p.y); prima = p; };
  const fine = () => { if (attivo) salva(); attivo = false; prima = undefined; };
  cv.addEventListener("pointermove", muovi);
  cv.addEventListener("pointerleave", esci);
  cv.addEventListener("pointerdown", giu);
  cv.addEventListener("pointerup", fine);
  cv.addEventListener("pointercancel", fine);

  const disegna = (t: number) => {
    if (!W) return;
    const base = immagine ?? mappaEsempio();
    ctx.drawImage(base, 0, 0, W, H);
    const tr = tramaNebbia();
    fctx.globalCompositeOperation = "source-over";
    fctx.filter = "none";
    const fw = fog.width, fh = fog.height;
    for (const [vel, alfa, sc] of [[6, 1, 1], [-10, 0.55, 0.7]] as const) {
      fctx.globalAlpha = alfa;
      const s = 512 * sc;
      const ox = ((t * vel) % s + s) % s, oy = ((t * vel * 0.4) % s + s) % s;
      for (let x = -ox; x < fw; x += s) for (let y = -oy; y < fh; y += s) fctx.drawImage(tr, x, y, s, s);
    }
    fctx.globalAlpha = 1;
    fctx.globalCompositeOperation = "destination-out";
    fctx.filter = `blur(${Math.max(4, fw / 90)}px)`;
    fctx.drawImage(maschera, 0, 0, fw, fh);
    fctx.filter = "none";
    ctx.globalAlpha = master ? 0.78 : 1;
    ctx.drawImage(fog, 0, 0, W, H);
    ctx.globalAlpha = 1;
    if (cursore.dentro) {
      ctx.save();
      ctx.globalCompositeOperation = "soft-light";
      const g = ctx.createRadialGradient(cursore.x, cursore.y, 0, cursore.x, cursore.y, Math.min(W, H) * 0.28);
      g.addColorStop(0, "rgba(255, 190, 110, .9)"); g.addColorStop(1, "rgba(255, 190, 110, 0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.restore();
      if (master) {
        const k = W / MW;
        ctx.strokeStyle = pennello.modo === "scopri" ? "rgba(240,180,90,.9)" : "rgba(160,190,255,.9)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.arc(cursore.x, cursore.y, pennello.r * k, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  };
  const fermo = pocoMoto();
  let vivo = true;
  const ciclo = (ms: number) => {
    if (!vivo) return;
    disegna(fermo ? 0 : ms / 1000);
    requestAnimationFrame(ciclo);
  };
  requestAnimationFrame(ciclo);

  return {
    scopriTutto() { mctx.fillStyle = "#fff"; mctx.fillRect(0, 0, MW, MH); salva(); },
    copriTutto() { mctx.clearRect(0, 0, MW, MH); salva(); },
    async carica(file: File) { if (fonte.caricaImmagine) { immagine = await fonte.caricaImmagine(file); salva(); } },
    async esempio() { await fonte.togliImmagine?.(); immagine = null; },
    haImmagine: () => immagine !== null,
    smonta() {
      vivo = false;
      clearTimeout(salvaPronto);
      oss.disconnect();
      smetti?.();
      cv.removeEventListener("pointermove", muovi);
      cv.removeEventListener("pointerleave", esci);
      cv.removeEventListener("pointerdown", giu);
      cv.removeEventListener("pointerup", fine);
      cv.removeEventListener("pointercancel", fine);
    },
  };
}
