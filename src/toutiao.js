import axios from 'axios';

const DEFAULT_UA =
  process.env.TOUTIAO_USER_AGENT ||
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const DEFAULT_COOKIE = process.env.TOUTIAO_COOKIE || '';

const isDebug = () => process.env.DEBUG_TOUTIAO === '1';
const debugLog = (label, payload) => {
  if (!isDebug()) return;
  console.info(`[toutiao-debug] ${label}`, payload);
};

const ensureHttps = (url = '') => {
  if (!url) return '';
  if (url.startsWith('//')) return `https:${url}`;
  return url.replace(/^http:\/\//i, 'https://');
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
    debugLog('redirect', { current });
    try {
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
    } catch (error) {
      if (error.response?.status >= 300 && error.response?.status < 400 && error.response.headers.location) {
        current = toAbsoluteUrl(error.response.headers.location, current);
        continue;
      }
      break;
    }
  }
  return current;
};

const extractVideoIdFromUrl = (url = '') => {
  const match = url.match(/\/video\/(\d+)/);
  if (match?.[1]) return match[1];
  const match2 = url.match(/\b(\d{6,})\b/);
  return match2?.[1] || '';
};

const fetchHtml = async (url) => {
  const resp = await axios.get(url, {
    timeout: 15000,
    headers: {
      'User-Agent': DEFAULT_UA,
      Cookie: DEFAULT_COOKIE,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
    },
  });
  return typeof resp.data === 'string' ? resp.data : JSON.stringify(resp.data || {});
};

const extractRenderData = (html = '') => {
  const startTag = '<script id="RENDER_DATA" type="application/json">';
  const endTag = '</script>';
  const start = html.indexOf(startTag);
  if (start === -1) return null;
  const sliced = html.slice(start + startTag.length);
  const end = sliced.indexOf(endTag);
  if (end === -1) return null;
  const raw = sliced.slice(0, end);
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  try {
    return JSON.parse(decoded);
  } catch {
    return null;
  }
};

const maybeDecodeBase64Url = (value = '') => {
  if (!value) return '';
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return ensureHttps(trimmed);
  if (!/^[A-Za-z0-9+/=]+$/.test(trimmed)) return trimmed;
  try {
    const decoded = Buffer.from(trimmed, 'base64').toString('utf8');
    if (/^https?:\/\//i.test(decoded)) return ensureHttps(decoded);
  } catch {
    return trimmed;
  }
  return trimmed;
};

export const parseToutiao = async (inputUrl) => {
  if (!inputUrl) throw new Error('请输入头条链接');
  const normalized = inputUrl.trim();
  const realUrl = await followRedirect(normalized);
  const videoId = extractVideoIdFromUrl(realUrl);
  if (!videoId) {
    throw new Error(`无法解析视频 ID: ${realUrl}`);
  }

  const pageUrl = realUrl.includes('/video/') ? realUrl : `https://www.toutiao.com/video/${videoId}`;
  const html = await fetchHtml(pageUrl);
  debugLog('page', { pageUrl, htmlLength: html.length });

  const render = extractRenderData(html);
  const data = render?.data;
  if (!data) {
    throw new Error('无法找到 RENDER_DATA，可能需要更新 Cookie');
  }

  const initialVideo = data.initialVideo || data.initial_video || {};
  const userInfo = initialVideo?.itemCell?.userInfo || initialVideo?.item_cell?.user_info || {};
  const videoPlayInfo = initialVideo?.videoPlayInfo || initialVideo?.video_play_info || {};
  const list = Array.isArray(videoPlayInfo?.video_list) ? videoPlayInfo.video_list : [];
  const picked = list[2] || list[1] || list[0] || {};
  const url = maybeDecodeBase64Url(picked?.main_url || picked?.mainUrl || '');

  return {
    itemId: data.itemId || data.item_id,
    videoType: data.videoType || data.video_type,
    author: userInfo?.name || '',
    userID: userInfo?.userID || userInfo?.user_id || '',
    avatar: ensureHttps(userInfo?.avatarURL || userInfo?.avatar_url || ''),
    description: userInfo?.description || '',
    title: initialVideo?.title || '',
    cover: ensureHttps(initialVideo?.coverUrl || initialVideo?.cover_url || ''),
    url,
    music: initialVideo?.itemCell?.videoAbility?.music || initialVideo?.item_cell?.video_ability?.music || null,
  };
};
