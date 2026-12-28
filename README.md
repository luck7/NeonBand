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
- **音频引擎**: Web Audio API + AudioWorklet（Phase 0）+ Tone.js（Phase 1）
- **MIDI 支持**: Web MIDI API
- **打包优化**: Code splitting, lazy loading, WASM support
- **其他**: PWA, Canvas 实时可视化, IndexedDB 缓存（后续阶段）

## 📂 项目结构

```
src/
  audio/          # Tone.js 合成引擎 + Phase 0 AudioWorklet
  engine/         # 键盘映射、音符来源管理、preset 定义
  midi/           # Web MIDI 接入
  ui/             # 琴键、示波器、频谱
  state/          # 演奏状态与输入生命周期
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

## 🎮 使用指南（Phase 1）

1. 打开浏览器，访问本地开发服务器
2. 点击“点击开始演奏”遮罩按钮，在用户手势下启动 Tone.js 音频引擎
3. 使用鼠标/触控、电脑键盘或连接的 MIDI 键盘演奏
4. 电脑键盘：`A S D F G H J K L` 为白键，`W E T Y U` 为黑键
5. 调整主音量和八度，观察复音数、示波器与实时频谱

MIDI 需要 HTTPS 或 localhost 环境；未连接设备或拒绝权限时，其他输入方式仍可正常使用。

## 📜 许可证

MIT License

## 🙏 致谢

- Vite 团队 - 极速构建工具
- Tone.js 社区 - 快速原型开发
- Web Audio API 标准 - 专业音频处理
- 所有开源贡献者

## 📞 联系

- 开发者：Jeff Fox
- 邮箱：jeff@example.com
