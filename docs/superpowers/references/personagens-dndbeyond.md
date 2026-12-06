# Referência para personagens e antecedentes: página de classes do D&D Beyond

Data: 2026-12-06. Captura enviada pelo dono como referência para o criador de personagens e para a escolha de classe e antecedente. Imagem: `personagens-dndbeyond-classes.webp` nesta pasta. É só inspiração de organização, sem copiar arte nem texto.

## O que a tela faz

- **Busca por nome ou fonte** no topo, em campo único.
- **Agrupamento por livro**, com o logotipo do livro e o nome como título de seção recolhível. Aqui a seção é o Player's Handbook, com seta para recolher.
- **Cartões grandes em grade de três colunas**, um por classe: Barbarian, Bard, Cleric, Druid, Fighter, Monk e as demais abaixo.
- **Cada cartão** tem ícone da classe, nome, o livro em itálico claro, uma frase de efeito em itálico ("A Fierce Warrior of Primal Rage"), um parágrafo curto de descrição e três dados fixos em negrito: Primary Ability, Hit Point Die e Saves. A arte do personagem ocupa o lado direito, atrás do texto.
- **Botão laranja de destaque** no pé do cartão: "View Barbarian Details", com o nome da classe no rótulo.

## Ideias aproveitáveis

1. Escolha de classe em cartões, com frase de efeito, resumo curto e os três dados que mais pesam na decisão: atributo principal, dado de vida e salvaguardas. Isso ajuda quem cria ficha sem conhecer o jogo, como o fluxo E já tenta fazer com os padrões por classe do `QuickBuilder`.
2. Mesmo desenho para antecedentes e espécies: nome, frase de efeito, resumo e os três ganhos principais, como perícias, ferramentas e talento.
3. Seções por livro e recolhíveis, o que combina com o passo 1 da organização da tela e deixa a lista longa navegável.
4. Busca única por nome ou fonte, que serve para o compêndio inteiro.
5. Botão com o nome do alvo no rótulo, o que deixa claro para onde o clique leva.
6. Os dados do cartão (atributo principal, dado de vida, salvaguardas) já existem em `lib/creator/classDefaults.ts` e no compêndio, então o cartão sai sem dado novo.

## Cuidados

- Arte de personagem e ícones do D&D Beyond são deles. Usar arte própria ou nenhuma, e ícones simples.
- Textos de descrição e frases de efeito não devem ser copiados. Escrever os nossos, a partir do SRD quando possível.
