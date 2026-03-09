import axios from 'axios';
import crypto from 'crypto';

const DEFAULT_UA =
  process.env.WYY_USER_AGENT ||
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 NeteaseMusicDesktop/2.10.2.200154';

const DEFAULT_COOKIE = process.env.WYY_COOKIE || 'MUSIC_U=;os=pc;appver=8.9.75;';

const isDebug = () => process.env.DEBUG_WYY === '1';
const debugLog = (label, payload) => {
  if (!isDebug()) return;
  console.info(`[wyy-debug] ${label}`, payload);
};

const parseCookie = (text = '') => {
  const map = {};
  (text || '')
    .split(';')
    .map((x) => x.trim())
    .filter(Boolean)
    .forEach((pair) => {
      const idx = pair.indexOf('=');
      if (idx <= 0) return;
      const k = pair.slice(0, idx).trim();
      const v = pair.slice(idx + 1).trim();
      if (!k) return;
      map[k] = v;
    });
  return map;
};

const cookieObjectToHeader = (obj) =>
  Object.entries(obj)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');

const followRedirect = async (inputUrl) => {
  if (!inputUrl) return '';
  let current = inputUrl;
  for (let i = 0; i < 6; i += 1) {
    const resp = await axios.get(current, {
      maxRedirects: 0,
      timeout: 10000,
      validateStatus: (s) => s >= 200 && s < 400,
      headers: { 'User-Agent': DEFAULT_UA },
    });
    if (resp.status >= 300 && resp.status < 400 && resp.headers.location) {
      current = new URL(resp.headers.location, current).toString();
      continue;
    }
    break;
  }
  return current;
};

const extractId = async (input = '') => {
  const raw = (input || '').trim();
  if (/^\d+$/.test(raw)) return raw;

  if (raw.includes('163cn.tv')) {
    const loc = await followRedirect(raw);
    return extractId(loc);
  }

  try {
    const u = new URL(raw);
    const id = u.searchParams.get('id');
    if (id) return id;
  } catch {
    return '';
  }

  return '';
};

const md5Hex = (text) => crypto.createHash('md5').update(text, 'utf8').digest('hex');

const aesEcbHex = (plain, key) => {
  const cipher = crypto.createCipheriv('aes-128-ecb', Buffer.from(key, 'utf8'), null);
  cipher.setAutoPadding(true);
  const encrypted = Buffer.concat([cipher.update(Buffer.from(plain, 'utf8')), cipher.final()]);
  return encrypted.toString('hex');
};

const formatSize = (value) => {
  const v = Number(value) || 0;
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let cur = v;
  for (let i = 0; i < units.length; i += 1) {
    if (cur / 1024 < 1) return `${cur.toFixed(2)}${units[i]}`;
    cur /= 1024;
  }
  return `${cur.toFixed(2)}PB`;
};

const levelName = (level) => {
  const map = {
    standard: '标准音质',
    exhigh: '极高音质',
    lossless: '无损音质',
    hires: 'Hires音质',
    sky: '沉浸环绕声',
    jyeffect: '高清环绕声',
    jymaster: '超清母带',
  };
  return map[level] || '未知音质';
};

const urlV1 = async (id, level, cookieHeader) => {
  const apiUrl = 'https://interface3.music.163.com/eapi/song/enhance/player/url/v1';
  const AES_KEY = 'e82ckenh8dichen8';

  const config = {
    os: 'pc',
    appver: '',
    osver: '',
    deviceId: 'pyncm!',
    requestId: String(20000000 + Math.floor(Math.random() * 10000000)),
  };

  const payload = {
    ids: [Number(id)],
    level,
    encodeType: 'flac',
    header: JSON.stringify(config),
  };

  if (level === 'sky') {
    payload.immerseType = 'c51';
  }

  const url2 = '/api/song/enhance/player/url/v1';
  const digest = md5Hex(`nobody${url2}use${JSON.stringify(payload)}md5forencrypt`);
  const params = `${url2}-36cd479b6b5-${JSON.stringify(payload)}-36cd479b6b5-${digest}`;
  const enc = aesEcbHex(params, AES_KEY);

  const form = new URLSearchParams({ params: enc });
  const resp = await axios.post(apiUrl, form.toString(), {
    timeout: 15000,
    headers: {
      'User-Agent': DEFAULT_UA,
      Cookie: cookieHeader,
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json,text/plain,*/*',
    },
  });
  return resp.data;
};

const nameV1 = async (id) => {
  const apiUrl = 'https://interface3.music.163.com/api/v3/song/detail';
  const form = new URLSearchParams({ c: JSON.stringify([{ id: Number(id), v: 0 }]) });
  const resp = await axios.post(apiUrl, form.toString(), {
    timeout: 15000,
    headers: {
      'User-Agent': DEFAULT_UA,
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json,text/plain,*/*',
    },
  });
  return resp.data;
};

const lyricV1 = async (id, cookieHeader) => {
  const apiUrl = 'https://interface3.music.163.com/api/song/lyric';
  const form = new URLSearchParams({
    id: String(id),
    cp: 'false',
    tv: '0',
    lv: '0',
    rv: '0',
    kv: '0',
    yv: '0',
    ytv: '0',
    yrv: '0',
  });

  const resp = await axios.post(apiUrl, form.toString(), {
    timeout: 15000,
    headers: {
      'User-Agent': DEFAULT_UA,
      Cookie: cookieHeader,
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json,text/plain,*/*',
    },
  });
  return resp.data;
};

export const parseWyy = async (input, options = {}) => {
  const id = await extractId(input || '');
  if (!id) throw new Error('必须提供 ids 或 url 参数');

  const level = (options?.level || 'standard').toString();

  const baseCookies = { os: 'pc', appver: '', osver: '', deviceId: 'pyncm!' };
  const userCookies = parseCookie(DEFAULT_COOKIE);
  const cookieHeader = cookieObjectToHeader({ ...baseCookies, ...userCookies });

  debugLog('request', { id, level });

  const urlv1 = await urlV1(id, level, cookieHeader);
  const songId = urlv1?.data?.[0]?.id;
  if (!songId) throw new Error('信息获取不完整');

  const namev1 = await nameV1(songId);
  const lyricv1 = await lyricV1(songId, cookieHeader);

  const songUrl = urlv1?.data?.[0]?.url;
  if (!songUrl) throw new Error('信息获取不完整');

  const song = namev1?.songs?.[0] || {};
  const songName = song?.name || '';
  const songPicUrl = song?.al?.picUrl || '';
  const songAlname = song?.al?.name || '';

  const arList = Array.isArray(song?.ar) ? song.ar : [];
  const songArname = arList.map((a) => a?.name).filter(Boolean).join('/');

  return {
    status: 200,
    name: songName,
    pic: songPicUrl,
    ar_name: songArname,
    al_name: songAlname,
    level: levelName(urlv1?.data?.[0]?.level),
    size: formatSize(urlv1?.data?.[0]?.size),
    url: songUrl.replace('http://', 'https://'),
    lyric: lyricv1?.lrc?.lyric || '',
    tlyric: lyricv1?.tlyric?.lyric || null,
  };
};
