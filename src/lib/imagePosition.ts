/**
 * Banner position values saved by the editor are vertical percentages (e.g.
 * "35%"). CSS interprets a single object-position percentage as the horizontal
 * axis, so normalize legacy values to an explicit centered horizontal axis.
 */
export function verticalObjectPosition(position: string | null | undefined): string {
  const value = position?.trim();
  if (!value || value === "center") return "center";
  if (/^(?:100|[0-9]{1,2})(?:\.[0-9]+)?%$/.test(value)) return `center ${value}`;
  return value;
}

export function verticalPositionPercent(position: string | null | undefined): number {
  const value = position?.trim() ?? "";
  const matches = value.match(/(?:^|\s)(100|[0-9]{1,2})(?:\.[0-9]+)?%?(?=\s|$)/g);
  const raw = matches?.at(-1)?.trim().replace("%", "");
  const parsed = raw ? Number(raw) : Number.NaN;
  return Number.isFinite(parsed) ? Math.max(0, Math.min(100, parsed)) : 50;
}
