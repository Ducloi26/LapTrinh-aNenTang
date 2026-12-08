'use strict';

const MOODS = ['deep_focus', 'calm_unwind', 'energy_boost', 'heartbreak_healing',
  'creative_spark', 'melancholy_chill', 'euphoric_bliss', 'night_serenade'];
const ACTIVITIES = ['deep_work', 'meditation', 'workout', 'sleep'];
const INTENTS = ['recommend', 'similar', 'journey', 'replace', 'clarify'];
const nullable = schema => ({anyOf: [schema, {type: 'null'}]});
const integer = (minimum, maximum) => nullable({type: 'integer', minimum, maximum});
const label = {type: 'string', minLength: 1, maxLength: 100};
const labels = {type: 'array', items: label, maxItems: 8};
const properties = {
  intent: {type: 'string', enum: INTENTS},
  current_mood: nullable({type: 'string', enum: MOODS}),
  target_mood: nullable({type: 'string', enum: MOODS}),
  activity: nullable({type: 'string', enum: ACTIVITIES}),
  goal: nullable({type: 'string', minLength: 1, maxLength: 120}),
  duration_minutes: integer(5, 240),
  song_count: integer(1, 100),
  preferred_artists: labels,
  excluded_artists: labels,
  preferred_genres: labels,
  excluded_genres: labels,
  reference_songs: labels,
  mood_tags: labels,
  bpm_min: integer(20, 300),
  bpm_max: integer(20, 300),
  energy_min: integer(0, 100),
  energy_max: integer(0, 100),
  release_year_min: integer(1900, 2099),
  release_year_max: integer(1900, 2099),
  instrumental: nullable({type: 'boolean'}),
  trending_only: {type: 'boolean'},
  confidence: {type: 'number', minimum: 0, maximum: 1},
  needs_clarification: {type: 'boolean'},
  clarification_question: nullable({type: 'string', minLength: 1, maxLength: 180}),
  response_message: nullable({type: 'string', minLength: 1, maxLength: 300}),
};

const INTENT_SCHEMA = {type: 'object', properties, required: Object.keys(properties), additionalProperties: false};

function emptyIntent(overrides = {}) {
  return {
    intent: 'recommend', current_mood: null, target_mood: null, activity: null, goal: null,
    duration_minutes: null, song_count: null, preferred_artists: [], excluded_artists: [],
    preferred_genres: [], excluded_genres: [], reference_songs: [], mood_tags: [],
    bpm_min: null, bpm_max: null, energy_min: null, energy_max: null, release_year_min: null, release_year_max: null, instrumental: null,
    trending_only: false, confidence: 0, needs_clarification: false,
    clarification_question: null, response_message: null, ...overrides,
  };
}

function check(value, schema) {
  if (schema.anyOf) return schema.anyOf.some(variant => check(value, variant));
  if (schema.type === 'null') return value === null;
  if (schema.type === 'boolean') return typeof value === 'boolean';
  if (schema.type === 'array') {
    return Array.isArray(value) && value.length <= schema.maxItems && value.every(item => check(item, schema.items));
  }
  if (schema.type === 'integer' || schema.type === 'number') {
    const isNumber = schema.type === 'integer' ? Number.isSafeInteger(value) : Number.isFinite(value);
    return isNumber && value >= schema.minimum && value <= schema.maximum;
  }
  if (schema.enum) return schema.enum.includes(value);
  return typeof value === 'string' && !/[\u0000-\u001f\u007f]/.test(value)
    && value.trim().length >= schema.minLength && value.length <= schema.maxLength
    && !/(?:https?:\/\/|www\.|\b[\w.+-]+@[\w.-]+\.[\p{L}]{2,})/iu.test(value);
}

function validateIntent(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).length !== INTENT_SCHEMA.required.length
    || !INTENT_SCHEMA.required.every(key => Object.hasOwn(raw, key) && check(raw[key], properties[key]))) return null;

  if ((raw.bpm_min !== null && raw.bpm_max !== null && raw.bpm_min > raw.bpm_max)
    || (raw.energy_min !== null && raw.energy_max !== null && raw.energy_min > raw.energy_max)
    || (raw.release_year_min !== null && raw.release_year_max !== null && raw.release_year_min > raw.release_year_max)
    || (raw.intent === 'clarify' && !raw.needs_clarification)
    || (raw.needs_clarification && !raw.clarification_question)) return null;

  return Object.fromEntries(Object.entries(raw).map(([key, value]) => [key,
    Array.isArray(value) ? [...new Set(value.map(item => item.normalize('NFC').trim()))] :
      typeof value === 'string' ? value.normalize('NFC').trim() : value]));
}

module.exports = {INTENT_SCHEMA, MOODS, ACTIVITIES, INTENTS, emptyIntent, validateIntent};
