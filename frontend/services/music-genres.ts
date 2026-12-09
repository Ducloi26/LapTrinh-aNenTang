import groups from '../constants/music-genre-groups.json';

export const musicGenreGroups = groups;

function normalizeGenre(genre: string) {
  return genre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

const genreKeys = groups.map(({ id, label, aliases, audiusGenres }) => ({
  id, keys: [label, ...aliases, ...audiusGenres].map(normalizeGenre),
}));

export function classifyMusicGenre(genre: string): string[] {
  const key = normalizeGenre(genre);
  return genreKeys.filter(group => group.keys.includes(key)).map(group => group.id);
}

export function describeMusicGenres(ids: readonly string[]): string {
  return groups.filter(group => ids.includes(group.id)).map(group => group.label).join(', ');
}
