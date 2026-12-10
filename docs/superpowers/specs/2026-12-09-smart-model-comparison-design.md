# Comparacao inteligente de modelos — Design

## Intencao

Adicionar um botao `Comparar` ao lado de `Tela cheia` na barra superior. O botao usa o quadro ativo como referencia e encontra configuracoes compativeis para os quadros seguintes, sem duplicar os seletores manuais que ja existem abaixo.

## Escopo da primeira versao

- Comparar produtos de mapa com o mesmo `product` e a mesma regiao.
- Comparar pelo horario valido UTC exato: `init + forecastTime`.
- Aceitar rodadas diferentes quando elas representam o mesmo horario valido.
- Exibir no menu a rodada e o `+Xh` encontrados para cada modelo.
- Preencher o proximo quadro nao visivel e aumentar a quantidade de quadros quando necessario.
- Nao sobrescrever quadros ja visiveis.
- Usar as consultas TanStack Query de datas, aproveitando o cache existente.

## Fora do escopo

- Comparacao por diferenca de valores entre grades.
- Comparacao de produtos semanticamente diferentes, como temperatura instantanea contra minima.
- Animacao sincronizada da comparacao.
- Alteracao do comportamento normal dos seletores quando o modo de comparacao nao esta sendo usado.

## Interacao

1. O usuario configura um quadro normalmente.
2. Clica em `Comparar`.
3. O menu mostra o quadro ativo, o horario valido de referencia e os modelos que possuem o mesmo produto, regiao e horario valido.
4. Ao escolher `Adicionar`, a configuracao e aplicada ao proximo quadro livre, preservando os quadros ja visiveis.
5. O quadro adicionado mostra sua propria rodada e seu proprio `+Xh`, enquanto o menu informa que o horario valido e o mesmo.

## Decisoes tecnicas

- `src/lib/modelComparison.js` concentra calculo de horario valido e busca de candidatos, permitindo testes sem montar componentes React.
- `TopBar` controla apenas a apresentacao do menu e a aplicacao da sugestao no contexto.
- A disponibilidade dos modelos e carregada com `useQueries` somente quando o menu e aberto; as datas usam as mesmas chaves do TanStack Query.
- A busca prefere a rodada mais recente do candidato que produz o horario valido exato.
- Se nao houver quadro livre, a acao fica indisponivel e nenhum quadro e sobrescrito.
