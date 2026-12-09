package expo.modules.offlinetranslator

import com.google.android.gms.tasks.Task
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.common.model.RemoteModelManager
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.TranslateRemoteModel
import com.google.mlkit.nl.translate.Translation
import com.google.mlkit.nl.translate.Translator
import com.google.mlkit.nl.translate.TranslatorOptions
import io.github.expo.modules.v2.ExpoModule
import io.github.expo.modules.v2.JS
import io.github.expo.modules.v2.Module
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.suspendCancellableCoroutine

/**
 * Offline translation with Google ML Kit. Each language needs a small model
 * (~30 MB) downloaded once; after that translation runs fully on the device.
 */
@ExpoModule("OfflineTranslator")
class OfflineTranslatorModule : Module() {
  private val translators = mutableMapOf<String, Translator>()

  private fun language(tag: String): String =
    TranslateLanguage.fromLanguageTag(tag) ?: throw IllegalArgumentException("Unsupported language: $tag")

  private fun translator(from: String, to: String): Translator =
    translators.getOrPut("$from>$to") {
      Translation.getClient(
        TranslatorOptions.Builder().setSourceLanguage(language(from)).setTargetLanguage(language(to)).build()
      )
    }

  /** Translates `text` from one language tag to another ("pt", "en"), downloading models if needed. */
  @JS
  suspend fun translate(text: String, from: String, to: String): String {
    val t = translator(from, to)
    t.downloadModelIfNeeded(DownloadConditions.Builder().build()).await()
    return t.translate(text).await()
  }

  /** Whether the model for a language tag is already on the device. */
  @JS
  suspend fun isModelDownloaded(tag: String): Boolean {
    val model = TranslateRemoteModel.Builder(language(tag)).build()
    return RemoteModelManager.getInstance().isModelDownloaded(model).await()
  }

  /** Downloads the model for a language tag (any network). */
  @JS
  suspend fun downloadModel(tag: String) {
    val model = TranslateRemoteModel.Builder(language(tag)).build()
    RemoteModelManager.getInstance().download(model, DownloadConditions.Builder().build()).await()
  }
}

private suspend fun <T> Task<T>.await(): T = suspendCancellableCoroutine { cont ->
  addOnSuccessListener { cont.resume(it) }
  addOnFailureListener { cont.resumeWithException(it) }
  addOnCanceledListener { cont.cancel() }
}
