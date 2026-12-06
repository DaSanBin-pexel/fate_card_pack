# 《命运卡包》任务交接单（NEXT.md）

> 交接时间：2026-12-06  
> 当前阶段：**Phase 6 纯像素美术与前端彻底重构已完成（清爽蓝灰像素 UI + Fusion 12px 字体 + 程序化连续成长小人与动态头像 + 11 间 Phaser 4 俯视角动态微缩互动房 + 16×16 占位卡包/卡牌/骰子精灵图）**  
> 版本提交约定：**后续每次 Git 提交与版本更新均须附带清晰的中文变更说明**

---

## 1. 当前项目状态与已验证基线

- **技术栈**：`Vite 6 + TypeScript 5.8 + React 19 + Tailwind CSS 4 + Phaser 4.2.1 + Vitest 3`（纯前端单机，无外部付费 API 或后端）。
- **三层解耦红线**：`src/game/core/` 与 `src/game/data/` **严禁引入 React 或 Phaser**（当前检查为 `0` 违规）。
- **已验证通过的基线**：
  - `npm run typecheck`：0 报错
  - `npm test`：3 个测试文件 / **18 项测试全部通过**
  - `npm run data:check`：**5/5 全部通过**
  - `npm run build`：通过（已按 `phaser-vendor` / `react-vendor` 分包）
  - 真实浏览器（`http://127.0.0.1:5173/`）：0 控制台报错，桌面端 `1280×800` 与手机端 `390×844` 均验收通过。
- **已完成的核心玩法与系统**：
  - 0 岁初生包 → 6 面骰子决定下次开卡间隔 → 强制开卡门控 + 免费包 + 3 随机主题付费包（6 主题 × 3 档位）→ 撕包/翻面/碎盾/6 面骰子 Phaser 4 演出；
  - 0~2 岁婴幼儿分龄活动（早教 / 婴幼儿游泳 / 爬行 / 户外推车 / 亲子植物园 / 儿保体检）与全阶段 7 大模块；
  - **升学与考试系统**：6 岁小学、12 岁初中、15 岁高中、18 岁高考（750 分制 + 4 大学专业）、22 岁毕业学历起薪加成、6~21 岁学期期末考；
  - **人际（NPC）与结婚系统**：性别 / 真实增长年龄 / 动态心情 / 6 分类页签（全部/家人/伴侣/朋友/职场与贵人/追思）、随机人际事件（压岁钱 / 婚礼邀请 / 高龄亲友逝世 / 好友倾诉 / 职场合作 / 伴侣纪念日）、表白 → 筹办婚礼（自选 4 种婚礼方式 × 4 处举办地点）；
  - **资产分条目管理与排序**：6 分类页签 + 汇总栏 + 按稀有度 / 估值 / 年收益 / 获得年龄 升降序切换；
  - **全量 CSV 表格直连数据库** + 游戏内「📊 数据总表」浏览器与 CSV 导出。

---

## 2. 卡牌扩充直接操作地图（单一数据源）

游戏内所有卡牌与系统配置均通过 `src/game/data/tableLoader.ts` 直接绑定 `data_tables/*.csv`（Vite `?raw` 导入，**改表保存即可热更新，无需改硬编码数组**）：

| 表格文件 | 说明 | 当前数量 | 扩充建议编号起点 |
| --- | --- | ---: | --- |
| `data_tables/01_birth_cards.csv` | 0 岁初生卡（体质/身世/补充，各 80 张） | 240 张 | `B81+` / `O81+` / `S81+` |
| `data_tables/01b_birth_npcs.csv` | 0 岁身世卡附带初始家人（`birthCardId` 关联） | 70 条 | `npc_birth_*` |
| `data_tables/01c_birth_assets.csv` | 0 岁初生卡附带初始资产（`birthCardId` 关联） | 40 条 | `asset_birth_*` |
| `data_tables/02_event_cards.csv` | 正向 & 负面常规事件卡（316 正 + 504 负） | 820 张（E01~E820） | `E821+` |
| `data_tables/03_quest_cards.csv` | 限时任务卡 | 100 张（Q01~Q100） | `Q101+`（`quest_q101+`） |
| `data_tables/04_item_cards.csv` | 物品与资产卡（房产/载具/宠物/免死 2 张/消耗/珍宝） | 160 张（I01~I160） | `I161+`（`asset_i161+`） |
| `data_tables/05_encounter_cards.csv` | 邂逅与 NPC 卡 | 180 张（N01~N180） | `N181+`（`npc_n181+`） |
| `data_tables/06_death_cards.csv` | 死亡卡 | 100 张（D01~D100） | `D101+` |
| `data_tables/07_jobs.csv` | 正式职业岗位表 | 6 档 | 按需扩充 |
| `data_tables/08_module_actions.csv` | 日常模块行动表 | 38 项 | 按需扩充 |
| `data_tables/09_packs.csv` | 卡包定价与概率表 | 19 种 | 按需微调 |
| `data_tables/10_weddings_and_majors.csv` | 婚礼方式、地点与大学专业 | 12 项 | 按需扩充 |

> 完整字段说明见 `data_tables/README.md`；策划背景与数值初衷见 `命运卡包_策划书.md` 与 `Phase0_数值与初版卡池规格.md`。

---

## 3. 扩充卡牌时的 6 条核心约束（防破坏平衡与测试）

1. **保持非死亡日常卡池正负比约 6:4**：
   - 当前非死亡日常卡共 `1,260` 张：**756 张正向（60.0%） : 504 张负面/高风险（40.0%）**；
   - 单元测试要求正向占比维持在 **57% ~ 63%**；扩充时建议每新增约 3 张正向卡（含物品/NPC/任务/正向事件）搭配 2 张负面/风险事件卡（`polarity=negative`）。
2. **控制金钱产出与免死道具数量**：
   - 金钱产出已在 Phase 5 整体下调 35%~45%，新卡现金奖励参考同稀有度区间：
     - `N`：`¥200 ~ ¥800` | `R`：`¥1,200 ~ ¥4,500` | `SR`：`¥8,000 ~ ¥45,000` | `SSR`：`¥50,000 ~ ¥150,000` | `UR`：`¥200,000 ~ ¥350,000`；
   - 免死道具目前仅保留 **2 张**（`I15` SSR、`I21` UR）且引擎限持 1 件，扩充物品卡时请勿随意增加 `category=shield`。
3. **CSV 格式与编码规范**：
   - 保持 **UTF-8 with BOM（`\uFEFF`）** 编码与 CRLF/LF 规范，确保 Excel/WPS 打开无乱码；
   - 多值字段必须用竖线 `|` 分隔：
     - `stages`：`all` 或 `child|youth|adult|middle|elder`
     - `themes`：`wealth|encounter|miracle|gambler|wellness|growth`
   - 单元格若含英文逗号 `,` 或双引号 `"`，需按 RFC 4180 用双引号包裹。
4. **现成可用的脚本枚举白名单（无需改引擎代码即可直接填表使用）**：
   - `specialBehavior`（`02_event_cards.csv`）：`cure_sickness`、`trigger_sickness`、`free_medical_pass`、`all_npc_affinity_8`、`gamble_crypto_e28`、`anti_scam_e32`、`darknet_bet_e36`、`full_health_and_energy_e35`、`miracle_all_e38`
   - `goalType`（`03_quest_cards.csv`）：`intellect_reach`、`cash_reach`、`health_reach`、`charm_reach`、`intellect_and_job`、`survive_healthy`、`net_worth_reach`、`two_stats_reach`
   - `category`（`04_item_cards.csv`）：`property`、`vehicle`、`pet`、`shield`、`treasure`、`consumable`
   - `category`（`05_encounter_cards.csv`）：`family`、`partner`、`friend`、`work`；`gender`：`male`、`female`、`other`；`initialMood`：`ecstatic`、`happy`、`calm`、`down`、`stressed`
   - 若要设计**全新特殊机制**（如新 `specialBehavior`、新 `goalType` 或新消耗品效果），需同步扩展 `src/game/core/types.ts`、`src/game/core/packEngine.ts`（或 `helpers.ts`）与 `src/game/data/tableLoader.ts`。
5. **各阶段与稀有度均衡覆盖**：
   - 尽量均衡覆盖 `child / youth / adult / middle / elder` 五阶段、`N / R / SR / SSR / UR` 五稀有度及 6 大主题；尤其注意儿童期（`child`）与老年期（`elder`）题材要贴合现实年龄。
6. **扩卡后同步更新数据校验测试**：
   - `src/game/core/__tests__/dataIntegrity.test.ts` 中目前对各表条目数做了精确数量断言（如 `BIRTH_CARDS=240`、`DAILY_CARDS=1360`、`ALL_CARDS=1600`、`events=920` 等）；
   - 新增卡牌后请同步更新该测试文件中的数量断言，并跑通 `npm run data:check` + `npm test` + `npm run build`。

---

## 4. 常用命令与验收清单

```powershell
# 1. 启动本地预览服务（Windows 需在沙盒外启动以供浏览器访问）
npm run dev -- --host 127.0.0.1 --port 5173

# 2. 改完 CSV 表格后一键数据体检（防重复 ID / 6:4 比例 / 5 阶段防抽空 / 保底校验）
npm run data:check

# 3. 完整类型检查、单元测试与生产构建
npm run typecheck; if ($LASTEXITCODE -eq 0) { npm test }; if ($LASTEXITCODE -eq 0) { npm run build }
```

---

## 5. 可选待验边缘项与 V2 远期事项

- **边缘 UI 顺带验收项**（逻辑已由单元测试全覆盖，实机浏览器尚未跳至中后期逐一点开）：
  - 22 岁+ 恋人点开 `WeddingModal` 选方式与地点办婚礼；
  - 已故 NPC 切入「追思」页签点击「🌼 献花追思」；
  - 持有 4 件以上资产时切换排序方式直观对比排序变化；
  - 运行态直接修改磁盘上的 `data_tables/*.csv` 观察浏览器 HMR 自动刷新。
- **V2 远期规划（暂不阻塞卡牌扩充）**：
  - 敲定正式美术风格后，通过 `src/game/assets/manifest.ts` + `public/assets/` 批量替换占位立绘；
  - 在 `SubModuleView` 左侧预留位 `v2-room-stage-slot` 接入 Phaser 4 俯视角小房间场景。
