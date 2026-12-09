# TanStack Query para dados e imagens de previsão

## Intenção

Centralizar o estado assíncrono do portal de previsão para evitar requisições
duplicadas, reaproveitar dados ao trocar de quadro e coordenar o pré-carregamento
das imagens da animação sem alterar a forma como os PNGs são renderizados.

## Objetivos

- Compartilhar e cachear as datas de execução de um mesmo modelo entre quadros.
- Compartilhar e cachear os dados JSON/CSV de meteogramas por seleção.
- Reaproveitar dados cacheados quando o usuário voltar a um modelo ou seleção
  anterior, sem exibir dados de outro modelo durante a transição.
- Preservar o `<img>` nativo, o cache HTTP do navegador, os retries, o fallback
  `not-found` e o polling em segundo plano já existentes.
- Manter os textos e estados visuais atuais de carregamento e erro.

## Fora do escopo

- Baixar PNGs via `fetch()` e armazená-los como `Blob` ou `Object URL`.
- Alterar o intervalo da animação, a quantidade de imagens pré-carregadas ou a
  aparência das telas.
- Transformar o Query Cache na fonte de verdade de `model`, `product`,
  `region`, `city`, `forecastTime` ou `init`; essas seleções continuam no
  `ConfigContext` e no `localStorage`.
- Migrar configurações estáticas (`models.json`, `regions.json` e similares)
  para requisições remotas.

## Antiobjetivos

- Não duplicar os retries do TanStack Query com o mecanismo manual de erro das
  imagens.
- Não manter bytes de imagens no Query Cache; o cache de imagem continuará sendo
  responsabilidade do navegador/CDN.
- Não exibir datas de um modelo anterior como se pertencessem ao modelo novo.
- Não refazer consultas apenas porque a janela recebeu foco quando isso não
  acontecia no comportamento atual.

## Abordagens consideradas

1. **Híbrida, escolhida:** Query para datas, meteogramas e preloader de imagens
   baseado em `new Image()`. Combina cache compartilhado com compatibilidade com
   o servidor atual e não depende de CORS para ler PNGs.
2. **Blob/Object URL:** Query faria `fetch()` dos PNGs e renderizaria Object URLs.
   Foi descartada por risco de CORS, maior consumo de memória e necessidade de
   revogar URLs manualmente.
3. **Somente datas:** menor alteração, mas não resolve o cache de meteogramas nem
   coordena o pré-carregamento da animação.

## Desenho escolhido

- Adicionar `QueryClientProvider` na raiz da aplicação, com tempos de cache
  explícitos, retries apropriados para endpoints de dados e refetch automático
  por foco desabilitado.
- Criar opções/fetchers reutilizáveis para datas e meteogramas, recebendo o
  `AbortSignal` da consulta para cancelamento correto.
- Substituir o `fetch` manual de `Frame` e `Charts` por `useQuery`, convertendo
  `pending`, `error`, `success` e dados vazios nos estados atuais da interface.
- Manter as seleções em `ConfigContext`: a troca de modelo continua preservando
  o frame atual e só corrige `init`/`forecastTime` após as datas do novo modelo
  chegarem e serem validadas pela regra existente.
- Manter a animação e o preloader atual durante a primeira migração.
- Após validar datas e meteogramas, avaliar isoladamente um preloader baseado em
  `new Image()` e Query com a chave `['forecast-image', url]`. Essa avaliação
  deve confirmar deduplicação sem duplicar retries, aumentar concorrência ou
  alterar a cadência da animação antes de qualquer adoção.

## Testes e critérios de aceitação

- Fetchers tratam respostas válidas, HTTP não-OK, payloads inválidos e
  cancelamento.
- Duas consultas simultâneas com a mesma chave executam apenas uma requisição.
- A avaliação da animação registra se o preloader resolve após `onload`, rejeita
  após `onerror` e é compatível com o fluxo atual; a adoção fica condicionada a
  esse resultado.
- A suíte existente continua passando.
- `npm run lint` e `npm run build` terminam com código zero.
- A alteração não modifica `vite.config.js`, que já estava modificado antes do
  trabalho.

