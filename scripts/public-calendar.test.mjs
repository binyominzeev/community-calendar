import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { encode } from "next-auth/jwt";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const Database = createRequire(import.meta.resolve("@prisma/adapter-better-sqlite3"))("better-sqlite3");

test("migration links existing tags without publishing them", () => {
  const db = new Database(":memory:");
  try {
    db.exec('CREATE TABLE "Tag" ("id" INTEGER PRIMARY KEY, "name" TEXT UNIQUE NOT NULL); INSERT INTO "Tag" ("id", "name") VALUES (4, \'BJ\'), (5, \'NF\')');
    db.exec(readFileSync(path.join(root, "prisma/migrations/20261220110000_add_public_layers/migration.sql"), "utf8"));
    assert.deepEqual(db.prepare('SELECT "internalKey", "tagId", "publicName" FROM "PublicLayer" ORDER BY "id"').all(), [
      { internalKey: "BJ", tagId: 4, publicName: null },
      { internalKey: "Gedolim", tagId: null, publicName: null },
      { internalKey: "NF", tagId: 5, publicName: null },
    ]);
  } finally {
    db.close();
  }
});

test("public layers expose only configured and selected tags", async () => {
  const temp = mkdtempSync(path.join(os.tmpdir(), "public-calendar-test-"));
  mkdirSync(path.join(temp, "prisma"));
  symlinkSync(path.join(root, ".next"), path.join(temp, ".next"), "dir");
  symlinkSync(path.join(root, "node_modules"), path.join(temp, "node_modules"), "dir");
  const db = new Database(path.join(temp, "prisma", "dev.db"));
  db.pragma("foreign_keys = ON");
  const migrations = path.join(root, "prisma", "migrations");
  for (const migration of readdirSync(migrations).sort()) {
    if (migration.endsWith(".toml")) continue;
    db.exec(readFileSync(path.join(migrations, migration, "migration.sql"), "utf8"));
  }
  const port = await new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
  const secret = "public-calendar-test-secret";
  const server = spawn(process.execPath, [path.join(root, "node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(port)], {
    cwd: temp,
    env: { ...process.env, NODE_ENV: "production", NEXTAUTH_SECRET: secret, NEXTAUTH_URL: `http://127.0.0.1:${port}` },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  server.stdout.on("data", (chunk) => { output += chunk; });
  server.stderr.on("data", (chunk) => { output += chunk; });
  const base = `http://127.0.0.1:${port}`;
  const token = await encode({ token: { sub: "test" }, secret });
  const auth = { cookie: `next-auth.session-token=${token}` };
  const request = (url, init) => fetch(`${base}${url}`, { redirect: "manual", ...init });
  try {
    let ready = false;
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) throw new Error(`Server exited: ${output}`);
      try {
        await request("/public");
        ready = true;
        break;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    assert.ok(ready, `Server did not start: ${output}`);

    const save = (id, publicName, description = "") => request("/api/public-layer-settings", {
      method: "PUT", headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({ id, publicName, description }),
    });
    const getItems = async (layers = "") => {
      const response = await request(`/api/public/calendar?from=2026-01-01&to=2026-01-31${layers}`);
      assert.equal(response.status, 200);
      return (await response.json()).items.filter((item) => item.kind === "event");
    };
    const tagIds = {};
    for (const name of ["BJ", "NF", "Other"]) {
      tagIds[name] = Number(db.prepare('INSERT INTO "Tag" ("name") VALUES (?)').run(name).lastInsertRowid);
    }
    const layerIds = Object.fromEntries(db.prepare('SELECT "internalKey", "id" FROM "PublicLayer"').all().map(({ internalKey, id }) => [internalKey, id]));
    const typeId = Number(db.prepare('INSERT INTO "EventType" ("name") VALUES (?)').run("Birthday").lastInsertRowid);
    for (const [name, tags] of [["Public A", ["BJ"]], ["Shared", ["BJ", "NF"]], ["Public B", ["NF"]], ["Private", ["Other"]]]) {
      const personId = Number(db.prepare('INSERT INTO "Person" ("displayName", "hebrewName", "notes", "updatedAt") VALUES (?, ?, ?, CURRENT_TIMESTAMP)').run(name, "private Hebrew name", "private note").lastInsertRowid);
      for (const tag of tags) db.prepare('INSERT INTO "PersonTag" ("personId", "tagId") VALUES (?, ?)').run(personId, tagIds[tag]);
      db.prepare('INSERT INTO "Event" ("personId", "eventTypeId", "hebrewDay", "hebrewMonth", "civilDate", "eventYear", "remarks", "updatedAt") VALUES (?, ?, 1, 1, ?, 2000, ?, CURRENT_TIMESTAMP)').run(personId, typeId, "2000-01-15T12:00:00.000Z", "visible remark");
    }

    assert.deepEqual((await (await request("/api/public/layers")).json()).layers, []);
    assert.deepEqual(await getItems(`&layer=${layerIds.BJ}`), []);
    assert.equal((await save(layerIds.Gedolim, "Missing")).status, 400);
    assert.equal((await save(layerIds.BJ, "First layer", "Description")).status, 200);
    let layers = (await (await request("/api/public/layers")).json()).layers;
    assert.deepEqual(layers, [{ id: layerIds.BJ, publicName: "First layer", description: "Description" }]);
    let items = await getItems(`&layer=${layerIds.BJ}&layer=${layerIds.NF}`);
    assert.deepEqual(items.map((item) => item.personName).sort(), ["Public A", "Shared"]);
    assert.equal(items[0].remarks, "visible remark");
    assert.ok(!JSON.stringify(items).includes("private note"));
    assert.ok(!JSON.stringify(items).includes("private Hebrew name"));
    assert.equal((await save(layerIds.NF, "Second layer")).status, 200);
    items = await getItems(`&layer=${layerIds.BJ}&layer=${layerIds.NF}`);
    assert.deepEqual(items.map((item) => item.personName).sort(), ["Public A", "Public B", "Shared"]);
    assert.deepEqual(await getItems(), []);

    db.prepare('UPDATE "Tag" SET "name" = ? WHERE "id" = ?').run("Renamed", tagIds.BJ);
    assert.equal((await getItems(`&layer=${layerIds.BJ}`)).length, 2);
    assert.equal((await save(layerIds.BJ, "")).status, 200);
    assert.deepEqual(await getItems(`&layer=${layerIds.BJ}`), []);
    db.prepare('DELETE FROM "Tag" WHERE "id" = ?').run(tagIds.NF);
    layers = (await (await request("/api/public/layers")).json()).layers;
    assert.deepEqual(layers, []);

    assert.equal((await request("/api/public/calendar?from=2026-02-31&to=2026-03-01")).status, 400);
    assert.equal((await request("/api/public/calendar?from=2026-01-01&to=2028-01-01")).status, 400);
    assert.equal((await request("/api/public/calendar?from=2026-01-01&to=2026-01-31&layer=bad")).status, 400);
    assert.equal((await request("/public")).status, 200);
    assert.equal((await request("/api/public-layer-settings")).status, 401);
    assert.equal((await request("/api/people")).status, 401);
    assert.equal((await request("/api/public/layers", { method: "POST" })).status, 401);
  } finally {
    db.close();
    if (server.exitCode === null) {
      server.kill("SIGTERM");
      await new Promise((resolve) => server.once("exit", resolve));
    }
    rmSync(temp, { recursive: true, force: true });
  }
});
