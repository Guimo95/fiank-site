// Entrada. Decide entre a cena 3D dirigida pela rolagem e a reserva de imagens paradas.
const html = document.documentElement;
const params = new URLSearchParams(location.search);
const reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches && !params.has('movimento');

function semCena(motivo) {
  html.classList.add('sem-cena');
  console.info('[cena] reserva de imagens:', motivo);
}

function temWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
  } catch (e) {
    return false;
  }
}

if (reduzido) {
  // CSS ja mostra as imagens; nada de JS de cena, nada de rolagem dirigindo.
  console.info('[cena] movimento reduzido: sequencia de imagens');
} else if (!temWebGL()) {
  semCena('sem WebGL2');
} else {
  try {
    const { criarCena } = await import('./cena.js');
    const congelar = params.has('p') ? Math.min(1, Math.max(0, parseFloat(params.get('p')))) : null;
    if (congelar !== null) html.classList.add('congelado');
    const cena = await criarCena({
      canvas: document.getElementById('c'),
      palco: document.querySelector('.palco'),
      secao: document.getElementById('gatilho'),
      ponto: document.getElementById('ponto'),
      congelar,
      forcarQualidade: params.get('q'),
    });
    window.__cena = cena;
    window.__pronto = true;
  } catch (e) {
    console.error(e);
    semCena('erro ao iniciar a cena: ' + e.message);
    window.__pronto = true;
  }
}
if (reduzido) window.__pronto = true;
