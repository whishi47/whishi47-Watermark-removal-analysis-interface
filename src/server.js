import 'dotenv/config';
import axios from 'axios';
import cors from 'cors';
import express from 'express';
import { parseXhs } from './xiaohongshu.js';
import { parseDouyin } from './douyin.js';
import { parseKuaishou } from './kuaishou.js';
import { parseWeibo } from './weibo.js';
import { parseBilibili } from './bilibili.js';
import { parseToutiao } from './toutiao.js';
import { parsePipixia } from './pipixia.js';
import { parsePipigx } from './pipigx.js';
import { parseZuiyou } from './zuiyou.js';
import { parseDyMusic } from './dymusic.js';
import { parseDyzy } from './dyzy.js';
import { parseWeiboV } from './weibo_v.js';
import { parseWyy } from './wyy.js';

const app = express();
const PORT = Number(process.env.PORT || 8080);

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

const output = (code, msg, data = {}) => ({ code, msg, data });

app.get('/health', (req, res) => {
  res.json(output(200, 'ok', { timestamp: Date.now() }));
});

app.get('/api/xiaohongshu/xhsjx.php', async (req, res) => {
  const url = (req.query.url || '').toString();
  if (!url) return res.json(output(400, '请输入小红书链接'));
  try {
    const data = await parseXhs(url);
    if (!data) return res.json(output(404, '解析失败，未找到有效内容'));
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.post('/api/xiaohongshu/xhsjx.php', async (req, res) => {
  const url = (req.body.url || '').toString();
  if (!url) return res.json(output(400, '请输入小红书链接'));
  try {
    const data = await parseXhs(url);
    if (!data) return res.json(output(404, '解析失败，未找到有效内容'));
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.get('/api/douyin/douyin.php', async (req, res) => {
  const url = (req.query.url || '').toString();
  if (!url) return res.json(output(400, '请输入抖音链接'));
  try {
    const data = await parseDouyin(url);
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.post('/api/douyin/douyin.php', async (req, res) => {
  const url = (req.body.url || '').toString();
  if (!url) return res.json(output(400, '请输入抖音链接'));
  try {
    const data = await parseDouyin(url);
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.get('/api/kuaishou/ksjx.php', async (req, res) => {
  const url = (req.query.url || '').toString();
  if (!url) return res.json(output(400, '请输入快手链接'));
  try {
    const data = await parseKuaishou(url);
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.post('/api/kuaishou/ksjx.php', async (req, res) => {
  const url = (req.body.url || '').toString();
  if (!url) return res.json(output(400, '请输入快手链接'));
  try {
    const data = await parseKuaishou(url);
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.get('/api/weibo.php', async (req, res) => {
  const url = (req.query.url || '').toString();
  if (!url) return res.json(output(400, '请输入微博链接'));
  try {
    const data = await parseWeibo(url);
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.post('/api/weibo.php', async (req, res) => {
  const url = (req.body.url || '').toString();
  if (!url) return res.json(output(400, '请输入微博链接'));
  try {
    const data = await parseWeibo(url);
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.get('/api/bilibili/bilibili.php', async (req, res) => {
  const url = (req.query.url || '').toString();
  if (!url) return res.json(output(400, '请输入B站链接'));
  try {
    const data = await parseBilibili(url);
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.post('/api/bilibili/bilibili.php', async (req, res) => {
  const url = (req.body.url || '').toString();
  if (!url) return res.json(output(400, '请输入B站链接'));
  try {
    const data = await parseBilibili(url);
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.get('/api/ppxia.php', async (req, res) => {
  const url = (req.query.url || '').toString();
  if (!url) return res.json(output(400, '请输入皮皮虾链接'));
  try {
    const data = await parsePipixia(url);
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.post('/api/ppxia.php', async (req, res) => {
  const url = (req.body.url || '').toString();
  if (!url) return res.json(output(400, '请输入皮皮虾链接'));
  try {
    const data = await parsePipixia(url);
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.get('/api/pipigx.php', async (req, res) => {
  const url = (req.query.url || '').toString();
  if (!url) return res.json(output(400, '请输入皮皮搞笑链接'));
  try {
    const data = await parsePipigx(url);
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.post('/api/pipigx.php', async (req, res) => {
  const url = (req.body.url || '').toString();
  if (!url) return res.json(output(400, '请输入皮皮搞笑链接'));
  try {
    const data = await parsePipigx(url);
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.get('/api/zuiyou.php', async (req, res) => {
  const url = (req.query.url || '').toString();
  if (!url) return res.json(output(400, '请输入最右链接'));
  try {
    const data = await parseZuiyou(url);
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.post('/api/zuiyou.php', async (req, res) => {
  const url = (req.body.url || '').toString();
  if (!url) return res.json(output(400, '请输入最右链接'));
  try {
    const data = await parseZuiyou(url);
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.get('/api/toutiao.php', async (req, res) => {
  const url = (req.query.url || '').toString();
  if (!url) return res.json(output(400, '请输入头条链接'));
  try {
    const data = await parseToutiao(url);
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.post('/api/toutiao.php', async (req, res) => {
  const url = (req.body.url || '').toString();
  if (!url) return res.json(output(400, '请输入头条链接'));
  try {
    const data = await parseToutiao(url);
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.get('/api/dymusic.php', async (req, res) => {
  const url = (req.query.url || '').toString();
  if (!url) return res.json({ code: 404, msg: '请补全参数' });
  try {
    const data = await parseDyMusic(url);
    return res.json({
      ...data,
      core: '抖音汽水音乐解析',
      copyright: '接口编写:JH-Ahua 接口编写:JH-Ahua 2025-4-20',
    });
  } catch (error) {
    return res.json({ code: 404, msg: error.message || '请求失败' });
  }
});

app.post('/api/dymusic.php', async (req, res) => {
  const url = (req.body.url || '').toString();
  if (!url) return res.json({ code: 404, msg: '请补全参数' });
  try {
    const data = await parseDyMusic(url);
    return res.json({
      ...data,
      core: '抖音汽水音乐解析',
      copyright: '接口编写:JH-Ahua 接口编写:JH-Ahua 2025-4-20',
    });
  } catch (error) {
    return res.json({ code: 404, msg: error.message || '请求失败' });
  }
});

app.get('/api/dyzy/dyzy.php', async (req, res) => {
  const url = (req.query.url || '').toString();
  const id = (req.query.id || '').toString();
  const count = Number(req.query.count || 18);
  if (!url && !id) return res.json({ code: 400, msg: '请提供有效的链接(url)或ID(id)' });
  try {
    const parsed = await parseDyzy(url, { id, count });
    return res.json({ code: 200, msg: 'success', data: parsed.data, pagination: parsed.pagination });
  } catch (error) {
    return res.json({ code: 500, msg: 'error', error: error.message || '请求失败' });
  }
});

app.post('/api/dyzy/dyzy.php', async (req, res) => {
  const url = (req.body.url || '').toString();
  const id = (req.body.id || '').toString();
  const count = Number(req.body.count || 18);
  if (!url && !id) return res.json({ code: 400, msg: '请提供有效的链接(url)或ID(id)' });
  try {
    const parsed = await parseDyzy(url, { id, count });
    return res.json({ code: 200, msg: 'success', data: parsed.data, pagination: parsed.pagination });
  } catch (error) {
    return res.json({ code: 500, msg: 'error', error: error.message || '请求失败' });
  }
});

app.get('/api/weibo_v.php', async (req, res) => {
  const url = (req.query.url || '').toString();
  if (!url) return res.json(output(400, '请输入微博链接'));
  try {
    const proxyPrefix = `${req.protocol}://${req.get('host')}/api/svproxyurl.php`;
    const data = await parseWeiboV(url, { proxyPrefix });
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.post('/api/weibo_v.php', async (req, res) => {
  const url = (req.body.url || '').toString();
  if (!url) return res.json(output(400, '请输入微博链接'));
  try {
    const proxyPrefix = `${req.protocol}://${req.get('host')}/api/svproxyurl.php`;
    const data = await parseWeiboV(url, { proxyPrefix });
    return res.json(output(200, '解析成功', data));
  } catch (error) {
    return res.json(output(500, error.message || '请求失败'));
  }
});

app.all('/api/wyy.py', async (req, res) => {
  const params = req.method === 'GET' ? req.query : req.body;
  const ids = (params.ids || '').toString();
  const url = (params.url || '').toString();
  const level = (params.level || '').toString();
  const type = (params.type || '').toString();

  if (!ids && !url) {
    return res.status(400).json({ error: '必须提供 ids 或 url 参数' });
  }
  if (!level) {
    return res.status(400).json({ error: 'level参数为空' });
  }
  if (!type) {
    return res.status(400).json({ error: 'type参数为空' });
  }

  try {
    const data = await parseWyy(ids || url, { level });
    if (type === 'down') {
      return res.redirect(data.url);
    }
    if (type === 'text') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(
        `歌曲名称：${data.name}<br>歌曲图片：${data.pic}<br>歌手：${data.ar_name}<br>歌曲专辑：${data.al_name}<br>歌曲音质：${data.level}<br>歌曲大小：${data.size}<br>音乐地址：${data.url}`
      );
    }
    return res.json(data);
  } catch (error) {
    return res.status(400).json({ status: 400, msg: error.message || '解析失败' });
  }
});

app.all('/api/svproxyurl.php', async (req, res) => {
  const params = req.method === 'GET' ? req.query : req.body;
  const proxyurl = (params.proxyurl || '').toString();
  const type = ((params.type || 'douyin') + '').toLowerCase();
  if (!proxyurl) {
    return res.status(400).json({ error: '参数proxyurl不能为空', code: 400 });
  }

  let realUrl = '';
  try {
    realUrl = Buffer.from(proxyurl, 'base64').toString('utf8');
  } catch {
    realUrl = '';
  }

  if (!realUrl || !/^https?:\/\//i.test(realUrl)) {
    return res.status(400).json({ code: 400, msg: '无效的视频URL' });
  }

  const referer = type === 'weibo' ? 'https://weibo.com/' : 'https://douyin.com/';
  const ua =
    process.env.SVPROXY_USER_AGENT ||
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

  try {
    const upstream = await axios.get(realUrl, {
      responseType: 'stream',
      timeout: 300000,
      maxRedirects: 5,
      validateStatus: (s) => s >= 200 && s < 500,
      headers: {
        'User-Agent': ua,
        Accept: 'video/mp4,video/x-m4v,video/*;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9',
        Connection: 'keep-alive',
        Referer: referer,
      },
    });

    if (upstream.status >= 400) {
      return res.status(upstream.status).json({ code: upstream.status, msg: `请求失败，HTTP状态码: ${upstream.status}` });
    }

    const contentType = upstream.headers['content-type'] || 'application/octet-stream';
    const contentLength = upstream.headers['content-length'];

    res.setHeader('Content-Type', contentType);
    if (contentLength) res.setHeader('Content-Length', contentLength);
    res.setHeader('Content-Transfer-Encoding', 'binary');
    res.setHeader('Expires', '0');
    res.setHeader('Cache-Control', 'must-revalidate');
    res.setHeader('Pragma', 'public');
    const disposition = contentType.startsWith('image/') ? 'inline' : 'attachment';
    res.setHeader('Content-Disposition', `${disposition}; filename="${type}_${Date.now()}"`);

    upstream.data.pipe(res);
    return;
  } catch (error) {
    const code = error.response?.status || 500;
    const msg = error.message || '视频传输失败';
    if (!res.headersSent) {
      return res.status(code).json({ code, msg });
    }
  }
});

const parsers = {
  xiaohongshu: parseXhs,
  douyin: parseDouyin,
  kuaishou: parseKuaishou,
  weibo: parseWeibo,
  bilibili: parseBilibili,
  toutiao: parseToutiao,
  pipixia: parsePipixia,
  pipigx: parsePipigx,
  zuiyou: parseZuiyou,
  dymusic: parseDyMusic,
  dyzy: (url, payload) => parseDyzy(url, payload || {}),
  weibo_v: (url, payload) => parseWeiboV(url, payload || {}),
  wyy: (url, payload) => parseWyy(url, { level: (payload?.level || 'standard').toString() }),
};

app.post('/app/media/parse', async (req, res) => {
  const payload = req.body || {};
  const { url, platform } = payload;
  const normalizedPlatform = (platform || '').toString().toLowerCase();

  let normalizedUrl = (url || '').toString();
  if (!normalizedUrl && normalizedPlatform === 'dyzy') {
    normalizedUrl = (payload.id || '').toString();
  }
  if (!normalizedUrl && normalizedPlatform === 'wyy') {
    normalizedUrl = (payload.ids || '').toString();
  }

  if (normalizedPlatform === 'weibo_v' && !payload.proxyPrefix) {
    payload.proxyPrefix = `${req.protocol}://${req.get('host')}/api/svproxyurl.php`;
  }

  if (!normalizedUrl) {
    return res.json({ code: 400, message: 'URL_REQUIRED' });
  }

  const parser = parsers[normalizedPlatform] || parsers.xiaohongshu;
  if (!parser) {
    return res.json({ code: 400, message: 'UNSUPPORTED_PLATFORM' });
  }

  try {
    const data = await parser(normalizedUrl, payload);
    if (!data) {
      return res.json({ code: 404, message: 'PARSE_FAILED' });
    }
    return res.json({ code: 200, data });
  } catch (error) {
    return res.json({ code: 500, message: error.message || 'SERVER_ERROR' });
  }
});

app.listen(PORT, () => {
  console.log(`backend_node listening on http://127.0.0.1:${PORT}`);
});
