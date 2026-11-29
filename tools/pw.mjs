// Playwright for the headless tools. In the cloud container Chromium has no GPU: software Vulkan (SwiftShader).
// On a desktop (Windows / macOS) the new headless mode uses the real GPU and SwiftShader has no WebGPU adapter.
//   NODE_PATH must reach playwright (cloud: /opt/node-tools/node_modules; Windows: %APPDATA%\npm\node_modules).
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
export let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const SOFT = ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=swiftshader', '--use-vulkan=swiftshader', '--ignore-gpu-blocklist'];
const REAL = ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--headless=new'];
export const SOFTWARE = process.env.HB_GPU ? process.env.HB_GPU === 'soft' : process.platform === 'linux';
export const launch = (more = {}) => pw.chromium.launch(SOFTWARE ? { args: SOFT, ...more } : { args: REAL, channel: 'chromium', ...more });
