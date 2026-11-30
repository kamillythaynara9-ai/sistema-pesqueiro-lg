/* Pesqueiro LG · camada de dados
   Mesmo arquivo no app do cliente (pesqueiro-lg) e no sistema (sistema-pesqueiro-lg).
   - Com PLG_CONFIG.supabaseUrl preenchido: usa o Supabase (banco.sql).
   - Sem ele (ou com ?demo na URL): modo demonstração, guardado só neste navegador. */
(function () {
  const CFG = window.PLG_CONFIG || {};
  const D = window.PLG_DADOS;
  const forcarDemo = /[?&]demo\b/.test(location.search);
  const DEMO = forcarDemo || !CFG.supabaseUrl || !CFG.supabaseKey;
  const CHAVE = 'plg-demo-v2';

  let sb = null;
  if (!DEMO && window.supabase) {
    sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
      auth: { persistSession: true, storageKey: 'plg-sessao', flowType: 'pkce', detectSessionInUrl: true }
    });
  }

  /* ---------- utilitários ---------- */
  const agora = () => new Date().toISOString();
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'x' + Math.random().toString(36).slice(2) + Date.now().toString(36));
  const dinheiro = (v) => Math.round(Number(v || 0) * 100) / 100;
  function ehFimDeSemana(d) {
    const dia = new Date((d || new Date()).toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' })).getDay();
    return dia === 0 || dia === 6;
  }
  function hojeSP() {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  }
  function diaSP(iso) {
    return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  }
  function ler(k, padrao) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : padrao; } catch (e) { return padrao; } }
  function gravar(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } }
  function totalItens(itens) { return dinheiro(itens.reduce((s, i) => s + i.preco * i.qtd, 0)); }

  /* ---------- estado do modo demonstração ---------- */
  function estadoDemo() {
    let e = ler(CHAVE, null);
    if (!e || e.dia !== hojeSP()) { e = semente(); gravar(CHAVE, e); }
    return e;
  }
  function salvarDemo(e) { gravar(CHAVE, e); emitir(); }

  function semente() {
    const e = {
      dia: hojeSP(),
      seq: { comanda: 40, pedido: 120 },
      pontos: D.pontos.map((p) => Object.assign({}, p)),
      cardapio: D.cardapio.map((c) => Object.assign({}, c)),
      comandas: [], pedidos: [], chamados: []
    };
    // No app do cliente o banco de demonstração começa vazio.
    if (!window.PLG_SISTEMA) return e;

    const min = (m) => new Date(Date.now() - m * 60000).toISOString();
    const item = (id, qtd, extra) => {
      const c = e.cardapio.find((x) => x.id === id);
      return Object.assign({ id: id, nome: c.nome, preco: c.preco, qtd: qtd, unidade: c.unidade }, extra || {});
    };
    const comanda = (ponto, ficha, nome, abertaMin, status, extra) => {
      const c = Object.assign({
        id: uid(), numero: ++e.seq.comanda, token: uid(), ponto_id: ponto, ficha: String(ficha), nome: nome,
        celular: '(11) 9' + Math.floor(1000 + Math.random() * 8999) + '-' + Math.floor(1000 + Math.random() * 8999),
        status: status, aberta_em: min(abertaMin), fechada_em: null, forma_pagamento: null, desconto: 0, total: 0
      }, extra || {});
      e.comandas.push(c); return c;
    };
    const pedido = (c, itens, criadoMin, status, obs, lancado) => {
      e.pedidos.push({
        id: uid(), numero: ++e.seq.pedido, comanda_id: c.id, ponto_id: c.ponto_id, itens: itens,
        obs: obs || '', total: totalItens(itens), status: status, origem: 'cliente', lancado: !!lancado,
        criado_em: min(criadoMin), atualizado_em: min(Math.max(0, criadoMin - 2))
      });
    };

    // Fichas que já foram embora hoje (para o resumo do dia)
    const encerradas = [
      ['E2', 4, 'Sérgio', 300, [['isca-tilapia', 1], ['heineken-600', 3]]],
      ['T6', 7, 'Família Rocha', 280, [['tilapia-posta', 1], ['coca-2l', 1]]],
      ['E7', 9, 'Paulo', 250, [['pastel-tilapia', 2], ['cerveja-600', 2, { opcao: 'Amstel' }]]],
      ['G1', 11, 'Ana e Luís', 220, [['batata', 1], ['suco-natural', 2, { opcao: 'Maracujá' }]]],
      ['T3', 12, 'Marcos', 200, [['bolinho-tilapia', 6], ['cerveja-lata', 6]]],
      ['E10', 14, 'Cláudia', 170, [['pastel-queijo', 2], ['lata-ks', 1, { opcao: 'Guaraná' }]]]
    ];
    encerradas.forEach(function (p) {
      const c = comanda(p[0], p[1], p[2], p[3], 'paga');
      const itens = p[4].map((x) => item(x[0], x[1], x[2]));
      pedido(c, itens, p[3] - 5, 'entregue', '', true);
      c.total = totalItens(itens); c.forma_pagamento = 'caixa'; c.fechada_em = min(p[3] - 60);
    });

    // Fichas no lago agora
    const c1 = comanda('E3', 15, 'João Pedro', 95, 'aberta');
    pedido(c1, [item('cerveja-600', 2, { opcao: 'Skol' })], 90, 'entregue', '', true);
    pedido(c1, [item('isca-tilapia', 1), item('mandioca', 1)], 6, 'preparo', 'Isca bem sequinha', true);

    const c2 = comanda('T8', 17, 'Renata', 40, 'aberta');
    pedido(c2, [item('pastel-carne-queijo', 2), item('suco-natural', 1, { opcao: 'Laranja' })], 2, 'novo');

    const c3 = comanda('E1', 6, 'Seu Antônio', 130, 'conta');
    pedido(c3, [item('heineken-lata', 4)], 125, 'entregue', '', true);
    pedido(c3, [item('calabresa-acebolada', 1)], 40, 'entregue', '', false);

    const c4 = comanda('G4', 16, 'Carla', 25, 'aberta');
    pedido(c4, [item('batata', 1, { obs: 'Bem crocante' }), item('refri-1l', 1)], 12, 'pronto', '', true);

    const c5 = comanda('T11', 18, 'Bruno', 15, 'aberta');
    pedido(c5, [item('coxinha', 3), item('cerveja-lata', 2)], 1, 'novo');

    e.chamados.push({ id: uid(), comanda_id: c3.id, ponto_id: 'E1', tipo: 'conta', obs: '', status: 'aberto', criado_em: min(4) });
    e.chamados.push({ id: uid(), comanda_id: c1.id, ponto_id: 'E3', tipo: 'peixe', obs: 'Pesquei 3 tilápias, quero limpar em filé', status: 'aberto', criado_em: min(3) });

    e.comandas.forEach((c) => { if (c.status !== 'paga') c.total = totalComanda(e, c.id); });
    return e;
  }

  function totalComanda(e, comandaId) {
    return dinheiro(e.pedidos.filter((p) => p.comanda_id === comandaId && p.status !== 'cancelado').reduce((s, p) => s + p.total, 0));
  }

  /* Valida e precifica os itens pelo cardápio (o preço nunca vem do celular) */
  function precificar(cardapio, itensPedidos, origem) {
    const fds = ehFimDeSemana();
    const saida = [];
    (itensPedidos || []).forEach(function (i) {
      const c = cardapio.find((x) => x.id === i.id);
      if (!c || !c.disponivel) throw new Error('Um item não está mais disponível: ' + (c ? c.nome : i.id));
      if (c.dias === 'fds' && !fds) throw new Error(c.nome + ' só sai sábado e domingo.');
      if (origem === 'cliente' && c.unidade === 'kg') throw new Error('Peixe por quilo é pesado no balcão.');
      const qtd = c.unidade === 'kg' ? Math.round(Number(i.qtd) * 1000) / 1000 : Math.floor(Number(i.qtd));
      if (!(qtd > 0) || qtd > 50) throw new Error('Quantidade inválida em ' + c.nome);
      const it = { id: c.id, nome: c.nome, preco: c.preco, qtd: qtd, unidade: c.unidade };
      if (c.opcoes && c.opcoes.length) {
        if (c.opcoes.indexOf(i.opcao) < 0) throw new Error('Escolha o sabor de ' + c.nome);
        it.opcao = i.opcao;
      }
      if (i.obs) it.obs = String(i.obs).slice(0, 140);
      saida.push(it);
    });
    if (!saida.length) throw new Error('O pedido está vazio.');
    return saida;
  }

  /* ---------- avisos de mudança ---------- */
  const ouvintes = [];
  function emitir() { ouvintes.forEach((f) => { try { f(); } catch (e) { console.error(e); } }); }
  window.addEventListener('storage', (ev) => { if (ev.key === CHAVE) emitir(); });

  /* ---------- API pública ---------- */
  const Loja = {
    demo: DEMO,
    ehFimDeSemana: ehFimDeSemana,
    hojeSP: hojeSP,
    diaSP: diaSP,
    aoMudar(f) { ouvintes.push(f); },

    /* ===== Conta do cliente (Google ou e-mail) ===== */
    async contaAtual() {
      if (DEMO) return ler('plg-conta-demo', null);
      const { data } = await sb.auth.getSession();
      if (!data.session) return null;
      const u = data.session.user; const m = u.user_metadata || {};
      const { data: perfil } = await sb.from('clientes').select('nome, celular').eq('id', u.id).maybeSingle();
      return { id: u.id, email: u.email, nome: (perfil && perfil.nome) || m.full_name || m.name || '', celular: (perfil && perfil.celular) || '', foto: m.avatar_url || '', google: (u.app_metadata || {}).provider === 'google' };
    },
    async entrarGoogle() {
      if (DEMO) {
        const c = { id: 'demo-google', email: 'cliente.demo@gmail.com', nome: 'Cliente Google', celular: '', google: true };
        gravar('plg-conta-demo', c); return c;
      }
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname + location.search } });
      if (error) throw new Error('Não foi possível abrir o Google.');
      return null; // a página vai para o Google e volta logada
    },
    async entrarEmail(email, senha) {
      email = String(email || '').trim().toLowerCase();
      if (DEMO) {
        const c = ler('plg-contas-demo', {})[email];
        if (!c || c.senha !== senha) throw new Error('E-mail ou senha incorretos.');
        const conta = { id: 'demo-' + email, email: email, nome: c.nome, celular: c.celular };
        gravar('plg-conta-demo', conta); return conta;
      }
      const { error } = await sb.auth.signInWithPassword({ email: email, password: senha });
      if (error) throw new Error('E-mail ou senha incorretos.');
      return Loja.contaAtual();
    },
    async criarConta(nome, celular, email, senha) {
      nome = String(nome || '').trim().slice(0, 60); email = String(email || '').trim().toLowerCase();
      if (nome.length < 2) throw new Error('Digite seu nome.');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('E-mail inválido.');
      if (String(senha || '').length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
      if (DEMO) {
        const contas = ler('plg-contas-demo', {});
        if (contas[email]) throw new Error('Já existe uma conta com esse e-mail. Entre com ela.');
        contas[email] = { nome: nome, celular: celular, senha: senha }; gravar('plg-contas-demo', contas);
        const conta = { id: 'demo-' + email, email: email, nome: nome, celular: celular };
        gravar('plg-conta-demo', conta); return conta;
      }
      const { data, error } = await sb.auth.signUp({ email: email, password: senha, options: { data: { full_name: nome, celular: celular }, emailRedirectTo: location.origin + location.pathname } });
      if (error) throw new Error(/registered/i.test(error.message) ? 'Já existe uma conta com esse e-mail.' : 'Não foi possível criar a conta.');
      if (!data.session) return { confirmar: true };
      await Loja.salvarPerfil(nome, celular);
      return Loja.contaAtual();
    },
    async salvarPerfil(nome, celular) {
      nome = String(nome || '').trim().slice(0, 60); celular = String(celular || '').trim().slice(0, 20);
      if (DEMO) { const c = ler('plg-conta-demo', null); if (c) { c.nome = nome; c.celular = celular; gravar('plg-conta-demo', c); } return; }
      const { error } = await sb.rpc('cliente_perfil', { p_nome: nome, p_celular: celular });
      if (error) throw new Error(error.message);
    },
    async sairConta() {
      if (DEMO) { gravar('plg-conta-demo', null); return; }
      await sb.auth.signOut();
    },
    /* Visitas anteriores da conta (comandas já fechadas) */
    async minhasVisitas() {
      if (DEMO) {
        const c = ler('plg-conta-demo', null); if (!c) return [];
        const e = estadoDemo();
        return ler('plg-visitas-demo', []).filter((v) => v.conta === c.id).map(function (v) {
          const k = e.comandas.find((x) => x.token === v.token); if (!k) return null;
          return { numero: k.numero, ficha: k.ficha, ponto_id: k.ponto_id, aberta_em: k.aberta_em, status: k.status, total: k.status === 'paga' ? k.total : totalComanda(e, k.id) };
        }).filter(Boolean).slice(-10).reverse();
      }
      const { data, error } = await sb.rpc('cliente_visitas');
      if (error) return [];
      return data || [];
    },

    /* ===== Lado do cliente ===== */
    async pontos() {
      if (DEMO) return estadoDemo().pontos.filter((p) => p.ativo);
      const { data, error } = await sb.from('pontos').select('*').eq('ativo', true).order('ordem');
      if (error) throw error; return data;
    },
    async cardapio() {
      if (DEMO) return estadoDemo().cardapio.slice().sort((a, b) => a.ordem - b.ordem);
      const { data, error } = await sb.from('cardapio').select('*').order('ordem');
      if (error) throw error; return data.map((c) => Object.assign(c, { preco: Number(c.preco) }));
    },
    async abrirComanda(ponto, nome, celular, ficha) {
      nome = String(nome || '').trim().slice(0, 60); celular = String(celular || '').trim().slice(0, 20);
      ficha = String(ficha || '').replace(/\D/g, '').slice(0, 6);
      if (nome.length < 2) throw new Error('Digite seu nome.');
      if (!ficha) throw new Error('Digite o número da sua ficha.');
      if (DEMO) {
        const e = estadoDemo();
        if (!e.pontos.some((p) => p.id === ponto && p.ativo)) throw new Error('Banco não encontrado. Confira o número.');
        const c = { id: uid(), numero: ++e.seq.comanda, token: uid(), ponto_id: ponto, ficha: ficha, nome: nome, celular: celular, status: 'aberta', aberta_em: agora(), fechada_em: null, forma_pagamento: null, desconto: 0, total: 0 };
        e.comandas.push(c); salvarDemo(e);
        const conta = ler('plg-conta-demo', null);
        if (conta) { const vs = ler('plg-visitas-demo', []); vs.push({ conta: conta.id, token: c.token }); gravar('plg-visitas-demo', vs); }
        return { token: c.token, numero: c.numero };
      }
      const { data, error } = await sb.rpc('cliente_abrir', { p_ponto: ponto, p_nome: nome, p_celular: celular, p_ficha: ficha });
      if (error) throw new Error(error.message); return data;
    },
    async mudarPonto(token, ponto) {
      if (DEMO) {
        const e = estadoDemo(); const c = e.comandas.find((x) => x.token === token);
        if (c && c.status !== 'paga') { c.ponto_id = ponto; salvarDemo(e); }
        return;
      }
      const { error } = await sb.rpc('cliente_ponto', { p_token: token, p_ponto: ponto });
      if (error) throw new Error(error.message);
    },
    async enviarPedido(token, itens, obs) {
      if (DEMO) {
        const e = estadoDemo(); const c = e.comandas.find((x) => x.token === token);
        if (!c || c.status === 'paga' || c.status === 'cancelada') throw new Error('Sua comanda já foi fechada. Faça um novo cadastro.');
        const its = precificar(e.cardapio, itens, 'cliente');
        const p = { id: uid(), numero: ++e.seq.pedido, comanda_id: c.id, ponto_id: c.ponto_id, itens: its, obs: String(obs || '').slice(0, 200), total: totalItens(its), status: 'novo', origem: 'cliente', lancado: false, criado_em: agora(), atualizado_em: agora() };
        e.pedidos.push(p); c.total = totalComanda(e, c.id); salvarDemo(e);
        return { numero: p.numero };
      }
      const { data, error } = await sb.rpc('cliente_pedido', { p_token: token, p_itens: itens, p_obs: obs || '' });
      if (error) throw new Error(error.message); return data;
    },
    async minhaComanda(token) {
      if (DEMO) {
        const e = estadoDemo(); const c = e.comandas.find((x) => x.token === token);
        if (!c) return null;
        // Na demonstração a "cozinha" anda sozinha para mostrar o acompanhamento.
        let mudou = false;
        e.pedidos.filter((p) => p.comanda_id === c.id).forEach(function (p) {
          const s = (Date.now() - new Date(p.criado_em)) / 1000;
          const novo = s < 12 ? 'novo' : s < 40 ? 'preparo' : s < 65 ? 'pronto' : 'entregue';
          const ordem = ['novo', 'preparo', 'pronto', 'entregue'];
          if (p.status !== 'cancelado' && ordem.indexOf(novo) > ordem.indexOf(p.status)) { p.status = novo; p.atualizado_em = agora(); mudou = true; }
        });
        // Na demonstração o caixa confirma o pagamento sozinho alguns segundos depois de pedir a conta.
        if (c.status === 'conta' && c.conta_em && Date.now() - new Date(c.conta_em) > 10000) {
          c.total = totalComanda(e, c.id); c.status = 'paga'; c.forma_pagamento = 'caixa'; c.fechada_em = agora();
          e.chamados.forEach((x) => { if (x.comanda_id === c.id) x.status = 'atendido'; });
          mudou = true;
        }
        if (mudou) gravar(CHAVE, e);
        const chamados = e.chamados.filter((x) => x.comanda_id === c.id && x.status === 'aberto');
        return {
          comanda: { numero: c.numero, ficha: c.ficha, nome: c.nome, ponto_id: c.ponto_id, status: c.status, aberta_em: c.aberta_em, total: totalComanda(e, c.id) },
          pedidos: e.pedidos.filter((p) => p.comanda_id === c.id).sort((a, b) => b.criado_em.localeCompare(a.criado_em)),
          chamados: chamados.map((x) => x.tipo)
        };
      }
      const { data, error } = await sb.rpc('cliente_comanda', { p_token: token });
      if (error) throw new Error(error.message); return data;
    },
    async chamar(token, tipo, obs) {
      if (DEMO) {
        const e = estadoDemo(); const c = e.comandas.find((x) => x.token === token);
        if (!c) throw new Error('Comanda não encontrada.');
        if (!e.chamados.some((x) => x.comanda_id === c.id && x.tipo === tipo && x.status === 'aberto')) {
          e.chamados.push({ id: uid(), comanda_id: c.id, ponto_id: c.ponto_id, tipo: tipo, obs: String(obs || '').slice(0, 200), status: 'aberto', criado_em: agora() });
        }
        if (tipo === 'conta') { c.status = 'conta'; c.conta_em = agora(); }
        salvarDemo(e); return;
      }
      const { error } = await sb.rpc('cliente_chamar', { p_token: token, p_tipo: tipo, p_obs: obs || '' });
      if (error) throw new Error(error.message);
    },

    /* ===== Lado da equipe (sistema) ===== */
    async sessao() {
      if (DEMO) return ler('plg-demo-sessao', null);
      const { data } = await sb.auth.getSession();
      return data.session ? { email: data.session.user.email } : null;
    },
    async entrar(email, senha) {
      if (DEMO) {
        if (String(email).trim().toLowerCase() === 'demo' && senha === 'demo') { gravar('plg-demo-sessao', { email: 'demo' }); return; }
        throw new Error('Na demonstração use usuário demo e senha demo.');
      }
      const { error } = await sb.auth.signInWithPassword({ email: String(email).trim(), password: senha });
      if (error) throw new Error('E-mail ou senha incorretos.');
    },
    async sair() {
      if (DEMO) { try { localStorage.removeItem('plg-demo-sessao'); } catch (e) { /* ok */ } return; }
      await sb.auth.signOut();
    },
    /* Tudo o que o sistema mostra: pontos, cardápio, comandas de hoje e abertas, pedidos e chamados */
    async painel() {
      if (DEMO) {
        const e = estadoDemo();
        return JSON.parse(JSON.stringify({ pontos: e.pontos, cardapio: e.cardapio, comandas: e.comandas, pedidos: e.pedidos, chamados: e.chamados }));
      }
      const desde = new Date(Date.now() - 36 * 3600000).toISOString();
      const [p, c, co, pe, ch] = await Promise.all([
        sb.from('pontos').select('*').order('ordem'),
        sb.from('cardapio').select('*').order('ordem'),
        sb.from('comandas').select('*').or('status.in.(aberta,conta),aberta_em.gte.' + desde).order('aberta_em', { ascending: false }),
        sb.from('pedidos').select('*').gte('criado_em', desde).order('criado_em'),
        sb.from('chamados').select('*').gte('criado_em', desde).order('criado_em')
      ]);
      const erro = [p, c, co, pe, ch].find((r) => r.error);
      if (erro) throw erro.error;
      const num = (x) => Number(x || 0);
      return {
        pontos: p.data,
        cardapio: c.data.map((x) => Object.assign(x, { preco: num(x.preco) })),
        comandas: co.data.map((x) => Object.assign(x, { total: num(x.total), desconto: num(x.desconto) })),
        pedidos: pe.data.map((x) => Object.assign(x, { total: num(x.total) })),
        chamados: ch.data
      };
    },
    async statusPedido(id, status) {
      if (DEMO) {
        const e = estadoDemo(); const p = e.pedidos.find((x) => x.id === id); if (!p) return;
        p.status = status; p.atualizado_em = agora();
        const c = e.comandas.find((x) => x.id === p.comanda_id); if (c) c.total = totalComanda(e, c.id);
        salvarDemo(e); return;
      }
      const { error } = await sb.from('pedidos').update({ status: status }).eq('id', id);
      if (error) throw error;
    },
    /* A equipe marca que já passou o pedido para o sistema do caixa da casa */
    async marcarLancado(id, valor) {
      if (DEMO) { const e = estadoDemo(); const p = e.pedidos.find((x) => x.id === id); if (p) { p.lancado = !!valor; salvarDemo(e); } return; }
      const { error } = await sb.from('pedidos').update({ lancado: !!valor }).eq('id', id);
      if (error) throw error;
    },
    async atenderChamado(id) {
      if (DEMO) { const e = estadoDemo(); const x = e.chamados.find((c) => c.id === id); if (x) x.status = 'atendido'; salvarDemo(e); return; }
      const { error } = await sb.from('chamados').update({ status: 'atendido' }).eq('id', id);
      if (error) throw error;
    },
    /* Comanda aberta pela equipe (mesa do restaurante, balcão) */
    /* Equipe corrige o número da ficha quando o cliente digitou errado */
    async corrigirFicha(comandaId, ficha) {
      ficha = String(ficha || '').replace(/\D/g, '').slice(0, 6);
      if (!ficha) throw new Error('Digite o número da ficha.');
      if (DEMO) { const e = estadoDemo(); const c = e.comandas.find((x) => x.id === comandaId); if (c) { c.ficha = ficha; salvarDemo(e); } return; }
      const { error } = await sb.from('comandas').update({ ficha: ficha }).eq('id', comandaId);
      if (error) throw error;
    },
    async novaComanda(ponto, nome, ficha) {
      ficha = String(ficha || '').replace(/\D/g, '').slice(0, 6);
      nome = String(nome || '').trim().slice(0, 60) || 'Cliente';
      if (DEMO) {
        const e = estadoDemo();
        const c = { id: uid(), numero: ++e.seq.comanda, token: uid(), ponto_id: ponto, ficha: ficha, nome: nome, celular: '', status: 'aberta', aberta_em: agora(), fechada_em: null, forma_pagamento: null, desconto: 0, total: 0 };
        e.comandas.push(c); salvarDemo(e); return c.id;
      }
      const { data, error } = await sb.from('comandas').insert({ ponto_id: ponto, nome: nome, ficha: ficha }).select('id').single();
      if (error) throw error; return data.id;
    },
    /* Lançar itens pela equipe (garçom, peixe pesado no balcão) */
    async lancar(comandaId, itens, obs) {
      if (DEMO) {
        const e = estadoDemo(); const c = e.comandas.find((x) => x.id === comandaId);
        if (!c || c.status === 'paga') throw new Error('Comanda fechada.');
        const its = precificar(e.cardapio, itens, 'equipe');
        e.pedidos.push({ id: uid(), numero: ++e.seq.pedido, comanda_id: c.id, ponto_id: c.ponto_id, itens: its, obs: obs || '', total: totalItens(its), status: its.every((i) => i.unidade === 'kg' || i.id === 'cadeira') ? 'entregue' : 'novo', origem: 'equipe', criado_em: agora(), atualizado_em: agora() });
        c.total = totalComanda(e, c.id); salvarDemo(e); return;
      }
      const { error } = await sb.rpc('equipe_lancar', { p_comanda: comandaId, p_itens: itens, p_obs: obs || '' });
      if (error) throw new Error(error.message);
    },
    async fecharComanda(comandaId, forma, desconto) {
      desconto = dinheiro(desconto);
      if (DEMO) {
        const e = estadoDemo(); const c = e.comandas.find((x) => x.id === comandaId); if (!c) return;
        c.total = dinheiro(totalComanda(e, c.id) - desconto); c.desconto = desconto; c.forma_pagamento = forma; c.status = 'paga'; c.fechada_em = agora();
        e.chamados.forEach((x) => { if (x.comanda_id === c.id) x.status = 'atendido'; });
        salvarDemo(e); return;
      }
      const { error } = await sb.rpc('equipe_fechar', { p_comanda: comandaId, p_forma: forma, p_desconto: desconto });
      if (error) throw new Error(error.message);
    },
    async salvarItem(item) {
      if (DEMO) {
        const e = estadoDemo(); const i = e.cardapio.findIndex((x) => x.id === item.id);
        if (i >= 0) e.cardapio[i] = Object.assign(e.cardapio[i], item); else e.cardapio.push(Object.assign({ ordem: e.cardapio.length, unidade: 'un', disponivel: true }, item));
        salvarDemo(e); return;
      }
      const { error } = await sb.from('cardapio').upsert(item);
      if (error) throw error;
    },
    async salvarPonto(ponto) {
      if (DEMO) {
        const e = estadoDemo(); const i = e.pontos.findIndex((x) => x.id === ponto.id);
        if (i >= 0) e.pontos[i] = Object.assign(e.pontos[i], ponto); else e.pontos.push(ponto);
        salvarDemo(e); return;
      }
      const { error } = await sb.from('pontos').upsert(ponto);
      if (error) throw error;
    },
    /* Demonstração: cria um pedido como se viesse do celular de alguém no lago */
    simularPedido() {
      const e = estadoDemo();
      const nomes = ['Carlos', 'Fernanda', 'Rafael', 'Dona Lúcia', 'Thiago', 'Juliana', 'Roberto', 'Patrícia'];
      const livres = e.pontos.filter((p) => p.area === 'lago' && !e.comandas.some((c) => c.ponto_id === p.id && (c.status === 'aberta' || c.status === 'conta')));
      let c = null;
      if (livres.length && Math.random() < 0.6) {
        const p = livres[Math.floor(Math.random() * livres.length)];
        c = { id: uid(), numero: ++e.seq.comanda, token: uid(), ponto_id: p.id, ficha: String(19 + e.comandas.filter((x) => x.status !== 'paga').length + Math.floor(Math.random() * 3)), nome: nomes[Math.floor(Math.random() * nomes.length)], celular: '', status: 'aberta', aberta_em: agora(), fechada_em: null, forma_pagamento: null, desconto: 0, total: 0 };
        e.comandas.push(c);
      } else {
        const abertas = e.comandas.filter((x) => x.status === 'aberta');
        c = abertas[Math.floor(Math.random() * abertas.length)];
      }
      if (!c) return;
      const opcoes = [
        [['isca-tilapia', 1], ['cerveja-600', 2, 'Amstel']],
        [['pastel-tilapia', 2], ['lata-ks', 2, 'Coca-Cola']],
        [['batata', 1], ['heineken-lata', 3]],
        [['bolinho-tilapia', 6], ['suco-natural', 1, 'Maracujá']],
        [['file-tilapia', 1], ['refri-1l', 1]],
        [['coxinha', 2], ['esfiha', 2], ['caipirinha', 1]]
      ];
      const esc = opcoes[Math.floor(Math.random() * opcoes.length)];
      const its = esc.map(function (x) {
        const k = e.cardapio.find((y) => y.id === x[0]);
        const it = { id: k.id, nome: k.nome, preco: k.preco, qtd: x[1], unidade: k.unidade };
        if (x[2]) it.opcao = x[2];
        return it;
      });
      e.pedidos.push({ id: uid(), numero: ++e.seq.pedido, comanda_id: c.id, ponto_id: c.ponto_id, itens: its, obs: '', total: totalItens(its), status: 'novo', origem: 'cliente', lancado: false, criado_em: agora(), atualizado_em: agora() });
      c.total = totalComanda(e, c.id);
      salvarDemo(e);
    },
    reiniciarDemo() { gravar(CHAVE, semente()); emitir(); },
    /* Tempo real: o sistema recebe aviso quando algo muda no banco */
    ouvirBanco(f) {
      if (DEMO || !sb) return;
      sb.channel('plg-equipe')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'pedidos' }, f)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'comandas' }, f)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'chamados' }, f)
        .subscribe();
    }
  };

  window.Loja = Loja;
})();
