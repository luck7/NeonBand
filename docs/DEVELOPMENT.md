# NeonBand - 开发指南

## 1. 环境准备

### 1.1 系统要求

- **浏览器**: Chrome / Edge / Firefox (支持 Web Audio API, AudioWorklet)
- **操作系统**: Windows、macOS、Linux
- **网络**: 本地开发服务器或 4G 模拟网络（首屏加载测试）

### 1.2 安装依赖

```bash
# 创建项目目录并进入
cd E:\projects\GitHub\NeonBand

# 安装核心依赖
npm install

# 安装开发工具
npm install -D eslint prettier vitest @testing-library/react
```

### 1.3 Vite 配置

Vite 已配置 WASM 模块加载。确保 `vite.config.ts` 中包含：

```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'esnext',
    rollupOptions: {
      external: ['worklets/**/*'], // 确保 AudioWorklet 独立入口
    },
  },
})
```

> ⚠️ AudioWorklet 文件需使用 `new Worker(new URL(..., import.meta.url))` 方式加载。

---

## 2. 项目结构详解

```
src/
├── audio/          # AudioWorklet 处理器 (.worklet.ts)
│   ├── index.ts    # entry point
│   └── worklet.ts  # DSP 核心逻辑
├── engine/         # 合成器参数模型 & preset (纯 TS)
│   ├── synth.ts
│   └── presets.ts
├── midi/           # Web MIDI 接入
│   ├── midi.ts
│   └── keyboard.ts
├── ui/             # 琴键、旋钮、示波器组件
│   ├── Keyboard.tsx
│   ├── Knob.tsx
│   └── Oscilloscope.tsx
├── state/          # Zustand store
│   └── useStore.ts
├── export/         # OfflineAudioContext → WAV
│   └── export.ts
└── main.tsx        # 入口页面

public/
├── worklets/       # 编译后的 AudioWorklet 产物
├── samples/        # 采样音色资源
```

---

## 3. 开发流程

### 3.1 启动开发服务器

```bash
npm run dev
```

打开 `http://localhost:5173` 访问本地开发服务器。

### 3.2 基础功能验证

1. 确认页面加载无错误
2. 点击 "开始" 按钮，激活 AudioContext（等待手势后自动 resume）
3. 使用鼠标按键演奏简单音阶
4. 检查实时频谱和波形显示是否正常

### 3.3 添加 MIDI 输入

```bash
# 运行 MIDI 接入脚本
npm run midi:connect
```

- 连接硬件 MIDI 设备或电脑键盘
- 配置 MIDI CC 参数绑定

### 3.4 扩展音色系统

#### 方案 A：Tone.js 原型（快速验证）

```bash
npm install tone
```

在 `engine/presets.ts` 添加 Tone.js 实例，替换部分音色实现。

#### 方案 B：Faust → WASM（正式产品）

```bash
# 编译 Faust 为 WASM
nvm install faust2wasm && faust2wasm init

# 编写 DSP 源码 → 编译为 WASM
# 在 src/audio/worklet.ts 中引入 WASM 模块
```

### 3.5 导出音频

```bash
npm run export:wav
```

生成 `.wav` 文件到 `output/` 目录。

### 3.6 录音

```bash
npm run record
```

使用 MediaRecorder 实时录音至 `recording/`。

---

## 4. 常用命令

| 命令                 | 作用        |
| -------------------- | ----------- |
| `npm run dev`        | 开发模式    |
| `npm run build`      | 生产构建    |
| `npm run preview`    | PWA 预览    |
| `npm run test`       | Vitest 测试 |
| `npm run lint`       | ESLint 检查 |
| `npm run export:wav` | 导出 WAV    |
| `npm run record`     | 录音        |

---

## 5. CI/CD 流水线

GitHub Actions 示例 (`.github/workflows/ci.yml`):

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  lint-test-build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npm run lint
      - run: npm test
      - run: npm run build
```

---

## 6. 调试技巧

- **AudioWorklet 报错**: 检查浏览器 console 中的 `AudioWorkletError`，通常是 `not in a worker context`
- **延迟过高**: 确认用户手势前未调用 `resume()`，尝试 `document.addEventListener('click', ...)` 触发
- **大复音 CPU 飙升**: 开启 Voice Pool 上限，监控 CPU 使用率
- **MediaRecorder 失败**: 检查 CORS 策略，先在 HTTPS 环境测试

---

## 7. 文档与资源

- 设计文档: `docs/DESIGN.md`
- 技术路线图: `docs/ROADMAP.md`
- 版本历史: `CHANGELOG.md`

---

_请根据实际情况调整配置与步骤_
