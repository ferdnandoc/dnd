# Criador de personagem: descrições de espécie, classe e subclasse

Data: 2026-12-23. Pedido do dono: "Incluir uma descrição da raça, classe e subclasse similar ao DnD Beyond".

## O que havia

O painel lateral abria direto no texto de regras (espécie e parte das subclasses) ou sem texto nenhum (classe).

## Referência

Vídeo de conceito do novo criador do D&D Beyond (post 2135, março de 2026). A página de cada opção abre com nome, frase de efeito e etiquetas; na classe vem "How it feels to play", depois habilidades, equipamento e subclasses; na espécie, "About Dragonborn" ao lado dos traços.

## Caminhos considerados

1. **Texto próprio no código, por nome (escolhido).** Sem migração nem reimportação, e o mesmo texto serve às versões SRD, 2014 e 2024.
2. Texto no compêndio (`summary`). Exige reimportar em produção.
3. Usar a abertura dos livros. As classes e espécies importadas não têm, e várias subclasses começam em regra.

## Desenho

- `lib/creator/lore.ts`: frase de efeito e parágrafo curto, em inglês como o resto da tela. Textos escritos para o projeto.
- Painel: nome, livro, frase de efeito, "How it feels to play" (classe) ou "About X", dados, e o texto do compêndio inteiro em "Show more".
- Dados novos: traços da espécie e características de nível 1 da classe, só os nomes.
- Entrada homebrew, antecedente ou nome sem texto continua como antes.
- `lore.test.ts` falha se uma entrada dos dados do repositório ficar sem texto.

## Fora do escopo (ideias do vídeo)

Página cheia por opção com arte grande, equipamento inicial ilustrado, frase curta nos quadros.

## Subclasses no painel da classe (escolha do dono no cartão, 2026-12-23)

"Where will your story take you?" abaixo dos dados da classe: retratos das subclasses dela (4, depois "Show all"), com os mesmos filtros de edição e livro da etapa Subclass. Clicar em um retrato planeja a subclasse e abre a etapa com a descrição; "Clear choice" desfaz.
