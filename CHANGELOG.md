# CHANGELOG - NeonBand

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Phase 1 可弹奏 MVP：Tone.js 32Voice PolySynth、滤波/延迟/混响效果链
- 屏幕琴键、电脑键盘和 Web MIDI 多输入，含权限失败 fallback
- 主音量、八度切换、复音仪表、启动遮罩与实时示波器/频谱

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
