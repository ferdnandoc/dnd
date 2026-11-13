# Ficha inteligente - design

Data: 2026-11-13
Estado: aguardando revisão
Roteiro: `docs/superpowers/specs/2026-11-12-vtt-roadmap-design.md`, subprojeto 5.2

## 1. Objetivo

Fazer a ficha de personagem trabalhar durante o jogo: os valores derivados
são calculados a partir das regras, cada valor rolável vira um botão que
publica a rolagem no log da mesa, e o que muda em combate (PV, testes de
morte) é ajustado na hora e aparece ao vivo para o mestre.

Critério de sucesso: um jogador passa a sessão inteira com a ficha aberta
em modo jogo, sem digitar `/r` e sem fazer conta de cabeça.

## 2. Decisões já tomadas

| Decisão | Escolha |
|---|---|
| Entrega | Duas. 2A: cálculo, clique para rolar, tempo real. 2B: magias e equipamento ligados ao compêndio. |
| Tela | Modo jogo (padrão) e modo edição, na mesma página. |
| Valores calculados | Calculados pelas regras, com campo de ajuste manual somado ao resultado. |
| Dados existentes | Não há nenhuma ficha em produção. As colunas podem mudar sem migrar dados. |

Este documento detalha a entrega 2A. A entrega 2B está esboçada na seção 9
e ganha spec própria.

## 3. Fora do escopo da 2A

- Magias, espaços de magia e equipamento vindos do compêndio (2B).
- CA calculada pela armadura (2B). Na 2A a CA continua digitada.
- Criador de personagem guiado e subida de nível (subprojeto 5.5).
- Dano crítico automático, rerrolagens e efeitos de condição.
- Tracker de iniciativa (subprojeto 5.3). A 2A só rola a iniciativa no log.
- Dados de vida e descanso curto ou longo.

## 4. O que a 2A entrega

### 4.1. Modo jogo

A página da ficha abre em modo jogo. Nada ali é campo de formulário, exceto
os controles rápidos da seção 4.3.

Cada item abaixo é um botão que rola e publica no log da mesa:

| Botão | Expressão | Rótulo no log |
|---|---|---|
| Teste de atributo (6) | `1d20 + mod` | `<Nome>: Strength check` |
| Teste de resistência (6) | `1d20 + mod + proficiência se houver` | `<Nome>: Dexterity save` |
| Perícia (18) | `1d20 + mod + proficiência ou especialização` | `<Nome>: Stealth` |
| Iniciativa | `1d20 + mod de Destreza` | `<Nome>: Initiative` |
| Ataque (por ataque) | `1d20 + mod + proficiência se houver` | `<Nome>: Longsword attack` |
| Dano (por ataque) | `dado de dano + mod se houver` | `<Nome>: Longsword damage` |
| Ataque de magia | `1d20 + mod de conjuração + proficiência` | `<Nome>: Spell attack` |
| Teste de morte | `1d20` | `<Nome>: Death save` |

Todo valor soma também o ajuste manual correspondente (seção 5.2).

Valores exibidos sem rolagem: bônus de proficiência, CA, deslocamento,
percepção passiva, CD de magia, PV máximo.

### 4.2. Vantagem, desvantagem e rolagem secreta

- Um seletor de três estados no topo da ficha: `Normal`, `Advantage`,
  `Disadvantage`. Vale para a próxima rolagem de d20 e volta a `Normal`
  depois dela. Funciona em tablet, sem teclado.
- Atalhos de teclado e mouse: Shift+clique rola com vantagem, Alt+clique com
  desvantagem, sem mexer no seletor.
- Vantagem vira `2d20kh1`, desvantagem vira `2d20kl1`. Rolagens de dano
  ignoram o seletor.
- Uma caixa `Secret` no topo faz a rolagem sair como secreta (visível a quem
  rolou e ao mestre). Fica marcada até ser desmarcada.

### 4.3. Controles rápidos, salvos na hora

- PV atual: campo de quantidade com os botões `Damage` e `Heal`. Dano
  consome primeiro os PV temporários. Cura não passa do PV máximo. PV atual
  não fica abaixo de 0.
- PV temporário: campo numérico.
- Testes de morte: três marcadores de sucesso e três de falha.

Cada alteração é gravada sozinha, sem botão Salvar, e envia só a coluna que
mudou.

### 4.4. Retorno da rolagem

Ao rolar, a ficha mostra por 4 segundos, junto ao botão clicado, o total e
os dados sorteados. O log da mesa (painel lateral) passa a aparecer também
na página da ficha e recebe a rolagem como qualquer outra.

Se a rolagem falhar, a mensagem `Could not roll. Try again.` aparece no
mesmo lugar.

### 4.5. Modo edição

Um botão `Edit` troca para o formulário completo, com `Save` e `Cancel`. O
formulário atual é dividido em seções (identidade, atributos e perícias,
combate, ataques, conjuração, textos). Mudanças em relação a hoje:

- Somem os campos que passam a ser calculados (bônus de proficiência, CD de
  magia, bônus de ataque de magia) e entram os campos de ajuste.
- Cada perícia e cada resistência ganha um ajuste numérico, recolhido por
  padrão atrás de um controle `Adjustments`.
- Ataques deixam de ser três textos livres e passam a ser estruturados
  (seção 5.3).
- `Save` envia só os campos que o usuário alterou em relação ao que foi
  carregado. Assim, editar o histórico do personagem não desfaz o dano que
  o mestre aplicou enquanto o formulário estava aberto.

### 4.6. Tempo real

A ficha assina as alterações da própria linha. Se o mestre e o jogador
estão com a mesma ficha aberta, o que um muda aparece para o outro em menos
de um segundo. Em modo edição, as alterações recebidas atualizam só os
campos que o usuário ainda não tocou.

## 5. Regras de cálculo

Todas ficam em funções puras em `app/src/lib/`, com teste unitário.

### 5.1. Fórmulas

| Valor | Fórmula |
|---|---|
| Modificador de atributo | `floor((valor - 10) / 2)` |
| Bônus de proficiência | `2 + floor((nível - 1) / 4)` + ajuste |
| Teste de atributo | mod + ajuste |
| Teste de resistência | mod + proficiência se proficiente + ajuste |
| Perícia | mod + proficiência (x2 se especialização) + ajuste |
| Percepção passiva | `10 +` perícia Percepção |
| Iniciativa | mod de Destreza + ajuste |
| CD de magia | `8 +` proficiência + mod de conjuração + ajuste |
| Ataque de magia | proficiência + mod de conjuração + ajuste |
| Ataque | mod do atributo do ataque + proficiência se proficiente + ajuste |
| Dano | dado de dano + mod do atributo se marcado + ajuste |

Nível vai de 1 a 20. Sem atributo de conjuração escolhido, CD e ataque de
magia não aparecem.

### 5.2. Ajustes manuais

Um ajuste é um inteiro entre -20 e 20, padrão 0, somado ao valor calculado.
No modo jogo, um valor com ajuste diferente de zero mostra a composição ao
passar o mouse ou tocar: `+7 = +3 Dex, +3 proficiency, +1 adjustment`.

### 5.3. Ataque estruturado

| Campo | Tipo | Observação |
|---|---|---|
| `name` | texto | Obrigatório, até 60 caracteres |
| `ability` | `str`, `dex`, `con`, `int`, `wis`, `cha` | Atributo usado no ataque |
| `proficient` | booleano | Soma a proficiência no ataque |
| `attack_adjust` | inteiro | Ajuste do ataque |
| `damage_dice` | texto | Expressão de dados válida, sem rótulo: `1d8`, `2d6` |
| `damage_ability` | booleano | Soma o mod do atributo ao dano |
| `damage_adjust` | inteiro | Ajuste do dano |
| `damage_type` | texto | Livre, até 30 caracteres. Aparece no rótulo do dano |

No máximo 20 ataques por ficha. `damage_dice` é validado com o mesmo parser
do chat ao salvar. Dado de dano vazio esconde o botão de dano.

## 6. Dados

Migração única, só na tabela `characters`:

| Mudança | Detalhe |
|---|---|
| Remover `proficiency_bonus` | Passa a ser calculado |
| Remover `spell_save_dc`, `spell_attack_bonus` | Passam a ser calculados |
| Adicionar `proficiency_bonus_adjust` | int, padrão 0, entre -20 e 20 |
| Adicionar `spell_save_dc_adjust`, `spell_attack_adjust` | int, padrão 0, entre -20 e 20 |
| Manter `initiative_bonus` | Já é um ajuste. Ganha a mesma faixa de -20 a 20 |
| Adicionar `roll_adjustments` | jsonb, padrão `{}`. Chaves `ability.str`, `save.dex`, `skill.stealth`, valor inteiro |
| Restringir `level` | Entre 1 e 20 |
| Restringir `spellcasting_ability` | Nulo ou um dos seis atributos |
| `attacks` | Continua jsonb. O formato novo é o da seção 5.3 |
| Publicação de tempo real | `characters` entra em `supabase_realtime` |

As políticas de acesso da tabela não mudam: só o dono e o mestre leem e
alteram a ficha. O tempo real respeita as mesmas políticas, então outro
jogador da campanha não recebe os eventos de uma ficha que não é dele.

O formato de `attacks` e de `roll_adjustments` é validado no cliente. O
banco garante só que são, respectivamente, um array e um objeto JSON.

## 7. Componentes

| Unidade | Onde | Responsabilidade |
|---|---|---|
| `computeSheet` | `app/src/lib/dnd.ts` | Recebe a linha da ficha e devolve todos os valores derivados com a composição de cada um |
| `buildSheetRoll` | `app/src/lib/sheetRolls.ts` | Recebe o tipo de rolagem, o valor e o modo (normal, vantagem, desvantagem) e devolve os termos e o rótulo para `roll_dice` |
| `applyDamage`, `applyHealing` | `app/src/lib/dnd.ts` | Regras de PV e PV temporário |
| `parseAttacks`, `validateAttack` | `app/src/lib/dnd.ts` | Leitura tolerante e validação do ataque estruturado |
| `useCharacter` | `app/src/lib/useCharacter.ts` | Estado da ficha, assinatura de tempo real, gravação de um campo, gravação de um conjunto de campos alterados |
| `useSheetRoller` | `app/src/lib/useSheetRoller.ts` | Modo de vantagem, caixa de segredo, chamada a `roll_dice`, último resultado para o retorno visual |
| `CharacterSheet` | `app/src/components/character/` | Alterna entre modo jogo e modo edição |
| `PlayView` e blocos | `app/src/components/character/play/` | Um componente por bloco: atributos, perícias, combate, ataques, conjuração, textos |
| `EditForm` e seções | `app/src/components/character/edit/` | Um componente por seção do formulário |

`CharacterSheetForm.tsx` (594 linhas) deixa de existir, substituído pelos
componentes acima. A página da ficha passa a montar também o `ChatPanel`.

## 8. Erros, limites e testes

### 8.1. Erros

| Situação | Comportamento |
|---|---|
| Falha ao rolar | Mensagem junto ao botão, nada publicado |
| Falha ao gravar um controle rápido | O valor volta ao anterior e aparece `Could not save. Try again.` |
| Falha ao salvar o formulário | Mensagem no topo, formulário preservado |
| Ataque inválido ao salvar | Erro no campo, nada salvo |
| Conexão de tempo real caiu | Indicador `Reconnecting...` e recarga da ficha ao voltar |
| Ficha apagada pelo mestre enquanto aberta | Aviso `This sheet was deleted.` e link para a campanha |

### 8.2. Limite conhecido

O modificador da rolagem é calculado no navegador. Um jogador mal
intencionado pode rolar pela ficha com um bônus maior que o real, do mesmo
jeito que pode digitar `/r 1d20+15`. O log sempre mostra a expressão
inteira, então o mestre vê o bônus usado. Para uma mesa de amigos, isso é
aceito. Validar o bônus no servidor fica fora do escopo.

### 8.3. Testes

- Unitários para `computeSheet` (cada fórmula, níveis 1, 4, 5, 20, ajustes
  positivos e negativos, especialização, sem conjuração), `buildSheetRoll`
  (cada tipo, três modos, modificador negativo e zero), regras de PV e
  validação de ataque.
- Teste de banco para a migração: colunas e restrições novas, faixa dos
  ajustes, e que um jogador que não é o dono continua sem ler a ficha.
- Verificação em navegador na stack local, com mestre e jogador na mesma
  ficha: rolar de cada tipo, vantagem e desvantagem, rolagem secreta, dano
  e cura aparecendo ao vivo para o outro, edição que não desfaz dano
  aplicado em paralelo.

## 9. Entrega 2B, em esboço

Fica para spec própria, depois da 2A em uso:

- Tabela `character_spells`: magia do compêndio por `slug`, preparada ou
  não. Clique na magia mostra a descrição e rola ataque ou dano quando
  houver.
- Espaços de magia por nível, com gasto e recuperação.
- Tabela `character_items`: item do compêndio por `slug`, quantidade,
  equipado ou não, sintonizado ou não.
- CA calculada pela armadura e pelo escudo equipados, com ajuste manual.
- Ataques gerados a partir das armas equipadas, convivendo com os ataques
  manuais da 2A.
- Carga total pelo peso dos itens.

## 10. Aplicação em produção

A migração só vai ao projeto Supabase de produção com autorização na hora,
aplicada como arquivo único pelo conector. `supabase db push` não é usado
neste projeto: as versões registradas no banco não coincidem com os nomes
dos arquivos. O `app/README.md` é corrigido nesta entrega para dizer isso.
