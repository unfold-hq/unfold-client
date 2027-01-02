package expo.modules.orcaplaystorepresence

import android.app.Activity
import android.app.ActivityManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability
import java.util.concurrent.Executors

private const val HOUR = 3600000L

class UpdateConfirmation : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.getIntExtra(PackageInstaller.EXTRA_STATUS, -1) != PackageInstaller.STATUS_PENDING_USER_ACTION) return
    @Suppress("DEPRECATION")
    val approval = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT) ?: return
    val notifications = context.getSystemService(android.app.NotificationManager::class.java)
    if (!notifications.areNotificationsEnabled()) return
    val channel = "unfold-install"
    val name = context.applicationInfo.loadLabel(context.packageManager)
    if (Build.VERSION.SDK_INT >= 26) {
      notifications.createNotificationChannel(android.app.NotificationChannel(channel, name, android.app.NotificationManager.IMPORTANCE_DEFAULT))
    }
    val tap = PendingIntent.getActivity(context, 0, approval.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    notifications.notify(241, androidx.core.app.NotificationCompat.Builder(context, channel)
      .setSmallIcon(android.R.drawable.stat_sys_download_done).setContentTitle(name)
      .setContentText(context.getString(R.string.unfold_install_ready))
      .setContentIntent(tap).setAutoCancel(true).build())
  }
}

class IdleUpdates(private val context: Context, private val play: Boolean) {
  private val handler = Handler(Looper.getMainLooper())
  private val worker = Executors.newSingleThreadExecutor()
  private val manager by lazy { AppUpdateManagerFactory.create(context) }
  private val installer by lazy { context.packageManager.packageInstaller }
  private var foreground: Activity? = null
  private var closed = false
  private var next = 0L
  private var staged: Int? = null
  private var preparing = false
  private val tick = Runnable { check() }
  private val activate = Runnable { finishIfIdle() }

  fun resume(activity: Activity) {
    foreground = activity
    handler.removeCallbacks(activate)
    check()
  }

  fun pause() {
    foreground = null
    handler.removeCallbacks(tick)
    schedule()
  }

  fun close() {
    closed = true
    foreground = null
    handler.removeCallbacksAndMessages(null)
    staged?.let { runCatching { installer.abandonSession(it) } }
    staged = null
    worker.shutdownNow()
  }

  private fun check() {
    val activity = foreground ?: return
    val now = android.os.SystemClock.elapsedRealtime()
    if (now >= next && !preparing) {
      next = now + HOUR
      if (play) {
        manager.appUpdateInfo.addOnSuccessListener { info ->
          if (foreground === activity && !activity.isFinishing &&
            info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE &&
            info.installStatus() != InstallStatus.DOWNLOADED &&
            info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)) {
            runCatching { manager.startUpdateFlowForResult(info, activity,
              AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE).build(), 4751) }
          }
        }
      } else if (staged == null) {
        preparing = true
        worker.execute {
          val session = runCatching { prepareApk(context) }.onFailure {
            Log.w("Unfold", "Update deferred: " + it.javaClass.simpleName)
          }.getOrNull()
          handler.post {
            preparing = false
            if (session != null) {
              if (closed) runCatching { installer.abandonSession(session) }
              else {
                staged?.let { runCatching { installer.abandonSession(it) } }
                staged = session
                if (foreground == null) schedule()
              }
            }
          }
        }
      }
    }
    handler.removeCallbacks(tick)
    handler.postDelayed(tick, maxOf(60000L, next - now))
  }

  private fun schedule() {
    handler.removeCallbacks(activate)
    handler.postDelayed(activate, 120000L)
  }

  private fun idle(): Boolean {
    val info = ActivityManager.RunningAppProcessInfo()
    ActivityManager.getMyMemoryState(info)
    return !closed && foreground == null && info.importance > ActivityManager.RunningAppProcessInfo.IMPORTANCE_VISIBLE
  }

  private fun finishIfIdle() {
    if (!idle()) return
    if (play) {
      manager.appUpdateInfo.addOnSuccessListener {
        if (idle() && it.installStatus() == InstallStatus.DOWNLOADED) manager.completeUpdate()
        else if (idle() && it.installStatus() == InstallStatus.DOWNLOADING) schedule()
      }
      return
    }
    val session = staged ?: return
    val result = PendingIntent.getBroadcast(context, session, Intent(context, UpdateConfirmation::class.java),
      PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0))
    runCatching {
      installer.openSession(session).use { it.commit(result.intentSender) }
    }.onFailure { runCatching { installer.abandonSession(session) } }
    staged = null
  }
}
