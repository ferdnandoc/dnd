# Fluxo G: endurecimento do que já existe

Data: 2026-12-06. Migração `20261231250000_hardening_move_initiative.sql`, ainda não aplicada em nenhum banco.

## 1. `approve_token_move` rechecando paredes

- Usa a mesma função `token_move_blocked_by_wall` da migração 160000, a mesma regra de `lib/moveWalls.ts`: parede, janela e porta fechada bloqueiam, porta aberta e token etéreo não.
- Se a reta entre os centros cruza uma parede, o token não anda e o pedido vira `stale`, como já acontece com token trancado ou fora da célula de origem. O jogador vê "Move request is out of date. Drag the token again."
- Isto reverte uma decisão da 160000 ("o mestre ainda podia aprovar de propósito"). O mestre que quiser o movimento arrasta o token direto, pois o mestre nunca é barrado por parede, ou abre a porta antes.
- Limitação conhecida, mantida: o teste é a reta entre os centros da pegada. Um arrasto que contorna um canto é recusado e um token grande passa por fresta menor que ele. O salto é julgado só pelas duas pontas.

## 2. Bônus de iniciativa validado no banco

`combat_set_own_initiative` (mesma assinatura) agora confere, depois dos erros de "fechada" e "já rolada":

- o bônus tem de ser o da ficha: `floor((dex - 10) / 2) + initiative_bonus`, limitado a -20..30, igual a `computeSheet`. Erro `invalid initiative bonus`;
- o total menos o bônus tem de estar entre 1 e 20, uma face de d20. Erro `invalid initiative roll`.

Limite que continua: a face do d20 ainda é rolada por `roll_dice` e informada pelo cliente. O banco recusa total impossível, mas não prova que o jogador não repetiu a rolagem. A rolagem pública no chat é a trilha para o mestre conferir. Fechar de vez exige rolar dentro da função, e ficou de fora.

## 3. DELETE do diário

O Realtime não filtra DELETE, então todo cliente recebe o DELETE de todas as campanhas, só com o id. Agora `deleteConcernsKnownEntry` (em `lib/journalSync.ts`) compara o id com as entradas que o cliente já tem e só recarrega quando é uma delas. Payload ilegível recarrega, por segurança. Nada novo vaza: o id já chegava, e agora ele só é comparado. Continua valendo o aviso do mestre por broadcast.

## 4. Tokens de monstro em `app/public/monster-tokens/`

Fatos:

- São 253 arquivos `.webp` (3,8 MB), não só os 22 do Phandelver. Tudo em `public/` é servido pela Vercel sem login: qualquer pessoa que souber ou adivinhar `/monster-tokens/<slug>.webp` baixa a arte, e `monsterTokenSlugs.json` entra no bundle e lista os nomes.
- O README do seed já diz que o conteúdo dos livros é copyrighted e só pode ficar no repositório enquanto ele for privado. A arte em `public/` contradiz isso: o repositório é privado, o site não.
- Não se sabe a origem nem os direitos da arte (vem de um Drive do dono, importada por `tools/import_monster_tokens.py`).

Opções, da mais segura para a mais barata:

1. Tirar a arte de `public/` e servi-la por uma rota autenticada (Route Handler que confere sessão e convite, lendo de uma pasta fora de `public/`) ou por um bucket privado do Supabase com URL assinada. Exige mudar `monsterTokens.ts` e o carregamento do token no mapa, e cuidar de cache. É a opção mais segura que ainda usa a arte.
2. Manter em `public/` só a arte com direito comprovado (própria, CC0 ou licença que permita redistribuir) e mover o resto para a opção 1.
3. Aceitar o risco, se o dono confirmar que a arte é livre ou sua. Custo zero.

Nada foi apagado nem movido. A decisão e a conferência dos direitos são do dono. Recomendação: confirmar a origem; se houver dúvida, opção 1.

## Não visto na tela

Nada disto foi visto rodando: aprovação de pedido contra parede, rolagem de iniciativa do jogador e o diário com dois navegadores. Os testes pgTAP só rodam no CI.
