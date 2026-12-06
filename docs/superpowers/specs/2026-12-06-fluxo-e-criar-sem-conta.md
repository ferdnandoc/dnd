# Fluxo E: criar personagem sem conta e salvar depois

Data: 2026-12-06. Decisão de produto e segurança, com o que foi implementado e o que não foi.

## O que o item pede

Alguém começa a criar um personagem sem estar logado e, depois do login, a ficha vira personagem real.

## O que bloqueia a versão completa

1. O acesso é só por convite. O login é só com Google e o banco recusa quem não tem convite (`has_site_invite`). Quem não tem convite nunca consegue salvar, então "criar sem conta" só faria sentido para quem tem convite e ainda não entrou.
2. O criador usa o compêndio (espécies, classes, antecedentes, magias, itens). O compêndio só é legível por usuário logado e com convite, e contém material de livros além do SRD. Abrir essas tabelas para `anon` é decisão de direitos autorais e de produto que não cabe a um agente. Fica para o dono.
3. `proxy.ts` manda todo visitante sem sessão para `/login`. Uma página pública nova mexe na superfície pública do site.

Por isso não foi criada rota pública, não foi aberta nenhuma tabela para `anon` e `proxy.ts` não mudou.

## O que foi implementado (mínimo seguro)

Rascunho local do criador, para o usuário logado:

- O criador grava uma cópia das escolhas em `localStorage`, depois de 600 ms sem mudança, na chave `dnd-vtt:creator-draft:<id do usuário>`. A chave é por usuário para um computador compartilhado não misturar rascunhos.
- Ao abrir `/characters/new`, se houver rascunho válido, aparece um aviso com "Resume draft" e "Discard draft". O rascunho nunca é aplicado sozinho, e enquanto o aviso está aberto nada é gravado por cima.
- Salvar o personagem apaga o rascunho. Rascunho com mais de 30 dias, de outra versão ou danificado é descartado.
- Isso cobre sessão que expira no meio da criação, aba fechada e "volto depois".

Segurança do rascunho (`app/src/lib/creator/draftStore.ts`):

- `localStorage` é entrada não confiável. Cada campo é reconstruído a partir de um rascunho vazio, com checagem de tipo, faixa e tamanho. Campos desconhecidos são ignorados. Texto acima de 20000 caracteres é ignorado.
- O rascunho guarda só escolhas de jogo, nunca token, e-mail nem senha.
- O que volta passa pela validação normal do criador antes de salvar, e o banco valida de novo (constraints de `library_characters`).

## O que ficou de fora e precisa de decisão do dono

- Página pública de criação. Opções: (a) continuar só para quem tem convite, que é o que vale hoje; (b) página pública só com entrada manual (sem compêndio), que grava o rascunho no navegador e leva ao login; (c) abrir a parte SRD do compêndio para `anon`. A opção (b) é a menor e não expõe dados, mas ainda mexe em `proxy.ts`. Se escolher (b), o formato do rascunho já serve: o criador aceita espécie, classe e antecedente digitados.
- Convite: quem cria sem conta e não tem convite ficaria com uma ficha que nunca salva. A tela pública teria que dizer isso antes.

## Decisão do dono (2026-12-06)

Opção (a): a criação continua **somente por convite**. Não haverá página pública de criação nem abertura do compêndio para `anon`. O rascunho local (`draftStore`) segue útil para quem já está logado e perde a sessão no meio da criação.
