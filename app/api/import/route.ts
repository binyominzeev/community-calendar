import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseHebrewDateString, parseGregorianDateString, gregorianToHebrew } from "@/lib/hebcal";
import { parseImportOccasion } from "@/lib/import-utils";
import { triggerSyncAll } from "@/lib/google-sync";

interface ImportRow {
  displayName: string;
  occasion?: string;
  yahrzeitName?: string;
  hebrewName?: string;
  notes?: string;
  tags?: string; // comma-separated tag names
  eventType?: string;
  civilDate?: string; // "2000-01-15" (YYYY-MM-DD)
  hebrewDate?: string; // e.g. "7 Tishrei"
  remarks?: string;
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const rows: ImportRow[] = body.rows;

  if (!Array.isArray(rows) || rows.length === 0) {
    return NextResponse.json({ error: "rows array is required" }, { status: 400 });
  }

  const results: { row: number; status: string; message?: string }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row.displayName?.trim()) {
      results.push({ row: i, status: "error", message: "displayName is required" });
      continue;
    }

    const occasion = row.occasion?.trim() ? parseImportOccasion(row.occasion) : null;
    if (row.occasion?.trim() && !occasion) {
      results.push({
        row: i,
        status: "error",
        message: `Unsupported occasion: ${row.occasion}`,
      });
      continue;
    }

    try {
      // Find or create person
      let person = await prisma.person.findFirst({
        where: { displayName: { equals: row.displayName.trim() } },
      });

      if (!person) {
        person = await prisma.person.create({
          data: {
            displayName: row.displayName.trim(),
            hebrewName: row.hebrewName?.trim() || null,
            notes: row.notes?.trim() || null,
          },
        });
      } else if (row.hebrewName?.trim() || row.notes?.trim()) {
        person = await prisma.person.update({
          where: { id: person.id },
          data: {
            hebrewName: row.hebrewName?.trim() || person.hebrewName,
            notes: row.notes?.trim() || person.notes,
          },
        });
      }

      // Handle tags
      if (row.tags?.trim()) {
        const tagNames = row.tags.split(",").map((t) => t.trim()).filter(Boolean);
        for (const tagName of tagNames) {
          let tag = await prisma.tag.findUnique({ where: { name: tagName } });
          if (!tag) {
            tag = await prisma.tag.create({ data: { name: tagName } });
          }
          const existing = await prisma.personTag.findUnique({
            where: { personId_tagId: { personId: person.id, tagId: tag.id } },
          });
          if (!existing) {
            await prisma.personTag.create({
              data: { personId: person.id, tagId: tag.id },
            });
          }
        }
      }

      // Handle event
      if (row.eventType?.trim() || occasion) {
        // Parse dates: prioritize civilDate, fallback to hebrewDate
        let parsed: { day: number; month: number } | null = null;
        let civilDate: Date | null = null;
        let eventYear: number | null = null;

        if (row.civilDate?.trim()) {
          const gregorian = parseGregorianDateString(row.civilDate);
          if (gregorian) {
            civilDate = new Date(gregorian.year, gregorian.month - 1, gregorian.day);
            eventYear = gregorian.year;
            const hebrew = gregorianToHebrew(civilDate);
            parsed = { day: hebrew.day, month: hebrew.month };
          } else {
            results.push({
              row: i,
              status: "partial",
              message: `Person created but invalid Gregorian date: ${row.civilDate}`,
            });
            continue;
          }
        } else if (row.hebrewDate?.trim()) {
          parsed = parseHebrewDateString(row.hebrewDate);
          if (!parsed) {
            results.push({
              row: i,
              status: "partial",
              message: `Person created but invalid Hebrew date: ${row.hebrewDate}`,
            });
            continue;
          }
        } else {
          results.push({
            row: i,
            status: "partial",
            message: `Person created but no valid date provided (need Gregorian YYYY-MM-DD or Hebrew "day Month")`,
          });
          continue;
        }

        let eventType;
        if (occasion?.kind === "yahrzeit") {
          eventType = await prisma.eventType.findFirst({
            where: { isYahrzeit: true },
          });
          if (!eventType) {
            eventType = await prisma.eventType.findFirst({
              where: { name: { in: ["Jorcajt", "Jorcájt", "Jorcait", "Yahrzeit"] } },
            });
          }
          if (eventType && !eventType.isYahrzeit) {
            eventType = await prisma.eventType.update({
              where: { id: eventType.id },
              data: { isYahrzeit: true },
            });
          }
          if (!eventType) {
            eventType = await prisma.eventType.create({
              data: { name: "Jorcajt", isYahrzeit: true },
            });
          }
        } else if (occasion?.kind === "birthday") {
          eventType = await prisma.eventType.findFirst({
            where: { name: { in: ["Birthday", "Születésnap"] } },
          });
          if (!eventType) {
            eventType = await prisma.eventType.create({ data: { name: "Birthday" } });
          }
        } else {
          const typeName = row.eventType!.trim();
          const isYahrzeitName = /^(jorcajt|yahrzeit)$/i.test(
            typeName.normalize("NFD").replace(/\p{Diacritic}/gu, "")
          );
          eventType = await prisma.eventType.findUnique({
            where: { name: typeName },
          });
          if (eventType && isYahrzeitName && !eventType.isYahrzeit) {
            eventType = await prisma.eventType.update({
              where: { id: eventType.id },
              data: { isYahrzeit: true },
            });
          }
          if (!eventType) {
            eventType = await prisma.eventType.create({
              data: { name: typeName, isYahrzeit: isYahrzeitName },
            });
          }
        }

        let yahrzeitRelationOptionId: number | null = null;
        if (occasion?.kind === "yahrzeit" && occasion.relationName) {
          let relation = await prisma.yahrzeitRelationOption.findFirst({
            where: { name: { equals: occasion.relationName } },
          });
          if (!relation) {
            relation = await prisma.yahrzeitRelationOption.create({
              data: { name: occasion.relationName },
            });
          }
          yahrzeitRelationOptionId = relation.id;
        }
        const yahrzeitName = eventType.isYahrzeit
          ? row.yahrzeitName?.trim() || null
          : null;

        // Check for duplicate event
        const existingEvent = await prisma.event.findFirst({
          where: {
            personId: person.id,
            hebrewDay: parsed.day,
            hebrewMonth: parsed.month,
            eventTypeId: eventType.id,
            yahrzeitRelationOptionId,
            yahrzeitName,
          },
        });

        if (existingEvent) {
          // If we have new data (civilDate/eventYear), update the existing event
          if (civilDate || eventYear || yahrzeitName) {
            await prisma.event.update({
              where: { id: existingEvent.id },
              data: {
                civilDate: civilDate || existingEvent.civilDate,
                eventYear: eventYear || existingEvent.eventYear,
                yahrzeitName: yahrzeitName || existingEvent.yahrzeitName,
                remarks: row.remarks?.trim() || existingEvent.remarks,
              },
            });
            results.push({
              row: i,
              status: "ok",
              message: `Event updated for ${person.displayName}`,
            });
          } else {
            // No new data to merge, just skip
            results.push({
              row: i,
              status: "skipped",
              message: `Event already exists for ${person.displayName}`,
            });
          }
        } else {
          await prisma.event.create({
            data: {
              personId: person.id,
              eventTypeId: eventType.id,
              hebrewDay: parsed.day,
              hebrewMonth: parsed.month,
              yahrzeitRelationOptionId,
              civilDate: civilDate,
              eventYear: eventYear,
              yahrzeitName,
              remarks: row.remarks?.trim() || null,
            },
          });
          results.push({ row: i, status: "ok" });
        }
      } else {
        results.push({ row: i, status: "ok" });
      }
    } catch (err) {
      results.push({
        row: i,
        status: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  triggerSyncAll();
  return NextResponse.json({ results });
}
