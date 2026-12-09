import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: [
      'dist/**/*',
      'dev-dist/**/*',
      'coverage/**/*',
      'playwright-report/**/*',
      'test-results/**/*',
      'node_modules/**/*',
      '.data/**/*',
      '.playwright-cli/**/*',
    ],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
