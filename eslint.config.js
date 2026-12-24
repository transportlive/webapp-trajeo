const { defineConfig } = require('eslint/config');
const expo = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expo,
  { ignores: ['dist/*', '.expo/*', 'public/*', 'ios/*', 'android/*', 'coverage/*'] },
  { files: ['src/**', 'tests/**', 'tools/**', 'e2e/**'], rules: { 'max-lines': ['error', { max: 500, skipBlankLines: false, skipComments: false }] } },
  { files: ['tools/**'], languageOptions: { globals: { Buffer: 'readonly', process: 'readonly' } } },
]);
