# Roteiro de teste guiado

Data: 2026-12-08. Junta num só lugar tudo o que está marcado como "nada visto na tela" em `CONFERIR.md`, do PR 65 ao PR 140, na ordem em que faz sentido testar. Tudo isso já está mergeado e todas as migrações já estão em produção (conferido no Supabase em 2026-12-08).

Seis sessões, de 20 a 40 minutos cada. Dá para fazer uma por dia, em qualquer ordem, mas a A prepara o terreno das outras.

Em 2026-12-23 o Claude fez as sessões A, D e E num navegador de verdade (Chromium, mestre e jogador lado a lado), com um Supabase local e dados de teste. Os itens com `[x]` foram vistos funcionando ali. Falta você fazer B, C e F, e dar uma olhada geral em produção depois do merge.

## Como reportar

Para cada item, marque `[x]` se funcionou. Se não funcionou, anote o código do item (ex.: `D7`), o que você fez e o que viu. Um print ajuda. Pode me mandar a lista do jeito que estiver, eu transformo em correções.

Legenda: **M** = navegador do mestre, **J** = navegador do jogador.

## Preparação (uma vez)

- [ ] P1. Dois navegadores lado a lado: **M** logado como mestre, **J** com outra conta Google numa janela anônima ou outro perfil. Um celular com a conta do jogador para a sessão F.
- [ ] P2. Uma campanha de teste com o jogador como membro e uma ficha de personagem dele com magias de dano e de cura (ex.: um mago ou clérigo de nível 5).
- [ ] P3. Dois mapas: um claro e um escuro com visão dinâmica.
- [ ] P4. No mapa escuro, três monstros iguais (ex.: Goblin) e o token do jogador.

## Sessão A: mesa e tempo real

- [x] A1. Ping: **M** dá um ping, **J** vê; **J** dá um ping, **M** vê. O ping some sozinho nos dois lados, inclusive em quem deu.
- [x] A2. Presença: os dois aparecem na lista de presentes.
- [x] A3. Handout ao vivo: **M** cria, mostra, esconde e apaga um handout. A lista de **J** muda sem recarregar, inclusive ao esconder.
- [x] A4. Confirmações em linha: apagar handout, apagar tabela, "Clear log" do chat e apagar token com Delete mostram aviso em linha (não a janela do navegador), com foco em Cancel e Esc cancelando. **Nota:** Corrigido no teste: o botão "Delete" do aviso sobre o mapa não apagava nada.
- [x] A5. Pastas de mapas: **M** cria, renomeia e apaga uma pasta e move mapas para ela. Apagar a pasta devolve os mapas para "No folder". **J** não vê o nome de uma pasta que só tem mapas escondidos.
- [x] A6. Mapa ativo: **M** usa "Make active". **J** vê o aviso "The table is on X. Go there" e a tela dele não troca sozinha. Aba ativa com ponto verde. Com um mapa só, **J** não vê a faixa. **Nota:** Corrigido no teste: o aviso nunca chegava ao vivo (precisa da migração `20270103120000`).
- [x] A7. Overlays (aba Table, painel "Overlays"): criar um círculo e uma imagem. Novos nascem escondidos (contorno laranja para **M**). Mostrar e esconder ao vivo para **J**. "Place on map", opacidade, cor, rotação e fim automático em 1 minuto. Tokens continuam arrastáveis sob o primeiro plano.
- [x] A8. Barra única acima do mapa com "Map visible to players" e "Players move freely" na mesma linha.
- [x] A9. Botões "?" em Walls, Overlays, Combat, no aviso "Nothing revealed yet" e na barra de ferramentas: fechados por padrão, abrem com clique, Enter ou Espaço. **Nota:** Falta ver só o "?" do aviso "Nothing revealed yet" (névoa ligada).
- [x] A10. Seções recolhíveis no painel lateral (Walls, Overlays, Combat, Scene notes, My encounters, Prepared encounters): recolher, recarregar a página, continuam como estavam. **Nota:** Vistas Walls, Overlays, Combat, My encounters e Prepared encounters. "Scene notes" só aparece em aventura instalada e não foi vista.
- [x] A11. Tokens: seleção múltipla, copiar, colar, desfazer e apagar. Arrastar um grupo enquanto **J** olha: nenhum token volta para trás. **Nota:** O desfazer vale só para o último movimento, não para colar nem apagar.
- [x] A12. Rotação: girar um token com E e a roda do mouse.

## Sessão B: visão, luz e paredes (mapa escuro)

- [ ] B1. Desenhar parede, porta e janela no modo dinâmico, inclusive fora da grade (ímã nos pontos).
- [ ] B2. **J** tenta atravessar parede e porta fechada: o token não passa. Com porta aberta passa.
- [ ] B3. Com "Require approval": **J** pede movimento que cruza parede. O pedido fica "stale" e o token não anda. Decidir se é isso que você quer.
- [ ] B4. Luz: parede e porta fechada bloqueiam a luz, porta aberta deixa passar, janela ainda bloqueia (decisão sua).
- [ ] B5. Painel de visão do token: campo de visão 120 mostra cone; cone de luz segue a rotação; tom da visão no escuro com cor livre; nitidez da borda.
- [ ] B6. Painel Lights: colocar luz de mapa com Cone, Direction e Edge. Conferir cone com parede no caminho.
- [ ] B7. Desempenho: mapa grande com várias luzes em cone continua fluido.
- [ ] B8. Raio de visão de **J** num mapa real com névoa parece certo.

## Sessão C: encontros e iniciativa

- [ ] C1. Orçamento de encontro calculado pelas fichas da campanha.
- [ ] C2. Rascunho de encontro (aba Table): os tokens entram escondidos na camada do mestre. Iniciar o rascunho põe só esses tokens e os jogadores no combate.
- [ ] C3. "Build encounter" comum não puxa tokens de rascunho.
- [ ] C4. "From adventures" com Start (se houver aventura instalada, ex.: Phandelver): tokens escondidos até **M** revelar.
- [ ] C5. Iniciativa: **J** rola a própria. **M** escolhe quais monstros rolar. Rolagem parcial funciona.
- [ ] C6. Com combate começado, os botões de preparação ficam atrás de "Setup tools" e os painéis de encontro começam fechados. Falta algo que você usa durante a luta?
- [ ] C7. Faixas de vida para **J**: o monstro mostra Healthy, Injured, Bloodied, Near death e Dead conforme leva dano, sem PV exato. O jogador a 0 PV aparece como Unconscious.

## Sessão D: ataques e magias (combate ativo, mapa escuro)

Ataques do jogador:
- [x] D1. Ataque de arma com "(two hands)" e "(thrown)".
- [x] D2. Crítico a partir de 19: na edição da ficha, Attacks, "Critical hit from" = 19. Um 19 natural que acerta mostra "Critical hit" com dados dobrados. Um 19 que erra a CA não é crítico.
- [x] D3. Sneak Attack: marcar "Extra damage of a feature" numa entrada de Attacks. No combate, ligar o botão antes de atacar; ao acertar, o cartão mostra "Plus Sneak Attack" e o botão desliga. **Nota:** O botão desliga também quando o ataque erra: ver decisão 7.

Ataques do monstro (**M**):
- [x] D4. Botão de Multiattack no statblock gera a sequência de ataques.
- [x] D5. Monstro com dano fixo (ex.: Awakened Shrub, "Hit: 1 piercing") mostra 1 sem dado.
- [x] D6. Seletor "Attack source" contra monstro com resistência a não mágico. Resistência e vulnerabilidade juntas: 7 vira 6. **Nota:** O SRD 5.2 não tem monstro com essa resistência, então usei uma gárgula alterada no banco de teste.

Magias do jogador:
- [x] D7. Magia com alvo único (ataque e salvaguarda). **M** confirma o dano, condição com rodadas aparece.
- [x] D8. Bola de fogo nos 3 goblins: um só dano, igual nas 3 cartas, cada uma com a própria salvaguarda. **Nota:** Corrigido no teste: nenhuma magia do catálogo oferecia área, e a bola de fogo saía num alvo só.
- [x] D9. Repetir D8 com um goblin escondido: a carta dele e o dado vão só para **M**. **Nota:** Visto com o Mago conjurando. Na lista do jogador o goblin escondido nem aparece.
- [x] D10. Repetir D8 com uma parede entre a área e um goblin: ele vem desmarcado ("behind a wall"). **J** não consegue marcar, **M** consegue. **M** vê a sugestão de cobertura (+2 ou +5). **Nota:** Vista a parte do jogador ("behind a wall", sem poder marcar). A do mestre e a sugestão de cobertura não foram vistas.
- [x] D11. Mísseis Mágicos e Raios Ardentes: uma carta por projétil.
- [x] D12. Truque de dano num personagem de nível 5 rola o dado dobrado. **Nota:** Pendência resolvida: a lista de ações agora mostra o dado do nível.
- [x] D13. Magia de cura e PV temporário: **J** cura a si mesmo; para curar outro, **M** aplica pelo painel. **Nota:** O mestre aplicando cura em outro personagem não foi visto.
- [x] D14. Dano recorrente: criar o efeito, ver o painel "Recurring damage due" no tracker e a carta `recurring`.
- [x] D15. Concentração: depois do dano, aparece o teste de Constituição. **Nota:** O mestre vê a CD. O jogador só fica sabendo pelo mestre.

Magias do monstro (**M**):
- [x] D16. Ação de sopro ou cone no statblock conjura área com salvaguarda.
- [x] D17. "Cast an area spell" no painel do combatente: busca a magia, usa a CD do Spellcasting e rola um dano só para todos os alvos.

## Sessão E: ficha e criador

- [x] E1. Topo da ficha com defesas e condições. Espaços de magia: "Use class table" e o botão depois de subir de nível.
- [x] E2. Filtros e tabela única de ações.
- [x] E3. Macros da Roll20: colar uma macro real numa ficha.
- [x] E4. Criador (`/characters/new`): sorteio, nomes sugeridos e cartões. O filtro de edição das regras é lembrado ao recarregar.
- [x] E5. "Quick build: fill the next steps" na etapa Class e "Use suggested ..." em Abilities, Skills, Spells e Equipment. As escolhas fazem sentido para a classe e continuam editáveis.
- [x] E6. Rascunho local: criar metade de um personagem, recarregar, ver "Resume draft". Testar "Discard draft" e que outro usuário no mesmo navegador não vê o rascunho.
- [x] E7. "Copy to another campaign": a cópia chega com itens, magias, espaços e macros, com PV cheios e sem condições. A original não muda. **M** não vê o botão na ficha do jogador.

## Sessão F: celular, rede e produção

- [ ] F1. **J** no celular: abrir a campanha, mover o token, rolar dados e ver o chat.
- [ ] F2. Vídeo grande no iPhone, se for usar mapa em vídeo.
- [ ] F3. Queda de rede: desligar o Wi-Fi de **J** por 30 segundos e religar. Tokens e chat voltam a sincronizar sem recarregar.
- [ ] F4. Imagens de monstro em produção: logado, a arte do token aparece. Deslogado, `/monster-token/beholder` manda para o login. `/monster-tokens/beholder.webp` dá 404.
- [ ] F5. Login com Google pelo domínio de produção definitivo funciona e volta para o site certo.

## Decisões que surgem durante o teste

Se der para decidir enquanto testa, anote junto:

1. B3: pedido que cruza parede deve ficar "stale", ou o mestre pode aprovar mesmo assim?
2. B4: a luz deve passar pela janela?
3. E7: a cópia de personagem começa descansada ou com o PV atual?
4. D6: resistência mais vulnerabilidade, metade e depois dobro (7 vira 6), ou se cancelam?
5. Mapas novos devem nascer escuros?
6. Quais mods da Roll20 vocês usam?
7. D3: depois de um ataque que erra, o botão Sneak Attack deve continuar ligado ou desligar como hoje?
8. Magia de cubo lançada à distância (Web, Hypnotic Pattern, Slow): hoje sai num alvo só, porque o gabarito de cubo nasce no conjurador. Vale fazer o cubo centrado no alvo? Decidido em 2026-12-23: o ponto é escolhido no mapa (ver CONFERIR.md).
