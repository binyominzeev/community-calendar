import { HDate, HebrewCalendar } from "@hebcal/core";
import { prisma } from "@/lib/db";
import { EventRecord, SPECIAL_FLAGS, resolveEventsForYear } from "@/lib/hebcal";

export type CalendarItemKind = "day" | "special" | "event";

export interface CalendarItem {
  key: string; // stable id, also the Google sync source key
  date: string; // YYYY-MM-DD
  summary: string;
  description?: string;
  kind: CalendarItemKind;
  // Only for kind === "event"
  eventType?: string;
  personName?: string;
  yahrzeitRelation?: string;
  isYahrzeit?: boolean;
  remarks?: string | null;
  hebrewDay?: number;
  hebrewMonth?: number;
  // Date variant flags
  hasHebrewDate?: boolean; // true if this is a Hebrew calendar date
  hasGregorianDate?: boolean; // true if the original event had a Gregorian date
  gregorianDate?: string; // YYYY-MM-DD format, the original Gregorian date if provided
  publicLayers?: string[];
  isPublic?: boolean;
}

export interface CalendarItemOptions {
  tag?: string;
  tagIds?: number[];
  publicOnly?: boolean;
  includeVisibility?: boolean;
  type?: string;
  kinds?: CalendarItemKind[];
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// The one place that decides what appears on the calendar; tag/type filters only apply to person events.
export async function buildCalendarItems(
  start: Date,
  end: Date,
  options: CalendarItemOptions = {}
): Promise<CalendarItem[]> {
  const kinds = new Set(options.kinds ?? ["day", "special", "event"]);
  const startKey = dateKey(start);
  const endKey = dateKey(end);
  const items: CalendarItem[] = [];

  if (kinds.has("day")) {
    const first = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 12);
    for (let d = first; dateKey(d) <= endKey; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12)) {
      const hd = new HDate(d);
      const key = dateKey(d);
      items.push({ key: `day:${key}`, date: key, summary: `${hd.getDate()} ${hd.getMonthName()}`, kind: "day" });
    }
  }

  if (kinds.has("special")) {
    const calEvents = HebrewCalendar.calendar({
      start: new HDate(start),
      end: new HDate(end),
      sedrot: true,
      omer: false,
      il: false,
    });
    for (const ev of calEvents) {
      if (!(ev.getFlags() & SPECIAL_FLAGS)) continue;
      const key = dateKey(ev.getDate().greg());
      items.push({ key: `special:${key}:${ev.getDesc()}`, date: key, summary: ev.renderBrief(), kind: "special" });
    }
  }

  if (kinds.has("event")) {
    const publicLayers = options.includeVisibility
      ? await prisma.publicLayer.findMany({
          where: { publicName: { not: null }, tagId: { not: null } },
          select: { tagId: true, publicName: true },
        })
      : [];
    const dbEvents = await prisma.event.findMany({
      where: {
        AND: [
          options.tag ? { person: { personTags: { some: { tag: { name: options.tag } } } } } : {},
          options.tagIds ? { person: { personTags: { some: { tagId: { in: options.tagIds } } } } } : {},
          options.publicOnly ? { isPublic: true } : {},
          options.type ? { eventType: { name: options.type } } : {},
        ],
      },
      include: {
        eventType: true,
        yahrzeitRelationOption: true,
        person: { include: { personTags: { include: { tag: true } } } },
      },
    });
    const sourceById = new Map(dbEvents.map((e) => [e.id, e]));
    const visibility = (source: typeof dbEvents[number] | undefined) => options.includeVisibility && source
      ? {
          isPublic: source.isPublic,
          publicLayers: source.isPublic
            ? publicLayers.filter((layer) => source.person.personTags.some((tag) => tag.tagId === layer.tagId))
              .flatMap((layer) => layer.publicName ? [layer.publicName] : [])
            : [],
        }
      : {};
    const firstHebrewYear = new HDate(start).getFullYear();
    const lastHebrewYear = new HDate(end).getFullYear();
    const firstGregorianYear = start.getFullYear();
    const lastGregorianYear = end.getFullYear();
    
    // Process events with Gregorian dates - they appear on the same calendar day each year
    for (const source of dbEvents) {
      if (!source.civilDate || !source.eventYear || source.eventType.isYahrzeit) continue;
      
      const description = [source.yahrzeitRelationOption?.name, source.yahrzeitName, source.person.hebrewName, source.remarks]
        .filter(Boolean)
        .join("\n");
      const yahrzeitRelation = source.eventType.isYahrzeit
        ? source.yahrzeitRelationOption?.name
        : undefined;
      
      const gregorianDateStr = dateKey(new Date(source.civilDate));
      const [origYear, month, day] = gregorianDateStr.split("-").map(Number);
      
      // For Gregorian dates, use the same month/day each year (Gregorian years)
      for (let year = firstGregorianYear; year <= lastGregorianYear; year++) {
        const thisYearGregorianStr = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        
        if (thisYearGregorianStr >= startKey && thisYearGregorianStr <= endKey) {
          items.push({
            key: `event:${source.id}:${year}:gregorian`,
            date: thisYearGregorianStr,
            summary: `${source.eventType.name}: ${source.person.displayName}${yahrzeitRelation ? ` (${yahrzeitRelation})` : ""}`,
            description: description || undefined,
            kind: "event",
            eventType: source.eventType.name,
            personName: source.person.displayName,
            yahrzeitRelation,
            isYahrzeit: source.eventType.isYahrzeit,
            remarks: source.remarks,
            hebrewDay: source.hebrewDay,
            hebrewMonth: source.hebrewMonth,
            hasHebrewDate: false,
            hasGregorianDate: true,
            gregorianDate: thisYearGregorianStr,
            ...visibility(source),
          });
        }
      }
    }
    
    // Process Hebrew dates using existing logic
    for (let year = firstHebrewYear; year <= lastHebrewYear; year++) {
      for (const ev of resolveEventsForYear(dbEvents as EventRecord[], year)) {
        const key = dateKey(ev.gregDate);
        if (key < startKey || key > endKey) continue;
        const source = sourceById.get(ev.eventId);
        const description = [source?.yahrzeitRelationOption?.name, source?.yahrzeitName, source?.person.hebrewName, ev.remarks]
          .filter(Boolean)
          .join("\n");
        const yahrzeitRelation = ev.isYahrzeit
          ? source?.yahrzeitRelationOption?.name
          : undefined;
        
        const hasGregorianDate = !!source?.civilDate;
        const gregorianDateStr = source?.civilDate 
          ? dateKey(new Date(source.civilDate))
          : undefined;
        
        items.push({
          key: `event:${ev.eventId}:${year}`,
          date: key,
          summary: `${ev.eventType}: ${ev.personName}${yahrzeitRelation ? ` (${yahrzeitRelation})` : ""}`,
          description: description || undefined,
          kind: "event",
          eventType: ev.eventType,
          personName: ev.personName,
          yahrzeitRelation,
          isYahrzeit: ev.isYahrzeit,
          remarks: ev.remarks,
          hebrewDay: ev.day,
          hebrewMonth: ev.month,
          hasHebrewDate: true,
          hasGregorianDate: hasGregorianDate,
          gregorianDate: gregorianDateStr,
          ...visibility(source),
        });
      }
    }
  }

  return items.sort((a, b) => a.date.localeCompare(b.date));
}
