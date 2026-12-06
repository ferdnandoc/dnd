# Decisões do dono sobre a automação (2026-12-06)

Respondidas por ele, uma por vez. Servem de regra para quem implementar.

1. **Crítico em 19 ou 18.** Campo na ficha, "crítico a partir de", padrão 20. O ataque usa esse valor sozinho. Preferir guardar no JSON da ficha para não precisar de migração.
2. **Dano extra por característica** (Ataque Furtivo, Smite, Hex). Botão no cartão de ataque que soma os dados da característica da ficha. O jogador decide quando vale, não soma sozinho.
3. **Resistência e vulnerabilidade juntas.** Regra oficial: aplica resistência (metade, arredonda para baixo) e depois vulnerabilidade (dobro).
4. **Ataque de monstro com dano fixo.** Aceitar o valor fixo como dano, sem rolagem, e aplicar resistência normalmente.
5. **253 imagens em `app/public/monster-tokens/`.** Tirar de `public/` e servir por rota autenticada, só para quem está logado e é membro de uma campanha.
