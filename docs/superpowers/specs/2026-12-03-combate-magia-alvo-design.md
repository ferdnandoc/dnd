# Combate: magia com alvo (design para revisão)

Data: 2026-12-03
Estado: design para revisar. NADA daqui foi aplicado no banco. Nenhuma migração foi escrita. Só depois do
ok do dono sai a migração, o pgTAP e a interface.

Base: `2026-12-03-combate-ataque-alvo-design.md` e a migração
`20261227120000_combat_targeted_attacks.sql`, já em produção. Este desenho reaproveita o mesmo
molde: cartão público, resolução só do mestre, função definer para o que o jogador não pode ler,
função invoker para o que só o mestre faz.

## Pedido

Conjurar uma magia mirando um ou mais combatentes:

1. Magia de ataque (Raio de Fogo, Raio de Gelo): rola contra a CA de cada alvo, como o ataque de
   arma, com acerto, erro, crítico e dano rolado.
2. Magia de salvaguarda (Bola de Fogo, Hipnose): cada alvo faz a salvaguarda contra a CD do
   conjurador. Falha: dano inteiro e condição. Sucesso: metade do dano, ou nada, conforme a magia.
3. Magia de área: os alvos saem do gabarito da régua (cone, esfera, linha, cubo) sobre o mapa.
4. Condições vindas da magia, com duração em rodadas, e concentração do alvo e do conjurador.

Mantém o requisito de privacidade do ataque: a mesa nunca vê CA, PV, resistência nem o bônus de
salvaguarda do monstro. Jogador nunca lê `encounter_combatant_stats`.

## Opções consideradas

1. Uma tabela de cartão por magia com colunas por alvo. Descartado: número de alvos é variável.
2. Uma linha por alvo no mesmo `combat_attacks`, ligadas por um id de conjuração. Escolhida. O
   cartão de ataque já tem alvo, atacante, rolagem, dano rolado e resolução; falta só ligar vários
   cartões a uma conjuração e permitir salvaguarda no lugar de ataque.
3. Mensagem de chat tipada. Descartado pelos mesmos motivos do ataque.

## Modelo

### Nova tabela `combat_casts` (a conjuração, pública)

| Coluna | Observação |
|---|---|
| `id`, `campaign_id`, `encounter_id` | como `combat_attacks` |
| `caster_combatant_id`, `caster_character_id`, `caster_user_id`, `caster_label` | quem conjurou |
| `spell_slug`, `spell_name`, `slot_level` | a magia e o espaço usado |
| `kind` | `attack` ou `save` ou `utility` (utility não tem alvo: só anuncia) |
| `save_ability` | `str`..`cha` quando `kind = 'save'` |
| `save_dc` | CD do conjurador, vem do cliente (a ficha calcula) e é pública na mesa real |
| `half_on_save` | boolean, copiado da configuração da magia |
| `damage` | dano rolado por parte, antes de qualquer ajuste (mesmo formato do ataque) |
| `concentration` | a magia exige concentração |
| `visibility` | `public` ou `gm` (rolagem secreta do mestre) |
| `created_at` | |

### Mudança em `combat_attacks` (cartão por alvo)

Colunas novas, todas anuláveis ou com default, então nada existente quebra:

- `cast_id uuid references combat_casts(id) on delete cascade`
- `kind text not null default 'attack' check (kind in ('attack','save'))`
- `save_total int`, `save_natural int check (between 1 and 20)`, `save_success boolean`
  (nulos para ataque). A CD é pública, então mostrar sucesso ou falha não revela o bônus do monstro.
  O total da salvaguarda do monstro NÃO é gravado em coluna pública: só `save_success`. O total fica
  na resolução do mestre.

Regra: para `kind = 'save'`, `hit` e `attack_total` ficam nulos; `natural_roll` já é `not null`,
então a coluna vira nula-permitida ou recebe o d20 da salvaguarda. Decisão aberta 1 abaixo.

### `combat_attack_resolutions` (só do mestre) ganha

- `save_total int`: total da salvaguarda do alvo, incluindo o bônus que a mesa não vê.
- `condition_applied text[]`, `condition_rounds int`: o que foi aplicado.
Nada muda de permissão: continua só mestre, fora do Realtime.

## Funções

1. `combat_declare_cast(...)` SECURITY DEFINER, volátil. Mesmas cautelas de `combat_declare_attack`:
   `search_path = pg_catalog, public`, `auth.uid()` obrigatório, membro da campanha, encontro ativo,
   conjurador e alvos no mesmo encontro. Se o chamador não é o mestre, o conjurador tem de ser
   personagem dele e cada alvo tem de ser visível e revelado (`token_cell_revealed`). Recusa com um
   erro único `invalid cast`. Limites: até 12 alvos por conjuração, nível do espaço 1 a 9.
   - Rola o dano uma vez por conjuração com `roll_dice` (cliente não forja o resultado).
   - `kind = 'attack'`: para cada alvo rola um d20 com o modificador informado e compara com a CA lida
     de `encounter_combatant_stats`, igual ao ataque. Crítico dobra os dados, não o total, por alvo.
   - `kind = 'save'`: para cada alvo monstro rola d20 mais o bônus de salvaguarda lido de
     `encounter_combatant_stats` (precisa existir a coluna, ver decisão aberta 2) e compara com a CD.
     Alvo personagem não tem bônus no banco (a ficha o calcula): o jogador dono rola pela ficha e
     chama `combat_submit_save`, ou o mestre informa o total.
   - Grava a conjuração e um cartão por alvo. Devolve só as linhas públicas.
2. `combat_submit_save(p_attack_id uuid, p_total int, p_natural int)` SECURITY DEFINER estreita: só o
   dono do personagem alvo, uma vez, no cartão ainda não resolvido. Modificador limitado de -10 a 20.
3. `combat_resolve_cast(p_cast_id uuid, p_entries jsonb)` SECURITY INVOKER, só mestre. Para cada alvo
   o mestre confirma `full`, `half` ou `none` (a sugestão vem da regra pura abaixo) e opcionalmente
   uma condição com duração. Trava as linhas, recusa se já resolvidas, aplica o dano por
   `combat_apply_damage`, grava a resolução e marca os cartões, tudo numa transação.
4. `combat_apply_condition(p_combatant_id uuid, p_condition text, p_rounds int)` SECURITY INVOKER,
   só mestre. Usa a coluna `encounter_combatants.conditions` que já existe e uma coluna nova
   `condition_expires jsonb` (condição para rodada de término). Ver decisão aberta 3.
5. Fim por duração: na função que avança a rodada (já existe no combate), remover as condições cujo
   término chegou. Concentração do conjurador: ao iniciar uma conjuração com `concentration`, gravar
   `encounter_combatants.concentrating_on` e encerrar a anterior. Ao aplicar dano, devolver a CD da
   salvaguarda de concentração para o mestre confirmar, sem automatizar a falha.

## Lógica pura no cliente (nenhuma é autoridade)

`src/lib/spellTargeting.ts`, com testes:

- `suggestSaveOutcome(success, halfOnSave)` devolve `full`, `half` ou `none`.
- `targetsInTemplate(tokens, template, grid)` usa `templateCells` de `lib/measure.ts` e devolve os
  alvos cujo centro de célula está na área. O servidor revalida a visibilidade, não a geometria.
- `castPayload(...)` monta o que `combat_declare_cast` recebe, a partir de `planCast`.

A geometria é só conveniência de seleção. O mestre sempre pode adicionar ou tirar alvos antes de
confirmar, igual a uma mesa real.

## Segurança e privacidade

| Risco | Tratamento |
|---|---|
| Mesa lê CA, PV, resistência ou bônus de salvaguarda do monstro | Nenhuma coluna pública guarda isso. `save_success` mostra só sucesso ou falha. O total fica em `combat_attack_resolutions`, só mestre. Teste pgTAP lista as colunas públicas. |
| Jogador mira token escondido ou sob névoa | Recusado dentro de `combat_declare_cast`, erro único. |
| Jogador resolve ou aplica dano | Só `combat_resolve_cast` aplica, e exige `is_campaign_dm`. |
| Jogador forja a rolagem | Dado e dano rolam no servidor. Só o modificador vem do cliente, limitado como no ataque. |
| Jogador envia a salvaguarda de outro | `combat_submit_save` confere o dono do personagem alvo. |
| Duplo clique ou dois mestres | Linhas travadas com `for update`, resolve uma vez. |
| Muitos alvos para estourar o banco | Limite de 12 alvos e de 8 partes de dano por conjuração. |
| Busca binária do bônus de salvaguarda | Inerente ao jogo (a mesa vê sucesso ou falha). Aceito, como a CA no ataque. |

## Decisões abertas para o dono

1. `natural_roll` é `not null` hoje e o cartão de salvaguarda não tem rolagem de ataque. Opção A:
   afrouxar para nulo no cartão de salvaguarda. Opção B: guardar o d20 da salvaguarda ali mesmo.
   Recomendado: A, com um check que exige `natural_roll` quando `kind = 'attack'`.
2. O bônus de salvaguarda do monstro precisa estar em `encounter_combatant_stats`. Hoje a tabela tem a
   CA. Recomendado: coluna `save_bonuses jsonb` (as seis habilidades), preenchida ao criar o
   encontro a partir do monstro do compêndio, só mestre.
3. Duração das condições. Recomendado: `condition_expires jsonb` mapeando condição para a rodada em
   que termina, e a função de avançar rodada limpa o que venceu. Condições sem duração ficam como
   hoje, só pelo mestre.
4. Concentração do monstro. Recomendado só rastrear o nome e mostrar a CD ao mestre, sem rolar a
   salvaguarda de Constituição sozinho, porque a falha tem efeitos que o mestre decide.
5. Magia que cura (Curar Ferimentos) e magia de utilidade com alvo (Bênção). Recomendado: cura passa
   por `combat_apply_healing` no mesmo cartão. Bênção e semelhantes só anunciam e aplicam condição.

## Plano de entrega, uma PR por passo

1. Migração aditiva: `combat_casts`, colunas novas, `save_bonuses`, RLS, rollback no cabeçalho.
2. `combat_declare_cast` e `combat_submit_save`, mais pgTAP de privacidade (jogador não lê a
   resolução, não mira token escondido, não resolve).
3. `combat_resolve_cast` e `combat_apply_condition`, mais pgTAP de atomicidade.
4. `lib/spellTargeting.ts` com testes e a interface: seletor de alvos pelo gabarito, cartão de
   conjuração na mesa, confirmação do mestre por alvo.
5. Duração de condições e concentração no combate.

## Rollback

Cada migração traz o seu: tirar de `supabase_realtime`, `drop function` das funções novas, `drop
table combat_casts` e `alter table ... drop column` das colunas novas. Nada existente é alterado
além de colunas aditivas.

## Fora desta versão

Cobertura e linha de visão, ações de lenda e reação (Escudo, Contrafeitiço), magias com alvo em
vários passos (Nuvem de Adagas), invocações e a ficha de monstros conjurados.
