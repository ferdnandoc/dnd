# Biblioteca de personagens e criador de fichas - decisão de design

Status: proposta, aguardando revisão da migration `20261223120000_character_library.sql`.

## Objetivo

Cada usuário mantém uma biblioteca pessoal de fichas avulsas, criadas por um assistente
passo a passo (espécie, antecedente, classe, atributos, perícias, equipamento, magias, revisão).
Uma ficha da biblioteca pode ser importada para uma campanha como CÓPIA (sem ligação viva) e
qualquer ficha, da biblioteca ou de campanha, pode ser impressa (A4 ou Carta) ou salva como PDF
pelo navegador.

## Como `characters` está modelada hoje

- `characters` (campaign_id NOT NULL, FK com cascade; owner_user_id nullable = "sem dono", só o
  mestre vê). Filhas: `character_spells`, `character_items`, `character_spell_slots`
  (todas com FK `character_id` cascade).
- RLS de `characters`: ver = dono OU mestre da campanha; criar = mestre OU (dono E membro);
  editar = dono OU mestre; apagar = SÓ o mestre.
- RLS das filhas: dono da ficha OU mestre da campanha, via subquery em `characters`.
  Dependem de `is_campaign_dm` / `is_campaign_member`, que são SECURITY DEFINER e também exigem
  `has_site_invite()`.
- Há gatilhos e consumidores que assumem `campaign_id` não nulo: o gatilho
  `characters_campaign_id_immutable`, `characters_sync_health_band`, o Realtime, `encounter_combatants`
  e todas as telas sob `/campaigns/[id]`.

## Alternativas

### A. `characters.campaign_id` nullable

Menos tabelas, mas altera uma tabela cheia de consumidores:

- Toda política que chama `is_campaign_dm(campaign_id)` passa a receber NULL. Hoje isso retorna
  falso e protege por acaso; qualquer descuido futuro ("dono OU ...") vira vazamento.
- O gatilho de imutabilidade de `campaign_id` teria de permitir NULL -> valor para "importar", ou
  a importação deixaria de ser cópia.
- Fichas avulsas passariam a aparecer em Realtime, em contagens por campanha e em qualquer consulta
  `from characters` sem filtro por campanha. É um aumento de superfície em código que já funciona.
- A cópia por campanha exigiria duplicar a linha de qualquer forma.

### B. Tabela nova `library_characters` (escolhida)

- 100% aditiva: nenhuma tabela, política ou gatilho existente muda.
- RLS trivial e estrita: `owner_user_id = auth.uid()` (mais `has_site_invite()`, como o resto do
  site). Não depende de campanha, mestre nem funções SECURITY DEFINER. O mestre NÃO vê a biblioteca
  de ninguém, só a cópia importada para a sua campanha.
- Itens, magias e espaços ficam como colunas `jsonb` (arrays pequenos com limite de tamanho) na
  própria linha, em vez de três tabelas filhas. Menos políticas para errar, e a ficha avulsa é
  sempre lida e gravada inteira. As colunas das filhas (`character_items` etc.) continuam sendo a
  fonte da verdade dentro da campanha.
- Importar = copiar. Sem FK entre a biblioteca e `characters`: apagar uma não afeta a outra.

Escolhida a B: menor mudança de permissão (nenhuma política existente alterada) e menor risco de
vazamento (a fronteira é uma única condição por dono).

## Importação para a campanha

Função `public.import_library_character(p_library_id, p_campaign_id) returns uuid`:

- `SECURITY INVOKER`, `search_path` fixo. Não usa SECURITY DEFINER.
- Lê a linha da biblioteca sob a RLS do chamador (só encontra se for dele).
- Insere em `characters` com `owner_user_id = created_by = auth.uid()`. Quem decide se pode é a
  política existente de INSERT: mestre da campanha, ou o próprio jogador membro. Quem não é membro
  recebe erro de RLS e nada é gravado.
- Insere itens, magias e espaços a partir do jsonb sob as políticas existentes das filhas (o
  chamador é o dono da ficha recém criada).
- Tudo numa função plpgsql = uma transação (se algo falhar, nada fica pela metade; isto importa
  porque o jogador não pode apagar a própria ficha, só o mestre).
- PV atuais começam iguais ao máximo; espaços de magia começam sem uso.
- Idempotência: importar a mesma ficha duas vezes cria duas cópias independentes. Decisão aceita:
  `characters` não muda para lembrar a origem (importar é copiar, sem ligação).

## Validação na escrita (revisão)

- `library_items_valid`, `library_spells_valid`, `library_slots_valid` e `library_skills_valid` são
  funções IMMUTABLE que nunca levantam erro com entrada estranha, usadas em CHECK. Espelham os
  limites das tabelas filhas (slug 1..120, nome 1..80 quando não há slug, nota até 2000,
  quantidade 1..9999, bônus 0..10, magia única, nível de espaço 1..9 único, máximo 0..9).
  Assim um elemento ruim nunca derruba a importação no meio.
- Tamanho em bytes: items 64 KiB, spells 16 KiB, spell_slots 2 KiB, skill_proficiencies 4 KiB.
  Salvaguardas só entre str/dex/con/int/wis/cha; perícias só chaves conhecidas com `proficient` ou
  `expertise`.
- `updated_at` é mantido por trigger BEFORE UPDATE (invoker, `search_path` fixo).
- As policies usam `(select public.has_site_invite())` (initPlan, avaliado uma vez por consulta).
- Possível melhoria futura (não implementada): teto de fichas por dono.

## Escolhas de regras (5.5e / 2024)

A lógica pura está em `src/lib/creator` (já existia: atributos, bônus de antecedente, montagem da
linha) e ganhou magias iniciais e a revisão com valores derivados. Os dados vêm do compendio (SRD
5.2, CC-BY-4.0, já no seed). Onde o compendio não tem o dado, o assistente aceita preenchimento
manual:

- Atributos, quatro métodos (trocar de método reinicia os valores): "Manual" (o jogador digita os
  seis valores, inteiros de 3 a 20, sem pool nem orçamento; serve para valores de livro ou rolagens
  físicas), "4d6 drop lowest (4d6dl1)" (botão de rolar, mostra o dado descartado riscado, e os totais
  são atribuídos), "Point buy (27 points)" (8 a 15) e "Standard array" (15, 14, 13, 12, 10, 8). O bônus
  de antecedente vale em todos, com teto 20.
- Classe, espécie ou antecedente digitado como "Other..." (fora do compendio): campos manuais para
  dado de vida, salvaguardas, perícias, velocidade e atributos do antecedente.
- Antecedente 2014 (sem `ability_score_options`): o bônus é livre entre os seis atributos
  (+2/+1); a opção "+1 em três" fica desligada.
- Magias iniciais: orçamento de truques e magias preparadas do nível 1 vem de
  `progression/spellcasting` da classe; sem esse dado, o passo fica manual (nenhuma magia exigida).
- Lacunas conhecidas: livro de magias do Mago (6 magias), talentos de origem e escolhas de espécie
  (linhagem, ancestral dracônico), idiomas, ferramentas, e ataques sugeridos não são aplicados
  automaticamente; vão como texto em "características" ou ficam para edição na ficha.

## Impressão

Rotas dedicadas (`/characters/[id]/print` e `/campaigns/[id]/characters/[characterId]/print`),
sem dependências novas: HTML + CSS `@media print`, seletor A4/Carta que injeta `@page { size }`,
botão que chama `window.print()` (o navegador imprime ou salva como PDF). A visão é montada por
uma função pura (`src/lib/print/sheetPrint.ts`) que serve às duas origens.

## Pontos para o revisor

1. Política de `library_characters`: uma condição por dono + `has_site_invite()`; sem política
   para mestre; `anon` sem privilégios.
2. `import_library_character` é invoker, depende só das políticas já existentes.
3. Nenhuma função SECURITY DEFINER nova, nenhuma tabela existente alterada.
4. Realtime: a tabela nova NÃO entra na publicação.
5. Limites: tamanho em bytes e formato dos elementos validados por CHECK (ver "Validação na escrita").
