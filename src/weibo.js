import axios from 'axios';

const DEFAULT_COOKIE = process.env.WEIBO_COOKIE || '';
const DEFAULT_UA =
  process.env.WEIBO_USER_AGENT ||
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36';

const isDebug = () => process.env.DEBUG_WEIBO === '1';
const debugLog = (label, payload) => {
  if (!isDebug()) return;
  console.info(`[weibo-debug] ${label}`, payload);
};

const ensureHttps = (url = '') => {
  if (!url) return '';
  if (url.startsWith('//')) return `https:${url}`;
  return url.replace(/^http:\/\//i, 'https://');
};

const resolveShortUrl = async (url) => {
  if (!url) return '';
  let current = url;
  for (let i = 0; i < 5; i += 1) {
    try {
      const resp = await axios.get(current, {
        maxRedirects: 0,
        timeout: 8000,
        validateStatus: (status) => status >= 200 && status < 400,
        headers: { 'User-Agent': DEFAULT_UA },
      });
      if (resp.status >= 300 && resp.status < 400 && resp.headers.location) {
        current = new URL(resp.headers.location, current).toString();
        continue;
      }
      break;
    } catch (error) {
      if (error.response?.status >= 300 && error.response?.status < 400 && error.response.headers.location) {
        current = new URL(error.response.headers.location, current).toString();
        continue;
      }
      throw error;
    }
  }
  return current;
};

const extractVideoId = async (inputUrl) => {
  if (!inputUrl) return '';
  const parsed = new URL(inputUrl);
  const host = parsed.host;
  if (host.includes('video.weibo.com')) {
    const params = new URLSearchParams(parsed.search);
    return params.get('fid') || '';
  }
  if (host.includes('weibo.com')) {
    const match = parsed.pathname.match(/\/tv\/show\/([^/?#]+)/);
    if (match) return match[1];
  }
  if (host.includes('t.cn')) {
    const real = await resolveShortUrl(inputUrl);
    if (real && real !== inputUrl) {
      return extractVideoId(real);
    }
  }
  return '';
};

const fetchWeiboComponent = async (videoId) => {
  const pagePath = `/tv/show/${videoId}`;
  const requestUrl = `https://weibo.com/tv/api/component?page=${encodeURIComponent(pagePath)}`;
  const payload = `data=${encodeURIComponent(JSON.stringify({ Component_Play_Playinfo: { oid: videoId } }))}`;
  const headers = {
    'User-Agent': DEFAULT_UA,
    Cookie: DEFAULT_COOKIE,
    Referer: 'https://weibo.com/',
    'Content-Type': 'application/x-www-form-urlencoded',
  };
  const resp = await axios.post(requestUrl, payload, {
    timeout: 15000,
    headers,
  });
  return resp.data;
};

const buildQualityMap = (urls = {}) => {
  const map = {};
  Object.entries(urls || {}).forEach(([quality, link]) => {
    map[quality] = ensureHttps(link);
  });
  return map;
};

export const parseWeibo = async (inputUrl) => {
  if (!inputUrl) throw new Error('请输入微博链接');
  let normalized = inputUrl.trim();
  if (normalized.includes('t.cn/')) {
    normalized = await resolveShortUrl(normalized);
  }

  const videoId = await extractVideoId(normalized);
  if (!videoId) {
    throw new Error(`无法从链接提取视频ID: ${normalized}`);
  }
  debugLog('video id', { videoId, normalized });

  const component = await fetchWeiboComponent(videoId);
  if (!component || Number(component?.code) !== 100000) {
    const message = component?.msg || component?.error || '解析失败';
    throw new Error(message);
  }

  const info = component?.data?.Component_Play_Playinfo;
  if (!info) {
    throw new Error('解析失败，未返回视频信息');
  }

  const qualityUrls = buildQualityMap(info.urls);
  const defaultQuality = info.default_quality || Object.keys(qualityUrls)[0] || '';
  const defaultUrl = defaultQuality ? qualityUrls[defaultQuality] : '';

  return {
    author: info.author,
    author_id: info.author_id,
    followers_count: info.followers_count,
    reposts_count: info.reposts_count,
    comments_count: info.comments_count,
    attitudes_count: info.attitudes_count,
    play_count: info.play_count,
    ip_info_str: info.ip_info_str,
    avatar: ensureHttps(info.avatar),
    date: info.date,
    title: info.title,
    cover: ensureHttps(info.cover_image),
    quality_urls: qualityUrls,
    default_quality: defaultQuality,
    url: defaultUrl,
    download_url: defaultUrl,
  };
};
