import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests", timeout: 20000,
  use: { baseURL: "http://127.0.0.1:3002", launchOptions: { executablePath: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" } },
  webServer: {command:"node ../plugin/tree-of-intelligence/dist/server.cjs --http",url:"http://127.0.0.1:3002",env:{PORT:"3002"},reuseExistingServer:false},
});
