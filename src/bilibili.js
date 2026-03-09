import axios from 'axios';

const DEFAULT_UA =
  process.env.BILIBILI_USER_AGENT ||
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const DEFAULT_COOKIE = process.env.BILIBILI_COOKIE || '';

const isDebug = () => process.env.DEBUG_BILIBILI === '1';
const debugLog = (label, payload) => {
  if (!isDebug()) return;
  console.info(`[bilibili-debug] ${label}`, payload);
};

const ensureHttps = (url = '') => {
  if (!url) return '';
  if (url.startsWith('//')) return `https:${url}`;
  return url.replace(/^http:\/\//i, 'https://');
};

const followRedirect = async (inputUrl) => {
  if (!inputUrl) return '';
  let current = inputUrl;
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

const extractBvidFromUrl = (inputUrl) => {
  const match = inputUrl.match(/BV[\w]{10}/i);
  return match ? match[0] : '';
};

const fetchHtml = async (url) => {
  const resp = await axios.get(url, {
    timeout: 10000,
    headers: {
      'User-Agent': DEFAULT_UA,
      Cookie: DEFAULT_COOKIE,
    },
  });
  return typeof resp.data === 'string' ? resp.data : JSON.stringify(resp.data || {});
};

const extractBvidFromHtml = (html) => {
  if (!html) return '';
  const metaMatch = html.match(/https:\/\/www\.bilibili\.com\/video\/(BV[\w]{10})/i);
  return metaMatch ? metaMatch[1] : '';
};

const fetchVideoInfo = async (bvid) => {
  const url = `https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`;
  const resp = await axios.get(url, {
    timeout: 10000,
    headers: {
      'User-Agent': DEFAULT_UA,
      Cookie: DEFAULT_COOKIE,
    },
  });
  return resp.data;
};

const fetchPlayUrl = async ({ bvid, cid, qn = 112 }) => {
  const apiUrl = `https://api.bilibili.com/x/player/playurl?otype=json&fnver=0&fnval=3&player=3&qn=${qn}&bvid=${bvid}&cid=${cid}&platform=html5&high_quality=1`;
  const resp = await axios.get(apiUrl, {
    timeout: 10000,
    headers: {
      'User-Agent': DEFAULT_UA,
      Cookie: DEFAULT_COOKIE,
      Referer: `https://www.bilibili.com/video/${bvid}`,
    },
  });
  return resp.data;
};

const cleanVideoUrl = (url = '') => {
  if (!url) return '';
  const match = url.match(/https?:\/\/[^/]+\/(.+)/);
  if (!match) return ensureHttps(url);
  return `https://upos-sz-mirrorhw.bilivideo.com/${match[1]}`;
};

const formatDuration = (seconds = 0) => {
  const s = Math.max(0, Number(seconds) || 0);
  const date = new Date(s * 1000);
  return date.toISOString().substr(11, 8);
};

export const parseBilibili = async (inputUrl) => {
  if (!inputUrl) throw new Error('请输入 B 站视频链接');

  let normalized = inputUrl.trim();
  if (normalized.includes('b23.tv') || normalized.includes('m.bilibili.com') || normalized.includes('www.bilibili.com')) {
    normalized = await followRedirect(normalized);
  }

  let bvid = extractBvidFromUrl(normalized);
  if (!bvid) {
    const html = await fetchHtml(normalized);
    bvid = extractBvidFromHtml(html);
  }
  if (!bvid) {
    throw new Error(`未能从链接中提取 BV 号：${normalized}`);
  }
  debugLog('bvid', { bvid, normalized });

  const info = await fetchVideoInfo(bvid);
  if (Number(info?.code) !== 0 || !info?.data) {
    throw new Error(info?.message || info?.msg || '获取视频信息失败');
  }

  const data = info.data;
  const pages = Array.isArray(data.pages) ? data.pages : [];
  if (!pages.length) {
    throw new Error('未找到视频分P信息');
  }

  const videos = [];
  let firstUrl = '';
  for (let index = 0; index < pages.length; index += 1) {
    const page = pages[index];
    try {
      const playData = await fetchPlayUrl({ bvid, cid: page.cid });
      const playUrl = playData?.data?.durl?.[0]?.url || '';
      const realUrl = cleanVideoUrl(playUrl);
      if (!firstUrl && realUrl) firstUrl = realUrl;
      videos.push({
        title: page.part,
        duration: page.duration,
        durationFormat: formatDuration(page.duration),
        url: realUrl,
        index: index + 1,
      });
    } catch (error) {
      videos.push({ title: page.part, error: error.message || '获取链接失败', index: index + 1 });
    }
  }

  return {
    title: data.title,
    cover: ensureHttps(data.pic),
    description: data.desc,
    url: firstUrl,
    user: {
      name: data.owner?.name || '',
      avatar: ensureHttps(data.owner?.face || ''),
    },
    videos,
    totalVideos: videos.length,
  };
};
