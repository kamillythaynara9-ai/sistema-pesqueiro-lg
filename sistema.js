/* Sistema Pesqueiro LG · uso interno da equipe
   O app do cliente serve só para pedidos feitos nos lagos. A ficha (número que o caixa entrega na entrada),
   a cozinha e o pagamento continuam no sistema do caixa. Aqui a equipe recebe os pedidos do lago,
   lança cada um na ficha do caixa e marca como lançado. */
(function () {
  const CFG = window.PLG_CONFIG || {};
  const DD = window.PLG_DADOS;
  const LAGOS = DD.lagos;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const $vista = $('#vista');
  const $gaveta = $('#gaveta');
  const $gFundo = $('#gavetaFundo');

  const est = {
    dados: null, vista: 'pedidos', filtroLago: 'todos', faltaLancar: false, filtroCmd: 'abertas', busca: '',
    comandaAberta: null, novosVistos: null, somLigado: true, qrSel: null, qrModo: 'lago', qrLago: 'todos'
  };

  /* ---------- utilidades ---------- */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  const horaNum = (iso) => Number(new Date(iso).toLocaleString('en-GB', { hour: '2-digit', hour12: false, timeZone: 'America/Sao_Paulo' }));
  const minutos = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso)) / 60000));
  const desde = (iso) => { const m = minutos(iso); return m < 1 ? 'agora' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); };
  const qtdTxt = (i) => i.unidade === 'kg' ? String(i.qtd).replace('.', ',') + ' kg' : i.qtd + 'x';
  const num = (s) => Number(String(s).replace(/\./g, '').replace(',', '.')) || 0;

  function aviso(t, erro) {
    const a = $('#aviso'); a.textContent = t; a.className = 'aviso' + (erro ? ' erro' : ''); a.hidden = false;
    clearTimeout(aviso.t); aviso.t = setTimeout(() => { a.hidden = true; }, 3000);
  }

  /* ---------- lagos, bancos e fichas ---------- */
  const lagoPorLetra = (id) => LAGOS.find((l) => String(id || '').charAt(0) === l.letra) || null;
  function ponto(id) {
    const p = est.dados && est.dados.pontos.find((x) => x.id === id);
    if (p) return p;
    const l = lagoPorLetra(id);
    return { id: id, nome: 'Banco ' + String(id || '').replace(/\D/g, ''), area: 'lago', lago: l ? l.id : null };
  }
  function lagoDe(pid) { const p = ponto(pid); return LAGOS.find((l) => l.id === p.lago) || lagoPorLetra(pid); }
  const curto = (l) => l ? l.nome.replace(/^Lago (de )?/, '') : '';
  const nBanco = (pid) => String(pid || '').replace(/\D/g, '');
  const local = (pid) => { const l = lagoDe(pid); return (l ? l.nome + ' · ' : '') + ponto(pid).nome; };
  function etqPonto(id) {
    const l = lagoDe(id);
    return '<span class="etq lg ' + (l ? 'lg-' + l.id : '') + '" title="' + esc(local(id)) + '">' + esc(curto(l)) + ' · Banco ' + nBanco(id) + '</span>';
  }
  const selo = (c) => '<span class="ficha"><small>Ficha</small>' + esc(c && c.ficha ? c.ficha : '?') + '</span>';

  function comanda(id) { return est.dados.comandas.find((c) => c.id === id); }
  const abertas = () => est.dados.comandas.filter((c) => c.status === 'aberta' || c.status === 'conta');
  const hoje = (iso) => Loja.diaSP(iso) === Loja.hojeSP();
  const pedidosDa = (c) => est.dados.pedidos.filter((p) => p.comanda_id === c.id && p.status !== 'cancelado');
  const totalAberto = (c) => pedidosDa(c).reduce((s, p) => s + Number(p.total), 0);
  const faltam = (lista) => lista.filter((p) => p.status !== 'cancelado' && !p.lancado);

  const ICONES = {
    garcom: '<svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
    conta: '<svg viewBox="0 0 24 24"><path d="M5 2v20l2.5-1.5L10 22l2-1.5 2 1.5 2.5-1.5L19 22V2l-2.5 1.5L14 2l-2 1.5L10 2 7.5 3.5z"/><path d="M9 8h6M9 12h6"/></svg>',
    peixe: '<svg viewBox="0 0 24 24"><path d="M6.5 12c3-5 9-6 13.5 0-4.5 6-10.5 5-13.5 0Z"/><path d="M6.5 12 2 8v8l4.5-4Z"/></svg>'
  };
  const ICO_IMPR = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v7H6z"/></svg>';
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const NOME_CHAMADO = { garcom: 'chamou a equipe', conta: 'vai embora: conferir a ficha no caixa', peixe: 'pesar e limpar peixe' };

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
    pedidos: ['Pedidos do lago', 'O que chega pelo celular, na ordem em que chegou. Lance na ficha do caixa e marque como lançado.'],
    comandas: ['Fichas', 'Quem está pedindo pelo app hoje, pelo número da ficha da entrada. O pagamento continua no caixa.'],
    pontos: ['Lagos', 'Os 3 lagos e seus bancos: quem está onde e quem está chamando.'],
    cardapio: ['Cardápio', 'Preços e o que está disponível hoje. Muda na hora no celular dos clientes.'],
    qr: ['Placas e QR codes', 'Para imprimir: uma placa por lago, os números dos bancos ou uma placa por banco.'],
    resumo: ['Resumo do dia', 'O que saiu pelo app hoje, por lago e por horário.']
  };

  function desenhar() {
    if (!est.dados) return;
    contadores();
    $$('#menu button').forEach((b) => b.setAttribute('aria-current', b.dataset.vista === est.vista ? 'page' : 'false'));
    $('#titulo').textContent = TITULOS[est.vista][0];
    $('#subtitulo').textContent = TITULOS[est.vista][1];
    const foco = document.activeElement && document.activeElement.closest('#vista') ? document.activeElement.id : null;
    ({ pedidos: vPedidos, comandas: vComandas, pontos: vPontos, cardapio: vCardapio, qr: vQr, resumo: vResumo })[est.vista]();
    const el = foco && document.getElementById(foco);
    if (el) { el.focus(); if (el.setSelectionRange && el.type === 'search') el.setSelectionRange(el.value.length, el.value.length); }
    if (est.comandaAberta) desenharGaveta();
  }

  /* ================= PEDIDOS (cozinha) ================= */
  function blocoChamados() {
    const chs = est.dados.chamados.filter((c) => c.status === 'aberto').sort((a, b) => a.criado_em.localeCompare(b.criado_em));
    if (!chs.length) return '';
    return '<div class="chamados">' + chs.map(function (c) {
      const cm = comanda(c.comanda_id);
      return '<div class="chamado' + (c.tipo === 'conta' ? ' vai' : '') + '"><span class="ico">' + (ICONES[c.tipo] || ICONES.garcom) + '</span><div class="txt"><b>Ficha ' + esc(cm && cm.ficha ? cm.ficha : '?') + ' · ' + esc(cm ? cm.nome : '') + '</b>' +
        esc(local(c.ponto_id)) + ' · ' + esc(NOME_CHAMADO[c.tipo] || c.tipo) + (c.obs ? ': ' + esc(c.obs) : '') + ' <small>· ' + desde(c.criado_em) + '</small></div>' +
        (cm ? '<button class="btn pequeno sec" data-abrir="' + cm.id + '">Ver ficha</button>' : '') +
        '<button class="btn pequeno ok" data-atender="' + c.id + '">Atendido</button></div>';
    }).join('') + '</div>';
  }

  const botaoLancado = (p) => '<button class="lancado" data-lancar="' + p.id + '" aria-pressed="' + !!p.lancado + '" title="' + (p.lancado ? 'Já está na ficha do caixa. Toque para desmarcar.' : 'Marque depois de lançar no sistema do caixa') + '">' +
    '<i></i>' + (p.lancado ? 'Lançado no caixa' : 'Lançar no caixa') + '</button>';

  function cartaoPedido(p) {
    const c = comanda(p.comanda_id);
    const m = minutos(p.criado_em);
    const prox = { novo: ['preparo', 'Começar preparo', 'marinho'], preparo: ['pronto', 'Pronto para levar', 'ok'], pronto: ['entregue', 'Entregue', ''] }[p.status];
    const novo = est.recemChegados && est.recemChegados.indexOf(p.id) >= 0;
    return '<article class="ped ' + p.status + (novo ? ' chegou' : '') + '">' +
      '<div class="ped-topo">' + selo(c) + '<div class="onde">' + etqPonto(p.ponto_id) + '<span class="quem">' + esc(c ? c.nome : '') + ' · pedido #' + p.numero + '</span></div>' +
      '<span class="tempo' + (m >= 20 && p.status !== 'pronto' ? ' atraso' : '') + '" title="Chegou às ' + hora(p.criado_em) + '">' + desde(p.criado_em) + '</span></div>' +
      (p.obs ? '<div class="obs-geral">' + esc(p.obs) + '</div>' : '') +
      '<ul>' + p.itens.map((i) => '<li><b>' + qtdTxt(i) + '</b> ' + esc(i.nome) + (i.opcao ? ' · ' + esc(i.opcao) : '') + (i.obs ? '<span class="obs">' + esc(i.obs) + '</span>' : '') + '</li>').join('') + '</ul>' +
      '<div class="ped-caixa">' + botaoLancado(p) + '<span class="valor">' + brl(p.total) + '</span></div>' +
      '<div class="acoes">' + (prox ? '<button class="btn pequeno ' + prox[2] + '" data-status="' + prox[0] + '" data-id="' + p.id + '">' + prox[1] + '</button>' : '') +
      '<button class="lixo" title="Imprimir pedido" aria-label="Imprimir pedido" data-imprimir="' + p.id + '">' + ICO_IMPR + '</button>' +
      '<button class="lixo" title="Cancelar pedido" aria-label="Cancelar pedido" data-cancelar="' + p.id + '"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button></div></article>';
  }

  function vPedidos() {
    const d = est.dados;
    const doLago = (p) => est.filtroLago === 'todos' || (lagoDe(p.ponto_id) || {}).id === est.filtroLago;
    const doDiaTodos = d.pedidos.filter((p) => hoje(p.criado_em));
    const doDia = doDiaTodos.filter((p) => doLago(p) && (!est.faltaLancar || (!p.lancado && p.status !== 'cancelado')));
    const nFalta = faltam(doDiaTodos).length;
    const col = (st, nome, cor) => {
      const ps = doDia.filter((p) => p.status === st).sort((a, b) => a.criado_em.localeCompare(b.criado_em));
      return '<section class="coluna"><header><i style="background:' + cor + '"></i>' + nome + '<span class="n">' + ps.length + '</span></header>' +
        (ps.map(cartaoPedido).join('') || '<p class="vazio">Nada por aqui.</p>') + '</section>';
    };
    const entregues = doDia.filter((p) => p.status === 'entregue' || p.status === 'cancelado').sort((a, b) => b.criado_em.localeCompare(a.criado_em));
    const contLago = (id) => doDiaTodos.filter((p) => (p.status === 'novo' || p.status === 'preparo' || p.status === 'pronto') && (id === 'todos' || (lagoDe(p.ponto_id) || {}).id === id)).length;
    $vista.innerHTML = blocoChamados() +
      (nFalta ? '<div class="faixa-caixa"><b>' + nFalta + ' pedido' + (nFalta === 1 ? '' : 's') + ' do app ainda não ' + (nFalta === 1 ? 'foi lançado' : 'foram lançados') + ' na ficha do caixa.</b> Lance no sistema do caixa e marque aqui, assim nada sai sem pagar.' +
        '<button class="btn pequeno sec" id="verFalta">' + (est.faltaLancar ? 'Mostrar todos' : 'Ver só esses') + '</button></div>' : '') +
      '<div class="filtros">' + [['todos', 'Todos os lagos']].concat(LAGOS.map((l) => [l.id, l.nome])).map((f) => { const n = contLago(f[0]); return '<button class="filtro" data-lagof="' + f[0] + '" aria-pressed="' + (est.filtroLago === f[0]) + '">' + esc(f[1]) + (n ? ' <span class="n">' + n + '</span>' : '') + '</button>'; }).join('') + '</div>' +
      '<div class="kanban">' + col('novo', 'Novos', 'var(--laranja)') + col('preparo', 'Em preparo', '#5856c9') + col('pronto', 'Prontos para levar', 'var(--ok)') + '</div>' +
      '<details class="entregues painel" style="padding:4px 16px"' + (est.faltaLancar ? ' open' : '') + '><summary>Entregues e cancelados hoje (' + entregues.length + ')</summary>' +
      (entregues.length ? '<table class="tabela"><thead><tr><th>Ficha</th><th>Local</th><th class="esconde">Itens</th><th>Hora</th><th class="direita">Valor</th><th class="direita">Caixa</th></tr></thead><tbody>' +
        entregues.map((p) => { const c = comanda(p.comanda_id); const canc = p.status === 'cancelado'; return '<tr' + (canc ? ' class="riscado"' : '') + '><td><b>' + esc(c && c.ficha ? c.ficha : '?') + '</b> <span class="sub">' + esc(c ? c.nome.split(' ')[0] : '') + '</span></td><td>' + etqPonto(p.ponto_id) + '</td><td class="esconde">' + p.itens.map((i) => qtdTxt(i) + ' ' + esc(i.nome)).join(', ') + '</td><td>' + hora(p.criado_em) + '</td><td class="direita">' + brl(p.total) + '</td><td class="direita">' + (canc ? '<span class="sub">cancelado</span>' : botaoLancado(p)) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="vazio">Nenhum ainda.</p>') +
      '</details>';

    $$('[data-lagof]').forEach((b) => b.addEventListener('click', () => { est.filtroLago = b.dataset.lagof; desenhar(); }));
    const vf = $('#verFalta'); if (vf) vf.addEventListener('click', () => { est.faltaLancar = !est.faltaLancar; desenhar(); });
    ligarAcoesPedidos($vista);
  }

  function ligarAcoesPedidos(raiz) {
    $$('[data-status]', raiz).forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      try { await Loja.statusPedido(b.dataset.id, b.dataset.status); await carregar(); } catch (e) { aviso('Não deu para atualizar o pedido.', true); b.disabled = false; }
    }));
    $$('[data-cancelar]', raiz).forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Cancelar este pedido? Se já foi lançado na ficha do caixa, tire de lá também.')) return;
      try { await Loja.statusPedido(b.dataset.cancelar, 'cancelado'); await carregar(); aviso('Pedido cancelado.'); } catch (e) { aviso('Não deu para cancelar.', true); }
    }));
    $$('[data-lancar]', raiz).forEach((b) => b.addEventListener('click', async () => {
      const valor = b.getAttribute('aria-pressed') !== 'true';
      b.disabled = true;
      try { await Loja.marcarLancado(b.dataset.lancar, valor); await carregar(); aviso(valor ? 'Marcado como lançado no caixa.' : 'Desmarcado.'); } catch (e) { aviso('Não deu para marcar.', true); b.disabled = false; }
    }));
    $$('[data-imprimir]', raiz).forEach((b) => b.addEventListener('click', () => imprimirPedidos([b.dataset.imprimir])));
    $$('[data-atender]', raiz).forEach((b) => b.addEventListener('click', async () => {
      try { await Loja.atenderChamado(b.dataset.atender); await carregar(); } catch (e) { aviso('Não deu para marcar.', true); }
    }));
    $$('[data-abrir]', raiz).forEach((b) => b.addEventListener('click', () => abrirComanda(b.dataset.abrir)));
  }

  /* Comanda impressa para a cozinha ou para o caixa (impressora de cupom de 80 mm) */
  function imprimirPedidos(ids) {
    const ps = ids.map((id) => est.dados.pedidos.find((p) => p.id === id)).filter(Boolean);
    if (!ps.length) return;
    $('#impressao').innerHTML = ps.map(function (p) {
      const c = comanda(p.comanda_id);
      return '<div class="cupom"><div class="c-cab">PESQUEIRO LG · PEDIDO DO LAGO</div>' +
        '<div class="c-ficha">FICHA ' + esc(c && c.ficha ? c.ficha : '?') + '</div>' +
        '<div class="c-local">' + esc(local(p.ponto_id)) + '</div>' +
        '<div class="c-meta">' + esc(c ? c.nome : '') + ' · pedido #' + p.numero + ' · ' + hora(p.criado_em) + '</div>' +
        '<ul>' + p.itens.map((i) => '<li><b>' + qtdTxt(i) + '</b> ' + esc(i.nome) + (i.opcao ? ' (' + esc(i.opcao) + ')' : '') + (i.obs ? '<em>' + esc(i.obs) + '</em>' : '') + '</li>').join('') + '</ul>' +
        (p.obs ? '<div class="c-obs">OBS: ' + esc(p.obs) + '</div>' : '') +
        '<div class="c-total"><span>Total</span><b>' + brl(p.total) + '</b></div><div class="c-pe">Pagamento no caixa</div></div>';
    }).join('');
    document.body.classList.add('modo-cupom');
    window.print();
    setTimeout(() => document.body.classList.remove('modo-cupom'), 500);
  }

  /* ================= FICHAS ================= */
  function vComandas() {
    const d = est.dados;
    const busca = est.busca.replace(/\D/g, '');
    let lista = est.filtroCmd === 'abertas'
      ? abertas().sort((a, b) => (b.status === 'conta') - (a.status === 'conta') || Number(a.ficha) - Number(b.ficha))
      : d.comandas.filter((c) => c.status === 'paga' && c.fechada_em && hoje(c.fechada_em)).sort((a, b) => b.fechada_em.localeCompare(a.fechada_em));
    if (busca) lista = lista.filter((c) => String(c.ficha || '').indexOf(busca) === 0);
    const encerradas = d.comandas.filter((c) => c.status === 'paga' && c.fechada_em && hoje(c.fechada_em)).length;
    $vista.innerHTML = '<div class="filtros">' +
      [['abertas', 'Abertas (' + abertas().length + ')'], ['pagas', 'Encerradas hoje (' + encerradas + ')']].map((f) => '<button class="filtro" data-fcmd="' + f[0] + '" aria-pressed="' + (est.filtroCmd === f[0]) + '">' + f[1] + '</button>').join('') +
      '<span class="espaco"></span><label class="busca"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="buscaFicha" type="search" inputmode="numeric" placeholder="Nº da ficha" aria-label="Buscar pelo número da ficha" value="' + esc(est.busca) + '"></label></div>' +
      (lista.length ? '<div class="grade-comandas">' + lista.map(function (c) {
        const peds = pedidosDa(c);
        const tot = c.status === 'paga' ? c.total : totalAberto(c);
        const nf = faltam(peds).length;
        return '<button class="cmd' + (c.status === 'conta' ? ' conta' : '') + '" data-abrir="' + c.id + '">' +
          '<div class="l1">' + selo(c) + '<div class="cmd-quem"><span class="nome">' + esc(c.nome) + '</span>' + etqPonto(c.ponto_id) + '</div></div>' +
          '<div class="l1"><span class="meta">Pelo app</span><span class="valor">' + brl(tot) + '</span></div>' +
          '<div class="l1"><span class="meta">' + peds.length + ' pedido' + (peds.length === 1 ? '' : 's') + ' · ' + (c.status === 'paga' ? 'encerrada às ' + hora(c.fechada_em) : 'desde ' + hora(c.aberta_em)) + '</span>' +
          (c.status === 'conta' ? '<span class="etq alerta">Vai embora</span>' : nf ? '<span class="etq lg-aviso">Falta lançar ' + nf + '</span>' : peds.length ? '<span class="etq ok">Tudo lançado</span>' : '') + '</div></button>';
      }).join('') + '</div>' : '<div class="painel vazio">' + (busca ? 'Nenhuma ficha ' + esc(busca) + (est.filtroCmd === 'abertas' ? ' aberta.' : ' encerrada hoje.') : est.filtroCmd === 'abertas' ? 'Ninguém pedindo pelo app agora.' : 'Nenhuma ficha encerrada hoje ainda.') + '</div>');
    $$('[data-fcmd]').forEach((b) => b.addEventListener('click', () => { est.filtroCmd = b.dataset.fcmd; desenhar(); }));
    $('#buscaFicha').addEventListener('input', (e) => { est.busca = e.target.value.replace(/\D/g, '').slice(0, 6); desenhar(); });
    ligarAcoesPedidos($vista);
  }

  function abrirComanda(id) { est.comandaAberta = id; desenharGaveta(); mostrarGaveta(); }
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
    const validos = peds.filter((p) => p.status !== 'cancelado');
    const tot = c.status === 'paga' ? Number(c.total) : totalAberto(c);
    const chs = d.chamados.filter((x) => x.comanda_id === c.id && x.status === 'aberto');
    const encerrada = c.status === 'paga';
    const nf = faltam(validos);
    const ST = { novo: 'Novo', preparo: 'Em preparo', pronto: 'A caminho', entregue: 'Entregue', cancelado: 'Cancelado' };

    let html = '<div class="gaveta-topo">' + selo(c) + '<div><h2>' + esc(c.nome) + '</h2><p>' + esc(local(c.ponto_id)) + (c.celular ? ' · ' + esc(c.celular) : '') + ' · desde ' + hora(c.aberta_em) + '</p></div><button class="fechar" aria-label="Fechar" data-fechar>×</button></div><div class="gaveta-corpo">';
    if (chs.length) html += '<div class="chamados" style="margin:0">' + chs.map((x) => '<div class="chamado' + (x.tipo === 'conta' ? ' vai' : '') + '"><span class="ico">' + (ICONES[x.tipo] || ICONES.garcom) + '</span><div class="txt"><b>' + esc(cap(NOME_CHAMADO[x.tipo] || x.tipo)) + '</b>' + esc(x.obs || '') + ' <small>· ' + desde(x.criado_em) + '</small></div><button class="btn pequeno ok" data-atender="' + x.id + '">Atendido</button></div>').join('') + '</div>';

    html += '<div class="bloco"><h3>Pedidos pelo app</h3>' +
      (peds.length ? peds.map((p) => '<div class="ped-gav' + (p.status === 'cancelado' ? ' riscado' : '') + '"><div class="pg-topo"><b>Pedido #' + p.numero + '</b><span class="sub">' + hora(p.criado_em) + ' · ' + ST[p.status] + '</span>' +
        '<button class="lixo" title="Imprimir pedido" aria-label="Imprimir pedido" data-imprimir="' + p.id + '">' + ICO_IMPR + '</button></div>' +
        '<ul class="linhas-cmd">' + p.itens.map((i) => '<li><span>' + qtdTxt(i) + ' ' + esc(i.nome) + (i.opcao ? ' · ' + esc(i.opcao) : '') + (i.obs ? '<small>' + esc(i.obs) + '</small>' : '') + '</span><span>' + brl(i.preco * i.qtd) + '</span></li>').join('') + '</ul>' +
        (p.status === 'cancelado' ? '' : '<div class="ped-caixa">' + botaoLancado(p) + '<span class="valor">' + brl(p.total) + '</span></div>') + '</div>').join('') : '<p class="sub">Nenhum pedido ainda.</p>') +
      '<div class="total-cmd"><span>Total pelo app</span><b>' + brl(tot) + '</b></div></div>';

    if (!encerrada) {
      html += '<div class="bloco"><h3>No caixa</h3>' +
        '<p class="sub" style="margin:0 0 12px">O pagamento é feito no sistema do caixa, na ficha ' + esc(c.ficha || '') + '. Aqui é só para conferir se tudo o que veio pelo app entrou na ficha.</p>' +
        (nf.length ? '<p class="alerta-txt">Falta lançar ' + nf.length + ' pedido' + (nf.length === 1 ? '' : 's') + ' (' + brl(nf.reduce((s, p) => s + Number(p.total), 0)) + ').</p><button class="btn sec largo" id="lancarTudo">Já lancei tudo no caixa</button>' : validos.length ? '<p class="ok-txt">Tudo o que veio pelo app já está na ficha.</p>' : '') +
        '<button class="btn ok largo" id="encerrar" style="margin-top:10px">Encerrar ficha (já pagou no caixa)</button>' +
        '<form class="corrige" id="fCorrige"><label class="campo"><span>Cliente digitou a ficha errada?</span><input name="ficha" inputmode="numeric" maxlength="6" value="' + esc(c.ficha || '') + '"></label><button class="btn sec pequeno">Corrigir</button></form></div>';
    } else {
      html += '<div class="bloco"><p class="ok-txt" style="margin:0">Ficha encerrada às ' + hora(c.fechada_em) + '. O cliente já viu no celular que pode ir embora.</p></div>';
    }
    html += '</div>';
    $gaveta.innerHTML = html;
    $$('[data-fechar]', $gaveta).forEach((b) => b.addEventListener('click', fecharGaveta));
    ligarAcoesPedidos($gaveta);
    if (encerrada) return;

    const lt = $('#lancarTudo');
    if (lt) lt.addEventListener('click', async () => {
      lt.disabled = true;
      try { for (const p of nf) await Loja.marcarLancado(p.id, true); await carregar(); aviso('Tudo marcado como lançado.'); } catch (e) { aviso('Não deu para marcar.', true); lt.disabled = false; }
    });
    $('#encerrar').addEventListener('click', async () => {
      const naCozinha = validos.filter((p) => p.status === 'novo' || p.status === 'preparo').length;
      if (nf.length && !confirm('Ainda tem ' + nf.length + ' pedido(s) do app que não foram lançados no caixa. Encerrar mesmo assim?')) return;
      if (naCozinha && !confirm('Tem ' + naCozinha + ' pedido(s) ainda na cozinha. Encerrar mesmo assim?')) return;
      try { await Loja.fecharComanda(c.id, 'caixa', 0); await carregar(); aviso('Ficha ' + (c.ficha || '') + ' encerrada.'); } catch (err) { aviso(err.message || 'Não deu para encerrar.', true); }
    });
    $('#fCorrige').addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = e.target.ficha.value.replace(/\D/g, '');
      if (!v) { aviso('Digite o número da ficha.', true); return; }
      try { await Loja.corrigirFicha(c.id, v); document.activeElement.blur(); await carregar(); aviso('Ficha corrigida para ' + v + '.'); } catch (err) { aviso(err.message || 'Não deu para corrigir.', true); }
    });
  }

  /* ================= LAGOS ================= */
  function vPontos() {
    const d = est.dados;
    const tile = function (p) {
      const cs = abertas().filter((c) => c.ponto_id === p.id);
      const chs = d.chamados.filter((x) => x.ponto_id === p.id && x.status === 'aberto');
      if (!cs.length) return '<div class="pt livre"><span class="n">' + nBanco(p.id) + '</span><span class="s">Livre</span></div>';
      const c = cs[0]; const tot = cs.reduce((s, x) => s + totalAberto(x), 0);
      const st = chs.length ? chs.map((x) => NOME_CHAMADO[x.tipo]).join(', ') : c.status === 'conta' ? 'vai embora' : 'desde ' + hora(c.aberta_em);
      return '<button class="pt ' + (chs.length || c.status === 'conta' ? 'chamando' : 'ocupado') + '" data-abrir="' + c.id + '"><span class="n">' + nBanco(p.id) + '<em>Ficha ' + esc(c.ficha || '?') + (cs.length > 1 ? ' +' + (cs.length - 1) : '') + '</em></span><span class="s"><b>' + esc(c.nome.split(' ')[0]) + '</b> · ' + esc(st) + '</span><span class="v">' + brl(tot) + '</span></button>';
    };
    let html = blocoChamados() +
      '<div class="legenda"><span><i style="border-style:dashed"></i>Livre</span><span><i style="border-color:var(--marinho)"></i>Pedindo pelo app</span><span><i style="background:var(--laranja-suave);border-color:var(--laranja)"></i>Chamando ou indo embora</span></div>';
    LAGOS.forEach(function (l) {
      const bs = d.pontos.filter((p) => p.lago === l.id && p.ativo).sort((a, b) => a.ordem - b.ordem);
      const oc = bs.filter((p) => abertas().some((c) => c.ponto_id === p.id)).length;
      html += '<p class="rot-area">' + esc(l.nome) + ' <span class="etq lg lg-' + l.id + '">' + oc + ' de ' + bs.length + ' bancos pedindo</span></p>' +
        '<div class="grade-pontos">' + bs.map(tile).join('') + '</div>';
    });
    $vista.innerHTML = html;
    ligarAcoesPedidos($vista);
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

  /* ================= PLACAS E QR CODES ================= */
  const baseCliente = () => (CFG.clienteUrl || location.origin).replace(/\/$/, '');
  function svgQr(texto) {
    const q = qrcode(0, 'M'); q.addData(texto); q.make();
    return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }
  // Três jeitos de sinalizar: placa do lago (recomendado), número do banco (sem QR) e placa por banco.
  function placas() {
    const d = est.dados;
    if (est.qrModo === 'lago') return LAGOS.map((l) => ({ id: 'lago:' + l.id, tipo: 'lago', titulo: l.nome, sub: 'Peça pelo celular', url: baseCliente() + '/?lago=' + l.id, chamada: 'Escaneie, digite o número do seu banco e o da sua ficha. A gente leva até você.' }));
    const bancos = d.pontos.filter((p) => p.ativo && p.lago && (est.qrLago === 'todos' || p.lago === est.qrLago)).sort((a, b) => a.ordem - b.ordem);
    if (est.qrModo === 'numero') return bancos.map((p) => ({ id: 'num:' + p.id, tipo: 'numero', titulo: nBanco(p.id), sub: (lagoDe(p.id) || {}).nome }));
    return bancos.map((p) => ({ id: 'banco:' + p.id, tipo: 'banco', titulo: p.nome, sub: (lagoDe(p.id) || {}).nome, url: baseCliente() + '/?p=' + encodeURIComponent(p.id), chamada: 'Escaneie e peça sem sair do lago' }));
  }
  function placa(x, comCheck) {
    const check = comCheck ? '<label><input type="checkbox" data-qr="' + esc(x.id) + '"' + (est.qrSel.indexOf(x.id) >= 0 ? ' checked' : '') + '> Imprimir esta</label>' : '';
    if (x.tipo === 'numero') return '<div class="qr numero"><div class="sub-lago">' + esc(x.sub) + '</div><div class="grande">' + esc(x.titulo) + '</div><div class="rodape-num">Banco</div>' + check + '</div>';
    return '<div class="qr' + (x.tipo === 'lago' ? ' de-lago' : '') + '"><div class="cab"><img src="img/logo-branca.png" alt="Pesqueiro LG"></div>' +
      '<p class="local">' + esc(x.titulo) + '</p><div class="area">' + esc(x.sub) + '</div>' +
      svgQr(x.url) + '<div class="chamada">' + esc(x.chamada) + '</div>' +
      '<div class="link">' + esc(x.url.replace(/^https?:\/\//, '')) + '</div>' + check + '</div>';
  }
  function vQr() {
    const lista = placas();
    if (!est.qrSel || est.qrSel.modo !== est.qrModo + est.qrLago) { est.qrSel = lista.map((x) => x.id); est.qrSel.modo = est.qrModo + est.qrLago; }
    const MODOS = [['lago', 'Uma placa por lago'], ['numero', 'Números dos bancos'], ['banco', 'Uma placa por banco']];
    const EXPLICA = {
      lago: '<b>Recomendado.</b> São só 3 placas, uma na entrada de cada lago, sem poluir o visual. O QR já diz em qual lago a pessoa está, e ela digita o número do banco e o da ficha. Combine com os números dos bancos.',
      numero: 'Plaquinhas só com o número, para pregar ou pintar em cada banco. É o que o cliente digita no celular quando usa a placa do lago.',
      banco: 'Uma placa com QR em cada banco: o número do banco já vem preenchido. Mais prático para o cliente, mas são ' + est.dados.pontos.filter((p) => p.ativo && p.lago).length + ' placas espalhadas.'
    };
    $vista.innerHTML = '<div class="filtros">' + MODOS.map((m) => '<button class="filtro" data-qrmodo="' + m[0] + '" aria-pressed="' + (est.qrModo === m[0]) + '">' + m[1] + '</button>').join('') +
      '<span class="espaco"></span><button class="btn pequeno" id="imprimir">Imprimir (' + est.qrSel.length + ')</button></div>' +
      '<p class="explica">' + EXPLICA[est.qrModo] + '</p>' +
      (est.qrModo === 'lago' ? '' : '<div class="filtros">' + [['todos', 'Todos os lagos']].concat(LAGOS.map((l) => [l.id, l.nome])).map((f) => '<button class="filtro" data-qrlago="' + f[0] + '" aria-pressed="' + (est.qrLago === f[0]) + '">' + esc(f[1]) + '</button>').join('') + '</div>') +
      '<div class="grade-qr' + (est.qrModo === 'numero' ? ' nums' : est.qrModo === 'lago' ? ' lagos' : '') + '">' + lista.map((x) => placa(x, true)).join('') + '</div>';
    $$('[data-qr]').forEach((c) => c.addEventListener('change', () => {
      const modo = est.qrSel.modo;
      est.qrSel = c.checked ? est.qrSel.concat(c.dataset.qr) : est.qrSel.filter((x) => x !== c.dataset.qr); est.qrSel.modo = modo;
      $('#imprimir').textContent = 'Imprimir (' + est.qrSel.length + ')';
    }));
    $$('[data-qrmodo]').forEach((b) => b.addEventListener('click', () => { est.qrModo = b.dataset.qrmodo; desenhar(); }));
    $$('[data-qrlago]').forEach((b) => b.addEventListener('click', () => { est.qrLago = b.dataset.qrlago; desenhar(); }));
    $('#imprimir').addEventListener('click', () => {
      const sel = lista.filter((x) => est.qrSel.indexOf(x.id) >= 0);
      if (!sel.length) { aviso('Marque pelo menos uma placa.', true); return; }
      $('#impressao').innerHTML = sel.map((x) => placa(x, false)).join('');
      document.body.classList.add(est.qrModo === 'lago' ? 'modo-lago' : est.qrModo === 'numero' ? 'modo-num' : 'modo-qr');
      window.print();
      setTimeout(() => document.body.classList.remove('modo-lago', 'modo-num', 'modo-qr'), 500);
    });
  }

  /* ================= RESUMO DO DIA ================= */
  function vResumo() {
    const d = est.dados;
    const pedHoje = d.pedidos.filter((p) => hoje(p.criado_em) && p.status !== 'cancelado');
    const totalApp = pedHoje.reduce((s, p) => s + Number(p.total), 0);
    const fichas = Array.from(new Set(pedHoje.map((p) => p.comanda_id)));
    const ticket = fichas.length ? totalApp / fichas.length : 0;
    const lanc = pedHoje.filter((p) => p.lancado);
    const pct = pedHoje.length ? Math.round(lanc.length / pedHoje.length * 100) : 100;
    const falta = pedHoje.filter((p) => !p.lancado).reduce((s, p) => s + Number(p.total), 0);

    const contagem = {};
    pedHoje.forEach((p) => p.itens.forEach((i) => { const k = i.nome; contagem[k] = contagem[k] || { q: 0, v: 0, kg: i.unidade === 'kg' }; contagem[k].q += Number(i.qtd); contagem[k].v += i.preco * i.qtd; }));
    const top = Object.entries(contagem).sort((a, b) => b[1].q - a[1].q || b[1].v - a[1].v).slice(0, 8);
    const maxT = top.length ? top[0][1].q : 1;
    const porLago = LAGOS.map((l) => { const ps = pedHoje.filter((p) => (lagoDe(p.ponto_id) || {}).id === l.id); return [l.nome, ps.reduce((s, p) => s + Number(p.total), 0), ps.length]; });
    const maxL = Math.max.apply(null, porLago.map((x) => x[1]).concat(1));
    const horas = {};
    pedHoje.forEach((p) => { const h = horaNum(p.criado_em); horas[h] = (horas[h] || 0) + 1; });
    const hs = Object.keys(horas).map(Number).sort((a, b) => a - b);
    const faixa = hs.length ? Array.from({ length: hs[hs.length - 1] - hs[0] + 1 }, (_, k) => hs[0] + k) : [];
    const maxH = Math.max.apply(null, Object.values(horas).concat(1));
    const pico = hs.length ? hs.reduce((a, b) => (horas[b] > horas[a] ? b : a)) : null;

    $vista.innerHTML = '<div class="kpis">' +
      '<div class="painel kpi destaque"><small>Pedido pelo app hoje</small><div class="v">' + brl(totalApp) + '</div><small>' + pedHoje.length + ' pedido' + (pedHoje.length === 1 ? '' : 's') + '</small></div>' +
      '<div class="painel kpi"><small>Fichas que pediram</small><div class="v">' + fichas.length + '</div><small>média de ' + brl(ticket) + ' por ficha</small></div>' +
      '<div class="painel kpi' + (pct < 100 ? ' atencao' : '') + '"><small>Lançado no caixa</small><div class="v">' + pct + '%</div><small>' + (falta ? 'faltam ' + brl(falta) : 'tudo conferido') + '</small></div>' +
      '<div class="painel kpi"><small>Horário de pico</small><div class="v">' + (pico == null ? '–' : pico + 'h') + '</div><small>' + (pico == null ? 'sem pedidos ainda' : horas[pico] + ' pedido' + (horas[pico] === 1 ? '' : 's') + ' nessa hora') + '</small></div></div>' +
      '<div class="duas-col"><div class="painel"><h3>O que mais saiu</h3>' +
      (top.length ? top.map((t) => '<div class="barra-h"><span class="nome" title="' + esc(t[0]) + '">' + esc(t[0]) + '</span><span class="trilho"><i style="width:' + (t[1].q / maxT * 100).toFixed(1) + '%"></i></span><span>' + (t[1].kg ? String(t[1].q).replace('.', ',') + ' kg' : t[1].q + 'x') + '</span></div>').join('') : '<p class="vazio">Sem pedidos ainda.</p>') +
      '</div><div class="painel"><h3>Por lago</h3>' +
      porLago.map((x) => '<div class="barra-h"><span>' + esc(x[0]) + '</span><span class="trilho"><i class="m" style="width:' + (x[1] / maxL * 100).toFixed(1) + '%"></i></span><span>' + brl(x[1]) + '</span></div>').join('') +
      '<h3 style="margin-top:22px">Pedidos por horário</h3>' +
      (faixa.length ? '<div class="horas">' + faixa.map((h) => '<div class="hora-col' + (h === pico ? ' pico' : '') + '" title="' + (horas[h] || 0) + ' pedido(s) às ' + h + 'h"><span class="b" style="height:' + ((horas[h] || 0) / maxH * 100).toFixed(0) + '%"></span><small>' + h + 'h</small></div>').join('') + '</div>' : '<p class="vazio">Sem pedidos ainda.</p>') +
      '</div></div>' +
      '<p class="sub" style="margin-top:16px">Os valores são só do que foi pedido pelo app. O faturamento total do dia continua no sistema do caixa.</p>';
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
