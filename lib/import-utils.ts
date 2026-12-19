export type ParsedImportOccasion =
  | { kind: "birthday" }
  | { kind: "yahrzeit"; relationName?: string };

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();
}

export function parseImportOccasion(value: string): ParsedImportOccasion | null {
  const normalized = normalizeText(value);

  if (
    normalized === "birthday" ||
    normalized === "szuletesnap" ||
    normalized === "szulinap"
  ) {
    return { kind: "birthday" };
  }

  const match = /^(?:jorcajt|yahrzeit)(?:\s+(.+))?$/.exec(normalized);
  if (!match) return null;

  const relation = match[1];
  if (!relation) return { kind: "yahrzeit" };

  const relationNames: Record<string, string> = {
    apa: "Apa",
    apja: "Apa",
    anya: "Anya",
    anyja: "Anya",
    nagyapa: "Nagyapa",
    nagyapja: "Nagyapa",
    nagymama: "Nagymama",
    nagymamaja: "Nagymama",
    testver: "Testvér",
    ferj: "Férj",
    felesege: "Feleség",
  };
  const relationName =
    relationNames[relation] ??
    `${relation.charAt(0).toLocaleUpperCase("hu")}${relation.slice(1)}`;

  return { kind: "yahrzeit", relationName };
}
