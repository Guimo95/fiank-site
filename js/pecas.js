// Pecas modeladas por nos, sem modelo baixado. Unidade: 1 = lado de uma casa.
// Pecas de revolucao: LatheGeometry a partir de perfis (raio, altura).
// Bispo: perfil tirado da silhueta da marca (E_chapeu_grande.svg), lado direito, girado em torno do eixo.
// Cavalo: contorno 2D extrudado com chanfro, sobre base de revolucao.
import * as THREE from 'three';

const SEG = 56; // segmentos de revolucao (desktop). Celular reduz por parametro.

// ---------- utilitarios de perfil ----------

// Amostra uma lista de comandos [tipo, ...numeros] em pontos Vector2(raio, altura).
function perfil(cmds, passos = 10) {
  const por = typeof passos === 'function' ? passos : () => passos;
  const pts = [];
  let cur = null;
  for (const c of cmds) {
    if (c[0] === 'M') {
      cur = new THREE.Vector2(c[1], c[2]);
      pts.push(cur.clone());
    } else if (c[0] === 'L') {
      cur = new THREE.Vector2(c[1], c[2]);
      pts.push(cur.clone());
    } else if (c[0] === 'C') {
      const p0 = cur;
      const p1 = new THREE.Vector2(c[1], c[2]);
      const p2 = new THREE.Vector2(c[3], c[4]);
      const p3 = new THREE.Vector2(c[5], c[6]);
      const curva = new THREE.CubicBezierCurve(p0, p1, p2, p3);
      const n = c[7] || por(c);
      for (let i = 1; i <= n; i++) pts.push(curva.getPoint(i / n));
      cur = p3;
    }
  }
  return pts;
}

function revolucao(cmds, seg = SEG, passos = 10) {
  const g = new THREE.LatheGeometry(perfil(cmds, passos), seg);
  g.computeVertexNormals();
  return g;
}

// ---------- base comum (pe da peca) ----------
// Pe baixo, arredondado, com garganta. r = raio do pe.
function pe(r) {
  return [
    ['M', 0, 0],
    ['L', r - 0.03, 0],
    ['C', r, 0, r + 0.012, 0.012, r + 0.012, 0.04],
    ['L', r + 0.012, 0.07],
    ['C', r + 0.012, 0.1, r - 0.01, 0.112, r - 0.05, 0.12],
    // garganta que sobe para o corpo
    ['C', r - 0.13, 0.135, r - 0.17, 0.17, r - 0.19, 0.23],
  ];
}

// ---------- bispo, a partir da marca ----------
// Comandos tirados do atributo d de E_chapeu_grande.svg (lado x >= 0). Y do SVG e negativo para cima.
const BISPO_SVG = [
  ['M', 0, 0],
  ['C', 35.8, 0, 71.6, 0, 107.4, 0],
  ['C', 124.6, 0, 136, -12.9, 136, -28.6],
  ['C', 136, -62.1, 118.3, -68, 92.6, -68],
  ['C', 71, -68, 56, -77.6, 56, -87.8],
  ['C', 56, -97.4, 62.5, -100, 74.5, -100],
  ['C', 112.4, -100, 132, -144.5, 132, -206],
  ['C', 132, -296, 67.2, -346.1, 24, -379],
  ['C', 15.9, -385.2, 22.6, -391.9, 31.4, -398.8],
  ['C', 43.8, -408.5, 51, -423.3, 51, -439],
  ['C', 51, -467.2, 28.2, -490, 0, -490],
];
export const ALTURA_BISPO = 1.46; // em casas
const ESC_BISPO = ALTURA_BISPO / 490;

function geoBispo(seg) {
  const cmds = BISPO_SVG.map((c) => {
    if (c[0] === 'M') return ['M', c[1] * ESC_BISPO, -c[2] * ESC_BISPO];
    const out = [c[0]];
    for (let i = 1; i < c.length; i += 2) {
      out.push(c[i] * ESC_BISPO, -c[i + 1] * ESC_BISPO);
    }
    return out;
  });
  return revolucao(cmds, seg, 16);
}

// Fenda do bispo: a meia-lua da silhueta da marca, como inlay escuro que atravessa o corpo.
function geoFendaBispo() {
  // A fenda do SVG: do ponto A (-25.6,-176.2) ao ponto B (72.5,-304.1), arco externo r=129.5 e retorno r=79.5.
  const s = ESC_BISPO;
  const A = new THREE.Vector2(-25.6 * s, 176.2 * s);
  const B = new THREE.Vector2(72.5 * s, 304.1 * s);
  const sh = new THREE.Shape();
  sh.moveTo(A.x, A.y);
  // arco externo (aprox. por bezier cubica de 3 pontos de controle sobre o circulo)
  sh.bezierCurveTo(
    A.x + 70 * s, A.y - 8 * s,
    B.x + 22 * s, B.y - 90 * s,
    B.x, B.y,
  );
  // retorno em arco menor, para formar a meia-lua
  sh.bezierCurveTo(
    B.x - 20 * s, B.y + 12 * s,
    A.x + 60 * s, A.y + 20 * s,
    A.x, A.y,
  );
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.9, bevelEnabled: false, curveSegments: 18 });
  g.translate(0, 0, -0.45);
  return g;
}

// ---------- peao ----------
function geoPeao(seg) {
  const corpo = revolucao([
    ...pe(0.3),
    ['C', 0.13, 0.3, 0.115, 0.42, 0.1, 0.5],
    ['L', 0.1, 0.52],
    // colarinho
    ['C', 0.2, 0.53, 0.235, 0.56, 0.235, 0.595],
    ['C', 0.235, 0.63, 0.2, 0.645, 0.12, 0.65],
    ['C', 0.11, 0.65, 0.11, 0.66, 0.12, 0.665],
  ], seg, 8);
  const cabeca = new THREE.SphereGeometry(0.168, seg, 20);
  cabeca.translate(0, 0.78, 0);
  return merge([corpo, cabeca]);
}

// ---------- torre ----------
function geoTorre(seg) {
  const corpo = revolucao([
    ...pe(0.37),
    ['C', 0.2, 0.3, 0.2, 0.55, 0.205, 0.78],
    ['L', 0.21, 0.84],
    // prato do topo
    ['C', 0.3, 0.855, 0.33, 0.88, 0.33, 0.93],
    ['L', 0.33, 1.07],
    ['L', 0.0, 1.07],
  ], seg, 8);
  // ameias: 6 blocos em anel + parede interna baixa
  const partes = [corpo];
  const n = 6;
  for (let i = 0; i < n; i++) {
    const b = new THREE.BoxGeometry(0.17, 0.14, 0.085);
    b.translate(0, 1.07 + 0.07, 0.275);
    b.rotateY((i / n) * Math.PI * 2);
    partes.push(b);
  }
  // anel que fecha os vaos pela base das ameias
  const anel = revolucao([
    ['M', 0.0, 1.07],
    ['L', 0.3, 1.07],
    ['L', 0.3, 1.095],
    ['L', 0.0, 1.095],
  ], seg, 2);
  partes.push(anel);
  return merge(partes);
}

// ---------- dama ----------
function geoDama(seg) {
  const corpo = revolucao([
    ...pe(0.38),
    ['C', 0.19, 0.38, 0.16, 0.75, 0.15, 1.0],
    ['L', 0.15, 1.1],
    // colar largo
    ['C', 0.26, 1.11, 0.3, 1.14, 0.3, 1.18],
    // coroa abre em calice
    ['C', 0.3, 1.22, 0.25, 1.235, 0.2, 1.245],
    ['C', 0.22, 1.35, 0.27, 1.5, 0.285, 1.6],
    ['L', 0.0, 1.6],
  ], seg, 10);
  const partes = [corpo];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const s = new THREE.SphereGeometry(0.052, 16, 12);
    const a = (i / n) * Math.PI * 2;
    s.translate(Math.cos(a) * 0.272, 1.64, Math.sin(a) * 0.272);
    partes.push(s);
  }
  const topo = new THREE.SphereGeometry(0.085, 24, 16);
  topo.translate(0, 1.7, 0);
  partes.push(topo);
  return merge(partes);
}

// ---------- rei ----------
function geoRei(seg) {
  const corpo = revolucao([
    ...pe(0.39),
    ['C', 0.2, 0.4, 0.17, 0.85, 0.16, 1.1],
    ['L', 0.16, 1.2],
    ['C', 0.27, 1.21, 0.31, 1.24, 0.31, 1.28],
    ['C', 0.31, 1.32, 0.27, 1.34, 0.22, 1.35],
    ['C', 0.24, 1.45, 0.275, 1.58, 0.27, 1.68],
    ['C', 0.265, 1.72, 0.2, 1.74, 0.0, 1.74],
  ], seg, 10);
  const cruzV = new THREE.RoundedBoxGeometry(0.1, 0.34, 0.1, 3, 0.03);
  cruzV.translate(0, 1.91, 0);
  const cruzH = new THREE.RoundedBoxGeometry(0.26, 0.1, 0.1, 3, 0.03);
  cruzH.translate(0, 1.95, 0);
  return merge([corpo, cruzV, cruzH]);
}

// ---------- cavalo ----------
// Contorno de perfil, olhando para +x. Alturas incluem a base de 0.24.
function geoCavalo(seg) {
  const base = revolucao([
    ...pe(0.36),
    ['L', 0.2, 0.3],
    ['L', 0.0, 0.3],
  ], seg, 8);

  const s = new THREE.Shape();
  s.moveTo(-0.2, 0.2);
  // costas e crina subindo ate a orelha
  s.bezierCurveTo(-0.27, 0.45, -0.25, 0.7, -0.18, 0.92);
  s.bezierCurveTo(-0.16, 1.0, -0.15, 1.08, -0.13, 1.2);
  // orelha
  s.lineTo(-0.085, 1.3);
  s.lineTo(-0.02, 1.2);
  // testa e focinho
  s.bezierCurveTo(0.1, 1.2, 0.24, 1.08, 0.34, 0.9);
  s.bezierCurveTo(0.38, 0.83, 0.44, 0.78, 0.45, 0.7);
  s.bezierCurveTo(0.45, 0.63, 0.4, 0.605, 0.34, 0.62);
  // queixo e garganta
  s.bezierCurveTo(0.28, 0.635, 0.22, 0.67, 0.15, 0.62);
  s.bezierCurveTo(0.2, 0.52, 0.22, 0.4, 0.2, 0.2);
  s.closePath();

  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.1, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.04, bevelSegments: 5, curveSegments: 22,
  });
  g.translate(0, 0, -0.05);
  // espessura variavel: pescoco e peito largos, cabeca e orelha finas (visto de tras nao vira uma lamina)
  const pos = g.attributes.position;
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const x = pos.getX(i);
    const f = 0.85 + 1.35 * sm(1.0, 0.45, y) * (0.55 + 0.45 * sm(0.45, -0.1, x));
    pos.setZ(i, pos.getZ(i) * f);
  }
  g.computeVertexNormals();
  const olho = new THREE.SphereGeometry(0.03, 12, 10);
  const olho2 = olho.clone();
  olho.translate(0.16, 1.0, 0.115);
  olho2.translate(0.16, 1.0, -0.115);
  return merge([base, g, olho, olho2]);
}

// ---------- merge ----------
function merge(geos) {
  const lista = geos.map((g) => {
    const c = g.index ? g.toNonIndexed() : g;
    // Garante os mesmos atributos para mesclar
    if (!c.attributes.uv) c.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(c.attributes.position.count * 2), 2));
    return c;
  });
  for (const l of lista) {
    for (const k of Object.keys(l.attributes)) if (!['position', 'normal', 'uv'].includes(k)) l.deleteAttribute(k);
    l.groups = [];
  }
  const out = THREE.mergeGeometries(lista, false);
  out.computeBoundingSphere();
  return out;
}

// ---------- fabrica ----------
// Retorna geometrias compartilhadas por tipo. Chamar uma vez por cena.
export function criarGeometrias({ segmentos = SEG } = {}) {
  return {
    p: geoPeao(segmentos),
    r: geoTorre(segmentos),
    n: geoCavalo(segmentos),
    b: geoBispo(segmentos),
    q: geoDama(segmentos),
    k: geoRei(segmentos),
    fendaB: geoFendaBispo(),
  };
}

export const ALTURAS = { p: 0.87, r: 1.2, n: 1.34, b: ALTURA_BISPO, q: 1.8, k: 2.1 };


// ============ pecas prontas (Poly Haven "Chess Set", CC0) ============
// A geometria vem de assets/pecas.glb (6 pecas, sem textura, meshopt). Escala: casa do conjunto = 0,0579 m.
const ESCALA_CONJUNTO = 1 / 0.057888;

export async function carregarGeometriasGLB(url, opcoes = {}) {
  const loader = new THREE.GLTFLoader().setMeshoptDecoder(THREE.MeshoptDecoder);
  // a previa no claude.ai nao serve .glb: la o mesmo arquivo vai em base64 num .txt ao lado
  const gltf = await loader.loadAsync(url).catch(async () => {
    const b64 = (await (await fetch(url.replace(/\.glb$/, '_glb.txt'))).text()).trim();
    return loader.parseAsync(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer, '');
  });
  gltf.scene.updateMatrixWorld(true);
  const achar = (nome) => {
    let alvo = null;
    gltf.scene.traverse((o) => { if (o.name === nome && !alvo) alvo = o; });
    let malha = null;
    alvo.traverse((o) => { if (o.isMesh && !malha) malha = o; });
    // atributos quantizados (inteiros) viram float antes de qualquer conta
    const fonte = malha.geometry;
    const g = new THREE.BufferGeometry();
    for (const nome of ['position', 'normal']) {
      const a = fonte.attributes[nome];
      const f = new Float32Array(a.count * 3);
      for (let i = 0; i < a.count; i++) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i); }
      g.setAttribute(nome, new THREE.Float32BufferAttribute(f, 3));
    }
    g.setIndex(fonte.index.clone());
    g.applyMatrix4(malha.matrixWorld);
    g.scale(ESCALA_CONJUNTO, ESCALA_CONJUNTO, ESCALA_CONJUNTO);
    g.rotateY(Math.PI); // o conjunto tem as brancas em -z; aqui elas ficam em +z
    g.computeBoundingSphere();
    return g;
  };
  const geos = {
    p: achar('piece_pawn_white_01'),
    r: achar('piece_rook_white_01'),
    n: achar('piece_knight_white_01'),
    b: achar('piece_bishop_white_01'),
    q: achar('piece_queen_white'),
    k: achar('piece_king_white'),
  };
  // todas as pecas: a malha escaneada deixa manchas leves nas brancas de perto; normais por angulo de vinco as limpam
  for (const k of ['p', 'r', 'b', 'q', 'k']) {
    const t = geos[k].clone(); t.deleteAttribute('normal');
    geos[k] = THREE.toCreasedNormals(THREE.mergeVertices(t, 0.003), 0.9);
    geos[k].computeBoundingSphere();
  }
  // cavalo: a malha escaneada tem orelhas e crinas com normais ruidosas; normais por angulo de vinco, soldando vertices
  {
    const k = geos.n.clone(); k.deleteAttribute('normal');
    const m = THREE.mergeVertices(k, 0.004);
    // suaviza so as orelhas e a crina (acima de y 1,05): alguns passos de Laplace nos vertices soldados
    {
      const pos = m.attributes.position; const idx = m.index.array; const N = pos.count;
      const viz = Array.from({ length: N }, () => new Set());
      for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i], b = idx[i + 1], c = idx[i + 2];
        viz[a].add(b).add(c); viz[b].add(a).add(c); viz[c].add(a).add(b);
      }
      for (let it = 0; it < 14; it++) {
        const nx = new Float32Array(N * 3);
        for (let v = 0; v < N; v++) {
          const y = pos.getY(v);
          const w = Math.min(1, Math.max(0, (y - 1.0) / 0.1)) * 0.6;
          let sx = 0, sy = 0, sz = 0; const k = viz[v].size || 1;
          for (const u of viz[v]) { sx += pos.getX(u); sy += pos.getY(u); sz += pos.getZ(u); }
          nx[v * 3] = pos.getX(v) + (sx / k - pos.getX(v)) * w;
          nx[v * 3 + 1] = pos.getY(v) + (sy / k - pos.getY(v)) * w;
          nx[v * 3 + 2] = pos.getZ(v) + (sz / k - pos.getZ(v)) * w;
        }
        for (let v = 0; v < N; v++) pos.setXYZ(v, nx[v * 3], nx[v * 3 + 1], nx[v * 3 + 2]);
      }
    }
    geos.n = THREE.toCreasedNormals(m, 0.75);
    geos.n.computeBoundingSphere();
  }
  Object.assign(geos, bispoHeroi(geos.b, opcoes.movel ? { seg: 144 } : {}));
  return geos;
}

// Bispo "nosso": revolucao do contorno inteiro da marca (E_chapeu_grande.svg): pe, haste fina, chapeu em pera que afina
// ate o pescoco e a ponta alongada com a esfera. A fenda e um corte de verdade: os vertices da superficie entram na peca
// dentro do contorno da meia-lua (parede, fundo e borda suave na malha), e o fundo escurece por cor de vertice.
const FENDA_D = 'M-25.6 -176.2A129.5 129.5 0 0 0 72.5 -304.1A25.0 25.0 0 0 0 22.5 -303.2A79.5 79.5 0 0 1 -37.7 -224.7A25.0 25.0 0 0 0 -25.6 -176.2Z';

function mascaraFenda() {
  // 2 px por unidade da marca; x de -160 a 160, y de -510 a 20; desfoque curto para a parede da fenda nao ser degrau
  const W = 640; const H = 1060;
  const a = document.createElement('canvas'); a.width = W; a.height = H;
  const ca = a.getContext('2d');
  ca.setTransform(2, 0, 0, 2, 320, 1020);
  ca.fillStyle = '#fff'; ca.fill(new Path2D(FENDA_D));
  const b = document.createElement('canvas'); b.width = W; b.height = H;
  const cb = b.getContext('2d');
  cb.filter = 'blur(26px)';
  cb.drawImage(a, 0, 0);
  const d = cb.getImageData(0, 0, W, H).data;
  return (sx, sy) => { // coordenadas da marca, y negativo para cima
    const px = sx * 2 + 320; const py = sy * 2 + 1020;
    if (px < 0 || py < 0 || px >= W - 1 || py >= H - 1) return 0;
    const x0 = Math.floor(px); const y0 = Math.floor(py); const fx = px - x0; const fy = py - y0;
    const g = (x, y) => d[(y * W + x) * 4 + 3] / 255;
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy;
  };
}

// Corpo, haste e colar do bispo pronto (ate Y_CORTE). Mitra: a gota da marca, com a mesma proporcao do desenho
// (largura da gota = 0,264 da altura de 390 do chapeu, largura de 132 a 100 unidades). A escala sai da largura da mitra
// do bispo pronto (raio 0,18), nao da altura da peca. Entre o pescoco e a esfera o perfil e uma unica curva suave.
const Y_CORTE = 0.92;
const R_PESCOCO = 0.15;
const ESC_GOTA = 0.168 / 132; // raio maximo da gota 0,168 casa, perto da mitra do bispo de c8 (0,18)

function bispoHeroi(geoBase, { seg = 192 } = {}) {
  // corpo: tudo acima do corte vira tampa plana, escondida dentro da gota
  const corpo = geoBase.clone();
  const cp = corpo.attributes.position; const cn = corpo.attributes.normal;
  for (let i = 0; i < cp.count; i++) {
    if (cp.getY(i) > Y_CORTE) {
      const r = Math.hypot(cp.getX(i), cp.getZ(i));
      const k = r > R_PESCOCO ? R_PESCOCO / r : 1;
      cp.setXYZ(i, cp.getX(i) * k, Y_CORTE, cp.getZ(i) * k);
      cn.setXYZ(i, 0, 1, 0);
    }
  }
  corpo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(cp.count * 3).fill(1), 3));

  const s = ESC_GOTA;
  const X = (u) => u * s;
  const Y = (svgY) => Y_CORTE + (-svgY - 100) * s; // svgY negativo para cima; 100 e onde a gota comeca
  const cmds = [
    ['M', 0, Y_CORTE - 0.02],
    ['L', R_PESCOCO + 0.004, Y_CORTE - 0.02],
    ['L', R_PESCOCO + 0.004, Y_CORTE],
    ['C', X(112.4), Y_CORTE, X(132), Y(-144.5), X(132), Y(-206), 44],
    ['C', X(132), Y(-296), X(67.2), Y(-346.1), X(24), Y(-379), 44],
    ['C', X(19), Y(-383), X(51), Y(-418), X(51), Y(-439), 26],
    ['C', X(51), Y(-467.2), X(28.2), Y(-490), 0, Y(-490), 22],
  ];
  const g = new THREE.LatheGeometry(perfil(cmds, 10), seg, Math.PI); // emenda atras (-z), longe da fenda
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  const pos = g.attributes.position; const nor = g.attributes.normal;
  const n = pos.count; const L = n / (seg + 1);
  const soldar = () => {
    for (let j = 0; j < L; j++) {
      const a = j; const b = seg * L + j;
      const nx = nor.getX(a) + nor.getX(b); const ny = nor.getY(a) + nor.getY(b); const nz = nor.getZ(a) + nor.getZ(b);
      const m = Math.hypot(nx, ny, nz) || 1;
      nor.setXYZ(a, nx / m, ny / m, nz / m); nor.setXYZ(b, nx / m, ny / m, nz / m);
    }
  };
  soldar();
  // fenda: arco raso e liso. Profundidade pequena, borda larga e arredondada (mascara bem desfocada), sem degrau.
  const mask = mascaraFenda();
  const prof = 0.022;
  const cor = new Float32Array(n * 3);
  const sm = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i); const y = pos.getY(i); const z = pos.getZ(i);
    let m = 0;
    if (z > 0.0) m = sm((mask(x / s, -((y - Y_CORTE) / s + 100)) - 0.12) / 0.85);
    if (m > 0) {
      const k = prof * m;
      pos.setXYZ(i, x - nor.getX(i) * k, y - nor.getY(i) * k, z - nor.getZ(i) * k);
    }
    const c = 1 - 0.7 * m;
    cor[i * 3] = c; cor[i * 3 + 1] = c; cor[i * 3 + 2] = c;
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
  g.computeVertexNormals();
  soldar();
  const bh = THREE.mergeGeometries([corpo.index ? corpo.toNonIndexed() : corpo, g.toNonIndexed()], false);
  bh.computeBoundingSphere();
  return { bh, alturaHeroi: Y(-490) };
}
