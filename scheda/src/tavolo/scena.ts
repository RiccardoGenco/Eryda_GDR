// La griglia di combattimento in finto 3D: un tavoliere visto dall'alto e di sbieco, le miniature come sagome
// di cartone in piedi sulle caselle (guardano sempre chi osserva), con base colorata e ombra.
// La vista ruota trascinando (o a scatti di 90°) e si avvicina con la rotella o con due dita.
// Qui c'è solo il disegno: cosa si può fare lo decidono Tavolo.tsx e il database.
import { distanza, type Casella } from "@eryda/regole";
import * as THREE from "three";
import type { Pedina, Scontro } from "../nuvola/tavolo";
import { acqua, casuale } from "./mappe";

export interface DatiScena {
  scontro: Scontro;
  pedine: Pedina[];
  master: boolean;
  selezionata: string | null;
  /** Caselle raggiungibili dalla pedina selezionata, illuminate. */
  raggio: Casella[];
  /** Indirizzo dello sfondo, se c'è e si può vedere. */
  sfondo: string | null;
  /** Indirizzi delle miniature per id. */
  miniature: Map<string, string>;
  /** Pennello del Master sulle caselle: copre o scopre invece di ruotare la vista. */
  pennello: "copri" | "scopri" | null;
  /** Righello: trascinando si misura la distanza invece di ruotare la vista. */
  righello: boolean;
}
export interface EventiScena {
  /** Clic su una casella (o trascinamento col pennello). */
  casella: (c: Casella, trascinando: boolean) => void;
  /** Clic su una pedina. */
  pedina: (id: string) => void;
  /** Una pedina lasciata su un'altra casella. Ritorna false se non si può muovere (torna al suo posto). */
  sposta: (id: string, c: Casella) => boolean;
  /** Si può prendere questa pedina per trascinarla? */
  puoiMuovere: (id: string) => boolean;
  /** Clic destro su una pedina. */
  menu?: (id: string) => void;
}

const PX = 64; // pixel per casella nelle trame del tavoliere
const fermo = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ------------------------------------------------------------------ sagome disegnate, finché non c'è una miniatura
function tela(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return [c, c.getContext("2d")!] as const;
}
function schiarisci(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f(n >> 16)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
}

/** Una figura incappucciata del colore della pedina, con l'iniziale sul petto. */
function sagomaFigura(nome: string, colore: string) {
  const [c, x] = tela(160, 320);
  const g = x.createLinearGradient(0, 40, 0, 320);
  g.addColorStop(0, schiarisci(colore, 0.35)); g.addColorStop(1, schiarisci(colore, -0.45));
  x.fillStyle = g;
  x.strokeStyle = "rgba(0,0,0,.75)"; x.lineWidth = 5;
  x.beginPath();
  x.moveTo(80, 18);
  x.bezierCurveTo(118, 18, 128, 60, 118, 92);   // cappuccio
  x.bezierCurveTo(140, 110, 146, 160, 140, 210);
  x.lineTo(150, 312); x.lineTo(10, 312);
  x.lineTo(20, 210);
  x.bezierCurveTo(14, 160, 20, 110, 42, 92);
  x.bezierCurveTo(32, 60, 42, 18, 80, 18);
  x.closePath(); x.fill(); x.stroke();
  x.fillStyle = "rgba(0,0,0,.65)";              // volto in ombra
  x.beginPath(); x.ellipse(80, 72, 22, 28, 0, 0, Math.PI * 2); x.fill();
  x.fillStyle = "rgba(240,180,90,.9)";
  x.font = "600 64px Marcellus, Georgia, serif"; x.textAlign = "center"; x.textBaseline = "middle";
  x.fillText((nome.trim()[0] ?? "?").toUpperCase(), 80, 196);
  return c;
}

/** Oggetti di scena riconosciuti dal nome: albero, roccia, cassa, colonna, muro, fuoco; altrimenti un menhir. */
function sagomaOggetto(nome: string): { c: HTMLCanvasElement; alto: number } {
  const n = nome.toLowerCase();
  if (/abet|pino/.test(n)) {
    const [c, x] = tela(256, 448);
    x.fillStyle = "#3b2a1c"; x.fillRect(116, 360, 24, 88);
    const verdi = ["#1a2e22", "#22402c", "#1d3526", "#2a4a33"];
    for (let i = 0; i < 4; i++) {
      x.fillStyle = verdi[i];
      const y = 40 + i * 85, w = 60 + i * 30;
      x.beginPath(); x.moveTo(128, y - 30); x.lineTo(128 + w, y + 110); x.lineTo(128 - w, y + 110); x.closePath(); x.fill();
    }
    return { c, alto: 3.2 };
  }
  if (/cespugl|rov|siepe|arbust/.test(n)) {
    const [c, x] = tela(256, 160);
    const verdi = ["#1f3322", "#2c4a2f", "#3b5e38"];
    for (let i = 0; i < 12; i++) {
      x.fillStyle = verdi[i % 3];
      x.beginPath(); x.arc(40 + (i * 37) % 180, 110 - (i % 3) * 22, 34 - (i % 4) * 4, 0, Math.PI * 2); x.fill();
    }
    x.fillStyle = "#8c1d22";
    for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(50 + i * 30, 70 + (i % 2) * 30, 4, 0, Math.PI * 2); x.fill(); }
    return { c, alto: 0.8 };
  }
  if (/ceppo|tronco/.test(n)) {
    const [c, x] = tela(192, 128);
    x.fillStyle = "#4a3320"; x.fillRect(20, 40, 152, 80);
    x.fillStyle = "#a07a4a"; x.beginPath(); x.ellipse(96, 40, 76, 22, 0, 0, Math.PI * 2); x.fill();
    x.strokeStyle = "#6b4a2b"; x.lineWidth = 3;
    for (let r = 10; r < 70; r += 14) { x.beginPath(); x.ellipse(96, 40, r, r * 0.29, 0, 0, Math.PI * 2); x.stroke(); }
    return { c, alto: 0.5 };
  }
  if (/tend/.test(n)) {
    const [c, x] = tela(256, 224);
    x.fillStyle = "#8a7a5a"; x.strokeStyle = "#3b2a1c"; x.lineWidth = 5;
    x.beginPath(); x.moveTo(128, 10); x.lineTo(250, 220); x.lineTo(6, 220); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = "#2a2014"; x.beginPath(); x.moveTo(128, 90); x.lineTo(166, 220); x.lineTo(90, 220); x.closePath(); x.fill();
    return { c, alto: 1.8 };
  }
  if (/barile|botte/.test(n)) {
    const [c, x] = tela(160, 200);
    x.fillStyle = "#6b4a2b"; x.beginPath(); x.ellipse(80, 100, 66, 92, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#2d2a26"; x.fillRect(10, 40, 140, 10); x.fillRect(10, 150, 140, 10);
    return { c, alto: 0.9 };
  }
  if (/brac/.test(n)) {
    const [c, x] = tela(160, 320);
    x.fillStyle = "#2d2a26"; x.fillRect(74, 150, 12, 160); x.fillRect(40, 300, 80, 12);
    x.beginPath(); x.moveTo(30, 130); x.lineTo(130, 130); x.lineTo(110, 160); x.lineTo(50, 160); x.fill();
    const g = x.createRadialGradient(80, 120, 4, 80, 90, 70); g.addColorStop(0, "#fff1c0"); g.addColorStop(0.5, "#f0b45a"); g.addColorStop(1, "rgba(140,29,34,0)");
    x.fillStyle = g; x.beginPath(); x.moveTo(36, 132); x.quadraticCurveTo(50, 50, 80, 10); x.quadraticCurveTo(110, 50, 124, 132); x.fill();
    return { c, alto: 1.6 };
  }
  if (/ossa|teschi|schelet/.test(n)) {
    const [c, x] = tela(192, 96);
    x.fillStyle = "#d8cfbd"; x.strokeStyle = "#5a5448"; x.lineWidth = 3;
    x.beginPath(); x.arc(70, 50, 22, 0, Math.PI * 2); x.fill(); x.stroke();
    x.fillStyle = "#2a2622"; x.beginPath(); x.arc(62, 48, 5, 0, Math.PI * 2); x.arc(78, 48, 5, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#d8cfbd"; x.save(); x.translate(130, 70); x.rotate(-0.4); x.fillRect(-40, -5, 80, 10); x.restore(); x.fillRect(20, 80, 150, 8);
    return { c, alto: 0.35 };
  }
  if (/alber|querc|faggi|olm/.test(n)) {
    const [c, x] = tela(256, 384);
    x.fillStyle = "#3b2a1c"; x.fillRect(112, 250, 32, 130);
    const verde = ["#1f3322", "#2a4530", "#36573a"];
    for (let i = 0; i < 9; i++) {
      x.fillStyle = verde[i % 3];
      x.beginPath(); x.arc(128 + Math.sin(i * 2.3) * 60, 90 + (i % 4) * 45, 70 - (i % 3) * 10, 0, Math.PI * 2); x.fill();
    }
    return { c, alto: 3 };
  }
  if (/rocc|sasso|masso|pietr/.test(n)) {
    const [c, x] = tela(256, 192);
    const g = x.createLinearGradient(0, 0, 0, 192); g.addColorStop(0, "#8a8780"); g.addColorStop(1, "#3c3b38");
    x.fillStyle = g; x.strokeStyle = "#1c1b1a"; x.lineWidth = 5;
    x.beginPath(); x.moveTo(20, 188); x.lineTo(40, 90); x.lineTo(100, 30); x.lineTo(170, 40); x.lineTo(230, 110); x.lineTo(240, 188); x.closePath();
    x.fill(); x.stroke();
    x.strokeStyle = "rgba(0,0,0,.35)"; x.beginPath(); x.moveTo(100, 30); x.lineTo(120, 120); x.lineTo(90, 188); x.stroke();
    return { c, alto: 1 };
  }
  if (/cass|barile|botte|forzier/.test(n)) {
    const [c, x] = tela(192, 192);
    x.fillStyle = "#6b4a2b"; x.fillRect(16, 30, 160, 156);
    x.strokeStyle = "#2d1d10"; x.lineWidth = 8; x.strokeRect(16, 30, 160, 156);
    x.beginPath(); x.moveTo(16, 30); x.lineTo(176, 186); x.moveTo(176, 30); x.lineTo(16, 186); x.stroke();
    return { c, alto: 0.8 };
  }
  if (/mur|parete|pallisad/.test(n)) {
    const [c, x] = tela(256, 256);
    x.fillStyle = "#4a4640"; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = "#24221f"; x.lineWidth = 4;
    for (let r = 0; r < 8; r++) for (let k = -1; k < 5; k++) x.strokeRect(k * 64 + (r % 2) * 32, r * 32, 64, 32);
    return { c, alto: 2 };
  }
  if (/fuoco|falò|brac/.test(n)) {
    const [c, x] = tela(192, 256);
    const g = x.createRadialGradient(96, 190, 10, 96, 160, 110); g.addColorStop(0, "#fff1c0"); g.addColorStop(0.4, "#f0b45a"); g.addColorStop(1, "rgba(140,29,34,0)");
    x.fillStyle = g; x.beginPath(); x.moveTo(30, 240); x.quadraticCurveTo(40, 120, 96, 20); x.quadraticCurveTo(150, 120, 162, 240); x.fill();
    x.fillStyle = "#3b2a1c"; x.fillRect(30, 232, 132, 16);
    return { c, alto: 1 };
  }
  const [c, x] = tela(128, 320);
  x.fillStyle = "#5a5650"; x.strokeStyle = "#1c1b1a"; x.lineWidth = 5;
  x.beginPath(); x.moveTo(24, 316); x.lineTo(30, 40); x.quadraticCurveTo(64, 0, 98, 40); x.lineTo(104, 316); x.closePath(); x.fill(); x.stroke();
  return { c, alto: 1.8 };
}

/** Oggetti che stanno meglio come solidi veri che come sagome: muri, palizzate, massi, colonne, sarcofagi. */
type Solido = "muro" | "palizzata" | "masso" | "colonna" | "sarcofago";
export function formaSolida(nome: string): Solido | null {
  const n = nome.toLowerCase();
  if (/palizz|stecc|recint/.test(n)) return "palizzata";
  if (/mur|parete/.test(n)) return "muro";
  if (/mass|rocc|sasso|pietr/.test(n)) return "masso";
  if (/colonn|pilastr/.test(n)) return "colonna";
  if (/sarcof|tomba|altare/.test(n)) return "sarcofago";
  return null;
}
function tramaPietra(scura: boolean) {
  const [c, x] = tela(128, 128);
  x.fillStyle = scura ? "#3a3632" : "#5a5650"; x.fillRect(0, 0, 128, 128);
  x.strokeStyle = scura ? "#1a1816" : "#2a2724"; x.lineWidth = 3;
  for (let r = 0; r < 4; r++) for (let k = -1; k < 3; k++) x.strokeRect(k * 64 + (r % 2) * 32, r * 32, 64, 32);
  for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(${i % 2 ? "0,0,0" : "255,255,255"},${0.05})`; x.fillRect((i * 37) % 128, (i * 61) % 128, 3, 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function tramaLegno() {
  const [c, x] = tela(128, 128);
  x.fillStyle = "#5a3d24"; x.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 4; k++) { x.fillStyle = k % 2 ? "#4a321e" : "#664629"; x.fillRect(k * 32 + 2, 0, 28, 128); }
  x.fillStyle = "#2d1d10"; for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(k * 32 + 2, 0); x.lineTo(k * 32 + 16, -12); x.lineTo(k * 32 + 30, 0); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let materialiSolidi: Record<Solido, THREE.Material> | null = null;
function solido(forma: Solido, semi: number): THREE.Mesh {
  materialiSolidi ??= {
    muro: new THREE.MeshStandardMaterial({ map: tramaPietra(false), roughness: 0.95 }),
    palizzata: new THREE.MeshStandardMaterial({ map: tramaLegno(), roughness: 0.9 }),
    masso: new THREE.MeshStandardMaterial({ color: 0x77726a, roughness: 1, flatShading: true }),
    colonna: new THREE.MeshStandardMaterial({ color: 0xb8b0a0, roughness: 0.8 }),
    sarcofago: new THREE.MeshStandardMaterial({ map: tramaPietra(true), roughness: 0.9 }),
  };
  const m = materialiSolidi[forma];
  let g: THREE.BufferGeometry;
  let y: number;
  switch (forma) {
    case "muro": g = new THREE.BoxGeometry(1, 1.5, 1); y = 0.75; break;
    case "palizzata": g = new THREE.BoxGeometry(1, 1.7, 0.35); y = 0.85; break;
    case "colonna": g = new THREE.CylinderGeometry(0.3, 0.36, 2.6, 16); y = 1.3; break;
    case "sarcofago": g = new THREE.BoxGeometry(0.75, 0.6, 1); y = 0.3; break;
    default: {
      g = new THREE.IcosahedronGeometry(0.45, 0);
      // ogni masso diverso, sempre uguale per la stessa pedina
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const k = 0.8 + ((Math.sin((i + 1) * 12.9898 + semi * 78.233) * 43758.5453) % 1 + 1) % 1 * 0.4;
        p.setXYZ(i, p.getX(i) * k * 1.1, p.getY(i) * k * 0.8, p.getZ(i) * k);
      }
      g.computeVertexNormals();
      y = 0.3;
    }
  }
  const mesh = new THREE.Mesh(g, m);
  mesh.position.y = y;
  if (forma === "masso") mesh.rotation.y = semi;
  return mesh;
}

function etichetta(testo: string) {
  const [c, x] = tela(512, 96);
  x.font = "600 44px Marcellus, Georgia, serif"; x.textAlign = "center"; x.textBaseline = "middle";
  x.lineWidth = 10; x.strokeStyle = "rgba(7,8,10,.85)"; x.strokeText(testo, 256, 48);
  x.fillStyle = "#ece6da"; x.fillText(testo, 256, 48);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(2.4, 0.45, 1);
  s.renderOrder = 10;
  return s;
}

// ------------------------------------------------------------------ terreni disegnati (mappe pronte)
const TERRENI: Record<string, { fondo: string; macchie: string[]; lastre?: string }> = {
  pietra: { fondo: "#2b2620", macchie: ["0,0,0", "236,230,218"], lastre: "rgba(0,0,0,.35)" },
  cripta: { fondo: "#1c1a18", macchie: ["0,0,0", "120,110,100"], lastre: "rgba(0,0,0,.5)" },
  erba: { fondo: "#34442a", macchie: ["20,30,15", "120,140,70", "90,70,40"] },
  fiume: { fondo: "#34442a", macchie: ["20,30,15", "120,140,70", "90,70,40"] },
  roccia: { fondo: "#4a463f", macchie: ["30,28,25", "150,145,135", "90,80,60"] },
  terra: { fondo: "#5a4630", macchie: ["40,30,20", "140,120,90", "70,80,40"] },
};
function disegnaTerreno(x: CanvasRenderingContext2D, stile: string, semi: number, colonne: number, righe: number) {
  const t = TERRENI[stile] ?? TERRENI.pietra;
  const r = casuale(semi + 1);
  const W = colonne * PX, H = righe * PX;
  x.fillStyle = t.fondo; x.fillRect(0, 0, W, H);
  for (let i = 0; i < colonne * righe * 4; i++) {
    x.fillStyle = `rgba(${t.macchie[Math.floor(r() * t.macchie.length)]},${r() * 0.08})`;
    x.beginPath(); x.arc(r() * W, r() * H, 6 + r() * 40, 0, Math.PI * 2); x.fill();
  }
  if (t.lastre) {
    // lastre irregolari: due per casella, sfalsate
    x.strokeStyle = t.lastre; x.lineWidth = 2;
    for (let y = 0; y < righe * 2; y++) for (let k = -1; k < colonne + 1; k++) {
      const o = (y % 2) * (PX / 2);
      x.strokeRect(k * PX + o + r() * 3, y * (PX / 2) + r() * 2, PX - 2, PX / 2 - 2);
    }
  } else {
    // fili d'erba o sassolini
    for (let i = 0; i < colonne * righe * 12; i++) {
      x.strokeStyle = `rgba(${t.macchie[Math.floor(r() * t.macchie.length)]},.35)`;
      const a = r() * W, b = r() * H;
      x.beginPath(); x.moveTo(a, b); x.lineTo(a + (r() - 0.5) * 6, b - 4 - r() * 6); x.stroke();
    }
  }
  const acque = acqua(stile, semi, colonne, righe);
  if (acque.size) {
    for (const k of acque) {
      const [cx, cy] = k.split("_").map(Number);
      const g = x.createLinearGradient(0, cy * PX, 0, cy * PX + PX);
      g.addColorStop(0, "#1f3a48"); g.addColorStop(1, "#264656");
      x.fillStyle = g; x.fillRect(cx * PX, cy * PX, PX, PX);
    }
    // riflessi
    x.strokeStyle = "rgba(200,225,235,.18)"; x.lineWidth = 2;
    for (const k of acque) {
      const [cx, cy] = k.split("_").map(Number);
      for (let i = 0; i < 2; i++) { const a = cx * PX + r() * PX, b = cy * PX + r() * PX; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + 8, b - 3, a + 16, b); x.stroke(); }
    }
    // rive sfumate
    x.fillStyle = "rgba(140,120,80,.35)";
    for (const k of acque) {
      const [cx, cy] = k.split("_").map(Number);
      if (!acque.has(`${cx}_${cy - 1}`)) x.fillRect(cx * PX, cy * PX - 5, PX, 8);
      if (!acque.has(`${cx}_${cy + 1}`)) x.fillRect(cx * PX, cy * PX + PX - 3, PX, 8);
    }
  }
}

// ------------------------------------------------------------------ la scena
interface Pezzo {
  gruppo: THREE.Group; perno: THREE.Group; figura: THREE.Mesh; base: THREE.Mesh; anello: THREE.Mesh; nome: THREE.Sprite;
  chiave: string; meta: THREE.Vector3; alto: number; solido: THREE.Mesh | null;
}

export function creaScena(cv: HTMLCanvasElement, eventi: EventiScena) {
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false }); }
  catch { return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scena = new THREE.Scene();
  scena.background = new THREE.Color(0x07080a);
  scena.fog = new THREE.Fog(0x07080a, 30, 90);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 300);
  scena.add(new THREE.HemisphereLight(0xf3e3c6, 0x1a1410, 1.1));
  const sole = new THREE.DirectionalLight(0xffd9a0, 1.4);
  sole.position.set(-8, 14, 6);
  scena.add(sole);

  // tavoliere: una lastra con lo sfondo sopra e la griglia (nebbia, raggio) in una trama a parte
  const tavoliere = new THREE.Group();
  scena.add(tavoliere);
  const [cBase, xBase] = tela(PX, PX);
  const [cGriglia, xGriglia] = tela(PX, PX);
  const tBase = new THREE.CanvasTexture(cBase); tBase.colorSpace = THREE.SRGBColorSpace; tBase.anisotropy = 4;
  const tGriglia = new THREE.CanvasTexture(cGriglia); tGriglia.colorSpace = THREE.SRGBColorSpace; tGriglia.anisotropy = 4;
  const piano = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: tBase, roughness: 0.95 }));
  piano.rotation.x = -Math.PI / 2;
  const velo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tGriglia, transparent: true, depthWrite: false }));
  velo.rotation.x = -Math.PI / 2; velo.position.y = 0.005;
  const lastra = new THREE.Mesh(new THREE.BoxGeometry(1, 0.4, 1), new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 0.8 }));
  lastra.position.y = -0.201;
  tavoliere.add(lastra, piano, velo);

  const geoBase = new THREE.CylinderGeometry(0.4, 0.43, 0.08, 32);
  const geoAnello = new THREE.RingGeometry(0.46, 0.54, 40);
  const geoOmbra = new THREE.CircleGeometry(0.5, 24);
  const [cOmbra, xOmbra] = tela(64, 64);
  const go = xOmbra.createRadialGradient(32, 32, 4, 32, 32, 32); go.addColorStop(0, "rgba(0,0,0,.6)"); go.addColorStop(1, "rgba(0,0,0,0)");
  xOmbra.fillStyle = go; xOmbra.fillRect(0, 0, 64, 64);
  const matOmbra = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cOmbra), transparent: true, depthWrite: false });
  const pezzi = new Map<string, Pezzo>();

  // il righello: una linea tra due caselle, con la distanza scritta a metà
  const lineaRighello = new THREE.Mesh(new THREE.BoxGeometry(1, 0.02, 0.09), new THREE.MeshBasicMaterial({ color: 0xf0b45a, depthTest: false, transparent: true, opacity: 0.9 }));
  lineaRighello.renderOrder = 9;
  const capiRighello = [0, 1].map(() => { const m = new THREE.Mesh(geoAnello, new THREE.MeshBasicMaterial({ color: 0xf0b45a, depthTest: false, transparent: true, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.renderOrder = 9; return m; });
  const gruppoRighello = new THREE.Group();
  gruppoRighello.add(lineaRighello, ...capiRighello);
  gruppoRighello.visible = false;
  tavoliere.add(gruppoRighello);
  let scrittaRighello: THREE.Sprite | null = null;
  let misura: { da: Casella; a: Casella } | null = null;
  function disegnaRighello() {
    if (!misura || !dati) { gruppoRighello.visible = false; return; }
    const a = cella(misura.da.x, misura.da.y).setY(0.06), b = cella(misura.a.x, misura.a.y).setY(0.06);
    lineaRighello.position.copy(a.clone().lerp(b, 0.5));
    lineaRighello.scale.x = Math.max(0.001, a.distanceTo(b));
    lineaRighello.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    capiRighello[0].position.copy(a); capiRighello[1].position.copy(b);
    const n = distanza(misura.da, misura.a);
    const m = n * dati.scontro.metri_casella;
    if (scrittaRighello) gruppoRighello.remove(scrittaRighello);
    scrittaRighello = etichetta(`${n} ${n === 1 ? "casella" : "caselle"} · ${m.toLocaleString("it-IT")} m`);
    scrittaRighello.scale.set(4.4, 0.82, 1);
    scrittaRighello.position.copy(a.clone().lerp(b, 0.5)).setY(1.3);
    gruppoRighello.add(scrittaRighello);
    gruppoRighello.visible = true;
  }
  const trame = new Map<string, Promise<{ t: THREE.Texture; aspetto: number; alto: number }>>();

  let dati: DatiScena | null = null;
  let colonne = 1, righe = 1;
  let sfondoAttuale: string | null | undefined;
  let immagineSfondo: HTMLImageElement | null = null;

  // camera in orbita intorno al centro del tavoliere
  const vista = { azimut: Math.PI * 0.15, alzo: 0.95, dist: 22 };
  const meta = { ...vista };
  const centro = new THREE.Vector3();
  const metaCentro = new THREE.Vector3();
  // un elemento HTML (il menu della pedina) che segue una pedina sullo schermo
  let seguito: { id: string; el: HTMLElement } | null = null;
  const limiti = () => ({ min: 4, max: Math.max(colonne, righe) * 1.8 + 6 });

  const cella = (x: number, y: number) => new THREE.Vector3(x + 0.5 - colonne / 2, 0, y + 0.5 - righe / 2);

  function disegnaBase() {
    cBase.width = colonne * PX; cBase.height = righe * PX;
    if (immagineSfondo) xBase.drawImage(immagineSfondo, 0, 0, cBase.width, cBase.height);
    else disegnaTerreno(xBase, dati?.scontro.stile ?? "pietra", dati?.scontro.semi ?? 0, colonne, righe);
    tBase.needsUpdate = true;
  }

  function disegnaGriglia() {
    if (!dati) return;
    const d = dati;
    cGriglia.width = colonne * PX; cGriglia.height = righe * PX;
    xGriglia.clearRect(0, 0, cGriglia.width, cGriglia.height);
    for (const r of d.raggio) { xGriglia.fillStyle = "rgba(240,180,90,.2)"; xGriglia.fillRect(r.x * PX, r.y * PX, PX, PX); }
    const coperte = new Set(d.scontro.coperte);
    for (const k of coperte) {
      const [x, y] = k.split("_").map(Number);
      if (d.master) {
        xGriglia.fillStyle = "rgba(7,8,10,.55)"; xGriglia.fillRect(x * PX, y * PX, PX, PX);
        xGriglia.strokeStyle = "rgba(164,160,154,.35)"; xGriglia.lineWidth = 2;
        xGriglia.beginPath(); xGriglia.moveTo(x * PX, y * PX + PX); xGriglia.lineTo(x * PX + PX, y * PX); xGriglia.stroke();
      } else {
        xGriglia.fillStyle = "#07080a"; xGriglia.fillRect(x * PX - 1, y * PX - 1, PX + 2, PX + 2);
      }
    }
    xGriglia.strokeStyle = "rgba(236,230,218,.22)"; xGriglia.lineWidth = 1.5;
    xGriglia.beginPath();
    for (let x = 0; x <= colonne; x++) { xGriglia.moveTo(x * PX, 0); xGriglia.lineTo(x * PX, righe * PX); }
    for (let y = 0; y <= righe; y++) { xGriglia.moveTo(0, y * PX); xGriglia.lineTo(colonne * PX, y * PX); }
    xGriglia.stroke();
    tGriglia.needsUpdate = true;
  }

  function trama(p: Pedina, url: string | undefined) {
    const k = url ?? `${p.tipo}|${p.nome}|${p.colore}`;
    if (!trame.has(k)) trame.set(k, new Promise((fatto) => {
      if (url) {
        new THREE.TextureLoader().load(url, (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          const img = t.image as HTMLImageElement;
          fatto({ t, aspetto: img.width / img.height, alto: p.tipo === "oggetto" ? 1.4 : 1.7 });
        }, undefined, () => { trame.delete(k); fatto(trama(p, undefined)); });
        return;
      }
      const s = p.tipo === "oggetto" ? sagomaOggetto(p.nome) : { c: sagomaFigura(p.nome, p.colore), alto: 1.7 };
      const t = new THREE.CanvasTexture(s.c);
      t.colorSpace = THREE.SRGBColorSpace;
      fatto({ t, aspetto: s.c.width / s.c.height, alto: s.alto });
    }));
    return trame.get(k)!;
  }

  function pezzo(p: Pedina): Pezzo {
    let z = pezzi.get(p.id);
    if (!z) {
      const gruppo = new THREE.Group();
      const ombra = new THREE.Mesh(geoOmbra, matOmbra);
      ombra.rotation.x = -Math.PI / 2; ombra.position.y = 0.01; ombra.scale.setScalar(1.3);
      const base = new THREE.Mesh(geoBase, new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.2 }));
      base.position.y = 0.04;
      const anello = new THREE.Mesh(geoAnello, new THREE.MeshBasicMaterial({ color: 0xf0b45a, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      anello.rotation.x = -Math.PI / 2; anello.position.y = 0.02;
      const figura = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ transparent: true, alphaTest: 0.08, side: THREE.DoubleSide, roughness: 0.9 }));
      const nome = etichetta(p.nome);
      // la sagoma ruota intorno ai suoi piedi: si gira verso chi guarda e, vista dall'alto, si inclina all'indietro
      const perno = new THREE.Group();
      perno.rotation.order = "YXZ";
      perno.add(figura);
      gruppo.add(ombra, base, anello, perno, nome);
      gruppo.position.copy(cella(p.x, p.y));
      tavoliere.add(gruppo);
      z = { gruppo, perno, figura, base, anello, nome, chiave: "", meta: gruppo.position.clone(), alto: 1.7, solido: null };
      figura.userData.pedina = p.id; base.userData.pedina = p.id;
      pezzi.set(p.id, z);
    }
    return z;
  }

  function aggiornaPezzi() {
    if (!dati) return;
    const d = dati;
    const visti = new Set<string>();
    const palizzate = new Set(d.pedine.filter((p) => /palizz|stecc|recint/i.test(p.nome)).map((p) => `${p.x}_${p.y}`));
    for (const p of d.pedine) {
      visti.add(p.id);
      const z = pezzo(p);
      const url = p.miniatura_id ? d.miniature.get(p.miniatura_id) : undefined;
      const chiave = `${url ?? ""}|${p.tipo}|${p.nome}|${p.colore}|${p.taglia}`;
      if (z.chiave !== chiave) {
        z.chiave = chiave;
        (z.base.material as THREE.MeshStandardMaterial).color.set(p.colore);
        z.base.visible = p.tipo !== "oggetto";
        if (z.solido) { z.gruppo.remove(z.solido); z.solido.geometry.dispose(); z.solido = null; }
        const forma = p.tipo === "oggetto" && !url ? formaSolida(p.nome) : null;
        z.perno.visible = !forma;
        if (forma) {
          z.solido = solido(forma, p.x * 31 + p.y * 17);
          z.solido.userData.pedina = p.id;
          z.gruppo.add(z.solido);
          z.nome.position.y = 2;
        }
        void trama(p, url).then(({ t, aspetto, alto }) => {
          if (z.chiave !== chiave) return;
          const m = z.figura.material as THREE.MeshStandardMaterial;
          m.map = t; m.needsUpdate = true;
          z.alto = alto * (p.tipo === "oggetto" ? 1 : 0.85 + 0.15 * p.taglia);
          z.figura.scale.set(z.alto * aspetto, z.alto, 1);
          z.figura.position.y = z.alto / 2;
          z.perno.position.y = p.tipo === "oggetto" ? 0 : 0.08;
          z.nome.position.y = z.alto + 0.35;
        });
        const vecchio = z.nome; z.nome = etichetta(p.nome); z.nome.position.y = vecchio.position.y; z.gruppo.remove(vecchio); z.gruppo.add(z.nome);
      }
      const k = p.taglia;
      z.gruppo.scale.setScalar(p.tipo === "oggetto" ? 1 : k);
      if (z.solido && /palizz|stecc|recint/i.test(p.nome)) {
        // la palizzata segue i vicini: verticale se ne ha sopra o sotto e non ai lati
        const c = (x: number, y: number) => palizzate.has(`${x}_${y}`);
        z.solido.rotation.y = !c(p.x - 1, p.y) && !c(p.x + 1, p.y) && (c(p.x, p.y - 1) || c(p.x, p.y + 1)) ? Math.PI / 2 : 0;
      }
      const mt = z.solido?.material as THREE.MeshStandardMaterial | undefined;
      if (mt) { mt.transparent = d.master && d.pedine.some((x) => !x.visibile && x.tipo === "oggetto"); }
      z.meta.copy(cella(p.x, p.y)).add(new THREE.Vector3((k - 1) / 2, 0, (k - 1) / 2));
      if (trascina?.id !== p.id && z.gruppo.position.distanceTo(z.meta) > 6) z.gruppo.position.copy(z.meta);
      const turno = d.scontro.turno === p.id;
      const scelta = d.selezionata === p.id;
      z.anello.visible = turno || scelta;
      (z.anello.material as THREE.MeshBasicMaterial).color.set(scelta ? 0xf0b45a : 0xc0444a);
      const m = z.figura.material as THREE.MeshStandardMaterial;
      m.opacity = p.visibile ? 1 : 0.45;
      const mb = z.base.material as THREE.MeshStandardMaterial;
      mb.transparent = !p.visibile; mb.opacity = p.visibile ? 1 : 0.45;
      // il nome della pedina scelta lo mostra già il suo menu
      z.nome.visible = p.tipo !== "oggetto" && !scelta;
      const kk = p.tipo === "oggetto" ? 1 : p.taglia;
      z.nome.scale.set(2.4 / kk, 0.45 / kk, 1);
    }
    for (const [id, z] of pezzi) if (!visti.has(id)) { tavoliere.remove(z.gruppo); pezzi.delete(id); }
  }

  function aggiorna(nuovi: DatiScena) {
    const nuovaMisura = !dati || nuovi.scontro.colonne !== colonne || nuovi.scontro.righe !== righe;
    const cambiaGriglia = nuovaMisura || nuovi.scontro.stile !== dati?.scontro.stile || nuovi.scontro.semi !== dati?.scontro.semi;
    dati = nuovi;
    colonne = nuovi.scontro.colonne; righe = nuovi.scontro.righe;
    if (cambiaGriglia) {
      piano.scale.set(colonne, righe, 1); velo.scale.set(colonne, righe, 1); lastra.scale.set(colonne + 0.6, 1, righe + 0.6);
      if (nuovaMisura) { meta.dist = vista.dist = Math.max(colonne, righe) * 1.05 + 4; metaCentro.set(0, 0, 0); }
      disegnaBase();
    }
    if (nuovi.sfondo !== sfondoAttuale) {
      sfondoAttuale = nuovi.sfondo;
      immagineSfondo = null;
      if (nuovi.sfondo) {
        const img = new Image();
        img.onload = () => { if (sfondoAttuale === nuovi.sfondo) { immagineSfondo = img; disegnaBase(); } };
        img.src = nuovi.sfondo;
      }
      disegnaBase();
    } else if (cambiaGriglia) disegnaBase();
    disegnaGriglia();
    aggiornaPezzi();
    if (!nuovi.righello && misura) { misura = null; }
    disegnaRighello();
  }

  // ------------------------------------------------------------------ puntatore: prendere pedine, pennello, ruotare
  const ray = new THREE.Raycaster();
  const puntatore = new THREE.Vector2();
  const pianoTerra = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const tocchi = new Map<number, { x: number; y: number }>();
  let trascina: { id: string; da: Casella; a: Casella } | null = null;
  let gesto: { x: number; y: number; mosso: boolean; pennello: boolean; ultima: string; misura?: boolean } | null = null;
  let pizzico = 0;

  function raggio(e: MouseEvent) {
    const r = cv.getBoundingClientRect();
    puntatore.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(puntatore, camera);
  }
  function casellaSotto(e: MouseEvent): Casella | null {
    raggio(e);
    const p = new THREE.Vector3();
    if (!ray.ray.intersectPlane(pianoTerra, p)) return null;
    const x = Math.floor(p.x + colonne / 2), y = Math.floor(p.z + righe / 2);
    return x >= 0 && y >= 0 && x < colonne && y < righe ? { x, y } : null;
  }
  function pedinaSotto(e: MouseEvent): string | null {
    raggio(e);
    const bersagli = [...pezzi.values()].flatMap((z) => (z.solido ? [z.solido] : [z.figura, z.base]));
    // sulla figura si scartano i bordi, quasi sempre trasparenti
    const hit = ray.intersectObjects(bersagli, false).find((h) => !h.uv || (h.object as THREE.Mesh).geometry === geoBase || h.object.userData.pedina && !(h.object as THREE.Mesh).geometry.type.startsWith("Plane") || (h.uv.x > 0.12 && h.uv.x < 0.88 && h.uv.y < 0.95));
    return (hit?.object.userData.pedina as string | undefined) ?? null;
  }

  const giu = (e: PointerEvent) => {
    cv.setPointerCapture(e.pointerId);
    tocchi.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (tocchi.size === 2) { trascina = null; gesto = null; const [a, b] = [...tocchi.values()]; pizzico = Math.hypot(a.x - b.x, a.y - b.y); return; }
    if (dati?.righello && e.button === 0) {
      const c = casellaSotto(e);
      gesto = { x: e.clientX, y: e.clientY, mosso: false, pennello: false, ultima: "", misura: true };
      if (c) { misura = { da: c, a: c }; disegnaRighello(); }
      return;
    }
    const id = e.button === 0 ? pedinaSotto(e) : null;
    const p = id ? dati?.pedine.find((x) => x.id === id) : undefined;
    if (p && eventi.puoiMuovere(p.id)) trascina = { id: p.id, da: { x: p.x, y: p.y }, a: { x: p.x, y: p.y } };
    else if (p) { eventi.pedina(p.id); return; }
    gesto = { x: e.clientX, y: e.clientY, mosso: false, pennello: !!dati?.pennello && e.button === 0 && !p, ultima: "" };
    if (gesto.pennello) { const c = casellaSotto(e); if (c) { gesto.ultima = `${c.x}_${c.y}`; eventi.casella(c, true); } }
  };
  let ultimoPassaggio = 0;
  const muovi = (e: PointerEvent) => {
    if (!tocchi.has(e.pointerId)) {
      // al passaggio: la manina sulle pedine che si possono prendere
      const ora = performance.now();
      if (e.pointerType === "mouse" && ora - ultimoPassaggio > 60 && !dati?.righello && !dati?.pennello) {
        ultimoPassaggio = ora;
        const id = pedinaSotto(e);
        cv.style.cursor = id ? (eventi.puoiMuovere(id) ? "grab" : "pointer") : "";
      }
      return;
    }
    const prima = tocchi.get(e.pointerId)!;
    tocchi.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (tocchi.size === 2) {
      const [a, b] = [...tocchi.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pizzico) { const l = limiti(); meta.dist = Math.max(l.min, Math.min(l.max, meta.dist * (pizzico / d))); }
      pizzico = d;
      meta.azimut -= (e.clientX - prima.x) * 0.004;
      return;
    }
    if (!gesto) return;
    if (Math.hypot(e.clientX - gesto.x, e.clientY - gesto.y) > 5) gesto.mosso = true;
    if (gesto.misura) {
      const c = casellaSotto(e);
      if (c && misura && (c.x !== misura.a.x || c.y !== misura.a.y)) { misura.a = c; disegnaRighello(); }
      return;
    }
    if (trascina) {
      const c = casellaSotto(e);
      if (c) { trascina.a = c; const z = pezzi.get(trascina.id); if (z) z.meta.copy(cella(c.x, c.y)); }
      return;
    }
    if (gesto.pennello) {
      const c = casellaSotto(e);
      if (c && `${c.x}_${c.y}` !== gesto.ultima) { gesto.ultima = `${c.x}_${c.y}`; eventi.casella(c, true); }
      return;
    }
    meta.azimut -= (e.clientX - prima.x) * 0.006;
    meta.alzo = Math.max(0.42, Math.min(1.45, meta.alzo + (e.clientY - prima.y) * 0.004));
  };
  const su = (e: PointerEvent) => {
    tocchi.delete(e.pointerId);
    if (tocchi.size < 2) pizzico = 0;
    const g = gesto; gesto = null;
    if (trascina) {
      const t = trascina; trascina = null;
      if (!g?.mosso || (t.a.x === t.da.x && t.a.y === t.da.y)) { eventi.pedina(t.id); return; }
      if (!eventi.sposta(t.id, t.a)) { const z = pezzi.get(t.id); if (z) z.meta.copy(cella(t.da.x, t.da.y)); }
      return;
    }
    if (g?.misura) return;
    if (g && !g.mosso && !g.pennello) { const c = casellaSotto(e); if (c) eventi.casella(c, false); }
  };
  const rotella = (e: WheelEvent) => {
    e.preventDefault();
    const l = limiti();
    meta.dist = Math.max(l.min, Math.min(l.max, meta.dist * (1 + Math.sign(e.deltaY) * 0.1)));
  };
  cv.addEventListener("pointerdown", giu);
  cv.addEventListener("pointermove", muovi);
  cv.addEventListener("pointerup", su);
  cv.addEventListener("pointercancel", su);
  cv.addEventListener("wheel", rotella, { passive: false });
  const menuContesto = (e: MouseEvent) => {
    e.preventDefault();
    const id = pedinaSotto(e);
    if (id && eventi.menu) eventi.menu(id);
  };
  const doppio = (e: MouseEvent) => {
    const id = pedinaSotto(e);
    const z = id ? pezzi.get(id) : undefined;
    if (z) { metaCentro.copy(z.meta); meta.dist = Math.min(meta.dist, 12); }
    else { const c = casellaSotto(e); if (c) metaCentro.copy(cella(c.x, c.y)); }
  };
  cv.addEventListener("contextmenu", menuContesto);
  cv.addEventListener("dblclick", doppio);

  // ------------------------------------------------------------------ disegno
  const ridimensiona = () => {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(ridimensiona);
  ro.observe(cv);
  ridimensiona();

  let vivo = true;
  let prima = performance.now();
  const ciclo = (ora: number) => {
    if (!vivo) return;
    const dt = Math.min(0.1, (ora - prima) / 1000); prima = ora;
    const k = fermo() ? 1 : 1 - Math.exp(-dt * 8);
    vista.azimut += (meta.azimut - vista.azimut) * k;
    vista.alzo += (meta.alzo - vista.alzo) * k;
    vista.dist += (meta.dist - vista.dist) * k;
    centro.lerp(metaCentro, k);
    camera.position.set(
      centro.x + vista.dist * Math.cos(vista.alzo) * Math.sin(vista.azimut),
      centro.y + vista.dist * Math.sin(vista.alzo),
      centro.z + vista.dist * Math.cos(vista.alzo) * Math.cos(vista.azimut),
    );
    camera.lookAt(centro);
    const inclina = Math.max(0, vista.alzo - 0.55) * 0.75;
    for (const z of pezzi.values()) {
      z.gruppo.position.lerp(z.meta, fermo() ? 1 : 1 - Math.exp(-dt * 12));
      // la sagoma resta dritta e si gira verso chi guarda
      const w = z.gruppo.getWorldPosition(new THREE.Vector3());
      z.perno.rotation.y = Math.atan2(camera.position.x - w.x, camera.position.z - w.z);
      z.perno.rotation.x = -inclina;
      if (z.anello.visible) (z.anello.material as THREE.MeshBasicMaterial).opacity = 0.65 + 0.35 * Math.sin(ora / 300);
    }
    if (seguito) {
      const z = pezzi.get(seguito.id);
      if (z) {
        const p = z.gruppo.getWorldPosition(new THREE.Vector3());
        p.y += (z.solido ? 1.6 : z.alto * z.gruppo.scale.y) + 0.25;
        p.project(camera);
        const davanti = p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1;
        seguito.el.style.transform = `translate(${((p.x + 1) / 2) * cv.clientWidth}px, ${((1 - p.y) / 2) * cv.clientHeight}px) translate(-50%, -100%)`;
        seguito.el.style.visibility = davanti ? "visible" : "hidden";
      } else seguito.el.style.visibility = "hidden";
    }
    renderer.render(scena, camera);
    requestAnimationFrame(ciclo);
  };
  requestAnimationFrame(ciclo);

  return {
    aggiorna,
    /** Ruota la vista di un quarto di giro (+1 o −1). */
    ruota(verso: number) { meta.azimut = Math.round(meta.azimut / (Math.PI / 2)) * (Math.PI / 2) + verso * (Math.PI / 2); },
    /** Vista dall'alto, come una mappa. */
    dallAlto() { meta.alzo = 1.45; meta.azimut = Math.round(meta.azimut / (Math.PI / 2)) * (Math.PI / 2); },
    /** Passa dalla vista dall'alto a quella inclinata e viceversa. */
    alternaAlto() { if (meta.alzo > 1.2) meta.alzo = 0.95; else { meta.alzo = 1.45; meta.azimut = Math.round(meta.azimut / (Math.PI / 2)) * (Math.PI / 2); } },
    /** Vista inclinata di partenza. */
    inclinata() { meta.alzo = 0.95; },
    /** Porta la vista su una pedina (o al centro del tavoliere). */
    centra(id?: string | null) {
      const z = id ? pezzi.get(id) : undefined;
      if (z) { metaCentro.copy(z.meta); meta.dist = Math.min(meta.dist, 14); }
      else { metaCentro.set(0, 0, 0); meta.dist = Math.max(colonne, righe) * 1.05 + 4; meta.alzo = 0.95; }
    },
    /** Fa seguire a un elemento HTML la pedina scelta. */
    segui(id: string | null, el: HTMLElement | null) { seguito = id && el ? { id, el } : null; if (!seguito && el) el.style.visibility = "hidden"; },
    avvicina(verso: number) { const l = limiti(); meta.dist = Math.max(l.min, Math.min(l.max, meta.dist * (1 - verso * 0.15))); },
    smonta() {
      vivo = false;
      ro.disconnect();
      cv.removeEventListener("pointerdown", giu);
      cv.removeEventListener("pointermove", muovi);
      cv.removeEventListener("pointerup", su);
      cv.removeEventListener("pointercancel", su);
      cv.removeEventListener("wheel", rotella);
      cv.removeEventListener("contextmenu", menuContesto);
      cv.removeEventListener("dblclick", doppio);
      renderer.dispose();
    },
  };
}

export type Scena = NonNullable<ReturnType<typeof creaScena>>;
