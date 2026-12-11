// Cena do Fianchetto em 3D. Pretas = nos. Brancas = o adversario.
// Sequencia: 1.e4 g6 2.b3 Bg7 (conferida com python-chess). Da casa g7 o bispo enxerga f6, e5, d4, c3, b2 vazias e a torre branca em a1.
import * as THREE from 'three';
import { createTimeline, createTimer, onScroll } from 'animejs';
import { criarGeometrias, carregarGeometriasGLB } from './pecas.js';
import { criarCamera } from './camera.js';

const COR = {
  fundo: '#1A1918', grafite: '#2B2927', creme: '#FBF8F4', areia: '#F1EAE2', pedra: '#DDD3C8', cinza: '#6A625B', coral: '#FF6F59',
};
const TOTAL = 10000; // ms de linha do tempo; a rolagem mapeia 0..1 nela
const T = (f) => f * TOTAL;
// Rolagem total da linha do tempo, em vh de percurso (secao 1239vh menos a altura da tela). Tudo abaixo e escrito em vh e vira fracao aqui.
// Rodada 5 (04/12/2026): o final (do fim da ultima caixa ate o rodape) encurtou CUT_VH vh, comprimido de forma uniforme. Antes: NTR 1189.
const NTR_ANTIGO = 1189;
const CUT_A = 872; // vh onde termina a ultima caixa; so o que vem depois comprime
const CUT_VH = 50; // vh retirados do final (rodada 5: 90; 10/12/2026: 50, para caber o Fi-ânk virando Fiank)
const NTR = NTR_ANTIGO - CUT_VH;
const KF = (NTR_ANTIGO - CUT_A - CUT_VH) / (NTR_ANTIGO - CUT_A);
const S = (vh) => (vh <= CUT_A ? vh : CUT_A + (vh - CUT_A) * KF);
// Caixa "Quem faz" saiu do fluxo (04/12/2026): tudo depois dela sobe CORTE_D vh. Combinados passa a abrir onde a caixa abria (745,5vh antigo).
const CORTE_D = 44; // vh (74 tirados da caixa e do vao, 30 devolvidos ao giro da camera)
const GIRO = 30; // vh a mais no giro da camera (pose dentro do bispo e saida) e nos ladrilhos coral
const CORTE_DE = 819; // vh (formato novo da v4b): a partir daqui desloca
const V = (vh) => S(vh) / NTR;
const DD = (vh, d) => T((S(vh + d) - S(vh)) / NTR); // duracao que comeca em vh e dura d vh (comprime junto com o final)
// R: posicao antiga (fracao do percurso de 900vh da v3b) -> fracao nova. O trecho 76,5 a 112,5vh (parado, depois do e4) ganha 165vh para "Quem somos".
const R = (f) => {
  const vh = f * 900;
  if (vh <= 76.5) return V(vh);
  if (vh <= 112.5) return V(76.5 + (vh - 76.5) * (201 / 36));
  const n = vh + 165;
  return V(n >= CORTE_DE ? n - CORTE_D : n);
};
const RG = (f) => R(f) + V(GIRO); // R deslocado pelo giro mais longo
const DUR = (df) => T((df * 900) / NTR); // duracao antiga (fracao) -> duracao nova, mesma rolagem em vh
const DV = (vh) => T(V(vh));
const SS = (s) => T(s / NTR); // posicao ou duracao ja em vh de rolagem (o final comprimido), sem passar por S; usada no fechamento Fi-ânk -> Fiank
const MEIO_FIANK = 12.046; // metade do que "Fi-ânk" e mais largo que "Fiank", em unidades do viewBox do logo (igual a DESLOC/2 em montar_index.py)
const FASE = { pingo0: 960 - CORTE_D, pingo1: 1150 - CORTE_D, veu0: 925 - CORTE_D, veu1: 1005 - CORTE_D, bispo0: 930 - CORTE_D, bispo1: 960 - CORTE_D }; // vh do percurso
const PY = 0.02; // altura do topo das casas

// casa -> posicao no mundo. x = coluna (a a direita de quem olha de tras das pretas), z = fileira (brancas em +z)
const ARQ = 'abcdefgh';
export function casa(nome) {
  const f = ARQ.indexOf(nome[0]);
  const r = Number(nome[1]);
  return new THREE.Vector3(f - 3.5, PY, 3.5 - (r - 1));
}

const D = new THREE.Vector3(-Math.SQRT1_2, 0, Math.SQRT1_2); // direcao h8 -> a1
const PERP = new THREE.Vector3(Math.SQRT1_2, 0, Math.SQRT1_2);

// ---------- texturas procedurais (sem arquivo) ----------
// granulo da pedra: ruido de valor em 3 oitavas, usado como bump e como variacao de aspereza
function texturaGranulo(tam = 256) {
  const cv = document.createElement('canvas'); cv.width = cv.height = tam;
  const cx = cv.getContext('2d');
  cx.fillStyle = '#808080'; cx.fillRect(0, 0, tam, tam);
  let semente = 7;
  const rnd = () => { semente = (semente * 16807) % 2147483647; return semente / 2147483647; };
  for (const [n, a] of [[24, 0.5], [64, 0.35], [128, 0.25]]) {
    const pq = document.createElement('canvas'); pq.width = pq.height = n;
    const cp = pq.getContext('2d');
    const im = cp.createImageData(n, n);
    for (let i = 0; i < n * n; i++) { const v = 90 + rnd() * 80; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
    cp.putImageData(im, 0, 0);
    cx.globalAlpha = a; cx.imageSmoothingEnabled = true; cx.drawImage(pq, 0, 0, tam, tam);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function texturaRadial(tam, paradas) {
  const cv = document.createElement('canvas'); cv.width = cv.height = tam;
  const cx = cv.getContext('2d');
  const g = cx.createRadialGradient(tam / 2, tam / 2, 0, tam / 2, tam / 2, tam / 2);
  paradas.forEach(([o, c]) => g.addColorStop(o, c));
  cx.fillStyle = g; cx.fillRect(0, 0, tam, tam);
  return new THREE.CanvasTexture(cv);
}
function texturaFundo() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
  const cx = cv.getContext('2d');
  const g = cx.createRadialGradient(256, 236, 0, 256, 236, 380);
  g.addColorStop(0, '#1d1b1a'); g.addColorStop(0.55, '#1A1918'); g.addColorStop(1, '#171615');
  cx.fillStyle = g; cx.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// acabamento final em sRGB, depois do OutputPass: granulo fino e vinheta leve (tambem tira o degrau do degrade)
const AcabamentoShader = {
  uniforms: { tDiffuse: { value: null }, granulo: { value: 0.006 }, vinheta: { value: 0.32 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float granulo; uniform float vinheta; varying vec2 vUv;
    float hash(vec2 p){ p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = (vUv - vec2(0.5, 0.47)) * vec2(1.0, 0.9);
      float v = smoothstep(0.35, 0.95, length(d));
      c.rgb *= 1.0 - vinheta * v;
      c.rgb += (hash(gl_FragCoord.xy) - 0.5) * granulo;
      gl_FragColor = c;
    }`,
};
// reflexo do tabuleiro: sobreposicao translucida, mais forte em angulo rasante
const ReflexoShader = {
  name: 'ReflexoTabuleiro',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, forca: { value: 0.3 } },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
    void main(){ vUv = textureMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse; uniform float forca; varying vec4 vUv; varying vec3 vW;
    void main(){
      vec4 r = texture2DProj(tDiffuse, vUv);
      vec3 V = normalize(cameraPosition - vW);
      float fr = pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0);
      gl_FragColor = vec4(r.rgb, forca * (0.4 + 0.6 * fr));
    }`,
};

export async function criarCena({ canvas, palco, secao, ponto, congelar = null, forcarQualidade = null }) {
  // o pingo 3D pousa no i de "Fi-ânk" (letras ainda afastadas): mede num pingo de referencia parado, que nao entra na animacao das letras
  const pontoMedida = document.getElementById('ponto-ref') || ponto;
  const movel = forcarQualidade ? forcarQualidade === 'baixa' : matchMedia('(max-width: 700px), (pointer: coarse)').matches;

  // ---------- renderer ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !!movel, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  // tom: identidade ate 1,0 e recorte que preserva o matiz acima. O Neutral deixava o coral do pingo mais claro que o #FF6F59 do i.
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
    'vec3 CustomToneMapping( vec3 color ) { return color; }',
    'vec3 CustomToneMapping( vec3 color ) { float pk = max(color.r, max(color.g, color.b)); return color / max(1.0, pk); }');
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.toneMappingExposure = 0.9;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = texturaFundo();
  scene.fog = new THREE.Fog(COR.fundo, 26, 62);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 80);

  // ---------- luzes ----------
  const hemi = new THREE.HemisphereLight('#4a4540', '#1A1918', 0.45);
  scene.add(hemi);
  // chave: do lado das pretas (atras da camera), um pouco a esquerda e bem alta; sombras caem para as brancas
  const chave = new THREE.SpotLight('#FFF6EC', movel ? 88 : 96, 60, 0.46, 0.85, 1.4);
  chave.position.set(6.5, 14, -7.5);
  chave.target.position.set(0, 0, 0);
  chave.castShadow = true;
  chave.shadow.mapSize.set(movel ? 1024 : 2048, movel ? 1024 : 2048);
  chave.shadow.camera.near = 6;
  chave.shadow.camera.far = 32;
  chave.shadow.bias = -0.00035;
  chave.shadow.normalBias = 0.02;
  chave.shadow.radius = 4;
  scene.add(chave, chave.target);
  // contraluz do lado das brancas, para dar borda nas pecas
  const contra = new THREE.DirectionalLight('#EDE3D6', 0.7);
  contra.position.set(-5, 6, 9);
  scene.add(contra);
  // luz de baixo e de lado, muito suave
  const lado = new THREE.DirectionalLight('#C9BFB4', 0.35);
  lado.position.set(-9, 3, -3);
  scene.add(lado);

  // ---------- mesa: nao tem borda. O piso some num degrade para a cor do fundo ----------
  const mesaMat = new THREE.MeshBasicMaterial({
    color: COR.fundo, fog: false, transparent: true, depthWrite: false,
    alphaMap: texturaRadial(256, [[0, '#fff'], [0.3, '#fff'], [0.62, '#555'], [0.92, '#000']]),
  });
  const mesa = new THREE.Mesh(new THREE.PlaneGeometry(52, 52), mesaMat);
  mesa.rotation.x = -Math.PI / 2;
  mesa.position.y = -0.46;
  mesa.receiveShadow = true;
  mesa.renderOrder = -1;
  scene.add(mesa);

  // ---------- tabuleiro ----------
  const tab = new THREE.Group();
  scene.add(tab);
  const granulo = texturaGranulo(256);
  const matClara = new THREE.MeshStandardMaterial({ color: COR.pedra, roughness: 0.46, metalness: 0 });
  const matEscura = new THREE.MeshStandardMaterial({ color: COR.cinza, roughness: 0.44, metalness: 0, bumpMap: granulo, bumpScale: 0.18, roughnessMap: granulo });
  // casas com chanfro de verdade e uma junta fina entre elas
  const geoCasa = new THREE.RoundedBoxGeometry(0.985, 0.12, 0.985, 2, 0.014);
  const claras = new THREE.InstancedMesh(geoCasa, matClara, 32);
  const escuras = new THREE.InstancedMesh(geoCasa, matEscura, 32);
  let ic = 0;
  let ie = 0;
  const m4 = new THREE.Matrix4();
  const tom = new THREE.Color();
  let sem = 11;
  const rnd = () => { sem = (sem * 16807) % 2147483647; return sem / 2147483647; };
  for (let f = 0; f < 8; f++) {
    for (let r = 1; r <= 8; r++) {
      m4.makeTranslation(f - 3.5, PY - 0.06, 3.5 - (r - 1));
      const clara = (f + r) % 2 === 1;
      const v = clara ? 1 : 0.96 + rnd() * 0.08; // so as escuras variam de tom; as claras ficam limpas
      tom.setRGB(v, v, v);
      // a1 (f=0, r=1) e escura
      if ((f + r) % 2 === 1) { claras.setMatrixAt(ic, m4); claras.setColorAt(ic, tom); ic++; } else { escuras.setMatrixAt(ie, m4); escuras.setColorAt(ie, tom); ie++; }
    }
  }
  [claras, escuras].forEach((m) => { m.receiveShadow = true; m.castShadow = false; tab.add(m); });

  // moldura: um unico anel com chanfro (sem pedacos sobrepostos), reflexo do ambiente contido
  const matMoldura = new THREE.MeshPhysicalMaterial({
    color: '#34302d', roughness: 0.5, metalness: 0.04, clearcoat: 0.22, clearcoatRoughness: 0.45, bumpMap: granulo, bumpScale: 0.25,
    envMap: scene.environment, envMapIntensity: 0.28,
  });
  const base = new THREE.Mesh(new THREE.RoundedBoxGeometry(9.5, 0.42, 9.5, 3, 0.07), matMoldura);
  base.position.y = -0.2;
  base.receiveShadow = true; base.castShadow = true;
  tab.add(base);
  {
    const b = 0.035;
    const ret = (m, r, s = new THREE.Shape()) => {
      s.moveTo(-m + r, -m); s.lineTo(m - r, -m); s.quadraticCurveTo(m, -m, m, -m + r); s.lineTo(m, m - r); s.quadraticCurveTo(m, m, m - r, m);
      s.lineTo(-m + r, m); s.quadraticCurveTo(-m, m, -m, m - r); s.lineTo(-m, -m + r); s.quadraticCurveTo(-m, -m, -m + r, -m);
      return s;
    };
    const anel = ret(4.75 - b, 0.1);
    anel.holes.push(ret(4.04, 0.02));
    const geo = new THREE.ExtrudeGeometry(anel, { depth: 0.1, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 4, curveSegments: 10 });
    geo.rotateX(-Math.PI / 2);
    const moldura = new THREE.Mesh(geo, matMoldura);
    moldura.position.y = 0.09 - 0.1 - b;
    moldura.castShadow = true; moldura.receiveShadow = true;
    tab.add(moldura);
  }

  // ---------- diagonal acesa (coral so aqui e no pingo): casas com brilho de verniz ----------
  const diagCasas = ['g7', 'f6', 'e5', 'd4', 'c3', 'b2', 'a1'];
  const geoTile = new THREE.RoundedBoxGeometry(0.95, 0.016, 0.95, 2, 0.006);
  const grupoTiles = new THREE.Group();
  scene.add(grupoTiles);
  const tiles = diagCasas.map((n) => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: '#F2604B', emissive: COR.coral, emissiveIntensity: 0, roughness: 0.38, metalness: 0,
      clearcoat: 1, clearcoatRoughness: 0.1, sheen: 0.5, sheenColor: new THREE.Color('#FFB09F'), sheenRoughness: 0.5,
      transparent: true, opacity: 0, depthWrite: false,
    });
    const m = new THREE.Mesh(geoTile, mat);
    const p = casa(n);
    m.position.set(p.x, PY + 0.006, p.z);
    m.receiveShadow = true;
    m.renderOrder = 1;
    m.userData.e = { a: 0 };
    m.userData.o = { v: 0 };
    grupoTiles.add(m);
    return m;
  });

  // ---------- reflexo das pecas no tabuleiro (so desktop) ----------
  let reflexo = null;
  if (!movel) {
    reflexo = new THREE.Reflector(new THREE.PlaneGeometry(8, 8), { clipBias: 0.002, textureWidth: 512, textureHeight: 512, shader: ReflexoShader, multisample: 0 });
    reflexo.rotation.x = -Math.PI / 2;
    reflexo.position.y = PY + 0.036;
    reflexo.material.transparent = true;
    reflexo.material.depthWrite = false;
    reflexo.renderOrder = 1.5;
    scene.add(reflexo);
  }

  // ---------- pecas ----------
  // pecas: conjunto pronto (Poly Haven, CC0) recolorido; se falhar, cai nas pecas modeladas por nos
  let geos; let conjunto = false;
  try { geos = await carregarGeometriasGLB('assets/pecas.glb', { movel }); conjunto = true; } catch (e) { console.warn('[cena] conjunto pronto indisponivel, usando pecas proprias', e); geos = criarGeometrias({ segmentos: movel ? 36 : 64 }); }
  const matBranca = new THREE.MeshPhysicalMaterial({ color: '#F4ECE0', roughness: 0.48, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.35 });
  const matPreta = new THREE.MeshPhysicalMaterial({ color: COR.grafite, roughness: 0.34, metalness: 0.08, clearcoat: 0.65, clearcoatRoughness: 0.28 });
  const pecas = {};
  const ORDEM = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  // sombra de contato: mancha escura e macia sob cada peca, mais forte nas brancas (a luz vem de tras das pretas)
  const decaisGrupo = new THREE.Group();
  scene.add(decaisGrupo);
  const texContato = texturaRadial(128, [[0, '#fff'], [0.35, '#b0b0b0'], [0.7, '#262626'], [1, '#000']]);
  const geoContato = new THREE.PlaneGeometry(1, 1);
  const decais = [];
  function criarPeca(tipo, cor, nome, material) {
    const g = new THREE.Group();
    const heroi = !!material && conjunto && tipo === 'b';
    const mesh = new THREE.Mesh(heroi ? geos.bh : geos[tipo], material || (cor === 'b' ? matBranca : matPreta));
    mesh.castShadow = true; mesh.receiveShadow = true;
    if (conjunto) { if (cor === 'p') mesh.rotation.y = Math.PI; } else if (tipo === 'n') mesh.rotation.y = cor === 'b' ? Math.PI / 2 : -Math.PI / 2;
    g.add(mesh);
    g.userData = { mesh };
    const p = casa(nome);
    g.position.copy(p);
    scene.add(g);
    pecas[nome] = g;
    const dm = new THREE.MeshBasicMaterial({ color: '#070606', alphaMap: texContato, transparent: true, opacity: cor === 'b' ? 0.95 : 0.7, depthWrite: false, fog: false });
    const d = new THREE.Mesh(geoContato, dm);
    d.rotation.x = -Math.PI / 2;
    d.scale.setScalar(tipo === 'p' ? 0.95 : 1.2);
    d.renderOrder = 1.6;
    d.userData = { peca: g, base: dm.opacity };
    decaisGrupo.add(d);
    decais.push(d);
    return g;
  }
  // bispo preto de f8 e o heroi: material proprio (cor de vertice = fundo escuro da fenda) para poder sumir quando a camera entra
  const matHeroi = matPreta.clone();
  matHeroi.vertexColors = true;
  for (let f = 0; f < 8; f++) {
    const c = ARQ[f];
    criarPeca(ORDEM[f], 'b', `${c}1`);
    criarPeca('p', 'b', `${c}2`);
    criarPeca('p', 'p', `${c}7`);
    criarPeca(ORDEM[f], 'p', `${c}8`, c === 'f' ? matHeroi : null);
  }
  const heroi = pecas.f8;

  // ---------- sobreposicao escura e pingo ----------
  const veuMat = new THREE.MeshBasicMaterial({ color: COR.fundo, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const veu = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), veuMat);
  veu.rotation.x = -Math.PI / 2;
  veu.position.y = 2.7;
  veu.renderOrder = 2;
  veu.visible = false;
  scene.add(veu);
  const pingoMat = new THREE.MeshBasicMaterial({ color: COR.coral, fog: false });
  const pingo = new THREE.Mesh(new THREE.BoxGeometry(1, 0.12, 1), pingoMat);
  pingo.renderOrder = 3;
  // halo discreto (coral, translucido) e sombra de contato: separam o pingo da casa coral onde ele nasce
  const texHalo = texturaRadial(128, [[0, 'rgba(255,111,89,0.95)'], [0.35, 'rgba(255,111,89,0.38)'], [1, 'rgba(255,111,89,0)']]);
  texHalo.colorSpace = THREE.SRGBColorSpace;
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texHalo, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  halo.rotation.x = -Math.PI / 2; halo.renderOrder = 2.8; halo.visible = false; scene.add(halo);
  const sombraPingo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#070606', alphaMap: texContato, transparent: true, opacity: 0.6, depthWrite: false, fog: false }));
  sombraPingo.rotation.x = -Math.PI / 2; sombraPingo.renderOrder = 2.5; sombraPingo.visible = false; scene.add(sombraPingo);
  pingo.visible = false;
  scene.add(pingo);
  // o reflexo do tabuleiro nao reflete o pingo, o halo nem a sombra dele: o reflexo do pingo aparecia como um quadrado vermelho escuro atras dele
  if (reflexo) {
    const antesDoReflexo = reflexo.onBeforeRender;
    reflexo.onBeforeRender = function (...a) {
      const ocultar = [pingo, halo, sombraPingo];
      const vis = ocultar.map((o) => o.visible);
      ocultar.forEach((o) => { o.visible = false; });
      antesDoReflexo.apply(this, a);
      ocultar.forEach((o, i) => { o.visible = vis[i]; });
    };
  }

  // ---------- pos-processamento (so desktop): AO, profundidade de campo, brilho e acabamento ----------
  let composer = null; let gtao = null; let bokeh = null; let bloom = null;
  const ocultaveisAO = [veu, mesa, pingo, halo, sombraPingo, grupoTiles, decaisGrupo, reflexo].filter(Boolean);
  if (!movel) {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 });
    composer = new THREE.EffectComposer(renderer, rt);
    composer.addPass(new THREE.RenderPass(scene, camera));
    gtao = new THREE.GTAOPass(scene, camera, 4, 4);
    gtao.updateGtaoMaterial({ radius: 0.5, distanceExponent: 1.4, thickness: 1.2, scale: 1.4, samples: 8, distanceFallOff: 1, screenSpaceRadius: false });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 2, samples: 8 });
    gtao.blendIntensity = 0.8;
    // a passada de normais ignora transparencia: esconde o que e translucido ou so decoracao
    const renderOriginal = gtao.render.bind(gtao);
    gtao.render = (...a) => {
      const antes = ocultaveisAO.map((o) => o.visible);
      ocultaveisAO.forEach((o) => { o.visible = false; });
      renderOriginal(...a);
      ocultaveisAO.forEach((o, i) => { o.visible = antes[i]; });
    };
    // AO em meia resolucao: custa um quarto e o desfoque do filtro esconde a diferenca
    const setSizeAO = gtao.setSize.bind(gtao);
    gtao.setSize = (w, h) => setSizeAO(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
    composer.addPass(gtao);
    bokeh = new THREE.BokehPass(scene, camera, { focus: 6, aperture: 0.0, maxblur: 0.0045 });
    composer.addPass(bokeh);
    bloom = new THREE.UnrealBloomPass(new THREE.Vector2(4, 4), 0.12, 0.5, 1.05);
    composer.addPass(bloom);
    composer.addPass(new THREE.OutputPass());
    composer.addPass(new THREE.ShaderPass(AcabamentoShader));
  }

  // ---------- estado e final calculado do layout ----------
  const estado = { p: 0, ponto: 0 }; // p = progresso 0..1, ponto = trajeto do pingo 0..1
  const fin = { alvo: new THREE.Vector3(), pos: new THREE.Vector3(), pingoFim: new THREE.Vector3(), pingoTam: 0.3, fov: 34 };
  let W = 1; let H = 1;
  let amostrar = null;
  const amostra = {};
  let kfs = [];

  function calcularFinal() {
    const aspecto = W / H;
    const fov = aspecto < 1 ? 38 : 34;
    const alt = 15;
    const cam = new THREE.PerspectiveCamera(fov, aspecto, 0.1, 80);
    const origem = new THREE.Vector3(0, 0, 0);
    const pos0 = origem.clone().add(new THREE.Vector3(0, alt, 0)).addScaledVector(D, -1.2);
    cam.position.copy(pos0);
    cam.up.set(0, 1, 0);
    cam.lookAt(origem);
    cam.updateMatrixWorld(true);
    const yPingo = 3.1;
    // centro do pingo do DOM em coordenadas do palco
    const rp = palco.getBoundingClientRect();
    const rd = pontoMedida.getBoundingClientRect();
    const cx = rd.left + rd.width / 2 - rp.left;
    const cy = rd.top + rd.height / 2 - rp.top;
    const ndc = new THREE.Vector3((cx / W) * 2 - 1, -((cy / H) * 2 - 1), 0.5).unproject(cam);
    const dir = ndc.sub(cam.position).normalize();
    const t = (yPingo - cam.position.y) / dir.y;
    const P0 = cam.position.clone().addScaledVector(dir, t);
    // desloca a camera de lado para que o ponto caia exatamente sobre a diagonal a1-h8
    const s = -P0.dot(PERP);
    fin.alvo.copy(origem).addScaledVector(PERP, s);
    fin.pos.copy(pos0).addScaledVector(PERP, s);
    fin.pingoFim.copy(P0).addScaledVector(PERP, s);
    fin.pingoFim.y = yPingo;
    const distancia = alt - yPingo;
    const mundoPorPx = (2 * distancia * Math.tan((fov * Math.PI) / 360)) / H;
    fin.pingoTam = rd.width * mundoPorPx;
    fin.fov = fov;
  }

  function montarCamera() {
    const aspecto = W / H;
    const retrato = aspecto < 0.9;
    const fv = (f) => (retrato ? Math.min(f * 1.45, 58) : f);
    const q = (t, p, l, f, hold) => ({ t: R(t), p, l, f: fv(f), hold });
    // (b) e (c): a camera fica a esquerda do bispo (x menor que o de f8), alta, e olha por cima da fileira das pretas.
    // Assim o cavalo de g8 nunca fica entre a lente e o bispo, e o deslize f8 -> g7 aparece de lado.
    const A = retrato ? [
      q(0.0, [0.7, 5.7, -6.4], [0.75, -0.3, 0.2], 40, true),
      q(0.115, [0.5, 5.7, -6.1], [0.8, -0.3, 0.0], 38),
    ] : [
      q(0.0, [0.8, 4.0, -7.9], [0.0, 0.1, 0.5], 40, true),
      q(0.115, [0.4, 3.9, -7.5], [0.1, 0.15, 0.2], 38),
    ];
    const B = [
      q(0.2, [-0.3, 4.7, -6.7], [1.7, 0.5, -3.1], 36),
      q(0.34, [-0.5, 4.9, -6.4], [1.9, 0.5, -3.0], 33),
      q(0.44, [-0.2, 5.1, -5.9], [2.1, 0.4, -2.9], 33),
      q(0.52, [0.6, 4.7, -5.3], [2.3, 0.3, -2.7], 40),
      { ...q(0.58, [1.9, 3.5, -4.0], [1.6, 0.2, -1.6], 56), lin: true }, // inicio do giro: dai ate a pose de saida da cabeca a interpolacao e linear
    ];
    // POV do bispo em g7: comeca baixo, dentro da cabeca, e sobe devagar para o tabuleiro inteiro caber, com a diagonal no centro
    const P = retrato ? [
      { t: RG(0.63), p: [2.75, 2.9, -2.75], l: [-1.0, -0.6, 1.0], f: 64 },
      { t: RG(0.665), p: [3.0, 3.7, -3.0], l: [1.0, -0.9, -1.0], f: 62 }, // saiu da cabeca: o bispo em g7 fica no quadro enquanto "Quem faz" esta na tela
      { t: R(0.82), p: [3.6, 5.4, -3.6], l: [0.6, -0.9, -0.6], f: 56, hold: true }, // celular: mira mais perto do bispo para ele ficar no quadro
    ] : [
      { t: RG(0.63), p: [2.62, 2.1, -2.62], l: [-1.9, -0.3, 1.9], f: 66 },
      { t: RG(0.665), p: [3.5, 3.0, -3.5], l: [-0.6, -0.9, 0.6], f: 62 }, // saiu da cabeca: o bispo em g7 fica no quadro (centro, fora da caixa da direita) enquanto "Quem faz" esta na tela
      { t: R(0.82), p: [4.2, 4.4, -4.2], l: [-0.6, -1.0, 0.6], f: 60, hold: true },
    ];
    kfs = [...A, ...B, ...P,
      { t: V(1010 - CORTE_D), p: fin.pos.toArray(), l: fin.alvo.toArray(), f: fin.fov, hold: true }, // a camera chega e para antes de o pingo pousar
      { t: 1.0, p: fin.pos.toArray(), l: fin.alvo.toArray(), f: fin.fov, hold: true },
    ];
    amostrar = criarCamera(kfs);
    window.__giro = { camera: () => camera, amostrar }; // so inspecao nas capturas
  }

  // ---------- linha do tempo (anime.js v4 + adaptador three) ----------
  const prog = { p: 0 };
  const fim = palco.querySelector('.cx-fim');
  // baloes com link ou botao (paineis, DIAGNOSTICO) so recebem clique/foco quando estao visiveis: a cena so os apaga por opacidade
  const comLink = [...palco.querySelectorAll('.cx-caixas .caixa')].filter((c) => c.querySelector('a, button'));
  comLink.forEach((c) => { c.inert = true; });
  const tl = createTimeline({
    defaults: { ease: 'inOutSine' },
    autoplay: congelar !== null ? false : onScroll({ target: secao, enter: 'top top', leave: 'bottom bottom', sync: 0.35 }),
    onUpdate: () => { sujo = true; document.dispatchEvent(new Event('cena-atualizou')); for (const c of comLink) { const vis = parseFloat(c.style.opacity) > 0.6; if (c.inert === vis) c.inert = !vis; } if (fim) { const ativo = parseFloat(fim.style.opacity) > 0.02; /* ativo assim que o fade comeca */ if (fim.inert === ativo) fim.inert = !ativo; } },
  });
  tl.add(prog, { p: [0, 1], duration: TOTAL, ease: 'linear' }, 0);
  // 1. brancas: e2 -> e4, logo no comeco da rolagem
  tl.add(pecas.e2, { z: casa('e4').z, duration: DUR(0.07), ease: 'inOutQuad' }, T(R(0.012)));
  tl.add(pecas.e2, { y: [PY, 0.42, PY], duration: DUR(0.07), ease: 'inOutSine' }, T(R(0.012)));
  // 2. pretas: g7 -> g6
  tl.add(pecas.g7, { z: casa('g6').z, duration: DUR(0.05), ease: 'inOutQuad' }, T(R(0.205)));
  tl.add(pecas.g7, { y: [PY, 0.38, PY], duration: DUR(0.05), ease: 'inOutSine' }, T(R(0.205)));
  // 3. brancas: b2 -> b3
  tl.add(pecas.b2, { z: casa('b3').z, duration: DUR(0.045), ease: 'inOutQuad' }, T(R(0.3)));
  tl.add(pecas.b2, { y: [PY, 0.38, PY], duration: DUR(0.045), ease: 'inOutSine' }, T(R(0.3)));
  // 4. pretas: Bf8 -> g7
  tl.add(heroi, { x: casa('g7').x, z: casa('g7').z, duration: DUR(0.09), ease: 'inOutQuad' }, T(R(0.395)));
  tl.add(heroi, { y: [PY, 0.4, PY], duration: DUR(0.09), ease: 'inOutSine' }, T(R(0.395)));
  // (o bispo some so enquanto a camera esta dentro dele e antes do pingo: calculado em desenhar(), pela distancia da camera)
  // 5. diagonal acende, do bispo ate a torre em a1
  tiles.forEach((t, i) => {
    tl.add(t.userData.o, { v: [0, 1], duration: DUR(0.03), ease: 'outQuad' }, T(RG(0.64 + i * 0.017)));
    tl.add(t.userData.e, { a: [0, 0.38], duration: DUR(0.03), ease: 'outQuad' }, T(RG(0.64 + i * 0.017)));
  });
  // 6. o tabuleiro escurece (luzes) e o pingo se transforma em logo: gira, desloca e encolhe ate o pingo do i, com as letras aparecendo
  tl.add(veuMat, { opacity: [0, 0.93], duration: DD(FASE.veu0, FASE.veu1 - FASE.veu0), ease: 'inOutSine' }, DV(FASE.veu0));
  tl.add(estado, { ponto: [0, 1], duration: DD(FASE.pingo0, FASE.pingo1 - FASE.pingo0), ease: 'linear' }, DV(FASE.pingo0)); // linear: cada propriedade tem a sua curva em desenhar()
  // 7. o logo aparece como "Fi-ânk" (centrado), letra a letra, enquanto o pingo viaja; o i fica pronto antes de o pingo pousar
  //    (posicoes em vh de rolagem; o pingo pousa em ~1069)
  const Lt = [...palco.querySelectorAll('.marca .letra')]; // F i a n k
  const hifen = palco.querySelector('.marca .hifen');
  const acento = palco.querySelector('.marca .acento');
  [Lt[0], Lt[1], hifen, Lt[2], Lt[3], Lt[4]].forEach((el, i) => {
    // o hifen tem transform no proprio atributo SVG: so a opacidade, para o CSS nao sobrescrever a posicao
    const anim = el === hifen ? { opacity: [0, 1] } : { opacity: [0, 1], translateY: [10, 0] };
    tl.add(el, { ...anim, duration: SS(26), ease: 'outCubic' }, SS(1010 + i * 8));
  });
  tl.add(acento, { opacity: [0, 1], duration: SS(26), ease: 'outCubic' }, SS(1010 + 3 * 8));
  // 7b. depois do pouso e de uma pausa para ler "Fi-ânk": o hifen some, o acento cai e some, e as letras se juntam em "Fiank"
  tl.add(hifen, { opacity: [1, 0], duration: SS(9), ease: 'inOutSine' }, SS(1084));
  tl.add(acento, { opacity: [1, 0], translateY: [0, 9], duration: SS(9), ease: 'inQuad' }, SS(1084));
  tl.add('.marca .g-fi', { translateX: [-MEIO_FIANK, 0], duration: SS(20), ease: 'inOutCubic' }, SS(1088)); // F, i e o pingo, para a direita
  tl.add('.marca .g-ank', { translateX: [MEIO_FIANK, 0], duration: SS(20), ease: 'inOutCubic' }, SS(1088)); // a, n e k, para a esquerda
  tl.add('.marca .sub', { opacity: [0, 1], translateY: [6, 0], duration: SS(16), ease: 'outCubic' }, SS(1100));

  // 8. textos em caixas, presos a mesma linha do tempo (data-a e data-b no HTML: inicio e fim, como fracao da rolagem)
  const DIN = DV(11);
  const DOUT = DV(11);
  palco.querySelectorAll('.caixa').forEach((el) => {
    const a = parseFloat(el.dataset.a);
    const b = parseFloat(el.dataset.b);
    const seg = Math.max(1, T(b - a) - DIN - DOUT);
    tl.add(el, {
      opacity: [{ from: 0, to: 1, duration: DIN, ease: 'outQuad' }, { to: 1, duration: seg, ease: 'linear' }, { to: 0, duration: DOUT, ease: 'inQuad' }],
      translateY: [{ from: 16, to: 0, duration: DIN, ease: 'outCubic' }, { to: 0, duration: seg, ease: 'linear' }, { to: -12, duration: DOUT, ease: 'inCubic' }],
    }, T(a));
  });
  // abertura (logo por extenso e frase): some logo no comeco, para nao disputar com o logo do fim
  const abertura = palco.querySelector('.abertura');
  if (abertura) tl.add(abertura, { opacity: [1, 0], translateY: [0, -14], duration: DV(46), ease: 'inQuad' }, DV(14));
  // contatos entram com o logo pronto
  if (fim) {
    fim.inert = true;
    tl.add(fim, { opacity: [0, 1], translateY: [18, 0], duration: DD(1204 - CORTE_D, 16), ease: 'outCubic' }, DV(1204 - CORTE_D));
  }

  // ---------- desenho ----------
  const luzes = { chave: chave.intensity, hemi: hemi.intensity, contra: contra.intensity, lado: lado.intensity };
  let sujo = true;
  let ultimaAssinatura = '';
  const pontoEl = ponto;
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const foco = new THREE.Vector3();

  function desenhar() {
    const p = prog.p;
    if (!window.__camLivre) { // __camLivre: so para inspecao de detalhe nas capturas
      amostrar(p, amostra);
      camera.position.set(...amostra.p);
      camera.fov = amostra.f;
      camera.updateProjectionMatrix();
      camera.up.set(0, 1, 0);
      camera.lookAt(amostra.l[0], amostra.l[1], amostra.l[2]);
    }

    // transparencia so quando precisa
    // o bispo so some enquanto a camera esta dentro dele (distancia ao corpo) e depois, ao fim, dando lugar ao pingo; fora disso fica sempre visivel
    foco.set(heroi.position.x, 1.2, heroi.position.z);
    const dCam = camera.position.distanceTo(foco);
    matHeroi.opacity = sm(1.0, 1.9, dCam) * (1 - sm(V(FASE.bispo0), V(FASE.bispo1), p));
    matHeroi.transparent = matHeroi.opacity < 0.999;
    heroi.visible = p < V(FASE.bispo1); // a sombra dele continua no tabuleiro mesmo com a camera dentro; as luzes ja apagaram quando sai de vez
    // o escurecimento do fim e feito nas luzes, nao por um veu: assim a diagonal segue coral (a emissao sobe) e so o resto apaga
    veu.visible = false;
    const vv = Math.min(1, veuMat.opacity / 0.93);
    const kz = 1 - 0.94 * vv;
    chave.intensity = luzes.chave * kz; hemi.intensity = luzes.hemi * kz; contra.intensity = luzes.contra * kz; lado.intensity = luzes.lado * kz;
    scene.environmentIntensity = 0.42 * kz; matMoldura.envMapIntensity = 0.28 * kz;
    // a diagonal solta a cor casa a casa, de g7 para a1, junto com o pingo: some para o tom normal das casas, sem passar por vermelho escuro
    tiles.forEach((t, i) => {
      const f = sm(0, 1, vv * 1.7 - 0.12 - i * 0.1);
      t.material.opacity = t.userData.o.v * (1 - f);
      t.material.emissiveIntensity = t.userData.e.a;
      t.visible = t.material.opacity > 0.004;
    });
    palco.dataset.rolou = p > 0.02 ? '1' : '0';
    // sombra de contato acompanha a peca: fica no tabuleiro e some quando a peca sobe
    for (const d of decais) {
      const g = d.userData.peca;
      const h = g.position.y - PY;
      d.visible = g.visible;
      d.position.set(g.position.x, PY + 0.0375, g.position.z);
      d.material.opacity = d.userData.base * (1 - sm(0, 0.38, h) * 0.8) * (g === heroi ? 1 - sm(V(FASE.bispo0), V(FASE.bispo1), p) : 1);
    }
    // pingo: uma transformacao continua, ligada a rolagem (u linear 0..1), cada propriedade com a sua curva
    //   0 a 0,5: o losango gira ate ficar quadrado na tela; 0,22 a 1: desloca e encolhe ate o pingo do i; a espessura vai a quase zero
    const u = estado.ponto;
    pingo.visible = u > 0.0005;
    halo.visible = pingo.visible; sombraPingo.visible = pingo.visible;
    const eIO = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const ease2 = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
    const trecho = (a0, a1, x) => Math.min(1, Math.max(0, (x - a0) / (a1 - a0)));
    if (pingo.visible) {
      const g7 = casa('g7');
      const eRot = eIO(trecho(0, 0.5, u));
      const e = ease2(trecho(0.22, 1, u));
      pingo.rotation.y = -Math.PI / 4 * eRot;
      pingo.position.x = g7.x + (fin.pingoFim.x - g7.x) * e;
      pingo.position.z = g7.z + (fin.pingoFim.z - g7.z) * e;
      const esp = 1 - 0.94 * e; // escala da espessura
      const topo = (PY + 0.22) + (fin.pingoFim.y - (PY + 0.22)) * e; // topo da peca: sobe em linha reta ate o plano do logo
      const tam0 = 0.94 * (1 - 0.18 * eRot); // gira um pouco menor para os cantos nao passarem muito da casa
      const tam = tam0 + (fin.pingoTam - tam0) * e;
      pingo.scale.set(tam, esp, tam);
      pingo.position.y = topo - 0.06 * esp;
      halo.position.set(pingo.position.x, topo + 0.01, pingo.position.z);
      halo.scale.set(tam * 1.9, tam * 1.9, 1);
      halo.material.opacity = 0.55 * (1 - sm(0.7, 1, u));
      sombraPingo.position.set(pingo.position.x - 0.06 * (1 - e), PY + 0.034, pingo.position.z + 0.08 * (1 - e));
      sombraPingo.scale.set(tam * 1.5, tam * 1.5, 1);
      sombraPingo.material.opacity = 0.7 * (1 - sm(0, 0.3, u));
    }
    // o quadrado do DOM entra por cima nos ultimos 4% (mesma cor, mesmo lugar), sem troca seca
    const dom = sm(0.96, 1, u);
    pontoEl.style.opacity = dom > 0.001 ? String(dom) : '0';
    if (u >= 0.9995) { pingo.visible = false; halo.visible = false; sombraPingo.visible = false; }

    // profundidade de campo leve so na aproximacao do bispo (foco no bispo, fundo e primeiro plano suaves)
    if (bokeh) {
      const ap = 0.0105 * sm(R(0.14), R(0.22), p) * (1 - sm(R(0.47), R(0.56), p));
      bokeh.enabled = ap > 0.0004;
      if (bokeh.enabled) {
        foco.copy(heroi.position); foco.y += 0.7;
        bokeh.uniforms.focus.value = camera.position.distanceTo(foco);
        bokeh.uniforms.aperture.value = ap;
      }
      gtao.enabled = true;
    }

    // a sombra e refeita so quando alguma peca (ou o bispo, ao sumir) mudou de lugar: assinatura de todas as pecas
    let sig = matHeroi.opacity.toFixed(2);
    for (const k in pecas) { const q = pecas[k].position; sig += `|${q.x.toFixed(3)},${q.y.toFixed(3)},${q.z.toFixed(3)}`; }
    if (sig !== ultimaAssinatura || window.__sombraSempre) { renderer.shadowMap.needsUpdate = true; ultimaAssinatura = sig; }
    if (composer) composer.render(); else renderer.render(scene, camera);
  }

  function ajustar() {
    // altura util do logo: acima do rodape de contatos (menos a parte transparente do degrade)
    // o logo e a tagline terminam 24 px acima do paragrafo "Chama a gente" (folga do topo do rodape = --pt)
    if (fim) palco.style.setProperty('--fim-h', Math.max(0, fim.offsetHeight - parseFloat(getComputedStyle(fim).paddingTop) + 24) + 'px');
    const r = palco.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    if (composer) {
      composer.setSize(W, H);
      const pr = renderer.getPixelRatio();
      reflexo.getRenderTarget().setSize(Math.round(W * pr * 0.45), Math.round(H * pr * 0.45));
    }
    calcularFinal();
    montarCamera();
    sujo = true;
  }
  let adiar = 0;
  addEventListener('resize', () => { clearTimeout(adiar); adiar = setTimeout(ajustar, 80); });

  ajustar();
  if (congelar !== null) {
    tl.seek(T(congelar));
    prog.p = congelar;
    // aplica os estados da linha do tempo no instante pedido
    tl.pause();
  }
  // timer do anime.js desenha so quando algo mudou (rolagem, resize)
  const timer = createTimer({ onUpdate: () => { if (sujo) { sujo = false; desenhar(); } } });
  // aquecimento: compila os programas de sombreamento com tudo visivel, para nao haver engasgo no meio da rolagem
  pingo.visible = true; halo.visible = true; sombraPingo.visible = true; matHeroi.transparent = true;
  if (bokeh) bokeh.enabled = true;
  renderer.compile(scene, camera);
  desenhar();

  return {
    renderer, scene, camera, tl, estado, prog, movel, composer, fx: { gtao, bokeh, bloom, reflexo, heroi, matHeroi, pingo },
    irPara(p) { tl.seek(T(p)); sujo = true; desenhar(); },
    liberar() { timer.pause(); renderer.dispose(); },
  };
}
