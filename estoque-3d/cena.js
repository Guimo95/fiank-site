// Cena 3D: 6 galpões, uma InstancedMesh com as 4.800 posições, câmera, rótulos e raycast.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const CDS = [
  { sigla: 'MOG', nome: 'Mogi das Cruzes' },
  { sigla: 'SUZ', nome: 'Suzano' },
  { sigla: 'ITQ', nome: 'Itaquaquecetuba' },
  { sigla: 'ARJ', nome: 'Arujá' },
  { sigla: 'BIR', nome: 'Biritiba Mirim' },
  { sigla: 'GRM', nome: 'Guararema' },
];

// Cor do dado + cor de texto que passa 4,5:1 sobre ela. Sem vermelho e sem verde-limão (marca).
// Ocupado é neutro de propósito: as exceções é que devem saltar.
export const STATUS = {
  Ocupado: { cor: '#A9B5BC', texto: '#2B2927' },
  Vazio: { cor: '#DDD3C8', texto: '#2B2927' },
  Ruptura: { cor: '#FF6F59', texto: '#2B2927' },
  Bloqueado: { cor: '#6B3FA0', texto: '#FBF8F4' },
  Avariado: { cor: '#2B2927', texto: '#FBF8F4' },
  'A vencer': { cor: '#E3A92B', texto: '#2B2927' },
};
export const ZONAS = ['Seco', 'Refrigerado', 'Congelado', 'Fracionado'];
const COR_ZONA = { Seco: '#CFC5B9', Refrigerado: '#BCD3DE', Congelado: '#CBC4E2', Fracionado: '#E6D3B0' };

// Segundo canal além da cor: altura, inclinação e marcas por status.
const FORMA = {
  Ocupado: { h: 1 }, Vazio: { h: 0.1 }, Ruptura: { h: 0.3 }, Bloqueado: { h: 1 },
  Avariado: { h: 0.78, rz: 0.2 }, 'A vencer': { h: 1 },
};

// Medidas em metros da cena.
const PASSO_X = 1, PASSO_Y = 0.8, PASSO_Z = 1.7;
const LARG = 0.86, ALT = 0.62, PROF = 0.9, PRANCHA = 0.08;
const NCOR = 8, NPOS = 25, NNIV = 4;
const GX = 38, GZ = 28; // distância entre galpões
const ALT_POSTE = 3.9; // a ruptura ganha uma haste acima das prateleiras, para não sumir atrás das caixas da frente
const PISO_X = NPOS * PASSO_X + 4, PISO_Z = NCOR * PASSO_Z + 4;
const CREME = new THREE.Color('#FBF8F4');
const AREIA = new THREE.Color('#F1EAE2');
const CORAL = '#FF6F59';

const centroCD = (k) => new THREE.Vector3(((k % 3) - 1) * GX, 0, (Math.floor(k / 3) - 0.5) * GZ);
const ZONA_DO_CORREDOR = (c) => ['Seco', 'Seco', 'Seco', 'Seco', 'Refrigerado', 'Refrigerado', 'Congelado', 'Fracionado'][c - 1];

export function criarCena({ host, rotulos, dados, onHover, onPickCD }) {
  const reduzir = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(CREME);
  host.appendChild(renderer.domElement);
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', 'Vista 3D dos seis centros de distribuição. Use a busca e os filtros para explorar os dados.');

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9cfc4, 1.7));
  const sol = new THREE.DirectionalLight(0xffffff, 1.5);
  sol.position.set(-30, 60, 40);
  scene.add(sol);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 600);
  const controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, {
    enableDamping: true, dampingFactor: 0.09, minDistance: 12, maxDistance: 260,
    minPolarAngle: 0.15, maxPolarAngle: Math.PI * 0.46, autoRotateSpeed: 1.4,
  });
  const limite = new THREE.Vector3(GX + PISO_X / 2, 14, GZ + PISO_Z / 2);

  const stats = { renders: 0 };
  let sujo = true;
  const pedirRender = () => { sujo = true; };
  controls.addEventListener('change', pedirRender);

  // ---- Pisos, bordas e prateleiras ----
  const pisos = [];
  CDS.forEach((cd, k) => {
    const c = centroCD(k);
    const mat = new THREE.MeshLambertMaterial({ color: AREIA });
    const piso = new THREE.Mesh(new THREE.BoxGeometry(PISO_X, 0.3, PISO_Z), mat);
    piso.position.set(c.x, -0.15, c.z);
    piso.userData.k = k;
    piso.add(new THREE.LineSegments(new THREE.EdgesGeometry(piso.geometry), new THREE.LineBasicMaterial({ color: '#B9AEA2' })));
    scene.add(piso);
    pisos.push(piso);
  });

  const caixaGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); // origem na base
  const pranchas = new THREE.InstancedMesh(caixaGeo, new THREE.MeshLambertMaterial(), CDS.length * NCOR * NNIV);
  const posPrancha = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), vp = new THREE.Vector3(), vs = new THREE.Vector3();
  const eixoZ = new THREE.Vector3(0, 0, 1), semRot = new THREE.Quaternion();
  let ip = 0;
  CDS.forEach((cd, k) => {
    const c = centroCD(k);
    for (let cor = 1; cor <= NCOR; cor++) {
      for (let niv = 1; niv <= NNIV; niv++) {
        vp.set(c.x, (niv - 1) * PASSO_Y, c.z + (cor - 1 - (NCOR - 1) / 2) * PASSO_Z);
        vs.set(NPOS * PASSO_X + 0.2, PRANCHA, PROF + 0.1);
        pranchas.setMatrixAt(ip, m4.compose(vp, semRot, vs));
        posPrancha.push({ k, zona: ZONA_DO_CORREDOR(cor) });
        ip++;
      }
    }
  });
  scene.add(pranchas);

  // ---- Caixas: uma InstancedMesh, cor por instância; marcas e hastes em malhas à parte ----
  const n = dados.length;
  const caixas = new THREE.InstancedMesh(caixaGeo, new THREE.MeshLambertMaterial(), n);
  const marcas = new THREE.InstancedMesh(caixaGeo, new THREE.MeshLambertMaterial(), n); // laje do vazio, tampa do bloqueado, faixa do a vencer
  const idxRup = dados.map((d, i) => (d.status === 'Ruptura' ? i : -1)).filter((i) => i >= 0);
  const postes = new THREE.InstancedMesh(caixaGeo, new THREE.MeshLambertMaterial({ color: CORAL }), idxRup.length);
  caixas.frustumCulled = marcas.frustumCulled = postes.frustumCulled = false;
  const base = new Float32Array(n * 3);
  const altVis = new Float32Array(n);
  const idxCD = new Uint8Array(n);
  dados.forEach((d, i) => {
    const k = CDS.findIndex((x) => x.sigla === d.cd);
    const c = centroCD(k);
    idxCD[i] = k;
    base[i * 3] = c.x + (d.posicao - 1 - (NPOS - 1) / 2) * PASSO_X;
    base[i * 3 + 1] = (d.nivel - 1) * PASSO_Y + PRANCHA;
    base[i * 3 + 2] = c.z + (d.corredor - 1 - (NCOR - 1) / 2) * PASSO_Z;
  });
  const corCheia = {}, corEsmaecida = {};
  for (const [nome, v] of Object.entries(STATUS)) {
    corCheia[nome] = new THREE.Color(v.cor);
    corEsmaecida[nome] = new THREE.Color(v.cor).lerp(CREME, 0.8);
  }
  const corMarca = { Vazio: new THREE.Color('#8E8378'), Bloqueado: new THREE.Color('#3B2160'), 'A vencer': new THREE.Color('#2B2927') };
  const branco = new THREE.Color('#ffffff');

  let visivel = new Uint8Array(n).fill(1);
  function aplicarMascara() {
    const ativo = new Array(CDS.length).fill(false);
    let ir = 0;
    for (let i = 0; i < n; i++) {
      const d = dados[i], v = visivel[i] === 1, f = FORMA[d.status];
      if (v) ativo[idxCD[i]] = true;
      const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2];
      // Esmaecer = cor puxada para o fundo e caixa menor (sem transparência, sem ordenar).
      const sh = ALT * f.h * (v ? 1 : 0.55);
      altVis[i] = sh;
      vp.set(x, y, z);
      vs.set(LARG * (v ? 1 : 0.7), sh, PROF * (v ? 1 : 0.7));
      q.copy(f.rz && v ? q.setFromAxisAngle(eixoZ, f.rz) : semRot);
      caixas.setMatrixAt(i, m4.compose(vp, q, vs));
      caixas.setColorAt(i, (v ? corCheia : corEsmaecida)[d.status]);

      let mx = 0, my = 0, mz = 0, sx = 0, sy = 0, sz = 0;
      if (v && d.status === 'Vazio') { mx = x; my = y; mz = z; sx = LARG + 0.1; sy = 0.04; sz = PROF + 0.1; }
      else if (v && d.status === 'Bloqueado') { mx = x; my = y + ALT; mz = z; sx = LARG + 0.04; sy = 0.09; sz = PROF + 0.04; }
      else if (v && d.status === 'A vencer') { mx = x; my = y + ALT * 0.42; mz = z; sx = LARG + 0.07; sy = 0.1; sz = PROF + 0.07; }
      vp.set(mx, my, mz); vs.set(sx, sy, sz);
      marcas.setMatrixAt(i, m4.compose(vp, semRot, vs));
      marcas.setColorAt(i, corMarca[d.status] || branco);

      if (d.status === 'Ruptura') {
        vp.set(x, y, z); vs.set(v ? 0.22 : 0, v ? ALT_POSTE - y : 0, v ? 0.22 : 0);
        postes.setMatrixAt(ir++, m4.compose(vp, semRot, vs));
      }
    }
    for (const o of [caixas, marcas, postes]) { o.instanceMatrix.needsUpdate = true; o.instanceColor && (o.instanceColor.needsUpdate = true); }
    pisos.forEach((p, k) => p.material.color.copy(AREIA).lerp(CREME, ativo[k] ? 0 : 0.7));
    posPrancha.forEach((p, i) => pranchas.setColorAt(i, new THREE.Color(COR_ZONA[p.zona]).lerp(CREME, ativo[p.k] ? 0 : 0.8)));
    pranchas.instanceColor.needsUpdate = true;
    rotulosEl.forEach((el, k) => el.classList.toggle('esmaecido', !ativo[k]));
    pedirRender();
  }
  scene.add(caixas, marcas, postes);

  // Contorno coral com halo creme na caixa sob o cursor.
  const contorno = new THREE.LineSegments(new THREE.EdgesGeometry(caixaGeo), new THREE.LineBasicMaterial({ color: CORAL, depthTest: false }));
  const halo = new THREE.Mesh(caixaGeo, new THREE.MeshBasicMaterial({ color: CREME, side: THREE.BackSide }));
  for (const o of [contorno, halo]) { o.matrixAutoUpdate = false; o.visible = false; o.frustumCulled = false; scene.add(o); }
  contorno.renderOrder = 3;
  const tA = new THREE.Matrix4(), tB = new THREE.Matrix4(), tC = new THREE.Matrix4();

  // ---- Rótulos HTML ----
  const ocup = CDS.map((cd) => {
    const sub = dados.filter((d) => d.cd === cd.sigla);
    return Math.round((100 * sub.filter((d) => d.status !== 'Vazio').length) / sub.length);
  });
  const rotulosEl = CDS.map((cd, k) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'rotulo';
    el.innerHTML = `<b data-s="${cd.sigla}">${cd.nome}</b><span>${ocup[k]}%<i> de ocupação</i></span>`;
    el.addEventListener('click', () => onPickCD(cd.sigla));
    rotulos.appendChild(el);
    return el;
  });
  const v3 = new THREE.Vector3();
  let retrato = false;
  function posicionarRotulos() {
    const w = host.clientWidth, h = host.clientHeight;
    rotulosEl.forEach((el, k) => {
      const c = centroCD(k);
      // Fora do piso, acima da borda que fica no alto da tela (traseira, ou a de -x com o celular em pé).
      if (retrato) v3.set(c.x - PISO_X / 2 - 0.4, 0, c.z); else v3.set(c.x, 0, c.z - PISO_Z / 2 - 0.4);
      v3.project(camera);
      el.style.visibility = v3.z > 1 ? 'hidden' : 'visible';
      el.style.transform = `translate(${((v3.x + 1) / 2) * w}px, ${((1 - v3.y) / 2) * h}px) translate(-50%, -100%)`;
    });
  }

  // ---- Câmera ----
  let tween = null;
  const tmpCam = new THREE.PerspectiveCamera();
  // Enquadra a caixa que envolve a cena (mais os rótulos) na tela: acha distância e centro por tentativas.
  function enquadrar(meiaX, meiaZ, centro) {
    const ret = camera.aspect < 1.2; // celular em pé: o eixo longo da cena vira vertical
    const elev = ret ? 1.2 : 1.05, az = ret ? Math.PI / 2 : 0;
    const dir = new THREE.Vector3(Math.cos(elev) * Math.sin(az), Math.sin(elev), Math.cos(elev) * Math.cos(az));
    Object.assign(tmpCam, { fov: camera.fov, aspect: camera.aspect, near: 0.5, far: 600 });
    tmpCam.updateProjectionMatrix();
    const pts = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const fundo = ret ? sx < 0 : sz < 0;
      for (const y of fundo ? [0, ALT_POSTE, ALT_POSTE + (ret ? 7 : 3.5)] : [0, ALT_POSTE]) pts.push(new THREE.Vector3(centro.x + sx * meiaX, y, centro.z + sz * meiaZ));
    }
    const alvo = centro.clone(), v = new THREE.Vector3(), dr = new THREE.Vector3(), up = new THREE.Vector3();
    const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), th = tv * camera.aspect;
    let d = 80;
    for (let it = 0; it < 14; it++) {
      tmpCam.position.copy(alvo).addScaledVector(dir, d);
      tmpCam.lookAt(alvo);
      tmpCam.updateMatrixWorld();
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const p of pts) { v.copy(p).project(tmpCam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      dr.setFromMatrixColumn(tmpCam.matrixWorld, 0);
      up.setFromMatrixColumn(tmpCam.matrixWorld, 1);
      alvo.addScaledVector(dr, ((x0 + x1) / 2) * d * th).addScaledVector(up, ((y0 + y1) / 2) * d * tv);
      d *= Math.max((x1 - x0) / 2, (y1 - y0) / 2) / 0.95;
    }
    return { pos: alvo.clone().addScaledVector(dir, d), alvo };
  }
  const visaoGeralAlvo = () => enquadrar(GX + PISO_X / 2, GZ / 2 + PISO_Z / 2, new THREE.Vector3(0, 0, 0));
  const visaoCDAlvo = (k) => enquadrar(PISO_X / 2, PISO_Z / 2, centroCD(k));
  let visaoAtual = { tipo: 'geral' };
  let manual = false; // true depois que a pessoa mexe na câmera: aí o redimensionar não reenquadra
  controls.addEventListener('start', () => { manual = true; });
  function irPara(v, instantaneo = false) {
    const dur = instantaneo || reduzir ? 0 : 900;
    if (dur === 0) {
      camera.position.copy(v.pos); controls.target.copy(v.alvo); controls.update(); pedirRender(); tween = null; return;
    }
    tween = { t0: performance.now(), dur, p0: camera.position.clone(), a0: controls.target.clone(), p1: v.pos, a1: v.alvo };
  }
  const suave = (t) => 1 - Math.pow(1 - t, 3);

  function visao(tipo, k, instantaneo) {
    visaoAtual = { tipo, k };
    manual = false;
    irPara(tipo === 'cd' ? visaoCDAlvo(k) : visaoGeralAlvo(), instantaneo);
  }

  function zoom(f) {
    const dir = camera.position.clone().sub(controls.target);
    const d = THREE.MathUtils.clamp(dir.length() * f, controls.minDistance, controls.maxDistance);
    irPara({ pos: controls.target.clone().add(dir.setLength(d)), alvo: controls.target.clone() });
  }

  // ---- Interação ----
  const el = renderer.domElement;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pegar(cx, cy) {
    const r = el.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    for (const h of ray.intersectObjects([caixas, postes, ...pisos], false)) {
      if (h.object === caixas || h.object === postes) {
        const i = h.object === postes ? idxRup[h.instanceId] : h.instanceId;
        if (visivel[i]) return { i, k: idxCD[i] };
        continue;
      }
      return { k: h.object.userData.k };
    }
    return null;
  }
  function marcar(i) {
    if (i < 0) { if (contorno.visible) { contorno.visible = halo.visible = false; pedirRender(); } return; }
    caixas.getMatrixAt(i, contorno.matrix);
    halo.matrix.copy(contorno.matrix)
      .multiply(tA.makeTranslation(0, 0.5, 0)).multiply(tB.makeScale(1.3, 1.3, 1.3)).multiply(tC.makeTranslation(0, -0.5, 0));
    contorno.matrixWorldNeedsUpdate = halo.matrixWorldNeedsUpdate = true;
    contorno.visible = halo.visible = true;
    pedirRender();
  }

  let ultimo = 0;
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || e.buttons) return;
    const agora = performance.now();
    if (agora - ultimo < 40) return; // limita o raycast a ~25 por segundo
    ultimo = agora;
    const h = pegar(e.clientX, e.clientY);
    const i = h && h.i !== undefined ? h.i : -1;
    marcar(i);
    onHover(i, e.clientX, e.clientY, false);
  });
  el.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') { marcar(-1); onHover(-1); } }); // no toque o cartão fica até o próximo toque

  let inicio = null;
  el.addEventListener('pointerdown', (e) => { inicio = { x: e.clientX, y: e.clientY }; });
  el.addEventListener('pointerup', (e) => {
    if (!inicio || Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > 6) return; // foi arrasto
    inicio = null;
    const h = pegar(e.clientX, e.clientY);
    if (h) onPickCD(CDS[h.k].sigla);
    if (e.pointerType === 'touch') {
      const i = h && h.i !== undefined ? h.i : -1;
      marcar(i);
      onHover(i, e.clientX, e.clientY, true);
    }
  });

  // ---- Tamanho ----
  let retratoAntes = null;
  function redimensionar() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    retrato = camera.aspect < 1.2;
    if (retratoAntes !== retrato || !manual) { // primeira vez, virou o celular ou o painel mudou de altura: reenquadra sem animar
      retratoAntes = retrato;
      visao(visaoAtual.tipo, visaoAtual.k, true);
    }
    pedirRender();
  }
  new ResizeObserver(redimensionar).observe(host);

  // ---- Laço: só desenha quando algo mudou ----
  function quadro(agora) {
    requestAnimationFrame(quadro);
    if (tween) {
      const t = Math.min(1, (agora - tween.t0) / tween.dur), e = suave(t);
      camera.position.lerpVectors(tween.p0, tween.p1, e);
      controls.target.lerpVectors(tween.a0, tween.a1, e);
      if (t >= 1) tween = null;
      sujo = true;
    }
    if (controls.update()) sujo = true;
    const t = controls.target.clone().clamp(limite.clone().negate(), limite);
    if (t.distanceTo(controls.target) > 0) { // mantém o alvo dentro dos limites sem mudar o ângulo
      camera.position.add(t.clone().sub(controls.target));
      controls.target.copy(t);
      sujo = true;
    }
    if (!sujo) return;
    sujo = false;
    posicionarRotulos();
    renderer.render(scene, camera);
    stats.renders++;
  }

  aplicarMascara();
  redimensionar();
  requestAnimationFrame(quadro);

  return {
    stats, renderer, camera,
    setMascara(m) { visivel = m; aplicarMascara(); },
    focarCD(sigla) { sigla ? visao('cd', CDS.findIndex((c) => c.sigla === sigla)) : visao('geral'); },
    visaoGeral() { visao('geral'); },
    zoom,
    alternarGiro() { controls.autoRotate = !controls.autoRotate; pedirRender(); return controls.autoRotate; },
    esconderContorno() { marcar(-1); },
    // Posição de uma caixa (ou do meio da haste da ruptura) na tela, em pixels da janela. Usado pelo teste automático.
    posTela(i, haste = false) {
      v3.set(base[i * 3], haste ? 3.4 : base[i * 3 + 1] + altVis[i] / 2, base[i * 3 + 2]).project(camera);
      const r = el.getBoundingClientRect();
      return { x: r.left + ((v3.x + 1) / 2) * r.width, y: r.top + ((1 - v3.y) / 2) * r.height, atras: v3.z > 1 };
    },
    emMovimento: () => !!tween || controls.autoRotate,
  };
}
