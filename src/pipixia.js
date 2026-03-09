import axios from 'axios';

const DEFAULT_UA =
  process.env.PIPIXIA_USER_AGENT ||
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const isDebug = () => process.env.DEBUG_PIPIXIA === '1';
const debugLog = (label, payload) => {
  if (!isDebug()) return;
  console.info(`[pipixia-debug] ${label}`, payload);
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
  for (let i = 0; i < 10; i += 1) {
    debugLog('redirect', { current });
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

const extractCellId = (url = '') => {
  const match = url.match(/item\/([^?/#]+)/);
  return match?.[1] || '';
};

export const parsePipixia = async (inputUrl) => {
  if (!inputUrl) throw new Error('请输入皮皮虾链接');
  let url = inputUrl.trim();
  url = await followRedirect(url);
  url = await followRedirect(url);

  const cellId = extractCellId(url);
  if (!cellId) {
    throw new Error('无法从链接中提取视频ID');
  }

  const apiUrl = `https://h5.pipix.com/bds/cell/cell_h5_comment/?count=5&aid=1319&app_name=super&cell_id=${encodeURIComponent(
    cellId
  )}`;
  const resp = await axios.get(apiUrl, {
    timeout: 15000,
    headers: {
      'User-Agent': DEFAULT_UA,
      Accept: 'application/json,text/plain,*/*',
    },
  });

  const arr = resp.data;
  const comments = Array.isArray(arr?.data?.cell_comments) ? arr.data.cell_comments : [];
  const item = comments?.[1]?.comment_info?.item || comments?.[0]?.comment_info?.item;
  if (!item) {
    throw new Error('解析失败，未找到所需数据');
  }

  const videoUrl = item?.video?.video_high?.url_list?.[0]?.url || '';
  const cover = item?.cover?.url_list?.[0]?.url || '';
  const note = item?.note || {};
  const imgurl = [];
  if (Array.isArray(note?.multi_image)) {
    note.multi_image.forEach((img) => {
      const u = img?.url_list?.[0]?.url;
      if (u) imgurl.push(u);
    });
  }

  return {
    author: item?.author?.name || '',
    avatar: item?.author?.avatar?.download_list?.[0]?.url || '',
    title: item?.content || '',
    cover,
    url: videoUrl,
    imgurl,
    images: imgurl,
  };
};
