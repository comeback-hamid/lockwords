// The config plugin that makes iOS draw a small part of the widget's timeline at a time
// (plugins/with-widget-window.js). The timeline holds 7 days (about 340 entries); iOS draws every entry of a new
// timeline ahead, so the widget took 5 to 6 seconds to show (batch 0, 2026-12-08). The plugin edits the widget's
// generated Swift file; this checks the text it writes.
const { useWindow } = require('../plugins/with-widget-window') as { useWindow: (source: string) => string };

const GENERATED = `import WidgetKit
import SwiftUI
internal import ExpoWidgets

struct Lockwords: Widget {
  let name: String = "Lockwords"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: name, provider: WidgetsTimelineProvider(name: name)) { entry in
      WidgetsEntryView(entry: entry)
    }
    .configurationDisplayName("Lockwords")
  }
}`;

describe('with-widget-window', () => {
  const out = useWindow(GENERATED);

  it('the widget gets its timeline through the window provider', () => {
    expect(out).toContain('StaticConfiguration(kind: name, provider: LockwordsWindowProvider(name: name))');
    expect(out).not.toContain('provider: WidgetsTimelineProvider(name: name)');
    expect(out).toContain('struct LockwordsWindowProvider: TimelineProvider');
  });

  it('hands iOS a few hours at a time and asks again when they run out', () => {
    expect(out).toMatch(/static let ahead = \d+/);
    expect(out).toContain('.after(');
  });

  it('runs once: a second run changes nothing', () => {
    expect(useWindow(out)).toBe(out);
  });

  it('fails loudly when expo-widgets writes a different file', () => {
    expect(() => useWindow('struct Lockwords: Widget {}')).toThrow(/with-widget-window/);
  });
});
