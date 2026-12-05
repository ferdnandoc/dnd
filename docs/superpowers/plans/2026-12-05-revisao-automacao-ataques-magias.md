# Revisão: todo ataque e toda magia automatizados em acerto e dano

Data: 2026-12-05. Objetivo do dono: que qualquer ataque ou magia, de personagem ou de monstro, role o acerto, role o dano e aplique o resultado sem o mestre refazer conta. Este plano mede o que já funciona, lista as lacunas e divide o conserto em fluxos paralelos.

## 1. O que já existe

- Ataque com alvo (`combat_declare_attack`, `combat_resolve_attack`): d20 contra a CA no servidor, crítico dobra os dados, mestre confirma inteiro, metade ou nada, PV muda só na confirmação.
- Magia com alvo (`combat_declare_spell`): ataque de magia ou salvaguarda contra a CD, metade do dano na salvaguarda, condição com rodadas, concentração de monstro (PR 103), áreas por gabaritos (`lib/spellArea.ts`).
- Ações de monstro: `lib/monsterActions.ts` lê ataque e salvaguarda do texto do livro, com bônus, CD, partes de dano e "metade se passar".
- Magia da ficha: `suggestSpellRolls` sugere ataque, salvaguarda, dados e escala por espaço a partir do texto. O jogador confirma (`confirmed`), e `planCast` roda os passos.

## 2. Medição (parsers reais sobre os JSON do compêndio no repositório)

Monstros, 331 criaturas:
- Ações de monstro: 423 ataques e 133 salvaguardas reconhecidos. 251 ações "other", mais as de bônus, reação e lendárias.
- 18 ataques reconhecidos sem nenhuma parte de dano, e 48 salvaguardas sem dano. Podem ser efeito sem dano, e podem ser parser que falhou. Precisam de revisão uma a uma.
- 178 ações Multiattack. Nenhuma é automatizada: o mestre rola cada ataque à mão. É a maior lacuna dos monstros.
- Ações "other" com dados no texto: cura, PV temporário e dano de teleporte ou engolir (Psychic Drain, War Cry, Swallow, Deathly Teleport, Shimmering Shield). Nenhuma cura nem PV temporário é automatizado.

Magias, 339 no SRD local:
- 175 sem ataque, salvaguarda nem dano sugerido. Muitas são utilitárias de verdade, mas a lista inclui as que deviam entrar.
- Perdidas com dados no texto: chromatic-orb (ataque, tipo de dano à escolha), delayed-blast-fireball, dragons-breath, arcane-sword, flame-blade, ray-of-enfeeblement, confusion, conjure-elemental.
- Cura não existe como passo: cure-wounds, healing-word, mass-cure-wounds, mass-healing-word, prayer-of-healing, regenerate. False-life e heroes-feast dão PV temporário ou máximo.
- Cantrip por nível de personagem: o cálculo de escala só olha espaço de magia (`castDamageDice`), não o nível de quem conjura. Cantrips como fire-bolt e eldritch-blast crescem nos níveis 5, 11 e 17 e hoje não crescem.
- Mais de um projétil: magic-missile e eldritch-blast têm vários dardos ou raios, cada um com o seu ataque ou o seu dano.
- Dano recorrente (início do turno, entrar na área): cerca de 60 magias no banco, nenhuma automatizada.
- Magias que no banco de produção têm 650 registros contra 339 no SRD local: a medição vale para o SRD e precisa ser refeita sobre o banco inteiro (fluxo R0).

## 3. Lacunas, em ordem de impacto

1. Multiattack de monstro, 178 casos.
2. Magia com mais de um dardo ou raio (magic-missile, eldritch-blast, scorching-ray).
3. Escala de cantrip pelo nível do personagem.
4. Cura e PV temporário, de magia e de monstro.
5. Dano rolado uma vez por conjuração com vários alvos (função `combat_declare_cast`, já planejada como fluxo B).
6. Dano recorrente e dano ao entrar na área.
7. Ataque com tipo de dano à escolha (chromatic-orb) e dano que depende da forma (dragons-breath).
8. Ataques de arma da ficha: bônus de acerto e dano com habilidade, proficiência, propriedade finesse, vantagem e desvantagem. Conferir se tudo chega ao cartão do combate.
9. Crítico: dobra os dados, mas conferir dano extra de característica (Sneak Attack, Divine Smite) e o limite de 20 natural contra mínimo de crítico de classe.
10. Resistência, imunidade e vulnerabilidade do alvo aplicadas no dano (a sugestão existe, falta cobrir tipos compostos como "não mágico").

## 4. Fluxos paralelos

Cada fluxo é um agente em worktree, uma PR, sem merge e sem aplicar migração. Migrações usam os prefixos `...270000` em diante, para não colidir com a Onda 1 do plano de ondas (`2026-12-05-fase2-ondas-paralelas.md`, que usa `...230000` a `...260000`).

| Fluxo | Entrega | Migração |
|---|---|---|
| R0. Auditoria | Script `scripts/audit-automation.ts` que roda os parsers sobre o compêndio inteiro (banco, livros inclusos) e gera um relatório de cobertura por magia e por ação. Vira teste que falha se a cobertura cair. Primeiro a rodar | nenhuma |
| R1. Multiattack | Ler "Multiattack" e oferecer um botão que declara cada ataque da sequência, em ordem, contra o alvo escolhido, com um cartão cada | nenhuma |
| R2. Vários dardos e raios | Magia com N projétil: ataque ou dano por projétil, alvos por projétil, escala por espaço. Magic missile, eldritch-blast, scorching-ray | `...270000` se o servidor precisar rolar por projétil |
| R3. Cantrip por nível | Escala pelo nível total do personagem, nos níveis 5, 11 e 17 | nenhuma |
| R4. Cura e PV temporário | Passo "heal" no `planCast` e no cartão: rolar cura, aplicar no alvo, limite no PV máximo, PV temporário sem somar. Cura de monstro e de ação "other" | `...280000` |
| R5. Dano recorrente | Efeito no combatente: dano no início do turno ou ao entrar na área, com rodadas, rolado pelo servidor e confirmado pelo mestre | `...290000` |
| R6. Ficha de arma | Auditar o caminho ataque da ficha até o cartão: bônus, vantagem, finesse, dano extra por característica, crítico | nenhuma |
| R7. Revisão dos parsers | Os 18 ataques e 48 salvaguardas sem dano, as 251 ações "other" e as 175 magias sem sugestão: classificar cada uma como "de fato sem dano" ou "parser errado", e corrigir o parser. Dados curados que o texto não dá entram numa tabela de ajustes (`automation_overrides`) | `...300000` |
| R8. Resistências | Cobrir "não mágico", prata, adamantina e tipos compostos na sugestão de resistência | nenhuma |

Ordem de merge sugerida: R0, R7, R3, R6, R8, R1, R2, R4, R5. R0 e R7 vão primeiro porque dizem o que realmente falta.

## 5. Critério de pronto

- O relatório do R0 mostra, para cada magia e ação, "automatizada", "sem dano de verdade" (com motivo escrito) ou "pendente". Meta: zero pendente entre as magias e ações usadas nas aventuras do Phandelver.
- Teste de ponta a ponta com dois navegadores: um jogador ataca com arma, conjura ataque, conjura salvaguarda e conjura cura; o mestre faz um Multiattack. Em todos, acerto, dano e PV batem sem conta manual.
- Nenhum PV de monstro nem CA aparece para o jogador em nenhum cartão novo.

## 6. Riscos

- Parser sobre texto de livro erra em casos raros. Por isso o relatório do R0 e a tabela de ajustes existem: melhor recusar e marcar "pendente" do que rolar errado na mesa.
- Dano rolado no servidor por projétil e por alvo aumenta chamadas ao banco. Medir antes de multiplicar.
- Regras da 5.5e mudaram texto de várias magias, e o compêndio mistura as duas edições. O parser precisa tratar as duas formas de escrita.
- Nada disso foi visto no navegador. A primeira sessão com dois navegadores deve incluir uma lista curta destes casos.
