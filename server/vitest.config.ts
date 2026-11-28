import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    env: {
      NODE_ENV: "test",
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgresql://nla:nla_dev_pwd@localhost:5432/nla_test?schema=public",
      JWT_SECRET: "test-secret-0123456789abcdef0123",
      DATA_DIR: "./data-test",
    },
    globalSetup: ["./test/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 60000,
    hookTimeout: 120000,
  },
});
