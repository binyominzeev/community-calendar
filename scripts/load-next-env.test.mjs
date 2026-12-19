import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const currentFile = fileURLToPath(import.meta.url);
const loader = join(dirname(currentFile), "load-next-env.mjs");

if (process.argv[2] === "dev" || process.argv[2] === "start") {
  process.stdout.write(process.env.PORT ?? "unset");
} else {
  function runLoader(mode, files, port) {
    const directory = mkdtempSync(join(tmpdir(), "calendar-port-test-"));
    try {
      for (const [name, content] of Object.entries(files)) {
        writeFileSync(join(directory, name), content);
      }
      const env = { ...process.env };
      delete env.PORT;
      delete env.NODE_ENV;
      delete env.__NEXT_PROCESSED_ENV;
      if (port !== undefined) env.PORT = port;
      return execFileSync(process.execPath, ["--import", loader, currentFile, mode], {
        cwd: directory,
        env,
        encoding: "utf8",
      });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }

  test("loads the port from local or default environment files", () => {
    assert.equal(runLoader("dev", { ".env": "PORT=4100\n" }), "4100");
    assert.equal(runLoader("start", { ".env.local": "PORT=4200\n" }), "4200");
    assert.equal(runLoader("start", {}), "unset");
  });

  test("honors mode-specific files and shell environment precedence", () => {
    const files = {
      ".env.development": "PORT=4300\n",
      ".env.production": "PORT=4400\n",
    };
    assert.equal(runLoader("dev", files), "4300");
    assert.equal(runLoader("start", files), "4400");
    assert.equal(runLoader("dev", files, "4500"), "4500");
  });
}
