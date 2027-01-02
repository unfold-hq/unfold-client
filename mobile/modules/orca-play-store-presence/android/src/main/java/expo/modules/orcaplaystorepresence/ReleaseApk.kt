package expo.modules.orcaplaystorepresence

import android.content.Context
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.os.Build
import java.net.URL
import java.security.MessageDigest
import javax.net.ssl.HttpsURLConnection
import org.json.JSONArray

private const val REPO = "unfold-hq/unfold-client"
private val version = Regex("""(\d+)\.(\d+)\.(\d+)(?:-(alpha|rc)\.([1-9]\d*))?""")
private data class Package(val name: String, val size: Long, val digest: String, val url: String, val code: Long)

private fun request(url: String): HttpsURLConnection {
  return (URL(url).openConnection() as HttpsURLConnection).apply {
    connectTimeout = 15000
    readTimeout = 30000
    setRequestProperty("User-Agent", "Unfold-Remote")
  }
}

private fun candidate(releases: JSONArray, current: String, installed: Long): Package? {
  val channel = version.matchEntire(current)?.groupValues?.get(4) ?: return null
  var best: Package? = null
  for (i in 0 until releases.length()) {
    val row = releases.getJSONObject(i)
    val tag = row.getString("tag_name")
    if (row.getBoolean("draft") || !tag.startsWith("v")) continue
    val v = tag.drop(1)
    val parts = version.matchEntire(v)?.groupValues ?: continue
    if (parts[4] != channel) continue
    val build = when (channel) {
      "alpha" -> parts[5].toLong()
      "rc" -> 499L + parts[5].toLong()
      else -> 999L
    }
    val code = parts[1].toLong()*100000000 + parts[2].toLong()*100000 + parts[3].toLong()*1000 + build
    if (code <= (best?.code ?: installed)) continue
    val name = "unfold-remote-$v-arm64-v8a.apk"
    val assets = row.getJSONArray("assets")
    for (j in 0 until assets.length()) {
      val file = assets.getJSONObject(j)
      val hash = file.optString("digest")
      val size = file.optLong("size")
      if (file.getString("name") == name && file.optString("state") == "uploaded" &&
          hash.matches(Regex("sha256:[a-f0-9]{64}")) && size in 1..536870912L) {
        best = Package(name, size, hash.drop(7), "https://github.com/$REPO/releases/download/$tag/$name", code)
      }
    }
  }
  return best
}

@Suppress("DEPRECATION")
fun prepareApk(context: Context): Int? {
  if ("arm64-v8a" !in Build.SUPPORTED_ABIS) return null
  val pm = context.packageManager
  val pkg = pm.getPackageInfo(context.packageName, PackageManager.GET_PERMISSIONS)
  if (pkg.requestedPermissions?.contains("android.permission.REQUEST_INSTALL_PACKAGES") != true) return null
  val source = request("https://api.github.com/repos/$REPO/releases?per_page=100")
  val rows = try {
    source.inputStream.bufferedReader().use { JSONArray(it.readText()) }
  } finally { source.disconnect() }
  val update = candidate(rows, pkg.versionName ?: return null, pkg.versionCode.toLong()) ?: return null
  val installer = pm.packageInstaller
  val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
    setAppPackageName(context.packageName)
    setSize(update.size)
    if (Build.VERSION.SDK_INT >= 31) setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
  }
  val id = installer.createSession(params)
  try {
    val download = request(update.url)
    try {
      val digest = MessageDigest.getInstance("SHA-256")
      installer.openSession(id).use { session ->
        session.openWrite(update.name, 0, update.size).use { output ->
          download.inputStream.use { input ->
            val bytes = ByteArray(65536)
            var size = 0L
            while (true) {
              val count = input.read(bytes)
              if (count < 0) break
              size += count
              check(size <= update.size && !Thread.currentThread().isInterrupted)
              digest.update(bytes, 0, count)
              output.write(bytes, 0, count)
            }
            check(size == update.size && digest.digest().joinToString("") { "%02x".format(it) } == update.digest)
          }
          session.fsync(output)
        }
      }
      return id
    } finally { download.disconnect() }
  } catch (error: Exception) {
    installer.abandonSession(id)
    throw error
  }
}
