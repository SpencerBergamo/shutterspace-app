// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const eslintPluginPrettierRecommended = require('eslint-plugin-prettier/recommended');

module.exports = defineConfig([
  expoConfig,
  eslintPluginPrettierRecommended,
  {
    // `expoConfig` above already applies Expo's rules; a string `extends: ["expo"]`
    // (legacy eslintrc syntax) crashes flat config with `Plugin "" not found`.
    ignores: ['dist/*'],
  },
]);
