#!/usr/bin/env node
/**
 * 第二课堂日报：抓取 → 筛选 → 生成日报 → 推送到微信
 *
 * 用法：
 *   node daily.js          完整版（新增 + 仍在报名的清单）
 *   node daily.js brief    增量版（只报新增，没有就写“没有新增活动”）
 */
const fs = require("fs");
const path = require("path");
const config = require("./config");
const { makeClient, readJSON, writeJSON, pushWeChat } = require("./lib");

const client = makeClient(config);
const F = config.filter;

const RUN_RE = /早操|晨跑|跑操|夜跑|早锻炼/;
const CLASS_RE = /([\u4e00-\u9fa5]{1,2})26(?:\d{2}|卓越)(?:-\d)?/;
const fmt = t => t ? new Date(t).toLocaleString("zh-CN", {
  timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"
}) : "-";
const link = id => `https://ekta-tuanwei.stdu.edu.cn/#/ActivityShow/${id}`;

(async () => {
  const brief = String(process.argv[2] || "").trim() === "brief";
  await client.ensure();

  let all = [], page = 1;
  while (page <= 40) {
    const r = await client.listActivities(page);
    if (r.code !== 0) { console.error("接口异常:", r.code, r.msg); process.exit(3); }
    const l = (r.data && r.data.list) || [];
    all = all.concat(l);
    if (l.length < 50) break;
    page++;
  }

  const det = {};
  for (const a of all) {
    const r = await client.detail(a.id);
    if (r.code === 0 && r.data) det[a.id] = r.data;
  }

  const now = Date.now();
  const excluded = new Set(F.excludeIds || []);
  const eligible = [];
  for (const a of all) {
    const d = det[a.id] || {};
    if (excluded.has(a.id)) continue;
    if (RUN_RE.test(a.name)) continue;
    const colleges = (d.collegeList || []).map(x => x.collegeName || x.name);
    const grades = (d.gradeList || []).map(x => x.grade || x.name);
    if (colleges.length && !colleges.includes(F.college)) continue;
    if (grades.length && !grades.some(g => String(g).includes(F.grade))) continue;
    const text = (a.organizationName || "") + " " + (a.name || "");
    if (CLASS_RE.test(text) && !text.includes(F.myClass)) continue;
    if (!(a.enrollEndTime >= now)) continue;
    if (a.enrollCount >= a.peopleLimit) continue;
    eligible.push({ a, d });
  }

  const dataDir = client.dataDir;
  const seen = readJSON(path.join(dataDir, "seen.json"), { ids: [] });
  const seenSet = new Set(seen.ids || []);
  const fresh = eligible.filter(x => !seenSet.has(x.a.id));

  // 同名去重，保留 id 最小的
  const byName = new Map();
  for (const e of eligible) {
    const k = String(e.a.name).trim();
    const prev = byName.get(k);
    if (!prev || e.a.id < prev.a.id) byName.set(k, e);
  }
  const unique = [...byName.values()];

  const hour = Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Shanghai", hour: "2-digit", hour12: false }));
  const slot = hour < 11 ? "早间日报" : hour < 16 ? "午间更新" : "晚间更新";

  const lines = [];
  lines.push(`# 第二课堂${slot} ${new Date().toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai" })}`, "");
  lines.push(`抓取 ${all.length} 条，可报名 ${unique.length} 条，新增 ${fresh.length} 条。`, "");
  if (fresh.length === 0) lines.push(brief ? "没有新增活动。" : "今天没有新发布的活动。");

  for (const { a, d } of fresh) {
    const myClass = (a.organizationName || "").includes(F.myClass) || (a.name || "").includes(F.myClass);
    lines.push(`## ${myClass ? "【本班活动】" : ""}${a.name}（${a.classifyName}·${a.hours}学时）`);
    lines.push(`- 链接：${link(a.id)}`);
    lines.push(`- 报名截止：${fmt(a.enrollEndTime)}　活动时间：${fmt(a.startTime)}~${fmt(a.endTime)}`);
    lines.push(`- 地点：${a.address || "-"}　主办：${a.organizationName || "-"}`);
    lines.push(`- 简介：${String(d.introduce || "").replace(/\s+/g, " ").slice(0, 120)}`);
    lines.push("");
  }

  if (!brief) {
    lines.push("## 仍可报名的全部活动");
    for (const { a } of unique.sort((x, y) => (x.a.enrollEndTime || 9e15) - (y.a.enrollEndTime || 9e15))) {
      const myClass = (a.organizationName || "").includes(F.myClass) || (a.name || "").includes(F.myClass);
      lines.push(`- ${myClass ? "【本班活动】" : ""}${a.name}｜${a.classifyName}·${a.hours}h｜截止 ${fmt(a.enrollEndTime)}｜${fmt(a.startTime)}｜${a.address || ""}`);
      lines.push(`  链接：${link(a.id)}`);
    }
  }

  const report = lines.join("\n");
  console.log(report);
  fs.writeFileSync(path.join(dataDir, "daily_report.md"), report, "utf8");

  if (config.wechat) {
    const ok = await pushWeChat(config.wechat, `第二课堂${slot}`, report);
    console.log("\nWECHAT_PUSH", ok ? "OK" : "FAIL");
  }

  // seen 用并集，避免列表接口抖动导致重复报“新增”
  const prev = Array.isArray(seen.ids) ? seen.ids : [];
  writeJSON(path.join(client.dataDir, "seen.json"), {
    ids: Array.from(new Set([...prev, ...all.map(x => x.id)])),
    updated: new Date().toISOString()
  });
})().catch(e => { console.error(e.message); process.exit(1); });
