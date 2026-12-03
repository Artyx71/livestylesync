import assert from "node:assert/strict";
import { fork, spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(import.meta.url);
const demo = fileURLToPath(new URL("../", import.meta.url));

if (process.argv[2] === "--serve") {
  const { createServer } = await import("vite");
  const server = await createServer({
    root: demo,
    server: { host: "127.0.0.1", port: 0, strictPort: true },
  });
  await server.listen();
  process.send(server.resolvedUrls.local[0]);
  process.once("disconnect", () => void server.close());
} else {
  const output = join(demo, "test-results", "compare-matrix");
  const spec = resolve(process.argv[2] || join(demo, "test-results/compare-capture/live-style-sync.spec.ts"));
  const original = await readFile(spec);
  const cli = fileURLToPath(import.meta.resolve("@playwright/test/cli"));
  const config = process.env.LSS_PLAYWRIGHT_CONFIG || "playwright.config.ts";
  await mkdir(output, { recursive: true });

  const matrix = {
    bug: [[390, 16, 24], [1280, 24, 24]],
    fixed: [[390, 16, 16], [1280, 24, 24]],
    almost: [[390, 16, 16], [1280, 24, 16]],
  };

  function collectSpecs(suites) {
    return suites.flatMap((suite) => [...(suite.specs || []), ...collectSpecs(suite.suites || [])]);
  }

  function serverURL(server) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Vite did not start within 30 seconds")), 30_000);
      timer.unref();
      server.once("message", (url) => {
        clearTimeout(timer);
        resolve(url);
      });
      server.once("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
      server.once("exit", (code) => {
        clearTimeout(timer);
        reject(new Error(`Vite stopped before startup: ${code}`));
      });
    });
  }

  const errors = [];
  for (const [variant, checks] of Object.entries(matrix)) {
    const server = fork(script, ["--serve"], {
      cwd: demo,
      env: { ...process.env, VITE_LSS_DEMO_VARIANT: variant, VITE_LSS_DEMO_OVERLAY: "0" },
    });
    try {
      const baseURL = await serverURL(server);
      const run = spawnSync(process.execPath, [
        cli, "test", "--config", config, "--reporter=json", "--retries=0",
        "--project=chromium", "--output", join(output, variant), basename(spec),
      ], {
        cwd: demo,
        env: { ...process.env, LSS_BASE_URL: baseURL, LSS_TEST_DIR: dirname(spec) },
        encoding: "utf8",
        maxBuffer: 8 * 1024 * 1024,
        timeout: 90_000,
      });
      await writeFile(join(output, `${variant}.json`), run.stdout || "");
      if (run.stderr) await writeFile(join(output, `${variant}.log`), run.stderr);
      if (run.error) throw run.error;
      const report = JSON.parse(run.stdout);
      assert.deepEqual(report.errors, [], "Playwright reported a runner error");
      const specs = collectSpecs(report.suites);
      assert.equal(specs.length, checks.length, "Expected exactly two checks in the exported spec");
      assert.equal(run.status, variant === "fixed" ? 0 : 1, "Unexpected Playwright exit status");

      const summary = checks.map(([width, expected, actual], index) => {
        const title = `${index === 0 ? "цель" : "контроль"} ${width} px`;
        const match = specs.find((spec) => spec.title === title);
        assert.equal(match?.tests.length, 1, `Missing or duplicated result for "${title}"`);
        const [test] = match.tests;
        assert.equal(test.results.length, 1, "The check must not be retried");
        const [result] = test.results;
        const passed = actual === expected;
        assert.equal(result.status, passed ? "passed" : "failed", title);
        if (passed) {
          const stdout = result.stdout.map((item) => item.text ?? "").join("");
          assert.ok(stdout.includes(`${title} — зазор ${actual} CSS px`), `Wrong browser measurement for "${title}"`);
        } else {
          const message = result.error?.message ?? "";
          assert.ok(message.includes(`Ожидалось ${expected} ±1 CSS px, получено ${actual} CSS px`),
            `"${title}" failed for the wrong reason: ${message}`);
        }
        return `${width} px: ${passed ? "PASS" : "expected FAIL"} (${actual}, expected ${expected})`;
      });
      console.log(`${variant}: ${summary.join(" | ")}`);
    } catch (error) {
      errors.push(variant);
      console.error(`${variant}: ${error.message}`);
    } finally {
      server.kill();
    }
  }
  assert.deepEqual(await readFile(spec), original, "The exported spec changed during the matrix");
  assert.deepEqual(errors, [], "The exported Playwright spec did not match the three-variant matrix");
}
