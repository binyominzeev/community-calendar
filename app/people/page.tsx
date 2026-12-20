"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { HDate } from "@hebcal/core";

interface Tag {
  id: number;
  name: string;
}

interface EventType {
  id: number;
  name: string;
  isYahrzeit: boolean;
}

interface YahrzeitRelationOption {
  id: number;
  name: string;
}

interface PublicLayerSetting {
  id: number;
  tagId: number | null;
  publicName: string | null;
}

interface EventRecord {
  id: number;
  personId: number;
  eventTypeId: number;
  eventType: { id: number; name: string; isYahrzeit: boolean };
  yahrzeitRelationOptionId: number | null;
  yahrzeitRelationOption: YahrzeitRelationOption | null;
  hebrewDay: number;
  hebrewMonth: number;
  civilDate: string | null;
  eventYear: number | null;
  yahrzeitName: string | null;
  remarks: string | null;
  isPublic: boolean;
}

interface Person {
  id: number;
  displayName: string;
  hebrewName: string | null;
  notes: string | null;
  personTags: { tag: Tag }[];
  events: EventRecord[];
}

const HEBREW_MONTHS: Record<number, string> = {
  1: "Nisan", 2: "Iyyar", 3: "Sivan", 4: "Tamuz", 5: "Av", 6: "Elul",
  7: "Tishrei", 8: "Cheshvan", 9: "Kislev", 10: "Tevet", 11: "Shvat",
  12: "Adar", 13: "Adar II",
};

function HebrewDateDisplay({ day, month }: { day: number; month: number }) {
  return <span>{day} {HEBREW_MONTHS[month] ?? month}</span>;
}

function toDateInputValue(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

function parseCivilDateToHebrew(civilDate: string): { day: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(civilDate);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);

  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  const hd = new HDate(date);
  return { day: hd.getDate(), month: hd.getMonth() };
}

interface EventSaveData {
  eventTypeId: number;
  hebrewDay: number;
  hebrewMonth: number;
  civilDate?: string;
  eventYear?: number;
  yahrzeitName: string;
  remarks: string;
  yahrzeitRelationOptionId?: number;
  isPublic: boolean;
}

interface EventFormProps {
  eventTypes: EventType[];
  yahrzeitRelationOptions: YahrzeitRelationOption[];
  initial?: Partial<EventRecord>;
  onCreateYahrzeitRelationOption: (name: string) => Promise<YahrzeitRelationOption | null>;
  onSave: (data: EventSaveData) => Promise<void>;
  onCancel: () => void;
}

function EventForm({ eventTypes, yahrzeitRelationOptions, initial, onCreateYahrzeitRelationOption, onSave, onCancel }: EventFormProps) {
  const [eventTypeId, setEventTypeId] = useState(initial?.eventTypeId ?? eventTypes[0]?.id ?? 0);
  const [hebrewDay, setHebrewDay] = useState(initial?.hebrewDay ?? 1);
  const [hebrewMonth, setHebrewMonth] = useState(initial?.hebrewMonth ?? 7);
  const [civilDate, setCivilDate] = useState(toDateInputValue(initial?.civilDate));
  const [eventYear, setEventYear] = useState(
    initial?.eventYear ? String(initial.eventYear) : ""
  );
  const [yahrzeitName, setYahrzeitName] = useState(initial?.yahrzeitName ?? "");
  const [remarks, setRemarks] = useState(initial?.remarks ?? "");
  const [isPublic, setIsPublic] = useState(initial?.isPublic ?? false);
  const [yahrzeitRelationOptionId, setYahrzeitRelationOptionId] = useState<number | "new" | "">(
    initial?.yahrzeitRelationOptionId ?? ""
  );
  const [newYahrzeitRelationName, setNewYahrzeitRelationName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const selectedEventType = eventTypes.find((t) => t.id === eventTypeId);
  const isYahrzeit = selectedEventType?.isYahrzeit;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      let relationId: number | undefined;

      if (isYahrzeit) {
        if (yahrzeitRelationOptionId === "new") {
          if (!newYahrzeitRelationName.trim()) {
            setSaving(false);
            return;
          }
          const created = await onCreateYahrzeitRelationOption(newYahrzeitRelationName.trim());
          if (!created) {
            throw new Error("Could not create the relation option.");
          }
          relationId = created.id;
          setYahrzeitRelationOptionId(created.id);
          setNewYahrzeitRelationName("");
        } else if (typeof yahrzeitRelationOptionId === "number") {
          relationId = yahrzeitRelationOptionId;
        }
      }

      const trimmedYear = eventYear.trim();
      const parsedEventYear = trimmedYear ? Number(trimmedYear) : undefined;

      if (
        parsedEventYear !== undefined &&
        (!Number.isInteger(parsedEventYear) || parsedEventYear < 1 || parsedEventYear > 9999)
      ) {
        setSaving(false);
        return;
      }

      await onSave({
        eventTypeId,
        hebrewDay,
        hebrewMonth,
        civilDate: civilDate || undefined,
        eventYear: parsedEventYear,
        yahrzeitName,
        remarks,
        yahrzeitRelationOptionId: relationId,
        isPublic,
      });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save the event.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
      <select
        className="input"
        style={{ width: "auto" }}
        value={eventTypeId}
        onChange={(e) => {
          const nextId = Number(e.target.value);
          const nextType = eventTypes.find((t) => t.id === nextId);
          if (!nextType?.isYahrzeit) {
            setYahrzeitRelationOptionId("");
            setNewYahrzeitRelationName("");
            setYahrzeitName("");
          }
          setEventTypeId(nextId);
        }}
      >
        {eventTypes.map((t) => (
          <option key={t.id} value={t.id}>{t.name}</option>
        ))}
      </select>
      {isYahrzeit && (
        <>
          <select
            className="input"
            style={{ width: "auto" }}
            value={yahrzeitRelationOptionId}
            onChange={(e) => {
              const value = e.target.value;
              if (value === "new") {
                setYahrzeitRelationOptionId("new");
                return;
              }
              if (!value) {
                setYahrzeitRelationOptionId("");
                return;
              }
              setYahrzeitRelationOptionId(Number(value));
            }}
          >
            <option value="">Kapcsolat (opcionális)</option>
            {yahrzeitRelationOptions.map((option) => (
              <option key={option.id} value={option.id}>{option.name}</option>
            ))}
            <option value="new">Egyeb... (uj opcio)</option>
          </select>
          {yahrzeitRelationOptionId === "new" && (
            <input
              className="input"
              style={{ width: "180px" }}
              value={newYahrzeitRelationName}
              onChange={(e) => setNewYahrzeitRelationName(e.target.value)}
              placeholder="Uj kapcsolat neve"
            />
          )}
          <input
            className="input"
            style={{ width: "220px" }}
            value={yahrzeitName}
            onChange={(e) => setYahrzeitName(e.target.value)}
            placeholder="Deceased Hebrew name (optional)"
          />
        </>
      )}
      <select
        className="input"
        style={{ width: "auto" }}
        value={hebrewMonth}
        onChange={(e) => setHebrewMonth(Number(e.target.value))}
      >
        {Object.entries(HEBREW_MONTHS).map(([num, name]) => (
          <option key={num} value={num}>{name}</option>
        ))}
      </select>
      <input
        className="input"
        type="number"
        style={{ width: "70px" }}
        min={1}
        max={30}
        value={hebrewDay}
        onChange={(e) => setHebrewDay(Number(e.target.value))}
        placeholder="Day"
      />
      <input
        className="input"
        type="date"
        style={{ width: "170px" }}
        value={civilDate}
        onChange={(e) => {
          const next = e.target.value;
          setCivilDate(next);
          const converted = parseCivilDateToHebrew(next);
          if (converted) {
            setHebrewDay(converted.day);
            setHebrewMonth(converted.month);
          }
          if (!eventYear.trim() && next) {
            setEventYear(next.slice(0, 4));
          }
        }}
        placeholder="Civil date"
      />
      <input
        className="input"
        type="number"
        style={{ width: "120px" }}
        min={1}
        max={9999}
        value={eventYear}
        onChange={(e) => setEventYear(e.target.value)}
        placeholder="Year (optional)"
      />
      <input
        className="input"
        style={{ width: "160px" }}
        value={remarks}
        onChange={(e) => setRemarks(e.target.value)}
        placeholder="Remarks (optional)"
      />
      <label style={{ fontSize: "13px" }}>
        <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} /> Public
        <span style={{ display: "block", color: "#6b7280", fontSize: "12px" }}>
          Visible in every enabled public layer matching this person&apos;s tags, including names and remarks.
        </span>
      </label>
      <button type="submit" className="btn btn-primary" disabled={saving}>
        {saving ? "…" : "Save"}
      </button>
      <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={saving}>
        Cancel
      </button>
      {error && <span role="alert" style={{ color: "#b91c1c" }}>{error}</span>}
    </form>
  );
}

interface PersonRowProps {
  person: Person;
  initialExpanded?: boolean;
  selected: boolean;
  onSelect: (selected: boolean) => void;
  allTags: Tag[];
  eventTypes: EventType[];
  publicLayers: PublicLayerSetting[];
  yahrzeitRelationOptions: YahrzeitRelationOption[];
  onCreateYahrzeitRelationOption: (name: string) => Promise<YahrzeitRelationOption | null>;
  onUpdate: () => void;
}

function PersonRow({ person, initialExpanded = false, selected, onSelect, allTags, eventTypes, publicLayers, yahrzeitRelationOptions, onCreateYahrzeitRelationOption, onUpdate }: PersonRowProps) {
  const [expanded, setExpanded] = useState(initialExpanded);
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(person.displayName);
  const [hebrewName, setHebrewName] = useState(person.hebrewName ?? "");
  const [notes, setNotes] = useState(person.notes ?? "");
  const [selectedTagIds, setSelectedTagIds] = useState<number[]>(
    person.personTags.map((pt) => pt.tag.id)
  );
  const [addingEvent, setAddingEvent] = useState(false);
  const [editingEventId, setEditingEventId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const visibleLayers = publicLayers
    .filter((layer) => layer.publicName && person.personTags.some((entry) => entry.tag.id === layer.tagId))
    .map((layer) => layer.publicName);

  const toggleTag = (tagId: number) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  const savePerson = async () => {
    if (!displayName.trim()) return;
    setSaving(true);
    try {
      await fetch(`/api/people/${person.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName, hebrewName, notes, tagIds: selectedTagIds }),
      });
      setEditing(false);
      onUpdate();
    } finally {
      setSaving(false);
    }
  };

  const deletePerson = async () => {
    if (!confirm(`Delete ${person.displayName}?`)) return;
    await fetch(`/api/people/${person.id}`, { method: "DELETE" });
    onUpdate();
  };

  const addEvent = async (data: EventSaveData) => {
    const response = await fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, personId: person.id }),
    });
    if (!response.ok) throw new Error("Could not add the event. Please try again.");
    setAddingEvent(false);
    onUpdate();
  };

  const updateEvent = async (eventId: number, data: EventSaveData) => {
    const response = await fetch(`/api/events/${eventId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error("Could not save the event. Please try again.");
    setEditingEventId(null);
    onUpdate();
  };

  const deleteEvent = async (eventId: number) => {
    if (!confirm("Delete this event?")) return;
    try {
      const response = await fetch(`/api/events/${eventId}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Could not delete the event. Please try again.");
      onUpdate();
    } catch (error) {
      alert(error instanceof Error ? error.message : "Could not delete the event.");
    }
  };

  return (
    <>
      <tr
        id={`person-${person.id}`}
        style={{ cursor: "pointer" }}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("button, input, select, textarea, label, a")) return;
          onSelect(!selected);
        }}
      >
        <td>
          <input type="checkbox" aria-label={`Select ${person.displayName}`} checked={selected} onChange={(e) => onSelect(e.target.checked)} />
        </td>
        <td>
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={`${expanded ? "Collapse" : "Expand"} events for ${person.displayName}`}
            onClick={() => setExpanded((prev) => !prev)}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              fontSize: "12px",
              color: "#6b7280",
              padding: "0 4px",
            }}
          >
            {expanded ? "▼" : "▶"}
          </button>
        </td>
        <td>
          {editing ? (
            <input
              className="input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && savePerson()}
              autoFocus
            />
          ) : (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded((prev) => !prev)}
              style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontWeight: 700, textAlign: "left" }}
            >
              {person.displayName}
            </button>
          )}
        </td>
        <td>
          {editing ? (
            <input
              className="input"
              value={hebrewName}
              onChange={(e) => setHebrewName(e.target.value)}
              placeholder="Hebrew name"
            />
          ) : (
            <span style={{ color: hebrewName ? "#374151" : "#9ca3af" }}>
              {person.hebrewName || "—"}
            </span>
          )}
        </td>
        <td>
          {editing ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
              {allTags.map((tag) => (
                <label key={tag.id} style={{ display: "flex", alignItems: "center", gap: "2px", fontSize: "12px", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={selectedTagIds.includes(tag.id)}
                    onChange={() => toggleTag(tag.id)}
                  />
                  {tag.name}
                </label>
              ))}
              {person.events.some((event) => event.isPublic) && (
                <span style={{ color: "#b45309", fontSize: "12px" }}>
                  Adding a tag can make public events visible in another enabled layer.
                </span>
              )}
            </div>
          ) : (
            <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
              {person.personTags.map((pt) => (
                <span key={pt.tag.id} className="badge badge-blue">{pt.tag.name}</span>
              ))}
            </div>
          )}
        </td>
        <td>
          {editing ? (
            <input
              className="input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notes"
            />
          ) : (
            <span style={{ color: "#6b7280", fontSize: "12px" }}>{person.notes || ""}</span>
          )}
        </td>
        <td>
          <span style={{ color: "#6b7280", fontSize: "12px" }}>
            {person.events.length} event{person.events.length !== 1 ? "s" : ""}
          </span>
        </td>
        <td>
          {editing ? (
            <div style={{ display: "flex", gap: "4px" }}>
              <button className="btn btn-primary" onClick={savePerson} disabled={saving}>
                {saving ? "…" : "Save"}
              </button>
              <button className="btn btn-secondary" onClick={() => {
                setEditing(false);
                setDisplayName(person.displayName);
                setHebrewName(person.hebrewName ?? "");
                setNotes(person.notes ?? "");
                setSelectedTagIds(person.personTags.map((pt) => pt.tag.id));
              }}>
                Cancel
              </button>
            </div>
          ) : (
            <div style={{ display: "flex", gap: "4px" }}>
              <button className="btn btn-secondary" onClick={() => {
                setSelectedTagIds(person.personTags.map((pt) => pt.tag.id));
                setEditing(true);
              }}>Edit</button>
              <button className="btn btn-danger" onClick={deletePerson}>Delete</button>
            </div>
          )}
        </td>
      </tr>

      {expanded && (
        <tr>
          <td colSpan={8} style={{ background: "#f8fafc", paddingLeft: "48px", paddingBottom: "12px" }}>
            <div style={{ borderLeft: "3px solid #dbeafe", paddingLeft: "16px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                <strong style={{ fontSize: "12px", color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Events
                </strong>
                {!addingEvent && (
                  <button className="btn btn-secondary" style={{ fontSize: "12px" }} onClick={() => setAddingEvent(true)}>
                    + Add Event
                  </button>
                )}
              </div>

              {person.events.length === 0 && !addingEvent && (
                <p style={{ color: "#9ca3af", fontSize: "12px" }}>No events yet.</p>
              )}

              {person.events.map((ev) => (
                <div key={ev.id} style={{ marginBottom: "8px" }}>
                  {editingEventId === ev.id ? (
                    <EventForm
                      eventTypes={eventTypes}
                      yahrzeitRelationOptions={yahrzeitRelationOptions}
                      initial={ev}
                      onCreateYahrzeitRelationOption={onCreateYahrzeitRelationOption}
                      onSave={(data) => updateEvent(ev.id, data)}
                      onCancel={() => setEditingEventId(null)}
                    />
                  ) : (
                    <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
                      <span className={`badge ${ev.eventType.isYahrzeit ? "badge-orange" : "badge-green"}`}>
                        {ev.eventType.name}
                      </span>
                      <span className="badge badge-blue">
                        {ev.isPublic && visibleLayers.length ? `Public: ${visibleLayers.join(", ")}` : ev.isPublic ? "Public, no active layer" : "Private"}
                      </span>
                      {ev.eventType.isYahrzeit && ev.yahrzeitRelationOption && (
                        <span className="badge badge-blue">{ev.yahrzeitRelationOption.name}</span>
                      )}
                      {ev.eventType.isYahrzeit && ev.yahrzeitName && (
                        <span style={{ color: "#374151", fontSize: "12px" }}>{ev.yahrzeitName}</span>
                      )}
                      <HebrewDateDisplay day={ev.hebrewDay} month={ev.hebrewMonth} />
                      {ev.civilDate && !ev.eventType.isYahrzeit && (
                        <span style={{ color: "#6b7280", fontSize: "12px" }}>
                          {toDateInputValue(ev.civilDate)}
                        </span>
                      )}
                      {ev.eventYear && (
                        <span style={{ color: "#6b7280", fontSize: "12px" }}>
                          Year: {ev.eventYear}
                        </span>
                      )}
                      {ev.remarks && (
                        <span style={{ color: "#6b7280", fontSize: "12px" }}>{ev.remarks}</span>
                      )}
                      <button className="btn btn-secondary" style={{ fontSize: "11px", padding: "2px 8px" }} onClick={() => setEditingEventId(ev.id)}>
                        Edit
                      </button>
                      <button className="btn btn-danger" style={{ fontSize: "11px", padding: "2px 8px" }} onClick={() => deleteEvent(ev.id)}>
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {addingEvent && (
                <EventForm
                  eventTypes={eventTypes}
                  yahrzeitRelationOptions={yahrzeitRelationOptions}
                  onCreateYahrzeitRelationOption={onCreateYahrzeitRelationOption}
                  onSave={addEvent}
                  onCancel={() => setAddingEvent(false)}
                />
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

interface NewPersonFormProps {
  allTags: Tag[];
  onSave: (data: { displayName: string; hebrewName: string; notes: string; tagIds: number[] }) => Promise<void>;
  onCancel: () => void;
}

function NewPersonForm({ allTags, onSave, onCancel }: NewPersonFormProps) {
  const [displayName, setDisplayName] = useState("");
  const [hebrewName, setHebrewName] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedTagIds, setSelectedTagIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const toggleTag = (tagId: number) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSaving(true);
    setError("");
    try {
      await onSave({ displayName, hebrewName, notes, tagIds: selectedTagIds });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not add person. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <tr style={{ background: "#eff6ff" }}>
      <td></td>
      <td></td>
      <td>
        <input
          className="input"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Display name *"
          autoFocus
        />
      </td>
      <td>
        <input
          className="input"
          value={hebrewName}
          onChange={(e) => setHebrewName(e.target.value)}
          placeholder="Hebrew name"
        />
      </td>
      <td>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
          {allTags.map((tag) => (
            <label key={tag.id} style={{ display: "flex", alignItems: "center", gap: "2px", fontSize: "12px", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={selectedTagIds.includes(tag.id)}
                onChange={() => toggleTag(tag.id)}
              />
              {tag.name}
            </label>
          ))}
        </div>
      </td>
      <td>
        <input
          className="input"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Notes"
        />
      </td>
      <td></td>
      <td>
        <div style={{ display: "flex", gap: "4px" }}>
          <button className="btn btn-primary" onClick={handleSubmit} disabled={saving}>
            {saving ? "…" : "Add"}
          </button>
          <button className="btn btn-secondary" onClick={onCancel}>Cancel</button>
        </div>
        {error && <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>}
      </td>
    </tr>
  );
}

export default function PeoplePage() {
  const [people, setPeople] = useState<Person[]>([]);
  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [eventTypes, setEventTypes] = useState<EventType[]>([]);
  const [publicLayers, setPublicLayers] = useState<PublicLayerSetting[]>([]);
  const [yahrzeitRelationOptions, setYahrzeitRelationOptions] = useState<YahrzeitRelationOption[]>([]);
  const [search, setSearch] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [missingFilter, setMissingFilter] = useState("");
  const [addingPerson, setAddingPerson] = useState(false);
  const [focusPersonId, setFocusPersonId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkTagId, setBulkTagId] = useState("");
  const [sourceTypeId, setSourceTypeId] = useState("");
  const [targetTypeId, setTargetTypeId] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkMessage, setBulkMessage] = useState("");
  const [bulkError, setBulkError] = useState("");
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestRequest = useRef(0);
  const scrolledPersonId = useRef<number | null>(null);

  const fetchData = useCallback(async () => {
    const requestId = ++latestRequest.current;
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (tagFilter) params.set("tag", tagFilter);
      if (missingFilter) params.set("missing", missingFilter);

      const [peopleRes, tagsRes, typesRes, yahrzeitRelationsRes, publicLayersRes] = await Promise.all([
        fetch(`/api/people?${params}`),
        fetch("/api/tags"),
        fetch("/api/event-types"),
        fetch("/api/yahrzeit-relations"),
        fetch("/api/public-layer-settings"),
      ]);
      if (![peopleRes, tagsRes, typesRes, yahrzeitRelationsRes, publicLayersRes].every((res) => res.ok)) {
        throw new Error("Could not load people. Please try again.");
      }
      const [peopleData, tagsData, typesData, yahrzeitRelationsData, publicLayersData] = await Promise.all([
        peopleRes.json(),
        tagsRes.json(),
        typesRes.json(),
        yahrzeitRelationsRes.json(),
        publicLayersRes.json(),
      ]);
      if (requestId !== latestRequest.current) return;
      setPeople(peopleData);
      setSelectedIds((previous) => previous.filter((id) => peopleData.some((person: Person) => person.id === id)));
      setAllTags(tagsData);
      setEventTypes(typesData);
      setYahrzeitRelationOptions(yahrzeitRelationsData);
      setPublicLayers(publicLayersData.layers);
      setLoadError("");
    } catch {
      if (requestId === latestRequest.current) {
        setLoadError("Could not load people. Please try again.");
      }
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [search, tagFilter, missingFilter]);

  const createYahrzeitRelationOption = async (name: string): Promise<YahrzeitRelationOption | null> => {
    if (!name.trim()) return null;
    const res = await fetch("/api/yahrzeit-relations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim() }),
    });
    if (!res.ok) throw new Error("Could not create the relation option. Please try again.");
    const option = await res.json();
    setYahrzeitRelationOptions((prev) => {
      if (prev.some((p) => p.id === option.id)) return prev;
      return [...prev, option].sort((a, b) => a.name.localeCompare(b.name));
    });
    return option;
  };

  useEffect(() => {
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(fetchData, 250);
    return () => {
      if (searchTimeout.current) clearTimeout(searchTimeout.current);
    };
  }, [fetchData]);

  useEffect(() => {
    if (focusPersonId === null || focusPersonId === scrolledPersonId.current) return;
    const row = document.getElementById(`person-${focusPersonId}`);
    if (!row) return;
    row.scrollIntoView({ behavior: "smooth", block: "center" });
    scrolledPersonId.current = focusPersonId;
  }, [focusPersonId, people]);

  const addPerson = async (data: { displayName: string; hebrewName: string; notes: string; tagIds: number[] }) => {
    const response = await fetch("/api/people", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error("Could not add person. Please try again.");
    const person: Person = await response.json();
    latestRequest.current++;
    setPeople((previous) =>
      [...previous.filter((existing) => existing.id !== person.id), person]
        .sort((a, b) => a.displayName.localeCompare(b.displayName))
    );
    setSelectedIds([]);
    setSearch("");
    setTagFilter("");
    setMissingFilter("");
    setFocusPersonId(person.id);
    setAddingPerson(false);
  };

  const applyBulkAction = async () => {
    const changingEvents = !!sourceTypeId || !!targetTypeId;
    if (!selectedIds.length || (!bulkTagId && !changingEvents) ||
      (changingEvents && (!sourceTypeId || !targetTypeId || sourceTypeId === targetTypeId))) {
      setBulkError("Select people and a tag and/or two different event types.");
      return;
    }

    const source = eventTypes.find((type) => type.id === Number(sourceTypeId));
    const target = eventTypes.find((type) => type.id === Number(targetTypeId));
    const eventCount = changingEvents
      ? people.filter((person) => selectedIds.includes(person.id))
          .reduce((count, person) => count + person.events.filter((event) => event.eventTypeId === Number(sourceTypeId)).length, 0)
      : 0;
    const description = [
      bulkTagId && `add the ${allTags.find((tag) => tag.id === Number(bulkTagId))?.name} tag`,
      changingEvents && `change ${eventCount} ${source?.name} event(s) to ${target?.name}${target && !target.isYahrzeit ? " (Yahrzeit name and relation will be cleared)" : ""}`,
    ].filter(Boolean).join(" and ");
    if (!confirm(`For ${selectedIds.length} selected people, ${description}?`)) return;

    setBulkSaving(true);
    setBulkError("");
    setBulkMessage("");
    try {
      const response = await fetch("/api/people/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personIds: selectedIds,
          ...(bulkTagId && { tagId: Number(bulkTagId) }),
          ...(changingEvents && { sourceEventTypeId: Number(sourceTypeId), targetEventTypeId: Number(targetTypeId) }),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not apply bulk action.");
      setSelectedIds([]);
      setBulkMessage(`Done: ${result.tagsAdded} tag(s) added, ${result.eventsUpdated} event(s) updated.`);
      await fetchData();
    } catch (error) {
      setBulkError(error instanceof Error ? error.message : "Could not apply bulk action.");
    } finally {
      setBulkSaving(false);
    }
  };

  const clearSelectionForFilter = () => {
    latestRequest.current++;
    setSelectedIds([]);
    setLoading(true);
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <h1 style={{ fontSize: "20px", fontWeight: 700 }}>People</h1>
        <button
          className="btn btn-primary"
          onClick={() => setAddingPerson(true)}
          disabled={addingPerson}
        >
          + Add Person
        </button>
      </div>

      {/* Filters */}
      <div style={{ display: "flex", gap: "12px", marginBottom: "16px", flexWrap: "wrap" }}>
        <input
          className="input"
          style={{ width: "240px" }}
          placeholder="Search by name…"
          value={search}
          onChange={(e) => { clearSelectionForFilter(); setSearch(e.target.value); }}
        />
        <select
          className="input"
          style={{ width: "160px" }}
          value={tagFilter}
          onChange={(e) => { clearSelectionForFilter(); setTagFilter(e.target.value); }}
        >
          <option value="">All tags</option>
          {allTags.map((t) => (
            <option key={t.id} value={t.name}>{t.name}</option>
          ))}
        </select>
        <select
          className="input"
          style={{ width: "200px" }}
          value={missingFilter}
          onChange={(e) => { clearSelectionForFilter(); setMissingFilter(e.target.value); }}
        >
          <option value="">No filter</option>
          <option value="hebrewName">Missing Hebrew name</option>
          <option value="birthday">Missing Birthday</option>
          <option value="yahrzeit">Missing Yahrzeit</option>
        </select>
        {(search || tagFilter || missingFilter) && (
          <button
            className="btn btn-secondary"
            onClick={() => { clearSelectionForFilter(); setSearch(""); setTagFilter(""); setMissingFilter(""); }}
          >
            Clear filters
          </button>
        )}
      </div>

      <section aria-label="Bulk actions" style={{ marginBottom: "16px", padding: "12px", background: "#f8fafc" }}>
        <strong>Bulk actions</strong> <span>({selectedIds.length} selected)</span>
        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap", marginTop: "8px" }}>
          <label>
            Add tag{" "}
            <select className="input" style={{ width: "auto" }} value={bulkTagId} onChange={(e) => setBulkTagId(e.target.value)}>
              <option value="">No change</option>
              {allTags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
            </select>
          </label>
          <label>
            Change events from{" "}
            <select className="input" style={{ width: "auto" }} value={sourceTypeId} onChange={(e) => setSourceTypeId(e.target.value)}>
              <option value="">No change</option>
              {eventTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
            </select>
          </label>
          <label>
            to{" "}
            <select className="input" style={{ width: "auto" }} value={targetTypeId} onChange={(e) => setTargetTypeId(e.target.value)}>
              <option value="">Choose type</option>
              {eventTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
            </select>
          </label>
          <button className="btn btn-primary" onClick={applyBulkAction} disabled={bulkSaving || loading || !selectedIds.length}>
            {bulkSaving ? "Applying…" : "Apply"}
          </button>
        </div>
        <p style={{ fontSize: "12px", color: "#6b7280", marginTop: "8px" }}>
          Select people below. Tags are added without removing existing tags. Only events of the selected source type are changed; no new events are created. Selection clears when filters change.
        </p>
        {bulkError && <p role="alert" style={{ color: "#b91c1c" }}>{bulkError}</p>}
        {bulkMessage && <p role="status">{bulkMessage}</p>}
      </section>

      {loadError && <p role="alert" style={{ color: "#b91c1c" }}>{loadError}</p>}
      {loading ? (
        <p style={{ color: "#6b7280" }}>Loading…</p>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label="Select all shown people"
                  checked={people.length > 0 && selectedIds.length === people.length}
                  onChange={(e) => setSelectedIds(e.target.checked ? people.map((person) => person.id) : [])}
                  disabled={bulkSaving || people.length === 0}
                />
              </th>
              <th style={{ width: "24px" }}></th>
              <th>Name</th>
              <th>Hebrew Name</th>
              <th>Tags</th>
              <th>Notes</th>
              <th>Events</th>
              <th style={{ width: "180px" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {addingPerson && (
              <NewPersonForm
                allTags={allTags}
                onSave={addPerson}
                onCancel={() => setAddingPerson(false)}
              />
            )}
            {people.map((person) => (
              <PersonRow
                key={person.id}
                person={person}
                initialExpanded={person.id === focusPersonId}
                selected={selectedIds.includes(person.id)}
                onSelect={(selected) => setSelectedIds((previous) => selected ? [...previous, person.id] : previous.filter((id) => id !== person.id))}
                allTags={allTags}
                eventTypes={eventTypes}
                publicLayers={publicLayers}
                yahrzeitRelationOptions={yahrzeitRelationOptions}
                onCreateYahrzeitRelationOption={createYahrzeitRelationOption}
                onUpdate={fetchData}
              />
            ))}
            {people.length === 0 && !addingPerson && (
              <tr>
                <td colSpan={8} style={{ textAlign: "center", padding: "32px", color: "#9ca3af" }}>
                  No people found.{" "}
                  <button className="btn btn-primary" onClick={() => setAddingPerson(true)}>
                    Add the first person
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}

      <div style={{ marginTop: "12px", fontSize: "12px", color: "#9ca3af" }}>
        {people.length} {people.length === 1 ? "person" : "people"} shown
      </div>
    </div>
  );
}
