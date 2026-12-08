const youtubeHosts = new Set([
  'youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com',
  'youtu.be', 'www.youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com',
]);

export function parseYouTubeLink(input: string) {
  const value = input.trim();
  if (!value || value.length > 2000) return null;

  let link: URL;
  try {
    link = new URL(value.includes('://') ? value : `https://${value}`);
  } catch {
    return null;
  }
  if (!youtubeHosts.has(link.hostname) || !['http:', 'https:'].includes(link.protocol)
    || link.username || link.password || link.port) return null;

  const path = link.pathname.split('/').filter(Boolean);
  const shortLink = link.hostname === 'youtu.be' || link.hostname === 'www.youtu.be';
  const videoId = shortLink ? path[0] : path[0] === 'watch' ? link.searchParams.get('v')
    : ['embed', 'shorts', 'live'].includes(path[0]) ? path[1] : undefined;
  const hasVideo = !!videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId);
  const playlistId = link.searchParams.get('list');
  const base = 'https://www.youtube.com';

  if (playlistId && /^[A-Za-z0-9_-]{2,128}$/.test(playlistId)
    && (hasVideo || ['playlist', 'embed'].includes(path[0]))) {
    return {
      embedUrl: `${base}/embed?list=${playlistId}&listType=playlist&playsinline=1`,
      watchUrl: `${base}/playlist?list=${playlistId}`,
    };
  }
  if (!hasVideo) return null;
  return { embedUrl: `${base}/embed/${videoId}?playsinline=1`, watchUrl: `${base}/watch?v=${videoId}` };
}
