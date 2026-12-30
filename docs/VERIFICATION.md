# Phase 2 验证记录

日期：2026-12-28（UTC）

## 自动化检查

```bash
npm test
npm run lint
npm run format:check
npm run build
```

## CPU baseline

命令：

```bash
npm run benchmark:engine -- --blocks=2000 --trials=5
```

测试条件：Node.js 22、48 kHz、128 采样块（2.6667 ms）、32 个同时激活的声部、完整延迟/混响/合唱/失真链。每个模式运行 5 次 trial，并报告中位数与全区间。

| 模式           |          中位数 | 采样块预算占比 | 5 次 trial 区间 |  目标 |
| -------------- | --------------: | -------------: | --------------: | ----: |
| 减法合成       | 0.1576 ms/block |          5.91% |      5.66–6.02% | < 40% |
| 六 Operator FM | 0.9165 ms/block |         34.37% |    32.69–34.68% | < 40% |

## 生产浏览器 Worklet measurement

使用生产构建中的独立 Worklet 资源，在 Headless Chromium 的真实 `AudioContext` 中以 48 kHz 运行 32 声部。每次读数测量 64 个 `process()` 块；每种模式记录三次，输出均非零，浏览器没有页面错误。

| 模式           | 三次读数               | 中位数 | 是否达到 < 40% |
| -------------- | ---------------------- | -----: | -------------- |
| 减法合成       | 10.55%、9.38%、9.96%   |  9.96% | 是             |
| 六 Operator FM | 37.50%、35.74%、34.57% | 35.74% | 是             |

Worklet 提供可选的低级诊断消息：向处理器发送 `{ type: 'benchmark', enabled: true }`，64 块后通过 port 返回 `benchmark-result`。诊断默认关闭，正常播放不开启计时。

## 浏览器 UI smoke test

生产预览中已确认：

- 点击开始后音频状态进入 `running`。
- 可切换 FM 模式并选择算法 8。
- 电脑键盘按压产生 1 个 active key，释放后恢复为 0。
- 屏幕琴键指针点击可用。
- 示波器 Canvas 在演奏时发生变化。
- 没有浏览器页面或控制台错误。

## 仍需人工确认

Headless 环境不能验证物理 MIDI 设备、扬声器/耳机中的实际听感，以及长时间 32 声部 stealing 的爆音表现。发布前请再用本地 MIDI 键盘和耳机检查这些项目。

## Phase 3 编辑器与音色系统

在开发预览和最新生产 bundle 的 Headless Chromium 中完成 smoke test：

- Phase 3 的预设、LFO/调制矩阵、16 步音序器和 CC 面板均渲染，步进数量为 16。
- 添加调制路由和 CC 绑定后界面可交互；预设同时写入 localStorage 和 IndexedDB，并在 IndexedDB 中读回预设名称。
- 开启一个步进并播放后，playhead 与 active key 均存在；停止后 active key 归零。
- 没有浏览器页面错误或控制台错误。

自动化另覆盖 LFO 波形与路由归一化、参数偏移不修改基础参数、16 步事件调度、JSON 校验、localStorage/IndexedDB 回退、MIDI CC 解析/量程映射，以及控件拖拽、键盘和双击复位。物理 MIDI 设备和实际听感仍需人工确认。

## Phase 4 · Faust WASM 音质升级

日期：2026-12-28（UTC）

### 构建与自动化

```bash
npm run build:faust
npm test
npm run lint
npm run format:check
npm run build
```

- 固定 `@grame/faustwasm@0.25.2`，构建使用 Faust 2.95.5。
- `dx7`、`strings`、`glass` 均为 0 输入/1 输出，Node 原始 WASM 渲染和 Worklet 集成测试均产生有限、非零音频。
- 21 个测试文件、64 个测试通过；lint、Prettier、TypeScript 和生产构建通过。
- 生产bundle将 WASM/meta 作为独立静态资产复制到 `dist/faust/`， 启动不请求这些资源；首次选择音色时才懒加载。

### 生产浏览器音频与桥接

在 Headless Chromium 的真实 `AudioContext` 中验证：

- 原生引擎启动后没有 Faust asset 请求；DX7、物理建模吉他、Glass 和原生回退均输出有限、非零波形。
- 正常 COOP/COEP 配置下 `crossOriginIsolated: true`；SharedArrayBuffer 在演奏后包含 128 帧、非零的 raw mix。
- 禁用隔离的测试浏览器中 `crossOriginIsolated: false`，MessagePort 回退返回 128 帧、有限且非零的 block。
- 拦截 Glass WASM 请求后，界面回退到原生引擎，原生演奏仍非零；没有页面错误。
- Phase 3 smoke 仍通过：预设 localStorage/IndexedDB、调制矩阵、CC 面板、16 步音序器、播放/停止和键盘输入正常。

### 32 声部 Worklet 性能

生产构建、44.1 kHz、128 帧 block、32 个同时激活声部，每次读数测量 64 个 `process()` 块。采样周期为 `128 × 1000 / 44100 = 2.9025 ms`。

| Faust 音色     | ms/block | 采样块预算占比 |  目标 |
| -------------- | -------: | -------------: | ----: |
| DX7 FM         |   0.4531 |         15.61% | < 40% |
| 物理建模吉他   |   0.2656 |          9.15% | < 40% |
| Glass additive |   0.2500 |          8.61% | < 40% |

诊断消息 `{ type: 'benchmark', enabled: true }` 默认关闭；正常播放不开启计时。SharedArrayBuffer 仅用于诊断 block 镜像，正常音频不经过主线程中转。

## 仍需人工确认

Headless 环境不能验证物理 MIDI 设备、扬声器/耳机中的实际听感，以及长时间 32 声部 stealing 的爆音表现。发布前请再用本地 MIDI 键盘和耳机检查这些项目；GitHub Pages 等静态托管还需确认部署 Headers 与懒加载资源路径。

## Phase 5 · 导出与协作

日期：2026-12-28（UTC）

### 自动化与生产构建

- 27 个测试文件、77 个测试通过，覆盖 WAV PCM 编码、WebM/Opus recorder lifecycle、Unicode preset share round-trip、SF2/SFZ parsing、PCM conversion 和 IndexedDB cache CRUD。
- `npm run lint`、`npm run format:check`、TypeScript 和生产 `npm run build` 通过。
- 原有 Phase 3/4 测试继续通过，包括预设、调制、MIDI CC、音序器、原生 DSP 和 Faust Worklet。

### 生产 Chromium smoke

- Unicode 预设分享链接在新页面加载后恢复完整预设名称；DX7 Faust 离线 WAV 导出也成功。
- WAV 下载为 RIFF、44.1 kHz、16-bit、2 Channels，并包含非零 PCM 数据。
- MediaRecorder 生成非空 `audio/webm;codecs=opus` Blob；停止流程返回最终录音。
- SFZ 外部 WAV 和 SF2 内嵌 PCM 均可解码试听；IndexedDB 保留原始包与外部文件，刷新页面后可重新加载。
- 390 px 移动视口下 `body.scrollWidth = body.clientWidth = 390`，Phase 5 面板无横向溢出；浏览器 `errors: []`。

实际扬声器听感、物理 MIDI 设备和长时间演奏仍需本地人工确认。

## Phase 6 · 打磨与发布

日期：2026-12-28（UTC）

### 自动化、性能与离线资源

- 29 个测试文件、79 个测试通过，新增触控/键盘可访问性、参数复位和 Demo preset 覆盖；原有 Phase 3–5 测试继续通过。
- `npm run lint`、`npm run format:check`、TypeScript 和生产 `npm run build` 通过。
- `npm run check:bundle`：首包 JS + CSS 为 **98.7 KB gzip**，低于 300 KB 预算。
- `npm run check:pwa`：验证应用 shell、Worklet、三个 Faust 音色的 WASM/meta、官网页和 192/512 install icons；生产预缓存共 23 个条目。
- 最终 Lighthouse：Performance **98**、Accessibility **100**、Best Practices **100**、SEO **100**；FCP 1.5 s、LCP 1.6 s、TBT 120 ms、CLS 0。

### 生产 Chromium smoke

- 断网刷新后应用 shell 正常启动，DX7 Faust WASM/meta 从缓存加载并进入 `ready`，离线 `about.html` 也可打开。
- GitHub Pages 子路径 `/NeonBand/` 的 manifest、about 链接、Service Worker scope 和离线 Faust 资源均通过相对路径验证。
- Demo preset 模型通过校验；FM Bell 生产 smoke 显示载入确认并生成 4 个 enabled steps。
- Tab + Enter 演奏可产生并释放音符；参数方向键更新数值，`R` 键恢复默认值。
- 独立移动端页面的真实 touch start/end 产生 1 个并恢复 0 个 active key；390 px 视口无横向溢出。
- 浏览器页面和控制台 `errors: []`。实际触控设备听感、物理 MIDI 和长时间演奏仍需本地人工确认。
