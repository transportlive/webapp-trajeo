const { defineConfig } = require('eslint/config');
const expo = require('eslint-config-expo/flat');

/** What each folder may not know about: imports go from the screens down to the models, never back. */
const layers = {
  models: ['api', 'app', 'features', 'live', 'map', 'theme', 'ui'],
  lib: ['api', 'app', 'features', 'live', 'map', 'theme', 'ui'],
  theme: ['api', 'app', 'features', 'live', 'map', 'ui'],
  api: ['app', 'features', 'live', 'map', 'theme', 'ui'],
  ui: ['app', 'features', 'live', 'map'],
  // These two share the vehicles: one moves them, the other draws them.
  map: ['app', 'api', 'features', 'ui'],
  live: ['app', 'api', 'features', 'ui'],
  features: ['app'],
};

module.exports = defineConfig([
  expo,
  { ignores: ['dist/*', '.expo/*', 'public/*', 'ios/*', 'android/*', 'coverage/*'] },
  { files: ['src/**', 'tests/**', 'tools/**', 'e2e/**'], rules: { 'max-lines': ['error', { max: 500, skipBlankLines: false, skipComments: false }] } },
  { files: ['tools/**'], languageOptions: { globals: { Buffer: 'readonly', process: 'readonly' } } },
  {
    files: ['src/**/*.{ts,tsx}', 'tests/**/*.{ts,tsx}', 'tools/**/*.ts'],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': ['error', { considerDefaultExhaustiveForUnions: true }],
    },
  },
  ...Object.entries(layers).map(([folder, above]) => ({
    files: [`src/${folder}/**/*.{ts,tsx}`],
    rules: {
      'no-restricted-imports': ['error', { patterns: above.map((name) => ({ regex: `^(@|\\.\\.)/${name}(/|$)`, message: `src/${folder} must not depend on src/${name}.` })) }],
    },
  })),
]);
