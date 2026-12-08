# MyEnglishLoop

App offline para praticar inglês ativamente, com uma trilha no estilo do Duolingo. Você estuda suas frases, grava sua voz, ouve a voz nativa (TTS), usa o loop de escuta e faz exercícios. Não há backend: tudo fica no aparelho.

## Rodar

```bash
npm install
npx expo run:android   # ou: npx expo run:ios (macOS)
```

Gravação e áudio em segundo plano usam módulos nativos e permissões configurados em `app.json`, então use um **development build** (`npx expo run:*` ou `eas build --profile development`). No Expo Go, o loop com a tela bloqueada não funciona de forma confiável.

## A trilha

- **Estrutura:** 4 níveis × 30 dias = 120 lições, feitas em ordem.
  1. Nível 1, do Dia 1 ao Dia 30.
  2. Nível 2, de novo do Dia 1 ao 30.
  3. Nível 3, do Dia 1 ao 30.
  4. Nível 4, do Dia 1 ao 30.

  Cada lição só abre depois que a anterior foi concluída.
- **O que cada nível mostra e qual é o exercício.** O nível vale para todas as frases da lição:

  | Nível | Mostra | Exercício |
  |---|---|---|
  | 1 · Associação total | fonética + inglês + português | completar a lacuna |
  | 2 · Desapego do português | inglês + fonética (português só ao revelar) | escolher o significado |
  | 3 · Leitura pura | só o inglês | falar e comparar a pronúncia |
  | 4 · Ditado auditivo | nenhum texto | ouvir e escrever a frase exata |

- **Como funciona uma lição:** primeiro aparece cada frase (com áudio e a opção de gravar sua voz), depois o exercício dela. A frase que você errar volta no fim da lição até você acertar.
- **XP:** concluir uma lição dá 15 XP sem erros, 10 XP com erros e 5 XP ao refazer. Cada acerto no Tempo Livre vale 2 XP.
- **Tempo Livre (aba Prática):** usa só as frases dos dias concluídos e as suas próprias frases.
- **Loop:** usa as mesmas frases do Tempo Livre e também as do dia atual.
- **Dias da trilha:** são as categorias chamadas "Dia N". Se você importar frases com a categoria "Dia 31", a trilha ganha um novo dia. Frases com outras categorias ficam em "Minhas frases", fora da trilha.

## Estrutura

```
src/app/(tabs)/index.tsx     Aba 1: trilha (níveis, dias, cadeados, XP, sequência)
src/app/(tabs)/loop.tsx      Aba 2: loop de escuta (só conteúdo liberado)
src/app/(tabs)/practice.tsx  Aba 3: Tempo Livre (escrita, lacuna, fala, ditado) com os dias concluídos
src/app/(tabs)/stats.tsx     Aba 4: progresso (posição na trilha, XP, sequência, backup)
src/app/day.tsx              Dia da trilha: as 5 frases no modo do nível + botão "Começar lição"
src/app/lesson.tsx           Lição em tela cheia (apresentação + exercícios, repetição dos erros, XP)
src/app/my-phrases.tsx       Minhas frases (fora da trilha), botão + para adicionar ou importar
src/app/phrase-form.tsx      Modal: nova frase / editar / excluir
src/app/import.tsx           Modal: importar JSON em lote ou restaurar backup
src/lib/course.ts            Regras da trilha: ordem, bloqueio, dia atual, frases liberadas, XP
src/lib/db.ts                SQLite: frases, lições concluídas, dias praticados, XP, configurações
src/lib/audio.ts             Reprodução, TTS (voz en-US real, 1.0 / 0.75), gravações, keep-alive em segundo plano
src/lib/validator.ts         Corretor da escrita: alinha palavras e letras (certo / letra errada / faltou / sobrou)
src/data/initialVocabulary.json  Curso: 30 dias × 5 frases
```

## Notas técnicas

- **expo-audio em vez de expo-av:** o `expo-av` foi removido do Expo SDK 55. Este projeto usa o SDK 58, então gravação e reprodução usam o `expo-audio`, o substituto oficial.
- **Áudios:** salvos em `documentDirectory/audios/<id>-<timestamp>.m4a`. O campo `audioUri` guarda o caminho **relativo**, porque no iOS o caminho absoluto muda entre atualizações do app.
- **Voz nativa:** o app escolhe explicitamente uma voz em inglês instalada no aparelho. Sem isso, o Android pode usar a voz pt-BR, que fala "I" como "i".
- **`masteryLevel` (0–5):** conta acertos e erros. Serve só para sortear com mais frequência as frases mais fracas no Tempo Livre.
- **Coluna `level` das frases:** sobrou da versão anterior, quando cada frase tinha seu próprio nível. Hoje o nível pertence à trilha, e a coluna fica só para que bancos e backups antigos continuem carregando.
- **Backup:** exporta textos, lições concluídas, XP e dias praticados. As gravações de voz não entram no backup.

## Formato de importação

```json
[
  { "english": "I wake up early every day", "phonetic": "Ái uéik ăp ér-li év-ri déi", "portuguese": "Eu acordo cedo todos os dias", "category": "Dia 1" },
  { "english": "See you tomorrow", "portuguese": "Até amanhã" }
]
```

`english` e `portuguese` são obrigatórios. Frases repetidas (mesmo texto em inglês) são ignoradas.
