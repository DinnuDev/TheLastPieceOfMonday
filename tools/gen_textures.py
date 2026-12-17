"""Generate tileable PBR texture sets (albedo, normal, roughness) for the 3D renderer.

Everything is synthesised from noise, so the textures are original and seamless:
spectral (FFT) noise is periodic by construction, and Voronoi cells are computed on a 3x3 tiling.
Run:  python3 tools/gen_textures.py   ->  assets/textures/<name>_{albedo,normal,rough}.jpg
"""
import os, sys
import numpy as np, cv2

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets', 'textures')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(42)

def spectral(n, beta=2.0, lo=1.0, hi=None, aniso=(1.0, 1.0)):
    """Tileable fractal noise in [0,1]. beta sets roughness; aniso stretches features."""
    w = rng.standard_normal((n, n))
    fy = np.fft.fftfreq(n)[:, None] * n / aniso[1]
    fx = np.fft.fftfreq(n)[None, :] * n / aniso[0]
    f = np.sqrt(fx ** 2 + fy ** 2)
    f[0, 0] = 1
    amp = 1 / f ** (beta / 2)
    amp[f < lo] = 0
    if hi: amp[f > hi] *= np.exp(-(f[f > hi] - hi) / hi)
    r = np.real(np.fft.ifft2(np.fft.fft2(w) * amp))
    r -= r.min(); r /= r.max() + 1e-9
    return r.astype(np.float32)

def voronoi(n, count, jitter=1.0):
    """Tileable Voronoi: distance to nearest seed, distance to cell edge, and cell id."""
    pts = rng.random((count, 2)) * n
    big = np.zeros((n * 3, n * 3), np.uint8) + 255
    seedimg = np.zeros((n * 3, n * 3), np.int32)
    for k, (x, y) in enumerate(pts):
        for ox in range(3):
            for oy in range(3):
                cx, cy = int(x + ox * n) % (3 * n), int(y + oy * n) % (3 * n)
                big[cy, cx] = 0; seedimg[cy, cx] = k
    d1, lab = cv2.distanceTransformWithLabels(big, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    zy, zx = np.nonzero(big == 0)              # labels are numbered in row-major order of the seeds
    lab = seedimg[zy, zx][lab - 1]             # map every label back to its seed, so tiles agree
    d1 = d1[n:2 * n, n:2 * n]; lab = lab[n:2 * n, n:2 * n]
    # edge distance: distance to a pixel whose neighbour has a different label
    edge = np.zeros_like(lab, np.uint8) + 255
    diff = (lab != np.roll(lab, 1, 0)) | (lab != np.roll(lab, 1, 1))
    edge[diff] = 0
    e3 = np.tile(edge, (3, 3))
    de = cv2.distanceTransform(e3, cv2.DIST_L2, 5)[n:2 * n, n:2 * n]
    ids = ((lab.astype(np.int64) * 2654435761) % 1000) / 1000.0
    return d1, de, ids.astype(np.float32)

def normal_from_height(h, strength):
    hx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5
    hy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5
    nx, ny, nz = -hx * strength, hy * strength, np.ones_like(h)
    l = np.sqrt(nx * nx + ny * ny + nz * nz)
    nm = np.dstack([nx / l, ny / l, nz / l]) * 0.5 + 0.5
    return (nm[..., ::-1] * 255).astype(np.uint8)  # BGR for OpenCV

def save(name, albedo, height, rough, strength=6.0, ao=0.35):
    """albedo: HxWx3 RGB float 0-1; height, rough: HxW float 0-1. Bakes a little cavity AO into albedo."""
    hb = cv2.GaussianBlur(height, (0, 0), 3)
    cavity = np.clip(1 - (hb - height) * 4, 0, 1) ** 1.5
    occl = (1 - ao) + ao * np.clip(height * 0.6 + 0.4, 0, 1)
    a = np.clip(albedo * (occl * cavity)[..., None], 0, 1)
    # Height map (512px, normalised) for real surface relief on the 3D walls and floors.
    hn = cv2.resize(height.astype(np.float32), (512, 512), interpolation=cv2.INTER_AREA)
    hn = (hn - hn.min()) / max(1e-6, hn.max() - hn.min())
    cv2.imwrite(f'{OUT}/{name}_height.png', (hn * 255).astype(np.uint8))
    if os.environ.get('HEIGHT_ONLY'):
        print('  ', name, '(height)'); return
    cv2.imwrite(f'{OUT}/{name}_albedo.jpg', (a[..., ::-1] * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 90])
    cv2.imwrite(f'{OUT}/{name}_normal.jpg', normal_from_height(height, strength * height.shape[0] / 256), [cv2.IMWRITE_JPEG_QUALITY, 94])
    cv2.imwrite(f'{OUT}/{name}_rough.jpg', (np.clip(rough, 0, 1) * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 90])
    print('  ', name)

def mix(c1, c2, t):
    c1, c2 = np.array(c1, np.float32) / 255, np.array(c2, np.float32) / 255
    return c1 + (c2 - c1) * t[..., None]

def lerp(a, b, t): return a + (b - a) * t

N = 1024
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / N

# ---------------- wood planks (floors, ledges) ----------------
def wood_planks(name='wood', rows=6, base=(150, 98, 58), dark=(92, 56, 30), gap=0.012):
    grain = spectral(N, 2.2, aniso=(8, 0.6))
    fine = spectral(N, 1.4, aniso=(12, 0.5))
    row = np.floor(yy * rows)
    v = (yy * rows) % 1
    # each plank: own offset, length breaks and tone
    tone = np.zeros_like(xx); h = np.ones_like(xx)
    for r in range(rows):
        m = row == r
        seg = rng.integers(2, 4)
        cuts = np.sort(rng.random(seg))
        xs = (xx + rng.random()) % 1
        pid = np.searchsorted(cuts, xs)
        tone[m] = (rng.random(seg + 1) * 0.5)[pid[m]]
        edgex = np.min(np.abs(xs[..., None] - cuts[None, None, :]), axis=-1)
        h[m] = np.minimum(h[m], np.clip(edgex[m] / 0.004, 0, 1))
    rings = 0.5 + 0.5 * np.sin((yy * 90 + grain * 18 + row * 7.3) )
    t = np.clip(0.25 + 0.45 * rings * grain + 0.3 * fine + tone - 0.15, 0, 1)
    alb = mix(base, dark, t)
    edge = np.clip(np.minimum(v, 1 - v) / gap, 0, 1)
    h = np.minimum(h, edge) * (0.85 + 0.15 * fine)
    alb *= (0.55 + 0.45 * h)[..., None]
    # nail heads
    for r in range(rows):
        for k in range(3):
            cx, cy = int(rng.random() * N), int((r + 0.5) / rows * N)
            cv2.circle(alb, (cx, cy - 18), 6, (0.18, 0.16, 0.15), -1, cv2.LINE_AA)
            cv2.circle(alb, (cx, cy + 18), 6, (0.18, 0.16, 0.15), -1, cv2.LINE_AA)
    rough = 0.55 + 0.25 * fine - 0.1 * rings
    save(name, alb, h * 0.8 + grain * 0.2, rough, strength=5)

# ---------------- bricks ----------------
def bricks(name='brick', base=(152, 78, 56), alt=(118, 62, 48), mortar=(178, 168, 150), rows=12, cols=5):
    n1 = spectral(N, 2.0); n2 = spectral(N, 1.2, lo=8)
    by = yy * rows; r = np.floor(by)
    bx = xx * cols + (r % 2) * 0.5
    c = np.floor(bx)
    fy, fx = by % 1, bx % 1
    mort = 0.07
    ex = np.clip(np.minimum(fx, 1 - fx) / (mort * cols / rows), 0, 1)
    ey = np.clip(np.minimum(fy, 1 - fy) / mort, 0, 1)
    brickmask = np.minimum(ex, ey)
    bevel = np.clip(brickmask * 2.2, 0, 1)
    idn = ((r * 31 + c * 17) % 13) / 13.0
    tone = idn * 0.6 + n1 * 0.5
    alb = mix(base, alt, np.clip(tone, 0, 1))
    alb = lerp(alb, alb * 0.6, (n2 > 0.72).astype(np.float32)[..., None] * 0.6)  # soot speckle
    mcol = mix(mortar, (130, 122, 110), n2)
    m = (brickmask < 0.5)[..., None]
    alb = np.where(m, mcol, alb)
    h = bevel * (0.75 + 0.25 * n2)
    rough = np.where(brickmask < 0.5, 0.95, 0.75 + 0.15 * n2)
    save(name, alb, h, rough, strength=7)

# ---------------- cobbles (street surfaces, station platform) ----------------
def cobbles(name='cobble', a=(128, 122, 114), b=(92, 86, 80)):
    d1, de, ids = voronoi(N, 110)
    n1 = spectral(N, 1.6, lo=4)
    dome = np.clip(de / 22, 0, 1) ** 0.6
    alb = mix(a, b, np.clip(ids * 0.8 + n1 * 0.4, 0, 1))
    alb *= (0.35 + 0.65 * dome)[..., None]
    grit = mix((70, 66, 60), (50, 46, 42), n1)
    alb = np.where((dome < 0.15)[..., None], grit, alb)
    save(name, alb, dome * (0.9 + 0.1 * n1), 0.65 + 0.3 * (1 - dome) - 0.15 * n1, strength=8)

# ---------------- plaster (house walls, facades) ----------------
def plaster(name='plaster', a=(206, 190, 166), b=(176, 158, 134)):
    n1 = spectral(N, 2.4); n2 = spectral(N, 1.0, lo=16); stain = spectral(N, 3.0)
    alb = mix(a, b, np.clip(n1 * 0.7 + (stain > 0.7) * 0.4, 0, 1))
    alb *= (0.92 + 0.08 * n2)[..., None]
    save(name, alb, n1 * 0.3 + n2 * 0.7, 0.85 + 0.1 * n2, strength=2.5)

# ---------------- wallpapers ----------------
def wallpaper(name, ground, ink, motif):
    paper = spectral(N, 1.1, lo=20); age = spectral(N, 3.2)
    alb = mix(ground, (np.array(ground) * 0.82).astype(int), np.clip(age * 1.2 - 0.3, 0, 1))
    pat = np.zeros((N, N), np.float32)
    if motif == 'stars':
        step = N // 8
        for j in range(8):
            for i in range(8):
                cx, cy = i * step + (j % 2) * step // 2 + step // 4, j * step + step // 2
                pts = []
                for k in range(10):
                    ang = k * np.pi / 5 - np.pi / 2; rr = 22 if k % 2 == 0 else 9
                    pts.append((cx + np.cos(ang) * rr, cy + np.sin(ang) * rr))
                cv2.fillPoly(pat, [np.int32(pts)], 1.0, cv2.LINE_AA)
                cv2.circle(pat, ((cx + step // 2) % N, (cy + step // 2) % N), 4, 0.7, -1, cv2.LINE_AA)
    else:
        w = N // 16
        for i in range(16):
            cv2.rectangle(pat, (i * w, 0), (i * w + w // 3, N), 1.0, -1)
            cv2.line(pat, (i * w + w // 2, 0), (i * w + w // 2, N), 0.6, 2, cv2.LINE_AA)
    pat = cv2.GaussianBlur(pat, (0, 0), 0.8)
    alb = lerp(alb, np.array(ink, np.float32)[None, None] / 255, (pat * (0.75 + 0.25 * paper))[..., None])
    save(name, alb, paper * 0.6 + pat * 0.15, 0.8 - pat * 0.15, strength=1.5)

# ---------------- kitchen tiles ----------------
def tiles(name='tile', a=(214, 210, 176), b=(190, 186, 150), count=8):
    n1 = spectral(N, 2.0); n2 = spectral(N, 1.0, lo=16)
    fx, fy = (xx * count) % 1, (yy * count) % 1
    g = 0.035
    e = np.clip(np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy)) / g, 0, 1)
    tid = ((np.floor(xx * count) * 7 + np.floor(yy * count) * 13) % 9) / 9
    alb = mix(a, b, np.clip(tid * 0.6 + n1 * 0.4, 0, 1))
    alb = np.where((e < 0.5)[..., None], mix((150, 144, 128), (120, 114, 100), n2), alb)
    h = np.clip(e * 1.6, 0, 1) ** 0.5
    rough = np.where(e < 0.5, 0.9, 0.18 + 0.12 * n2)
    save(name, alb, h, rough, strength=5)

# ---------------- grass, soil ----------------
def grass(name='grass'):
    blades = spectral(N, 1.0, lo=24, aniso=(0.35, 3))
    clump = spectral(N, 2.6); dry = spectral(N, 3.0)
    alb = mix((74, 112, 42), (128, 156, 64), np.clip(blades * 0.7 + clump * 0.5 - 0.2, 0, 1))
    alb = lerp(alb, np.array([0.55, 0.5, 0.28], np.float32), (np.clip(dry - 0.65, 0, 1) * 2.5)[..., None])
    save(name, alb, blades * 0.8 + clump * 0.2, 0.85 + 0.1 * blades, strength=5)

def soil(name='soil'):
    n1 = spectral(N, 2.2); n2 = spectral(N, 1.0, lo=24)
    d1, de, ids = voronoi(N, 420)
    peb = np.clip(1 - d1 / 9, 0, 1) * (ids > 0.55)
    alb = mix((102, 74, 52), (70, 50, 36), np.clip(n1 * 0.8 + n2 * 0.3, 0, 1))
    alb = lerp(alb, mix((150, 140, 124), (110, 102, 92), ids), (peb > 0.15).astype(np.float32)[..., None])
    save(name, alb, n2 * 0.4 + peb * 0.8, 0.92 - peb * 0.25, strength=6)

# ---------------- roof tiles ----------------
def roof(name='roof', a=(164, 74, 52), b=(122, 52, 38), rows=10, cols=10):
    n1 = spectral(N, 2.0); n2 = spectral(N, 1.0, lo=16)
    by = yy * rows; r = np.floor(by)
    bx = xx * cols + (r % 2) * 0.5
    fx, fy = bx % 1, by % 1
    arc = np.sqrt(((fx - 0.5) * 2) ** 2 + (fy * 1.0) ** 2)
    scallop = np.clip((1 - arc) * 3, 0, 1)
    h = np.clip(fy * 0.8 + 0.2, 0, 1) * np.clip(scallop * 1.5, 0, 1)
    tid = ((np.floor(bx) * 7 + r * 11) % 7) / 7
    alb = mix(a, b, np.clip(tid * 0.6 + n1 * 0.5, 0, 1))
    alb *= (0.45 + 0.55 * h)[..., None]
    lichen = (spectral(N, 2.8) > 0.78).astype(np.float32) * n2
    alb = lerp(alb, np.array([0.55, 0.58, 0.38], np.float32), (lichen * 0.6)[..., None])
    save(name, alb, h, 0.7 + 0.2 * n2, strength=7)

# ---------------- cardboard, brass, painted wood, fabrics ----------------
def cardboard(name='cardboard'):
    n1 = spectral(N, 2.4); fib = spectral(N, 1.0, lo=40, aniso=(4, 0.5))
    flute = 0.5 + 0.5 * np.sin(xx * N / 9)
    alb = mix((196, 156, 104), (168, 126, 80), np.clip(n1 * 0.8 + fib * 0.3, 0, 1))
    tape = (np.abs(yy - 0.5) < 0.09).astype(np.float32)
    alb = lerp(alb, np.array([0.86, 0.80, 0.62], np.float32), (tape * 0.85)[..., None])
    # stamped text block
    ink = np.zeros((N, N), np.uint8)
    cv2.putText(ink, 'FRAGILE', (90, 260), cv2.FONT_HERSHEY_DUPLEX, 3.2, 255, 6, cv2.LINE_AA)
    cv2.putText(ink, 'THIS SIDE UP', (560, 860), cv2.FONT_HERSHEY_DUPLEX, 1.8, 255, 4, cv2.LINE_AA)
    inkf = (ink / 255.0 * (0.75 + 0.25 * n1)).astype(np.float32)
    alb = lerp(alb, np.array([0.33, 0.16, 0.12], np.float32), inkf[..., None])
    rough = np.where(tape > 0, 0.35, 0.9)
    save(name, alb, flute * 0.12 + fib * 0.2 + tape * 0.05, rough, strength=3)

def brass(name='brass'):
    brush = spectral(N, 1.0, lo=30, aniso=(20, 0.3)); n1 = spectral(N, 2.6)
    alb = mix((196, 152, 72), (150, 108, 46), np.clip(n1 * 0.7 + brush * 0.3, 0, 1))
    scratches = np.zeros((N, N), np.float32)
    for _ in range(60):
        x, y = rng.integers(0, N, 2); a = rng.random() * np.pi; l = rng.integers(20, 120)
        cv2.line(scratches, (int(x), int(y)), (int(x + np.cos(a) * l), int(y + np.sin(a) * l)), 1.0, 1, cv2.LINE_AA)
    rough = 0.28 + 0.2 * brush + 0.25 * n1 - scratches * 0.1
    save(name, alb, brush * 0.3 + scratches * 0.2, rough, strength=1.5, ao=0.15)

def painted_wood(name='paintwood', paint=(70, 104, 120)):
    grain = spectral(N, 2.0, aniso=(0.5, 9)); n2 = spectral(N, 2.8)
    planks = 4
    fx = (xx * planks) % 1
    seam = np.clip(np.minimum(fx, 1 - fx) / 0.02, 0, 1)
    chips = (n2 > 0.74).astype(np.float32)
    wood = mix((150, 104, 64), (110, 72, 42), grain)
    p = mix(paint, (np.array(paint) * 0.8).astype(int), grain * 0.5)
    alb = lerp(p, wood, chips[..., None]) * (0.55 + 0.45 * seam)[..., None]
    save(name, alb, seam * 0.8 + grain * 0.15 - chips * 0.1, np.where(chips > 0, 0.85, 0.45), strength=5)

def knit(name='knit'):
    """Near-white knit so materials can tint it (sweaters, scarves, shawls)."""
    s = 32
    fx, fy = (xx * s) % 1, (yy * s * 1.4) % 1
    v = np.abs(fx - 0.5) * 2
    stitch = np.clip(1 - np.abs(fy - v * 0.6 - 0.2) * 3, 0, 1)
    fib = spectral(N, 1.0, lo=60)
    h = stitch * (0.8 + 0.2 * fib)
    alb = np.dstack([0.78 + 0.22 * h] * 3) * (0.94 + 0.06 * fib)[..., None]
    save(name, alb, h, 0.95 - 0.05 * h, strength=6, ao=0.2)

def weave(name='weave'):
    s = 80
    a = (np.sin(xx * s * np.pi * 2) * 0.5 + 0.5); b = (np.sin(yy * s * np.pi * 2) * 0.5 + 0.5)
    chk = ((np.floor(xx * s) + np.floor(yy * s)) % 2)
    h = np.where(chk > 0, a, b)
    fib = spectral(N, 1.0, lo=60)
    alb = np.dstack([0.8 + 0.2 * h] * 3) * (0.93 + 0.07 * fib)[..., None]
    save(name, alb, h, np.full((N, N), 0.9, np.float32), strength=3, ao=0.15)

def stone(name='stone', a=(122, 112, 100), b=(88, 80, 72)):
    """Rough cut stone blocks for garden walls and station foundations."""
    d1, de, ids = voronoi(N, 36)
    n1 = spectral(N, 2.0); n2 = spectral(N, 1.0, lo=20)
    face = np.clip(de / 14, 0, 1)
    alb = mix(a, b, np.clip(ids * 0.6 + n1 * 0.6, 0, 1)) * (0.4 + 0.6 * face)[..., None]
    moss = np.clip((spectral(N, 2.6) - 0.6) * 3, 0, 1) * (1 - face * 0.5)
    alb = lerp(alb, np.array([0.33, 0.42, 0.2], np.float32), (moss * 0.7)[..., None])
    save(name, alb, face * 0.8 + n2 * 0.2, 0.8 + 0.15 * n2, strength=8)

if __name__ == '__main__':
    print('Generating textures into', OUT)
    wood_planks('wood'); wood_planks('darkwood', base=(112, 70, 42), dark=(64, 38, 22))
    bricks('brick'); bricks('stationbrick', base=(128, 96, 80), alt=(98, 74, 64), mortar=(160, 152, 140))
    cobbles('cobble'); plaster('plaster'); plaster('plasterwarm', a=(214, 176, 140), b=(186, 146, 112))
    wallpaper('wallpaper_blue', (88, 118, 146), (230, 210, 160), 'stars')
    wallpaper('wallpaper_stripe', (164, 122, 92), (120, 84, 60), 'stripes')
    tiles('tile'); grass('grass'); soil('soil'); roof('roof')
    cardboard('cardboard'); brass('brass'); painted_wood('paintwood'); painted_wood('reddoor', paint=(150, 58, 44))
    knit('knit'); weave('weave'); stone('stone')
