const musicGenreGroups = require('../frontend/constants/music-genre-groups.json');

function normalizeGenre(genre) {
  return genre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

const genreKeys = musicGenreGroups.map(({ id, label, aliases, audiusGenres }) => ({
  id, keys: [label, ...aliases, ...audiusGenres].map(normalizeGenre),
}));

function classifyGenre(genre, tags = '') {
  const keys = new Set([genre, ...(typeof tags === 'string' ? tags.split(',') : [])]
    .filter(value => typeof value === 'string').map(normalizeGenre).filter(Boolean));
  return genreKeys.filter(group => group.keys.some(key => keys.has(key))).map(group => group.id);
}

module.exports = { musicGenreGroups, classifyGenre };
