# Sincronização da comparação pelo quadro de referência

## Objetivo

Permitir que a animação da comparação use o quadro de referência como relógio: o horário atualmente selecionado define o início e o intervalo do modelo de referência define os próximos passos.

## Comportamento

- A opção **“Sincronizar pelo quadro de referência”** fica ativada por padrão.
- A descrição exibida abaixo do switch será: **“Usa o horário e o intervalo da referência para atualizar todos os quadros no mesmo horário válido.”**
- A cada passo, o horário válido UTC da referência será convertido para o `forecastTime` correspondente de cada quadro comparado.
- Quando um quadro não possuir uma imagem exatamente correspondente, o passo será ignorado para todos; nenhum horário aproximado será exibido.
- Ao pausar e retomar, a referência continuará do horário em que parou.
- Com a opção desligada, o comportamento independente atual de cada quadro será preservado.

## Não objetivos

- Não alterar modelo, produto, região, rodada ou seleções do usuário.
- Não escolher imagens aproximadas quando não houver correspondência exata.
