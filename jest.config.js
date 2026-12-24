module.exports = {
  preset: 'jest-expo',
  setupFiles: ['./tests/setup.ts'],
  moduleNameMapper: {
    // The package only offers .mjs to React Native; Jest needs its CommonJS build.
    '^lucide-react-native/icons/(.*)$': '<rootDir>/node_modules/lucide-react-native/dist/cjs/icons/$1.js',
    '^@/assets/(.*)$': '<rootDir>/assets/$1', '^@/(.*)$': '<rootDir>/src/$1' },
  testMatch: ['<rootDir>/tests/**/*.test.ts?(x)'],
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm|((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@shopify/flash-list|@maplibre/.*|react-native-svg|standard-navigation)))',
    '/node_modules/react-native-reanimated/plugin/',
  ],
};
