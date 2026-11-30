-- =============================================================
-- Pesqueiro LG · banco de dados (Supabase / Postgres)
-- Cole tudo no Supabase: SQL Editor > New query > Run.
-- Pode rodar de novo sem perder dados (cria só o que falta).
-- Depois cadastre a equipe (final deste arquivo).
-- =============================================================

create extension if not exists pgcrypto;

-- ---------- tabelas ----------
create table if not exists pontos (
  id text primary key,                 -- letra do lago + número do banco: G3 (Laguinho), E3 (Esportivo), T3 (Tilápia)
  nome text not null,                  -- Banco 3
  area text not null check (area in ('lago', 'restaurante')),
  lago text,                           -- laguinho · esportivo · tilapia
  ordem int not null default 0,
  ativo boolean not null default true
);
alter table pontos add column if not exists lago text;

create table if not exists cardapio (
  id text primary key,
  categoria text not null,
  nome text not null,
  preco numeric(10,2) not null check (preco >= 0),
  unidade text not null default 'un' check (unidade in ('un', 'kg')),
  dias text check (dias in ('fds')),   -- 'fds' = só sábado e domingo
  opcoes jsonb,                        -- ["Laranja","Maracujá"]
  disponivel boolean not null default true,
  ordem int not null default 0
);

-- equipe com acesso ao sistema (ligada ao login do Supabase Auth)
create table if not exists equipe (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  papel text not null default 'atendimento' check (papel in ('dono', 'caixa', 'cozinha', 'atendimento')),
  criado_em timestamptz not null default now()
);

-- clientes com conta (Google ou e-mail)
create table if not exists clientes (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null default '',
  celular text not null default '',
  criado_em timestamptz not null default now()
);

create sequence if not exists comanda_numero_seq;
create table if not exists comandas (
  id uuid primary key default gen_random_uuid(),
  numero int not null default nextval('comanda_numero_seq'),
  token uuid not null default gen_random_uuid() unique,   -- segredo do celular do cliente
  cliente_id uuid references clientes(id) on delete set null,
  ponto_id text not null references pontos(id),
  nome text not null,
  celular text not null default '',
  status text not null default 'aberta' check (status in ('aberta', 'conta', 'paga', 'cancelada')),
  aberta_em timestamptz not null default now(),
  fechada_em timestamptz,
  forma_pagamento text,                -- 'caixa': pago no sistema do caixa do pesqueiro
  desconto numeric(10,2) not null default 0,
  total numeric(10,2) not null default 0,
  ficha text not null default ''        -- número da ficha que o caixa entrega na entrada
);
alter table comandas add column if not exists ficha text not null default '';
alter table comandas drop constraint if exists comandas_forma_pagamento_check;
alter table comandas add constraint comandas_forma_pagamento_check check (forma_pagamento in ('caixa', 'pix', 'dinheiro', 'debito', 'credito'));
create index if not exists comandas_ficha_idx on comandas (ficha);
create index if not exists comandas_status_idx on comandas (status);
create index if not exists comandas_cliente_idx on comandas (cliente_id);

create sequence if not exists pedido_numero_seq;
create table if not exists pedidos (
  id uuid primary key default gen_random_uuid(),
  numero int not null default nextval('pedido_numero_seq'),
  comanda_id uuid not null references comandas(id) on delete cascade,
  ponto_id text not null references pontos(id),
  itens jsonb not null,
  obs text not null default '',
  total numeric(10,2) not null default 0,
  status text not null default 'novo' check (status in ('novo', 'preparo', 'pronto', 'entregue', 'cancelado')),
  origem text not null default 'cliente' check (origem in ('cliente', 'equipe')),
  lancado boolean not null default false,  -- a equipe já lançou este pedido na ficha do caixa
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table pedidos add column if not exists lancado boolean not null default false;
create index if not exists pedidos_criado_idx on pedidos (criado_em);
create index if not exists pedidos_comanda_idx on pedidos (comanda_id);

create table if not exists chamados (
  id uuid primary key default gen_random_uuid(),
  comanda_id uuid not null references comandas(id) on delete cascade,
  ponto_id text not null references pontos(id),
  tipo text not null check (tipo in ('garcom', 'conta', 'peixe')),
  obs text not null default '',
  status text not null default 'aberto' check (status in ('aberto', 'atendido')),
  criado_em timestamptz not null default now()
);

-- ---------- quem é da equipe ----------
create or replace function eh_equipe() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from equipe where user_id = auth.uid());
$$;

-- ---------- segurança: ninguém de fora lê ou muda as tabelas direto ----------
alter table pontos enable row level security;
alter table cardapio enable row level security;
alter table equipe enable row level security;
alter table clientes enable row level security;
alter table comandas enable row level security;
alter table pedidos enable row level security;
alter table chamados enable row level security;

drop policy if exists "pontos: todos leem" on pontos;
create policy "pontos: todos leem" on pontos for select using (true);
drop policy if exists "pontos: equipe muda" on pontos;
create policy "pontos: equipe muda" on pontos for all to authenticated using (eh_equipe()) with check (eh_equipe());

drop policy if exists "cardapio: todos leem" on cardapio;
create policy "cardapio: todos leem" on cardapio for select using (true);
drop policy if exists "cardapio: equipe muda" on cardapio;
create policy "cardapio: equipe muda" on cardapio for all to authenticated using (eh_equipe()) with check (eh_equipe());

drop policy if exists "equipe: só a equipe vê" on equipe;
create policy "equipe: só a equipe vê" on equipe for select to authenticated using (eh_equipe());

drop policy if exists "clientes: o próprio ou a equipe" on clientes;
create policy "clientes: o próprio ou a equipe" on clientes for select to authenticated using (id = auth.uid() or eh_equipe());

drop policy if exists "comandas: equipe" on comandas;
create policy "comandas: equipe" on comandas for all to authenticated using (eh_equipe()) with check (eh_equipe());
drop policy if exists "pedidos: equipe" on pedidos;
create policy "pedidos: equipe" on pedidos for all to authenticated using (eh_equipe()) with check (eh_equipe());
drop policy if exists "chamados: equipe" on chamados;
create policy "chamados: equipe" on chamados for all to authenticated using (eh_equipe()) with check (eh_equipe());

-- ---------- regras internas ----------
create or replace function fim_de_semana() returns boolean language sql stable as $$
  select extract(isodow from (now() at time zone 'America/Sao_Paulo')) in (6, 7);
$$;

-- Confere os itens e põe o preço do cardápio (o preço nunca vem do celular)
create or replace function precificar(p_itens jsonb, p_origem text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  it jsonb; c cardapio; q numeric; saida jsonb := '[]'::jsonb; linha jsonb;
begin
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'O pedido está vazio.';
  end if;
  if jsonb_array_length(p_itens) > 30 then raise exception 'Pedido grande demais.'; end if;
  for it in select * from jsonb_array_elements(p_itens) loop
    select * into c from cardapio where id = it->>'id';
    if not found or not c.disponivel then raise exception 'Um item não está mais disponível.'; end if;
    if c.dias = 'fds' and not fim_de_semana() then raise exception '% só sai sábado e domingo.', c.nome; end if;
    if p_origem = 'cliente' and c.unidade = 'kg' then raise exception 'Peixe por quilo é pesado no balcão.'; end if;
    q := (it->>'qtd')::numeric;
    if c.unidade = 'un' then q := floor(q); else q := round(q, 3); end if;
    if q is null or q <= 0 or q > 50 then raise exception 'Quantidade inválida em %.', c.nome; end if;
    linha := jsonb_build_object('id', c.id, 'nome', c.nome, 'preco', c.preco, 'qtd', q, 'unidade', c.unidade);
    if c.opcoes is not null and jsonb_array_length(c.opcoes) > 0 then
      if not (c.opcoes ? coalesce(it->>'opcao', '')) then raise exception 'Escolha o sabor de %.', c.nome; end if;
      linha := linha || jsonb_build_object('opcao', it->>'opcao');
    end if;
    if coalesce(it->>'obs', '') <> '' then linha := linha || jsonb_build_object('obs', left(it->>'obs', 140)); end if;
    saida := saida || jsonb_build_array(linha);
  end loop;
  return saida;
end $$;

create or replace function total_itens(p_itens jsonb) returns numeric language sql immutable as $$
  select coalesce(round(sum((x->>'preco')::numeric * (x->>'qtd')::numeric), 2), 0) from jsonb_array_elements(p_itens) x;
$$;

create or replace function atualizar_total(p_comanda uuid) returns void
language sql security definer set search_path = public as $$
  update comandas set total = (select coalesce(sum(total), 0) from pedidos where comanda_id = p_comanda and status <> 'cancelado')
  where id = p_comanda and status <> 'paga';
$$;

-- recalcula o total da comanda quando um pedido muda (ex.: cancelado pela cozinha)
drop trigger if exists pedidos_total on pedidos;
create or replace function pedidos_total_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform atualizar_total(coalesce(new.comanda_id, old.comanda_id)); return null; end $$;
create trigger pedidos_total after insert or update or delete on pedidos for each row execute function pedidos_total_trg();

-- ---------- funções que o celular do cliente pode chamar ----------
drop function if exists cliente_abrir(text, text, text);
create or replace function cliente_abrir(p_ponto text, p_nome text, p_celular text, p_ficha text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c comandas; uid uuid := auth.uid(); f text := left(regexp_replace(coalesce(p_ficha, ''), '\D', '', 'g'), 6);
begin
  if not exists (select 1 from pontos where id = p_ponto and ativo) then raise exception 'Banco não encontrado.'; end if;
  if length(trim(coalesce(p_nome, ''))) < 2 then raise exception 'Digite seu nome.'; end if;
  if f = '' then raise exception 'Digite o número da sua ficha.'; end if;
  -- quem tem conta e já está com comanda aberta continua na mesma (muda só o ponto)
  if uid is not null then
    select * into c from comandas where cliente_id = uid and status in ('aberta', 'conta') order by aberta_em desc limit 1;
    if found then
      update comandas set ponto_id = p_ponto, ficha = f where id = c.id;
      return jsonb_build_object('token', c.token, 'numero', c.numero);
    end if;
  end if;
  insert into comandas (ponto_id, nome, celular, ficha, cliente_id)
  values (p_ponto, left(trim(p_nome), 60), left(trim(coalesce(p_celular, '')), 20), f,
          case when uid is not null and exists (select 1 from clientes where id = uid) then uid end)
  returning * into c;
  return jsonb_build_object('token', c.token, 'numero', c.numero);
end $$;

create or replace function cliente_ponto(p_token uuid, p_ponto text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from pontos where id = p_ponto and ativo) then raise exception 'Ponto não encontrado.'; end if;
  update comandas set ponto_id = p_ponto where token = p_token and status in ('aberta', 'conta');
end $$;

create or replace function cliente_pedido(p_token uuid, p_itens jsonb, p_obs text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c comandas; its jsonb; p pedidos; recentes int;
begin
  select * into c from comandas where token = p_token;
  if not found or c.status not in ('aberta', 'conta') then raise exception 'Sua comanda já foi fechada. Faça um novo cadastro.'; end if;
  -- trava contra robô / clique repetido: no máximo 6 pedidos em 5 minutos por comanda
  select count(*) into recentes from pedidos where comanda_id = c.id and criado_em > now() - interval '5 minutes';
  if recentes >= 6 then raise exception 'Muitos pedidos seguidos. Aguarde um pouco ou chame a equipe.'; end if;
  its := precificar(p_itens, 'cliente');
  insert into pedidos (comanda_id, ponto_id, itens, obs, total, origem)
  values (c.id, c.ponto_id, its, left(coalesce(p_obs, ''), 200), total_itens(its), 'cliente') returning * into p;
  return jsonb_build_object('numero', p.numero);
end $$;

create or replace function cliente_comanda(p_token uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when c.id is null then null else jsonb_build_object(
    'comanda', jsonb_build_object('numero', c.numero, 'ficha', c.ficha, 'nome', c.nome, 'ponto_id', c.ponto_id, 'status', c.status, 'aberta_em', c.aberta_em, 'total', c.total),
    'pedidos', coalesce((select jsonb_agg(jsonb_build_object('numero', p.numero, 'itens', p.itens, 'total', p.total, 'status', p.status, 'origem', p.origem, 'criado_em', p.criado_em) order by p.criado_em desc) from pedidos p where p.comanda_id = c.id), '[]'::jsonb),
    'chamados', coalesce((select jsonb_agg(distinct h.tipo) from chamados h where h.comanda_id = c.id and h.status = 'aberto'), '[]'::jsonb)
  ) end
  from (select 1) x left join comandas c on c.token = p_token;
$$;

create or replace function cliente_chamar(p_token uuid, p_tipo text, p_obs text) returns void
language plpgsql security definer set search_path = public as $$
declare c comandas;
begin
  select * into c from comandas where token = p_token;
  if not found or c.status not in ('aberta', 'conta') then raise exception 'Comanda não encontrada.'; end if;
  if p_tipo not in ('garcom', 'conta', 'peixe') then raise exception 'Chamado inválido.'; end if;
  if not exists (select 1 from chamados where comanda_id = c.id and tipo = p_tipo and status = 'aberto') then
    insert into chamados (comanda_id, ponto_id, tipo, obs) values (c.id, c.ponto_id, p_tipo, left(coalesce(p_obs, ''), 200));
  end if;
  if p_tipo = 'conta' then update comandas set status = 'conta' where id = c.id; end if;
end $$;

create or replace function cliente_perfil(p_nome text, p_celular text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  insert into clientes (id, nome, celular) values (auth.uid(), left(trim(p_nome), 60), left(trim(coalesce(p_celular, '')), 20))
  on conflict (id) do update set nome = excluded.nome, celular = excluded.celular;
end $$;

create or replace function cliente_visitas() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('numero', numero, 'ficha', ficha, 'ponto_id', ponto_id, 'aberta_em', aberta_em, 'status', status, 'total', total) order by aberta_em desc), '[]'::jsonb)
  from (select * from comandas where cliente_id = auth.uid() and auth.uid() is not null order by aberta_em desc limit 10) v;
$$;

-- ---------- funções da equipe ----------
create or replace function equipe_lancar(p_comanda uuid, p_itens jsonb, p_obs text) returns void
language plpgsql security definer set search_path = public as $$
declare c comandas; its jsonb; st text;
begin
  if not eh_equipe() then raise exception 'Sem permissão.'; end if;
  select * into c from comandas where id = p_comanda;
  if not found or c.status in ('paga', 'cancelada') then raise exception 'Comanda fechada.'; end if;
  its := precificar(p_itens, 'equipe');
  -- peixe pesado e aluguel de cadeira já saem como entregues
  select case when bool_and((x->>'unidade') = 'kg' or (x->>'id') = 'cadeira') then 'entregue' else 'novo' end into st from jsonb_array_elements(its) x;
  insert into pedidos (comanda_id, ponto_id, itens, obs, total, origem, status)
  values (c.id, c.ponto_id, its, left(coalesce(p_obs, ''), 200), total_itens(its), 'equipe', st);
end $$;

create or replace function equipe_fechar(p_comanda uuid, p_forma text, p_desconto numeric) returns void
language plpgsql security definer set search_path = public as $$
declare bruto numeric;
begin
  if not eh_equipe() then raise exception 'Sem permissão.'; end if;
  if p_forma not in ('caixa', 'pix', 'dinheiro', 'debito', 'credito') then raise exception 'Forma de pagamento inválida.'; end if;
  select coalesce(sum(total), 0) into bruto from pedidos where comanda_id = p_comanda and status <> 'cancelado';
  if p_desconto < 0 or p_desconto > bruto then raise exception 'Desconto inválido.'; end if;
  update comandas set status = 'paga', forma_pagamento = p_forma, desconto = round(p_desconto, 2),
    total = round(bruto - p_desconto, 2), fechada_em = now()
  where id = p_comanda and status in ('aberta', 'conta');
  update chamados set status = 'atendido' where comanda_id = p_comanda and status = 'aberto';
end $$;

-- ---------- quem pode chamar o quê ----------
revoke all on function precificar(jsonb, text), atualizar_total(uuid), pedidos_total_trg() from public, anon, authenticated;
grant execute on function cliente_abrir(text, text, text, text), cliente_ponto(uuid, text), cliente_pedido(uuid, jsonb, text),
  cliente_comanda(uuid), cliente_chamar(uuid, text, text) to anon, authenticated;
grant execute on function cliente_perfil(text, text), cliente_visitas(), equipe_lancar(uuid, jsonb, text),
  equipe_fechar(uuid, text, numeric), eh_equipe() to authenticated;

-- ---------- tempo real para o sistema ----------
do $$ begin
  alter publication supabase_realtime add table pedidos, comandas, chamados;
exception when others then null; end $$;

-- ---------- dados iniciais (pontos e cardápio do Pesqueiro LG) ----------
-- 3 lagos com bancos numerados (mesmo desenho do dados.js)
insert into pontos (id, nome, area, lago, ordem)
select l.letra || g, 'Banco ' || g, 'lago', l.id, l.k * 100 + g
from (values ('G', 'laguinho', 1, 10), ('E', 'esportivo', 2, 15), ('T', 'tilapia', 3, 15)) as l(letra, id, k, bancos),
     lateral generate_series(1, l.bancos) g
on conflict (id) do update set lago = excluded.lago, area = 'lago';
-- pontos antigos (L1…, M1…) da primeira versão ficam desligados
update pontos set ativo = false where id ~ '^[LM][0-9]+$';

insert into cardapio (id, categoria, nome, preco, unidade, dias, opcoes, ordem) values
('pao-chapa','cafe','Pão na chapa',5,'un',null,null,0),
('misto','cafe','Misto quente',10,'un',null,null,1),
('americano','cafe','Americano',18,'un',null,null,2),
('cafe-leite','cafe','Café com leite',5,'un',null,null,3),
('chocolate','cafe','Chocolate',7,'un',null,null,4),
('file-tilapia','almoco','Filé de tilápia',30,'un',null,null,5),
('file-frango','almoco','Filé de frango',30,'un',null,null,6),
('contra-file','almoco','Contra filé',35,'un',null,null,7),
('calabresa','almoco','Calabresa',30,'un',null,null,8),
('bisteca','almoco','Bisteca',30,'un',null,null,9),
('ovo-frito','almoco','Ovo frito',25,'un',null,null,10),
('omelete','almoco','Omelete',28,'un',null,null,11),
('tilapia-posta','almoco','Tilápia frita em posta',60,'un',null,null,12),
('parm-tilapia','parmegiana','Filé de tilápia à parmegiana',38,'un',null,null,13),
('parm-frango','parmegiana','Filé de frango à parmegiana',38,'un',null,null,14),
('parm-contra','parmegiana','Contra filé à parmegiana',42,'un',null,null,15),
('feijoada-p','fds','Feijoada pequena',45,'un','fds',null,16),
('feijoada-m','fds','Feijoada média',65,'un','fds',null,17),
('isca-tilapia','porcoes','Isca de tilápia',48,'un',null,null,18),
('isca-frango','porcoes','Isca de frango',42,'un',null,null,19),
('contra-acebolado','porcoes','Contra filé acebolado',65,'un',null,null,20),
('calabresa-acebolada','porcoes','Calabresa acebolada',40,'un',null,null,21),
('batata','porcoes','Batata frita',33,'un',null,null,22),
('mandioca','porcoes','Mandioca',35,'un',null,null,23),
('cebola','porcoes','Cebola empanada',38,'un',null,null,24),
('polenta','porcoes','Polenta',33,'un',null,null,25),
('bolinho-tilapia','salgados','Bolinho de tilápia',9,'un',null,null,26),
('esfiha','salgados','Esfiha de carne',9,'un',null,null,27),
('coxinha','salgados','Coxinha',8,'un',null,null,28),
('bolinho-carne','salgados','Bolinho de carne',8,'un',null,null,29),
('rissole','salgados','Rissole',8,'un',null,null,30),
('bolinho-queijo','salgados','Bolinho de queijo',8,'un',null,null,31),
('pastel-carne','pastel','Pastel de carne',10,'un',null,null,32),
('pastel-queijo','pastel','Pastel de queijo',10,'un',null,null,33),
('pastel-pizza','pastel','Pastel de pizza',10,'un',null,null,34),
('pastel-carne-queijo','pastel','Pastel de carne com queijo',11,'un',null,null,35),
('pastel-tilapia','pastel','Pastel de tilápia',12,'un',null,null,36),
('arroz-p','guarnicoes','Arroz pequeno',7,'un',null,null,37),
('arroz-g','guarnicoes','Arroz grande',15,'un',null,null,38),
('feijao-p','guarnicoes','Feijão pequeno',7,'un',null,null,39),
('feijao-g','guarnicoes','Feijão grande',14,'un',null,null,40),
('salada-p','guarnicoes','Salada pequena',7,'un',null,null,41),
('salada-m','guarnicoes','Salada média',15,'un',null,null,42),
('salada-g','guarnicoes','Salada grande',18,'un',null,null,43),
('lata-ks','bebidas','Lata e KS (suco e refrigerante)',7,'un',null,'["Coca-Cola","Coca-Cola Zero","Guaraná","Fanta laranja","Fanta uva","Suco KS"]',44),
('suco-natural','bebidas','Suco natural',11,'un',null,'["Laranja","Maracujá","Abacaxi"]',45),
('refri-1l','bebidas','Refrigerante 1L',10,'un',null,null,46),
('refri-2l','bebidas','Refrigerante 2L',14,'un',null,'["Fanta uva","Fanta laranja","Guaraná"]',47),
('coca-2l','bebidas','Coca-Cola 2L',15,'un',null,null,48),
('caipirinha','bebidas','Caipirinha',18,'un',null,null,49),
('caipiroska','bebidas','Caipiroska',24,'un',null,null,50),
('cerveja-lata','bebidas','Cerveja lata',7,'un',null,null,51),
('heineken-lata','bebidas','Heineken lata',10,'un',null,null,52),
('cerveja-600','bebidas','Cerveja 600ml',14,'un',null,'["Império","Amstel","Skol","Petra"]',53),
('itaipava-600','bebidas','Itaipava 600ml',11,'un',null,null,54),
('heineken-600','bebidas','Heineken 600ml',18,'un',null,null,55),
('cadeira','lago','Aluguel de cadeira',2,'un',null,null,56),
('viveiro-suja','peixe','Tilápia viveiro · suja (kg)',22,'kg',null,null,57),
('viveiro-limpa','peixe','Tilápia viveiro · limpa (kg)',23,'kg',null,null,58),
('viveiro-file','peixe','Tilápia viveiro · filé (kg)',24,'kg',null,null,59),
('pescada-suja','peixe','Tilápia pescada · suja (kg)',17.90,'kg',null,null,60),
('pescada-barrigada','peixe','Tilápia pescada · barrigada e escama (kg)',18.90,'kg',null,null,61),
('pescada-posta','peixe','Tilápia pescada · posta (kg)',19.90,'kg',null,null,62),
('pescada-file','peixe','Tilápia pescada · filé (kg)',20.90,'kg',null,null,63)
on conflict (id) do nothing;

-- =============================================================
-- CADASTRAR A EQUIPE
-- 1) Supabase > Authentication > Users > Add user (e-mail e senha da pessoa)
-- 2) Rode, trocando o e-mail e o nome:
--    insert into equipe (user_id, nome, papel)
--    select id, 'Nome da pessoa', 'dono' from auth.users where email = 'email@exemplo.com';
-- =============================================================
