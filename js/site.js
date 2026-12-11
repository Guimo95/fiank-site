// Comportamento fora da cena: barra fixa (WhatsApp coral so no fim), "Pular animacao" e a pagina ampliada (codigo do portfolio, guardado).
(function () {
  const html = document.documentElement;
  const reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const barra = document.querySelector('.barra');
  const gatilho = document.getElementById('gatilho');
  const fimEstatico = document.getElementById('fim-estatico');
  const pular = document.querySelector('.barra-pular');
  html.classList.add('js');

  const semCena = () => html.classList.contains('sem-cena');

  // fase da barra: "cena" enquanto a animacao roda; "site" quando o logo fecha e os contatos aparecem
  function fase() {
    let fim;
    if (semCena()) {
      fim = fimEstatico ? fimEstatico.getBoundingClientRect().top < innerHeight * 0.85 : true;
    } else if (html.classList.contains('congelado')) {
      fim = parseFloat(new URLSearchParams(location.search).get('p')) >= 0.98; // modo captura (?p=)
    } else {
      const total = gatilho.offsetHeight - innerHeight;
      fim = scrollY >= total * 0.98;
    }
    barra.dataset.fase = fim ? 'site' : 'cena';
  }
  let raf = 0;
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; fase(); }); }, { passive: true });
  addEventListener('resize', fase);
  fase();
  new MutationObserver(fase).observe(html, { attributes: true, attributeFilter: ['class'] });


  // Previa do painel (caixa "Dados e paineis"): o video so baixa e toca com a caixa visivel e pausa ao sair;
  // toca tambem com movimento reduzido (decisao de 10/12/2026). Fora de vista, os links ficam inertes (a caixa da cena so some por opacidade).
  document.querySelectorAll('.cx-painel').forEach((bloco) => {
    const video = bloco.querySelector('video');
    const caixa = bloco.closest('.caixa');
    const emCena = !caixa.closest('.cx-estaticas');
    let ativo = null;
    function medir() {
      const r = bloco.getBoundingClientRect();
      const dentro = r.width > 0 && r.top < innerHeight * 0.85 && r.bottom > innerHeight * 0.15;
      const vis = dentro && (!emCena || parseFloat(getComputedStyle(caixa).opacity) > 0.6);
      if (vis === ativo) return;
      ativo = vis;
      if (emCena) bloco.inert = !vis;
      // o video toca tambem com movimento reduzido no sistema (mesma decisao da cena, 09/12/2026): e mudo, em loop e decorativo
      if (vis) { video.muted = true; const p = video.play(); if (p && p.catch) p.catch(() => {}); } else video.pause();
    }
    let t = 0;
    const agendar = () => { if (!t) t = requestAnimationFrame(() => { t = 0; medir(); }); };
    addEventListener('scroll', agendar, { passive: true });
    addEventListener('resize', agendar);
    document.addEventListener('cena-atualizou', agendar);
    document.addEventListener('visibilitychange', () => { if (document.hidden) { video.pause(); ativo = null; } else medir(); });
    medir();
  });

  // Baloes de texto: em telas de mesa cada balao encolhe ate a linha mais larga do texto (a largura do CSS e so o maximo),
  // para nao sobrar vazio a direita. O text-wrap:balance do CSS refaz as quebras na largura nova. No celular o balao ocupa a largura toda.
  function encaixarBaloes() {
    const mesa = matchMedia('(min-width: 761px)').matches;
    document.querySelectorAll('.cx-caixas .caixa, .cx-estaticas .caixa').forEach((c) => {
      c.style.width = '';
      if (!mesa || c.classList.contains('cx-frente-painel')) return;
      const alvos = c.querySelectorAll('h2, .cx-fecho-t, .cx-lista li, .cx-dor, .cx-custo > span:last-child');
      if (!alvos.length) return;
      const cs = getComputedStyle(c);
      const px = (v) => parseFloat(v) || 0;
      const esq = c.getBoundingClientRect().left + px(cs.paddingLeft) + px(cs.borderLeftWidth);
      let max = 0;
      alvos.forEach((el) => { const r = document.createRange(); r.selectNodeContents(el); for (const q of r.getClientRects()) max = Math.max(max, q.right - esq); });
      c.querySelectorAll('.cx-sites li').forEach((li) => { // linha do exemplo: nome e segmento lado a lado
        const f = [...li.children]; max = Math.max(max, f.reduce((t, e) => t + e.getBoundingClientRect().width, 0) + 12 * (f.length - 1));
      });
      const w = Math.ceil(max) + px(cs.paddingLeft) + px(cs.paddingRight) + px(cs.borderLeftWidth) + px(cs.borderRightWidth) + 2;
      if (w < c.offsetWidth) c.style.width = w + 'px';
    });
  }
  let tEnc = 0;
  addEventListener('resize', () => { clearTimeout(tEnc); tEnc = setTimeout(encaixarBaloes, 80); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(encaixarBaloes);
  encaixarBaloes();

  // Cortina: escurece a tela, salta a rolagem sem percorrer a animacao e clareia de novo (pular e voltar)
  const cortina = document.createElement('div');
  cortina.className = 'cortina'; cortina.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cortina);
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const quadros = (n) => new Promise((r) => { const f = () => (--n <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  async function saltar(y) {
    if (reduzido) { window.scrollTo({ top: y, behavior: 'auto' }); return; }
    cortina.classList.add('fechada');
    await esperar(420);
    const sb = html.style.scrollBehavior; html.style.scrollBehavior = 'auto';
    window.scrollTo({ top: y, behavior: 'auto' });
    html.style.scrollBehavior = sb;
    await quadros(4); // a cena se redesenha na posicao nova antes de aparecer
    cortina.classList.remove('fechada');
  }

  // "Pular animacao": vai para o logo final e os contatos
  pular.addEventListener('click', async (e) => {
    e.preventDefault();
    if (semCena()) {
      if (fimEstatico) fimEstatico.scrollIntoView({ behavior: reduzido ? 'auto' : 'smooth', block: 'start' });
      return;
    }
    await saltar(document.querySelector('.cena').getBoundingClientRect().bottom + scrollY - innerHeight); // fim da cena: ali o rodape ja esta ativo (rodada 5); a secao Diagnostico vem depois
    let n = 0; // o foco vai para o botao do WhatsApp assim que os contatos deixam de estar inertes
    const t = setInterval(() => {
      const a = document.querySelector('.palco .cx-fim .botao-wa');
      if (a && !a.closest('[inert]')) { a.focus({ preventScroll: true }); clearInterval(t); } else if (++n > 40) clearInterval(t);
    }, 100);
  });

  // "Voltar ao inicio": mesma cortina, de volta ao topo
  const voltar = document.querySelector('.barra-voltar');
  if (voltar) voltar.addEventListener('click', async (e) => {
    e.preventDefault();
    if (semCena() || scrollY < 4) window.scrollTo({ top: 0, behavior: 'auto' });
    else await saltar(0);
    document.querySelector('.barra-logo').focus({ preventScroll: true }); // o link some quando a barra volta a fase da cena
  });

  // pagina ampliada (portfolio fora do fluxo por enquanto; o codigo fica para quando voltar)
  const dlg = document.getElementById('ampliada');
  if (!dlg) return;
  const rolagem = dlg.querySelector('.ampliada-rolagem');
  const titulo = document.getElementById('ampliada-titulo');
  const TITULOS = { diagnostico: 'Relatório do diagnóstico, exemplo', proposta: 'Proposta, exemplo', relatorio: 'Relatório mensal, exemplo' };
  let origem = null;
  function abrir(chave, gatilhoBotao) {
    origem = gatilhoBotao;
    rolagem.replaceChildren();
    document.querySelectorAll(`button.papel[data-abrir="${chave}"] img`).forEach((mini) => {
      const grande = document.createElement('img');
      const cands = mini.getAttribute('srcset').split(',').map((s) => s.trim().split(' '));
      grande.src = cands[cands.length - 1][0];
      grande.alt = mini.alt;
      grande.width = mini.width; grande.height = mini.height;
      rolagem.appendChild(grande);
    });
    titulo.textContent = TITULOS[chave] || 'Página inteira';
    dlg.showModal();
    rolagem.scrollTop = 0;
  }
  document.querySelectorAll('[data-abrir]').forEach((b) => b.addEventListener('click', () => abrir(b.dataset.abrir, b)));
  dlg.querySelector('[data-fechar]').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { rolagem.replaceChildren(); if (origem) origem.focus(); });
})();
