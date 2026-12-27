# Keep the JavaScript bridge used by the EVALORA examination pages.
-keepclassmembers class ai.evalora.lockdown.android.NativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}
