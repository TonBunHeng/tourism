export function getYouTubeVideoId(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const id = host === 'youtu.be'
      ? url.pathname.slice(1)
      : ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(host)
        ? url.searchParams.get('v')
        : null;
    return /^[a-zA-Z0-9_-]{11}$/.test(id || '') ? id : null;
  } catch {
    return null;
  }
}

export function getYouTubeEmbedUrl(id) {
  return `https://www.youtube-nocookie.com/embed/${id}?rel=0`;
}

export function getYouTubeThumbnailUrl(id) {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

export function getGallerySourceUrl(value) {
  if (getYouTubeVideoId(value)) return value;
  try {
    const url = new URL(value);
    if (!['upload.wikimedia.org', 'thumb.wikimedia.org'].includes(url.hostname)) return null;
    const match = url.pathname.match(/\/commons\/(?:thumb\/)?[0-9a-f]\/[^/]+\/([^/]+)/);
    return match ? `https://commons.wikimedia.org/wiki/File:${match[1]}` : null;
  } catch {
    return null;
  }
}
