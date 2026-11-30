/* Sistema Pesqueiro LG · uso interno da equipe */
(function () {
  const CFG = window.PLG_CONFIG || {};
  const DD = window.PLG_DADOS;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const $vista = $('#vista');
  const $gaveta = $('#gaveta');
  const $gFundo = $('#gavetaFundo');

  const est = {
    dados: null, vista: 'pedidos', filtroArea: 'todos', filtroCmd: 'abertas', comandaAberta: null,
    novosVistos: null, somLigado: true, qrSel: null, formaPag: 'pix'
  };

  /* ---------- utilidades ---------- */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  const minutos = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso)) / 60000));
  const desde = (iso) => { const m = minutos(iso); return m < 1 ? 'agora' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); };
  const qtdTxt = (i) => i.unidade === 'kg' ? String(i.qtd).replace('.', ',') + ' kg' : i.qtd + 'x';
  const num = (s) => Number(String(s).replace(/\./g, '').replace(',', '.')) || 0;
  const numKg = (s) => Number(String(s).replace(',', '.')) || 0;

  function aviso(t, erro) {
    const a = $('#aviso'); a.textContent = t; a.className = 'aviso' + (erro ? ' erro' : ''); a.hidden = false;
    clearTimeout(aviso.t); aviso.t = setTimeout(() => { a.hidden = true; }, 3000);
  }
  function ponto(id) { return (est.dados && est.dados.pontos.find((p) => p.id === id)) || { id: id, nome: id, area: 'lago' }; }
  function etqPonto(id) {
    const p = ponto(id);
    return '<span class="etq ' + (p.area === 'restaurante' ? 'rest' : 'lago') + '">' + esc(p.nome) + (p.area === 'lago' ? ' · Lago' : '') + '</span>';
  }
  function comanda(id) { return est.dados.comandas.find((c) => c.id === id); }
  const abertas = () => est.dados.comandas.filter((c) => c.status === 'aberta' || c.status === 'conta');
  const hoje = (iso) => Loja.diaSP(iso) === Loja.hojeSP();
  const totalAberto = (c) => est.dados.pedidos.filter((p) => p.comanda_id === c.id && p.status !== 'cancelado').reduce((s, p) => s + Number(p.total), 0);
  const ICONES = {
    garcom: '<svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
    conta: '<svg viewBox="0 0 24 24"><path d="M5 2v20l2.5-1.5L10 22l2-1.5 2 1.5 2.5-1.5L19 22V2l-2.5 1.5L14 2l-2 1.5L10 2 7.5 3.5z"/><path d="M9 8h6M9 12h6"/></svg>',
    peixe: '<svg viewBox="0 0 24 24"><path d="M6.5 12c3-5 9-6 13.5 0-4.5 6-10.5 5-13.5 0Z"/><path d="M6.5 12 2 8v8l4.5-4Z"/></svg>'
  };
  const NOME_CHAMADO = { garcom: 'chamou a equipe', conta: 'quer fechar a conta', peixe: 'pesar e limpar peixe' };

  /* ---------- som de pedido novo ---------- */
  let audio = null;
  function bip() {
    if (!est.somLigado) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.18].forEach(function (t) {
        const o = audio.createOscillator(); const g = audio.createGain();
        o.type = 'sine'; o.frequency.value = t ? 1046 : 784; o.connect(g); g.connect(audio.destination);
        g.gain.setValueAtTime(0.0001, audio.currentTime + t); g.gain.exponentialRampToValueAtTime(0.25, audio.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + t + 0.16);
        o.start(audio.currentTime + t); o.stop(audio.currentTime + t + 0.18);
      });
    } catch (e) { /* sem som */ }
  }

  /* ---------- carregar dados ---------- */
  let carregando = false; let deNovo = false;
  async function carregar() {
    if (carregando) { deNovo = true; return; }
    carregando = true;
    try {
      est.dados = await Loja.painel();
      const novos = est.dados.pedidos.filter((p) => p.status === 'novo').map((p) => p.id);
      const chs = est.dados.chamados.filter((c) => c.status === 'aberto').map((c) => c.id);
      const atuais = novos.concat(chs);
      if (est.novosVistos && atuais.some((id) => est.novosVistos.indexOf(id) < 0)) { bip(); est.recemChegados = atuais.filter((id) => est.novosVistos.indexOf(id) < 0); }
      else est.recemChegados = [];
      est.novosVistos = atuais;
      desenhar();
    } catch (e) {
      console.error(e); aviso('Não foi possível atualizar. Verificando a conexão…', true);
    } finally {
      carregando = false;
      if (deNovo) { deNovo = false; carregar(); }
    }
  }

  function contadores() {
    const d = est.dados;
    const novos = d.pedidos.filter((p) => p.status === 'novo').length;
    const chs = d.chamados.filter((c) => c.status === 'aberto').length;
    $('#contPedidos').textContent = novos || '';
    $('#contComandas').textContent = abertas().length || '';
    $('#contChamados').textContent = chs || '';
    document.title = (novos + chs ? '(' + (novos + chs) + ') ' : '') + 'Sistema Pesqueiro LG';
  }

  const TITULOS = {
    pedidos: ['Pedidos', 'O que chega do lago e das mesas, na ordem em que chegou.'],
    comandas: ['Comandas', 'Tudo o que cada cliente consumiu. O pagamento é feito aqui, no caixa.'],
    pontos: ['Pontos', 'Mapa do lago e do restaurante: quem está onde e quem está chamando.'],
    cardapio: ['Cardápio', 'Preços e o que está disponível hoje. Muda na hora no celular dos clientes.'],
    qr: ['QR codes', 'Uma placa por ponto. Quem escaneia já entra no ponto certo.'],
    resumo: ['Resumo do dia', 'Vendas de hoje, formas de pagamento e o que mais saiu.']
  };

  function desenhar() {
    if (!est.dados) return;
    contadores();
    $$('#menu button').forEach((b) => b.setAttribute('aria-current', b.dataset.vista === est.vista ? 'page' : 'false'));
    $('#titulo').textContent = TITULOS[est.vista][0];
    $('#subtitulo').textContent = TITULOS[est.vista][1];
    const foco = document.activeElement && document.activeElement.closest('#vista') ? document.activeElement.id : null;
    ({ pedidos: vPedidos, comandas: vComandas, pontos: vPontos, cardapio: vCardapio, qr: vQr, resumo: vResumo })[est.vista]();
    if (foco && document.getElementById(foco)) document.getElementById(foco).focus();
    if (est.comandaAberta) desenharGaveta();
  }

  /* ================= PEDIDOS (cozinha) ================= */
  function blocoChamados() {
    const chs = est.dados.chamados.filter((c) => c.status === 'aberto').sort((a, b) => a.criado_em.localeCompare(b.criado_em));
    if (!chs.length) return '';
    return '<div class="chamados">' + chs.map(function (c) {
      const cm = comanda(c.comanda_id);
      return '<div class="chamado"><span class="ico">' + (ICONES[c.tipo] || ICONES.garcom) + '</span><div class="txt"><b>' + esc(ponto(c.ponto_id).nome) + ' · ' + esc(cm ? cm.nome : '') + '</b>' +
        esc(NOME_CHAMADO[c.tipo] || c.tipo) + (c.obs ? ': ' + esc(c.obs) : '') + ' <small>· ' + desde(c.criado_em) + '</small></div>' +
        '<button class="btn pequeno ok" data-atender="' + c.id + '">Atendido</button></div>';
    }).join('') + '</div>';
  }

  function cartaoPedido(p) {
    const c = comanda(p.comanda_id);
    const m = minutos(p.criado_em);
    const prox = { novo: ['preparo', 'Começar preparo', 'marinho'], preparo: ['pronto', 'Pronto para levar', 'ok'], pronto: ['entregue', 'Entregue', ''] }[p.status];
    const novo = est.recemChegados && est.recemChegados.indexOf(p.id) >= 0;
    return '<article class="ped ' + p.status + (novo ? ' chegou' : '') + '">' +
      '<div class="ped-topo"><span class="num">#' + p.numero + '</span>' + etqPonto(p.ponto_id) +
      (p.origem === 'equipe' ? '<span class="etq cinza">Garçom</span>' : '') +
      '<span class="tempo' + (m >= 20 && p.status !== 'pronto' ? ' atraso' : '') + '" title="Chegou às ' + hora(p.criado_em) + '">' + desde(p.criado_em) + '</span></div>' +
      '<div class="quem">' + esc(c ? c.nome : '') + (c ? ' · comanda ' + c.numero : '') + '</div>' +
      (p.obs ? '<div class="obs-geral">' + esc(p.obs) + '</div>' : '') +
      '<ul>' + p.itens.map((i) => '<li><b>' + qtdTxt(i) + '</b> ' + esc(i.nome) + (i.opcao ? ' · ' + esc(i.opcao) : '') + (i.obs ? '<span class="obs">' + esc(i.obs) + '</span>' : '') + '</li>').join('') + '</ul>' +
      '<div class="acoes">' + (prox ? '<button class="btn pequeno ' + prox[2] + '" data-status="' + prox[0] + '" data-id="' + p.id + '">' + prox[1] + '</button>' : '') +
      '<button class="lixo" title="Cancelar pedido" aria-label="Cancelar pedido" data-cancelar="' + p.id + '"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button></div></article>';
  }

  function vPedidos() {
    const d = est.dados;
    const filtro = (p) => est.filtroArea === 'todos' || ponto(p.ponto_id).area === est.filtroArea;
    const doDia = d.pedidos.filter((p) => hoje(p.criado_em) && filtro(p));
    const col = (st, nome, cor) => {
      const ps = doDia.filter((p) => p.status === st).sort((a, b) => a.criado_em.localeCompare(b.criado_em));
      return '<section class="coluna"><header><i style="background:' + cor + '"></i>' + nome + '<span class="n">' + ps.length + '</span></header>' +
        (ps.map(cartaoPedido).join('') || '<p class="vazio">Nada por aqui.</p>') + '</section>';
    };
    const entregues = doDia.filter((p) => p.status === 'entregue' || p.status === 'cancelado').sort((a, b) => b.criado_em.localeCompare(a.criado_em));
    $vista.innerHTML = blocoChamados() +
      '<div class="filtros">' + [['todos', 'Todos'], ['lago', 'Lago'], ['restaurante', 'Restaurante']].map((f) => '<button class="filtro" data-area="' + f[0] + '" aria-pressed="' + (est.filtroArea === f[0]) + '">' + f[1] + '</button>').join('') + '</div>' +
      '<div class="kanban">' + col('novo', 'Novos', 'var(--laranja)') + col('preparo', 'Em preparo', '#5856c9') + col('pronto', 'Prontos para levar', 'var(--ok)') + '</div>' +
      '<details class="entregues painel" style="padding:4px 16px"><summary>Entregues e cancelados hoje (' + entregues.length + ')</summary>' +
      (entregues.length ? '<table class="tabela"><thead><tr><th>#</th><th>Local</th><th class="esconde">Cliente</th><th class="esconde">Itens</th><th>Hora</th><th class="direita">Valor</th></tr></thead><tbody>' +
        entregues.map((p) => { const c = comanda(p.comanda_id); return '<tr' + (p.status === 'cancelado' ? ' style="opacity:.5;text-decoration:line-through"' : '') + '><td>' + p.numero + '</td><td>' + etqPonto(p.ponto_id) + '</td><td class="esconde">' + esc(c ? c.nome : '') + '</td><td class="esconde">' + p.itens.map((i) => qtdTxt(i) + ' ' + esc(i.nome)).join(', ') + '</td><td>' + hora(p.criado_em) + '</td><td class="direita">' + brl(p.total) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="vazio">Nenhum ainda.</p>') +
      '</details>';

    $$('[data-area]').forEach((b) => b.addEventListener('click', () => { est.filtroArea = b.dataset.area; desenhar(); }));
    ligarAcoesPedidos($vista);
  }

  function ligarAcoesPedidos(raiz) {
    $$('[data-status]', raiz).forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      try { await Loja.statusPedido(b.dataset.id, b.dataset.status); await carregar(); } catch (e) { aviso('Não deu para atualizar o pedido.', true); b.disabled = false; }
    }));
    $$('[data-cancelar]', raiz).forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Cancelar este pedido? O valor sai da comanda.')) return;
      try { await Loja.statusPedido(b.dataset.cancelar, 'cancelado'); await carregar(); aviso('Pedido cancelado.'); } catch (e) { aviso('Não deu para cancelar.', true); }
    }));
    $$('[data-atender]', raiz).forEach((b) => b.addEventListener('click', async () => {
      try { await Loja.atenderChamado(b.dataset.atender); await carregar(); } catch (e) { aviso('Não deu para marcar.', true); }
    }));
    $$('[data-abrir]', raiz).forEach((b) => b.addEventListener('click', () => abrirComanda(b.dataset.abrir)));
  }

  /* ================= COMANDAS ================= */
  function vComandas() {
    const d = est.dados;
    const lista = est.filtroCmd === 'abertas'
      ? abertas().sort((a, b) => (b.status === 'conta') - (a.status === 'conta') || a.aberta_em.localeCompare(b.aberta_em))
      : d.comandas.filter((c) => c.status === 'paga' && c.fechada_em && hoje(c.fechada_em)).sort((a, b) => b.fechada_em.localeCompare(a.fechada_em));
    $vista.innerHTML = '<div class="filtros">' +
      [['abertas', 'Abertas (' + abertas().length + ')'], ['pagas', 'Pagas hoje']].map((f) => '<button class="filtro" data-fcmd="' + f[0] + '" aria-pressed="' + (est.filtroCmd === f[0]) + '">' + f[1] + '</button>').join('') +
      '<span class="espaco"></span><button class="btn pequeno marinho" id="novaCmd">+ Nova comanda</button></div>' +
      (lista.length ? '<div class="grade-comandas">' + lista.map(function (c) {
        const tot = c.status === 'paga' ? c.total : totalAberto(c);
        const nPed = d.pedidos.filter((p) => p.comanda_id === c.id && p.status !== 'cancelado').length;
        return '<button class="cmd' + (c.status === 'conta' ? ' conta' : '') + '" data-abrir="' + c.id + '">' +
          '<div class="l1"><span class="nome">' + esc(c.nome) + '</span>' + etqPonto(c.ponto_id) + '</div>' +
          '<div class="valor">' + brl(tot) + '</div>' +
          '<div class="l1"><span class="meta">Comanda ' + c.numero + ' · ' + nPed + ' pedido' + (nPed === 1 ? '' : 's') + ' · ' + (c.status === 'paga' ? 'paga às ' + hora(c.fechada_em) : 'aberta há ' + desde(c.aberta_em)) + '</span>' +
          (c.status === 'conta' ? '<span class="etq alerta">Pediu a conta</span>' : c.status === 'paga' ? '<span class="etq ok">' + esc(FORMAS[c.forma_pagamento] || c.forma_pagamento || '') + '</span>' : '') + '</div></button>';
      }).join('') + '</div>' : '<div class="painel vazio">' + (est.filtroCmd === 'abertas' ? 'Nenhuma comanda aberta agora.' : 'Nenhuma comanda paga hoje ainda.') + '</div>');
    $$('[data-fcmd]').forEach((b) => b.addEventListener('click', () => { est.filtroCmd = b.dataset.fcmd; desenhar(); }));
    $('#novaCmd').addEventListener('click', novaComandaForm);
    ligarAcoesPedidos($vista);
  }

  const FORMAS = { pix: 'Pix', dinheiro: 'Dinheiro', debito: 'Débito', credito: 'Crédito' };

  function novaComandaForm(pontoInicial) {
    const livres = est.dados.pontos.filter((p) => p.ativo);
    est.comandaAberta = null;
    $gaveta.innerHTML = '<div class="gaveta-topo"><div><h2>Nova comanda</h2><p>Para quem pede com o garçom ou no balcão.</p></div><button class="fechar" aria-label="Fechar" data-fechar>×</button></div>' +
      '<form class="gaveta-corpo" id="fNova"><div class="bloco">' +
      '<label class="campo"><span>Nome do cliente</span><input name="nome" required maxlength="60" placeholder="Ex.: Mesa do Roberto"></label>' +
      '<label class="campo"><span>Local</span><select name="ponto">' +
      ['restaurante', 'lago'].map((a) => '<optgroup label="' + (a === 'lago' ? 'Lago' : 'Restaurante') + '">' + livres.filter((p) => p.area === a).map((p) => '<option value="' + p.id + '"' + (p.id === pontoInicial ? ' selected' : '') + '>' + esc(p.nome) + '</option>').join('') + '</optgroup>').join('') +
      '</select></label><button class="btn largo">Abrir comanda</button></div></form>';
    mostrarGaveta();
    $('#fNova').addEventListener('submit', async (e) => {
      e.preventDefault();
      try { const id = await Loja.novaComanda(e.target.ponto.value, e.target.nome.value); await carregar(); abrirComanda(id); aviso('Comanda aberta.'); }
      catch (err) { aviso('Não deu para abrir a comanda.', true); }
    });
    $('#fNova input').focus();
  }

  function abrirComanda(id) { est.comandaAberta = id; est.formaPag = 'pix'; desenharGaveta(); mostrarGaveta(); }
  function mostrarGaveta() { $gaveta.hidden = false; $gFundo.hidden = false; $$('[data-fechar]', $gaveta).forEach((b) => b.addEventListener('click', fecharGaveta)); }
  function fecharGaveta() { $gaveta.hidden = true; $gFundo.hidden = true; est.comandaAberta = null; }
  $gFundo.addEventListener('click', fecharGaveta);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$gaveta.hidden) fecharGaveta(); });

  function desenharGaveta() {
    const c = comanda(est.comandaAberta); if (!c) { fecharGaveta(); return; }
    // não redesenha enquanto alguém digita na gaveta
    if (!$gaveta.hidden && $gaveta.contains(document.activeElement) && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    const d = est.dados;
    const peds = d.pedidos.filter((p) => p.comanda_id === c.id).sort((a, b) => a.criado_em.localeCompare(b.criado_em));
    const tot = c.status === 'paga' ? Number(c.total) : totalAberto(c);
    const chs = d.chamados.filter((x) => x.comanda_id === c.id && x.status === 'aberto');
    const pago = c.status === 'paga';
    const itensDisp = d.cardapio.filter((i) => i.disponivel);

    let html = '<div class="gaveta-topo"><div><h2>' + esc(c.nome) + '</h2><p>Comanda ' + c.numero + ' · ' + esc(ponto(c.ponto_id).nome) + (ponto(c.ponto_id).area === 'lago' ? ' · Lago' : '') + (c.celular ? ' · ' + esc(c.celular) : '') + ' · aberta às ' + hora(c.aberta_em) + '</p></div><button class="fechar" aria-label="Fechar" data-fechar>×</button></div><div class="gaveta-corpo">';
    if (chs.length) html += '<div class="chamados" style="margin:0">' + chs.map((x) => '<div class="chamado"><span class="ico">' + (ICONES[x.tipo] || ICONES.garcom) + '</span><div class="txt"><b>' + esc(NOME_CHAMADO[x.tipo] || x.tipo) + '</b>' + esc(x.obs || '') + ' <small>· ' + desde(x.criado_em) + '</small></div><button class="btn pequeno ok" data-atender="' + x.id + '">Atendido</button></div>').join('') + '</div>';

    html += '<div class="bloco"><h3>Consumo</h3><ul class="linhas-cmd">' +
      (peds.length ? peds.map((p) => p.itens.map((i) => '<li class="' + (p.status === 'cancelado' ? 'cancel' : '') + '"><span>' + qtdTxt(i) + ' ' + esc(i.nome) + (i.opcao ? ' · ' + esc(i.opcao) : '') + '<small>Pedido #' + p.numero + ' · ' + hora(p.criado_em) + (p.origem === 'equipe' ? ' · lançado pela equipe' : ' · pelo celular') + (i.obs ? ' · ' + esc(i.obs) : '') + '</small></span><span>' + brl(i.preco * i.qtd) + '</span></li>').join('')).join('') : '<li><span class="sub">Nada consumido ainda.</span></li>') +
      '</ul>' + (pago && c.desconto ? '<div class="total-cmd" style="font-size:13px"><span>Desconto</span><span>− ' + brl(c.desconto) + '</span></div>' : '') +
      '<div class="total-cmd"><span>' + (pago ? 'Pago (' + esc(FORMAS[c.forma_pagamento] || '') + ')' : 'Total') + '</span><b>' + brl(tot) + '</b></div></div>';

    if (!pago) {
      html += '<form class="bloco" id="fLancar"><h3>Lançar item</h3><div class="lancar">' +
        '<label class="campo"><span>Item</span><select name="item" id="selItem">' +
        DD.categorias.map((cat) => { const its = itensDisp.filter((i) => i.categoria === cat.id); return its.length ? '<optgroup label="' + esc(cat.nome) + '">' + its.map((i) => '<option value="' + i.id + '">' + esc(i.nome) + ' · ' + brl(i.preco) + (i.unidade === 'kg' ? '/kg' : '') + '</option>').join('') + '</optgroup>' : ''; }).join('') +
        '</select></label><label class="campo"><span id="rotQtd">Qtd.</span><input name="qtd" id="qtdItem" inputmode="decimal" value="1"></label>' +
        '<button class="btn marinho">Lançar</button></div><div id="opItem"></div>' +
        '<p class="sub" id="dicaPeso" hidden>Digite o peso da balança em kg (ex.: 1,250). O valor entra na comanda.</p></form>';

      html += '<form class="bloco" id="fFechar"><h3>Receber e fechar</h3><div class="formas">' +
        Object.keys(FORMAS).map((f) => '<button type="button" data-forma="' + f + '" aria-pressed="' + (est.formaPag === f) + '">' + FORMAS[f] + '</button>').join('') + '</div>' +
        '<div class="duas"><label class="campo"><span>Desconto (R$)</span><input name="desconto" inputmode="decimal" placeholder="0,00"></label>' +
        '<label class="campo" id="campoRecebido"' + (est.formaPag === 'dinheiro' ? '' : ' hidden') + '><span>Valor recebido</span><input name="recebido" inputmode="decimal" placeholder="0,00"></label></div>' +
        '<p class="troco" id="troco" hidden></p>' +
        '<button class="btn ok largo" id="btnFechar" ' + (tot > 0 ? '' : 'disabled') + '>Receber ' + brl(tot) + ' e fechar</button></form>';
    }
    html += '</div>';
    $gaveta.innerHTML = html;
    $$('[data-fechar]', $gaveta).forEach((b) => b.addEventListener('click', fecharGaveta));
    ligarAcoesPedidos($gaveta);
    if (pago) return;

    // lançar item
    const sel = $('#selItem'); const q = $('#qtdItem');
    const ajustar = () => {
      const it = d.cardapio.find((x) => x.id === sel.value);
      const kg = it && it.unidade === 'kg';
      $('#rotQtd').textContent = kg ? 'Peso (kg)' : 'Qtd.'; $('#dicaPeso').hidden = !kg;
      if (kg && q.value === '1') q.value = ''; if (!kg && !q.value) q.value = '1';
      $('#opItem').innerHTML = it && it.opcoes ? '<label class="campo" style="margin-top:10px"><span>Opção</span><select name="opcao">' + it.opcoes.map((o) => '<option>' + esc(o) + '</option>').join('') + '</select></label>' : '';
    };
    sel.addEventListener('change', ajustar); ajustar();
    $('#fLancar').addEventListener('submit', async (e) => {
      e.preventDefault();
      const it = d.cardapio.find((x) => x.id === sel.value);
      const qtd = it.unidade === 'kg' ? numKg(q.value) : parseInt(q.value, 10);
      if (!(qtd > 0)) { aviso(it.unidade === 'kg' ? 'Digite o peso em kg.' : 'Quantidade inválida.', true); q.focus(); return; }
      try {
        await Loja.lancar(c.id, [{ id: it.id, qtd: qtd, opcao: e.target.opcao ? e.target.opcao.value : null }], '');
        document.activeElement.blur(); await carregar(); aviso(it.nome + ' lançado na comanda.');
      } catch (err) { aviso(err.message || 'Não deu para lançar.', true); }
    });

    // fechar conta
    const f = $('#fFechar');
    const recalc = () => {
      const desc = num(f.desconto.value); const final = Math.max(0, tot - desc);
      $('#btnFechar').textContent = 'Receber ' + brl(final) + ' e fechar';
      const t = $('#troco');
      if (est.formaPag === 'dinheiro' && f.recebido.value) { const tr = num(f.recebido.value) - final; t.hidden = false; t.textContent = tr >= 0 ? 'Troco: ' + brl(tr) : 'Faltam ' + brl(-tr); t.style.color = tr >= 0 ? '' : 'var(--perigo)'; }
      else t.hidden = true;
    };
    f.desconto.addEventListener('input', recalc); f.recebido.addEventListener('input', recalc);
    $$('[data-forma]', f).forEach((b) => b.addEventListener('click', () => {
      est.formaPag = b.dataset.forma;
      $$('[data-forma]', f).forEach((x) => x.setAttribute('aria-pressed', x === b));
      $('#campoRecebido').hidden = est.formaPag !== 'dinheiro'; recalc();
    }));
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const desc = num(f.desconto.value);
      if (desc < 0 || desc > tot) { aviso('Desconto maior que o total.', true); return; }
      const abertosNaCozinha = peds.filter((p) => p.status === 'novo' || p.status === 'preparo').length;
      if (abertosNaCozinha && !confirm('Ainda tem ' + abertosNaCozinha + ' pedido(s) na cozinha. Fechar mesmo assim?')) return;
      try {
        await Loja.fecharComanda(c.id, est.formaPag, desc);
        document.activeElement.blur(); await carregar(); aviso('Comanda ' + c.numero + ' paga e fechada.');
      } catch (err) { aviso(err.message || 'Não deu para fechar.', true); }
    });
  }

  /* ================= PONTOS ================= */
  function vPontos() {
    const d = est.dados;
    const tile = function (p) {
      const cs = abertas().filter((c) => c.ponto_id === p.id);
      const chs = d.chamados.filter((x) => x.ponto_id === p.id && x.status === 'aberto');
      if (!cs.length) return '<button class="pt livre" data-novo="' + p.id + '"><span class="n">' + esc(p.nome) + '</span><span class="s">Livre · abrir comanda</span></button>';
      const c = cs[0]; const tot = cs.reduce((s, x) => s + totalAberto(x), 0);
      const st = chs.length ? chs.map((x) => NOME_CHAMADO[x.tipo]).join(', ') : c.status === 'conta' ? 'quer fechar a conta' : 'há ' + desde(c.aberta_em);
      return '<button class="pt ' + (chs.length || c.status === 'conta' ? 'chamando' : 'ocupado') + '" data-abrir="' + c.id + '"><span class="n">' + esc(p.nome) + '</span><span class="s"><b>' + esc(c.nome) + (cs.length > 1 ? ' +' + (cs.length - 1) : '') + '</b> · ' + esc(st) + '</span><span class="v">' + brl(tot) + '</span></button>';
    };
    const ocupados = (a) => d.pontos.filter((p) => p.area === a && p.ativo && abertas().some((c) => c.ponto_id === p.id)).length;
    const tot = (a) => d.pontos.filter((p) => p.area === a && p.ativo).length;
    $vista.innerHTML = blocoChamados() +
      '<div class="legenda"><span><i style="border-style:dashed"></i>Livre</span><span><i style="border-color:var(--marinho)"></i>Ocupado</span><span><i style="background:var(--laranja-suave);border-color:var(--laranja)"></i>Chamando ou pediu a conta</span></div>' +
      '<p class="rot-area">Lago <span class="etq lago">' + ocupados('lago') + ' de ' + tot('lago') + ' ocupados</span></p>' +
      '<div class="grade-pontos">' + d.pontos.filter((p) => p.area === 'lago' && p.ativo).map(tile).join('') + '</div>' +
      '<p class="rot-area">Restaurante <span class="etq rest">' + ocupados('restaurante') + ' de ' + tot('restaurante') + ' ocupadas</span></p>' +
      '<div class="grade-pontos">' + d.pontos.filter((p) => p.area === 'restaurante' && p.ativo).map(tile).join('') + '</div>';
    ligarAcoesPedidos($vista);
    $$('[data-novo]').forEach((b) => b.addEventListener('click', () => novaComandaForm(b.dataset.novo)));
  }

  /* ================= CARDÁPIO ================= */
  function vCardapio() {
    const d = est.dados;
    let html = '<div class="filtros"><span class="sub">Mudou o preço? Ele vale para os próximos pedidos. Desligue o que acabou e o item some do celular dos clientes.</span><span class="espaco"></span><button class="btn pequeno marinho" id="novoItem">+ Novo item</button></div>';
    DD.categorias.forEach(function (cat) {
      const its = d.cardapio.filter((i) => i.categoria === cat.id).sort((a, b) => a.ordem - b.ordem);
      if (!its.length) return;
      html += '<div class="cat-titulo">' + esc(cat.nome) + '</div><div class="painel"><table class="tabela"><thead><tr><th>Item</th><th class="esconde">Detalhe</th><th class="direita">Preço</th><th class="direita">Disponível</th></tr></thead><tbody>' +
        its.map((i) => '<tr><td><b>' + esc(i.nome) + '</b></td><td class="esconde sub">' + (i.unidade === 'kg' ? 'por kg · só a equipe lança' : i.dias === 'fds' ? 'sábado e domingo' : i.opcoes ? esc(i.opcoes.join(', ')) : '') + '</td>' +
          '<td class="direita"><input class="preco-in" data-preco="' + i.id + '" inputmode="decimal" aria-label="Preço de ' + esc(i.nome) + '" value="' + Number(i.preco).toFixed(2).replace('.', ',') + '"></td>' +
          '<td class="direita"><label class="chave"><input type="checkbox" data-disp="' + i.id + '"' + (i.disponivel ? ' checked' : '') + ' aria-label="' + esc(i.nome) + ' disponível"><span></span></label></td></tr>').join('') +
        '</tbody></table></div>';
    });
    $vista.innerHTML = html;
    $$('[data-preco]').forEach((inp) => inp.addEventListener('change', async () => {
      const v = Math.round(num(inp.value) * 100) / 100;
      if (!(v > 0)) { aviso('Preço inválido.', true); return; }
      try { await Loja.salvarItem({ id: inp.dataset.preco, preco: v }); inp.value = v.toFixed(2).replace('.', ','); aviso('Preço atualizado: ' + brl(v)); carregar(); } catch (e) { aviso('Não deu para salvar.', true); }
    }));
    $$('[data-disp]').forEach((inp) => inp.addEventListener('change', async () => {
      try { await Loja.salvarItem({ id: inp.dataset.disp, disponivel: inp.checked }); aviso(inp.checked ? 'Item voltou ao cardápio.' : 'Item marcado como esgotado.'); carregar(); } catch (e) { aviso('Não deu para salvar.', true); }
    }));
    $('#novoItem').addEventListener('click', novoItemForm);
  }

  function novoItemForm() {
    $gaveta.innerHTML = '<div class="gaveta-topo"><div><h2>Novo item</h2><p>Entra no cardápio do celular na hora.</p></div><button class="fechar" aria-label="Fechar" data-fechar>×</button></div>' +
      '<form class="gaveta-corpo" id="fItem"><div class="bloco">' +
      '<label class="campo"><span>Nome</span><input name="nome" required maxlength="80"></label>' +
      '<div class="duas"><label class="campo"><span>Categoria</span><select name="cat">' + DD.categorias.map((c) => '<option value="' + c.id + '">' + esc(c.nome) + '</option>').join('') + '</select></label>' +
      '<label class="campo"><span>Preço (R$)</span><input name="preco" inputmode="decimal" required></label></div>' +
      '<label class="campo"><span>Opções (opcional, separadas por vírgula)</span><input name="opcoes" placeholder="Ex.: Laranja, Limão"></label>' +
      '<button class="btn largo">Salvar item</button></div></form>';
    mostrarGaveta();
    $('#fItem').addEventListener('submit', async (e) => {
      e.preventDefault(); const f = e.target; const preco = num(f.preco.value);
      if (!f.nome.value.trim() || !(preco > 0)) { aviso('Preencha nome e preço.', true); return; }
      const id = f.nome.value.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) + '-' + Date.now().toString(36).slice(-3);
      const ops = f.opcoes.value.split(',').map((s) => s.trim()).filter(Boolean);
      const ordem = Math.max.apply(null, est.dados.cardapio.map((i) => i.ordem || 0)) + 1;
      try {
        await Loja.salvarItem({ id: id, categoria: f.cat.value, nome: f.nome.value.trim(), preco: preco, unidade: f.cat.value === 'peixe' ? 'kg' : 'un', opcoes: ops.length ? ops : null, disponivel: true, ordem: ordem, dias: null });
        fecharGaveta(); await carregar(); aviso('Item adicionado ao cardápio.');
      } catch (err) { aviso('Não deu para salvar.', true); }
    });
  }

  /* ================= QR CODES ================= */
  function urlPonto(id) { return (CFG.clienteUrl || location.origin).replace(/\/$/, '') + '/?p=' + encodeURIComponent(id); }
  function svgQr(texto) {
    const q = qrcode(0, 'M'); q.addData(texto); q.make();
    return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }
  function placa(p, comCheck) {
    return '<div class="qr"><div class="cab"><img src="img/logo-branca.png" alt="Pesqueiro LG"></div>' +
      '<p class="local">' + esc(p.nome) + '</p><div class="area">' + (p.area === 'lago' ? 'Lago' : 'Restaurante') + '</div>' +
      svgQr(urlPonto(p.id)) + '<div class="chamada">Escaneie e peça sem sair ' + (p.area === 'lago' ? 'do lago' : 'da mesa') + '</div>' +
      '<div class="link">' + esc(urlPonto(p.id).replace(/^https?:\/\//, '')) + '</div>' +
      (comCheck ? '<label><input type="checkbox" data-qr="' + p.id + '"' + (est.qrSel.indexOf(p.id) >= 0 ? ' checked' : '') + '> Imprimir esta</label>' : '') + '</div>';
  }
  function vQr() {
    const d = est.dados; const ativos = d.pontos.filter((p) => p.ativo);
    if (!est.qrSel) est.qrSel = ativos.map((p) => p.id);
    $vista.innerHTML = '<div class="filtros"><button class="filtro" data-qrarea="lago">Marcar só o lago</button><button class="filtro" data-qrarea="restaurante">Marcar só o restaurante</button><button class="filtro" data-qrarea="todos">Marcar todas</button>' +
      '<span class="espaco"></span><button class="btn pequeno sec" id="addPonto">+ Ponto no lago</button><button class="btn pequeno sec" id="addMesa">+ Mesa</button><button class="btn pequeno" id="imprimir">Imprimir placas (' + est.qrSel.length + ')</button></div>' +
      '<p class="sub" style="margin:-4px 0 16px">Cada placa leva para ' + esc((CFG.clienteUrl || '').replace(/^https?:\/\//, '')) + ' já com o ponto marcado. Imprima, plastifique e prenda em cada ponto do lago e em cada mesa.</p>' +
      '<div class="grade-qr">' + ativos.map((p) => placa(p, true)).join('') + '</div>';
    $$('[data-qr]').forEach((c) => c.addEventListener('change', () => {
      est.qrSel = c.checked ? est.qrSel.concat(c.dataset.qr) : est.qrSel.filter((x) => x !== c.dataset.qr); $('#imprimir').textContent = 'Imprimir placas (' + est.qrSel.length + ')';
    }));
    $$('[data-qrarea]').forEach((b) => b.addEventListener('click', () => { const a = b.dataset.qrarea; est.qrSel = ativos.filter((p) => a === 'todos' || p.area === a).map((p) => p.id); desenhar(); }));
    $('#imprimir').addEventListener('click', () => {
      const sel = ativos.filter((p) => est.qrSel.indexOf(p.id) >= 0);
      if (!sel.length) { aviso('Marque pelo menos uma placa.', true); return; }
      $('#impressao').innerHTML = sel.map((p) => placa(p, false)).join(''); window.print();
    });
    const add = async (area) => {
      const doTipo = d.pontos.filter((p) => p.area === area);
      const n = doTipo.length + 1; const id = (area === 'lago' ? 'L' : 'M') + n;
      if (d.pontos.some((p) => p.id === id)) { aviso('Esse ponto já existe.', true); return; }
      try { await Loja.salvarPonto({ id: id, nome: (area === 'lago' ? 'Ponto ' : 'Mesa ') + n, area: area, ordem: (area === 'lago' ? 0 : 100) + n, ativo: true }); est.qrSel.push(id); await carregar(); aviso((area === 'lago' ? 'Ponto ' : 'Mesa ') + n + ' criado.'); }
      catch (e) { aviso('Não deu para criar.', true); }
    };
    $('#addPonto').addEventListener('click', () => add('lago'));
    $('#addMesa').addEventListener('click', () => add('restaurante'));
  }

  /* ================= RESUMO DO DIA ================= */
  function vResumo() {
    const d = est.dados;
    const pagas = d.comandas.filter((c) => c.status === 'paga' && c.fechada_em && hoje(c.fechada_em));
    const fat = pagas.reduce((s, c) => s + Number(c.total), 0);
    const emAberto = abertas().reduce((s, c) => s + totalAberto(c), 0);
    const pedHoje = d.pedidos.filter((p) => hoje(p.criado_em) && p.status !== 'cancelado');
    const ticket = pagas.length ? fat / pagas.length : 0;
    const peloCel = pedHoje.filter((p) => p.origem === 'cliente').length;

    const porForma = Object.keys(FORMAS).map((f) => [FORMAS[f], pagas.filter((c) => c.forma_pagamento === f).reduce((s, c) => s + Number(c.total), 0)]);
    const maxF = Math.max.apply(null, porForma.map((x) => x[1]).concat(1));
    const contagem = {};
    pedHoje.forEach((p) => p.itens.forEach((i) => { const k = i.nome; contagem[k] = contagem[k] || { q: 0, v: 0, kg: i.unidade === 'kg' }; contagem[k].q += Number(i.qtd); contagem[k].v += i.preco * i.qtd; }));
    const top = Object.entries(contagem).sort((a, b) => b[1].v - a[1].v).slice(0, 8);
    const maxT = top.length ? top[0][1].v : 1;
    const area = (a) => pedHoje.filter((p) => ponto(p.ponto_id).area === a).reduce((s, p) => s + Number(p.total), 0);
    const lago = area('lago'); const rest = area('restaurante'); const maxA = Math.max(lago, rest, 1);

    $vista.innerHTML = '<div class="kpis">' +
      '<div class="painel kpi destaque"><small>Recebido hoje</small><div class="v">' + brl(fat) + '</div></div>' +
      '<div class="painel kpi"><small>Em aberto nas comandas</small><div class="v">' + brl(emAberto) + '</div></div>' +
      '<div class="painel kpi"><small>Ticket médio</small><div class="v">' + brl(ticket) + '</div></div>' +
      '<div class="painel kpi"><small>Pedidos hoje</small><div class="v">' + pedHoje.length + '</div><small>' + peloCel + ' pelo celular</small></div></div>' +
      '<div class="duas-col"><div class="painel"><h3>O que mais vendeu (em R$)</h3>' +
      (top.length ? top.map((t) => '<div class="barra-h"><span class="nome" title="' + esc(t[0]) + '">' + esc(t[0]) + '</span><span class="trilho"><i style="width:' + (t[1].v / maxT * 100).toFixed(1) + '%"></i></span><span>' + brl(t[1].v) + '</span></div>').join('') : '<p class="vazio">Sem vendas ainda.</p>') +
      '</div><div class="painel"><h3>Formas de pagamento</h3>' +
      porForma.map((f) => '<div class="barra-h"><span>' + f[0] + '</span><span class="trilho"><i class="m" style="width:' + (f[1] / maxF * 100).toFixed(1) + '%"></i></span><span>' + brl(f[1]) + '</span></div>').join('') +
      '<h3 style="margin-top:22px">Lago × restaurante (pedidos)</h3>' +
      '<div class="barra-h"><span>Lago</span><span class="trilho"><i style="width:' + (lago / maxA * 100).toFixed(1) + '%"></i></span><span>' + brl(lago) + '</span></div>' +
      '<div class="barra-h"><span>Restaurante</span><span class="trilho"><i class="m" style="width:' + (rest / maxA * 100).toFixed(1) + '%"></i></span><span>' + brl(rest) + '</span></div>' +
      '</div></div>';
  }

  /* ---------- navegação e início ---------- */
  $$('#menu button').forEach((b) => b.addEventListener('click', () => { est.vista = b.dataset.vista; history.replaceState(null, '', '#' + est.vista); desenhar(); window.scrollTo(0, 0); }));
  $('#som').addEventListener('click', () => { est.somLigado = !est.somLigado; const b = $('#som'); b.setAttribute('aria-pressed', est.somLigado); b.textContent = est.somLigado ? 'Som ligado' : 'Som desligado'; if (est.somLigado) bip(); });
  $('#simular').addEventListener('click', () => { Loja.simularPedido(); aviso('Pedido simulado chegando do lago…'); });
  $('#sair').addEventListener('click', async () => { await Loja.sair(); location.reload(); });

  function relogio() { $('#relogio').textContent = new Date().toLocaleString('pt-BR', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }); }

  async function entrarNoSistema() {
    $('#telaLogin').hidden = true; $('#telaSistema').hidden = false;
    const s = await Loja.sessao(); $('#quem').textContent = s ? s.email : '';
    const h = location.hash.replace('#', ''); if (TITULOS[h]) est.vista = h;
    if (Loja.demo) { $('#simular').hidden = false; const sd = document.createElement('span'); sd.className = 'selo-demo'; sd.textContent = 'Demonstração'; $('.barra-acoes').prepend(sd); }
    await carregar();
    Loja.aoMudar(carregar);       // demonstração: outra aba mudou
    Loja.ouvirBanco(carregar);    // Supabase: tempo real
    setInterval(carregar, Loja.demo ? 15000 : 20000); // garantia, e atualiza os "há X min"
    relogio(); setInterval(relogio, 30000);
  }

  async function iniciar() {
    setTimeout(() => $('#abertura').classList.add('fim'), 400);
    if (Loja.demo) $('#dicaDemo').hidden = false;
    const s = await Loja.sessao().catch(() => null);
    if (s) return entrarNoSistema();
    $('#telaLogin').hidden = false;
    $('#formLogin').addEventListener('submit', async (e) => {
      e.preventDefault(); const f = e.target; const b = f.querySelector('button'); const er = $('#erroLogin');
      er.hidden = true; b.disabled = true; b.textContent = 'Entrando…';
      try { await Loja.entrar(f.email.value, f.senha.value); f.senha.value = ''; entrarNoSistema(); }
      catch (err) { er.textContent = err.message; er.hidden = false; b.disabled = false; b.textContent = 'Entrar'; }
    });
  }
  iniciar();
})();
