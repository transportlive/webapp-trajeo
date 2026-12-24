const { defineConfig } = require('eslint/config');
const expo = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expo,
  { ignores: ['dist/*', '.expo/*', 'public/*', 'ios/*', 'android/*', 'coverage/*'] },
  { files: ['tools/**'], languageOptions: { globals: { Buffer: 'readonly', process: 'readonly' } } },
]);
