import axios from 'axios';
import JSON5 from 'json5';

const DEFAULT_UA =
  process.env.XHS_USER_AGENT ||
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36 Edg/122.0.0.0';

const BACKUP_UA =
  process.env.XHS_BACKUP_USER_AGENT ||
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36 EdgA/143.0.0.0';

const DEFAULT_COOKIE = process.env.XHS_COOKIE || '';

const isDebug = () => process.env.DEBUG_XHS === '1';
const debugLog = (label, payload) => {
  if (!isDebug()) return;
  console.info(`[xhs-debug] ${label}`, payload);
};

const preview = (text = '', n = 180) =>
  (text || '').replace(/\s+/g, ' ').slice(0, n).trim();

const toAbsoluteUrl = (maybeUrl, baseUrl) => {
  if (!maybeUrl) return '';
  try {
    return new URL(maybeUrl, baseUrl).toString();
  } catch {
    return maybeUrl;
  }
};

const extractId = (url = '') => {
  const patterns = [
    /discovery\/item\/([a-zA-Z0-9]+)/,
    /explore\/([a-zA-Z0-9]+)/,
    /item\/([a-zA-Z0-9]+)/,
    /note\/([a-zA-Z0-9]+)/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m && m[1]) return m[1];
  }
  return '';
};

const extractInitialStateFromDecode = (html = '') => {
  const re = /window\.__INITIAL_STATE__\s*=\s*JSON\.parse\(\s*decodeURIComponent\(\s*['"]([^'"]+)['"]\s*\)\s*\)/;
  const match = html.match(re);
  if (!match || !match[1]) return null;
  try {
    return JSON.parse(decodeURIComponent(match[1]));
  } catch {
    return null;
  }
};

const mergeCookie = (baseCookie = '', setCookieHeader) => {
  const map = new Map();
  const addPair = (pair) => {
    const idx = pair.indexOf('=');
    if (idx <= 0) return;
    const k = pair.slice(0, idx).trim();
    const v = pair.slice(idx + 1).trim();
    if (!k) return;
    map.set(k, v);
  };

  const base = (baseCookie || '').split(';');
  base.forEach((part) => {
    const trimmed = part.trim();
    if (!trimmed) return;
    addPair(trimmed);
  });

  const list = Array.isArray(setCookieHeader) ? setCookieHeader : setCookieHeader ? [setCookieHeader] : [];
  list.forEach((line) => {
    const first = (line || '').split(';')[0].trim();
    if (!first) return;
    addPair(first);
  });

  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
};

const getRealUrl = async (url) => {
  if (!url) return '';
  let current = url;
  for (let i = 0; i < 6; i += 1) {
    debugLog('short/redirect request', { current });
    const resp = await axios.get(current, {
      maxRedirects: 0,
      timeout: 10000,
      validateStatus: (s) => s >= 200 && s < 400,
      headers: {
        'User-Agent': DEFAULT_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        Connection: 'keep-alive',
      },
    });

    if (resp.status >= 300 && resp.status < 400 && resp.headers.location) {
      const next = toAbsoluteUrl(resp.headers.location, current);
      debugLog('redirect', { status: resp.status, location: resp.headers.location, next });
      current = next;
      if (extractId(current)) return current;
      continue;
    }

    return current;
  }
  return current;
};

const requestHtml = async (url, { userAgent = DEFAULT_UA } = {}) => {
  let cookie = DEFAULT_COOKIE;
  let current = url;

  for (let i = 0; i < 6; i += 1) {
    debugLog('html request', { current, userAgent: userAgent.slice(0, 40) });
    const resp = await axios.get(current, {
      maxRedirects: 0,
      timeout: 15000,
      validateStatus: (s) => s >= 200 && s < 400,
      headers: {
        'User-Agent': userAgent,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8,en-GB;q=0.7,en-US;q=0.6',
        Connection: 'keep-alive',
        Cookie: cookie,
      },
    });

    cookie = mergeCookie(cookie, resp.headers['set-cookie']);

    if (resp.status >= 300 && resp.status < 400 && resp.headers.location) {
      current = toAbsoluteUrl(resp.headers.location, current);
      continue;
    }

    const finalUrl = resp.request?.res?.responseUrl || current;
    const html = typeof resp.data === 'string' ? resp.data : JSON.stringify(resp.data || {});
    debugLog('html response', { status: resp.status, finalUrl, htmlLength: html.length, snippet: preview(html) });
    return { html, finalUrl };
  }

  const finalResp = await axios.get(current, {
    timeout: 15000,
    headers: {
      'User-Agent': userAgent,
      Cookie: cookie,
    },
  });
  return {
    html: typeof finalResp.data === 'string' ? finalResp.data : JSON.stringify(finalResp.data || {}),
    finalUrl: finalResp.request?.res?.responseUrl || current,
  };
};

const isRiskControlPage = (finalUrl = '', html = '') => {
  const urlText = (finalUrl || '').toString();
  const body = (html || '').toString();
  if (/\/404\b/.test(urlText) && /errorCode=-?\d+/.test(urlText)) return true;
  if (body.includes('errorCode=-510001')) return true;
  if (body.includes('抱歉，出错了')) return true;
  return false;
};

const extractInitialStateObjectString = (html = '') => {
  const marker = 'window.__INITIAL_STATE__';
  const idx = html.indexOf(marker);
  if (idx < 0) return '';

  const eqIdx = html.indexOf('=', idx);
  if (eqIdx < 0) return '';

  const startIdx = html.indexOf('{', eqIdx);
  if (startIdx < 0) return '';

  let depth = 0;
  let inString = false;
  let stringQuote = '';
  let escaped = false;

  for (let i = startIdx; i < html.length; i += 1) {
    const ch = html[i];

    if (inString) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === stringQuote) {
        inString = false;
        stringQuote = '';
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      inString = true;
      stringQuote = ch;
      continue;
    }

    if (ch === '{') {
      depth += 1;
      continue;
    }
    if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return html.slice(startIdx, i + 1);
      }
    }
  }

  return '';
};

const extractJson = (html = '', id = '') => {
  let state = extractInitialStateFromDecode(html);
  if (!state) {
    const rawObject = extractInitialStateObjectString(html);
    if (!rawObject) return null;

    const normalized = rawObject
      .replace(/\bundefined\b/g, 'null')
      .replace(/\bvoid 0\b/g, 'null');

    try {
      state = JSON5.parse(normalized);
    } catch {
      return null;
    }
  }

  const note = state?.note?.noteDetailMap?.[id]?.note || state?.noteData?.data?.noteData || null;
  if (!note) return null;
  return formatNoteData(note);
};

const processImageUrl = (url = '') => {
  if (!url) return '';

  const m1 = url.match(/\/([a-zA-Z0-9_]+)\/([a-zA-Z0-9]+)!/);
  if (m1) {
    const dir = m1[1];
    if (!/^[a-f0-9]{32}$/.test(dir) && !/^\d+$/.test(dir)) {
      return `https://sns-img-hw.xhscdn.com/${dir}/${m1[2]}?imageView2/2/w/1080/format/jpg`;
    }
  }

  const m2 = url.match(/(notes_pre_post|spectrum|notes_uhdr)\/([a-zA-Z0-9]+)/);
  if (m2) {
    return `https://sns-img-hw.xhscdn.com/${m2[1]}/${m2[2]}?imageView2/2/w/1080/format/jpg`;
  }

  const m3 = url.match(/\/([a-zA-Z0-9]+)!/);
  if (m3) {
    return `https://ci.xiaohongshu.com/${m3[1]}?imageView2/2/w/1080/format/jpg`;
  }

  return url;
};

const formatNoteData = (note) => {
  let type = note?.type || 'unknown';
  if (type === 'normal') type = 'image';

  const imageList = Array.isArray(note?.imageList) ? note.imageList : [];

  let coverUrl =
    imageList?.[0]?.urlDefault || imageList?.[0]?.urlPre || note?.cover?.url || '';

  if (!coverUrl && note?.cover?.fileId) {
    coverUrl = `https://sns-img-hw.xhscdn.com/${note.cover.fileId}?imageView2/2/w/1080/format/jpg`;
  }

  const result = {
    type,
    title: note?.title || '',
    desc: note?.desc || '',
    author: {
      name: note?.user?.nickname || '',
      id: note?.user?.userId || '',
      avatar: note?.user?.avatar || '',
    },
    cover: processImageUrl(coverUrl),
    url: null,
    images: [],
    live_photo: [],
  };

  if (result.type === 'video') {
    const streams = [];

    const pushStreamList = (codec, list) => {
      if (!Array.isArray(list)) return;
      list.forEach((s) => {
        if (!s) return;
        streams.push({ ...s, _codec: codec });
      });
    };

    pushStreamList('h265', note?.video?.media?.stream?.h265);
    pushStreamList('h264', note?.video?.media?.stream?.h264);

    if (streams.length) {
      streams.sort((a, b) => {
        const codecA = a._codec || '';
        const codecB = b._codec || '';
        if (codecA !== codecB) {
          if (codecA === 'h265') return -1;
          if (codecB === 'h265') return 1;
        }
        const bitrateA = a.avgBitrate ?? a.videoBitrate ?? 0;
        const bitrateB = b.avgBitrate ?? b.videoBitrate ?? 0;
        return bitrateB - bitrateA;
      });

      result.url = streams[0]?.masterUrl || null;
      if (streams.length > 1) {
        result.video_backup = streams[1]?.masterUrl || null;
      }
    }

    if (!result.url && note?.video?.consumer?.originVideoKey) {
      result.url = `http://sns-video-bd.xhscdn.com/${note.video.consumer.originVideoKey}`;
    }
  }

  if (imageList.length) {
    imageList.forEach((img) => {
      if (img?.urlDefault) result.images.push(processImageUrl(img.urlDefault));
      else if (img?.urlPre) result.images.push(processImageUrl(img.urlPre));

      let liveVideoUrl = null;
      if (img?.stream?.h264?.[0]?.masterUrl) liveVideoUrl = img.stream.h264[0].masterUrl;
      else if (img?.stream?.h265?.[0]?.masterUrl) liveVideoUrl = img.stream.h265[0].masterUrl;

      if (liveVideoUrl) {
        result.live_photo.push({
          image: processImageUrl(img?.urlDefault || img?.urlPre || ''),
          video: liveVideoUrl,
        });
      }
    });

    if (result.live_photo.length) {
      result.type = 'live';
    }
  }

  return result;
};

export const parseXhs = async (inputUrl) => {
  if (!inputUrl) return null;

  const url = inputUrl.replace('xhs.com', 'xhslink.com');

  let realUrl = url;
  const host = (() => {
    try {
      return new URL(url).host;
    } catch {
      return '';
    }
  })();

  let id = '';
  if (host === 'www.xiaohongshu.com') {
    id = extractId(realUrl);
  } else {
    realUrl = await getRealUrl(realUrl);
    id = extractId(realUrl);
  }

  if (!id) {
    throw new Error(`链接格式错误，无法提取ID。处理后的链接: ${realUrl}`);
  }

  debugLog('parse start', { inputUrl, realUrl, id });

  const first = await requestHtml(realUrl, { userAgent: DEFAULT_UA });
  if (isRiskControlPage(first.finalUrl, first.html)) {
    throw new Error(`小红书访问受限/风控（可能需要更新Cookie或登录状态）：${first.finalUrl}`);
  }
  let data = extractJson(first.html, id);
  debugLog('initial_state parse', { ok: Boolean(data), finalUrl: first.finalUrl, hasInitialState: first.html.includes('window.__INITIAL_STATE__') });

  if (!data) {
    const retry = await requestHtml(realUrl, { userAgent: BACKUP_UA });
    if (isRiskControlPage(retry.finalUrl, retry.html)) {
      throw new Error(`小红书访问受限/风控（可能需要更新Cookie或登录状态）：${retry.finalUrl}`);
    }
    data = extractJson(retry.html, id);
    debugLog('retry parse', { ok: Boolean(data), finalUrl: retry.finalUrl, hasInitialState: retry.html.includes('window.__INITIAL_STATE__') });
  }

  if (!data) {
    let token = '';
    const m1 = first.html.match(/token=(.*?)&/);
    if (m1 && m1[1]) token = m1[1];
    if (!token) {
      const m2 = first.html.match(/"xsec_token"\s*:\s*"([^"]+)"/);
      if (m2 && m2[1]) token = m2[1];
    }

    if (token) {
      debugLog('token extracted', { tokenLength: token.length });
      const apiUrl = `https://www.xiaohongshu.com/discovery/item/${id}?app_platform=android&ignoreEngage=true&app_version=8.69.5&share_from_user_hidden=true&xsec_source=app_share&type=video&xsec_token=${encodeURIComponent(
        token
      )}`;
      const apiResp = await requestHtml(apiUrl, { userAgent: DEFAULT_UA });
      if (isRiskControlPage(apiResp.finalUrl, apiResp.html)) {
        throw new Error(`小红书访问受限/风控（可能需要更新Cookie或登录状态）：${apiResp.finalUrl}`);
      }
      data = extractJson(apiResp.html, id);
      debugLog('token api parse', { ok: Boolean(data), finalUrl: apiResp.finalUrl });
    }
  }

  debugLog('parse done', { ok: Boolean(data), type: data?.type });

  return data;
};
