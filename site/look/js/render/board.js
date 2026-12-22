// The writing on the leaderboard. The board itself is a model; this lays a sheet over its face
// and draws the times on it. In the real game the rows come from the server.
import * as THREE from 'three';

const W = 1280, H = 832;

export function createBoardFace(board) {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  // Sit the sheet just proud of the panel, which leans back by `lean` degrees. Worked out in the
  // board's own frame: its readable face looks towards -Z and upwards.
  const lean = THREE.MathUtils.degToRad(board.lean);
  const up = new THREE.Vector3(0, Math.cos(lean), Math.sin(lean));
  const out = new THREE.Vector3(0, Math.sin(lean), -Math.cos(lean));
  const right = new THREE.Vector3().crossVectors(up, out);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(board.width - 0.1, board.height - 0.1),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, out));
  mesh.position.set(0, board.foot, 0).addScaledVector(up, board.height / 2).addScaledVector(out, 0.027);

  async function draw(look) {
    try { await Promise.all([document.fonts.load('700 96px "Big Shoulders"'), document.fonts.load('500 40px "Barlow"')]); } catch { /* fall back to system fonts */ }
    const g = canvas.getContext('2d');
    const ink = look.line, dark = look.roles.trim, accent = look.roles.accent;
    g.fillStyle = dark; g.fillRect(0, 0, W, H);
    g.textBaseline = 'alphabetic';
    // title, and the vehicle on a strip of label tape
    g.fillStyle = ink; g.font = '700 124px "Big Shoulders", "Barlow", sans-serif'; g.textAlign = 'left';
    g.fillText(board.title.toUpperCase(), 64, 150);
    g.font = '700 54px "Big Shoulders", "Barlow", sans-serif';
    const tag = board.vehicle.toUpperCase(), tw = g.measureText(tag).width + 44;
    g.fillStyle = accent; g.fillRect(W - 64 - tw, 78, tw, 78);
    g.fillStyle = dark; g.textAlign = 'center'; g.fillText(tag, W - 64 - tw / 2, 137);
    g.fillStyle = ink; g.globalAlpha = 0.7; g.textAlign = 'left'; g.font = '500 40px "Barlow", sans-serif';
    g.fillText(board.period, 66, 214); g.globalAlpha = 1;
    // the rows
    const top = 262, rowH = 92;
    board.rows.forEach(([name, time], i) => {
      const y = top + i * rowH;
      g.fillStyle = ink; g.globalAlpha = i % 2 ? 0 : 0.07; g.fillRect(48, y, W - 96, rowH - 8); g.globalAlpha = 1;
      g.font = '700 70px "Big Shoulders", "Barlow", sans-serif';
      g.fillStyle = i === 0 ? accent : ink; g.textAlign = 'left'; g.fillText(String(i + 1), 78, y + 66);
      g.fillStyle = ink; g.fillText(name, 176, y + 66);
      g.textAlign = 'right'; g.fillText(time, W - 78, y + 66);
    });
    g.fillStyle = ink; g.globalAlpha = 0.6; g.textAlign = 'left'; g.font = '400 34px "Barlow", sans-serif';
    g.fillText(board.note, 66, H - 44); g.globalAlpha = 1;
    texture.needsUpdate = true;
  }

  return { mesh, draw };
}
