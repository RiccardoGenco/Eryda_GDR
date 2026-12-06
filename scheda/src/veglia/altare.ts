// L'altare della Veglia: una scena three.js dietro la scheda. Le candele leggono i valori del personaggio:
// la candela della vita si accorcia con i punti vita, dieci candele per la Determinazione, uno strato di cera e
// un arcano sull'altare per ogni livello. Funziona da solo: riceve i numeri con applica() e avvisa con gli eventi.
import * as THREE from "three";
import { ILLUSTRAZIONI, ROMANI, dorsoArcano, voltoArcano } from "./arcani";

export interface StatoAltare {
  pv: number;
  pvMax: number;
  morte: number;
  impegnate: number;
  caselle: number;
  utilizzabili: number;
  livello: number;
}

export const pocoMoto = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function creaAltare(cv: HTMLCanvasElement, etichette: HTMLElement, eventi: { casella: (i: number) => void; arcano: () => void }) {
const fermo = pocoMoto();
// ------------------------------------------------------------------ scena
let renderer: THREE.WebGLRenderer | null = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: "high-performance" });
} catch {
  document.body.classList.add("senza-3d");
}

const scena = new THREE.Scene();
scena.background = new THREE.Color(0x07080a);
scena.fog = new THREE.FogExp2(0x07080a, 0.05);
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
const guardo = new THREE.Vector3(0, 1.35, 0);

// ambiente: un filo di luce fredda dalla finestra, il resto lo fanno le candele
scena.add(new THREE.HemisphereLight(0x46526e, 0x120c08, 0.6));
const luna = new THREE.DirectionalLight(0x6f86b8, 0.6);
luna.position.set(-6, 8, 3);
scena.add(luna);
const riempi = new THREE.PointLight(0xffb070, 5, 14, 1.4);
riempi.position.set(0.6, 2.4, 4.2);
scena.add(riempi);

// pavimento e muro di pietra
const pietra = new THREE.MeshStandardMaterial({ color: 0x5a5048, roughness: 0.92 });
const pavimento = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x15120f, roughness: 1 }));
pavimento.rotation.x = -Math.PI / 2;
scena.add(pavimento);
const muro = new THREE.Mesh(new THREE.PlaneGeometry(30, 14), new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 1 }));
muro.position.set(0, 6, -3.2);
scena.add(muro);
// archi ciechi sul muro
for (const x of [-3.6, 0, 3.6]) {
  const arco = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.07, 8, 40, Math.PI), pietra);
  arco.position.set(x, 3.4, -3.15);
  scena.add(arco);
  for (const dx of [-1.2, 1.2]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.4, 10), pietra);
    col.position.set(x + dx, 1.7, -3.15);
    scena.add(col);
  }
}

// l'altare
const altare = new THREE.Group();
const piano = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.18, 2.4), new THREE.MeshStandardMaterial({ color: 0x3a332c, roughness: 0.8 }));
piano.position.y = 1.0;
const corpo = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.0, 2.1), pietra);
corpo.position.y = 0.5;
const drappo = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 2.44), new THREE.MeshStandardMaterial({ color: 0x5c0f12, roughness: 0.85 }));
drappo.position.y = 0.66;
altare.add(corpo, piano, drappo);
scena.add(altare);
const TOP = 1.09;

// ------------------------------------------------------------------ fiamme (shader)
const vertFiamma = `
varying vec2 vUv;
void main() {
  vUv = uv;
  // la fiamma guarda sempre la camera (billboard), ma resta dritta
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec2 scala = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
  mv.xy += position.xy * scala;
  gl_Position = projectionMatrix * mv;
}`;
const fragFiamma = `
uniform float uT; uniform float uVigore; uniform float uVento; uniform float uSeme; uniform float uFredda; uniform float uAccesa;
varying vec2 vUv;
float hash(float n) { return fract(sin(n) * 43758.5453); }
float rumore(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
  float a = hash(i.x + i.y*57.0), b = hash(i.x+1.0 + i.y*57.0), c = hash(i.x + (i.y+1.0)*57.0), d = hash(i.x+1.0 + (i.y+1.0)*57.0);
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
void main() {
  vec2 p = vUv * 2.0 - 1.0;  // -1..1
  float y = (p.y + 1.0) * 0.5; // 0 in basso, 1 in alto
  float nervo = 0.15 + (1.0 - uVigore) * 0.6;
  float n = rumore(vec2(p.x * 3.0 + uSeme, y * 4.0 - uT * 6.0));
  p.x -= (uVento * 0.55 + (n - 0.5) * nervo * 0.5) * y * y;
  float alt = 0.55 + 0.45 * uVigore;
  float w = 0.36 * sqrt(max(0.0, 1.0 - y / alt)) * smoothstep(0.0, 0.22, y + 0.05);
  float d = abs(p.x) / max(w, 0.001);
  float corpo = (1.0 - smoothstep(0.55, 1.0, d)) * step(y, alt);
  float nucleo = (1.0 - smoothstep(0.0, 0.6, d)) * (1.0 - smoothstep(0.1, alt * 0.75, y));
  float alone = exp(-dot(p * vec2(1.6, 1.1), p * vec2(1.6, 1.1)) * 3.0) * 0.35;
  vec3 calda = mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.78, 0.4), 1.0 - y / alt);
  vec3 fredda = mix(vec3(0.3, 0.45, 1.0), vec3(0.8, 0.9, 1.0), 1.0 - y / alt);
  vec3 col = mix(calda, fredda, uFredda);
  vec3 base = mix(vec3(0.2, 0.3, 1.0), vec3(0.4, 0.6, 1.0), uFredda) * (1.0 - smoothstep(0.0, 0.18, y)) * 0.8;
  vec3 c = col * corpo + vec3(1.0, 0.97, 0.88) * nucleo + base * corpo + col * alone;
  float a = clamp(corpo + nucleo + alone, 0.0, 1.0) * uAccesa;
  gl_FragColor = vec4(c * a, a);
}`;
const geoPiano = new THREE.PlaneGeometry(1, 1);
function nuovaFiamma(seme: number) {
  const m = new THREE.ShaderMaterial({
    vertexShader: vertFiamma, fragmentShader: fragFiamma, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uVigore: { value: 1 }, uVento: { value: 0 }, uSeme: { value: seme * 7.3 }, uFredda: { value: 0 }, uAccesa: { value: 1 } },
  });
  return new THREE.Mesh(geoPiano, m);
}

// ------------------------------------------------------------------ candele
interface Candela { gruppo: THREE.Group; cera: THREE.Mesh; colature: THREE.Mesh[]; fiamma: THREE.Mesh; luce: THREE.PointLight; h: number; r: number; seme: number; acc: number; hAnim: number }
const ceraAvorio = () => new THREE.MeshStandardMaterial({ color: 0xf1e6cc, roughness: 0.55, emissive: 0xff9a40, emissiveIntensity: 0.0 });
function nuovaCandela(r: number, h: number, seme: number): Candela {
  const gruppo = new THREE.Group();
  const mat = ceraAvorio();
  const geo = new THREE.CylinderGeometry(r * 0.97, r, 1, 28, 1);
  geo.translate(0, 0.5, 0);
  const cera = new THREE.Mesh(geo, mat);
  gruppo.add(cera);
  const colature: THREE.Mesh[] = [];
  for (let k = 0; k < 3; k++) {
    const g = new THREE.CapsuleGeometry(r * 0.16, 0.12 + ((seme * 7 + k * 5) % 10) / 40, 4, 8);
    const c = new THREE.Mesh(g, mat);
    const ang = seme * 1.7 + k * 2.1;
    c.position.set(Math.cos(ang) * r * 0.95, 0, Math.sin(ang) * r * 0.95);
    gruppo.add(c);
    colature.push(c);
  }
  const stoppino = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 6), new THREE.MeshBasicMaterial({ color: 0x150d08 }));
  stoppino.name = "stoppino";
  gruppo.add(stoppino);
  const fiamma = nuovaFiamma(seme);
  gruppo.add(fiamma);
  const luce = new THREE.PointLight(0xffa14a, 2, 9, 1.6);
  gruppo.add(luce);
  return { gruppo, cera, colature, fiamma, luce, h, r, seme, acc: 1, hAnim: h };
}

const candele: Candela[] = [];
for (let i = 0; i < 10; i++) {
  const t = i / 9;
  const ang = (t - 0.5) * Math.PI * 0.85;
  const c = nuovaCandela(0.075 + ((i * 37) % 5) / 160, 0.45 + ((i * 53) % 7) / 16, i);
  c.gruppo.position.set(Math.sin(ang) * 2.35, TOP, -Math.cos(ang) * 0.75 + 0.15);
  c.cera.userData.casella = i;
  scena.add(c.gruppo);
  candele.push(c);
}
const vita = nuovaCandela(0.16, 1.5, 11);
vita.gruppo.position.set(0, TOP, 0.55);
vita.luce.intensity = 2;
vita.luce.distance = 14;
scena.add(vita.gruppo);
// il candeliere d'ottone della candela della vita
const ottone = new THREE.MeshStandardMaterial({ color: 0xb08a3e, metalness: 0.9, roughness: 0.35 });
const piattino = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.05, 40), ottone);
const bordo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.025, 10, 40), ottone);
bordo.rotation.x = Math.PI / 2;
const fusto = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.28, 20), ottone);
fusto.position.y = 0.14;
const coppa = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.08, 0.06, 30), ottone);
coppa.position.y = 0.3;
const candeliere = new THREE.Group();
candeliere.add(piattino, bordo, fusto, coppa);
candeliere.position.copy(vita.gruppo.position);
scena.add(candeliere);
vita.gruppo.position.y = TOP + 0.33;

// ------------------------------------------------------------------ cera degli arcani: uno strato per livello
const strati = new THREE.Group();
scena.add(strati);
const TINTE = [0xe2d2b0, 0xf0e6ce, 0xcdb68c, 0xe8dabc, 0xd6c096, 0x9e2820, 0xf4ecd6, 0xbe9660];
const SPESS = 0.035;
function strato(l: number) {
  const geo = new THREE.CylinderGeometry(1, 1.03, SPESS, 64, 1);
  const pos = geo.attributes.position;
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), z = pos.getZ(k);
    const a = Math.atan2(z, x);
    const f = 1 + Math.sin(a * 5 + l * 1.3) * 0.04 + Math.sin(a * 11 + l) * 0.025;
    pos.setX(k, x * f);
    pos.setZ(k, z * f);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: TINTE[l % TINTE.length], roughness: 0.6 }));
  const larg = 2.75 - l * 0.035;
  m.scale.set(larg, 1, 0.95 - l * 0.012);
  m.position.set(0, TOP + SPESS * (l + 0.5), -0.15);
  return m;
}
let livAnim = 0;

// ------------------------------------------------------------------ arcani sull'altare: uno per livello
const arcani = new THREE.Group();
scena.add(arcani);
const geoCarta = new THREE.PlaneGeometry(0.3, 0.52);
const dorso = new THREE.CanvasTexture(dorsoArcano());
dorso.colorSpace = THREE.SRGBColorSpace;
let arcanoSopra: number | null = null;
function carta3d(n: number) {
  const volto = new THREE.CanvasTexture(voltoArcano(n));
  volto.colorSpace = THREE.SRGBColorSpace;
  if (ILLUSTRAZIONI[n]) new THREE.TextureLoader().load(ILLUSTRAZIONI[n], (t) => { t.colorSpace = THREE.SRGBColorSpace; (davanti.material as THREE.MeshStandardMaterial).map = t; (davanti.material as THREE.MeshStandardMaterial).needsUpdate = true; });
  const davanti = new THREE.Mesh(geoCarta, new THREE.MeshStandardMaterial({ map: volto, roughness: 0.5, metalness: 0.1 }));
  const dietro = new THREE.Mesh(geoCarta, new THREE.MeshStandardMaterial({ map: dorso, roughness: 0.6 }));
  dietro.rotation.y = Math.PI;
  const g = new THREE.Group();
  g.add(davanti, dietro);
  davanti.userData.arcano = n;
  g.userData = { n, alza: 0 };
  return g;
}
function posaArcani(livello: number) {
  while (arcani.children.length < livello) arcani.add(carta3d(arcani.children.length + 1));
  while (arcani.children.length > livello) arcani.remove(arcani.children[arcani.children.length - 1]);
  const n = arcani.children.length;
  arcani.children.forEach((c, i) => {
    // in fila dietro le candele, appoggiate e leggermente inclinate, come su una mensola
    const t = n === 1 ? 0.5 : i / (n - 1);
    const larg = Math.min(5.2, Math.max(2.6, 0.32 * n));
    c.position.set((t - 0.5) * larg, 0, -1.02);
    c.scale.setScalar(1.3);
    c.rotation.set(-0.18, (0.5 - t) * 0.25, (0.5 - t) * 0.06);
    c.userData.base = c.position.clone();
  });
}

// ------------------------------------------------------------------ fumo
// Fumo dalle candele spente: particelle libere, ognuna con la sua velocità, che salgono sottili,
// si torcono nella turbolenza, si allargano e svaniscono. Il vento del mouse spinge solo quelle già in aria.
const N_FUMO = 420;
const fumoGeo = new THREE.BufferGeometry();
const fumoPos = new Float32Array(N_FUMO * 3);
const fumoVel = new Float32Array(N_FUMO * 3);
const fumoDim = new Float32Array(N_FUMO);
const fumoAlfa = new Float32Array(N_FUMO);
const fumoRot = new Float32Array(N_FUMO).map(() => Math.random() * 6.28);
const fumoGiro = new Float32Array(N_FUMO).map(() => (Math.random() - 0.5) * 1.2);
const fumoEta = new Float32Array(N_FUMO).fill(1);
const fumoDurata = new Float32Array(N_FUMO).fill(1);
const fumoSeme = new Float32Array(N_FUMO).map(() => Math.random() * 100);
const fumoDa = new Int8Array(N_FUMO).fill(-1);
let fumoProssimo = 0, fumoAccumulo = 0;
fumoGeo.setAttribute("position", new THREE.BufferAttribute(fumoPos, 3));
fumoGeo.setAttribute("aDim", new THREE.BufferAttribute(fumoDim, 1));
fumoGeo.setAttribute("aAlfa", new THREE.BufferAttribute(fumoAlfa, 1));
fumoGeo.setAttribute("aRot", new THREE.BufferAttribute(fumoRot, 1));
// tessitura: tanti sbuffi sfumati sovrapposti, così ogni particella è una nuvoletta irregolare e senza bordi
const sbuffo = (() => {
  const n = 128, c = document.createElement("canvas");
  c.width = c.height = n;
  const x = c.getContext("2d")!;
  let r = 7;
  const caso = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  for (let k = 0; k < 26; k++) {
    const a = caso() * 6.28, d = caso() * n * 0.2, cx = n / 2 + Math.cos(a) * d, cy = n / 2 + Math.sin(a) * d, rr = n * (0.12 + caso() * 0.2);
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, rr);
    g.addColorStop(0, `rgba(255,255,255,${0.10 + caso() * 0.12})`); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, n, n);
  }
  // bordo sempre trasparente
  x.globalCompositeOperation = "destination-in";
  const m = x.createRadialGradient(n / 2, n / 2, n * 0.2, n / 2, n / 2, n / 2);
  m.addColorStop(0, "rgba(0,0,0,1)"); m.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = m; x.fillRect(0, 0, n, n);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
const fumoMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { uMappa: { value: sbuffo }, uScala: { value: 400 }, uColore: { value: new THREE.Color(0xb9b2aa) } },
  vertexShader: `
    attribute float aDim; attribute float aAlfa; attribute float aRot;
    uniform float uScala; varying float vAlfa; varying float vRot;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = aDim * uScala / -mv.z;
      vAlfa = aAlfa; vRot = aRot;
    }`,
  fragmentShader: `
    uniform sampler2D uMappa; uniform vec3 uColore; varying float vAlfa; varying float vRot;
    void main() {
      vec2 p = gl_PointCoord - 0.5;
      float c = cos(vRot), s = sin(vRot);
      p = mat2(c, -s, s, c) * p + 0.5;
      float a = texture2D(uMappa, p).a * vAlfa;
      if (a < 0.002) discard;
      gl_FragColor = vec4(uColore, a);
    }`,
});
const fumo = new THREE.Points(fumoGeo, fumoMat);
fumo.frustumCulled = false;
scena.add(fumo);
// rumore liscio per la turbolenza (somma di seni sfasati: economico e senza scatti)
const turb = (x: number, y: number, t: number, s: number) =>
  Math.sin(y * 3.1 + t * 0.9 + s) * 0.6 + Math.sin(y * 7.3 - t * 1.7 + s * 2.1 + x * 4) * 0.3 + Math.sin(y * 13.7 + t * 2.3 + s * 0.7) * 0.12;

// ------------------------------------------------------------------ etichette HTML sopra la scena
etichette.innerHTML = `<div class="et" data-et="vita"></div><div class="et" data-et="cera"></div><div class="et" data-et="arcano" style="opacity:0"></div>`;
const et = (k: string) => etichette.querySelector(`[data-et=${k}]`) as HTMLElement;
const proietta = (v: THREE.Vector3, el: HTMLElement) => {
  const p = v.clone().project(camera);
  const r = cv.getBoundingClientRect();
  el.style.transform = `translate(${((p.x + 1) / 2) * r.width}px, ${((1 - p.y) / 2) * r.height + r.top + scrollY}px)`;
  if (el.dataset.et !== "arcano") el.style.opacity = p.z < 1 ? "" : "0";
};

// ------------------------------------------------------------------ stato → scena
function applica(s: StatoAltare) {
  const D = s;
  candele.forEach((c, i) => {
    const imp = i < D.impegnate, oltre = i >= D.utilizzabili;
    c.acc = imp ? 0 : 1;
    (c.fiamma.material as THREE.ShaderMaterial).uniforms.uFredda.value = oltre ? 1 : 0;
    const m = c.cera.material as THREE.MeshStandardMaterial;
    m.color.set(imp ? 0x8e1f18 : oltre ? 0x3a3733 : 0xf1e6cc);
    c.luce.color.set(oltre ? 0x7f9cff : 0xffa14a);
  });
  const pv = s.pv;
  const p = Math.max(0, Math.min(1, pv / Math.max(1, s.pvMax)));
  vita.h = 0.08 + 1.4 * p;
  vita.acc = pv <= s.morte ? 0 : pv <= 0 ? 0.25 : 1;
  (vita.fiamma.material as THREE.ShaderMaterial).uniforms.uVigore.value = Math.max(0.1, p);
  for (const c of candele) (c.fiamma.material as THREE.ShaderMaterial).uniforms.uVigore.value = Math.max(0.15, p);
  while (strati.children.length < s.livello) strati.add(strato(strati.children.length));
  while (strati.children.length > s.livello) strati.remove(strati.children[strati.children.length - 1]);
  posaArcani(s.livello);
  et("vita").innerHTML = `<b>${pv}</b> / ${s.pvMax}<span>${pv <= s.morte ? "spenta" : pv <= 0 ? "brace: svenuto" : "punti vita"}</span>`;
  et("cera").innerHTML = `<b>${s.livello}</b><span>${s.livello === 1 ? "arcano" : "arcani"} nella cera</span>`;
  if (fermo) requestAnimationFrame(() => disegna(0.5, 0));
}

// ------------------------------------------------------------------ mouse: sguardo, vento, clic
const puntatore = { x: 0, y: 0, vx: 0, sx: 0, sy: 0 };
const raggio = new THREE.Raycaster();
let sopra: number | null = null;
const suMuovi = (e: PointerEvent) => {
  const nx = (e.clientX / innerWidth) * 2 - 1;
  puntatore.vx = nx - puntatore.x;
  puntatore.x = nx;
  puntatore.y = (e.clientY / innerHeight) * 2 - 1;
  const r = cv.getBoundingClientRect();
  if (e.clientY > r.bottom || (e.target as HTMLElement).closest("button, a, input, select, textarea, .riquadro, .schede, .cruscotto")) { sopra = null; document.body.style.cursor = ""; return; }
  raggio.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  const colpi = raggio.intersectObjects([...candele.map((c) => c.cera), ...arcani.children.map((g) => g.children[0])]);
  const primo = colpi[0]?.object.userData;
  sopra = primo && primo.casella !== undefined ? (primo.casella as number) : null;
  arcanoSopra = primo && primo.arcano !== undefined ? (primo.arcano as number) : null;
  document.body.style.cursor = sopra !== null || arcanoSopra !== null ? "pointer" : "";
};
addEventListener("pointermove", suMuovi);
// i clic arrivano dalla scena o attraverso l'intestazione trasparente
const suClic = (e: MouseEvent) => {
  if ((e.target as HTMLElement).closest("button, a, input, select, textarea, .riquadro, .schede, .cruscotto")) return;
  if (arcanoSopra !== null) { eventi.arcano(); return; }
  if (sopra !== null) eventi.casella(sopra);
};
document.addEventListener("click", suClic);

// ------------------------------------------------------------------ ciclo
const orologio = new THREE.Clock();
function misura() {
  if (!renderer) return;
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(1.75, devicePixelRatio || 1));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < 700 ? 52 : 38;
  camera.updateProjectionMatrix();
}
const suResize = () => { misura(); if (fermo) disegna(0.5, 0); };
addEventListener("resize", suResize);

function disegna(t: number, dt: number) {
  if (!renderer) return;
  const k = fermo ? 1 : Math.min(1, dt * 4);
  // sguardo: la camera segue dolcemente il mouse; scorrendo si allontana
  puntatore.sx += (puntatore.x - puntatore.sx) * (fermo ? 0 : 0.04);
  puntatore.sy += (puntatore.y - puntatore.sy) * (fermo ? 0 : 0.04);
  const scorri = Math.min(1, scrollY / innerHeight);
  const lontano = innerWidth < 700 ? 11.5 : 6.4;
  camera.position.set(puntatore.sx * 1.4, 2.35 - puntatore.sy * 0.5 + scorri * 0.8, lontano + scorri * 1.5);
  camera.lookAt(guardo.x + puntatore.sx * 0.3, guardo.y - (innerWidth < 700 ? 1.3 : 0), guardo.z);
  const vento = fermo ? 0 : Math.max(-1, Math.min(1, puntatore.vx * 25));
  puntatore.vx *= 0.9;

  livAnim += (strati.children.length - livAnim) * (fermo ? 1 : 0.05);
  const quotaCera = TOP + SPESS * livAnim;
  strati.children.forEach((m, l) => { m.position.y = TOP + SPESS * (l + 0.5) - (l + 1 > livAnim ? (l + 1 - livAnim) * SPESS : 0); });

  candeliere.position.y = quotaCera;
  vita.gruppo.position.y = quotaCera + 0.33;
  document.documentElement.style.setProperty("--scorri", scorri.toFixed(3));
  const tutte = [...candele, vita];
  let luceTot = 0;
  tutte.forEach((c, i) => {
    const isVita = c === vita;
    c.hAnim += ((c.acc === 0 && !isVita ? c.h * 0.55 : c.h) - c.hAnim) * k;
    const h = c.hAnim;
    if (!isVita) c.gruppo.position.y = quotaCera;
    c.cera.scale.y = h;
    c.colature.forEach((col, j) => (col.position.y = h - 0.08 - j * 0.05 - (c.seme % 3) * 0.03));
    const st = c.gruppo.getObjectByName("stoppino")!;
    st.position.y = h + 0.02;
    const fl = c.fiamma.material as THREE.ShaderMaterial;
    const acc = fl.uniforms.uAccesa.value + (c.acc - fl.uniforms.uAccesa.value) * (fermo ? 1 : 0.12);
    fl.uniforms.uAccesa.value = acc;
    fl.uniforms.uT.value = fermo ? 0.5 + i : t;
    fl.uniforms.uVento.value = vento * (0.6 + (i % 3) * 0.2);
    const alt = isVita ? 0.42 : 0.26;
    c.fiamma.scale.set(alt * 0.55, alt, 1);
    c.fiamma.position.set(0, h + alt * 0.42, 0);
    const trem = fermo ? 1 : 0.85 + Math.sin(t * 9 + i * 3) * 0.08 + Math.sin(t * 23 + i) * 0.05;
    c.luce.position.set(0, h + 0.2, 0);
    c.luce.intensity = (isVita ? 9 : 2.2) * acc * trem * (0.5 + 0.5 * fl.uniforms.uVigore.value);
    (c.cera.material as THREE.MeshStandardMaterial).emissiveIntensity = (isVita ? 0.16 : 0.05) * acc;
    luceTot += acc;
  });
  // fumo dalle candele spente
  if (!fermo) {
    const spente = candele.map((c, i) => (c.acc === 0 ? i : -1)).filter((i) => i >= 0);
    const passo = Math.min(dt, 0.05);
    // nuove particelle: un filo continuo per ogni candela spenta
    fumoAccumulo += passo * spente.length * 38;
    while (fumoAccumulo >= 1 && spente.length) {
      fumoAccumulo -= 1;
      const p = fumoProssimo; fumoProssimo = (fumoProssimo + 1) % N_FUMO;
      const ci = spente[Math.floor(Math.random() * spente.length)];
      const c = candele[ci], w = c.gruppo.position;
      fumoDa[p] = ci;
      fumoPos[p * 3] = w.x + (Math.random() - 0.5) * 0.01;
      fumoPos[p * 3 + 1] = w.y + c.hAnim + 0.03;
      fumoPos[p * 3 + 2] = w.z + (Math.random() - 0.5) * 0.01;
      fumoVel[p * 3] = (Math.random() - 0.5) * 0.02;
      fumoVel[p * 3 + 1] = 0.22 + Math.random() * 0.1;
      fumoVel[p * 3 + 2] = (Math.random() - 0.5) * 0.02;
      fumoEta[p] = 0;
      fumoDurata[p] = 2.6 + Math.random() * 1.8;
      fumoSeme[p] = Math.random() * 100;
    }
    if (!spente.length) fumoAccumulo = 0;
    for (let p = 0; p < N_FUMO; p++) {
      if (fumoEta[p] >= 1) { fumoAlfa[p] = 0; fumoDim[p] = 0; continue; }
      fumoEta[p] += passo / fumoDurata[p];
      const q = Math.min(1, fumoEta[p]);
      const y = fumoPos[p * 3 + 1];
      // turbolenza: debole vicino allo stoppino (filo dritto), forte più in alto (il filo si spezza in volute)
      const forza = 0.05 + q * q * 0.9;
      fumoVel[p * 3] += turb(fumoPos[p * 3 + 2], y, t, fumoSeme[p]) * forza * passo + vento * 0.35 * passo;
      fumoVel[p * 3 + 2] += turb(fumoPos[p * 3], y + 5, t, fumoSeme[p] + 3) * forza * 0.7 * passo;
      // salita che rallenta, attrito laterale
      fumoVel[p * 3 + 1] *= 1 - 0.35 * passo;
      fumoVel[p * 3] *= 1 - 0.6 * passo;
      fumoVel[p * 3 + 2] *= 1 - 0.6 * passo;
      fumoPos[p * 3] += fumoVel[p * 3] * passo;
      fumoPos[p * 3 + 1] += fumoVel[p * 3 + 1] * passo;
      fumoPos[p * 3 + 2] += fumoVel[p * 3 + 2] * passo;
      fumoRot[p] += fumoGiro[p] * passo;
      // sottile in basso, si apre salendo; compare in fretta e svanisce lentamente
      fumoDim[p] = 0.035 + q * 0.42;
      fumoAlfa[p] = Math.min(1, q * 10) * Math.pow(1 - q, 1.6) * (0.42 - q * 0.2);
    }
    fumoGeo.attributes.position.needsUpdate = true;
    fumoGeo.attributes.aDim.needsUpdate = true;
    fumoGeo.attributes.aAlfa.needsUpdate = true;
    fumoGeo.attributes.aRot.needsUpdate = true;
    fumoMat.uniforms.uScala.value = (renderer?.domElement.height ?? 800) * 0.5 * camera.projectionMatrix.elements[5];
  }
  // la stanza si fa più buia con meno candele accese
  (scena.fog as THREE.FogExp2).density = 0.06 + 0.06 * (1 - luceTot / 11);
  arcani.children.forEach((c) => {
    const su = c.userData.n === arcanoSopra ? 1 : 0;
    c.userData.alza += (su - c.userData.alza) * (fermo ? 1 : 0.15);
    const b = c.userData.base as THREE.Vector3;
    c.position.set(b.x, quotaCera + 0.34 + c.userData.alza * 0.12 + (fermo ? 0 : Math.sin(t * 0.8 + c.userData.n) * 0.006), b.z + c.userData.alza * 0.15);
  });
  et("arcano").style.opacity = arcanoSopra !== null ? "1" : "0";
  if (arcanoSopra !== null) {
    et("arcano").innerHTML = `<b>${ROMANI[arcanoSopra]}</b><span>arcano raccolto · tocca per vederli tutti</span>`;
    const c = arcani.children[arcanoSopra - 1];
    if (c) proietta(c.position.clone().add(new THREE.Vector3(0.2, 0.3, 0)), et("arcano"));
  }
  renderer.render(scena, camera);
  proietta(new THREE.Vector3(0.55, vita.gruppo.position.y + vita.hAnim + 0.3, vita.gruppo.position.z), et("vita"));
  proietta(new THREE.Vector3(2.4, quotaCera + 0.05, 0.6), et("cera"));
}

let visibile = true;
const suVis = () => (visibile = !document.hidden);
document.addEventListener("visibilitychange", suVis);
let vivo = true;
function ciclo() {
  if (!vivo) return;
  const dt = Math.min(0.05, orologio.getDelta());
  if (visibile) disegna(orologio.elapsedTime, dt);
  requestAnimationFrame(ciclo);
}

if (renderer) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  misura();
}


if (renderer) {
  if (fermo) disegna(0.5, 0);
  else requestAnimationFrame(ciclo);
}

return {
  applica,
  distruggi() {
    vivo = false;
    removeEventListener("pointermove", suMuovi);
    removeEventListener("resize", suResize);
    document.removeEventListener("click", suClic);
    document.removeEventListener("visibilitychange", suVis);
    document.body.style.cursor = "";
    renderer?.dispose();
  },
};
}
