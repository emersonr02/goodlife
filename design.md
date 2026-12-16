# Avida — design

Referência do visual e dos textos da Avida. Serve para quem mexer no app (pessoa ou IA) manter tudo coerente. Os valores vêm do código: `src/styles.css`, `src/ui/ui.css` e `src/ui/kit.jsx`, `src/ui/controls.jsx`. Se o código mudar, este arquivo muda junto.

## Ideia

Um gestor pessoal que mostra o dia e cobra pouco. Três traços guiam as escolhas:

- **Próxima e humana**: cores quentes, cantos arredondados, nada de cinza frio de painel corporativo.
- **Energia e progresso**: o nascer do sol do logo (ameixa + laranja + amarelo) e números grandes para o que está andando.
- **Calma e arrumada**: uma coisa por vez, cartões com espaço, muita informação escondida até ser pedida.

A ousadia fica num lugar só: a faixa ameixa do topo do Hoje com os anéis do dia. O resto é sóbrio.

## Cores

Os nomes das variáveis estão em inglês, como no código. Cada área da vida tem uma cor, usada sempre igual: anel, botão, barra e etiqueta.

### Base (tema claro)

| Variável | Valor | Uso |
|---|---|---|
| `--paper` | `#fff1e8` | fundo do app |
| `--panel` | `#ffffff` | cartões, folhas, campos |
| `--panel-2` | `#f9e5d8` | fundos secundários, botão `soft`, trilho das barras |
| `--panel-3` | `#f1d6c5` | hover do `soft`, bloco "Casa" na rotina |
| `--ink` | `#2a1238` | texto, botão principal, faixa do Hoje |
| `--ink-2` | `#533a61` | texto secundário forte |
| `--muted` | `#6c5677` | dicas, legendas, valores de apoio |
| `--line` / `--line-2` | `#efd9cb` / `#dfc2b1` | divisórias / bordas de botão e campo |
| `--on-ink` | `#fff1e8` | texto sobre `--ink` |
| `--focus` | `#6e4fd6` | contorno de foco do teclado |

### Áreas

| Área | Cor | Suave | Texto | Sobre a cor |
|---|---|---|---|---|
| Treino | `--train` `#14915b` | `#d5f2e3` | `#0b6a41` | branco, sobre `--train-solid` `#0f7a4d` |
| Comida | `--food` `#ff6a3d` | `#ffe1d4` | `#b03c10` | `--ink` |
| Dinheiro | `--money` `#ffc53d` | `#fff0c4` | `#875600` | `--ink` |
| Sono e descanso | `--sleep` `#6e4fd6` | `#ebe5fd` | `#4a2fa6` | branco |
| Alerta | `--alert` `#d7263d` | `#fce0e3` | `#a3162a` | branco |

Regras:
- A cor cheia vai em pouca área (anel, barra, um botão). Fundos de área usam a versão **suave**, e texto colorido usa a versão **texto** (`-ink`), que passa no contraste AA.
- Vermelho (`--alert`) só para erro, atraso ou exclusão. Nunca decorativo.
- Botão verde com texto branco usa `--train-solid` (`#0f7a4d`, 5,4:1). O verde vivo `--train` com branco dá só 4,0:1 e fica para anéis e barras.
- Os apelidos `--good`, `--warn`, `--bad`, `--calm` apontam para treino, dinheiro, alerta e sono; use-os quando o sentido for "bom/atenção/ruim", não a área.

### Tema escuro

Segue o tema do sistema (`prefers-color-scheme`); `data-theme="light"` ou `"dark"` no `html` força um dos dois. O fundo vira ameixa profunda (`--paper` `#1a0b24`, `--panel` `#2a1238`), o texto vira o creme (`#fff1e8`) e as cores das áreas ficam mais claras (`--train` `#3dd68f`, `--sleep` `#a68bff`…). Nunca escrever cor fixa em componente: sempre a variável, para os dois temas funcionarem.

## Tipografia

| Papel | Fonte | Onde |
|---|---|---|
| Títulos e números grandes | **Unbounded** (variável), 700–800, `letter-spacing -.01em/-.02em` | `h1`, `h2`, `.big`, valores de destaque |
| Todo o resto | **Figtree** (variável), 400–700 | texto, botões, campos, `h3` |

- Corpo 16 px, `line-height 1.5`. Títulos com `line-height 1.12` e `text-wrap: balance`.
- Escala: título de tela 30 px (27 px no celular) em Unbounded; número de destaque 34 px em Unbounded 800; título de cartão 16 px Figtree 650; texto 16 px; apoio 14–15 px; rótulo pequeno 12–13 px.
- Números sempre com `tabular-nums` (já está no `body`): valores não "pulam" quando mudam.
- `h3` é Figtree 16 px / 650, para títulos de cartão não competirem com a página.
- Sem caixa alta em rótulos e sem itálico para destacar palavra.

## Forma e espaço

| Variável | Valor | Uso |
|---|---|---|
| `--r-sm` | 10 px | botão pequeno, chips |
| `--r-md` | 14 px | campos, opções, botões em cartão |
| `--r-lg` | 22 px | cartões, itens do menu Mais |
| `--r-xl` | 28 px | topo das folhas (sheets) |

- Cartão: `padding 18px`, `gap 14px` entre filhos. Página: `gap 18px` entre cartões.
- Sombra só no que flutua (folhas, toast): `--shadow-float`. Cartões não têm sombra, se separam pela cor do fundo.
- Área de toque mínima 44 px (botões, chips, linhas clicáveis).
- Largura: conteúdo até 1120 px; a partir de 900 px aparece a barra lateral (232 px) e o conteúdo vai até 980 px. Folhas até 640 px.

## Componentes

Todos em `src/ui/kit.jsx` e `src/ui/controls.jsx`. Antes de criar um novo, procurar aqui.

| Componente | Para quê |
|---|---|
| `PageHead` | título da tela, linha de situação (`sub`) e ações à direita |
| `AreaAction` | ação principal da tela, larga e na cor da área (`food`, `money`, `train`, `sleep`) |
| `Card` | bloco de conteúdo com título e `aside` (valor ou ação curta) |
| `Tile` | número com rótulo, em grade |
| `Bar` | progresso com rótulo e valor à direita; `tone` muda a cor |
| `Ring` / `DayRings` | anéis do dia (Treino, Comida, Dinheiro, Sono) |
| `DayStrip` | faixa da rotina com a hora atual |
| `ActionCard` | pendência do Hoje: ícone, título, detalhe, um botão e fechar |
| `Sheet` | folha que sobe de baixo para formulários e escolhas |
| `Segmented`, `Chips`, `ChipSelect`, `ChoiceCards` | escolhas: poucas e exclusivas → `Segmented`; várias → chips; com explicação → `ChoiceCards` |
| `Stepper`, `Numpad`, `NumInput` | números; preferir botões rápidos + campo livre a forçar o `Stepper` |
| `Switch` | liga/desliga com descrição |
| `DeleteButton`, `DeleteBlock` | apagar em dois toques (o primeiro arma, o segundo apaga) |
| `RecordEditor` / `EditSheet` | editar e apagar qualquer registro com os mesmos campos |
| `Toast` | confirmação curta depois de uma ação, com "Desfazer" quando der |

### Botões

`.btn` (borda, fundo branco) é o padrão. Variantes:
- `primary`: fundo `--ink`. **Um por tela ou folha**, para a ação principal.
- `soft`: fundo `--panel-2`, sem borda. Ações secundárias frequentes.
- `ghost`: sem fundo. Cancelar, ações terciárias.
- `danger`: vermelho. Só para apagar, depois de confirmação.
- `train`, `food`, `money`, `sleep`: a ação principal de uma área (ex.: "Começar treino").
- Tamanhos: `small` (34 px), padrão (42 px), `lg` (54 px, ações de folha e do Hoje), `block` ocupa a largura.

### Padrões de tela

- **Cabeçalho:** título, uma linha de situação curta ("Gasto hoje: 12,50 €", "Hoje, meta de 2100 kcal", "8 blocos hoje, agora: trabalho") e, à direita, só navegação de data quando houver.
- **Ação principal da área:** um `AreaAction` logo abaixo do resumo ("Adicionar gasto", "Registrar refeição"). O + do meio da barra continua sendo o registro rápido de qualquer coisa.
- **Resumo de área:** número grande, % da meta numa pílula, barra e quadrinhos de detalhe (ex.: proteína, carboidratos, gordura com "de X g").
- **Listas de blocos (Rotina, Hoje):** cartão por item com ícone, nome e horário; o atual tem contorno e "Agora", e mostra a ação dele (Iniciar trabalho, Começar treino). Tocar edita.
- **Folha de edição:** valor em destaque, poucas opções viram chips, "Apagar" em vermelho suave ao lado de "Salvar".
- **Barra de baixo:** Hoje, Dinheiro, +, Comida, Rotina. O resto fica em Mais.
- **Hoje** mostra o que pede ação agora; o resto fica nas telas de cada área.
- Pendências viram `ActionCard` com **um** botão que resolve (ex.: "Paguei", "7,5 h").
- Formulários longos vão numa `Sheet`; campos de configuração longos ficam dentro de `details` fechados (`Fold`).
- Estados vazios dizem o que fazer, com o botão para fazer.

## Movimento

- Respeitar `prefers-reduced-motion`: animações só dentro de `@media (prefers-reduced-motion: no-preference)`.
- Movimento só em resposta a ação: folha que sobe, toast que entra, número que conta (`CountUp`). Nada animando sozinho em loop.
- Duração curta: 180 ms para mudança de estado, 250 ms para painel que entra e 180 ms para o que sai, curva `cubic-bezier(.2,.8,.2,1)`.

## Acessibilidade

- Contraste AA em texto. Texto colorido usa as variáveis `-ink`.
- Foco visível: `outline 2.5px var(--focus)` em `:focus-visible`.
- Todo botão só com ícone tem `aria-label`. Anéis e barras têm rótulo de texto (ex.: "Treino: Pendente").
- Escolhas usam o papel certo (`radiogroup`/`radio`, `aria-pressed`, `aria-expanded`).

## Textos

O app fala **português do Brasil**, num tom **neutro e informativo**.

- Tratar por **você**, e só quando precisa. Preferir rótulos e fatos a frases dirigidas: "Limite diário atingido", não "Você chegou ao seu limite!".
- Sem frases de incentivo, exclamação ou emoji ("Bom trabalho!", "Boa!", "Força!").
- Botões dizem a ação com verbo: "Salvar", "Iniciar trabalho", "Apagar dados de dinheiro". A confirmação usa o mesmo verbo: "Salvo.", "Trabalho iniciado às 08:10.".
- Erro diz o que aconteceu e o que fazer: "Não foi possível salvar. Tente de novo."
- Números com vírgula decimal e espaço antes da unidade: "1,5 h", "12,50 €", "30 min". Horas em 24 h: "08:10".
- Vocabulário do Brasil: tela, celular, salvar, registrar, arquivo, café da manhã, carboidratos (C nas abreviações), guardado, saque, pular, próximo, usuário. O dinheiro segue em euro.
- Nomes de arquivos, código, variáveis e coleções do banco em **inglês**.

## Marca

- Nome: **Avida**, sempre com A maiúsculo no texto e minúsculo no logotipo.
- Símbolo: sol nascendo (meio círculo amarelo sobre laranja) num quadrado arredondado. Componente `BrandMark`.
- Cores do símbolo: `--ink` `#2a1238`, laranja `#ff6a3d`, amarelo `#ffc53d`.
