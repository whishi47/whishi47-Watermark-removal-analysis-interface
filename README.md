<div align="center">
  <img width="108" alt="logo" src="https://img.jiuhunwl.cn/up/2025/05/23/68305545df6d7.png" />
  <h1>backend_node · 短视频去水印聚合解析服务</h1>
  <p><em>基于 Node.js/Express 的多平台无水印解析接口</em></p>
  <div>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="license" /></a>
    <img src="https://img.shields.io/badge/runtime-Node.js_18+-43853d?logo=node.js&logoColor=white" alt="node" />
    <img src="https://img.shields.io/badge/framework-Express-blue" alt="express" />
  </div>
</div>

## 目录

- [项目概览](#项目概览)
- [功能亮点](#功能亮点)
- [支持的平台](#支持的平台)
- [快速开始](#快速开始)
- [环境变量说明](#环境变量说明)
- [接口说明](#接口说明)
- [日志与调试](#日志与调试)
- [许可证](#许可证)

---

## 项目概览

`backend_node` 是一个聚合型短视频解析后端，核心逻辑位于 [`src/server.js`](./src/server.js)。服务使用 Express 搭建，针对 Douyin、Kuaishou、Xiaohongshu、Weibo、Bilibili 等平台分别实现了解析模块（位于 `src/*.js`），并通过统一的 `/app/media/parse` 入口对外提供 JSON API。

- 自动根据 `platform` 选择解析器，并支持小红书、抖音、网易云等平台的定制参数
- `/api/*` 路由保留了兼容 PHP 版本的旧接口，便于平滑迁移
- 内置 `/api/svproxyurl.php` 资源代理，可为微博/抖音/小红书封面添加必需的 Referer 与 UA

> ⚠️ 本项目仅供学习与研究，请勿用于任何商业用途。

---

## 功能亮点

- **多平台解析**：`parsers` 映射涵盖 xiaohongshu、douyin、kuaishou、weibo、bilibili、toutiao、pipixia、pipigx、zuiyou、dymusic、dyzy、weibo_v、wyy 等十余个平台
- **动态 UA/Cookie**：通过 `.env` 注入 User-Agent、Cookie 等敏感字段，运行时可灵活切换
- **统一输出结构**：所有解析接口返回 `{ code, data | message }`，方便前端消费
- **代理下载**：`/api/svproxyurl.php` 使用 axios 流式转发视频/图片资源，附带 `Referer`、`User-Agent` 和缓存控制
- **可观测性**：`requestLogger` 中间件输出 request/response，`DEBUG_*` 环境变量可开启平台级细分日志

---

## 支持的平台

| 平台 | 入口函数 | 文件 |
| --- | --- | --- |
| 小红书 | `parseXhs` | [`src/xiaohongshu.js`](./src/xiaohongshu.js) |
| 抖音 & 抖音主页 | `parseDouyin` / `parseDyzy` | [`src/douyin.js`](./src/douyin.js)、[`src/dyzy.js`](./src/dyzy.js) |
| 快手 | `parseKuaishou` | [`src/kuaishou.js`](./src/kuaishou.js) |
| 微博 & 超话版 | `parseWeibo` / `parseWeiboV` | [`src/weibo.js`](./src/weibo.js)、[`src/weibo_v.js`](./src/weibo_v.js) |
| 哔哩哔哩 | `parseBilibili` | [`src/bilibili.js`](./src/bilibili.js) |
| 今日头条 | `parseToutiao` | [`src/toutiao.js`](./src/toutiao.js) |
| 皮皮虾 / 皮皮搞笑 / 最右 | `parsePipixia` / `parsePipigx` / `parseZuiyou` | 对应 `src/` 目录下同名文件 |
| 汽水音乐 / 网易云 | `parseDyMusic` / `parseWyy` | [`src/dymusic.js`](./src/dymusic.js)、[`src/wyy.js`](./src/wyy.js) |

平台映射位于 `server.js` 中的 `parsers` 常量，外部调用 `/app/media/parse` 时可通过 `platform` 指定解析器。

---

## 快速开始

```bash
pnpm i   # 或 npm install / yarn install
pnpm dev # 默认监听 8080 端口
```

1. 复制 `.env.example` 为 `.env`，填写至少一个平台的 UA 与 Cookie（建议优先配置抖音、小红书）。
2. 启动服务后，访问 `http://localhost:8080/health` 验证存活。
3. POST `http://localhost:8080/app/media/parse`，请求体如下：

```json
{
  "url": "https://v.douyin.com/xxxxxxx/",
  "platform": "douyin"
}
```

返回示例：

```json
{
  "code": 200,
  "data": {
    "type": "video",
    "title": "...",
    "url": "https://...mp4",
    "images": [],
    "author": { "name": "..." }
  }
}
```

---

## 环境变量说明

`.env.example` 列出了所有可配置项：

- `PORT`：服务端口，默认 8080
- `XHS_* / DOUYIN_* / KS_* ...`：各平台 UA、Cookie，用于提升成功率
- `DEBUG_XHS` 等：置为 `1` 可打印对应平台的调试日志
- `SVPROXY_USER_AGENT`：资源代理默认 UA（`/api/svproxyurl.php`）

> 建议为不同平台准备真实浏览器 UA，与登录后的 Cookie（若接口需要）。

---

## 接口说明

### /app/media/parse

- **Method**：POST
- **Body**：`{ url: string, platform?: string, ... }`
- **行为**：根据 `platform` 选择解析器，特殊平台（`dyzy`, `wyy`, `weibo_v`）支持额外字段 `id` / `ids` / `proxyPrefix`。
- **响应**：

```json
{ "code": 200, "data": { /* 平台解析结果 */ } }
```

常见错误：

| code | message | 说明 |
| --- | --- | --- |
| 400 | `URL_REQUIRED` | 未提供 URL/ID |
| 404 | `PARSE_FAILED` | 目标页面不存在或无法解析 |
| 500 | `SERVER_ERROR` | 上游接口异常 |

### 兼容路由

保留了 `/api/douyin/douyin.php`、`/api/bilibili/bilibili.php` 等旧路径，入参依然是 `?url=`，方便老版本前端直接切换到 Node 实现。

### /api/svproxyurl.php

> 资源代理，接受 `proxyurl`（Base64，必填）与 `type`（`weibo`/`douyin`/`xiaohongshu`）。服务会设置 Referer、UA，并将上游内容以流方式返回，支持图片与视频直链下载。

---

## 日志与调试

- **请求日志**：`requestLogger` 为每个请求生成 `requestId`，输出 `method + url + body` 以及响应耗时
- **平台调试**：设置 `DEBUG_XHS=1` 等环境变量，可在控制台查看解析内部日志
- **错误追踪**：`/app/media/parse` 的 `catch` 会打印堆栈（`console.error`），定位解析异常更方便

---

## 许可证

本项目使用 [MIT License](./LICENSE)。

---

> 若需要英文文档，请查看 [README_EN.md](./README_EN.md)。
