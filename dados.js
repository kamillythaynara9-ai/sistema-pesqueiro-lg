/* Pesqueiro LG · dados padrão (cardápio e pontos)
   Usado no modo demonstração e como base para o banco (banco.sql do sistema).
   Preços conforme o cardápio do Pesqueiro LG. */
window.PLG_DADOS = (function () {
  const categorias = [
    { id: 'cafe', nome: 'Café da manhã' },
    { id: 'almoco', nome: 'Almoço', nota: 'Acompanha arroz, feijão, salada e batata frita' },
    { id: 'parmegiana', nome: 'À parmegiana', nota: 'Acompanha arroz, feijão, salada e batata frita' },
    { id: 'fds', nome: 'Sábado e domingo', nota: 'Acompanha arroz, couve, torresmo e banana frita' },
    { id: 'porcoes', nome: 'Porções' },
    { id: 'salgados', nome: 'Salgados', nota: 'Fritos na hora' },
    { id: 'pastel', nome: 'Pastel' },
    { id: 'guarnicoes', nome: 'Guarnições' },
    { id: 'bebidas', nome: 'Bebidas' },
    { id: 'lago', nome: 'No lago' },
    { id: 'peixe', nome: 'Tilápia por quilo', nota: '1 kg de filé ≈ 3,5 kg de peixe. Pesado no balcão.' }
  ];

  // [id, categoria, nome, preço, extras]
  const linhas = [
    ['pao-chapa', 'cafe', 'Pão na chapa', 5],
    ['misto', 'cafe', 'Misto quente', 10],
    ['americano', 'cafe', 'Americano', 18],
    ['cafe-leite', 'cafe', 'Café com leite', 5],
    ['chocolate', 'cafe', 'Chocolate', 7],

    ['file-tilapia', 'almoco', 'Filé de tilápia', 30],
    ['file-frango', 'almoco', 'Filé de frango', 30],
    ['contra-file', 'almoco', 'Contra filé', 35],
    ['calabresa', 'almoco', 'Calabresa', 30],
    ['bisteca', 'almoco', 'Bisteca', 30],
    ['ovo-frito', 'almoco', 'Ovo frito', 25],
    ['omelete', 'almoco', 'Omelete', 28],
    ['tilapia-posta', 'almoco', 'Tilápia frita em posta', 60],

    ['parm-tilapia', 'parmegiana', 'Filé de tilápia à parmegiana', 38],
    ['parm-frango', 'parmegiana', 'Filé de frango à parmegiana', 38],
    ['parm-contra', 'parmegiana', 'Contra filé à parmegiana', 42],

    ['feijoada-p', 'fds', 'Feijoada pequena', 45, { dias: 'fds' }],
    ['feijoada-m', 'fds', 'Feijoada média', 65, { dias: 'fds' }],

    ['isca-tilapia', 'porcoes', 'Isca de tilápia', 48],
    ['isca-frango', 'porcoes', 'Isca de frango', 42],
    ['contra-acebolado', 'porcoes', 'Contra filé acebolado', 65],
    ['calabresa-acebolada', 'porcoes', 'Calabresa acebolada', 40],
    ['batata', 'porcoes', 'Batata frita', 33],
    ['mandioca', 'porcoes', 'Mandioca', 35],
    ['cebola', 'porcoes', 'Cebola empanada', 38],
    ['polenta', 'porcoes', 'Polenta', 33],

    ['bolinho-tilapia', 'salgados', 'Bolinho de tilápia', 9],
    ['esfiha', 'salgados', 'Esfiha de carne', 9],
    ['coxinha', 'salgados', 'Coxinha', 8],
    ['bolinho-carne', 'salgados', 'Bolinho de carne', 8],
    ['rissole', 'salgados', 'Rissole', 8],
    ['bolinho-queijo', 'salgados', 'Bolinho de queijo', 8],

    ['pastel-carne', 'pastel', 'Pastel de carne', 10],
    ['pastel-queijo', 'pastel', 'Pastel de queijo', 10],
    ['pastel-pizza', 'pastel', 'Pastel de pizza', 10],
    ['pastel-carne-queijo', 'pastel', 'Pastel de carne com queijo', 11],
    ['pastel-tilapia', 'pastel', 'Pastel de tilápia', 12],

    ['arroz-p', 'guarnicoes', 'Arroz pequeno', 7],
    ['arroz-g', 'guarnicoes', 'Arroz grande', 15],
    ['feijao-p', 'guarnicoes', 'Feijão pequeno', 7],
    ['feijao-g', 'guarnicoes', 'Feijão grande', 14],
    ['salada-p', 'guarnicoes', 'Salada pequena', 7],
    ['salada-m', 'guarnicoes', 'Salada média', 15],
    ['salada-g', 'guarnicoes', 'Salada grande', 18],

    ['lata-ks', 'bebidas', 'Lata e KS (suco e refrigerante)', 7, { opcoes: ['Coca-Cola', 'Coca-Cola Zero', 'Guaraná', 'Fanta laranja', 'Fanta uva', 'Suco KS'] }],
    ['suco-natural', 'bebidas', 'Suco natural', 11, { opcoes: ['Laranja', 'Maracujá', 'Abacaxi'] }],
    ['refri-1l', 'bebidas', 'Refrigerante 1L', 10],
    ['refri-2l', 'bebidas', 'Refrigerante 2L', 14, { opcoes: ['Fanta uva', 'Fanta laranja', 'Guaraná'] }],
    ['coca-2l', 'bebidas', 'Coca-Cola 2L', 15],
    ['caipirinha', 'bebidas', 'Caipirinha', 18],
    ['caipiroska', 'bebidas', 'Caipiroska', 24],
    ['cerveja-lata', 'bebidas', 'Cerveja lata', 7],
    ['heineken-lata', 'bebidas', 'Heineken lata', 10],
    ['cerveja-600', 'bebidas', 'Cerveja 600ml', 14, { opcoes: ['Império', 'Amstel', 'Skol', 'Petra'] }],
    ['itaipava-600', 'bebidas', 'Itaipava 600ml', 11],
    ['heineken-600', 'bebidas', 'Heineken 600ml', 18],

    ['cadeira', 'lago', 'Aluguel de cadeira', 2],

    ['viveiro-suja', 'peixe', 'Tilápia viveiro · suja (kg)', 22, { unidade: 'kg' }],
    ['viveiro-limpa', 'peixe', 'Tilápia viveiro · limpa (kg)', 23, { unidade: 'kg' }],
    ['viveiro-file', 'peixe', 'Tilápia viveiro · filé (kg)', 24, { unidade: 'kg' }],
    ['pescada-suja', 'peixe', 'Tilápia pescada · suja (kg)', 17.9, { unidade: 'kg' }],
    ['pescada-barrigada', 'peixe', 'Tilápia pescada · barrigada e escama (kg)', 18.9, { unidade: 'kg' }],
    ['pescada-posta', 'peixe', 'Tilápia pescada · posta (kg)', 19.9, { unidade: 'kg' }],
    ['pescada-file', 'peixe', 'Tilápia pescada · filé (kg)', 20.9, { unidade: 'kg' }]
  ];

  const cardapio = linhas.map(function (l, i) {
    const x = l[4] || {};
    return {
      id: l[0], categoria: l[1], nome: l[2], preco: l[3],
      unidade: x.unidade || 'un', dias: x.dias || null, opcoes: x.opcoes || null,
      disponivel: true, ordem: i
    };
  });

  // 3 lagos, cada um com bancos numerados. O id do ponto é a letra do lago + o número do banco (E3 = Lago Esportivo, banco 3).
  const lagos = [
    { id: 'laguinho', nome: 'Laguinho', letra: 'G', bancos: 10 },
    { id: 'esportivo', nome: 'Lago Esportivo', letra: 'E', bancos: 15 },
    { id: 'tilapia', nome: 'Lago de Tilápia', letra: 'T', bancos: 15 }
  ];
  const pontos = [];
  lagos.forEach(function (l, k) {
    for (let i = 1; i <= l.bancos; i++) pontos.push({ id: l.letra + i, nome: 'Banco ' + i, area: 'lago', lago: l.id, ordem: (k + 1) * 100 + i, ativo: true });
  });

  return { categorias: categorias, cardapio: cardapio, pontos: pontos, lagos: lagos };
})();
