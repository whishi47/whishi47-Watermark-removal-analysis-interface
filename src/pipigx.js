import axios from 'axios';

const isDebug = () => process.env.DEBUG_PIPIGX === '1';
const debugLog = (label, payload) => {
  if (!isDebug()) return;
  console.info(`[pipigx-debug] ${label}`, payload);
};

const extractPidMid = (inputUrl) => {
  try {
    const u = new URL(inputUrl);
    const pid = u.searchParams.get('pid');
    const mid = u.searchParams.get('mid');
    return { pid, mid };
  } catch {
    return { pid: null, mid: null };
  }
};

export const parsePipigx = async (inputUrl) => {
  if (!inputUrl) throw new Error('请输入皮皮搞笑链接');
  const normalized = inputUrl.trim();
  const { pid, mid } = extractPidMid(normalized);
  if (!pid || !mid) {
    throw new Error('提取参数出错');
  }

  const apiurl = 'https://h5.pipigx.com/ppapi/share/fetch_content';
  const payload = {
    pid: Number(pid),
    mid: Number(mid),
    type: 'post',
  };

  debugLog('request', { apiurl, payload });

  const resp = await axios.post(apiurl, payload, {
    timeout: 15000,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
  });

  const decoded = resp.data;
  const post = decoded?.data?.post;
  if (!post) {
    throw new Error('响应中缺少 data.post 字段');
  }

  const videos = Array.isArray(post?.videos) ? post.videos : [];
  const first = videos[0] || {};

  const title = post?.content || '';
  const cover = first?.thumb ? `https://file.ippzone.com/img/frame/id/${first.thumb}` : '';
  const video = first?.url || '';

  return {
    title,
    cover,
    video,
    url: video,
  };
};
