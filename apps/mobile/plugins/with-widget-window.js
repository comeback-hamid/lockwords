// iOS: the widget hands iOS a few hours of its timeline at a time, not all 7 days.
//
// Why: the app writes 7 days of the widget's timeline (one entry every 30 minutes, about 340 entries; see
// src/widgets/timeline.ts). iOS draws the views of a new timeline ahead of time, every entry and every size. With
// 340 entries that took 5 to 6 seconds on Hamid's iPhone, and the widget showed nothing meanwhile (found
// 2026-12-08). The provider below reads the same stored timeline, but gives iOS only the entry shown now and the
// next `ahead` entries, and asks iOS to come back when they run out. The next window is read from the same store,
// so the words go on taking turns for 7 days without the app (Hamid, 2026-12-03). One reload every 12 hours is far
// inside iOS's daily budget (docs/widget-limits.md, 3).
//
// expo-widgets writes the widget's Swift file on every prebuild (ios/ExpoWidgetsTarget/Lockwords.swift). This
// plugin edits that file after it is written, so it must come BEFORE "expo-widgets" in app.json's plugins (Expo
// runs the file edits of the later plugin first).
const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

const MARK = '// @lockwords widget-window';
const FROM = 'provider: WidgetsTimelineProvider(name: name)';
const TO = 'provider: LockwordsWindowProvider(name: name)';

const PROVIDER = `
${MARK}: see apps/mobile/plugins/with-widget-window.js
struct LockwordsWindowProvider: TimelineProvider {
  // 24 entries = 12 hours of 30-minute slots.
  static let ahead = 24

  private let inner: WidgetsTimelineProvider

  init(name: String) {
    inner = WidgetsTimelineProvider(name: name)
  }

  // The entry shown now (the last one that started) and the next \`ahead\` ones.
  static func window(_ entries: [WidgetsTimelineEntry], now: Date) -> ArraySlice<WidgetsTimelineEntry> {
    guard !entries.isEmpty else { return [] }
    let current = entries.lastIndex(where: { $0.date <= now }) ?? 0
    return entries[current..<min(entries.count, current + ahead + 1)]
  }

  func placeholder(in context: Context) -> WidgetsTimelineEntry {
    inner.placeholder(in: context)
  }

  func getSnapshot(in context: Context, completion: @escaping @Sendable (WidgetsTimelineEntry) -> Void) {
    let fallback = inner.placeholder(in: context)
    inner.getTimeline(in: context) { timeline in
      completion(Self.window(timeline.entries, now: Date()).first ?? fallback)
    }
  }

  func getTimeline(in context: Context, completion: @escaping @Sendable (Timeline<WidgetsTimelineEntry>) -> Void) {
    inner.getTimeline(in: context) { timeline in
      let all = timeline.entries
      let window = Self.window(all, now: Date())
      // More entries are stored after this window: come back when its last entry shows. Else the app writes the
      // next timeline when it is opened.
      if let last = window.last, window.endIndex < all.endIndex {
        completion(Timeline(entries: Array(window), policy: .after(last.date)))
      } else {
        completion(Timeline(entries: Array(window), policy: .never))
      }
    }
  }
}
`;

function useWindow(source) {
  if (source.includes(MARK)) return source;
  if (!source.includes(FROM)) throw new Error('with-widget-window: the generated widget file has no WidgetsTimelineProvider to replace');
  return `${source.replace(FROM, TO).trimEnd()}\n${PROVIDER}`;
}

module.exports = function withWidgetWindow(config) {
  return withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const file = path.join(cfg.modRequest.platformProjectRoot, 'ExpoWidgetsTarget', 'Lockwords.swift');
      if (!fs.existsSync(file)) throw new Error(`with-widget-window: ${file} is missing; list this plugin before "expo-widgets" in app.json`);
      fs.writeFileSync(file, useWindow(fs.readFileSync(file, 'utf8')));
      return cfg;
    },
  ]);
};
module.exports.useWindow = useWindow;
