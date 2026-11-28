# stdu-ekta-helper

石家庄铁道大学「第二课堂」自动化小工具：每天抓取活动、按条件筛选、生成日报并推送到微信；支持卡点自动报名。

> 仅用于个人学习与自用。请遵守学校相关规定，不要高频请求站点。

## 功能

- **日报推送**：抓取全部活动 → 按学院/年级/班级筛选 → 输出「新增活动 + 仍可报名清单」→ 微信推送
- **增量模式**：午间/晚间只报相对上次新增的活动
- **自动报名**：报名一开放就自动提交，反复重试直到成功/超时
- **本班优先**：自己班级（如机2606-1）的活动自动标注【本班活动】并置顶
- **过滤规则**：排除跑操/早操/晨跑、其他班级专属活动、已参加活动

## 原理

学校站点前端对接口做了两层处理：

1. 请求头 `Authorization` = `AES-128-ECB(JSON{token,platform,version,device,timestamp})`，密钥固定
2. GET/POST 的 `params` = `AES-128-ECB(JSON(param))` 后再 URL 编码
3. 响应体同样是 AES-ECB 密文（错误码除外）

`lib.js` 复现了这套协议，所以可以直接用账号密码登录、拉列表、报名。

## 快速开始

```bash
git clone <this repo>
cd stdu-ekta-helper
npm install            # 无第三方依赖，可跳过
cp config.example.js config.js
# 编辑 config.js，填入学号、密码、学院、班级、（可选）Server酱 SendKey
node daily.js          # 生成日报
node auto_enroll.js 1325 300   # 对活动 1325 卡点报名，最多等 300 秒
```

首次运行会自动登录并把 token 存到 `data/token.txt`，之后 token 失效会自动用账号密码重登。

## 配置说明（config.js）

| 字段 | 说明 |
|---|---|
| `schoolCode` | 学校 id，石铁大是 `10107` |
| `credentials.code/password` | 学号与密码 |
| `wechat` | `{type:"serverchan", sendkey:"SCT..."}` 或 `{type:"pushplus", token:"..."}`，不需要推送就删掉 |
| `filter.college` | 学院全称，需与系统一致 |
| `filter.grade` | 年级，如 `2026` |
| `filter.myClass` | 本班编号，如 `机2606-1` |
| `filter.excludeIds` | 已参加的活动 id，跳过不推 |

## 定时任务

Linux/macOS 用 cron（每天 7:00、13:30、18:30 各一次）：

```
0 7,18 * * * cd /path/to/stdu-ekta-helper && node daily.js        >> data/cron.log 2>&1
30 13 * * *  cd /path/to/stdu-ekta-helper && node daily.js brief  >> data/cron.log 2>&1
```

Windows 用「任务计划程序」同理。

## 注意事项

- **不要把 `config.js`、`data/` 提交到公开仓库**，里面是学号密码和推送密钥；仓库已用 `.gitignore` 排除
- 站点接口是私有实现，可能随版本变化；如果报错「非法请求头」或解密失败，需要重新确认密钥/字段
- 自动报名只对「个人报名」类活动有效，需要审核或组队的活动不适用
- 请控制请求频率，避免对学校服务器造成压力

## 免责声明

本项目仅供个人学习与效率工具用途，与学校官方无关。使用产生的任何后果由使用者自行承担。
