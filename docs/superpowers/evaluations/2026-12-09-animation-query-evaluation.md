# Avaliação do TanStack Query na animação

## Fluxo atual

FrameTop monta uma URL para cada tempo de previsão e usa new Image() em
Promise.all antes de iniciar a animação. FrameImage renderiza o PNG por
<img> e possui sua própria política de retry, cache-busting e polling para
imagens que ainda estão sendo geradas.

## Resultado da avaliação

Não aplicar TanStack Query diretamente ao preloader da animação nesta etapa.

Uma consulta baseada em new Image() poderia deduplicar duas promessas
concorrentes da mesma URL, mas o resultado guardado pelo Query Cache seria
apenas a URL resolvida. Os bytes e o bitmap continuariam sob responsabilidade
do cache HTTP e do pipeline de imagens do navegador. O preloader atual já
alimenta esse cache nativo.

Uma adoção ingênua também teria riscos:

- criaria uma entrada de Query para cada tempo de cada quadro, sem reduzir
  necessariamente o número total de PNGs;
- duplicaria a política de retry existente em FrameImage;
- conflitaria com os parâmetros ?retry e ?bg, que existem justamente para
  contornar respostas falhas ou temporárias;
- manteria o Promise.all, no qual uma imagem ausente impede a animação inteira;
- poderia aumentar concorrência quando quatro quadros fossem pré-carregados ao
  mesmo tempo.

## Próxima oportunidade de otimização

Quando a comparação temporal for implementada, o preloader deve ser refeito como
uma fila baseada no eixo comum:

1. carregar primeiro o horário atual;
2. carregar os próximos horários comuns com limite de concorrência;
3. compartilhar URLs em voo entre quadros;
4. permitir falha parcial por modelo/horário;
5. manter o retry de imagem em um único lugar.

Esse trabalho deve ser separado da migração atual e medido com Network/Performance
no navegador. O TanStack Query pode coordenar metadados, datas comuns e estado
das tarefas, mas não deve ser usado como armazenamento dos bytes dos PNGs.

