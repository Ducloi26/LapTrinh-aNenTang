// Entry point for Audius, audio analysis and listening-history features.
module.exports = function registerMusic(app, { admin, requireActor, config }) {
  require('./listening-history-route')(app, { admin, requireActor });
  const apiUrl = config.AUDIUS_API_URL || config.URL_audius || 'https://api.audius.co/v1';
  require('./audius-search-route')(app, {
    apiKey: config.AUDIUS_API_KEY, apiUrl, siteUrl: config.AUDIUS_SITE_URL,
  });
  const analysis = admin ? require('./audio-analysis-service').createAudioAnalysisService({
    admin, apiUrl, config,
  }) : null;
  require('./audius-import-route')(app, {
    admin, requireActor, apiKey: config.AUDIUS_API_KEY, apiUrl, analysis,
  });
};
