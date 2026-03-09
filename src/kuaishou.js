import axios from 'axios';
import JSON5 from 'json5';

const DEFAULT_UA =
  process.env.KS_USER_AGENT ||
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36';

const DEFAULT_COOKIE = process.env.KS_COOKIE || '';

const isDebug = () => process.env.DEBUG_KS === '1';
const debugLog = (label, payload) => {
  if (!isDebug()) return;
  console.info(`[ks-debug] ${label}`, payload);
};

const ensureHttps = (url = '') => {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url.replace(/^http:\/\//i, 'https://');
  return `https://${url.replace(/^\/+/, '')}`;
};

const resolveRedirect = async (inputUrl) => {
  if (!inputUrl) return '';
  let current = inputUrl;
  for (let i = 0; i < 6; i += 1) {
    try {
      const resp = await axios.get(current, {
        maxRedirects: 0,
        timeout: 10000,
        validateStatus: (status) => status >= 200 && status < 400,
        headers: { 'User-Agent': DEFAULT_UA },
      });
      if (resp.status >= 300 && resp.status < 400 && resp.headers.location) {
        const next = new URL(resp.headers.location, current).toString();
        current = next;
        continue;
      }
      break;
    } catch (error) {
      if (error.response?.status >= 300 && error.response?.status < 400 && error.response.headers.location) {
        current = new URL(error.response.headers.location, current).toString();
        continue;
      }
      break;
    }
  }
  return current;
};

const fetchPage = async (url) => {
  const resp = await axios.get(url, {
    timeout: 15000,
    headers: {
      'User-Agent': DEFAULT_UA,
      Cookie: DEFAULT_COOKIE,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
      'Accept-Language': 'zh-CN,zh;q=0.9',
    },
  });
  const html = typeof resp.data === 'string' ? resp.data : JSON.stringify(resp.data || {});
  return { html, finalUrl: resp.request?.res?.responseUrl || url };
};

const extractInitState = (html = '') => {
  const match = html.match(/window\.INIT_STATE\s*=\s*(\{[\s\S]*?\})<\/script>/);
  if (!match) return null;
  try {
    return JSON5.parse(match[1]);
  } catch (error) {
    debugLog('INIT_STATE parse failed', { error: error.message });
    return null;
  }
};

const extractApolloState = (html = '') => {
  const match = html.match(/window\.__APOLLO_STATE__\s*=\s*(\{[\s\S]*?\})<\/script>/);
  if (!match) return null;
  try {
    return JSON5.parse(match[1]);
  } catch (error) {
    debugLog('APOLLO_STATE parse failed', { error: error.message });
    return null;
  }
};

const findPhotoFromInitState = (state) => {
  if (!state || typeof state !== 'object') return null;
  const queue = [state];
  const visited = new Set();
  while (queue.length) {
    const current = queue.shift();
    if (!current || typeof current !== 'object') continue;
    if (visited.has(current)) continue;
    visited.add(current);
    if (current.photo && typeof current.photo === 'object') {
      return current.photo;
    }
    Object.values(current).forEach((value) => {
      if (value && typeof value === 'object') {
        queue.push(value);
      }
    });
  }
  return null;
};

const findPhotoFromApollo = (apollo) => {
  if (!apollo) return null;
  const container = apollo.defaultClient || apollo;
  const entry = Object.entries(container).find(([key]) => key.startsWith('VisionVideoDetailPhoto:'));
  if (!entry) return null;
  return entry[1];
};

const buildAtlasUrl = (path = '') => {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return ensureHttps(path);
  return ensureHttps(`tx2.a.yximgs.com/${path.replace(/^\/+/, '')}`);
};

const pickMusic = (photo = {}) => {
  const source = photo.music || photo.soundTrack || {};
  if (!source || typeof source !== 'object') return {};
  const cover = source.imageUrls?.[0]?.url || source.avatarUrls?.[0]?.url;
  const audio = source.audioUrls?.[0]?.url;
  return {
    title: source.name || '',
    author: source.artist || '',
    cover: ensureHttps(cover || ''),
    url: ensureHttps(audio || ''),
  };
};

const formatKuaishouPhoto = (photo = {}) => {
  const atlas = photo?.ext_params?.atlas?.list || [];
  const coverCandidates = [photo?.coverUrls?.[0]?.url, photo?.coverUrl, photo?.cover, photo?.poster];
  const cover = ensureHttps(coverCandidates.find(Boolean) || '');
  const baseData = {
    type: 'video',
    title: photo?.caption || '',
    desc: photo?.caption || '',
    author: {
      name: photo?.userName || photo?.owner?.name || '',
      id: photo?.userId || photo?.owner?.id || '',
      avatar: ensureHttps(photo?.headUrl || photo?.author?.headUrl || ''),
    },
    cover,
    url: null,
    images: [],
    live_photo: [],
    music: pickMusic(photo),
  };

  if (atlas.length) {
    const images = atlas.map((item) => buildAtlasUrl(item?.path || item)).filter(Boolean);
    return {
      ...baseData,
      type: 'image',
      images,
      url: images[0] || '',
    };
  }

  if (photo?.mainMvUrls?.length) {
    const primary = photo.mainMvUrls.find((item) => item?.url) || photo.mainMvUrls[0];
    return {
      ...baseData,
      type: 'video',
      url: ensureHttps(primary?.url || ''),
    };
  }

  if (photo?.manifest?.adaptationSet?.[0]?.representation?.[0]?.url) {
    return {
      ...baseData,
      type: 'video',
      url: ensureHttps(photo.manifest.adaptationSet[0].representation[0].url),
    };
  }

  if (photo?.photoUrl) {
    return {
      ...baseData,
      type: photo?.photoType === 'IMAGE' ? 'image' : 'video',
      url: ensureHttps(photo.photoUrl),
    };
  }

  return baseData;
};

export const parseKuaishou = async (inputUrl) => {
  if (!inputUrl) throw new Error('请输入快手链接');
  const normalized = inputUrl.trim();
  const realUrl = await resolveRedirect(normalized);
  const { html, finalUrl } = await fetchPage(realUrl);
  debugLog('fetched page', { finalUrl, length: html.length });

  let photo = findPhotoFromInitState(extractInitState(html));
  if (!photo) {
    photo = findPhotoFromApollo(extractApolloState(html));
  }
  if (!photo) {
    throw new Error('解析失败，未找到媒体数据（可能需要更新 Cookie）');
  }

  const data = formatKuaishouPhoto(photo);
  if (!data.url && !data.images.length) {
    throw new Error('解析结果为空，可能需要更新 Cookie');
  }
  return data;
};
