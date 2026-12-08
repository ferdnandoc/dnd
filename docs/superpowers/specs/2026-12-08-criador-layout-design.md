# Criador de personagem: layout em quadros com retrato

Data: 2026-12-08. Pedido do dono, com capturas do criador do Roll20 (`references/roll20-criador-*.webp`) e do D&D Beyond (`references/personagens-dndbeyond.md`).

## 1. Intenção

O dono quer que `/characters/new` fique parecido com o criador do Roll20: uma grade de quadros com retrato para escolher espécie e classe, busca e filtro no topo, um painel ao lado que explica a etapa e sugere por onde começar, e a navegação de etapas embaixo. As imagens dos quadros serão geradas pelo dono fora do projeto, depois. Agora entra só o layout, pronto para receber as imagens.

## 2. Objetivos, não objetivos e o que faria falhar

Objetivos:
- Escolher espécie e classe olhando quadros com retrato, como no Roll20.
- Quem não conhece o jogo ter um ponto de partida ("quero entrar na luta de frente" leva a Barbarian e Fighter).
- Ver o detalhe da opção (resumo, dados principais, texto completo) sem sair da etapa.
- Receber as imagens depois sem mexer em código: basta colocar o arquivo com o nome certo.

Não objetivos:
- Gerar imagens agora.
- Mudar as etapas de atributos, perícias, magias, equipamento, nome e revisão.
- Mudar regras, dados ou banco. Sem migração.
- Celular como foco (é PC primeiro), mas não pode quebrar em tela estreita.

O que faria falhar mesmo funcionando:
- Usar arte, texto ou marca do Roll20 ou do D&D Beyond. A inspiração é só de organização.
- Quadros que ficam feios ou quebrados enquanto não há imagem.
- Perder o que já existe: filtro de edição, "Other..." (opção manual), "Quick build", rascunho local.

## 3. Restrições

- Opções vêm do compêndio: 13 classes, 44 espécies e 86 antecedentes em produção, filtradas pelo seletor de edição que já existe (`RulesetFilter`).
- Cores e tipografia pelos tokens do `app/README.md` (UI conventions). Texto da interface em inglês, como o resto do app.
- Acessibilidade no nível do resto do app: teclado, foco visível, `aria-pressed` no quadro escolhido, alvos de toque com pelo menos 44 px.

## 4. Caminhos considerados

1. **Grade de quadros e painel lateral, imagem por arquivo com nome fixo (escolhido pelo dono).** Layout agora, com uma silhueta neutra enquanto não houver imagem. O dono gera as imagens fora e coloca os arquivos numa pasta.
2. Gerar as imagens aqui pelo gateway de IA da Vercel. Recusado pelo dono: ele vai gerar fora.
3. Página de detalhe separada para cada opção, como no D&D Beyond. Fica de fora: o detalhe cabe no painel lateral e evita sair e voltar da etapa.

## 5. Desenho

### 5.1 Estrutura da etapa (espécie, classe, antecedente)

```
+-----------------------------------------------------------------------------+
| Species (!)                                      Edition: [2024] [2014]     |
| [ Search species...                                  ]                      |
| +------+ +------+ +------+ +------+ +------+ | Select your species          |
| | img  | | img  | | img  | | img  | | img  | | texto curto da etapa         |
| |Custom| |Dwarf | | Elf  | |Gnome | |Human | |                              |
| +------+ +------+ +------+ +------+ +------+ | Where to start?              |
| +------+ +------+ ...                        | I like innate magic:         |
|                                              |  [Elf] [Tiefling]            |
|                                              | I like being tough:          |
|                                              |  [Dwarf] [Goliath]           |
+-----------------------------------------------------------------------------+
|        (<- Previous)   ( 1 Species ! | 2 | 3 | ... )   (Next ->)            |
+-----------------------------------------------------------------------------+
```

- **Grade à esquerda**, com rolagem própria. Quadro em retrato, proporção 4:5, com a imagem de fundo, o nome em cima de uma faixa escura embaixo e um selo da edição ("2024" ou "2014") no canto. O quadro escolhido ganha contorno teal e `aria-pressed`. O primeiro quadro é "Custom", que abre o formulário manual que hoje é "Other...".
- **Busca** filtra por nome enquanto se digita. O seletor de edição continua o mesmo, no topo.
- **Painel à direita**, fixo enquanto a grade rola:
  - Sem nada escolhido: título da etapa, o texto de introdução que já existe e o bloco "Where to start?" com três a quatro frases, cada uma com botões que escolhem a opção.
  - Com uma opção escolhida: imagem maior, nome, edição, resumo, os dados que o cartão de hoje já mostra (`buildCards`, por exemplo atributo principal, dado de vida e salvaguardas na classe), o texto completo com "Show more" e o botão "Quick build" na classe. Um link "Back to suggestions" volta ao estado inicial sem desfazer a escolha.
- **Antecedentes** aparecem como lista de linhas (nome e selo da edição), sem imagem, como no Roll20. O painel funciona do mesmo jeito.
- Em tela estreita, abaixo de lg, o painel desce para baixo da grade.
- "Custom" é o primeiro quadro de espécie e classe e a primeira linha de antecedente, sempre visível, mesmo com busca ou filtro. Escolhido, o painel mostra o formulário manual de hoje no lugar do detalhe.
- As opções são uma por nome, como hoje: o criador já junta as listas por nome e o filtro de edição decide qual versão entra. Não há quadro repetido.
- Clicar numa sugestão escolhe aquela opção, trocando a anterior, igual a clicar no quadro.

### 5.1.1 Filtros por edição e por livro (pedido do dono em 2026-12-08)

- **Edição: All, 5e (2014) e 5.5e (2024).** Hoje o `RulesetFilter` separa por pacote do compêndio, e como todas as opções vêm de um pacote só, que mistura as duas edições, o filtro fica escondido. Ele passa a separar pelo campo `edition` de cada opção (2014 é 5e, 2024 é 5.5e, e o SRD continua como hoje) e aparece sempre que houver opções das duas edições. A escolha continua lembrada como hoje (`rulesetPref`).
- **Livro de origem:** um segundo filtro com os livros presentes na lista atual, já filtrada pela edição, em botões que ligam e desligam, mais "All books". O código do livro vira nome legível numa tabela nova (`lib/compendium/sourceBooks.ts`): XPHB Player's Handbook (2024), MPMM Mordenkainen Presents: Monsters of the Multiverse, TCE Tasha's Cauldron of Everything, SCAG Sword Coast Adventurer's Guide, BGDIA Baldur's Gate: Descent into Avernus, FRHoF Forgotten Realms: Heroes of Faerun, e os demais que estiverem no compêndio. Código sem nome conhecido aparece como o próprio código.
- O quadro e a linha mostram o nome curto do livro junto do selo da edição. O painel de detalhe mostra o nome completo.
- Os filtros valem para espécie, classe e antecedente. A escolha do livro é lembrada no navegador, como a da edição.
- Se a opção escolhida sair da lista por causa de um filtro, ela continua escolhida, e o painel avisa "Hidden by the filters".

### 5.2 Navegação das etapas

A coluna de etapas à esquerda sai, para a grade e o painel ganharem largura, e todas as etapas passam a usar a largura toda (o conteúdo das etapas de atributos, perícias, magias, equipamento e nome não muda). No lugar da coluna entra uma barra presa ao pé da janela (sticky) em todas as etapas com "Previous", as etapas em pílulas (a atual com o nome, as outras numeradas, um "!" onde falta algo) e "Next". O comportamento continua o de hoje: etapa travada não abre, "Next" avisa o que falta. Isto é decisão minha, para seguir o Roll20. Se o dono preferir manter a coluna à esquerda, é uma troca pequena.

### 5.3 Imagens

- Arquivos em `app/public/creator-art/<categoria>/<nome>.webp`, com categoria `class`, `species` ou `background`. O `<nome>` é o slug do compêndio sem prefixo de pacote e sem `-2014`, a mesma regra de `monsterTokenUrl` (`bk_elf` vira `elf`). Uma imagem serve às duas edições. A pasta `app/public/` ainda não existe e é criada aqui: a arte é nossa, então não precisa da rota autenticada dos tokens de monstro. O dono coloca os arquivos no repositório e eles são commitados.
- Tamanho sugerido: 480x600 (4:5), webp, até uns 80 KB.
- Uma lista commitada (`creator-art.json`) diz quais imagens existem, montada por um script (`npm run creator-art:index`) que se roda depois de adicionar imagens. Um teste falha se a lista e a pasta divergirem, como já acontece com os tokens de monstro. Sem a imagem, o quadro mostra uma silhueta neutra em SVG por categoria. Assim não há pedido de imagem que dê 404.
- Um documento `docs/creator-art-prompts.md` lista cada classe e espécie com o nome do arquivo esperado e um prompt sugerido, com um estilo único para todos. O dono usa esse documento para gerar as imagens fora.
- Antecedentes não precisam de imagem agora, mas o mesmo caminho serve se o dono quiser depois.

### 5.4 Sugestões "Where to start?"

Texto nosso, numa tabela em `lib/creator/suggestions.ts`, por etapa. Quem constrói confere os nomes contra o compêndio e troca os que não existirem. Cada frase aponta para nomes de opções. Um nome que não estiver na lista filtrada (outra edição, por exemplo) simplesmente não aparece. Rascunho inicial, decisão minha:
- Classe: entrar na luta de frente (Barbarian, Fighter), magia para controlar e destruir (Wizard, Sorcerer, Warlock), proteger e ajudar o grupo (Cleric, Bard, Paladin), agir nas sombras (Rogue, Ranger, Monk).
- Espécie: magia inata (Elf, Tiefling, Gnome), forte e resistente (Dwarf, Goliath, Orc), versátil (Human, Halfling).
- Antecedente: estudioso (Sage, Acolyte), vida dura (Soldier, Criminal), da estrada (Merchant, Entertainer).

## 6. O que fica para quem constrói

- Divisão em componentes, nomes e onde fica o estado do painel.
- Silhuetas SVG e detalhes visuais dentro dos tokens.
- Como o painel se comporta com teclado, desde que siga o resto do app.
- Testes: lógica pura (busca, sugestões filtradas pela lista, índice de imagens) com Vitest, como o resto do criador.
- Atualizar `docs/superpowers/CONFERIR.md` com o que conferir na tela.
