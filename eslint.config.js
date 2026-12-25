import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/', 'public/', 'assets-raw/'] },
  js.configs.recommended,
  {
    languageOptions: { globals: globals.browser },
    rules: {
      curly: ['error', 'multi-line'],
      eqeqeq: 'error',
      'no-nested-ternary': 'error',
      'no-var': 'error',
      'prefer-const': 'error',
    },
  },
  {
    files: ['*.config.js', 'tools/devServer.js'],
    languageOptions: { globals: globals.node },
  },
];
