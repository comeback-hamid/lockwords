import ExpoModulesCore
import WidgetKit

// Which Lockwords widgets are on the phone (openspec widget-added-check). The app asks when it starts and when it
// comes back to the front (src/widgets/installed.ts). iOS lists only this app's own widgets.
public class LockwordsWidgetInfoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LockwordsWidgetInfo")

    // { lock, home }, or nil when iOS gives no answer. Lock screen = rectangular or inline (and circular, which
    // Lockwords does not offer today). Home screen = small or medium; StandBy shows home screen widgets, so it counts.
    AsyncFunction("installed") { (promise: Promise) in
      WidgetCenter.shared.getCurrentConfigurations { result in
        switch result {
        case .success(let infos):
          var lock = false
          var home = false
          for info in infos {
            switch info.family {
            case .accessoryRectangular, .accessoryInline, .accessoryCircular: lock = true
            case .systemSmall, .systemMedium, .systemLarge, .systemExtraLarge: home = true
            default: break
            }
          }
          promise.resolve(["lock": lock, "home": home])
        case .failure:
          promise.resolve(nil)
        }
      }
    }
  }
}
