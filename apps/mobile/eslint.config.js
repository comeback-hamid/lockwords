// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// The app's own texts live in src/i18n/en.json (see CLAUDE.md, "How to add a text").
// These rules fail on a text typed straight into a screen.
const TEXT_PROPS = 'accessibilityLabel|accessibilityHint|placeholder|label|title|message|deleteLabel';
const HAS_LETTERS = '/[A-Za-z]{2}/';
// A typed text: 'Hello' or `Hello ${name}` (a template with no letters, like `${n}/${total}`, is fine here).
const TYPED = `:matches(Literal[value=${HAS_LETTERS}], TemplateLiteral:has(TemplateElement[value.raw=${HAS_LETTERS}]))`;
const SPOKEN = 'A text the learner sees or hears must come from t() (src/i18n/en.json).';
const SEEN = 'A text the learner sees must come from t() (src/i18n/en.json).';
const noTypedText = {
  files: ['src/**/*.tsx'],
  ignores: [
    // Web-only parts: not built in V2 yet (iOS only).
    'src/**/*.web.tsx',
    'src/platform/**',
    // V1 screens that V2 removes or builds again. Their streams write the new ones with t().
    'src/app/intro/trial.tsx', // V1 trial and paywall: kept in the repo, not in any flow (docs/v2/README.md)
    'src/app/intro/paywall.tsx',
    'src/components/placeholder-screen.tsx',
    // The widget runs in its own small runtime and cannot import the app's code.
    'src/widgets/**',
  ],
  rules: {
    // Text between tags: <Text>Hello</Text> and <Text>{'Hello'}</Text>.
    'react/jsx-no-literals': ['error', { noStrings: true, ignoreProps: true, allowedStrings: ['Lockwords', '≈', '9:41', '👍'] }],
    'no-restricted-syntax': [
      'error',
      { selector: `JSXAttribute[name.name=/^(${TEXT_PROPS})$/] > Literal[value=${HAS_LETTERS}]`, message: SPOKEN },
      { selector: `JSXAttribute[name.name=/^(${TEXT_PROPS})$/] > JSXExpressionContainer > ${TYPED}`, message: SPOKEN },
      { selector: `JSXAttribute[name.name=/^(${TEXT_PROPS})$/] > JSXExpressionContainer > ConditionalExpression > ${TYPED}`, message: SPOKEN },
      { selector: `JSXAttribute[name.name=/^(${TEXT_PROPS})$/] > JSXExpressionContainer > ConditionalExpression > ConditionalExpression > ${TYPED}`, message: SPOKEN },
      // The same props given as an object: button={{ label: 'Continue' }}.
      { selector: `Property[key.name=/^(${TEXT_PROPS}|description)$/] > ${TYPED}`, message: SEEN },
      { selector: `Property[key.name=/^(${TEXT_PROPS}|description)$/] > ConditionalExpression > ${TYPED}`, message: SEEN },
      // {done ? 'Done' : 'Next'} between tags.
      { selector: `JSXElement > JSXExpressionContainer > ConditionalExpression > ${TYPED}`, message: SEEN },
      { selector: `JSXElement > JSXExpressionContainer > ConditionalExpression > ConditionalExpression > ${TYPED}`, message: SEEN },
    ],
  },
};

// Every screen takes Text from '@/components/app-text': it right-aligns Persian, Arabic and Urdu and picks the font
// of the text's script. React Native's own Text does neither.
const appText = {
  files: ['src/**/*.tsx'],
  ignores: ['src/components/app-text.tsx', 'src/components/lang-text.tsx', 'src/**/*.web.tsx', 'src/platform/**', 'src/widgets/**'],
  rules: {
    'no-restricted-imports': ['error', { paths: [{ name: 'react-native', importNames: ['Text'], message: "Import Text from '@/components/app-text' (right-aligned text and fonts for every language)." }] }],
  },
};

module.exports = defineConfig([expoConfig, { ignores: ['dist/*', 'ios/*', 'android/*', '.expo/*'] }, noTypedText, appText]);
