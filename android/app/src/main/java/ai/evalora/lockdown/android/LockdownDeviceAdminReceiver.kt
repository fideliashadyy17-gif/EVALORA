package ai.evalora.lockdown.android

import android.app.admin.DeviceAdminReceiver
import android.content.Context
import android.content.Intent

/**
 * Device-owner component used by school-managed Android tablets to grant
 * complete kiosk mode (Lock Task without a user confirmation prompt, screen
 * capture disabled, no exit from the assessment app).
 *
 * Provisioning is performed once by the school IT admin on a factory-reset
 * tablet (see docs/android-lockdown-guide.md).
 */
class LockdownDeviceAdminReceiver : DeviceAdminReceiver() {
    override fun onEnabled(context: Context, intent: Intent) {
        super.onEnabled(context, intent)
    }

    override fun onDisableRequested(context: Context, intent: Intent): CharSequence =
        context.getString(R.string.device_owner_required)
}
