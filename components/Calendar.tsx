"use client";

import { useState, useEffect } from "react";
import { gregorianToHebrew } from "@/lib/hebcal";

interface CalendarItem {
  key: string;
  date: string; // YYYY-MM-DD
  summary: string;
  description?: string;
  kind: "day" | "special" | "event";
  eventType?: string;
  personName?: string;
  yahrzeitRelation?: string;
  isYahrzeit?: boolean;
  remarks?: string | null;
  hebrewDay?: number;
  hebrewMonth?: number;
  hasHebrewDate?: boolean;
  hasGregorianDate?: boolean;
  gregorianDate?: string;
  isPublic?: boolean;
  publicLayers?: string[];
}

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function groupByDate(items: CalendarItem[]): Map<string, CalendarItem[]> {
  const map = new Map<string, CalendarItem[]>();
  for (const item of items) {
    const list = map.get(item.date);
    if (list) list.push(item);
    else map.set(item.date, [item]);
  }
  return map;
}

interface Tag {
  id: number;
  name: string;
}

interface EventType {
  id: number;
  name: string;
}

interface PublicLayer {
  id: number;
  publicName: string;
  description: string;
}

const GREG_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const DAYS_OF_WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const HEBREW_MONTHS: Record<number, string> = {
  1: "Nisan", 2: "Iyyar", 3: "Sivan", 4: "Tamuz", 5: "Av", 6: "Elul",
  7: "Tishrei", 8: "Cheshvan", 9: "Kislev", 10: "Tevet", 11: "Shvat",
  12: "Adar", 13: "Adar II",
};

function EventBadge({ ev }: { ev: CalendarItem }) {
  if (ev.kind === "special") {
    return (
      <div
        style={{
          borderRadius: "3px",
          marginBottom: "2px",
          background: "#dbeafe",
          color: "#1e40af",
          cursor: "default",
        }}
        className="calendar-badge"
        title={ev.summary}
      >
        {ev.summary}
      </div>
    );
  }
  
  const isYahrzeit = ev.isYahrzeit;
  const hasHebrewDate = ev.hasHebrewDate;
  
  // Build detailed tooltip
  let title = ev.summary;
  if (ev.remarks) title += ` — ${ev.remarks}`;
  if (ev.isPublic !== undefined) {
    title += ev.publicLayers?.length
      ? `\nPublic: ${ev.publicLayers.join(", ")}`
      : ev.isPublic ? "\nNot visible: no enabled public layer" : "\nPrivate";
  }
  
  // Add date information to tooltip
  if (hasHebrewDate && ev.hebrewDay && ev.hebrewMonth) {
    // This is a Hebrew date - show Hebrew calendar info
    const hebrewMonthName = HEBREW_MONTHS[ev.hebrewMonth] || `Month ${ev.hebrewMonth}`;
    title += `\nHebrew: ${ev.hebrewDay} ${hebrewMonthName}`;
  } else if (!hasHebrewDate && ev.gregorianDate) {
    // This is a Gregorian date - show age calculation if we have a year
    const [year, month, day] = ev.gregorianDate.split("-").map(Number);
    const today = new Date();
    const currentYear = today.getFullYear();
    const age = currentYear - year;
    title += `\nGregorian: ${day}/${month}/${year}`;
    if (age > 0) {
      title += ` (${age} years old)`;
    }
  }
  
  return (
    <div
      style={{
        borderRadius: "3px",
        marginBottom: "2px",
        background: isYahrzeit ? "#fed7aa" : "#dcfce7",
        color: isYahrzeit ? "#9a3412" : "#15803d",
        cursor: "default",
        display: "flex",
        alignItems: "center",
        gap: "4px",
      }}
      className="calendar-badge"
      title={title}
    >
      {ev.isPublic !== undefined && (
        <span aria-label={ev.publicLayers?.length ? `Public: ${ev.publicLayers.join(", ")}` : ev.isPublic ? "Not visible: no enabled public layer" : "Private"}>
          {ev.publicLayers?.length ? "🌐" : "🔒"}
        </span>
      )}
      <span className="calendar-badge-compact">
        {isYahrzeit ? "✡ " : "🎂 "}
        {hasHebrewDate && "🇮🇱 "}
        {ev.personName}
        {ev.yahrzeitRelation && ` (${ev.yahrzeitRelation})`}
      </span>
      <span className="calendar-badge-full">
        {isYahrzeit ? "✡ " : "🎂 "}
        {hasHebrewDate && "🇮🇱 "}
        {ev.summary}
        {ev.remarks && ` — ${ev.remarks}`}
      </span>
    </div>
  );
}

function MonthView({
  year,
  month,
  items,
  selectedDate,
  onSelectDate,
}: {
  year: number;
  month: number; // 0-based
  items: CalendarItem[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
}) {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  // Build grid cells
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  const byDate = groupByDate(items);

  const today = new Date();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;
  const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}-`;
  const activeDate = selectedDate.startsWith(monthPrefix)
    ? selectedDate
    : ymd(new Date(year, month, isCurrentMonth ? today.getDate() : 1));
  const selectedItems = byDate.get(activeDate) ?? [];
  const selectedHebrewLabel = selectedItems.find((item) => item.kind === "day")?.summary;
  const selectedEvents = selectedItems.filter((item) => item.kind !== "day");

  return (
    <div>
      <div
        className="calendar-month-grid"
        style={{
          display: "grid",
          gap: "1px",
          background: "#e5e7eb",
          border: "1px solid #e5e7eb",
          borderRadius: "6px",
          overflow: "hidden",
        }}
      >
        {DAYS_OF_WEEK.map((d) => (
          <div
            key={d}
            style={{
              background: "#f9fafb",
              padding: "6px",
              textAlign: "center",
              fontSize: "11px",
              fontWeight: 600,
              color: "#6b7280",
              textTransform: "uppercase",
            }}
          >
            {d}
          </div>
        ))}
        {cells.map((day, idx) => {
          const isToday = isCurrentMonth && day === today.getDate();
          const dayItems = day ? (byDate.get(ymd(new Date(year, month, day))) ?? []) : [];
          const hebrewLabel = dayItems.find((i) => i.kind === "day")?.summary;
          const dayEvents = dayItems.filter((i) => i.kind !== "day");

          return (
            <div
              key={idx}
              className="calendar-month-cell"
              style={{
                background: "#fff",
                verticalAlign: "top",
              }}
            >
              {day !== null && (
                <>
                  <button
                    type="button"
                    className="calendar-day-button"
                    aria-label={`${GREG_MONTHS[month]} ${day}, ${year}, ${dayEvents.length} calendar item${dayEvents.length === 1 ? "" : "s"}`}
                    aria-pressed={activeDate === ymd(new Date(year, month, day))}
                    aria-current={isToday ? "date" : undefined}
                    onClick={() => onSelectDate(ymd(new Date(year, month, day)))}
                  >
                    {day}
                    {dayEvents.length > 0 && <span className="calendar-day-dot" aria-hidden="true" />}
                  </button>
                  <div className="calendar-month-cell-content">
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "2px" }}>
                      <div
                        style={{
                          fontSize: "12px",
                          fontWeight: isToday ? 700 : 400,
                          color: isToday ? "#1d4ed8" : "#374151",
                          width: "22px",
                          height: "22px",
                          borderRadius: isToday ? "50%" : "0",
                          background: isToday ? "#dbeafe" : "transparent",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {day}
                      </div>
                      {hebrewLabel && (
                        <span style={{ fontSize: "10px", color: "#9ca3af" }}>{hebrewLabel}</span>
                      )}
                    </div>
                    {dayEvents.map((ev) => (
                      <EventBadge key={ev.key} ev={ev} />
                    ))}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
      <section className="calendar-day-details" aria-live="polite">
        <h3>
          {GREG_MONTHS[month]} {Number(activeDate.slice(-2))}, {year}
          {selectedHebrewLabel && ` · ${selectedHebrewLabel}`}
        </h3>
        {selectedEvents.length > 0
          ? selectedEvents.map((ev) => <EventBadge key={ev.key} ev={ev} />)
          : <p>No events on this day.</p>}
      </section>
    </div>
  );
}

function WeekView({
  weekStart,
  items,
  mobileLayout,
  onChangeMobileLayout,
}: {
  weekStart: Date;
  items: CalendarItem[];
  mobileLayout: "compact" | "list";
  onChangeMobileLayout: (layout: "compact" | "list") => void;
}) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return d;
  });

  const today = new Date();
  const byDate = groupByDate(items);

  return (
    <>
      <div className="calendar-week-layout" role="group" aria-label="Mobile week layout">
        <button
          type="button"
          className="btn btn-secondary"
          aria-pressed={mobileLayout === "compact"}
          onClick={() => onChangeMobileLayout("compact")}
        >
          Compact
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          aria-pressed={mobileLayout === "list"}
          onClick={() => onChangeMobileLayout("list")}
        >
          List
        </button>
      </div>
      <div
        className={`calendar-week-grid calendar-week-${mobileLayout}`}
        style={{
          display: "grid",
          gap: "1px",
          background: "#e5e7eb",
          border: "1px solid #e5e7eb",
          borderRadius: "6px",
          overflow: "hidden",
        }}
      >
        {days.map((date, idx) => {
          const isToday =
            date.toDateString() === today.toDateString();
          const dayItems = byDate.get(ymd(date)) ?? [];
          const hebrewLabel = dayItems.find((i) => i.kind === "day")?.summary;
          const dayEvents = dayItems.filter((i) => i.kind !== "day");

          return (
            <div key={idx} className="calendar-week-day" style={{ background: "#fff", padding: "8px" }}>
              <div className="calendar-week-day-header">
                <div
                  className="calendar-week-weekday"
                  style={{
                    fontSize: "11px",
                    color: "#6b7280",
                    textTransform: "uppercase",
                    fontWeight: 600,
                  }}
                >
                  {DAYS_OF_WEEK[idx]}
                </div>
                <div
                  className="calendar-week-date"
                  style={{
                    fontSize: "20px",
                    fontWeight: isToday ? 700 : 400,
                    color: isToday ? "#1d4ed8" : "#374151",
                  }}
                >
                  {date.getDate()}
                </div>
                <div className="calendar-week-month" style={{ fontSize: "11px", color: "#9ca3af" }}>
                  {GREG_MONTHS[date.getMonth()].slice(0, 3)} {date.getFullYear()}
                </div>
                {hebrewLabel && (
                  <div className="calendar-week-hebrew" style={{ fontSize: "11px", color: "#6b7280" }}>{hebrewLabel}</div>
                )}
              </div>
              {dayEvents.map((ev) => (
                <EventBadge key={ev.key} ev={ev} />
              ))}
            </div>
          );
        })}
      </div>
    </>
  );
}

export default function Calendar({ publicView = false }: { publicView?: boolean }) {
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth(); // 0-based

  const [viewMode, setViewMode] = useState<"month" | "week">("week");
  const [mobileWeekLayout, setMobileWeekLayout] = useState<"compact" | "list">("compact");
  const [selectedMonth, setSelectedMonth] = useState(currentMonth); // 0-based Gregorian month
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedDate, setSelectedDate] = useState("");
  const [weekOffset, setWeekOffset] = useState(0);
  const [tagFilter, setTagFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [eventTypes, setEventTypes] = useState<EventType[]>([]);
  const [items, setItems] = useState<CalendarItem[]>([]);
  const [loadedUrl, setLoadedUrl] = useState("");
  const [publicLayers, setPublicLayers] = useState<PublicLayer[] | null>(null);
  const [selectedLayers, setSelectedLayers] = useState<number[]>([]);
  const [loadError, setLoadError] = useState("");

  // Week view: compute weekStart
  const getWeekStart = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    const day = d.getDay();
    d.setDate(d.getDate() - day + weekOffset * 7);
    return d;
  };

  const weekStart = getWeekStart();

  const rangeStart = viewMode === "month" ? new Date(selectedYear, selectedMonth, 1) : weekStart;
  const rangeEnd =
    viewMode === "month"
      ? new Date(selectedYear, selectedMonth + 1, 0)
      : new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6);
  const params = new URLSearchParams({ from: ymd(rangeStart), to: ymd(rangeEnd) });
  if (tagFilter) params.set("tag", tagFilter);
  if (typeFilter) params.set("type", typeFilter);
  if (publicView) selectedLayers.forEach((id) => params.append("layer", String(id)));
  const calendarUrl = `${publicView ? "/api/public/calendar" : "/api/calendar"}?${params}`;
  const loading = (publicView && publicLayers === null && !loadError) || loadedUrl !== calendarUrl;

  useEffect(() => {
    if (publicView && publicLayers === null) return;
    let cancelled = false;
    fetch(calendarUrl)
      .then((r) => {
        if (!r.ok) throw new Error("Could not load calendar.");
        return r.json();
      })
      .then((data) => {
        if (cancelled) return;
        setItems(data.items);
        setLoadError("");
        setLoadedUrl(calendarUrl);
      })
      .catch(() => {
        if (cancelled) return;
        setItems([]);
        setLoadError("Could not load the calendar. Please reload the page.");
        setLoadedUrl(calendarUrl);
      });
    return () => {
      cancelled = true;
    };
  }, [calendarUrl, publicView, publicLayers]);

  useEffect(() => {
    if (publicView) {
      let cancelled = false;
      fetch("/api/public/layers")
        .then((r) => {
          if (!r.ok) throw new Error("Could not load layers.");
          return r.json();
        })
        .then(({ layers }: { layers: PublicLayer[] }) => {
          if (cancelled) return;
          setPublicLayers(layers);
          setSelectedLayers(layers.map((layer) => layer.id));
        })
        .catch(() => {
          if (!cancelled) setLoadError("Could not load the calendar layers. Please reload the page.");
        });
      return () => { cancelled = true; };
    }
    fetch("/api/tags").then((r) => r.json()).then(setAllTags);
    fetch("/api/event-types").then((r) => r.json()).then(setEventTypes);
  }, [publicView]);

  // Exports cover the Hebrew year of the viewed period.
  const hebrewYear = gregorianToHebrew(
    new Date(rangeStart.getFullYear(), rangeStart.getMonth(), rangeStart.getDate() + 14)
  ).year;
  const personEventCount = items.filter((i) => i.kind === "event").length;

  const prevMonth = () => {
    if (selectedMonth === 0) {
      setSelectedMonth(11);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (selectedMonth === 11) {
      setSelectedMonth(0);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const icsUrl = () => {
    const params = new URLSearchParams({ year: String(hebrewYear) });
    if (tagFilter) params.set("tag", tagFilter);
    if (typeFilter) params.set("type", typeFilter);
    return `/api/export/ics?${params}`;
  };

  const printUrl = () => {
    const params = new URLSearchParams({ year: String(hebrewYear) });
    if (tagFilter) params.set("tag", tagFilter);
    if (typeFilter) params.set("type", typeFilter);
    return `/api/export/print?${params}`;
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "12px" }}>
        <h1 style={{ fontSize: "20px", fontWeight: 700 }}>{publicView ? "Public calendar" : "Calendar"}</h1>

        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          {/* Hebrew year of the viewed period (used by the exports) */}
          <span style={{ fontSize: "13px", color: "#6b7280" }}>Hebrew year {hebrewYear}</span>

          {/* View toggle */}
          <div style={{ display: "flex", border: "1px solid #e5e7eb", borderRadius: "4px", overflow: "hidden" }}>
            <button
              className="btn"
              aria-pressed={viewMode === "month"}
              style={{
                borderRadius: 0,
                background: viewMode === "month" ? "#1d4ed8" : "#fff",
                color: viewMode === "month" ? "#fff" : "#374151",
                border: "none",
              }}
              onClick={() => setViewMode("month")}
            >
              Month
            </button>
            <button
              className="btn"
              aria-pressed={viewMode === "week"}
              style={{
                borderRadius: 0,
                background: viewMode === "week" ? "#1d4ed8" : "#fff",
                color: viewMode === "week" ? "#fff" : "#374151",
                border: "none",
                borderLeft: "1px solid #e5e7eb",
              }}
              onClick={() => setViewMode("week")}
            >
              Week
            </button>
          </div>

          {!publicView && <>
          {/* Filters */}
          <select
            className="input"
            style={{ width: "140px" }}
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
          >
            <option value="">All tags</option>
            {allTags.map((t) => (
              <option key={t.id} value={t.name}>{t.name}</option>
            ))}
          </select>
          <select
            className="input"
            style={{ width: "140px" }}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="">All types</option>
            {eventTypes.map((t) => (
              <option key={t.id} value={t.name}>{t.name}</option>
            ))}
          </select>

          {/* Export */}
          <a
            href={icsUrl()}
            className="btn btn-secondary"
            download
            title="Download ICS for Google Calendar"
          >
            📅 Export ICS
          </a>
          <a
            href={printUrl()}
            className="btn btn-secondary"
            target="_blank"
            rel="noopener noreferrer"
            title="Printable view"
          >
            🖨 Print
          </a>
          </>}
        </div>
      </div>

      {!publicView && (
        <p style={{ fontSize: "13px", color: "#6b7280", marginBottom: "12px" }}>
          🌐 Visible publicly in at least one layer · 🔒 Not visible publicly. Hover over an event for details.
        </p>
      )}
      {publicView && publicLayers && (
        <fieldset style={{ marginBottom: "16px", border: "1px solid #e5e7eb", padding: "12px" }}>
          <legend>Calendar layers</legend>
          {publicLayers.length === 0 && <p>No public layers are configured.</p>}
          {publicLayers.map((layer) => (
            <label key={layer.id} style={{ display: "block", marginBottom: "8px" }}>
              <input
                type="checkbox"
                checked={selectedLayers.includes(layer.id)}
                onChange={(e) => setSelectedLayers((selected) => e.target.checked
                  ? [...selected, layer.id]
                  : selected.filter((id) => id !== layer.id))}
              />{" "}
              <strong>{layer.publicName}</strong>
              {layer.description && <span> — {layer.description}</span>}
            </label>
          ))}
        </fieldset>
      )}
      {loadError ? (
        <p role="alert" style={{ color: "#b91c1c" }}>{loadError}</p>
      ) : loading ? (
        <p style={{ color: "#6b7280" }}>Loading…</p>
      ) : (
        <>
          {viewMode === "month" && (
            <>
              <div className="calendar-period-controls">
                <button className="btn btn-secondary" onClick={prevMonth}>‹ Prev</button>
                <h2 className="calendar-period-title">
                  {GREG_MONTHS[selectedMonth]} {selectedYear}
                </h2>
                <button className="btn btn-secondary" onClick={nextMonth}>Next ›</button>
              </div>
              <MonthView
                year={selectedYear}
                month={selectedMonth}
                items={items}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
              />
            </>
          )}

          {viewMode === "week" && (
            <>
              <div className="calendar-period-controls">
                <button className="btn btn-secondary" onClick={() => setWeekOffset((w) => w - 1)}>‹ Prev</button>
                <h2 className="calendar-period-title calendar-week-title">
                  Week of {GREG_MONTHS[weekStart.getMonth()]} {weekStart.getDate()}, {weekStart.getFullYear()}
                </h2>
                <button className="btn btn-secondary" onClick={() => setWeekOffset((w) => w + 1)}>Next ›</button>
                <button className="btn btn-secondary" onClick={() => setWeekOffset(0)}>Today</button>
              </div>
              <WeekView
                weekStart={weekStart}
                items={items}
                mobileLayout={mobileWeekLayout}
                onChangeMobileLayout={setMobileWeekLayout}
              />
            </>
          )}

          <div style={{ marginTop: "16px", fontSize: "12px", color: "#9ca3af" }}>
            {personEventCount} event{personEventCount !== 1 ? "s" : ""} in this period
          </div>
        </>
      )}
    </div>
  );
}
