package expo.modules.publicdownloads

import android.content.ContentValues
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.annotation.RequiresApi
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class SaveFailedException(message: String) : CodedException("ERR_SAVE_FAILED", message, null)

/**
 * Copies a file the app made into the phone's public Downloads folder through MediaStore
 * (Android 10+): no storage permission and no folder picker. Older Android has no
 * MediaStore.Downloads; `isSupported` is false there.
 */
class PublicDownloadsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PublicDownloads")

    Constant("isSupported") {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
    }

    // Returns the name the file was saved under (Android adds " (1)" when the name is taken).
    AsyncFunction("saveAsync") { sourceUri: String, displayName: String, mimeType: String ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
        throw SaveFailedException("Saving to Downloads needs Android 10 or newer")
      }
      save(sourceUri, displayName, mimeType)
    }
  }

  @RequiresApi(Build.VERSION_CODES.Q)
  private fun save(sourceUri: String, displayName: String, mimeType: String): String {
    val context = appContext.reactContext ?: throw SaveFailedException("No context")
    val resolver = context.contentResolver
    val source = Uri.parse(sourceUri).path?.let(::File)
      ?: throw SaveFailedException("Not a file URI: $sourceUri")
    if (!source.isFile) throw SaveFailedException("File not found")

    val values = ContentValues().apply {
      put(MediaStore.MediaColumns.DISPLAY_NAME, displayName)
      put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
      put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
      // Hidden from other apps until the copy is complete.
      put(MediaStore.MediaColumns.IS_PENDING, 1)
    }
    val item = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
      ?: throw SaveFailedException("Could not create the file in Downloads")
    try {
      resolver.openOutputStream(item)?.use { out ->
        source.inputStream().use { it.copyTo(out) }
      } ?: throw SaveFailedException("Could not open the file in Downloads")
      resolver.update(item, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
    } catch (e: Exception) {
      resolver.delete(item, null, null)
      throw e as? CodedException ?: SaveFailedException(e.message ?: "Copy failed")
    }

    resolver.query(item, arrayOf(MediaStore.MediaColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
      if (cursor.moveToFirst()) return cursor.getString(0)
    }
    return displayName
  }
}
