import axios from 'axios';

const DEFAULT_COOKIE = process.env.WEIBO_COOKIE || '';
const DEFAULT_UA =
  process.env.WEIBO_USER_AGENT ||
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36';

const isDebug = () => process.env.DEBUG_WEIBO_V === '1';
const debugLog = (label, payload) => {
  if (!isDebug()) return;
  console.info(`[weibo_v-debug] ${label}`, payload);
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

export const parseWeiboV = async (inputUrl, options = {}) => {
  if (!inputUrl) throw new Error('请输入微博链接');
  let normalized = inputUrl.trim();
  if (normalized.includes('t.cn/')) {
    normalized = await resolveShortUrl(normalized);
  }

  const videoId = await extractVideoId(normalized);
  if (!videoId) {
    throw new Error(`无法从链接提取视频ID: ${normalized}`);
  }

  const component = await fetchWeiboComponent(videoId);
  if (!component || Number(component?.code) !== 100000) {
    const message = component?.msg || component?.error || '解析失败';
    throw new Error(message);
  }

  const info = component?.data?.Component_Play_Playinfo;
  if (!info) throw new Error('解析失败，未返回视频信息');

  const urls = info?.urls || {};
  const firstKey = Object.keys(urls)[0] || '';
  const videoUrl = firstKey ? urls[firstKey] : '';

  const proxyPrefix = (options?.proxyPrefix || '/api/svproxyurl.php').toString();
  const wrap = (real, type) => {
    const b64 = Buffer.from(real, 'utf8').toString('base64');
    return `${proxyPrefix}?type=${encodeURIComponent(type)}&proxyurl=${encodeURIComponent(b64)}`;
  };

  debugLog('wrap', { proxyPrefix });

  return {
    author: info.author,
    avatar: wrap(ensureHttps(info.avatar), 'weibo'),
    time: info.real_date,
    title: info.title,
    cover: wrap(ensureHttps(info.cover_image), 'weibo'),
    url: wrap(ensureHttps(videoUrl), 'weibo'),
  };
};
