// Hides the car behind real things. Each AR frame the phone's depth picture is copied into a
// small texture, and a full-screen pass writes those real distances into the depth buffer before
// anything else is drawn. Whatever in the game is further away than the real thing in front of
// it then simply fails the depth test, exactly as it would behind a virtual wall.
//
// The texture is filled in view order (row 0 = top of the screen) through the depth reader, so
// nothing here depends on which way round the phone stores its depth picture.
import * as THREE from 'three';

export function createOcclusion(stage, { cols = 72, rows = 128 } = {}) {
  let data = new Uint16Array(cols * rows); // half floats: metres along the camera's forward axis, 0 = unknown
  let tex = new THREE.DataTexture(data, cols, rows, THREE.RedFormat, THREE.HalfFloatType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;

  const material = new THREE.ShaderMaterial({
    uniforms: {
      depthMap: { value: tex },
      // real things are pushed back a little (x metres * pad.x + pad.y) so the car is not eaten by
      // the floor it stands on or by a slightly wrong reading
      pad: { value: new THREE.Vector2(1.03, 0.05) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec2 vProj;
      void main() {
        vUv = position.xy * 0.5 + 0.5;
        vProj = vec2(projectionMatrix[2][2], projectionMatrix[3][2]);
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D depthMap;
      uniform vec2 pad;
      varying vec2 vUv;
      varying vec2 vProj;
      void main() {
        float d = texture2D(depthMap, vec2(vUv.x, 1.0 - vUv.y)).r;
        if (d < 0.1) discard; // unknown here: hide nothing
        d = d * pad.x + pad.y;
        float ndc = (vProj.x * -d + vProj.y) / d; // metres in front of the camera -> depth buffer value
        gl_FragDepth = clamp(ndc * 0.5 + 0.5, 0.0, 1.0);
        gl_FragColor = vec4(0.0);
      }`,
    colorWrite: false, depthTest: true, depthFunc: THREE.AlwaysDepth, depthWrite: true, toneMapped: false,
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); // one triangle covering the screen
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false; mesh.renderOrder = -1000; mesh.visible = false;
  stage.scene.add(mesh);

  let on = true, fresh = 0;
  const toHalf = THREE.DataUtils.toHalfFloat;

  return {
    mesh,
    get on() { return on; },
    setOn(v) { on = !!v; if (!on) mesh.visible = false; },
    // Call each AR frame that has depth. at(u, v) -> metres (the depth reader). coarse: use fewer
    // points (slow reader). fix(metres) -> metres: the map's distance correction for this phone,
    // so the car is hidden by where things really are, not by where the phone first reads them.
    update(at, coarse = false, fix = null) {
      if (!on) return;
      const stepU = coarse ? 2 : 1, stepV = coarse ? 2 : 1;
      for (let r = 0; r < rows; r += stepV) {
        const v = (r + 0.5) / rows;
        for (let c = 0; c < cols; c += stepU) {
          const read = at((c + 0.5) / cols, v);
          const d = fix && read > 0.1 ? fix(read) : read;
          const hv = d > 0.1 && d < 60 ? toHalf(d) : 0;
          const i = c + r * cols;
          data[i] = hv;
          if (coarse) { if (c + 1 < cols) data[i + 1] = hv; if (r + 1 < rows) { data[i + cols] = hv; if (c + 1 < cols) data[i + cols + 1] = hv; } }
        }
      }
      tex.needsUpdate = true; fresh = 12; mesh.visible = true;
    },
    // Call every rendered frame: with no fresh depth for a while (tracking lost, depth paused) stop hiding things.
    tick() { if (fresh > 0 && --fresh === 0) mesh.visible = false; },
    stop() { mesh.visible = false; fresh = 0; },
  };
}
