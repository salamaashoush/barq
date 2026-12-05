import { expect, test } from "bun:test";

test("an app's bun test runs on the exported preload and the projects entry", () => {
  const run = Bun.spawnSync(["bun", "test", "--timeout", "60000", "./projects.check.tsx"], {
    cwd: `${import.meta.dir}/fixtures/preload-app`,
    env: { ...process.env, NODE_ENV: "test" },
  });
  const output = run.stdout.toString() + run.stderr.toString();
  expect(output).toContain("2 pass");
  expect(run.exitCode).toBe(0);
});
