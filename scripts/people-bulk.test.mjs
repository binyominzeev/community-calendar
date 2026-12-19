import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

test("bulk actions update only the selected people and matching events", async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const previousCwd = process.cwd();
  const temp = mkdtempSync(path.join(os.tmpdir(), "people-bulk-test-"));
  mkdirSync(path.join(temp, "prisma"));
  const db = new Database(path.join(temp, "prisma", "dev.db"));
  const migrations = path.join(root, "prisma", "migrations");
  for (const migration of readdirSync(migrations).sort()) {
    const file = path.join(migrations, migration, "migration.sql");
    if (migration.endsWith(".toml")) continue;
    db.exec(readFileSync(file, "utf8"));
  }
  db.close();
  process.chdir(temp);

  let prisma;
  try {
    ({ prisma } = await import("../lib/db.ts"));
    const { applyPeopleBulkAction } = await import("../lib/people-bulk.ts");
    const apply = (body) => applyPeopleBulkAction(prisma, body);
    const birthday = await prisma.eventType.create({ data: { name: "Birthday" } });
    const yahrzeit = await prisma.eventType.create({ data: { name: "Yahrzeit", isYahrzeit: true } });
    const tag = await prisma.tag.create({ data: { name: "Gedolim" } });
    const otherTag = await prisma.tag.create({ data: { name: "Other" } });
    const a = await prisma.person.create({ data: { displayName: "A", personTags: { create: [{ tagId: otherTag.id }, { tagId: tag.id }] } } });
    const b = await prisma.person.create({ data: { displayName: "B" } });
    const c = await prisma.person.create({ data: { displayName: "C" } });
    const createEvent = (personId, eventTypeId) => prisma.event.create({
      data: { personId, eventTypeId, hebrewDay: 12, hebrewMonth: 9, remarks: "keep" },
    });
    const eventA = await createEvent(a.id, birthday.id);
    const eventB = await createEvent(b.id, birthday.id);
    const otherEvent = await createEvent(a.id, yahrzeit.id);
    const eventC = await createEvent(c.id, birthday.id);

    const result = await apply({ personIds: [a.id, b.id, a.id], tagId: tag.id, sourceEventTypeId: birthday.id, targetEventTypeId: yahrzeit.id });
    assert.deepEqual(result, { tagsAdded: 1, eventsUpdated: 2 });
    assert.deepEqual((await prisma.personTag.findMany({ where: { personId: a.id }, orderBy: { tagId: "asc" } })).map((entry) => entry.tagId), [tag.id, otherTag.id]);
    assert.equal((await prisma.event.findUniqueOrThrow({ where: { id: eventA.id } })).eventTypeId, yahrzeit.id);
    assert.equal((await prisma.event.findUniqueOrThrow({ where: { id: eventB.id } })).remarks, "keep");
    assert.equal((await prisma.event.findUniqueOrThrow({ where: { id: otherEvent.id } })).eventTypeId, yahrzeit.id);
    assert.equal((await prisma.event.findUniqueOrThrow({ where: { id: eventC.id } })).eventTypeId, birthday.id);
    assert.equal(await prisma.personTag.count({ where: { personId: c.id } }), 0);

    const invalid = await apply({ personIds: [c.id], tagId: tag.id, sourceEventTypeId: birthday.id, targetEventTypeId: 99999 });
    assert.equal(invalid.error, "Event type not found");
    assert.equal(await prisma.personTag.count({ where: { personId: c.id } }), 0);
    assert.ok((await apply({ personIds: [a.id, 99999], tagId: tag.id })).error);
    assert.ok((await apply({ personIds: [a.id], sourceEventTypeId: birthday.id, targetEventTypeId: birthday.id })).error);

    const relation = await prisma.yahrzeitRelationOption.create({ data: { name: "Parent" } });
    await prisma.event.update({ where: { id: eventB.id }, data: { yahrzeitName: "Name", yahrzeitRelationOptionId: relation.id } });
    assert.deepEqual(await apply({ personIds: [b.id], sourceEventTypeId: yahrzeit.id, targetEventTypeId: birthday.id }), { tagsAdded: 0, eventsUpdated: 1 });
    const converted = await prisma.event.findUniqueOrThrow({ where: { id: eventB.id } });
    assert.equal(converted.yahrzeitName, null);
    assert.equal(converted.yahrzeitRelationOptionId, null);
    assert.equal(converted.hebrewDay, 12);

    await prisma.person.createMany({ data: Array.from({ length: 110 }, (_, index) => ({ displayName: `Bulk ${index}` })) });
    const bulkPeople = await prisma.person.findMany({ where: { displayName: { startsWith: "Bulk " } }, select: { id: true } });
    const bulkIds = bulkPeople.map((person) => person.id);
    assert.deepEqual(await apply({ personIds: bulkIds, tagId: tag.id }), { tagsAdded: 110, eventsUpdated: 0 });
    assert.deepEqual(await apply({ personIds: bulkIds, tagId: tag.id }), { tagsAdded: 0, eventsUpdated: 0 });
  } finally {
    await prisma?.$disconnect();
    process.chdir(previousCwd);
    rmSync(temp, { recursive: true, force: true });
  }
});
