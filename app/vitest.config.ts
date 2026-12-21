import { defineConfig } from "vitest/config";

// Fixed time zone, so the clock-change tests give the same result on any
// machine. Amsterdam has daylight saving time; UTC would hide those bugs.
process.env.TZ = "Europe/Amsterdam";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
