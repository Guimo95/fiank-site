// Entrada. Decide entre a cena 3D dirigida pela rolagem e a reserva de imagens paradas.
const html = document.documentElement;
const params = new URLSearchParams(location.search);

function semCena(motivo) {
  html.classList.add('sem-cena');
  console.info('[cena] reserva de imagens:', motivo);
}

// tela de carga (embutida no index): some quando a cena esta pronta, com erro ou na reserva sem WebGL2
const fimCarga = () => window.fimCarga && window.fimCarga();

function temWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
  } catch (e) {
    return false;
  }
}

// 09/12/2026: a cena roda tambem com movimento reduzido no sistema (decisao do Guilherme); as imagens so ficam para quem nao tem WebGL2
if (!temWebGL()) {
  semCena('sem WebGL2');
  fimCarga();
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
    fimCarga();
  } catch (e) {
    console.error(e);
    semCena('erro ao iniciar a cena: ' + e.message);
    window.__pronto = true;
    fimCarga();
  }
}
