# Criador de personagem: subclasse planejada

Data: 2026-12-23. Escolha do dono no cartão de decisão: "Escolha planejada, opcional".

## Intenção

Escolher a subclasse em quadros com retrato já no criador, no padrão de espécie e classe, usando os retratos que o dono fez.

## O que havia

- O compêndio tem 139 subclasses dos livros (e 12 do SRD), com `class_slug` e o nível de cada característica. As 13 classes dão a subclasse no nível 3 (`subclass_level`).
- A ficha não tem campo de subclasse.
- O criador só faz personagem de nível 1.

## Caminhos considerados

1. **Escolha planejada e opcional, anotada em Features & Traits (escolhido).** Sem migração. A anotação é texto: a ficha não age sobre ela.
2. Escolha planejada com campo próprio na ficha. Exige migração.
3. Só no Level up para o nível 3. Exige campo e migração, e o criador ficaria como está.

## Desenho

- Etapa "Subclass" logo depois de "Class", travada até haver classe. É opcional: nunca mostra "!" e Next segue sem escolha. "Clear choice" desfaz.
- Só aparecem as subclasses da classe escolhida, ligadas pelo slug da classe sem prefixo de pacote. Os filtros de edição e livro valem aqui: em 5e, um Wizard de 5.5e vê as subclasses de 2014.
- O nível vem da classe. Uma subclasse de 2014 cuja primeira característica é de nível 1 ou 2 continua marcada para o nível 3, porque a classe do compêndio é a de 2024. Se um dia uma classe der a subclasse no nível 1, a linha vira "Subclass: X".
- Trocar de classe apaga a subclasse. O rascunho local guarda a escolha, e rascunhos antigos continuam abrindo.
- Na ficha: "Planned subclass: Evoker (level 3)", abaixo do talento de origem.

## Fora do escopo

Campo próprio na ficha, características aplicadas ao subir de nível, escolha no Level up.
