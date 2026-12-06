# Referência para itens mágicos e magias: listas do D&D Beyond

Data: 2026-12-06. Capturas enviadas pelo dono como referência de organização. Imagens: `itens-magicos-dndbeyond-lista.webp` e `magias-dndbeyond-lista.webp` nesta pasta. É só inspiração, sem copiar arte nem texto.

## Itens mágicos

- **Faixa de categorias com ícone grande**: All items, Armor, Potion, Ring, Rod, Scroll, Staff, Wand, Weapon, Wondrous item. Um clique filtra por tipo.
- **Filtros numa linha**: nome, raridade (de Common a Artifact), requer sintonização (sim ou não), tags livres como Movement ou Utility, e bônus mágico em três botões +1, +2 e +3. Botão de filtrar e "Reset all filters".
- **Filtros avançados** atrás de um "Show advanced filters".
- **Tabela ordenável** com Name, Type, Attunement e Notes. A linha tem miniatura, nome colorido pela raridade, a raridade escrita embaixo do nome, um aviso em triângulo no item com ressalva e o botão "+" à direita.

## Magias

- **Filtros numa linha**: nome, classe, nível, escola e tempo de conjuração, mais "Show advanced filters".
- **Tabela ordenável** com Level, Name, Casting time, Duration, Range/Area, Attack/Save e Damage/Effect.
- **A linha** traz o ícone da escola em cor própria, o nível, o nome, a escola com os componentes (V, S, M) embaixo, o tempo de conjuração com asterisco quando há condição, a duração, o alcance com um pequeno ícone da forma da área (cubo, esfera, linha), o tipo de teste (CON Save, DEX Save, Ranged) e o tipo de dano ou efeito com ícone (Acid, Fire, Necrotic, Buff). Etiqueta "Legacy" nas versões antigas e "+" à direita.

## Ideias aproveitáveis

1. Colunas de ataque ou salvaguarda e de dano na lista de magias. Já temos esses dados em `RollConfig` e em `lib/spellArea.ts`, então a tabela sai sem dado novo e ajuda o mestre a escolher a magia no meio da luta.
2. Ícone da forma da área ao lado do alcance, ligado ao que já desenhamos no mapa (cone, esfera, linha, cubo).
3. Cor ou ícone por escola e por tipo de dano, que combina com a ideia de efeitos visuais das magias no fim do roteiro.
4. Itens: faixa de tipo com ícones, raridade em cor, sintonização como filtro e botões de bônus +1, +2 e +3.
5. Filtros avançados recolhidos e botão "+" na linha para adicionar à ficha, ao encontro ou ao inventário.
6. Etiqueta "Legacy" ou "2014" para separar versões, como no bestiário.

## Cuidados

- Ícones, cores e textos do D&D Beyond são deles. Usar ícones próprios ou simples e os nossos textos do SRD.
- Antes de prometer filtros por tags de itens ou "tempo de conjuração com condição", conferir se os nossos dados trazem isso.

## Equipamento comum

Captura da página de equipamento enviada depois. O arquivo da imagem não chegou a esta pasta, então só ficam as notas.

- **Busca única** por nomes, tipos, atributos, tags ou notas, mais **faixas de custo e de peso** com mínimo e máximo, e "Show advanced filters".
- **Tabela ordenável** com Name, Cost, Weight, Attributes e Notes. A linha tem miniatura, nome, a categoria embaixo (por exemplo Adventuring Gear), custo, peso, tags de uso (Combat, Damage, Utility, Exploration, Movement) e o botão "+".
- Etiqueta "Legacy" nas versões antigas, como no bestiário e nas magias.
- Atalhos no topo para as regras, os itens mágicos e os veículos.

Ideias: busca única com custo e peso em faixa serve ao inventário da ficha, e as tags de uso (Combat, Utility) ajudam a achar item por função. Vale conferir se os nossos dados de equipamento trazem peso, custo e tags antes de prometer esses filtros.
