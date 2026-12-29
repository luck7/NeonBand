# NeonBand - 设计文档

## 1. 系统概述

NeonBand 是一个基于浏览器的专业电子合成器，旨在提供桌面级的音质和专业的编辑体验。项目采用现代前端技术栈，支持多种合成方法和丰富的交互功能。

## 2. 核心设计原则

- **用户体验优先**：直观的交互设计，最小化学习成本
- **专业音质**：支持高保真音频输出，兼容专业音频工作流
- **可编程性**：支持自定义音色、参数化编辑
- **跨平台**：原生支持桌面端和移动端
- **可扩展性**：模块化架构，便于后续功能扩展
- **性能优化**：AudioWorklet 处理实时性，资源懒加载

## 3. 架构设计

### 3.1 分层架构

```
UI 层 (React + Canvas/WebGL)
├── 琴键组件 (Canvas 绘制)
├── 旋钮/滑杆组件 (交互控件)
├── 示波器/频谱可视化
├── 预设管理面板

状态层 (React Hooks + NoteManager)
├── 音色参数与预设状态
├── 演奏状态 (AudioContext lookahead Transport)
├── LFO / Modulation Matrix 状态
├── MIDI CC 绑定
├── 复音管理
├── 效果链状态

音频引擎层 (AudioWorklet + Web Audio)
├── DSP 处理 (Oscillator → Filter → Envelope)
├── 多振荡器 (FM, WaveTable)
├── 效果链 (Delay, Reverb, Chorus, Distortion)
├── Control-rate LFO / 调制偏移
└── 主输出 (Gain Node)

输入层 (Web MIDI / 键盘映射)
├── MIDI 设备接入
├── 电脑键盘/触控键盘映射
└── MIDI CC 参数绑定

导出层 (OfflineAudioContext / MediaRecorder)
├── 离线渲染 (WAV 导出)
└── 实时录音 (WebM/Opus)

## 4. 关键设计决策

### 4.1 音频引擎选择

✅ **AudioWorklet** (推荐)
- 128 采样块处理，主线程分离
- 避免 ScriptProcessorNode 的阻塞问题
- 原生浏览器支持，性能更优
- 与 AudioContext 完美集成

❌ **ScriptProcessorNode**
- 已废弃，存在性能瓶颈
- 主线程阻塞导致音频爆音

### 4.2 延迟控制

- `latencyHint: 'interactive'` (≤10ms)
- 用户手势后 `AudioContext.resume()`
- 避免自动播放策略阻塞

### 4.3 MIDI 支持

- `navigator.requestMIDIAccess()` - 标准 Web MIDI API
- HTTPS/localhost 要求 (安全策略)
- 同时支持屏幕钢琴键盘 fallback
- MIDI CC 参数绑定系统

### 4.4 导出与录音

- OfflineAudioContext: 离线渲染 WAV (44.1kHz/16bit)
- MediaRecorder: 实时录音 (WebM/Opus)
- URL 参数预设共享系统

## 5. 可扩展性设计

### 5.1 模块化架构

- `src/audio/` - AudioWorklet 处理器 (独立 entry)
- `src/engine/` - 参数模型与预设定义 (纯 TS)
- `src/ui/` - 可视化组件与交互逻辑
- `src/state/` - 演奏状态与输入生命周期管理
- `src/midi/` - 输入设备接入与映射

### 5.2 音色系统

- **基础音色**: 自写 AudioWorklet 减法合成与六 Operator FM
- **旗舰音色**: Faust → WASM (物理建模、高级 FM)
- **采样器**: Soundfont/SFZ 支持 (可选)
- **AI 音色**: 后期可选神经合成模块

### 5.3 数据持久化

- 预设: localStorage + IndexedDB (大文件)
- 音色: JSON 导出/导入
- 采样包: URL 参数懒加载

## 6. 交互设计

### 6.1 琴键交互

- 鼠标点击: 模拟琴键按下/释放
- 键盘映射: A-L 白键, W/E/T/Y/U 黑键
- MIDI 实时输入: 实时音高检测
- 复音指示: 显示当前激活声道数

### 6.2 参数编辑

- 拖拽: 滑杆/旋钮交互
- 双击: 重置参数
- MIDI CC: 实时参数控制
- 参数提示: 显示当前值与单位

### 6.3 可视化反馈

- 实时频谱: FFT 分析 (AnalyserNode)
- 波形显示: Oscilloscope (Canvas)
- 动态范围: LUFS 计算
- 复音显示: 声道数动态显示

## 7. 兼容性与限制

- 需 HTTPS 或 localhost 环境
- 需要用户交互后才能激活 AudioContext
- 大复音 (≥32) 可能受限于 CPU 性能
- 某些旧浏览器 (Safari) 可能有 AudioWorklet 兼容问题
- 大型采样包需 IndexedDB 缓存

## 7. 性能目标

- 首屏加载 ≤ 3s (4G 网络)
- 实时延迟 ≤ 10ms
- 32 复音持续演奏 10 分钟无爆音
- Lighthouse Performance ≥ 90
- 首包体积 ≤ 300KB (gzip)

---
*设计文档持续更新中*
```
