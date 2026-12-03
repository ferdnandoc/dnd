# Ideias de paridade com Roll20 e D&D Beyond

Data: 2026-12-01
Estado: lista de ideias, não é spec nem plano. A ordem de execução vigente está em
`../plans/2026-12-03-roteiro-consolidado.md`.

Origem: um plano em 6 fases, com código de exemplo, gerado por outra IA a
partir só da lista de arquivos do repositório (sem ler o conteúdo). Este
documento guarda o que vale aproveitar e o que não deve ser copiado. Nada
daqui é executado sem passar pelo ciclo normal: spec, plano, implementação,
PR (ver o roteiro em `2026-11-12-vtt-roadmap-design.md`).

## O que vale aproveitar

| Ideia | Onde encaixa no roteiro | Observação |
|---|---|---|
| Descanso curto e longo, dados de vida, recursos de classe | Ficha (5.2) | Funções puras em `lib/` com teste. Baixo risco, bom primeiro candidato. |
| Concentração: aviso ao conjurar outra magia e CD ao sofrer dano | Ficha (5.2) e combate (5.3) | CD é `max(10, dano/2)`. Conferir no SRD 5.2 o teto da CD. |
| Construtor guiado de personagem | Criador de personagem (5.5) | Passos: espécie, antecedente, classe, atributos, equipamento, magias. Conferir no SRD 5.2 de onde vêm os aumentos de atributo. |
| Régua com regra de diagonal 5-5-5 ou 5-10-5, modelos de área, ping | Tabuleiro v2 (5.4) | A conta 5-10-5 do exemplo está certa. A linha deve ter 5 pés de largura. |
| Orçamento e dificuldade de encontro | Combate (5.3), fase B | A tabela do exemplo é do 5e de 2014. O 5.5e usa outro modelo. Conferir no SRD 5.2. |
| Cartões de dano no chat: aplicar inteiro, metade, resistência, cura | Combate (5.3), depois da fase C | Reaproveitar as funções atômicas do banco. Crítico dobra os dados, não o total. |
| Tabelas roláveis, handouts, diário, trilha sonora sincronizada | Ferramentas do mestre (5.6) e avançado (5.7) | |
| Aventura por capítulos e locais, com texto de leitura em voz alta | Módulos (5.8) | Combina com o formato `.dndmod` já desenhado. |

## O que não copiar

- A migração de exemplo não roda no nosso banco: usa `campaigns.gm_id`, e a
  coluna real é `dm_user_id`.
- Policies de exemplo com falhas: handout visível a qualquer usuário logado
  de qualquer campanha, e compêndio global gravável por qualquer usuário.
  Aqui só o admin do site grava no compêndio, e handout exige ser membro.
- Barras de PV no token (`bar1_value`) vazam o HP do monstro. O HP do monstro
  fica numa tabela só do DM (`encounter_combatant_stats`).
- Visão: o exemplo só tem linha de visão e um `darkvision_ft` solto. O
  desenho correto (luz plena, penumbra e escuridão, Darkvision, Truesight,
  Blindsight, Tremorsense, escuridão mágica) está no parecer de visão e será
  uma spec própria depois do combate.
- `applyCombatDamage` do exemplo duplica `app/src/lib/combat.ts` e ignora
  resistências.
- Teste de banco do exemplo só confere que tabelas existem. Os nossos testes
  cobrem RLS, gatilhos e concorrência.

## Livros e aventuras comerciais

O texto de livro comercial não entra no repositório (roteiro, seção 3). Só o
SRD 5.2 vem pré-carregado. Conteúdo próprio pode entrar pelo painel admin,
mas só depois de decidir o armazenamento: os buckets de mapas e tokens são
públicos, e arte ou texto comercial ali fica acessível a quem tiver o
endereço.

## Ordem sugerida

1. Combate: fases B, C e D (já em spec e plano).
2. Visão do 5.5e (spec própria, a partir do parecer do Opus).
3. Descansos, recursos e concentração.
4. Régua, modelos de área e ping.
5. Demais itens da tabela, cada um com spec e plano.
