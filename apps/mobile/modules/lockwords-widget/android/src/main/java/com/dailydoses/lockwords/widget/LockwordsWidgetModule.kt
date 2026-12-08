package com.dailydoses.lockwords.widget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.media.AudioManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// What the app can do with the widget. The app calls `setEntries` when it starts, when it comes back to the front
// and after a review round (src/widgets/sync.android.ts).
class LockwordsWidgetModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LockwordsWidget")

    // The plan as a JSON list of entries (see Entry). The widget keeps it and draws itself again.
    Function("setEntries") { json: String ->
      val context = appContext.reactContext ?: return@Function
      WidgetStore.save(context, json)
      HardWordsWidget.refreshAll(context)
    }

    // What the widget shows right now, as JSON ({ word, meaning, look, url, kind }). For checks: a test cannot read a
    // widget on the home screen.
    Function("shown") {
      val context = appContext.reactContext ?: return@Function null
      val e = WidgetPlan.current(WidgetPlan.parse(WidgetStore.load(context)), System.currentTimeMillis())
      org.json.JSONObject().put("kind", e.kind).put("word", e.word).put("meaning", e.meaning).put("look", e.look).put("url", e.url).toString()
    }

    // Is the phone on silent or vibrate? The app's short sounds stay quiet then (round 5, part B; src/feel/silent.ts).
    // iOS does this with its audio mode; Android has none, so the app asks here before each sound.
    Function("ringerSilent") {
      val context = appContext.reactContext ?: return@Function false
      val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return@Function false
      audio.ringerMode != AudioManager.RINGER_MODE_NORMAL
    }

    // V3 (Figma W2a Android): "Set up home screen widget" asks Android to add the widget. Android shows its own
    // "Add to home screen" box. False = this home screen cannot do that (the guide page then says to watch the video).
    Function("pin") {
      val context = appContext.reactContext ?: return@Function false
      val manager = AppWidgetManager.getInstance(context)
      if (!manager.isRequestPinAppWidgetSupported) return@Function false
      manager.requestPinAppWidget(ComponentName(context, HardWordsWidget::class.java), null, null)
    }

    // How many Lockwords widgets are on the home screen.
    Function("count") {
      val context = appContext.reactContext ?: return@Function 0
      HardWordsWidget.ids(context).size
    }
  }
}
