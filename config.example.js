/**
 * 配置模板。复制为 config.js 后填入自己的信息。
 * config.js 已被 .gitignore 排除，不会上传。
 */
module.exports = {
  // 学校第二课堂站点
  baseUrl: "https://ekta-tuanwei.stdu.edu.cn/api/app/client/v1/",
  schoolCode: 10107,               // 石家庄铁道大学

  // 登录账号（必填）
  credentials: {
    code: "你的学号",
    password: "你的密码"
  },

  // 微信推送（可选，Server酱）
  wechat: {
    type: "serverchan",
    sendkey: "SCTxxxxxxxx"
  },

  // 个人筛选条件
  filter: {
    college: "机械工程学院",       // 学院名，需与系统一致
    grade: "2026",                  // 年级
    myClass: "机2606-1",            // 本班编号，用于识别【本班活动】
    excludeIds: []                  // 已参加的活动 id，跳过
  },

  // 数据目录（token、缓存、日志），相对本文件
  dataDir: "./data"
};
