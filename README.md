# NeonBand - 网页版电子合成器

> 基于 Vite + TypeScript 的浏览器端电子合成器（Web Synthesizer）
> 本项目是一个现代的、可扩展的浏览器电子合成器，支持 MIDI 输入、可编程音色、实时演奏和导出功能。

## 🎯 项目目标

- 提供专业级的合成器音质和交互体验
- 支持多种合成方法（减法、FM、物理建模）
- 可编程的音色库和预设系统
- 适配移动端和桌面端
- 支持 PWA 安装和离线使用

## 🚀 技术栈

- **前端框架**: React + TypeScript
- **构建工具**: Vite
- **状态管理**: React Hooks + 输入来源 NoteManager（Zustand 为后续扩展）
- **音频引擎**: Web Audio API + 自写 AudioWorklet DSP（Phase 2）
- **Phase 3**: 旋钮/滑块、预设持久化、LFO/调制矩阵、MIDI CC、16 步音序器
- **MIDI 支持**: Web MIDI API（音符与 CC）
- **打包优化**: Code splitting, lazy loading, WASM support
- **其他**: PWA, Canvas 实时可视化, localStorage + IndexedDB 预设存储

## 📂 项目结构

```
src/
  audio/          # 自写 AudioWorklet DSP 与主线程引擎桥
  engine/         # DSP、参数模型、预设、LFO/调制矩阵、16 步 Transport
  midi/           # Web MIDI 音符与 CC 绑定
  ui/             # 琴键、示波器、频谱、Phase 3 编辑控件
  state/          # 演奏状态、输入生命周期与音序器调度
  export/         # 导出功能 (WAV, 录音)
public/
  worklets/       # 编译后的 AudioWorklet 产物
  samples/        # 采样音色资源
```

## 🛠️ 快速开始

```bash
# 安装依赖
npm install

# 开发模式
npm run dev

# 生产构建
npm run build

# 预览生成的应用
npm run preview
```

## 🎮 使用指南（Phase 2）

1. 打开浏览器，访问本地开发服务器
2. 点击“点击开始演奏”遮罩按钮，在用户手势下启动自写 AudioWorklet 音频引擎
3. 使用鼠标/触控、电脑键盘或连接的 MIDI 键盘演奏
4. 电脑键盘：`A S D F G H J K L` 为白键，`W E T Y U` 为黑键
5. 调整主音量和八度，观察复音数、示波器与实时频谱
6. 在 DSP 参数中切换减法合成/FM、波形、滤波、ADSR 和效果链

Phase 2 的合成、FM 算法矩阵、效果处理和 Voice Pool 都是纯 TypeScript 模块，并由独立的 AudioWorklet 运行。MIDI 需要 HTTPS 或 localhost 环境；未连接设备或拒绝权限时，其他输入方式仍可正常使用。

## 🎛️ 使用指南（Phase 3）

1. 在 **DSP 参数**中拖动滑杆或旋钮；双击控件可恢复默认值，方向键也可微调。
2. 在 **预设与 JSON**中选择内置音色，或保存当前参数、调制路由和 pattern。浏览器同时尝试 localStorage 和 IndexedDB，也可以导出/导入版本化 JSON。
3. 在 **LFO 与调制矩阵**中设置两个 LFO，并添加 `Source → Target → Depth` 路由。深度范围为 `-1…1`，基础参数不会被 LFO 改写。
4. 在 **CC 控制绑定**中为 MIDI CC 0–127 指定目标参数；CC 会映射到参数的完整量程。
5. 在 **16 步音序器**中点击步进开关音符，设置音高、BPM 和 Velocity，然后播放/停止。Transport 使用 AudioContext 的 lookahead 调度，不引入 Tone.js。

### Phase 2 验证

```bash
# 32 声部、48 kHz、完整效果链；5 次 trial 取中位数
npm run benchmark:engine -- --blocks=2000 --trials=5

# 完整静态检查
npm test
npm run lint
npm run format:check
npm run build
```

基准目标是 Worklet 每个 128 采样块的 DSP 耗时低于对应音频块时长的 40%。测量环境、生产浏览器结果和仍需人工确认的项目见 [验证记录](docs/VERIFICATION.md)。

## 📜 许可证

MIT License

## 🙏 致谢

- Vite 团队 - 极速构建工具
- Tone.js 社区 - Phase 1 快速原型开发
- Web Audio API 标准 - 专业音频处理
- 所有开源贡献者

## 📞 联系

- 开发者：Jeff Fox
- 邮箱：jeff@example.com
