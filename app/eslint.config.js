import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**', 'src/assets/packs/**', 'src/assets/proceduralSprites.js', 'tests/*.mjs'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.ts', 'tests/unit/**/*.ts', 'tests/ui/**/*.ts'],
    rules: {
      'no-alert': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[object.name='window'][property.name='MPG']",
          message: 'Do not use window.MPG globals or monkey-patching. Use ES module imports instead.',
        },
        {
          selector: "MemberExpression[object.name='globalThis'][property.name='MPG']",
          message: 'Do not use globalThis.MPG globals or monkey-patching. Use ES module imports instead.',
        },
      ],
      'no-restricted-globals': ['error', 'alert', 'confirm', 'prompt'],
    },
  },
  {
    files: ['src/core/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-imports': [
        'error',
        {
          patterns: ['phaser', 'phaser/*', '../ui/*', '../game/*', '../assets/*'],
        },
      ],
    },
  }
);
