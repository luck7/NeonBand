# NeonBand — 网页版电子合成器 · 技术路线与项目路线图

> 基于 Vite + TypeScript 的浏览器端电子合成器（Web Synthesizer）
> 本文档整合技术方案选型、架构设计与分阶段开发计划。

---

## 一、总体架构

```
┌─────────────────────────────────────────────┐
│  UI 层：React + Canvas/WebGL                 │
│  （琴键、旋钮、示波器、频谱、预设面板）        │
├─────────────────────────────────────────────┤
│  状态层：Zustand                              │
│  （音色参数、复音状态、Transport 时序）        │
├─────────────────────────────────────────────┤
│  音频引擎层：AudioWorklet + Web Audio         │
│  （DSP 渲染 → 滤波 → 效果链 → 主输出）         │
├─────────────────────────────────────────────┤
│  输入层：Web MIDI API / 屏幕键盘 / 电脑键盘    │
├─────────────────────────────────────────────┤
│  导出层：OfflineAudioContext → WAV           │
│          MediaRecorder → 录音回放             │
└─────────────────────────────────────────────┘
```

### 关键技术决策

| 决策点            | 结论                                                  | 原因                                         |
| ----------------- | ----------------------------------------------------- | -------------------------------------------- |
| 渲染线程          | **AudioWorklet**（128 采样块）                        | ScriptProcessorNode 已废弃，主线程卡顿会爆音 |
| 延迟目标          | `latencyHint: 'interactive'`（<10ms）                 | 演奏实时性要求                               |
| AudioContext 时机 | 用户首次手势后 `resume()`                             | 绕开浏览器自动播放策略                       |
| MIDI              | `navigator.requestMIDIAccess()`（需 HTTPS/localhost） | 硬件键盘接入，同时做屏幕/电脑键盘 fallback   |
| 导出              | OfflineAudioContext 离线渲染 + Blob 下载              | 无损、快于实时                               |
| 复音管理          | Voice Pool（≥32 复音）                                | 避免每键 new node 造成 GC 抖动               |

---

## 二、方案选型对比

| 方案                    | 技术栈                                | 优点                             | 缺点                         | 适用                    |
| ----------------------- | ------------------------------------- | -------------------------------- | ---------------------------- | ----------------------- |
| **A. Web Audio 纯手写** | 原生节点 + 自写 Worklet DSP           | 零依赖、包极小、完全可控         | 算法全要自己写、开发慢       | 减法合成器、追求极简    |
| **B. Tone.js**          | Tone.js（TS 类型完善）                | 出原型最快、复音/音序/效果链现成 | 深度定制受限、大复音性能一般 | MVP 验证（✅ 起步方案） |
| **C. Faust → WASM**     | Emscripten 编译专业 DSP               | 音质上限最高、三端代码生成       | 工具链复杂、调试难、首包大   | 旗舰音色（FM/物理建模） |
| **D. 采样器**           | Soundfont/SFZ + AudioBufferSourceNode | 真实乐器音色、难度最低           | 音色可调性弱、资源体积大     | 电钢/鼓机类产品         |
| **E. AI 神经合成**      | TF.js / ONNX Runtime Web              | 差异化卖点                       | 工程量大、实时性难保证       | 后期高级音色库          |

### 推荐组合（本路线图采用）

1. **MVP 阶段：方案 B（Tone.js）** —— 快速得到可弹奏的 Demo，验证交互与产品方向。
2. **正式产品：A + C 混合**
   - 常规音色与路由：Tone.js / 手写 Web Audio；
   - 旗舰音色（FM、波表、失真链）：**Faust → WASM**，在 AudioWorklet 中运行。
3. **采样器（D）作为音色补充**，按需懒加载采样包。

---

## 三、项目结构骨架

```
src/
  audio/          # AudioWorklet 处理器（.worklet.ts，Vite 单独 entry）
  engine/         # 合成器参数模型、preset 定义（纯 TS，与 UI 解耦）
  midi/           # Web MIDI 接入 + 键盘映射
  ui/             # 琴键、旋钮、示波器（Canvas/SVG 自绘组件）
  export/         # OfflineAudioContext 渲染 WAV / MediaRecorder 录音
  state/          # Zustand store（音色参数、演奏状态）
faust/            # Faust DSP 源码、构建说明与第三方许可见证
public/
  worklets/       # 编译后的 AudioWorklet 产物
  faust/          # 构建产生的静态 WASM/meta，按需加载
  samples/        # 采样音色资源（大文件，按需加载）
```

> 注意：AudioWorklet 文件在 Vite 需用 `new URL(..., import.meta.url)` + `audioWorklet.addModule()` 方式加载，必要时用插件单独处理 entry。

---

## 四、分阶段路线图

### Phase 0 · 项目基建（第 1 周）【✅ 已完成】

- [x] Vite + TypeScript + React + Zustand 脚手架
- [x] ESLint / Prettier / Vitest 基础配置
- [x] AudioWorklet 在 Vite 下的加载链路跑通（HelloWorklet 示波）
- [x] CI（GitHub Actions：lint + test + build）
- [x] PWA 基础配置（vite-plugin-pwa）

**里程碑：** 浏览器打开即出正弦波，Worklet 波形绘制到 Canvas。

### Phase 1 · 可弹奏 MVP（第 2–3 周）【✅ 已完成】

- [x] Tone.js 接入：PolySynth（减法合成）+ 简单效果链
- [x] 屏幕钢琴键盘 + 电脑键盘映射（A~L 白键，W/E/T/Y/U 黑键）
- [x] Web MIDI 接入（含权限失败 fallback 提示）
- [x] 基础 UI：主音量、八度切换、复音指示
- [x] 用户手势后 AudioContext resume 的启动流程（"点击开始"遮罩）
- [x] 示波器 + 实时频谱（Canvas，requestAnimationFrame）

**里程碑：** 插 MIDI 键盘或用鼠标即可完整弹奏，无爆音。

### Phase 2 · 合成引擎核心（第 4–6 周）【✅ 已完成】

- [x] 自写减法合成 Worklet：多振荡器（锯齿/方波/脉冲）→ 滤波（Biquad 自实现）→ ADSR 包络
- [x] Voice Pool 复音管理（voice stealing 策略）
- [x] FM 合成算法（DX 系列风格：多 Operator + 算法矩阵）
- [x] 效果链：延迟、混响（卷积/算法）、合唱、失真
- [x] 参数模型与 UI 解耦（engine 层纯 TS，可单测）

**里程碑：** Worklet DSP 替换 Tone.js 内核，32 复音稳定，CPU 占用达标。

验证命令与测量结果见 [验证记录](VERIFICATION.md)；物理 MIDI 设备和听感检查仍需在本地设备上确认。

### Phase 3 · 编辑器与音色系统（第 7–9 周）【✅ 已完成】

- [x] 旋钮/滑杆组件库（支持拖拽、双击重置、MIDI CC 绑定）
- [x] 预设系统：内置音色库 + localStorage/IndexedDB 保存 + 导入导出 JSON
- [x] LFO 矩阵（可路由到合成参数）
- [x] 调制矩阵（Modulation Matrix：源 → 目标 → 深度）
- [x] 音序器（16 步基础版，AudioContext lookahead Transport）

**里程碑：** 用户可创建、保存、分享自己的音色。Transport 由自写调度器实现，不依赖 Tone.js。

### Phase 4 · WASM 音质升级（第 10–12 周）【✅ 已完成】

- [x] Faust 环境：DSP 源码 → faust2wasm 编译脚本（`npm run build:faust`）
- [x] WASM 模块加载（Vite 静态 Asset 分包，首次选择音色时懒加载）
- [x] SharedArrayBuffer/MessagePort 传块桥接（COOP/COEP，非隔离环境 MessagePort 回退）
- [x] 移植 3 个旗舰音色：DX7 FM、物理建模吉他、Glass additive
- [x] 性能基准：Worklet 线程耗时 < 40% 采样周期（32 声部实测）

**实现说明：** 原生合成器仍是默认引擎和加载失败回退；Faust 编译器只在构建时使用，浏览器按需获取 `public/faust/` 下的静态 WASM/meta 资源。详细构建、ABI 和第三方许可见 [`faust/README.md`](../faust/README.md)，测量结果见 [验证记录](VERIFICATION.md)。

**里程碑：** 完成旗舰音色 WASM 路径，首包体积仍可控；实际听感与长时间演奏仍需本地设备确认。

### Phase 5 · 导出与协作（第 13–14 周）【✅ 已完成】

- [x] OfflineAudioContext 离线渲染 WAV（44.1k/16bit）
- [x] MediaRecorder 实时录音（WebM/Opus）
- [x] 分享音色链接（URL 参数编码 preset）
- [x] 采样包支持（SF2/SFZ 精简解析，IndexedDB 缓存）

**实现说明：** 离线渲染复用原生与 Faust Worklet DSP；实时录音从主输出并行捕获。分享链接包含完整的版本化 preset。采样器支持 16-bit SF2 PCM 和常见 SFZ 区域指令，SFZ 的外部音频需与 SFZ 文件一同选择；原始包及外部文件会缓存到 IndexedDB，并在需要时解码试听。

**里程碑：** 完整的"演奏 → 调音 → 导出／分享"闭环。

### Phase 6 · 打磨与发布（第 15–16 周）【✅ 已完成】

- [x] 移动端适配（触控琴键、`touch-action` 处理）
- [x] PWA 离线完整可用
- [x] 性能审计（Lighthouse ≥ 90，首包 < 300KB gzip）
- [x] 无障碍（键盘可完全操作、ARIA）
- [x] 官网 + 文档 + Demo 音色

**实现说明：** 触控琴键使用统一的 Pointer 事件生命周期，参数控件支持方向键、Home/End 和 `R` 复位，并补充 ARIA 标签与焦点样式。生产 PWA 预缓存应用壳、Worklet、Faust WASM/meta、图标和 `about.html` 官网/文档页。构建脚本检查首包 gzip 预算和必要离线资源；三个 Demo preset 复用完整 preset 模型。

**里程碑：** v1.0 正式发布候选；Lighthouse Performance 98、Accessibility 100、SEO 100，首包 JS + CSS 98.7 KB gzip。

---

## 五、风险与对策

| 风险                           | 影响 | 对策                                                    |
| ------------------------------ | ---- | ------------------------------------------------------- |
| AudioWorklet 兼容（旧 Safari） | 中   | feature detect + ScriptProcessor 降级路径               |
| 浏览器自动播放策略阻塞         | 高   | 首屏手势遮罩，resume 前静默                             |
| SharedArrayBuffer 需 COOP/COEP | 中   | 不依赖 SAB 也能跑（MessagePort 备选）；静态资源同源部署 |
| 大复音 CPU 超限                | 高   | 采样率/块大小自适应降级，Voice Pool 上限可配            |
| 采样包体积                     | 低   | 首屏外懒加载 + IndexedDB 缓存 + CDN                     |
| WASM 调试困难                  | 中   | 先在 Node 侧单测 DSP 逻辑，Web 只做桥接                 |

---

## 六、验收基准（DoD）

- 端到端延迟 ≤ 10ms（MIDI in → 声音 out，本机测试）
- 32 复音持续演奏 10 分钟无爆音、无内存泄漏
- 首屏加载 ≤ 3s（4G 模拟），Lighthouse Performance ≥ 90
- 核心流程（弹奏、调音、保存、导出）E2E 覆盖
