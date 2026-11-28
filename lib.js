/**
 * 第二课堂客户端：加密请求、登录、活动列表、详情、报名。
 *
 * 站点前端用 AES-128-ECB + 固定密钥加密请求参数与响应体，
 * 这里复现同样的协议，便于用脚本自动化。
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const KEY = "stdux#Client2212";                              // 前端内置密钥
const DEVICE = "FAAE6E21-013F-42D1-B722-599DE3DC340F";       // 任意固定值

function makeClient(config) {
  const dataDir = path.resolve(__dirname, config.dataDir || "./data");
  fs.mkdirSync(dataDir, { recursive: true });
  const tokenFile = path.join(dataDir, "token.txt");

  const enc = s => {
    const c = crypto.createCipheriv("aes-128-ecb", Buffer.from(KEY, "utf8"), null);
    return Buffer.concat([c.update(Buffer.from(s, "utf8")), c.final()]).toString("base64");
  };
  const dec = t => {
    try {
      const d = crypto.createDecipheriv("aes-128-ecb", Buffer.from(KEY, "utf8"), null);
      return Buffer.concat([d.update(Buffer.from(t, "base64")), d.final()]).toString("utf8");
    } catch (e) { return null; }
  };

  let token = "";
  try { token = fs.readFileSync(tokenFile, "utf8").trim(); } catch (e) { token = ""; }

  function setToken(t) {
    token = t;
    fs.writeFileSync(tokenFile, t, "utf8");
  }

  /** 通用请求：method GET/POST，params 会被加密后放进 params= */
  async function request(method, pathname, params) {
    const auth = enc(JSON.stringify({
      token: token || "",
      platform: 3,
      version: "2.0.5",
      device: DEVICE,
      timestamp: Date.now()
    }));
    let url = config.baseUrl + pathname;
    const headers = { Authorization: auth, "User-Agent": "Mozilla/5.0" };
    let body;
    if (params && method === "GET") {
      url += "?params=" + encodeURI(enc(JSON.stringify(params))).replace("+", "%2B");
    } else if (params && method === "POST") {
      headers["Content-Type"] = "application/x-www-form-urlencoded";
      body = new URLSearchParams({ params: encodeURI(enc(JSON.stringify(params))).replace("+", "%2B") }).toString();
    }
    const r = await fetch(url, { method, headers, body });
    const t = await r.text();
    try {
      return t.trim().startsWith("{") ? JSON.parse(t) : JSON.parse(dec(t) || "{}");
    } catch (e) {
      return { code: -1, msg: "decode error" };
    }
  }

  /** 账号密码登录，换取 access_token */
  async function login() {
    const res = await request("GET", "token", {
      schoolCode: config.schoolCode,
      code: config.credentials.code,
      password: config.credentials.password
    });
    if (res.code === 0 && res.data && res.data.access_token) {
      setToken(res.data.access_token);
      return res.data.access_token;
    }
    throw new Error(`登录失败: ${res.code} ${res.msg || ""}`);
  }

  /** 令牌失效时自动重登 */
  async function ensure() {
    if (!token) await login();
    const me = await request("GET", "student/user/my-info", null);
    if (me.code !== 0) await login();
    return true;
  }

  const listActivities = (page = 1, pageSize = 50) =>
    request("GET", "page/activity/list", { pageNum: page, pageSize, sortType: "", status: "4,5,6,7" });

  const detail = id => request("GET", "activity/detail/participant", { id });
  const enroll = id => request("POST", "activity/enroll/person", { id });

  return { request, login, ensure, listActivities, detail, enroll, dataDir, getToken: () => token };
}

/** 本地 JSON 读写 */
function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")); }
  catch (e) { return fallback; }
}
function writeJSON(file, obj) {
  fs.writeFileSync(file, JSON.stringify(obj, null, 1), "utf8");
}

/** 微信推送（Server酱 / PushPlus） */
async function pushWeChat(cfg, title, content) {
  if (!cfg || !cfg.type) return false;
  try {
    if (cfg.type === "serverchan" && cfg.sendkey) {
      const body = new URLSearchParams({ title, desp: content });
      const r = await fetch(`https://sctapi.ftqq.com/${cfg.sendkey}.send`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString()
      });
      const j = await r.json();
      return j.code === 0;
    }
    if (cfg.type === "pushplus" && cfg.token) {
      const r = await fetch("https://www.pushplus.plus/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: cfg.token, title, content, template: "txt" })
      });
      const j = await r.json();
      return j.code === 200;
    }
  } catch (e) {
    console.error("推送失败:", e.message);
  }
  return false;
}

module.exports = { makeClient, readJSON, writeJSON, pushWeChat };
