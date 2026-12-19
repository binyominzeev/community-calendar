import type { PrismaClient } from "@/app/generated/prisma/client";

function isId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export async function applyPeopleBulkAction(prisma: PrismaClient, body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Invalid request" };
  }

  const { personIds, tagId, sourceEventTypeId, targetEventTypeId } = body as Record<string, unknown>;
  if (!Array.isArray(personIds) || personIds.length === 0 || !personIds.every(isId)) {
    return { error: "Select at least one valid person" };
  }
  const ids: number[] = [...new Set(personIds)];
  const hasTag = tagId !== undefined;
  const hasEventType = sourceEventTypeId !== undefined || targetEventTypeId !== undefined;
  if (
    (!hasTag && !hasEventType) ||
    (hasTag && !isId(tagId)) ||
    (hasEventType && (!isId(sourceEventTypeId) || !isId(targetEventTypeId) || sourceEventTypeId === targetEventTypeId))
  ) {
    return { error: "Choose a valid tag or two different event types" };
  }
  const selectedTagId = isId(tagId) ? tagId : undefined;
  const sourceId = isId(sourceEventTypeId) ? sourceEventTypeId : undefined;
  const targetId = isId(targetEventTypeId) ? targetEventTypeId : undefined;

  return prisma.$transaction(async (tx) => {
    const peopleCount = await tx.person.count({ where: { id: { in: ids } } });
    if (peopleCount !== ids.length) return { error: "One or more selected people no longer exist" };
    if (selectedTagId && !(await tx.tag.findUnique({ where: { id: selectedTagId } }))) {
      return { error: "Tag not found" };
    }

    let targetIsYahrzeit = false;
    if (sourceId && targetId) {
      const types = await tx.eventType.findMany({
        where: { id: { in: [sourceId, targetId] } },
      });
      if (types.length !== 2) return { error: "Event type not found" };
      targetIsYahrzeit = types.some((type) => type.id === targetId && type.isYahrzeit);
    }

    let tagsAdded = 0;
    if (selectedTagId) {
      for (const personId of ids) {
        const existing = await tx.personTag.findUnique({
          where: { personId_tagId: { personId, tagId: selectedTagId } },
        });
        if (!existing) {
          await tx.personTag.create({ data: { personId, tagId: selectedTagId } });
          tagsAdded++;
        }
      }
    }

    const eventsUpdated = sourceId && targetId
      ? (await tx.event.updateMany({
          where: { personId: { in: ids }, eventTypeId: sourceId },
          data: {
            eventTypeId: targetId,
            ...(!targetIsYahrzeit && { yahrzeitName: null, yahrzeitRelationOptionId: null }),
          },
        })).count
      : 0;
    return { tagsAdded, eventsUpdated };
  });
}
