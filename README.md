# Sistema Pesqueiro LG

Sistema interno com login, só para a equipe do Pesqueiro LG.

- **Pedidos**: o que chega do lago e das mesas, em três colunas (Novos, Em preparo, Prontos para levar), com aviso sonoro, tempo de espera e chamados (chamar a equipe, fechar a conta, pesar e limpar peixe).
- **Comandas**: consumo de cada cliente, lançar item pelo garçom ou peixe pesado (kg), receber (Pix, dinheiro com troco, débito, crédito), desconto e fechar.
- **Pontos**: mapa do lago e do restaurante (livre, ocupado, chamando).
- **Cardápio**: mudar preço, marcar esgotado, item novo.
- **QR codes**: uma placa por ponto, pronta para imprimir.
- **Resumo do dia**: recebido, em aberto, ticket médio, mais vendidos, formas de pagamento, lago × restaurante.

Sem `config.js` preenchido roda em **modo demonstração** (login `demo` / senha `demo`, botão "Simular pedido do lago").

Banco: `banco.sql` (Supabase). Cardápio e pontos padrão em `dados.js`. Camada de dados compartilhada com o app do cliente: `loja.js` (o mesmo arquivo nos dois repositórios).

Feito pela DERS.
