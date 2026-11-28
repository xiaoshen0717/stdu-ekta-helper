#!/usr/bin/env node
/**
 * 卡点自动报名：报名一开放就提交，成功后可选推送微信。
 *
 * 用法：node auto_enroll.js <活动id> [最长等待秒数]
 * 例：  node auto_enroll.js 1325 300
 */
const config = require("./config");
const { makeClient, pushWeChat } = require("./lib");

const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const id = Number(process.argv[2]);
  const maxSec = Number(process.argv[3] || 300);
  if (!id) { console.error("用法: node auto_enroll.js <活动id> [秒数]"); process.exit(1); }

  const client = makeClient(config);
  await client.ensure();

  const d0 = await client.detail(id);
  const name = (d0.data && d0.data.name) || `活动 ${id}`;
  console.log("活动:", name);

  const deadline = Date.now() + maxSec * 1000;
  let attempt = 0, result = null;
  while (Date.now() < deadline) {
    attempt++;
    const r = await client.enroll(id);
    const msg = String(r.msg || "");
    if (r.code === 0) { result = { ok: true, msg: "报名成功" }; break; }
    if (/已报名|已参加/.test(msg)) { result = { ok: true, msg }; break; }
    if (/暂未开始|未开始/.test(msg)) { await sleep(2000); continue; }
    result = { ok: false, msg: msg || `code ${r.code}` };
    if (/名额|已满|不符合|限制|学院|年级/.test(msg)) break;
    await sleep(2000);
  }
  if (!result) result = { ok: false, msg: "等待超时，报名仍未开放" };

  const out = [
    `活动：${name}（id ${id}）`,
    `结果：${result.ok ? "✅ " : "❌ "}${result.msg}`,
    `尝试次数：${attempt}`,
    `链接：https://ekta-tuanwei.stdu.edu.cn/#/ActivityShow/${id}`
  ].join("\n");
  console.log(out);

  if (config.wechat) await pushWeChat(config.wechat, `自动报名：${name}`, out);
  process.exit(result.ok ? 0 : 2);
})().catch(e => { console.error(e.message); process.exit(1); });
