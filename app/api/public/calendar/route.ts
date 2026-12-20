import { NextRequest, NextResponse } from "next/server";
import { buildCalendarItems } from "@/lib/calendar-items";
import { prisma } from "@/lib/db";

function parseDate(value: string | null): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 100) return null;
  const date = new Date(year, month - 1, day, 12);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date : null;
}

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const from = parseDate(params.get("from"));
  const to = parseDate(params.get("to"));
  if (!from || !to || to < from || (to.getTime() - from.getTime()) / 86_400_000 > 400) {
    return NextResponse.json({ error: "Invalid date range" }, { status: 400 });
  }
  const requested = params.getAll("layer");
  if (requested.length > 3 || requested.some((id) => !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)))) {
    return NextResponse.json({ error: "Invalid layer" }, { status: 400 });
  }
  const layers = await prisma.publicLayer.findMany({
    where: {
      id: { in: requested.map(Number) },
      publicName: { not: null },
      tagId: { not: null },
    },
    select: { tagId: true },
  });
  const tagIds = layers.flatMap((layer) => layer.tagId === null ? [] : [layer.tagId]);
  const items = await buildCalendarItems(from, to, { tagIds, publicOnly: true });
  return NextResponse.json({
    items: items.map(({ key, date, summary, kind, personName, yahrzeitRelation, isYahrzeit, remarks, hebrewDay, hebrewMonth, hasHebrewDate, gregorianDate }) => ({
      key, date, summary, kind, personName, yahrzeitRelation, isYahrzeit, remarks, hasHebrewDate,
      hebrewDay: hasHebrewDate ? hebrewDay : undefined,
      hebrewMonth: hasHebrewDate ? hebrewMonth : undefined,
      gregorianDate: hasHebrewDate ? undefined : gregorianDate,
    })),
  }, { headers: { "Cache-Control": "no-store" } });
}
