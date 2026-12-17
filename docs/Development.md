# 棱镜纪元 · 开发进度与交接

更新于 2026-12-17。仓库 Aacaja/game-1，分支 main，当前为可玩的本地单人原型。新会话先用 `git status --short -uall` 核对全部修改，包括未跟踪文件。

## 项目方向与用户偏好

做有自己规则的原创 2.5D 沙盒。借鉴《八方旅人》的空间层次与光影质感，追求泰拉瑞亚的视野信息量和 Minecraft 的可创造性。光要能改变植物、建筑、战斗与通行方式。玩家能把普通器件组合成大型奇观，再分享、拆解和改写。优先保证机制可复用。

用户希望小比例、可多角度观察的实体角色，动作连贯，机动性强，特效有层次。避免纸片角色、果冻感方块和大面积过曝。无头浏览器只用 Lightpanda，禁用 Chrome。Mac 用户从访达双击应用，终端点击 HTML 链接可能只会看到源码。

## 开发记录

| 阶段 | 已落地的工作 | 代码入口 |
|---|---|---|
| 原有项目 | WebGL 2 方块世界、光路、战斗、商店与任务。Rust 模拟内核独立运行 | demo/index.html、crates/sim-core |
| 冒险循环 | 26 × 24 × 9 谷地、三色花、光缆、信标、守望者和下一轮远征。创造与冒险分开存档 | demo/valley.js |
| 造物工坊 | 48 × 48 × 16 创造平原，星穹门廊、5 Hz 同步信号、受限 JSON 表达式、蓝图复制旋转分享及撤销 | demo/machinery.js、demo/studio.js、mods/examples、[工坊手册](Workshop.md) |
| 画面与界面 | 光雾、泛光、接触阴影、调色、水面反射与局部照明。保留场景像素素材与界面头像 | demo/optics.js、demo/index.html、demo/atelier.js、demo/valley.css |
| 桌面入口 | 本地离线包、macOS WKWebView 应用与启动脚本。构建产物由 Git 忽略 | tools/bundle.mjs、tools/mac.sh、mac/、开始游戏.command |
| 角色与镜头 | 主角和三名 NPC 采用程序化实体网格、关节层级和实例化绘制，武器随手腕运动。默认俯角 0.675 弧度，距离 15.7，可用 [ 和 ] 调俯角，滚轮调距离 | demo/actors.js、demo/index.html |
| 身法 | 跳跃缓冲、离地宽限、蹬墙、二段跳、牵引脱钩、缓降和空中闪避。随后补充滑翔展臂过渡、上升时头顶碰撞与钩索撞顶中断，允许从下穿过平台 | demo/movement.js、demo/actors.js、demo/index.html |
| 回归 | 新增攻击、跳跃、缓降耗体力、钩索脱离、两种时间步长下的落点、撞顶中断、蹬墙转向、空中闪避、顶板与平台、关节数据有限值和容量检查 | tests/valley.mjs |
| 12 月 17 日续开发 · 战斗 | 索拉里斯和三种普通魔物使用实体网格，复用角色的五种网格、日照投影和 12 盏局部灯的预算。增加抬拳、展翼、扑击、四足步态、破盾下坠和核心暴露。前景角色局部淡化，近敌被树冠遮挡时降低树木不透明度 | demo/actors.js、demo/beasts.js、demo/index.html |
| 招式与反馈 | 震击外圈与 4.2 格判定共用半径。五向扇射、八向齐射共用锁定角和间隔，地形着色器在台阶上投射预警。跨过半血线也会先完成当前招式。破盾中断蓄力，3.6 秒计时结束后恢复护盾。极限闪避按近战范围及来弹路径判断 | demo/solaris.js、demo/index.html、demo/valley.css |
| 镜头、界面与读档 | 交战时镜头适当偏向首领，压低炉光和人物亮部，修正顶部按钮对比度。手札新增魔物图鉴，沿用原像素立绘。保留 v1 存档键和夜枭的 slime 标识，旧档缺少射向时重新预警 | demo/actors.js、demo/valley.js、demo/index.html、demo/valley.css、README.md |
| 地形和回归 | 支持站上单块屋脊及完整工坊斜顶，钩索读取目标表面高度，修正半砖与天花板净高恰好 1.5 格时的移动和起跳。增加键盘连续动作、招式锁定、破盾、图鉴和旧档迁移测试 | demo/index.html、demo/movement.js、tests/valley.mjs |

## 复现和验证

在仓库根目录执行。构建需要 Node.js 和 Xcode 命令行工具。本机 Lightpanda 在临时目录，若被清理请改用已安装的可执行文件路径。

```sh
./tools/mac.sh
HOME=/tmp/prism-lp node tests/valley.mjs /tmp/prism-lightpanda
HOME=/tmp/prism-lp node tests/valley.mjs /tmp/prism-lightpanda Prismatica.html
git diff --check
open "$PWD/棱镜纪元.app"
```

### 2026-12-17 续开发验收

- `./tools/mac.sh` 构建、临时签名、签名校验和资源检查通过，输出 `Game resources OK`。用 `cmp Prismatica.html 棱镜纪元.app/Contents/Resources/Prismatica.html` 确认两份离线包一致。`git diff --check` 通过，该命令只检查已跟踪差异。
- 无头浏览器仅使用 Lightpanda。上面两条 Node 命令各返回 `PASS valley` 和 `PASS creative`。测试用合成键盘事件经过实际绑定和 tick，比较 30、120 帧下牵引、脱钩接空中冲刺，两组剩余体力均为 64，位移差小于 0.14 格。另测两格走廊撞顶、钩索中断、半砖、屋脊、平台下穿、落地缓冲与蹬墙。
- 战斗测试覆盖三种普通魔物、震击内外边界、移动和读档后锁定射向、半血延迟变招、八向弹道、破盾与回盾、脱战取消、图鉴状态、旧版存档缺字段及 14 盾姿态。种植、锻造、信号同步、模组、蓝图、光桥、战斗结算、远征和存档的原回归保留。Lightpanda 测试替代 Canvas、WebGL、计时与存储。
- 另用临时构建的**可见 Mac 游戏窗口**，使用独立应用标识和 WKWebView 非持久存储，不接触玩家存档。将测试中的玩法用例注入离线包，用实际 Canvas、WebGL 和临时 localStorage 运行，两个世界均 PASS，抽查 `gl.getError()` 为 0。另从标题页切换创造世界，确认角色和门廊可见。测试入口和临时脚本未打入正式包。
- 1600 × 900 游戏画布，按 requestAnimationFrame 时间戳短测。神殿战斗连续 150 帧平均 16.71 ms，第 95 百分位 18 ms。创造平原 90 帧平均 16.8 ms。测量时有 470 个角色网格实例（冒险谷地全员存活），未增加角色网格批次。样本仅代表本机这几个场景。
- 实机检查了主角正背面、近景刀刃与披风、脚底接触和投影、树冠遮挡、首领正反面及夜间预警。下列截图来自临时窗口，为方便对比，固定了时间、机位或战斗状态。保留 `valley-layout.png` 作为旧版布局参考。

| 广场同机位 | 神殿与手札 |
|---|---|
| [正午](frames/noon.jpg) | [日冕震击](frames/solaris.jpg) |
| [黄昏](frames/dusk.jpg) | [夜间八向齐射](frames/overload.jpg) |
| [午夜](frames/night.jpg) | [魔物图鉴](frames/guide.jpg) |

未验项包括正式应用关窗再开后的持久化、长时间负载和实机音效。没有进行全程手打通关。本机没有 Cargo 或 rustc，`cargo test --offline` 未能启动，独立 Rust 内核未修改。应用已开时先保存再重新打开以加载新资源。应用与浏览器存档隔离，不要清空网站数据。操作与路线见 [README](../README.md)。

## 2026-12-17 暂停开发时的进度

- **机制优先。** 生活、探索和战斗分别推进，远征负责汇总与结算。见[首章机制设计](Mechanics.md)。区域、交互、战斗、交战生命周期和远征分别在 demo/regions.js、exploration.js、combat.js、encounter.js、expedition.js。晨曦镇与石桥全时安全，镇内手札可切换漫游与迎战。保留原 v1 存档，创造平原独立。
- **最新美术方向。** 小比例、非写实的日式像素冒险角色。舍弃真人化五官，保留立体动作、遮挡与投影。demo/actors.js 调整人物比例与轮廓，demo/atelier.js 同步头像，demo/optics.js 单独处理角色的像素网格、描边与深度。上面的截图是上一阶段的对照。
- **本轮实机截图。** [安全区](frames/town.jpg) · [主角近景](frames/traveller.jpg) · [持剑](frames/blade.jpg) · [出行手札](frames/journal.jpg) · [漫游](frames/roaming.jpg) · [神殿](frames/flare.jpg) · [夜战](frames/rays.jpg)。临时可见 Mac 窗口使用独立存储，部分机位、时间和战斗状态由脚本设置。最后一次神殿短测 150 帧，平均 16.8 ms，第 95 百分位 19 ms，抽查 GL 错误为 0。
- **推送前复核。** JS 语法检查通过。运行 `node tools/bundle.mjs` 后，按上面两条 Lightpanda 命令测试源码及离线包，均返回 PASS valley 和 PASS creative。新增用例覆盖跨区脱战、工具暂停、漫游开箱、出行方式读档、旧档敌人归位、信标边界和两种结算顺序。正式 Mac 应用尚未按最后一版人物与机制重建，未验证正式环境跨重启存档。

## 下次从这里继续

先运行 `./tools/mac.sh` 重建本地应用，再分别验证镇内生活、无战斗探索与迎战的完整体验。保持当前小比例像素画方向，优先确认机制边界。

1. 用正常装备从广场走到神殿，检查弱点削盾速度、低血量切阶段和远征难度。测试多人形交叠、极近镜头、大俯角和玩家自建高墙，特别注意预警被平台或光桥遮挡。普通魔物的预警仍用水平四边形，跨高差时可复用首领的地形投射。
2. 进一步检查钩索横向撞墙、连续斜屋顶接缝、屋顶上方增建以及低顶下接半砖。实机试走，比较键盘输入的手感与自动化结果。
3. 继续扩展光学生态，优先让探测、储能和执行器复用于种植、机关、战斗和建筑。为新器件补蓝图示例和往返测试。避免更改既有机器的数值索引，以免读坏旧档。联机、无限分区和通用脚本生态仍未完成。

每轮结束更新本页，写清改动文件、验证命令、实际结果、未验项与下一步。仓库现状和用户最新要求优先。
