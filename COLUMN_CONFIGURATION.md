# Column Configuration Feature

## Overview

The Import page now includes a **dynamic column configuration panel** that allows users to customize which columns are visible, in what order, and add/remove them as needed.

The default columns match the Hungarian sheet layout: Name, Occasion, Hebrew Date, and Deceased Hebrew Name. Pasting a header row also maps known headings (including `Név`, `Alkalom`, `Időpont Héber`, and `Héber név`) automatically. Without headings, values map by visible column order, except the four-column Hungarian layout is recognized by its occasion values.

When a recognized heading or Hungarian sheet layout maps to a hidden field, that column is automatically displayed and saved in the column configuration. `Héber név` is **Deceased Hebrew Name**, distinct from **Person's Hebrew Name**.

## Features

### 🔧 Column Management Panel

Access via the "⚙ Columns" button in the top-right corner of the Import page.

#### Active Columns Section
Shows currently visible columns with per-column controls:

| Control | Action |
|---------|--------|
| **▲** | Move column up (disabled for first column) |
| **▼** | Move column down (disabled for last column) |
| **✕** | Remove/delete column from view |

#### Add Columns Section
Displays all available columns not currently shown. Click to add:
- Name *
- Occasion
- Hebrew Date
- Deceased Hebrew Name
- Hebrew Name
- Notes
- Tags (comma sep.)
- Event Type
- Gregorian Date (YYYY-MM-DD)
- Remarks

#### Reset Button
Resets columns to the default configuration.

### 📋 Column State Persistence

The column configuration is saved in `localStorage` and restored after page reloads.

## User Workflow

### Scenario 1: Reordering Columns to Match Excel Table

**Original Excel format:**
```
Hebrew Name | Gregorian Date | Name | Event Type
משה כהן     | 1980-05-15     | Moshe | Birthday
```

**Steps:**
1. Click "⚙ Columns"
2. Move "Hebrew Name" to top (▲ multiple times if needed)
3. Move "Gregorian Date" to position 2
4. Move "Name" to position 3
5. Remove "Notes", "Tags", "Remarks" if not needed
6. Close panel
7. Copy and paste data from Excel

**Result:** Data maps correctly in import order.

### Scenario 2: Removing Unused Columns

**If your data only has Name + Hebrew Date:**

1. Click "⚙ Columns"
2. Remove: "Hebrew Name", "Notes", "Tags", "Event Type", "Gregorian Date", "Remarks"
3. Keep only: "Name *" and "Hebrew Date"
4. Close panel
5. Paste data

**Result:** Clean table with only relevant columns.

### Scenario 3: Adding Back Removed Columns

**If you removed "Event Type" but now need it:**

1. Click "⚙ Columns"
2. In "Add columns" section, click "+ Event Type"
3. Use ▲/▼ to position it correctly
4. Close panel

**Result:** Column reappears in selected position.

## Technical Details

### Column Data Structure

```typescript
interface ColumnConfig {
  key: keyof ImportRow;      // Field name in data
  label: string;             // Display label
  width: number;             // CSS width in pixels
  placeholder: string;       // Input placeholder
}
```

### State Management

```typescript
const [columns, setColumns] = useState<ColumnConfig[]>(DEFAULT_COLUMNS);
```

Changes are applied immediately to the table display.

### Paste Mapping

When pasting data with recognized headings, columns are mapped by heading. Without headings, values map by their current position:

```
Pasted columns (in order): [Col1, Col2, Col3]
Active columns (in order): [Name*, Hebrew Date, Event Type]
Mapping: Col1 → Name*, Col2 → Hebrew Date, Col3 → Event Type
```

This keeps headerless imports flexible while also supporting recognized spreadsheet headings.

## Available All Columns

The system includes 10 configurable fields:

1. **Name*** (required for each row)
2. **Occasion** (for example `Születésnap` or `jorcajt apja`)
3. **Hebrew Date** (for example `Kiszlév 12`)
4. **Deceased Hebrew Name** (stored on the Yahrzeit event)
5. **Hebrew Name** (the person's own Hebrew name)
6. **Notes** (optional)
7. **Tags** (comma-separated)
8. **Event Type** (fallback for rows without a recognized occasion)
9. **Gregorian Date** (YYYY-MM-DD format)
10. **Remarks** (event-specific notes)

Fields marked with * are required for successful import.

## Future Enhancements

### Possible improvements:
- [ ] Export/import column configurations as profiles
- [ ] Drag-and-drop column reordering (instead of ▲/▼)
- [ ] Column width customization
- [ ] Multi-select columns for bulk delete

## Related Code

- **Frontend:** `app/import/page.tsx`
  - `moveColumnUp()` - Move column position up
  - `moveColumnDown()` - Move column position down
  - `removeColumn()` - Remove column from view
  - `addColumn()` - Add column to view
  - `resetColumns()` - Restore default layout
  - `handlePaste()` - Maps pasted data to current columns

- **Constants:**
  - `ALL_AVAILABLE_COLUMNS` - All possible columns
  - `DEFAULT_COLUMNS` - Default configuration
  - `ColumnConfig` - TypeScript interface

## Notes

- Minimum 1 column required (can't remove all columns)
- At least "Name" column should remain visible for valid imports
- Configuration changes apply immediately to the table and paste mapping
- No data is lost when reconfiguring columns (only display changes)
