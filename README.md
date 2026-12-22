# Dados do Reinado da Draconisa

Cinco conjuntos de dados animados para o **Dice So Nice**, feitos para a campanha de Daggerheart *Reinado da Draconisa*.

| Conjunto | Para quem | Face especial |
|---|---|---|
| Vidente das Estrelas | Jogadores | Estrela no 12 do d12 de Esperança |
| Elixir de Seivarina | Jogadores | Selo de cera com garrafa no 12 dos d12 |
| Surto de Mana | Jogadores | Símbolo de mana no 12 dos d12 |
| Corte de Vento | Jogadores | Espadas sobre asas de fada no 12 do d12 de Esperança |
| Olhar da Draconisa | Mestre e dado de Medo de todos | Lua com dragão no 20 e no 12 |

Os efeitos são shaders que rodam dentro do Dice So Nice: estrelas e constelações que se formam, seiva que balança no vidro, correntes de fogo e água, cortes de vento e o olho de dragão que acompanha a mesa.

## Instalação

No Foundry, em **Instalar módulo**, cole o manifesto:

```
https://github.com/pedronaraujo/DH-dados-reinado-da-draconisa/releases/latest/download/module.json
```

Requer o Dice So Nice 6 ou mais recente.

## Distribuir os conjuntos

Como GM, abra **Configurações → Configurar módulos → Dados do Reinado da Draconisa → Distribuir conjuntos**. Escolha o conjunto de cada usuário na lista:

- os dados comuns e o dado de **Esperança** passam a usar o conjunto escolhido;
- o dado de **Medo** passa a ser o do Olhar da Draconisa;
- o conjunto do mestre troca os dados comuns do GM pelo Olhar da Draconisa.
- os **efeitos e sons** de Esperança, Medo e crítico passam a ser os do conjunto (o do mestre inclui o 20 natural da Draconisa).

O conjunto **substitui** o que o usuário tinha no Dice So Nice: dados por tipo, efeitos especiais e dados próprios do personagem dele. Os efeitos que o mestre configurou "para todos" continuam valendo para quem não tem conjunto, mas não tocam nos dados dos conjuntos. Vantagem, desvantagem e as preferências pessoais (volume, qualidade, velocidade) ficam como estavam.

Se alguém mudar os dados depois, use **Reaplicar** (na linha do usuário ou para todos).

Os botões coloridos jogam uma prévia de cada conjunto só para você. Para desfazer, escolha "Padrão do Dice So Nice" ou clique na seta: o usuário volta aos dados e efeitos que tinha antes.

## Efeitos da dualidade

Num teste de dualidade, quando sai **com Esperança** (sucesso ou falha), o d12 de Esperança faz um efeito de cerca de 2 segundos, no tema do conjunto:

- Vidente das Estrelas: a constelação gira em volta do dado e volta como estrela cadente;
- Elixir de Seivarina: o dado faz um brinde e a seivarina transborda;
- Surto de Mana: fogo e água giram e se fundem numa onda de mana;
- Corte de Vento: o ciclone ergue o dado e as asas de fada se abrem.

Quando sai **com Medo**, o olho da Draconisa dilata a pupila, acende em verde e três garras de sombra rasgam o dado de Esperança, vindas do lado em que o dado de Medo caiu. Do rasgo voa o que o dado tem dentro: estrelas, seiva, brasas e gotas ou lascas de vento. No fim o dado volta ao normal. Todos na mesa veem.

No **crítico** (os dois d12 com o mesmo número), o dado de Esperança ataca o de Medo, cada conjunto do seu jeito:

- Vidente das Estrelas: uma constelação leva a estrela até o dado de Medo, que vira galáxia e explode em pó de estrelas;
- Elixir de Seivarina: o dado de Esperança serve seivarina até encher o de Medo, que fica bêbado, cambaleia e soluça;
- Surto de Mana: fogo e água trançados derretem o dado de Medo, e o olho salta para a mesa;
- Corte de Vento: golpes rápidos e um corte final que abre o dado de Medo ao meio.

No **20 natural** do d20 do Olhar da Draconisa, a sombra da Draconisa atravessa a mesa cuspindo fogo verde: o mapa queima inteiro, vira carvão e volta ao normal (é só visual, a cena não muda) (no modo pela lista, use d20 · 20 com **Draconisa: sombra do dragão (d20)**).

Em **Configurar módulos**, o GM escolhe como os efeitos disparam: **Automático** (em toda dualidade) ou **Pela lista do Dice So Nice**. No segundo modo, cada pessoa configura em Dice So Nice → **Efeitos Especiais**: tipo de dado *Duality*, resultado *With Hope* ou *With Fear* com o efeito **Draconisa: brilho do conjunto**, e resultado *Critical* com **Draconisa: golpe crítico**.

Cada efeito tem um som. Cada pessoa pode desligar os sons ou ajustar o volume em **Configurações → Configurar módulos**.

Os conjuntos também aparecem na janela do Dice So Nice de cada jogador, no grupo **Reinado da Draconisa**.

Criado por Pedro Tostes.

## Versão 2

Os cinco conjuntos foram redesenhados: a luz refrata nas faces reais de cada dado, os efeitos têm volume e os números ficaram em relevo, em 512 px.

Fontes dos números (licença SIL Open Font License): Cinzel (Vidente das Estrelas), Gloock (Elixir de Seivarina), Caudex (Surto de Mana), Libre Bodoni (Corte de Vento) e Pirata One (Olhar da Draconisa).
