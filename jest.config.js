/** @type {import('jest').Config} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "jsdom",
  setupFiles: ["<rootDir>/test/setupJest.js"],
  roots: ["<rootDir>/test"],
  testMatch: ["**/*.test.{ts,tsx}"],
  moduleNameMapper: {
    "\\.(scss|css|resx)$": "<rootDir>/test/__mocks__/styleMock.js",
    "^@microsoft/sp-http$": "<rootDir>/test/__mocks__/spHttpMock.js",
    "^firebase/app$": "<rootDir>/test/__mocks__/firebaseAppMock.js",
    "^firebase/database$": "<rootDir>/test/__mocks__/firebaseDatabaseMock.js",
    "^@webparts/(.*)$": "<rootDir>/test/__mocks__/styleMock.js",
    "^@config/EnvConfig$": "<rootDir>/test/__mocks__/envConfig.ts",
    "config/EnvConfig$": "<rootDir>/test/__mocks__/envConfig.ts",
    "^@core/config/AppConfig$": "<rootDir>/test/__mocks__/appConfig.ts",
    "^@core/repositories/ListRepository$": "<rootDir>/test/__mocks__/core/repositories/ListRepository.ts",
    "^@core/(.*)$": "<rootDir>/src/core/$1",
    "^@core$": "<rootDir>/src/core/index",
    "^@features/(.*)$": "<rootDir>/src/features/$1",
    "^@features$": "<rootDir>/src/features/index",
  },
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: "test/tsconfig.json",
        diagnostics: {
          ignoreDiagnostics: [2305, 2307],
          exclude: ["**/src/**"],
        },
      },
    ],
  },
};
