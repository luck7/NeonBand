# CHANGELOG - NeonBand

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Phase 1 可弹奏 MVP：Tone.js 32Voice PolySynth、滤波/延迟/混响效果链
- 屏幕琴键、电脑键盘和 Web MIDI 多输入，含权限失败 fallback
- 主音量、八度切换、复音仪表、启动遮罩与实时示波器/频谱
- Phase 2 自写 AudioWorklet 减法合成：三振荡器、Biquad 滤波与 ADSR
- 32 声部 Voice Pool、老声部 stealing、六 Operator 八算法 FM 合成
- 延迟、算法混响、合唱与失真效果链，以及可单测的纯 TS 参数模型
- 新增 32 声部 CPU 基准与生产 Worklet 验证记录
- Phase 3 旋钮/滑块控件：拖拽、双击复位、键盘操作与 MIDI CC 绑定
- 内置预设、localStorage/IndexedDB 持久化及版本化 JSON 导入导出
- 双 LFO 与 Source → Target → Depth 调制矩阵，接入 AudioWorklet
- 16 步音序器、音高/Velocity/BPM 编辑与 AudioContext lookahead Transport
- Phase 4 Faust WASM 旗舰音色、懒加载资源与原生 DSP 回退
- Phase 5 WAV/WebM 导出、预设分享链接与 SF2/SFZ IndexedDB 采样包
- Phase 6 触控与键盘无障碍、完整离线 PWA、性能预算检查、Demo 音色与官网文档

### Changed

- 当前音频内核从 Tone.js 迁移至自写 AudioWorklet DSP

## [v1.0.0] - 2026-12-26

### Added

- Initial project scaffold with Vite + TypeScript + React
- Basic AudioWorklet DSP pipeline (Oscillator → Filter → Envelope)
- Web MIDI API integration with fallback to screen keyboard
- Tone.js integration for rapid MVP prototyping
- Polyphonic voice management (32-voice pool)
- UI components: keyboard, knobs, real-time oscilloscope
- OfflineAudioContext WAV export functionality
- Zustand state management for synthesizer parameters
- PWA manifest and service worker registration
- ESLint, Prettier, Vitest configuration
- CI/CD pipeline with GitHub Actions

### Changed

- Migrated from pure Web Audio to AudioWorklet-based DSP
- Updated Vite configuration for WASM module loading
- Improved responsive UI for mobile and desktop
- Enhanced error handling and user feedback

### Fixed

- Fixed AudioContext resume on user gesture requirement
- Fixed voice stealing logic for complex polyphony
- Fixed MIDI access permission flow

## [v0.9.0] - 2026-12-26

### Added

- Initial design documentation (ROADMAP.md)
- Direction and architecture decision records
- Initial feature roadmap planning

---

_自 v1.0.0 起遵循语义化版本_
