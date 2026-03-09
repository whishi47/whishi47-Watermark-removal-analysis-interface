import axios from 'axios';
import JSON5 from 'json5';

const DEFAULT_UA =
  process.env.DOUYIN_USER_AGENT ||
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36';

const DEFAULT_COOKIE = process.env.DOUYIN_COOKIE || '';

const isDebug = () => process.env.DEBUG_DOUYIN === '1';
const debugLog = (label, payload) => {
  if (!isDebug()) return;
  console.info(`[douyin-debug] ${label}`, payload);
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const toAbsoluteUrl = (maybeUrl, baseUrl) => {
  if (!maybeUrl) return '';
  try {
    return new URL(maybeUrl, baseUrl).toString();
  } catch {
    return maybeUrl;
  }
};

const resolveShortUrl = async (inputUrl) => {
  if (!inputUrl) return '';
  let current = inputUrl;
  for (let i = 0; i < 5; i += 1) {
    debugLog('resolve redirect', { current });
    const resp = await axios.get(current, {
      maxRedirects: 0,
      timeout: 10000,
      validateStatus: (status) => status >= 200 && status < 400,
      headers: {
        'User-Agent': DEFAULT_UA,
      },
    });

    if (resp.status >= 300 && resp.status < 400 && resp.headers.location) {
      const next = toAbsoluteUrl(resp.headers.location, current);
      current = next;
      continue;
    }
    break;
  }
  return current;
};

const fetchHtml = async (url) => {
  const resp = await axios.get(url, {
    timeout: 15000,
    headers: {
      'User-Agent': DEFAULT_UA,
      Cookie: DEFAULT_COOKIE,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
    },
  });
  const html = typeof resp.data === 'string' ? resp.data : JSON.stringify(resp.data || {});
  return { html, finalUrl: resp.request?.res?.responseUrl || url };
};

const decodeRenderData = (raw = '') => {
  if (!raw) return null;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }

  try {
    return JSON.parse(decoded);
  } catch {
    try {
      return JSON5.parse(decoded);
    } catch (err) {
      debugLog('render data parse failed', { err: err.message });
      return null;
    }
  }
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
  return decodeRenderData(raw);
};

const extractRouterData = (html = '') => {
  const pattern = /window\._ROUTER_DATA\s*=\s*(\{[\s\S]*?\})<\/script>/;
  const match = html.match(pattern);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch (err) {
    debugLog('router data parse failed', { err: err.message });
    return null;
  }
};

const pickVideoDetail = (data) => {
  if (!data) return null;
  if (data.app?.videoDetail) return data.app.videoDetail;
  if (data.app?.video?.videoData?.itemInfo?.itemStruct) return data.app.video.videoData.itemInfo.itemStruct;
  if (data.loaderData) {
    for (const key of Object.keys(data.loaderData)) {
      if (key.startsWith('video_')) {
        const item = data.loaderData[key]?.videoInfoRes?.item_list?.[0];
        if (item) return item;
      }
    }
  }
  return null;
};

const ensureHttps = (url) => {
  if (!url) return '';
  return url.replace(/^http:\/\//i, 'https://');
};

const pickCover = (detail) => {
  const candidates = [
    detail?.video?.originCover?.urlList?.[0],
    detail?.video?.origin_cover?.url_list?.[0],
    detail?.video?.cover?.urlList?.[0],
    detail?.video?.cover?.url_list?.[0],
    detail?.video?.dynamicCover?.urlList?.[0],
    detail?.video?.dynamic_cover?.url_list?.[0],
    detail?.cover?.url_list?.[0],
  ];
  const found = candidates.find(Boolean);
  return ensureHttps(found || '');
};

const pickImages = (detail) => {
  const images = detail?.images || [];
  const result = [];
  images.forEach((img) => {
    const url = img?.urlList?.[0] || img?.url_list?.[0];
    if (url) result.push(ensureHttps(url));
  });
  return result;
};

const pickLivePhotos = (detail) => {
  const images = detail?.images || [];
  const live = [];
  images.forEach((img) => {
    const imgUrl = img?.urlList?.[0] || img?.url_list?.[0];
    const playAddrList = img?.video?.playAddr || [];
    const playList = img?.video?.play_addr?.url_list || [];
    let videoUrl = null;
    if (Array.isArray(playAddrList)) {
      videoUrl = playAddrList.find((item) => item?.src)?.src || null;
    }
    if (!videoUrl && Array.isArray(playList)) {
      videoUrl = playList[0] || null;
    }
    if (videoUrl) {
      live.push({ image: ensureHttps(imgUrl), video: ensureHttps(videoUrl.replace('playwm', 'play')) });
    }
  });
  return live;
};

const pickVideoStreams = (detail) => {
  const bitRates = detail?.video?.bitRateList || detail?.video?.bit_rate_list || [];
  if (!Array.isArray(bitRates) || !bitRates.length) return { url: null, backup: [] };
  const sorted = bitRates.slice().sort((a, b) => (b?.bitRate || 0) - (a?.bitRate || 0));
  let main = null;
  const backup = [];
  sorted.forEach((item) => {
    const candidates = [];
    if (Array.isArray(item?.playAddr)) {
      item.playAddr.forEach((addr) => {
        if (addr?.src) candidates.push(addr.src);
      });
    }
    if (Array.isArray(item?.play_addr?.url_list)) {
      candidates.push(...item.play_addr.url_list);
    }
    const preferred = candidates.find((url) => url.includes('v3-web')) || candidates[0];
    if (!preferred) return;
    const cleanUrl = ensureHttps(preferred.replace('playwm', 'play'));
    if (!main) main = cleanUrl;
    candidates.forEach((candidate) => {
      const clean = ensureHttps(candidate.replace('playwm', 'play'));
      if (clean !== main && !backup.includes(clean)) {
        backup.push(clean);
      }
    });
  });
  return { url: main, backup };
};

const formatDouyinDetail = (detail) => {
  const images = pickImages(detail);
  const live = pickLivePhotos(detail);
  const { url, backup } = pickVideoStreams(detail);
  let type = 'video';
  if (images.length && !url) type = 'image';
  if (live.length) type = 'live';

  return {
    type,
    title: detail?.desc || '',
    desc: detail?.desc || '',
    author: {
      name: detail?.authorInfo?.nickname || detail?.author?.nickname || '',
      id: detail?.authorInfo?.uid || detail?.author?.uid || '',
      avatar: ensureHttps(detail?.authorInfo?.avatarUri || detail?.author?.avatar_thumb?.url_list?.[0] || ''),
    },
    cover: pickCover(detail),
    url: ensureHttps(url),
    video_backup: backup.map(ensureHttps),
    images,
    live_photo: live,
    music: {
      title: detail?.music?.musicName || detail?.music?.title || '',
      author: detail?.music?.ownerNickname || detail?.music?.author || '',
      url: ensureHttps(detail?.music?.playUrl?.uri || detail?.music?.play_url?.uri || ''),
      cover: ensureHttps(
        detail?.music?.coverThumb?.urlList?.[0] ||
          detail?.music?.cover_thumb?.url_list?.[0] ||
          detail?.music?.cover_large?.url_list?.[0] ||
          ''
      ),
    },
  };
};

export const parseDouyin = async (inputUrl) => {
  if (!inputUrl) throw new Error('请输入抖音链接');

  const normalized = inputUrl.trim();
  let realUrl = normalized;
  if (normalized.includes('v.douyin.com') || !normalized.includes('douyin.com')) {
    realUrl = await resolveShortUrl(normalized);
    await sleep(80);
  }

  const { html, finalUrl } = await fetchHtml(realUrl);
  debugLog('fetched html', { finalUrl, length: html.length });

  let detail = pickVideoDetail(extractRenderData(html));
  if (!detail) {
    detail = pickVideoDetail(extractRouterData(html));
  }

  if (!detail) {
    throw new Error('解析失败，未找到视频数据，可能需要更新 Cookie');
  }

  const data = formatDouyinDetail(detail);
  if (!data.url && !data.images.length) {
    throw new Error('解析结果为空，可能受限');
  }

  return data;
};
