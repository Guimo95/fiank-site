// Camera por quadros-chave com interpolacao de Hermite (velocidade continua entre os quadros).
// Cada quadro: { t, p:[x,y,z] posicao, l:[x,y,z] alvo do olhar, f: campo de visao em graus, hold: true para parar suave }.
// t e a fracao da rolagem (0 a 1).

function tangentes(kfs, chave) {
  const n = kfs.length;
  const m = [];
  for (let i = 0; i < n; i++) {
    const k = kfs[i];
    if (k.hold || i === 0 || i === n - 1) { m.push(null); continue; }
    const a = kfs[i - 1];
    const b = kfs[i + 1];
    const dt = b.t - a.t;
    const v = chave(b).map((x, j) => (x - chave(a)[j]) / dt);
    m.push(v);
  }
  return m;
}

function hermite(p0, p1, m0, m1, dt, u) {
  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  return p0.map((_, j) => h00 * p0[j] + h10 * (m0 ? m0[j] : 0) * dt + h01 * p1[j] + h11 * (m1 ? m1[j] : 0) * dt);
}

export function criarCamera(kfs) {
  const tp = tangentes(kfs, (k) => k.p);
  const tl = tangentes(kfs, (k) => k.l);
  const tf = tangentes(kfs, (k) => [k.f]);
  return function amostrar(t, saida) {
    let i = 0;
    while (i < kfs.length - 2 && t > kfs[i + 1].t) i++;
    const a = kfs[i];
    const b = kfs[i + 1];
    const dt = b.t - a.t;
    const u = Math.min(1, Math.max(0, (t - a.t) / dt));
    if (a.lin) { // trecho linear: velocidade constante (giro uniforme)
      const mix = (x, y) => x.map((v, j) => v + (y[j] - v) * u);
      saida.p = mix(a.p, b.p);
      // o olhar gira com velocidade angular constante: direcao por slerp, distancia ao alvo por mistura linear
      const va = a.l.map((v, j) => v - a.p[j]);
      const vb = b.l.map((v, j) => v - b.p[j]);
      const na = Math.hypot(...va);
      const nb = Math.hypot(...vb);
      const ua = va.map((v) => v / na);
      const ub = vb.map((v) => v / nb);
      const cosw = Math.min(1, Math.max(-1, ua[0] * ub[0] + ua[1] * ub[1] + ua[2] * ub[2]));
      const w = Math.acos(cosw);
      const sw = Math.sin(w) || 1;
      const ka = w < 1e-4 ? 1 - u : Math.sin((1 - u) * w) / sw;
      const kb = w < 1e-4 ? u : Math.sin(u * w) / sw;
      const dir = ua.map((v, j) => v * ka + ub[j] * kb);
      const dn = na + (nb - na) * u;
      saida.l = saida.p.map((v, j) => v + dir[j] * dn);
      saida.f = a.f + (b.f - a.f) * u;
      return saida;
    }
    const p = hermite(a.p, b.p, tp[i], tp[i + 1], dt, u);
    const l = hermite(a.l, b.l, tl[i], tl[i + 1], dt, u);
    const f = hermite([a.f], [b.f], tf[i], tf[i + 1], dt, u)[0];
    saida.p = p;
    saida.l = l;
    saida.f = f;
    return saida;
  };
}
