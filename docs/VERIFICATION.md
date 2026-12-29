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
