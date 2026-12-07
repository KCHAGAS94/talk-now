# MyEnglishLoop

App offline para praticar inglês ativamente: suas frases, sua voz, voz nativa (TTS), loop de escuta e exercícios. Sem backend; tudo fica no aparelho.

## Rodar

```bash
npm install
npx expo run:android   # ou: npx expo run:ios (macOS)
```

Gravação e áudio em segundo plano usam módulos nativos e permissões configurados em `app.json`, então use um **development build** (`npx expo run:*` ou `eas build --profile development`). No Expo Go, o loop com a tela bloqueada não funciona de forma confiável.

## Estrutura

```
src/app/(tabs)/index.tsx     Aba 1: Meu Vocabulário (cards, gravar, ouvir, TTS, filtro por bloco, botão +)
src/app/(tabs)/loop.tsx      Aba 2: Loop de Escuta (fila por blocos, modos, pausa, repetições)
src/app/(tabs)/practice.tsx  Aba 3: Prática (Escrita exata, Lacuna, Shadowing)
src/app/(tabs)/stats.tsx     Aba 4: Progresso (totais, sequência de dias, backup)
src/app/phrase-form.tsx      Modal: nova frase / editar / excluir
src/app/import.tsx           Modal: importar JSON em lote ou restaurar backup
src/lib/db.ts                SQLite (expo-sqlite): frases, dias praticados, configurações
src/lib/audio.ts             Reprodução, TTS (en-US 1.0 / 0.75), arquivos de gravação, keep-alive em segundo plano
src/lib/useVoiceRecorder.ts  Gravação pelo microfone (tocar para gravar/parar ou segurar)
src/lib/validator.ts         Corretor da escrita: alinha palavras e letras (certo / letra errada / faltou / sobrou)
src/lib/backup.ts            Importação JSON e exportação de backup (share sheet)
```

## Notas técnicas

- **expo-audio em vez de expo-av:** o `expo-av` foi removido do Expo SDK 55. Este projeto usa o SDK 58, então gravação e reprodução usam o `expo-audio`, o substituto oficial.
- **Áudios:** salvos em `documentDirectory/audios/<id>-<timestamp>.m4a`. O campo `audioUri` guarda o caminho **relativo** (`audios/...`), porque no iOS o caminho absoluto do diretório de documentos muda entre atualizações do app.
- **Domínio (`masteryLevel` 0–5):** cada acerto em exercício sobe 1, cada erro desce 1. A partir do nível 3, a frase conta como "aprendida".
- **Loop com a tela bloqueada:** o TTS não é um player de mídia, então, durante o loop, uma faixa silenciosa fica tocando para manter a sessão de áudio ativa. Ela também mostra a frase atual na tela de bloqueio ou na notificação de mídia.
- **Backup:** exporta textos, categorias, níveis de domínio e dias praticados. As gravações de voz não entram no backup.

## Formato de importação

```json
[
  { "english": "I wake up early every day", "phonetic": "Ái uéik ăp ér-li év-ri déi", "portuguese": "Eu acordo cedo todos os dias", "category": "Bloco 1" },
  { "english": "See you tomorrow", "portuguese": "Até amanhã" }
]
```

`english` e `portuguese` são obrigatórios. Frases repetidas (mesmo texto em inglês) são ignoradas.
