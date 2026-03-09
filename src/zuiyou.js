import axios from 'axios';

const isDebug = () => process.env.DEBUG_ZUIYOU === '1';
const debugLog = (label, payload) => {
  if (!isDebug()) return;
  console.info(`[zuiyou-debug] ${label}`, payload);
};

const DEFAULT_UA =
  process.env.ZUIYOU_USER_AGENT ||
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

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

const getParam = (url, key) => {
  try {
    const u = new URL(url);
    return u.searchParams.get(key);
  } catch {
    return null;
  }
};

export const parseZuiyou = async (inputUrl) => {
  if (!inputUrl) throw new Error('请输入最右链接');
  const normalized = inputUrl.trim();

  const withRedirect = await followRedirect(normalized);
  const pid = getParam(normalized, 'pid') || getParam(withRedirect, 'pid');
  const vidRaw = getParam(normalized, 'vid') || getParam(withRedirect, 'vid');

  if (!pid) throw new Error('找不到有效的pid参数（包括重定向后）');
  if (!vidRaw) throw new Error('找不到有效的vid参数（包括重定向后）');

  const vid = Number(vidRaw);
  if (!Number.isFinite(vid)) throw new Error('vid 参数无效');

  const apiUrl = 'https://share.xiaochuankeji.cn/planck/share/post/detail_h5';
  const requestData = {
    pid: Number(pid),
    h_av: '5.2.13.011',
  };

  debugLog('request', { apiUrl, requestData });

  const apiResp = await axios.post(apiUrl, requestData, {
    timeout: 15000,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': DEFAULT_UA,
    },
  });

  const data = apiResp.data;
  const post = data?.data?.post || {};
  const member = post?.member || {};
  const videos = post?.videos || [];
  const imgs0 = post?.imgs?.[0] || {};

  return {
    author: member?.name || '',
    avatar: member?.avatar_urls?.origin?.urls?.[0] || '',
    title: post?.content || '',
    cover: imgs0?.urls?.['540_webp']?.urls?.[0] || '',
    url: videos?.[vid]?.url || '',
  };
};
