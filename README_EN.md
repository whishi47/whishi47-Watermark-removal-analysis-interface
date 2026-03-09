<div align="center">
  <img width="108" alt="logo" src="https://img.jiuhunwl.cn/up/2025/05/23/68305545df6d7.png" />
  <h1>backend_node · Short Video Aggregated Parser</h1>
  <p><em>Node.js/Express backend for watermark-free parsing</em></p>
  <div>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="license" /></a>
    <img src="https://img.shields.io/badge/runtime-Node.js_18+-43853d?logo=node.js&logoColor=white" alt="node" />
    <img src="https://img.shields.io/badge/framework-Express-blue" alt="express" />
  </div>
</div>

## Table of Contents

- [Overview](#overview)
- [Highlights](#highlights)
- [Supported Platforms](#supported-platforms)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [API Endpoints](#api-endpoints)
- [Logging](#logging)
- [License](#license)

---

## Overview

`backend_node` is the Node.js implementation that powers `/app/media/parse`. Each platform lives in `src/<platform>.js`, while [`src/server.js`](./src/server.js) wires Express routes, parser registry, proxy endpoint, and health checks. A single POST request can parse Douyin, Xiaohongshu, Kuaishou, Bilibili, Weibo (including `weibo_v`), Toutiao, Pipixia, Pipigx, Zuiyou, DyMusic, Dyzy, and NetEase Cloud Music.

Legacy `/api/**.php` paths are kept for backward compatibility with the PHP version—frontends can switch hosts without changing query parameters.

> ⚠️ For research/learning only. Do not use this code in commercial scenarios.

---

## Highlights

- **Unified parser registry** – `parsers` map in `server.js` auto-selects the proper handler based on the `platform` field
- **Custom UA/Cookie per platform** – configure through `.env`, e.g., `XHS_USER_AGENT`, `DOUYIN_COOKIE`, `WYY_COOKIE`
- **Consistent responses** – `{ code, data }` on success, `{ code, message }` on error
- **Streaming proxy** – `/api/svproxyurl.php` forwards media streams with required `Referer`, `User-Agent`, and cache headers
- **Request/response logging** – middleware emits `[req][id]` / `[res][id]` lines; platform-specific debug logs can be toggled via `DEBUG_*`

---

## Supported Platforms

| Platform | Function | File |
| --- | --- | --- |
| Xiaohongshu | `parseXhs` | [`src/xiaohongshu.js`](./src/xiaohongshu.js) |
| Douyin (videos) | `parseDouyin` | [`src/douyin.js`](./src/douyin.js) |
| Douyin user feed | `parseDyzy` | [`src/dyzy.js`](./src/dyzy.js) |
| Kuaishou | `parseKuaishou` | [`src/kuaishou.js`](./src/kuaishou.js) |
| Weibo | `parseWeibo` | [`src/weibo.js`](./src/weibo.js) |
| Weibo super-topic | `parseWeiboV` | [`src/weibo_v.js`](./src/weibo_v.js) |
| Bilibili | `parseBilibili` | [`src/bilibili.js`](./src/bilibili.js) |
| Toutiao | `parseToutiao` | [`src/toutiao.js`](./src/toutiao.js) |
| Pipixia / Pipigx / Zuiyou | `parsePipixia`, `parsePipigx`, `parseZuiyou` | see `src/` |
| DyMusic / NetEase Cloud | `parseDyMusic`, `parseWyy` | [`src/dymusic.js`](./src/dymusic.js), [`src/wyy.js`](./src/wyy.js) |

Add new platforms by placing a parser file in `src/` and registering it in `parsers`.

---

## Getting Started

```bash
pnpm install   # or npm/yarn
pnpm dev       # runs on http://localhost:8080
```

1. Copy `.env.example` → `.env`, fill in the UA/Cookie values you need (Douyin & Xiaohongshu are recommended first).
2. Start the service and visit `http://localhost:8080/health`.
3. Sample request:

```http
POST /app/media/parse
Content-Type: application/json

{
  "url": "https://v.douyin.com/xxxx/",
  "platform": "douyin"
}
```

Response:

```json
{
  "code": 200,
  "data": {
    "type": "video",
    "title": "...",
    "url": "https://...mp4",
    "images": [],
    "author": {
      "name": "..."
    }
  }
}
```

---

## Environment Variables

Refer to [.env.example](./.env.example):

- `PORT` – default `8080`
- `XHS_USER_AGENT`, `XHS_COOKIE`, etc. – real browser UA & cookies improve success rate
- `SVPROXY_USER_AGENT` – UA used when proxying videos via `/api/svproxyurl.php`
- `DEBUG_XHS`, `DEBUG_DOUYIN`, ... – set to `1` to enable verbose logs for a specific parser

---

## API Endpoints

### POST /app/media/parse

- Body: `{ url: string, platform?: string, ... }`
- Behavior: picks a parser, applies platform-specific fallbacks (`id` for Dyzy, `ids` for Wyy, automatic `proxyPrefix` for `weibo_v`).
- Responses:

| code | message/data | Explanation |
| --- | --- | --- |
| 200 | `data` | Parsed payload (videos, images, author, etc.) |
| 400 | `URL_REQUIRED` | Missing URL/ids |
| 404 | `PARSE_FAILED` | Nothing extracted from page |
| 500 | `SERVER_ERROR` | Upstream error message |

### Legacy routes

Routes such as `/api/douyin/douyin.php`, `/api/bilibili/bilibili.php`, `/api/xiaohongshu/xhsjx.php` still exist. They call the same parser functions but keep the historical query structure.

### GET/POST /api/svproxyurl.php

- Params: `proxyurl` (base64 encoded real URL, required), `type` (`douyin` | `weibo` | `xiaohongshu`, default `douyin`).
- Returns: streamed binary from upstream with proper headers (Content-Type, Content-Disposition, caching disabled). Useful when frontends need a stable HTTPS origin with specific Referer.

---

## Logging

- **Request logger** – prints `[req][id] METHOD URL body=...` and `[res][id] status=... duration=...ms`.
- **Platform debug** – enable `DEBUG_*` vars to get `[douyin-debug] ...`, `[xhs-debug] ...` statements from each parser file.
- **Error reporting** – parser exceptions are caught, logged with stack traces, and returned as `{ code: 500, message }` to clients.

---

## License

MIT – see [LICENSE](./LICENSE).

---

*中文版请查看 [README.md](./README.md)。*
