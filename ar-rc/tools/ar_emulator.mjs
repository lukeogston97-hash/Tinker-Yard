// Fakes a phone with AR inside headless Chrome, using Meta's Immersive Web Emulation Runtime (IWER)
// and one of its scanned rooms. It is not a real phone (no camera, no ARCore), but it runs the same
// WebXR calls the game makes: session start, floor hit-tests, anchors, the DOM overlay, depth.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const nm = join(dirname(fileURLToPath(import.meta.url)), '..', 'node_modules');
const read = (p) => readFileSync(join(nm, p), 'utf8');

// phoneDepth: hand depth over the way an upright Android phone does (stored a quarter turn round,
// as 16-bit millimetres) instead of the emulator's upright floats. Same picture, different packing.
export async function installArEmulator(page, { room = 'office_small', depth = true, phoneDepth = false } = {}) {
  const setup = `
    (() => {
      const cfg = { ...IWER.metaQuest3, name: 'Emulated AR phone', controllerConfig: undefined,
        supportedSessionModes: ['inline', 'immersive-ar'],
        supportedFeatures: ['viewer', 'local', 'hit-test', 'anchors', 'dom-overlay', 'light-estimation'${depth ? ", 'depth-sensing'" : ''}],
        environmentBlendModes: { 'immersive-ar': 'alpha-blend' }, interactionMode: 'screen-space' };
      const device = new IWER.XRDevice(cfg, { stereoEnabled: false, fovy: 1.08 });
      device.installRuntime({ forceInstall: true });
      device.installSEM(IWER_SEM.SyntheticEnvironmentModule);
      device.sem.loadEnvironment(${JSON.stringify(JSON.parse(read(`@iwer/sem/captures/${room}.json`)))});
      // stand in the room holding the "phone" at chest height, tilted down at the floor ahead
      const aim = (pitchDeg, yawDeg = 0) => {
        const p = pitchDeg * Math.PI / 360, y = yawDeg * Math.PI / 360; // half angles
        device.quaternion.set(-Math.sin(p) * Math.cos(y), Math.cos(p) * Math.sin(y), Math.sin(p) * Math.sin(y), Math.cos(p) * Math.cos(y));
      };
      device.position.set(0, 1.25, 0.6); aim(50, 90); // this spot in the office_small room looks at clear floor
      window.__xr = { device, aim };
      if (${phoneDepth ? 'true' : 'false'}) {
        const real = XRFrame.prototype.getDepthInformation;
        const matrix = new Float32Array([0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1]); // view (u, v) -> buffer (v, 1 - u)
        XRFrame.prototype.getDepthInformation = function (view) {
          const d = real.call(this, view);
          if (!d) return d;
          const src = new Float32Array(d.data), sw = d.width, sh = d.height, W = sh, H = sw, out = new Uint16Array(W * H);
          for (let row = 0; row < H; row++) for (let col = 0; col < W; col++) {
            const u = 1 - (row + 0.5) / H, v = (col + 0.5) / W;
            out[col + row * W] = Math.round(src[Math.min(sw - 1, Math.floor(u * sw)) + Math.min(sh - 1, Math.floor(v * sh)) * sw] * d.rawValueToMeters * 1000);
          }
          return { width: W, height: H, rawValueToMeters: 0.001, data: out.buffer, normDepthBufferFromNormView: { matrix },
            getDepthInMeters(x, y) {
              if (x < 0 || x > 1 || y < 0 || y > 1) throw new RangeError('out of range');
              const nx = matrix[0] * x + matrix[4] * y + matrix[12], ny = matrix[1] * x + matrix[5] * y + matrix[13];
              return out[Math.min(W - 1, Math.max(0, Math.trunc(nx * W))) + Math.min(H - 1, Math.max(0, Math.trunc(ny * H))) * W] * 0.001;
            } };
        };
        Object.defineProperty(XRSession.prototype, 'depthDataFormat', { get: () => 'luminance-alpha', configurable: true });
      }
    })();`;
  await page.evaluateOnNewDocument(`${read('iwer/build/iwer.min.js')}\n${read('@iwer/sem/build/iwer-sem.min.js')}\n${setup}`);
}
