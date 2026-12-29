# Faust WASM voices

These sources are compiled at build time; the browser does **not** contain or run the Faust compiler.

## Build

```bash
npm ci
npm run build:faust
```

The pinned `@grame/faustwasm@0.25.2` package supplies the WebAssembly Faust compiler (Faust 2.95.5 in the verified build). `scripts/build-faust.mjs` compiles each source and writes:

```text
public/faust/<voice>/dsp-module.wasm
public/faust/<voice>/dsp-meta.json
```

`npm run build` runs this step before the TypeScript and Vite builds. The generated files are committed so the static assets are also available without a compiler installation. Do not edit the generated WASM or metadata by hand.

## Voices

- `dx7.dsp`: two-operator FM voice with the existing ratio, modulation-index, and ADSR parameters.
- `strings.dsp`: a steel-string waveguide using `pm.guitarModel` and a rising-edge `pm.impulseExcitation` trigger. The model has a propagation delay before its first audible sample.
- `glass.dsp`: additive inharmonic partials with a low-pass filter and ADSR.

All three are mono, zero-input/one-output Faust programs. `src/engine/faust.ts` owns the WASM memory/audio-buffer ABI and voice lifecycle. `src/audio/faustAssets.ts` fetches an asset only when its selector is first used; `src/audio/synth.worklet.ts` compiles the transferred bytes once per selected voice and shares the compiled module across its voice pool.

## Block bridge and isolation

The normal audio path stays inside `AudioWorklet`. The existing `AudioWorkletNode.port` is the MessagePort control/diagnostic bridge. For diagnostic block capture:

- on a cross-origin-isolated page, a SharedArrayBuffer mirrors the latest raw mix block;
- otherwise, the same capture request returns a Float32Array through MessagePort.

The Vite development and preview servers send `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. A static host that does not set these headers remains supported through the MessagePort fallback; SharedArrayBuffer is not required for playback. If enabling isolation on another host, also apply appropriate CORP/CORP-like headers to every same-origin subresource and test the deployed site.

## Third-party notices

- Faust compiler/runtime: GRAME, Centre National de Creation Musicale, LGPL-2.1-or-later. The npm package's license text is copied to `LGPL-2.1.txt`; upstream: <https://github.com/grame-cncm/faustwasm> and <https://github.com/grame-cncm/faust>.
- Physical modeling library: `physmodels.lib`, authors Romain Michon, Pierre-Amaury Grumiaux, and Yann Orlarey; GRAME license and exception are in the upstream source at <https://github.com/grame-cncm/faustlibraries/blob/master/physmodels.lib>. Its exception permits a larger Faust program importing the library to distribute compiled code under the application's chosen license. The compiler/runtime license still applies to the compiler/runtime components.
- The application itself remains under the repository's Apache-2.0 `LICENSE`; third-party components retain their own terms.

The DSP sources here are the corresponding Faust source for the generated voice programs. No physical-modeling library source is vendored into this repository; it is supplied by the compiler's standard Faust library at build time.
