export const EXHIBIT_BIOMES = [
  { id: 'cove', name: 'Солнечная бухта' },
  { id: 'reef', name: 'Коралловый риф' },
  { id: 'polar', name: 'Полярная гавань' },
] as const;

export type ExhibitBiome = typeof EXHIBIT_BIOMES[number]['id'];

export function isExhibitBiome(value: unknown): value is ExhibitBiome {
  return EXHIBIT_BIOMES.some((biome) => biome.id === value);
}
