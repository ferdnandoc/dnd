# Ficha inteligente 2B - magias e equipamento do compêndio - design

Data: 2026-11-13
Estado: aguardando revisão
Antecedentes: `docs/superpowers/specs/2026-11-13-smart-sheet-design.md` (entrega 2A, em produção) e o roteiro `docs/superpowers/specs/2026-11-12-vtt-roadmap-design.md`.

## 1. Por quê e para quem

O grupo joga em uma mesa só. A meta do projeto é jogar uma sessão inteira sem abrir D&D Beyond nem Roll20. A 2A entregou a ficha em modo jogo (valores calculados, clique para rolar, PV ao vivo). Ela ainda guarda magias e equipamento como texto livre, e a Armor Class é digitada. Quem joga conjurador abre outro site para ler a magia, e quem troca de armadura refaz a conta de cabeça.

A 2B faz a ficha apontar para o compêndio: o jogador escolhe a magia ou o item de uma lista, lê a descrição ali mesmo, controla espaços de magia, equipa e sintoniza itens, e a CA e os ataques de arma saem da armadura e das armas equipadas.

Sucesso: um jogador de conjurador e outro de guerreiro passam uma sessão usando só a ficha, sem digitar número de CA, dano de arma nem lista de magias.

## 2. Objetivos, não objetivos e antiobjetivos

Objetivos
- Magias da ficha escolhidas do compêndio, agrupadas por nível, com descrição, componentes e etiquetas (ritual, concentração).
- Botões de ataque, dano e resistência da magia sugeridos pelo texto da descrição e confirmados pelo jogador.
- Espaços de magia por nível, com gasto ao conjurar e recuperação.
- Itens do compêndio e itens próprios (homebrew, mágicos) com quantidade, equipado e sintonizado.
- CA calculada pela armadura e pelo escudo equipados, com o ajuste manual.
- Ataques de arma gerados pelas armas equipadas, convivendo com os ataques manuais da 2A.
- Tempo real por linha: mestre e jogador mexendo na mesma ficha não se sobrescrevem.

Não objetivos (ficam para depois)
- Tabela de espaços de magia por classe e nível, e magias conhecidas ou preparadas por classe (precisa das classes do compêndio, subprojeto 5.5).
- Concentração rastreada, duração de efeitos, componentes materiais consumidos.
- Regras de classe que mudam CA ou ataque (Defesa sem Armadura, Estilo de Luta), efeitos de itens mágicos além de um bônus numérico.
- Carga e capacidade de carregar, moedas, comércio.
- Penalidade automática de Força insuficiente para a armadura. Mostra-se um aviso, sem alterar deslocamento.
- Desvantagem automática em Furtividade por armadura. Mostra-se uma etiqueta.
- Remover os textos livres `spells` e `equipment` da ficha. Eles continuam como notas.
- Importar as magias que faltam no banco de produção (ver seção 9).
- Sugestão automática de cura e de magias que escalam por número de projéteis. O jogador preenche à mão.

Antiobjetivos (seria um fracasso mesmo que funcionasse)
- Uma sugestão automática de rolagem que erre em silêncio. O jogador sempre vê o que será rolado e pode corrigir.
- Duplicar o texto das regras dentro da ficha.
- Gasto de espaço de magia que se perca quando duas pessoas mexem na ficha ao mesmo tempo.

## 3. Alternativas consideradas e escolha

Como guardar magias e itens da ficha:
1. **Linhas separadas por magia e por item** (escolhida pelo dono do projeto). Duas tabelas apontando para o compêndio por `slug`. Mestre e jogador adicionando coisas juntos não se sobrescrevem, cada linha chega ao outro pelo tempo real, e uma errata do compêndio vale para todas as fichas. Custo: duas tabelas com regras de acesso próprias.
2. Listas em JSON dentro de `characters`. Menos migração, mas cada alteração regrava a lista inteira e uma de duas edições simultâneas se perde.
3. Copiar o texto da regra para a ficha. A ficha não muda se o compêndio mudar, mas duplica conteúdo e erratas não chegam.

Como as magias viram botões de rolagem (escolha do dono do projeto): o app lê a descrição e **sugere** ataque, resistência e dano; o jogador confirma ou corrige; só o confirmado fica salvo. Alternativas descartadas: o jogador configurar tudo à mão (trabalhoso por magia) e mostrar só a descrição (perde o clique para rolar).

## 4. Dados

Migração A, aditiva:

`character_spells`

| Coluna | Tipo | Observação |
|---|---|---|
| `id` | uuid | chave primária |
| `character_id` | uuid | FK para `characters`, apaga em cascata, imutável depois de criada |
| `spell_slug` | text | `slug` em `compendium_spells`, sem FK (ver 4.3) |
| `prepared` | boolean | padrão verdadeiro; cantrips ignoram |
| `roll_config` | jsonb | ver 4.2 |
| `created_at` | timestamptz | |

Uma magia só entra uma vez por ficha (`unique (character_id, spell_slug)`).

`character_items`

| Coluna | Tipo | Observação |
|---|---|---|
| `id` | uuid | chave primária |
| `character_id` | uuid | FK para `characters`, apaga em cascata, imutável |
| `item_slug` | text | `slug` em `compendium_items`, nulo para item próprio |
| `custom_name` | text | obrigatório quando `item_slug` é nulo, até 80 caracteres |
| `custom_notes` | text | descrição livre do item próprio, até 2000 caracteres |
| `quantity` | int | de 1 a 9999 |
| `equipped` | boolean | |
| `attuned` | boolean | |
| `proficient` | boolean | padrão verdadeiro; vale para armas e armaduras |
| `bonus` | int | de 0 a 10, bônus mágico somado a ataque e dano da arma, ou à CA da armadura e do escudo |
| `created_at` | timestamptz | |

Itens do compêndio repetem em linhas distintas só se o jogador criar duas (por exemplo, duas espadas com bônus diferente). Itens empilháveis usam `quantity`.

`character_spell_slots` (uma linha por nível que a ficha tem)

| Coluna | Tipo | Observação |
|---|---|---|
| `character_id` | uuid | FK para `characters`, apaga em cascata, imutável |
| `level` | int | de 1 a 9 |
| `max` | int | de 0 a 9 |
| `used` | int | de 0 a `max` (restrição no banco) |

Chave primária `(character_id, level)`. O gasto precisa ser atômico, para que dois conjuradores simultâneos não percam um gasto (antiobjetivo da seção 2). Por isso o cliente não grava um `used` calculado por ele: chama duas funções do banco, ambas SECURITY INVOKER, de modo que a regra de acesso da tabela continua valendo:
- `spend_spell_slot(p_character_id uuid, p_level int)`: faz `used = used + 1` somente se `used < max` e levanta `no spell slot available` quando não há espaço ou a linha não existe.
- `restore_spell_slots(p_character_id uuid)`: zera `used` de todos os níveis da ficha.

Mudar `max` é um `update` comum da linha; o cliente grava `max` e `used = min(used, max)` na mesma atualização.

Em `characters`:
- `armor_class_adjust` int, padrão 0, entre -20 e 20.

Os textos livres `spells` e `equipment` ficam como notas, sem mudança.

Migração B, final: remove `armor_class` (passa a ser calculada). Produção não tem fichas, então não há dado a migrar. Segue a ordem da 2A: A, deploy, B.

### 4.1. Acesso

Nas três tabelas, ler, inserir, atualizar e apagar é permitido a quem pode ver a ficha (dono ou mestre da campanha), com a mesma regra de `characters`. O tempo real respeita essa regra. As três entram na publicação `supabase_realtime`. Eventos de INSERT e UPDATE podem ser filtrados por `character_id` na assinatura; eventos de DELETE só trazem a chave primária e não podem ser filtrados por coluna, então o hook os confere contra as linhas que já tem em memória. `character_id` não pode ser alterado depois da criação (gatilho, como foi feito para `characters.campaign_id`).

### 4.2. `roll_config` da magia

Objeto com todos os campos opcionais:

| Campo | Tipo | Significado |
|---|---|---|
| `attack` | boolean | mostra o botão de ataque de magia |
| `save` | `str`..`cha` ou ausente | mostra "CD <valor> <atributo>" (informativo, quem rola é o alvo) |
| `damage_dice` | texto | expressão de dados válida pelo parser de `dice.ts`, sem rótulo |
| `damage_type` | texto | até 30 caracteres |
| `per_slot_dice` | texto | dados extras por nível de espaço acima do nível da magia (ver 5.3) |
| `confirmed` | boolean | o jogador já revisou a sugestão |

Enquanto `confirmed` é falso, a ficha mostra a sugestão com um aviso `Suggested from the spell text - check it` e um botão `Confirm`. As rolagens funcionam mesmo antes de confirmar.

### 4.3. Referência solta ao compêndio

`spell_slug` e `item_slug` não têm chave estrangeira. O compêndio é reimportado por upsert de `slug`, mas o administrador também pode apagar linhas. Se o `slug` não existir, a ficha mostra `Unknown spell (<slug>)` ou `Unknown item (<slug>)`, mantém os campos próprios da linha (quantidade, equipado) e permite remover.

## 5. Regras

Todas em funções puras em `app/src/lib/`, com teste unitário.

### 5.1. CA

- Sem armadura equipada: `10 + mod de Destreza`.
- Armadura leve: `ac_base + mod de Destreza`. Média: `ac_base + min(mod de Destreza, ac_cap_dexmod)`, com o limite 2 quando o dado vier nulo. Pesada: `ac_base`. Conforme `armor_detail.ac_add_dexmod` e `ac_cap_dexmod` do compêndio.
- Escudo equipado: `+2`.
- Bônus de cada peça equipada (`bonus`) soma.
- `armor_class_adjust` soma no fim.
- Armadura é o item com `armor_detail` e categoria `armor`. Escudo é o item com categoria `shield` (o compêndio tem a regra `+2` só no texto, por isso o valor é fixo no código).
- Só uma armadura e um escudo podem estar equipados. Equipar outra desequipa a anterior da mesma categoria, com duas gravações seguidas. O banco não impõe isso: se dois clientes equiparem armaduras diferentes no mesmo instante, `computeArmorClass` usa a de maior CA e a ficha mostra `Two armors equipped`. Esse risco é aceito para uma mesa de amigos.
- O resultado vem com as partes, para o `Show math`.

### 5.2. Ataque de arma

Cada arma equipada (item com `weapon_detail`) gera um ataque:
- Atributo: Destreza se a propriedade `Finesse` existir e o mod de Destreza for maior que o de Força, ou se houver uma propriedade que começa com `Ammunition`; senão Força. As propriedades vêm como textos como `Finesse`, `Ammunition (Range 30/120; Bolt)` e `Versatile (1d10)`: `Finesse` é palavra solta, as outras são comparadas pelo começo, sem diferenciar maiúsculas.
- Ataque: mod + proficiência se `proficient` + `bonus`.
- Dano: `damage_dice` da arma + mod do atributo + `bonus`, tipo `damage_type`.
- A propriedade `Versatile` não é modelada: usa-se o dado base.
- O nome é o da arma. Aparecem depois dos ataques manuais, em `Attacks`.

### 5.3. Magia

Sugestão de rolagem a partir do texto da descrição e de `higher_levels`:
- `attack` verdadeiro se a descrição contém `spell attack` (sem diferenciar maiúsculas).
- `save` é o atributo citado antes de `saving throw` (por exemplo `Dexterity saving throw`). Se houver mais de um, o primeiro.
- `damage_dice` e `damage_type` vêm da primeira ocorrência de `<NdM>` ou `<NdM> + <K>` seguida de `<tipo> damage` na descrição (por exemplo `1d4 + 1 Force damage` dá `1d4+1` e `force`). Sem ocorrência, ficam vazios.
- `per_slot_dice` vem de uma frase em `higher_levels` do tipo `increases by <NdM> for each spell slot level above` (o texto do compêndio traz a palavra `spell`; a busca a aceita opcional). Sem ocorrência, fica vazio.
- Magias que escalam por número de projéteis ("one more dart for each spell slot level above 1") e curas ("regains 2d8 Hit Points") não são sugeridas. O jogador pode preencher o dado e o tipo à mão, inclusive com o tipo `healing`.
- Cantrips cujo dano cresce com o nível do personagem não são escalados automaticamente. O jogador edita o dado.

Conjurar uma magia de nível 1 ou mais:
1. O jogador escolhe o nível do espaço (padrão: o nível da magia; só níveis com espaço disponível e iguais ou acima do nível da magia).
2. O espaço é gasto chamando `spend_spell_slot`. Se falhar com `no spell slot available`, nada mais acontece e aparece `No spell slot available at that level.`
3. Se `per_slot_dice` existe e o espaço é maior que o nível da magia, o dado de dano ganha `per_slot_dice` repetido `(nível do espaço - nível da magia)` vezes, somando as quantidades de dados iguais.
4. Uma mensagem pública `<Nome> casts <Magia> (level N slot)` vai ao log da mesa.

`Cast` não rola nada. O nível usado na conjuração fica só na memória da tela: a linha da magia passa a mostrar `Cast at level N` e o botão `Damage` rola o dado já escalado para esse nível, até uma nova conjuração ou até recarregar a página. Sem conjuração nesta sessão de tela, `Damage` rola o dado base. Nada disso é gravado no banco.

Cantrips não gastam espaço. Ritual e concentração aparecem como etiquetas.

Botão de ataque: `1d20 + proficiência + mod de conjuração + ajuste de ataque de magia`, o mesmo valor que a 2A já calcula. Dano: o dado confirmado, sem bônus de atributo. Resistência: só informa a CD que a 2A já calcula.

### 5.4. Sintonização

No máximo 3 itens sintonizados por ficha, conferido no cliente (o banco não impõe, risco aceito como o da armadura). Tentar sintonizar o quarto mostra `You can attune to at most 3 items.` e não grava. Qualquer item pode ser marcado como sintonizado: nenhum item do compêndio de hoje tem `requires_attunement` verdadeiro, então o campo não serve de filtro.

O `bonus` do item vale só para arma (ataque e dano), armadura e escudo (CA). Efeitos de CA de outros itens, como um Anel de Proteção, o jogador soma em `armor_class_adjust`.

### 5.5. Descanso

Um botão `Restore spell slots` chama `restore_spell_slots` e zera `used` de todos os níveis. Não mexe em PV nem em testes de morte.

## 6. Interface

Tudo em modo jogo, com gravação imediata por linha, sem botão Salvar. O modo edição não muda, exceto `Armor Class`, que sai do formulário e dá lugar a `Armor class adjustment`, e os textos livres, que ganham o rótulo `Notes`.

Esboço do modo jogo, bloco de magias:

```
Spellcasting (Charisma)   Spell save DC 13   [Spell attack +5]
Slots   1: o o o o   2: o o x x   3: o o       [Restore spell slots]

Cantrips
  Fire Bolt      [Attack +5]  [Damage 1d10 fire]   Suggested - check it [Confirm]
Level 1
  Magic Missile  prepared      [Cast]  [Damage 3d4+3 force]
  Shield         prepared      [Cast]

[+ Add spell]
```

Bloco de equipamento:

```
Equipment            Carrying 74 lb
  [x] Chain Mail     equipped     AC 16
  [x] Shield         equipped     +2
  [ ] Longsword  x1  equipped  [bonus +1]
  [ ] Ring of Protection (custom)   attuned
[+ Add item]   [+ Custom item]
```

- `Add spell` e `Add item` abrem uma busca no compêndio (por nome; magias com filtro de nível e classe, itens com filtro de categoria). Clicar adiciona. Magias que já estão na ficha aparecem marcadas na busca e não podem ser adicionadas de novo.
- `Custom item` pede nome, quantidade e notas.
- Cada linha tem remover, com confirmação para itens com bônus ou notas.
- Descrição da magia ou do item abre ao clicar no nome, com o texto do compêndio.
- `Carrying` é a soma de `quantity x weight_lb` dos itens com `slug`, só informativa.
- Os máximos de espaços de magia se definem no próprio bloco: o botão `Edit slots` troca a linha de marcadores por um campo numérico de máximo por nível (1 a 9), gravado por nível na hora. Sem nenhum máximo, a linha mostra `No spell slots. Use Edit slots to set them.` e `Cast` fica desabilitado para magias de nível 1 ou mais.

Em telas estreitas o bloco de espaços de magia quebra em linhas por nível.

## 7. Componentes

| Unidade | Onde | Responsabilidade |
|---|---|---|
| `computeArmorClass`, `weaponAttack`, `canAttune`, `clampSlotMax` | `app/src/lib/inventory.ts` | Regras das seções 5.1, 5.2 e 5.4 e o corte de `used` ao mudar `max`. Puras |
| `suggestSpellRolls`, `castDamageDice`, `validateRollConfig` | `app/src/lib/spells.ts` | Regras da seção 5.3 e do 4.2. Puras |
| `useCharacterInventory` | `app/src/lib/useCharacterInventory.ts` | Carrega as linhas, resolve os `slug` no compêndio em lote e em cache, assina o tempo real por `character_id`, expõe adicionar, remover, equipar, preparar, sintonizar, conjurar |
| `SpellsBlock`, `SlotsRow`, `SpellRow`, `SpellPicker` | `app/src/components/character/play/` | Interface das magias |
| `EquipmentBlock`, `ItemRow`, `ItemPicker`, `CustomItemForm` | `app/src/components/character/play/` | Interface do equipamento |
| `computeSheet` | `app/src/lib/sheet.ts` | Passa a receber os itens equipados e devolver CA com partes e os ataques de arma junto dos manuais |

Substituem os blocos de texto de `Spells` e `Equipment` em `PlayView.tsx` e o `SpellcastingBlock.tsx` atual.

`armor_class` deixa de existir: `CombatBlock.tsx` passa a mostrar a CA calculada, `edit/CombatSection.tsx` e `edit/formState.ts` trocam o campo `Armor Class` por `Armor class adjustment`, e `database.types.ts` é atualizado. A migração B só entra depois que nenhum código lê a coluna.

## 8. Erros e testes

Erros, todos junto da linha afetada e sem perder o que o usuário fez:
- Falha ao gravar uma linha: o valor volta ao anterior e aparece `Could not save. Try again.`
- Falha ao carregar as linhas ou o compêndio: `Could not load spells.` e `Could not load items.`
- Falha ao postar a mensagem de conjuração: o espaço já foi gasto e aparece `Slot spent, but the message could not be posted.`

Testes
- Unitários para cada função pura: CA (sem armadura, leve, média com limite, pesada, escudo, bônus, ajuste), ataque de arma (Finesse, Ammunition, proficiência, bônus), sintonização no limite, corte de `used` ao baixar `max`, sugestão de magia (ataque, resistência, dano com e sem constante, `per_slot_dice` com a palavra `spell`, textos sem nada, textos reais de magias do `seed-data/spells.json`, magias de projéteis e de cura sem sugestão), dado escalado por espaço.
- Teste de banco para as três tabelas: dono e mestre leem e escrevem, outro jogador e quem está fora da campanha não veem nada, restrições de faixa, `item_slug` ou `custom_name` obrigatório, unicidade da magia por ficha, `character_id` imutável, cascata ao apagar a ficha. Para os espaços: `spend_spell_slot` gasta, falha sem espaço e sem linha, dois gastos seguidos no último espaço fazem o segundo falhar, `restore_spell_slots` zera, e outro jogador não consegue chamar nenhuma das duas sobre a ficha alheia.
- Verificação em navegador na stack local, mestre e jogador na mesma ficha: adicionar magia e item, equipar armadura e conferir a CA, equipar arma e rolar o ataque gerado, conjurar gastando um espaço e ver a mensagem no log, adicionar item ao mesmo tempo nos dois lados e ver as duas linhas, sugestão de magia com texto real.

## 9. Produção

- **Pré-requisito: limpar o compêndio de itens antes de construir a 2B** (decisão do dono do projeto). Em produção há 440 itens e 333 nomes distintos: 107 nomes aparecem duas vezes, uma com `slug` `srd_*` e outra sem prefixo. O `shield` sem prefixo está classificado como armadura pesada de CA 2, e o `srd_shield` tem a categoria correta `shield`. Hoje nenhuma ficha aponta para itens, então é o momento mais barato. É uma tarefa própria, anterior ao plano da 2B, e fica a cargo de quem coordena a execução, não de quem constrói os blocos da ficha:
  1. Listar, para cada nome duplicado (sem diferenciar maiúsculas), os dois registros e o que os diferencia (texto, `weapon_detail`, `armor_detail`, custo, peso, categoria).
  2. Manter o registro `srd_*`, que tem o texto mais completo. Se ele não tiver `weapon_detail` ou `armor_detail` e o outro tiver, copiar. Em qualquer divergência de custo, peso ou categoria entre os dois, manter o valor do `srd_*` e listar a divergência para revisão humana.
  3. Apagar o registro sem prefixo, inclusive o `shield` errado.
  4. Mostrar ao dono do projeto a lista final do que será copiado e apagado, e só aplicar com a confirmação dele, como arquivo de migração único (operações por `slug`, sem identificadores gerados), via conector do Supabase e sem `db push`. Em um banco local sem esses registros a migração não faz nada.
  5. Aplicar a mesma limpeza em `app/supabase/seed-data/items.json`, para que uma reimportação não recrie as duplicatas.
  6. Depois da limpeza, nenhum nome de item se repete e nenhum item de categoria `armor` se chama Shield. A busca de itens da ficha não precisa tratar duplicatas.

- Duas migrações, como na 2A. A ordem segura é aplicar A, mesclar, esperar o deploy e só então aplicar B (o site antigo ainda grava `armor_class`). Cada uma como arquivo único, sem `supabase db push`.
- Produção tem 100 das 339 magias do SRD. Para o jogador de conjurador encontrar a magia que quer, vale importar o arquivo `app/supabase/seed-data/spells.json` pelo painel `/admin/compendium`. É um passo do dono do projeto, fora do código.

## 10. Fica para quem constrói

- Nomes exatos de arquivos de teste, divisão em tarefas e ordem das tarefas.
- Detalhes visuais dos blocos além do esboço da seção 6.
- Como paginar ou limitar a lista de resultados da busca, desde que seja usável com 339 magias e 440 itens.
- Se `useCharacterInventory` carrega os `slug` do compêndio em uma consulta por tipo ou por linha, desde que em lote.
