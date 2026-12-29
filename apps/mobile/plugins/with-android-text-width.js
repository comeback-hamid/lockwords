// Android 15 and newer: a text is drawn with the same width rule it was measured with.
//
// Why: React Native measures a text by how far the pen moves ("advances") and gives the text view exactly that width.
// Since Android 15 a text view breaks its lines by the ink of the letters ("use bounds for width"). Where the ink goes
// a little past the pen (Hindi, Bengali and Punjabi letters under their joined top line, our slanted hand font), the
// box is a few pixels too narrow, so the last word went to a second line that nobody sees: "नमस्ते, मैं Kai हूँ" lost
// "हूँ", "¡Día 1 completado!" lost "completado!" (2026-12-29). The same text was sometimes whole: it depends on what
// Android has in its letter cache. This turns the new rule off for every text view of the app, so both sides use the
// pen, as on Android 14 and older. Text boxes (EditText) have their own style and are not changed.
const { withAndroidStyles } = require('expo/config-plugins');

const STYLE = 'LockwordsText';
// A setting of Android 15 (API 35). Older phones do not know it and skip it; they never had the new rule.
const TEXT_STYLE = {
  $: { name: STYLE, parent: 'Widget.AppCompat.TextView' },
  item: [{ $: { name: 'android:useBoundsForWidth' }, _: 'false' }],
};

// `styles` is styles.xml as an object (xml2js), the way Expo hands it to a plugin.
function sameWidthRule(styles) {
  const others = (styles.resources.style ?? []).filter((s) => s.$.name !== STYLE);
  const theme = others.find((s) => s.$.name === 'AppTheme');
  if (!theme) throw new Error('with-android-text-width: styles.xml has no AppTheme');
  const items = (theme.item ?? []).filter((i) => i.$.name !== 'android:textViewStyle');
  const newTheme = { ...theme, item: [...items, { $: { name: 'android:textViewStyle' }, _: `@style/${STYLE}` }] };
  return { ...styles, resources: { ...styles.resources, style: [...others.map((s) => (s === theme ? newTheme : s)), TEXT_STYLE] } };
}

module.exports = function withAndroidTextWidth(config) {
  return withAndroidStyles(config, (cfg) => {
    cfg.modResults = sameWidthRule(cfg.modResults);
    return cfg;
  });
};
module.exports.sameWidthRule = sameWidthRule;
