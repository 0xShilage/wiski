/** The panel's colors (2026-12-24): one palette for "Cores automáticas" and "À mão". */
export const COLORS = [
  { id: 'lavanda', label: 'Lavanda' },
  { id: 'ambar', label: 'Âmbar' },
  { id: 'rosa', label: 'Rosa' },
  { id: 'azul', label: 'Azul' },
  { id: 'laranja', label: 'Laranja' },
  { id: 'verde', label: 'Verde' },
  { id: 'claro', label: 'Claro' },
  { id: 'coral', label: 'Coral' },
  { id: 'agua', label: 'Água' },
  { id: 'lima', label: 'Lima' },
] as const;

export type ColorId = (typeof COLORS)[number]['id'];
export const COLOR_IDS = COLORS.map((c) => c.id) as [ColorId, ...ColorId[]];

export type ColorValue = { id: string; label: string; color?: ColorId };
/** One way to color a page: "Área", "Prazo", "Categoria"… and the values it can take. */
export type ColorDimension = { id: string; label: string; values: ColorValue[] };

export type ColorPrefs = {
  /** painting by hand instead of by rule */
  manual?: boolean | undefined;
  /** the dimension in use */
  by?: string | undefined;
  /** changed colors: "dimension|value" → color */
  rules?: Record<string, ColorId> | undefined;
};

export function dimensionOf(dims: ColorDimension[], prefs: ColorPrefs): ColorDimension {
  return dims.find((d) => d.id === prefs.by) ?? dims[0]!;
}

/** The color of a value: the one chosen for it, its own, or its place in the palette. */
export function ruleColor(dim: ColorDimension, valueId: string | null, prefs: ColorPrefs): ColorId {
  const i = dim.values.findIndex((v) => v.id === valueId);
  if (i < 0) return 'claro';
  return (
    prefs.rules?.[`${dim.id}|${valueId}`] ??
    dim.values[i]!.color ??
    COLOR_IDS[i % COLOR_IDS.length]!
  );
}

/** An item's color: painted by hand if it was, else by the rule in use. */
export function itemColor(
  dims: ColorDimension[],
  prefs: ColorPrefs,
  item: { color?: ColorId | null; tags: Record<string, string | null> },
): ColorId {
  if (item.color) return item.color;
  const dim = dimensionOf(dims, prefs);
  return ruleColor(dim, item.tags[dim.id] ?? null, prefs);
}

export function nextColor(c: ColorId): ColorId {
  return COLOR_IDS[(COLOR_IDS.indexOf(c) + 1) % COLOR_IDS.length]!;
}
