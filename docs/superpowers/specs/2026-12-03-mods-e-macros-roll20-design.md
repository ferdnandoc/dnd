# Aceitar macros e mods da Roll20 (design)

Data: 2026-12-03
Estado: design para revisar. Só a primeira peça existe: o tradutor puro de macros
(`app/src/lib/roll20Macro.ts`, 6 testes). Nenhuma interface, nenhuma migração.

## Pedido

O dono quer que o site aceite os mods e as macros da Roll20.

Na Roll20 são duas coisas bem diferentes:

| O que é | Como funciona lá | Dificuldade aqui |
|---|---|---|
| Macro | Texto de chat: `/roll`, `[[1d20+@{selected|strength_mod}]]`, `&{template:default} {{name=...}}`, guardado por personagem ou por jogador | Média. Linguagem pequena e conhecida |
| Mod (API script) | JavaScript no servidor da Roll20 (só assinantes Pro), com a API própria (`on('chat:message')`, `createObj`, `findObjs`, `sendChat`, `state`) e comandos `!script` | Alta. É um programa que conversa com o modelo de objetos da Roll20 |

Os dois dependem de nomes de atributos da ficha da Roll20 (`strength_mod`, `repeating_attack_...`),
que nem sempre existem na nossa ficha.

## Macros: o que entra

Tradutor em `lib/roll20Macro.ts`, que devolve rolagens que o nosso parser de dados entende.

Aceito:
- `/roll`, `/r`, `/gmroll`, `/w gm` (vira rolagem secreta do mestre)
- rolagens em linha `[[2d6+3]]`
- modelos `{{label=[[rolagem]]}}`, com o nome vindo de `{{name=...}}`
- `@{selected|atributo}` e `@{atributo}` para os atributos que temos: seis habilidades, modificadores,
  bônus de proficiência, nível, CD e ataque de magia (`attributesFromSheet`)

Recusado com aviso, nunca adivinhado:
- comandos de API (`!script`), prompts `?{...}`, chamadas `%{macro}`, funções `floor()`, `ceil()`,
  multiplicação e divisão, seções repetidas, atributos desconhecidos

Regra de ouro: se algo não pôde ser traduzido, o resultado lista o aviso e a macro não roda
sozinha. Melhor recusar do que rolar errado na mesa.

Próximos passos de macro:
1. Interface "importar macro da Roll20": colar o texto, ver a tradução e os avisos, salvar.
2. Macros salvas por personagem e por campanha, com botão na ficha e na barra do mapa. Isso é o
   item de macros da onda D e precisa de tabela `character_macros` com RLS (dono e mestre).
3. Mais sintaxe, por demanda: `floor`/`ceil` com uma pequena calculadora segura (sem `eval`),
   `?{}` virando campo de formulário, `%{personagem|habilidade}` virando chamada de outra macro.
4. Mapa de atributos estendido para a nossa ficha: perícias (`athletics_bonus`), CA, velocidade,
   salvaguardas e ataques.

## Mods (API scripts): três caminhos

Rodar o JavaScript de terceiros dentro do nosso site é o ponto de maior risco. Um script tem acesso
ao que o mestre pode fazer na mesa, e vem de fonte não confiável.

1. Substituir por recursos nativos (recomendado). Os mods mais usados na Roll20 fazem tarefas que o
   nosso site pode ter nativas: mover e editar vários tokens (TokenMod), iniciativa de grupo
   (GroupInitiative), números nos monstros, alterar barras, rolagens de cartão (ScriptCards, ChatSetAttr).
   A tabela de paridade (`2026-12-03-paridade-roll20-vtt.md`) já cobre parte disso. Sem execução de
   código externo e sem licença de terceiros para resolver.
2. Executar scripts em sandbox, só para o mestre. Seria um Web Worker ou uma máquina de JavaScript em
   WebAssembly (QuickJS), sem rede, sem DOM, com tempo e memória limitados, e uma camada que
   reimplementa um subconjunto da API da Roll20 sobre as nossas tabelas. Pontos duros:
   - A API da Roll20 é grande e orientada a objetos próprios (`Campaign()`, `Roll20Object`, `state`).
     Compatibilidade parcial vai quebrar scripts de maneiras difíceis de explicar.
   - Cada ação do script teria de passar pelas mesmas funções e RLS que a interface usa, nunca
     direto no banco, ou vira brecha de privilégio.
   - Licença: cada mod tem a sua; muitos pedem atribuição, alguns não permitem redistribuir.
   - Manutenção: a API da Roll20 muda.
3. Não suportar mods, só macros. Honesto e barato.

Recomendação: caminho 1 agora, macros do caminho acima, e decidir o caminho 2 só depois de ver quais
mods os mestres realmente usam. Se for feito, entra como recurso opcional por campanha, ligado pelo
mestre, com lista de permissões por ação (mover tokens, mandar mensagem, rolar) e registro de tudo o
que o script fez.

## Importação de campanha da Roll20

A Roll20 exporta dados de campanha e a comunidade usa extensões para exportar fichas e macros. Formatos
mudam e não são documentados como contrato. Proposta: aceitar o JSON de macros colado ou enviado,
traduzir cada macro com o tradutor acima e mostrar um relatório "traduzidas, com aviso, recusadas".
Nunca importar sem relatório.

## Privacidade e segurança

- O tradutor é puro: não executa código, só reconhece sintaxe conhecida.
- Macro traduzida passa pelo mesmo caminho de rolagem da ficha (servidor rola, cliente só envia a
  expressão), então não abre brecha nova.
- Rolagem `/w gm` e `/gmroll` usam a rolagem secreta que já existe.
- Qualquer execução de script (caminho 2) exige revisão própria de segurança antes de começar.

## Decisões abertas para o dono

1. Seguir só com macros e nativos (caminhos 1 e 3), ou também estudar o sandbox de scripts (caminho 2)?
2. Quais mods vocês realmente usam hoje? A lista decide o que vira recurso nativo primeiro.
3. Macros são por personagem, por campanha ou ambos? Recomendado: ambos, com as de campanha só do mestre.
