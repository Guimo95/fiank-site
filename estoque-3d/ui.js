// Interface: filtros, KPIs, tooltip. Entrada da página; a cena fica em cena.js.
import { criarCena, CDS, STATUS, ZONAS } from './cena.js';

const $ = (s) => document.querySelector(s);
const fmt = new Intl.NumberFormat('pt-BR');
const pct = (a, b) => (b ? `${(100 * a / b).toFixed(1).replace('.', ',')}%` : '0,0%');
const semAcento = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dataBR = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const STATUS_NOMES = Object.keys(STATUS);
const REF = Date.UTC(2026, 11, 5); // data de referência dos dados fictícios (a mesma do gerar_dados.py)
const diasAte = (iso) => Math.round((Date.parse(iso) - REF) / 864e5);
const movel = matchMedia('(max-width: 720px)');
const ponto = (cor) => `<i class="pt${cor ? '' : ' vaz'}" ${cor ? `style="background:${cor}"` : ''}></i>`;

const dados = await (await fetch('dados/posicoes.json')).json();
const palha = dados.map((d) => semAcento(`${d.endereco} ${d.sku} ${d.produto} ${d.motivo}`));
const nomeCD = Object.fromEntries(CDS.map((c) => [c.sigla, `${c.nome} (${c.sigla})`]));

const estado = { cd: null, status: new Set(), zona: new Set(), q: '' };
const tip = $('#tip');

const cena = criarCena({
  host: $('#cena'), rotulos: $('#rotulos'), dados,
  onHover: mostrarTip,
  onPickCD: (sigla) => { if (estado.cd !== sigla) definirCD(sigla); },
});

// ---- Tooltip: flutua no desktop; no celular é um painel fixo na base do palco ----
function mostrarTip(i, cx, cy, toque) {
  if (i < 0) {
    if (movel.matches) tip.innerHTML = '<p class="tip-dica">Toque numa caixa para ver endereço, produto, validade e alerta.</p>';
    else tip.hidden = true;
    return;
  }
  const d = dados[i], st = STATUS[d.status], vazio = d.status === 'Vazio';
  const campos = [
    ['Unidade', nomeCD[d.cd]],
    ['Localização', `${d.zona} · Corredor ${String(d.corredor).padStart(2, '0')} · Posição ${String(d.posicao).padStart(2, '0')} · Nível ${d.nivel}`],
    ['Produto', vazio ? 'Sem produto' : d.produto],
    ['SKU', vazio ? 'Não se aplica' : d.sku],
    ['Quantidade', `${fmt.format(d.quantidade)} un`],
    ['Validade', d.validade ? dataBR(d.validade) : 'Não se aplica'],
    ['Alerta', d.alerta],
  ];
  if (d.motivo) campos.push(['Motivo', d.motivo]);
  const topo = `<div class="tip-topo"><strong>${esc(d.endereco)}</strong>
      <span class="selo" style="background:${st.cor};color:${st.texto}">${esc(d.status)}</span></div>`;
  if (movel.matches) {
    // ordem pensada para 2 colunas: Unidade|Alerta, Localização, Produto|SKU, Quantidade|Validade, Motivo
    const ordem = ['Unidade', 'Alerta', 'Localização', 'Produto', 'SKU', 'Quantidade', 'Validade', 'Motivo'];
    const por = Object.fromEntries(campos);
    tip.innerHTML = `${topo}<dl>${ordem.filter((r) => por[r]).map((r) =>
      `<div class="cel${r === 'Localização' || r === 'Motivo' ? ' l' : ''}"><dt>${r}</dt><dd>${esc(por[r])}</dd></div>`).join('')}</dl>`;
    tip.hidden = false;
    return;
  }
  tip.innerHTML = `${topo}<dl>${campos.map(([r, v]) => `<dt>${r}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
  tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight, m = 8;
  const pal = $('.palco').getBoundingClientRect(); // a tooltip não sai da área do palco (nem cobre o rodapé)
  let x = cx + 16, y = cy + 16;
  if (x + w > pal.right - m) x = cx - w - 16;
  x = Math.max(pal.left + m, Math.min(x, pal.right - w - m));
  y = Math.max(pal.top + m, Math.min(y, pal.bottom - h - m));
  tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}

// ---- Filtros e KPIs ----
function recalcular() {
  const q = semAcento(estado.q.trim());
  const mask = new Uint8Array(dados.length);
  const porStatus = Object.fromEntries(STATUS_NOMES.map((s) => [s, 0]));
  const porZona = Object.fromEntries(ZONAS.map((z) => [z, 0]));
  const k = { n: 0, ocup: 0, rup: 0, bloq: 0, venc: 0, crit: 0, proxVenc: null };
  dados.forEach((d, i) => {
    const mq = !q || palha[i].includes(q);
    const mc = !estado.cd || d.cd === estado.cd;
    const ms = !estado.status.size || estado.status.has(d.status);
    const mz = !estado.zona.size || estado.zona.has(d.zona);
    if (mc && mz && mq) porStatus[d.status]++;
    if (mc && ms && mq) porZona[d.zona]++;
    if (!(mc && ms && mz && mq)) return;
    mask[i] = 1;
    k.n++;
    if (d.status !== 'Vazio') k.ocup++;
    if (d.status === 'Ruptura') k.rup++;
    if (d.status === 'Bloqueado' || d.status === 'Avariado') k.bloq++;
    if (d.status === 'A vencer') {
      k.venc++;
      const dias = diasAte(d.validade);
      if (k.proxVenc === null || dias < k.proxVenc) k.proxVenc = dias;
    }
    if (d.alerta === 'Crítico') k.crit++;
  });
  cena.setMascara(mask);
  if (movel.matches) mostrarTip(-1); // o painel fixo não pode mostrar caixa de um filtro anterior
  desenharKPIs(k);
  desenharChips(porStatus, porZona);
  const ativos = estado.status.size + estado.zona.size + (estado.cd ? 1 : 0) + (estado.q ? 1 : 0);
  $('#limpar').disabled = !ativos;
  $('#b-filtros').textContent = ativos ? `Filtros (${ativos})` : 'Filtros';
  window.__estoque3d.kpis = k;
}

function desenharKPIs(k) {
  const dias = k.proxVenc === null ? '' : ` · próximo em ${k.proxVenc} ${k.proxVenc === 1 ? 'dia' : 'dias'}`;
  const cards = [
    ['Posições', fmt.format(k.n), `${pct(k.n, dados.length)} do total`, [STATUS.Vazio.cor]],
    ['Ocupação', pct(k.ocup, k.n), `${fmt.format(k.ocup)} posições ocupadas`, [STATUS.Ocupado.cor]],
    ['Rupturas', fmt.format(k.rup), `${pct(k.rup, k.n)} das posições`, [STATUS.Ruptura.cor]],
    ['Bloqueados + avariados', fmt.format(k.bloq), `${pct(k.bloq, k.n)} das posições`, [STATUS.Bloqueado.cor, STATUS.Avariado.cor]],
    ['A vencer', fmt.format(k.venc), `${pct(k.venc, k.n)}${dias}`, [STATUS['A vencer'].cor]],
    ['Críticos', fmt.format(k.crit), `${pct(k.crit, k.n)} das posições`, [null]], // alerta, não status: círculo vazado
  ];
  $('#kpis').innerHTML = cards.map(([r, v, s, cores]) =>
    `<div class="kpi"><span class="kpi-rot">${cores.map(ponto).join('')}${r}</span><strong class="kpi-val">${v}</strong><span class="kpi-sub">${s}</span></div>`).join('');
}

function chip(texto, ativo, attrs, extra = '', fim = '') {
  return `<button type="button" class="chip" aria-pressed="${ativo}" ${attrs}>${extra}<span>${esc(texto)}</span>${fim}</button>`;
}
function desenharChips(porStatus, porZona) {
  const foco = document.activeElement?.closest?.('.chip'); // mantém o foco do teclado após redesenhar
  const chave = foco && (foco.dataset.cd ? `[data-cd="${foco.dataset.cd}"]` : foco.dataset.status ? `[data-status="${foco.dataset.status}"]` : `[data-zona="${foco.dataset.zona}"]`);
  $('#chips-cd').innerHTML = CDS.map((c) => chip(c.sigla, estado.cd === c.sigla, `data-cd="${c.sigla}" title="${esc(c.nome)}"`)).join('');
  $('#chips-status').innerHTML = STATUS_NOMES.map((s) =>
    chip(s, estado.status.has(s), `data-status="${esc(s)}"`, ponto(STATUS[s].cor), `<em>${fmt.format(porStatus[s])}</em>`)).join('');
  $('#chips-zona').innerHTML = ZONAS.map((z) =>
    chip(z, estado.zona.has(z), `data-zona="${z}"`, '', `<em>${fmt.format(porZona[z])}</em>`)).join('');
  if (chave) document.querySelector(`.chip${chave}`)?.focus();
}

function alternar(conjunto, valor) { conjunto.has(valor) ? conjunto.delete(valor) : conjunto.add(valor); recalcular(); }
function definirCD(sigla) {
  estado.cd = estado.cd === sigla ? null : sigla;
  cena.focarCD(estado.cd);
  recalcular();
}
function visaoGeral() { estado.cd = null; cena.visaoGeral(); recalcular(); }

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-cd],[data-status],[data-zona]');
  if (!b) return;
  if (b.dataset.cd) definirCD(b.dataset.cd);
  else if (b.dataset.status) alternar(estado.status, b.dataset.status);
  else alternar(estado.zona, b.dataset.zona);
});
$('#limpar').addEventListener('click', () => {
  estado.status.clear(); estado.zona.clear(); estado.q = ''; $('#busca').value = '';
  visaoGeral();
});
let espera;
$('#busca').addEventListener('input', (e) => {
  clearTimeout(espera);
  espera = setTimeout(() => { estado.q = e.target.value; recalcular(); }, 120);
});
$('#b-filtros').addEventListener('click', (e) => {
  const aberto = $('#filtros').classList.toggle('aberto');
  e.currentTarget.setAttribute('aria-expanded', aberto);
});

// ---- Botões da cena ----
$('#b-geral').addEventListener('click', visaoGeral);
$('#b-mais').addEventListener('click', () => cena.zoom(0.75));
$('#b-menos').addEventListener('click', () => cena.zoom(1.33));
$('#b-girar').addEventListener('click', (e) => e.currentTarget.setAttribute('aria-pressed', cena.alternarGiro()));
document.addEventListener('pointerdown', (e) => {
  if (movel.matches || e.target.closest('#cena')) return; // no celular o painel fica
  tip.hidden = true; cena.esconderContorno();
});

// Legenda de status (vista no celular, onde os chips ficam recolhidos).
$('#legenda').innerHTML = STATUS_NOMES.map((s) => `<span>${ponto(STATUS[s].cor)}${s}</span>`).join('');
if (movel.matches) { $('#busca').placeholder = 'Buscar'; mostrarTip(-1); }

// Ganchos para o teste automático (Playwright).
window.__estoque3d = { dados, cena, estado, kpis: null };
recalcular();
