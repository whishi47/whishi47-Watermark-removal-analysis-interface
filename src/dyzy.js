import axios from 'axios';

const DEFAULT_UA =
  process.env.DYZY_USER_AGENT ||
  process.env.DOUYIN_USER_AGENT ||
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const DEFAULT_COOKIE = process.env.DYZY_COOKIE || process.env.DOUYIN_COOKIE || '';

const isDebug = () => process.env.DEBUG_DYZY === '1';
const debugLog = (label, payload) => {
  if (!isDebug()) return;
  console.info(`[dyzy-debug] ${label}`, payload);
};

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

const extractSecUid = async (shareLink = '') => {
  const link = shareLink.trim();
  if (!link) return '';

  const shortMatch = link.match(/https?:\/\/v\.douyin\.com\/[a-zA-Z0-9]+\/?/);
  if (shortMatch) {
    const redirected = await resolveShortUrl(shortMatch[0]);
    const m = redirected.match(/\/user\/([^?/#]+)/);
    if (m?.[1]) return m[1];
  }

  const direct = link.match(/\/user\/([^?/#]+)/);
  if (direct?.[1]) return direct[1];
  return '';
};

const generateWebId = () => {
  const raw = `${Date.now()}_${Math.random()}_${Math.random()}`;
  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) {
    hash = (hash * 31 + raw.charCodeAt(i)) >>> 0;
  }
  return `verify_${hash.toString(16).padStart(16, '0').slice(0, 16)}`;
};

const buildApiUrl = (secUid, maxCursor = 0, count = 18) => {
  const params = new URLSearchParams({
    device_platform: 'webapp',
    aid: '6383',
    channel: 'channel_pc_web',
    sec_user_id: secUid,
    max_cursor: String(maxCursor),
    count: String(count),
    publish_video_strategy_type: '2',
    pc_client_type: '1',
    version_code: '170400',
    version_name: '17.4.0',
    cookie_enabled: 'true',
    screen_width: '1920',
    screen_height: '1080',
    browser_language: 'zh-CN',
    browser_platform: 'Win32',
    browser_name: 'Chrome',
    browser_version: '120.0.0.0',
    browser_online: 'true',
    engine_name: 'Blink',
    engine_version: '120.0.0.0',
    os_name: 'Windows',
    os_version: '10',
    cpu_core_num: '16',
    device_memory: '8',
    platform: 'PC',
    downlink: '10',
    effective_type: '4g',
    round_trip_time: '50',
    webid: generateWebId(),
  });

  return `https://www.douyin.com/aweme/v1/web/aweme/post/?${params.toString()}`;
};

const buildHeaders = (secUid) => ({
  authority: 'www.douyin.com',
  accept: 'application/json, text/plain, */*',
  'accept-encoding': 'gzip, deflate',
  'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
  'cache-control': 'no-cache',
  pragma: 'no-cache',
  referer: `https://www.douyin.com/user/${secUid}`,
  'sec-ch-ua': '"Not_A Brand";v="8", "Chromium";v="120", "Google Chrome";v="120"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"Windows"',
  'sec-fetch-dest': 'empty',
  'sec-fetch-mode': 'cors',
  'sec-fetch-site': 'same-origin',
  'user-agent': DEFAULT_UA,
  cookie: DEFAULT_COOKIE,
});

const ensureHttps = (url) => {
  if (!url) return '';
  return url.replace(/^http:\/\//i, 'https://');
};

const pickVideoUrl = (aweme) => {
  if (aweme?.video?.play_addr?.url_list?.[0]) return aweme.video.play_addr.url_list[0];
  const br = Array.isArray(aweme?.video?.bit_rate) ? aweme.video.bit_rate : [];
  for (const item of br) {
    if (item?.play_addr?.url_list?.[0]) return item.play_addr.url_list[0];
  }
  return '';
};

const parseAwemeItem = (aweme, index) => {
  const item = {
    index: index + 1,
    aweme_id: aweme?.aweme_id || '',
    desc: aweme?.desc || '',
    create_time: aweme?.create_time ? new Date(aweme.create_time * 1000).toISOString().replace('T', ' ').slice(0, 19) : '',
    share_url: aweme?.aweme_id ? `https://www.douyin.com/video/${aweme.aweme_id}` : '',
  };

  if (aweme?.author) {
    item.author = aweme.author.nickname || '';
    item.author_uid = aweme.author.uid || '';
    item.author_sec_uid = aweme.author.sec_uid || '';
  }

  const isImage = Array.isArray(aweme?.images) && aweme.images.length;
  item.type = isImage ? 'image' : 'video';

  if (isImage) {
    item.images = [];
    aweme.images.forEach((img) => {
      const u = img?.url_list?.[0];
      if (u) item.images.push(ensureHttps(u));
    });
    item.cover = item.images[0] || '';
  } else {
    item.cover = ensureHttps(aweme?.video?.cover?.url_list?.[0] || '');
    item.url = ensureHttps(pickVideoUrl(aweme).replace('playwm', 'play'));
    if (aweme?.video?.duration) item.duration = aweme.video.duration / 1000;
  }

  if (aweme?.music) {
    item.music_title = aweme.music.title || '';
    item.music_author = aweme.music.author || '';
    item.music_url = ensureHttps(aweme?.music?.play_url?.url_list?.[0] || '');
  }

  if (aweme?.statistics) {
    const s = aweme.statistics;
    item.statistics = {
      digg_count: s.digg_count || 0,
      comment_count: s.comment_count || 0,
      share_count: s.share_count || 0,
      collect_count: s.collect_count || 0,
      play_count: s.play_count || 0,
    };
  }

  if (Array.isArray(aweme?.text_extra)) {
    item.hashtags = aweme.text_extra.map((t) => t?.hashtag_name).filter(Boolean);
  }

  return item;
};

export const parseDyzy = async (inputUrl, options = {}) => {
  const secUid = options?.id || (await extractSecUid(inputUrl || ''));
  if (!secUid) {
    throw new Error('请提供有效的链接(url)或ID(id)');
  }

  const count = Number(options?.count || 18);
  if (!Number.isFinite(count) || count <= 0) {
    throw new Error('count 参数无效');
  }

  const headers = buildHeaders(secUid);

  const allItems = [];
  let maxCursor = 0;
  let hasMore = true;
  let page = 0;
  let maxPages = Math.ceil(count / 18);
  if (maxPages > 50) maxPages = 50;

  while (hasMore && allItems.length < count && page < maxPages) {
    page += 1;
    const pageCount = Math.min(18, count - allItems.length);
    const url = buildApiUrl(secUid, maxCursor, pageCount);
    debugLog('request', { url, page, maxCursor, pageCount });

    const resp = await axios.get(url, {
      timeout: 30000,
      headers,
      decompress: true,
      validateStatus: (s) => s >= 200 && s < 500,
    });

    if (resp.status !== 200) {
      throw new Error(`请求失败: HTTP ${resp.status}`);
    }

    const data = resp.data;
    if (!data || !Array.isArray(data?.aweme_list)) {
      throw new Error('数据解析失败');
    }

    allItems.push(...data.aweme_list);
    hasMore = data?.has_more === 1;
    if (hasMore && Number.isFinite(Number(data?.max_cursor))) {
      maxCursor = Number(data.max_cursor);
    } else {
      break;
    }

    await new Promise((r) => setTimeout(r, 350));
  }

  const parsed = allItems.slice(0, count).map((a, idx) => parseAwemeItem(a, idx));
  return {
    sec_uid: secUid,
    data: parsed,
    pagination: {
      total: allItems.length,
      has_more: hasMore,
    },
  };
};
