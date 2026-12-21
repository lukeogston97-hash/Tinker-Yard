# Studies a test recording from Luke's phone with numpy: how wrong is the floor, where, and by how much.
#   python3 -I tools/study.py recording.zip outDir
import sys, json, zipfile, numpy as np

def load(path):
    z = zipfile.ZipFile(path); meta = json.loads(z.read('meta.json')); depth = z.read('depth.bin'); return meta, depth

def frame_points(meta, depth, i, cols=90, rows=160):
    """Every depth reading of frame i as a point in game space (no correction). Returns dict of arrays (rows, cols)."""
    f = meta['frames'][i]
    W, H, k = f['w'], f['h'], f['k']
    buf = np.frombuffer(depth, dtype='<u2', count=W * H, offset=f['offset']).reshape(H, W)
    m = np.array(f['norm']).reshape(4, 4).T          # column-major -> matrix
    u, v = np.meshgrid((np.arange(cols) + 0.5) / cols, (np.arange(rows) + 0.5) / rows)
    nx = m[0, 0] * u + m[0, 1] * v + m[0, 3]; ny = m[1, 0] * u + m[1, 1] * v + m[1, 3]
    c = np.clip(np.floor(nx * W).astype(int), 0, W - 1); r = np.clip(np.floor(ny * H).astype(int), 0, H - 1)
    d = buf[r, c].astype(np.float64) * k
    P = np.array(f['proj']).reshape(4, 4).T; V = np.array(f['view']).reshape(4, 4).T; R = np.array(f['root']).reshape(4, 4).T
    G = np.linalg.inv(R) @ V                           # camera pose in game space
    vx = d * (2 * u - 1 + P[0, 2]) / P[0, 0]; vy = d * (1 - 2 * v + P[1, 2]) / P[1, 1]; vz = -d
    x = G[0, 0] * vx + G[0, 1] * vy + G[0, 2] * vz + G[0, 3]
    y = G[1, 0] * vx + G[1, 1] * vy + G[1, 2] * vz + G[1, 3]
    z = G[2, 0] * vx + G[2, 1] * vy + G[2, 2] * vz + G[2, 3]
    return dict(d=d, x=x, y=y, z=z, u=u, v=v, cam=G[:3, 3], G=G, valid=d > 0.05)

if __name__ == '__main__':
    meta, depth = load(sys.argv[1]); out = sys.argv[2] if len(sys.argv) > 2 else '.'
    n = len(meta['frames'])
    print('frames', n, '| phone said:', [l for l in meta['phoneCheck'].split('\n') if 'Real objects' in l][0])
    for i in range(0, n, 3):
        p = frame_points(meta, depth, i); ok = p['valid']; cam = p['cam']
        g = np.hypot(p['x'] - cam[0], p['z'] - cam[2])
        fwd = -p['G'][:3, 2]; pitch = np.degrees(np.arcsin(-fwd[1]))
        line = f"frame {i:2d}: cam height {cam[1]:.2f} m, looking {pitch:4.0f} deg down, valid {ok.mean()*100:3.0f}%, depth {np.percentile(p['d'][ok],5):.2f}..{np.percentile(p['d'][ok],95):.2f} m | median height of lowest surface by ground distance:"
        for a, b in [(0.3, 0.8), (0.8, 1.3), (1.3, 1.8), (1.8, 2.4), (2.4, 3.2), (3.2, 4.5)]:
            sel = ok & (g >= a) & (g < b) & (p['y'] < 0.5)
            line += f" {a}-{b}m:" + (f"{np.percentile(p['y'][sel], 25)*100:+5.1f}cm({sel.sum()})" if sel.sum() > 30 else "  n/a")
        print(line)
