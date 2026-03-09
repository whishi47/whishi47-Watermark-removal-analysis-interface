import axios from 'axios';
import JSON5 from 'json5';

const DEFAULT_UA =
  process.env.DYMUSIC_USER_AGENT ||
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const isDebug = () => process.env.DEBUG_DYMUSIC === '1';
const debugLog = (label, payload) => {
  if (!isDebug()) return;
  console.info(`[dymusic-debug] ${label}`, payload);
};

const toAbsoluteUrl = (maybeUrl, baseUrl) => {
  if (!maybeUrl) return '';
  try {
    return new URL(maybeUrl, baseUrl).toString();
  } catch {
    return maybeUrl;
  }
};

const followRedirect = async (inputUrl) => {
  if (!inputUrl) return '';
  let current = inputUrl;
  for (let i = 0; i < 6; i += 1) {
    const resp = await axios.get(current, {
      maxRedirects: 0,
      timeout: 10000,
      validateStatus: (status) => status >= 200 && status < 400,
      headers: { 'User-Agent': DEFAULT_UA },
    });
    if (resp.status >= 300 && resp.status < 400 && resp.headers.location) {
      current = toAbsoluteUrl(resp.headers.location, current);
      continue;
    }
    break;
  }
  return current;
};

const extractTrackId = (url = '') => {
  const match = url.match(/track_id=(\d+)/);
  return match?.[1] || '';
};

const extractLdJson = (html = '') => {
  const match = html.match(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/i);
  if (!match?.[1]) return null;
  let raw = match[1];
  try {
    raw = decodeURIComponent(raw);
  } catch {
    raw = match[1];
  }
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const extractRouterData = (html = '') => {
  const match = html.match(/_ROUTER_DATA\s*=\s*({[\s\S]*?});/);
  if (!match?.[1]) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    try {
      return JSON5.parse(match[1]);
    } catch {
      return null;
    }
  }
};

const buildLyrics = (sentences = []) => {
  if (!Array.isArray(sentences)) return '';
  const lines = [];
  sentences.forEach((sentence) => {
    const startMs = Number(sentence?.startMs);
    const words = Array.isArray(sentence?.words) ? sentence.words : [];
    if (!Number.isFinite(startMs) || !words.length) return;
    const minutes = Math.floor(startMs / 60000);
    const seconds = Math.floor((startMs % 60000) / 1000);
    const milliseconds = startMs % 1000;
    const tag = `[${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(milliseconds).padStart(3, '0')}]`;
    const text = words.map((w) => w?.text || '').join('');
    lines.push(`${tag}${text}`);
  });
  return lines.join('\n');
};

export const parseDyMusic = async (inputUrl) => {
  if (!inputUrl) throw new Error('请输入汽水音乐链接');

  let url = inputUrl.trim();
  if (url.includes('qishui.douyin.com')) {
    url = await followRedirect(url);
  }

  const trackId = extractTrackId(url);
  if (!trackId) {
    throw new Error('无法从链接中提取 track_id');
  }

  const pageUrl = `https://music.douyin.com/qishui/share/track?track_id=${trackId}`;
  const resp = await axios.get(pageUrl, {
    timeout: 15000,
    headers: {
      'User-Agent': DEFAULT_UA,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
    },
  });

  const html = typeof resp.data === 'string' ? resp.data : JSON.stringify(resp.data || {});
  debugLog('page', { pageUrl, htmlLength: html.length });

  const ld = extractLdJson(html) || {};
  const title = ld?.title || '';
  const cover = Array.isArray(ld?.images) ? ld.images[0] || '' : '';

  const router = extractRouterData(html);
  const option = router?.loaderData?.track_page?.audioWithLyricsOption || null;
  const musicUrl = option?.url || '';
  const lyrics = buildLyrics(option?.lyrics?.sentences || []);

  return {
    name: title,
    url: musicUrl,
    cover,
    lyrics,
  };
};
