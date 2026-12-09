import tsParser from '@typescript-eslint/parser';

export default [{
  files: ['src/**/*.{ts,tsx}'],
  languageOptions: { parser: tsParser, parserOptions: { ecmaFeatures: { jsx: true } } },
  rules: {
    'no-debugger': 'error',
    'no-duplicate-case': 'error',
    'no-dupe-keys': 'error',
    'no-unreachable': 'error',
    'no-self-assign': 'error',
    'no-unsafe-finally': 'error',
    'use-isnan': 'error',
    'valid-typeof': 'error',
  },
}];
