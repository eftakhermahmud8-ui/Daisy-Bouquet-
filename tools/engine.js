/* Port of daisy_bouquet.py: point-cloud scene, lighting and the letter pass.
   Pure typed-array code, so it runs inside a Web Worker (or on the page as a fallback). */
function createEngine(DATA, ATLAS, CHARS) {
"use strict";
const TAU = Math.PI * 2, {cos, sin, sqrt, exp, pow, abs, ceil, floor, round, max, min, hypot} = Math;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lin = (a, b, n) => Float64Array.from({length: n}, (_, i) => a + (b - a) * i / (n - 1));
const unit = v => { const l = max(hypot(v[0], v[1], v[2]), 1e-6); return [v[0]/l, v[1]/l, v[2]/l]; };
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const tone = c => [c[0]/255, c[1]/255, c[2]/255];
const data = name => { const s = atob(DATA[name]), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return new Float32Array(b.buffer); };

/* ───── settings (same values as the Python file) ───── */
const WIDTH = 1080, HEIGHT = 1920, CAM = [374, 838];
const SW = 810, SH = 1440, K = SW / 600, SHIFT = [SW/2 - CAM[0]*K, SH/2 - CAM[1]*K], DENSITY = K * 1.35;
const CW = 4, CH = 6, COLS = 270, ROWS = 320, AX = 3, AY = 5, NS = 15;
const KNOT = [363, 968, 14];
const FLOWERS = [
  [[352,548,-42],[0.10,-0.60,0.70],82,0.62], [[392,648,-30],[-0.10,-0.50,0.80],84,0.66],
  [[200,606,-14],[-0.62,-0.42,0.62],82,0.80], [[532,616,-12],[0.50,-0.30,0.78],88,0.80],
  [[468,450,4],[0.34,-0.66,0.62],102,0.90],   [[547,734,16],[0.74,-0.06,0.62],96,0.92],
  [[276,492,24],[-0.20,-0.80,0.56],102,1.00], [[440,536,32],[0.26,-0.70,0.62],104,0.92],
  [[222,812,30],[-0.62,0.34,0.66],84,0.95],   [[291,622,44],[-0.10,-0.68,0.68],102,1.00],
  [[280,732,56],[-0.34,-0.50,0.76],82,0.98],  [[418,732,76],[0.03,-0.10,0.99],112,1.00]];
const DS = 0.36, DOME = 0.13, FLORETS = 230, GU = 15, GV = 13, PW = 0.108;
const LEAVES = [
  [[334,905,6],[268,818,-6],15,16], [[340,890,2],[298,790,-10],14,-10], [[396,900,4],[470,826,-8],16,-14],
  [[386,905,10],[424,872,14],9,8], [[350,915,16],[322,850,14],10,-8], [[404,915,0],[498,868,-14],13,12],
  [[352,1172,12],[320,1166,16],8,6], [[394,1186,12],[424,1216,18],9,-6]];
const BLOSSOMS = [[[372,838,34],25,60], [[440,850,18],16,30]];
const LEFT_BOW = [[[357,956],[351,966],[354,976]], [[353,905],[318,932],[312,976]], [[326,872],[280,914],[280,975]], [[280,884],[252,928],[258,965]]];
const RIGHT_BOW = [[[369,958],[375,967],[372,976]], [[402,928],[418,952],[412,976]], [[454,897],[474,932],[456,984]], [[508,887],[526,926],[506,974]]];
const LEFT_TAIL = [[[350,974],[356,980],[361,982]], [[296,1026],[324,1040],[350,1050]], [[260,1096],[292,1112],[326,1112]], [[229,1165],[270,1160],[291,1246]]];
const RIGHT_TAIL = [[[364,980],[374,980],[384,976]], [[361,1036],[394,1042],[424,1026]], [[390,1098],[426,1104],[456,1076]], [[424,1148],[456,1174],[476,1212]]];
const BACK_TAIL = [[[352,990],[358,992],[364,990]], [[336,1050],[346,1056],[358,1050]], [[312,1100],[324,1108],[340,1098]], [[290,1150],[296,1176],[312,1160]]];
const SATIN = [[LEFT_BOW,46,17,3.4], [RIGHT_BOW,46,17,3.4], [BACK_TAIL,20,4,2.0], [RIGHT_TAIL,34,9,2.6], [LEFT_TAIL,42,10,2.8]];
const LIGHT = unit([0.0378, -0.5435, 0.8385]), HALF = unit([LIGHT[0], LIGHT[1], LIGHT[2] + 1]);
const FILL_DIR = unit([0.75, 0.15, 0.62]), KEY = tone([255,242,220]), FILLC = tone([168,184,226]), AMB = tone([255,222,186]);
const PETAL_C = tone([250,247,240]), PETAL_B = tone([224,214,130]);
const HEART = tone([120,62,10]), MIDDLE = tone([244,132,12]), RIM = tone([255,196,24]), DISC_DARK = tone([54,26,8]);
const STEM_C = tone([100,142,48]), LEAF_C = tone([68,126,46]), CUT_C = tone([236,170,62]);
const BLOSSOM_C = tone([226,170,138]), SATIN_C = tone([226,166,116]), SHINE_C = tone([255,228,184]);
const HEAD_BENDS = [[2.30,0.02],[2.71,-0.75],[4.07,-1.42],[3.07,-1.16],[4.06,-1.43],[4.27,-1.28],[2.39,-0.20],[3.20,-1.25],[4.15,-1.38],[3.46,-1.40],[3.59,-1.44],[3.69,-1.46]];
const BENDS = [[363,968,0,0],[270,925,0.83,-0.05],[505,930,1.32,-0.51],[355,1090,0.63,-0.21],[370,1270,0,0],[260,1190,4.58,2.20],[462,1180,1.01,2.85]];
const NONE = 0, PETAL = 1, POLLEN = 2, STEM = 3, LEAF = 4, SAT = 5, MOTE = 6, SPARK = 7;

/* ───── z-buffer the point clouds are splatted into ───── */
const N = SW * SH;
let zbuf = new Float32Array(N).fill(-90), tr = new Float32Array(N * 9), kinds = new Uint8Array(N);
/* trait layout: nx ny nz r g b gloss nook thin */
function splat(x, y, z, nx, ny, nz, r, g, b, kind, gloss, nook, thin) {
  const px = floor(x * K + SHIFT[0]), py = floor(y * K + SHIFT[1]);
  if (px < 0 || py < 0 || px >= SW || py >= SH) return;
  const i = py * SW + px;
  if (z < zbuf[i]) return;
  zbuf[i] = z; kinds[i] = kind;
  const o = i * 9;
  tr[o] = nx; tr[o+1] = ny; tr[o+2] = nz; tr[o+3] = r; tr[o+4] = g; tr[o+5] = b;
  tr[o+6] = gloss; tr[o+7] = nook; tr[o+8] = thin;
}

/* normals of an nu×nv grid of points (np.gradient + cross, facing the viewer) */
function gridNormals(P, nu, nv) {
  const out = new Float32Array(nu * nv * 3);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const s = (i === nu - 1) ? nu - 2 : i;          // last row repeats the one before
    const a = (min(nu-1, s+1)*nv + j)*3, b = (max(0, s-1)*nv + j)*3, fu = (s > 0 && s < nu-1) ? 0.5 : 1;
    const c = (s*nv + min(nv-1, j+1))*3, d = (s*nv + max(0, j-1))*3, fv = (j > 0 && j < nv-1) ? 0.5 : 1;
    const ux = (P[a]-P[b])*fu, uy = (P[a+1]-P[b+1])*fu, uz = (P[a+2]-P[b+2])*fu;
    const vx = (P[c]-P[d])*fv, vy = (P[c+1]-P[d+1])*fv, vz = (P[c+2]-P[d+2])*fv;
    let x = uy*vz - uz*vy, y = uz*vx - ux*vz, z = ux*vy - uy*vx;
    let l = max(sqrt(x*x + y*y + z*z), 1e-6); if (z < 0) l = -l;
    const o = (i*nv + j)*3; out[o] = x/l; out[o+1] = y/l; out[o+2] = z/l;
  }
  return out;
}
/* Catmull-Rom through pts (arrays of equal length) */
function spline(pts, t) {
  const n = pts.length, at = i => i < 0 ? pts[0].map((v, k) => 2*v - pts[1][k])
    : i >= n ? pts[n-1].map((v, k) => 2*v - pts[n-2][k]) : pts[i];
  const place = clamp(t, 0, 1) * (n - 1), i = min(floor(place), n - 2), f = place - i;
  const a = at(i-1), b = at(i), c = at(i+1), d = at(i+2);
  return b.map((_, k) => 0.5*(2*b[k] + (c[k]-a[k])*f + (2*a[k]-5*b[k]+4*c[k]-d[k])*f*f + (3*b[k]-a[k]-3*c[k]+d[k])*f*f*f));
}

/* ───── daisies ───── */
function buildDaisies(open) {
  const PET = data('petals'), KNOTS = data('knots'), SHADE = data('shade'), TURN = data('discTurn'), FL = data('floret');
  let petal = 0;
  FLOWERS.forEach(([place, axisIn, size, light], fi) => {
    const axis = unit(axisIn), side = unit(cross([0, 1, 0.02], axis)), up2 = cross(axis, side);
    const wx = (a, b, c) => a*side[0] + b*up2[0] + c*axis[0], wy = (a, b, c) => a*side[1] + b*up2[1] + c*axis[1],
          wz = (a, b, c) => a*side[2] + b*up2[2] + c*axis[2];
    const [cx, cy, cz] = place;
    const o = open ? open[fi] : 1;                        // 0 = closed bud, 1 = the original flower
    if (o < 0) { petal += 49; return; }                   // leave the head out
    const heart = 0.5 + 0.5*ss(0, 1, o);                  // the centre swells as the bud opens

    /* petals: coarse 15×13 sheets, linearly refined */
    const longest = size*(1 - DS*0.7), widest = 2.3*size*PW*1.16;
    const fu = ceil(longest*DENSITY*1.25) + 4, fv = ceil(widest*DENSITY*1.15) + 4;
    const lo = (count, fine) => Array.from({length: fine}, (_, i) => {
      const p = i*(count-1)/(fine-1), l = min(floor(p), count-2); return [l, p - l]; });
    const down = lo(GU, fu), across = lo(GV, fv), veinT = lo(12, fv);
    for (let q = 0; q < 49; q++, petal++) {
      const [turn, len, rise, lift, wide, curl, skew, wave] = PET.subarray(petal*8, petal*8+8);
      const row = q < 21 ? 0 : q < 40 ? 1 : 2;
      const own = ss(0, 1, clamp(o*1.45 - row*0.2 - 0.06*(1 + sin(wave*3)), 0, 1));   // outer petals unfurl first
      const reach = size*(1 - 0.7*DS)*len*(0.5 + 0.5*own), P = new Float32Array(GU*GV*3);
      let out = size*DS*(0.96 - 0.035*lift)*heart, up = 0.4*lift - 2, prev = 0;
      const ct = cos(turn), st = sin(turn);
      for (let i = 0; i < GU; i++) {
        const u = 1 - pow(1 - i/(GU-1), 1.7), bend = ((rise + curl*pow(u, 1.4))*own + (88 - row*4 + 34*u*u)*(1 - own))*Math.PI/180, cb = cos(bend), sb = sin(bend);
        out += reach*cb*(u - prev); up += reach*sb*(u - prev); prev = u;
        const tip = pow(clamp(1 - pow(clamp((u-0.6)/0.4, 0, 1), 2.6), 0, 1), 0.55);
        const half = size*PW*wide*(0.45 + 0.62*ss(0, 0.62, u))*tip*(0.75 + 0.25*own);
        for (let j = 0; j < GV; j++) {
          const v = -1 + j/6;
          const relief = half*(0.26*v*v + 0.065*cos(2.6*Math.PI*v))*(0.5+u) + 1.3*sin(5*u+wave)*v*u;
          const shift = half*v + skew*reach*u*u;
          const notch = 0.045*reach*(0.5 - 0.5*cos(3*Math.PI*v))*pow(u, 8);
          const radial = out - sb*relief - cb*notch, height = up + cb*relief;
          const a = radial*ct - shift*st, b = radial*st + shift*ct, o = (i*GV+j)*3;
          P[o] = wx(a,b,height) + cx; P[o+1] = wy(a,b,height) + cy; P[o+2] = wz(a,b,height) + cz;
        }
      }
      const Nn = gridNormals(P, GU, GV), tmp = new Float32Array(GU*fv*6);
      for (let i = 0; i < GU; i++) for (let j = 0; j < fv; j++) {
        const [l, f] = across[j], a = (i*GV+l)*3, b = a+3, o = (i*fv+j)*6;
        for (let c = 0; c < 3; c++) { tmp[o+c] = P[a+c]*(1-f) + P[b+c]*f; tmp[o+3+c] = Nn[a+c]*(1-f) + Nn[b+c]*f; }
      }
      const green = (1 - own)*(row === 0 ? 1 : 0.6);
      const kn = KNOTS.subarray(petal*24, petal*24+24), shade0 = SHADE[petal];
      const veins = veinT.map(([l, f]) => [kn[l]*(1-f) + kn[l+1]*f, kn[12+l]*(1-f) + kn[13+l]*f]);
      for (let i = 0; i < fu; i++) {
        const [l, f] = down[i], u = i/(fu-1), w = ss(0.02, 0.30, u), nook = 0.42 + 0.58*ss(0, 0.42, u);
        const r0 = PETAL_B[0] + (PETAL_C[0]-PETAL_B[0])*w, g0 = PETAL_B[1] + (PETAL_C[1]-PETAL_B[1])*w, b0 = PETAL_B[2] + (PETAL_C[2]-PETAL_B[2])*w;
        for (let j = 0; j < fv; j++) {
          const a = (l*fv+j)*6, b = a + fv*6, g = 1 - f;
          const s = (1 + 0.17*(veins[j][0]*(1-u) + veins[j][1]*u))*shade0*light;
          splat(tmp[a]*g+tmp[b]*f, tmp[a+1]*g+tmp[b+1]*f, tmp[a+2]*g+tmp[b+2]*f,
                tmp[a+3]*g+tmp[b+3]*f, tmp[a+4]*g+tmp[b+4]*f, tmp[a+5]*g+tmp[b+5]*f,
                r0*s*(1 - 0.55*green*(1-u*u)), g0*s*(1 - 0.16*green*(1-u*u)), b0*s*(1 - 0.7*green*(1-u*u)), PETAL, 0.16, nook, 1);
        }
      }
    }

    /* disc: dark dome, florets, and the green cup behind */
    const disc = DS*size*heart, tilt = 2*DOME/DS/DS/size;
    const put = (lx, ly, lz, n, col, kind, gloss) =>
      splat(wx(lx,ly,lz)+cx, wy(lx,ly,lz)+cy, wz(lx,ly,lz)+cz, n[0], n[1], n[2], col[0], col[1], col[2], kind, gloss, 1, 0);
    const world = (a, b, c) => unit([wx(a,b,c), wy(a,b,c), wz(a,b,c)]);
    const reaches = lin(0, 1, ceil(disc*DENSITY) + 2), angles = lin(0, TAU, ceil(TAU*disc*DENSITY) + 4);
    for (const r of reaches) for (const an of angles) {
      const x = r*cos(an)*disc, y = r*sin(an)*disc, share = r*1.02;
      put(x, y, DOME*size*(1-r*r), world(x*tilt, y*tilt, 1), DISC_DARK.map(v => v*light), POLLEN, 0);
      const fx = x*1.02, fy = y*1.02;
      put(fx, fy, -3 - 0.22*size*sqrt(clamp(1.05 - share*share, 0, 1)), world(fx/size*3, fy/size*3, -0.6), LEAF_C.map(v => v*light), LEAF, 0);
    }
    const rad = 1.12*disc/sqrt(FLORETS), sd = lin(-1, 1, ceil(2*rad*DENSITY) + 2), bead = [];
    for (const y of sd) for (const x of sd) if (x*x + y*y <= 1) bead.push([x, y, sqrt(clamp(1-x*x-y*y, 0, 1))]);
    for (let i = 0; i < FLORETS; i++) {
      const share = sqrt((i+0.5)/FLORETS), turn = i*2.39996 + TURN[fi];
      const fx = share*cos(turn)*disc, fy = share*sin(turn)*disc;
      const rise = DOME*size*(1-share*share) - 0.10*disc*exp(-pow(share/0.24, 2));
      const a = ss(0.12, 0.48, share), b = ss(0.50, 0.95, share), m = FL[fi*FLORETS + i];
      const col = [0,1,2].map(c => { const ring = HEART[c] + (MIDDLE[c]-HEART[c])*a; return (ring + (RIM[c]-ring)*b)*m; });
      for (const [bx, by, bz] of bead) {
        const s = (0.35 + 0.65*bz)*light;
        put(fx+bx*rad, fy+by*rad, rise+bz*rad, world(bx + 0.8*fx*tilt, by + 0.8*fy*tilt, bz), [col[0]*s, col[1]*s, col[2]*s], POLLEN, 0.10);
      }
    }
  });
}

/* ───── stems, leaves, buds ───── */
function buildGreens() {
  const ST = data('stems'), GR = data('grain'), BL = data('blossoms');
  for (let s = 0; s < 16; s++) {
    const line = Array.from({length: 64}, (_, i) => Array.from(ST.subarray((s*64+i)*3, (s*64+i)*3+3)));
    const nt = ceil(760*DENSITY), path = [];
    for (let i = 0; i < nt; i++) path.push(spline(line, i/(nt-1)));
    const grain = GR.subarray(s*8, s*8+8), v = lin(-1, 1, ceil(2*4.2*1.08*DENSITY) + 2);
    const g = v.map(x => { const p = (x+1)*3, l = min(floor(p), 5); return 1 + 0.16*(grain[1+l] + (grain[2+l]-grain[1+l])*(p-l)); });
    for (let i = 0; i < nt; i++) {
      const t = i/(nt-1), a = path[min(nt-1, i+1)], b = path[max(0, i-1)];
      const along = unit([a[0]-b[0], a[1]-b[1], a[2]-b[2]]), side = unit(cross(along, [0,0,1]));
      let front = cross(side, along); if (front[2] < 0) front = front.map(x => -x);
      const r = 4.2*(1.08 - 0.22*t), w = ss(0, 0.05, t), p = path[i];
      const col = [0,1,2].map(c => (CUT_C[c] + (STEM_C[c]-CUT_C[c])*w)*grain[0]);
      for (let j = 0; j < v.length; j++) {
        const q = sqrt(max(0, 1 - v[j]*v[j]));
        const nx = side[0]*v[j]+front[0]*q, ny = side[1]*v[j]+front[1]*q, nz = side[2]*v[j]+front[2]*q;
        splat(p[0]+nx*r, p[1]+ny*r, p[2]+nz*r, nx, ny, nz, col[0]*g[j], col[1]*g[j], col[2]*g[j], STEM, 0.22, 1, 0);
      }
    }
  }
  for (const [base, tip, width, bend] of LEAVES) {
    const span = [tip[0]-base[0], tip[1]-base[1], tip[2]-base[2]], len = hypot(...span);
    const u = lin(0, 1, ceil(1.2*len*DENSITY) + 3), v = lin(-1, 1, ceil(2*width*DENSITY) + 4);
    const side = unit([-span[1], span[0], 0]), nu = u.length, nv = v.length, P = new Float32Array(nu*nv*3);
    for (let i = 0; i < nu; i++) {
      const half = width*pow(sin(3.14*(0.08 + 0.92*u[i])), 0.8), sw = bend*sin(Math.PI*u[i]);
      for (let j = 0; j < nv; j++) {
        const o = (i*nv+j)*3;
        for (let c = 0; c < 3; c++) P[o+c] = base[c] + span[c]*u[i] + side[c]*(sw + half*v[j]);
        P[o+2] += 0.35*half*abs(v[j]) + 6*sin(Math.PI*u[i]);
      }
    }
    const Nn = gridNormals(P, nu, nv);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const o = (i*nv+j)*3, vein = 1 + 0.25*exp(-pow(v[j]/0.10, 2)) + 0.10*sin(26*u[i] - 5*abs(v[j]));
      splat(P[o], P[o+1], P[o+2], Nn[o], Nn[o+1], Nn[o+2], LEAF_C[0]*vein, LEAF_C[1]*vein, LEAF_C[2]*vein, LEAF, 0.18, 1, 0.5);
    }
  }
  let b = 0;
  for (const [center, radius, count] of BLOSSOMS) {
    const size = 0.27*radius, sd = lin(-1, 1, ceil(2.4*size*DENSITY) + 3), n = sd.length;
    for (let k = 0; k < count; k++, b++) {
      const [wxx, wyy, wzz, p1, p2, shade] = BL.subarray(b*6, b*6+6), P = new Float32Array(n*n*3);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const x = sd[j], y = sd[i], reach = hypot(x, y), o = (i*n+j)*3;
        P[o] = center[0] + wxx*(radius-size) + x*size;
        P[o+1] = center[1] + wyy*(radius-size)*0.8 + y*size;
        P[o+2] = center[2] + wzz*(radius-size)*0.7 + (0.8*sqrt(clamp(1-reach*reach, 0, 1)) + 0.3*sin(7*x+p2))*size;
      }
      const Nn = gridNormals(P, n, n);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const x = sd[j], y = sd[i], reach = hypot(x, y), frill = 0.72 + 0.28*cos(5*Math.atan2(y, x) + p1), o = (i*n+j)*3;
        if (reach < frill) splat(P[o], P[o+1], P[o+2], Nn[o], Nn[o+1], Nn[o+2],
          BLOSSOM_C[0]*shade, BLOSSOM_C[1]*shade, BLOSSOM_C[2]*shade, LEAF, 0, 0.4 + 0.6*reach/frill, 0);
      }
    }
  }
}

/* ───── satin bow ───── */
function buildBow() {
  const OFF = data('satin');
  SATIN.forEach(([rows, depth, bulge, folds], number) => {
    const loop = number < 2, u = lin(0, 1, ceil((loop?170:300)*DENSITY) + 4), v = lin(-1, 1, ceil((loop?130:100)*DENSITY));
    const nu = u.length, nv = v.length, off = OFF.subarray(number*4, number*4+4), P = new Float32Array(nu*nv*3);
    const lanes = Array.from(v, x => rows.map(r => spline(r, 0.5 + 0.5*x)));
    for (let i = 0; i < nu; i++) {
      const gather = exp(-u[i]/0.30), body = pow(sin(3.14*(0.04 + 0.96*u[i])), 0.8);
      for (let j = 0; j < nv; j++) {
        const w = v[j], flat = spline(lanes[j], u[i]), o = (i*nv+j)*3;
        let h = loop ? body*(1 - 0.75*w*w) : 0.7*sin(4.4*u[i] + off[0] + 0.7*w)*ss(0, 0.3, u[i]);
        h = bulge*h + folds*(1 + 0.6*u[i])*sin(folds*1.5*w + off[1] + 2.2*u[i])*ss(0.02, 0.25, u[i]);
        h += 2.4*gather*sin(11*w + off[2]) + 1.5*sin(6.5*w - 5*u[i] + off[3])*body;
        P[o] = flat[0]; P[o+1] = flat[1]; P[o+2] = depth + h;
      }
    }
    const Nn = gridNormals(P, nu, nv);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const o = (i*nv+j)*3, hem = 1 - 0.22*exp(-pow((abs(v[j]) - 0.93)/0.018, 2));
      const s = hem*(1 - 0.45*exp(-u[i]/0.30));
      splat(P[o], P[o+1], P[o+2], Nn[o], Nn[o+1], Nn[o+2], SATIN_C[0]*s, SATIN_C[1]*s, SATIN_C[2]*s, SAT, 1, 1, 0.25);
    }
  });
  const turn = lin(0, Math.PI, ceil(60*DENSITY)), tall = lin(-1, 1, ceil(50*DENSITY));
  const nu = tall.length, nv = turn.length, P = new Float32Array(nu*nv*3);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const ring = sqrt(clamp(1 - pow(abs(tall[i]), 2.6), 0, 1)), wrap = 1 + 0.06*sin(9*tall[i] + 1.6*cos(turn[j]) + 1), o = (i*nv+j)*3;
    P[o] = 16*ring*cos(turn[j])*wrap + KNOT[0]; P[o+1] = 14.5*tall[i] + KNOT[1]; P[o+2] = 15*ring*sin(turn[j])*wrap + 46;
  }
  const Nn = gridNormals(P, nu, nv);
  for (let o = 0; o < P.length; o += 3)
    splat(P[o], P[o+1], P[o+2], Nn[o], Nn[o+1], Nn[o+2], SATIN_C[0], SATIN_C[1], SATIN_C[2], SAT, 1, 1, 0);
}

/* ───── blur (zero padded box, like the original) ───── */
function boxBlur(src, dst, w, h, ch, r, axis) {
  const len = axis ? w : h, lines = axis ? h : w, step = axis ? ch : w*ch, line = axis ? w*ch : ch, inv = 1/(2*r+1);
  for (let l = 0; l < lines; l++) for (let c = 0; c < ch; c++) {
    const base = l*line + c; let sum = 0;
    for (let i = 0; i < r && i < len; i++) sum += src[base + i*step];
    for (let i = 0; i < len; i++) {
      if (i + r < len) sum += src[base + (i+r)*step];
      if (i - r - 1 >= 0) sum -= src[base + (i-r-1)*step];
      dst[base + i*step] = sum*inv;
    }
  }
}
function softBlur(a, b, w, h, ch, r) { for (let n = 0; n < 3; n++) { boxBlur(a, b, w, h, ch, r, 0); boxBlur(b, a, w, h, ch, r, 1); } }

/* ───── one-time render of the lit bouquet ───── */
const still = new Float32Array(N*3), stillKind = new Uint8Array(N);
let box;                                   // bounding box of the geometry
function shadeScene() {
  const around = new Float32Array(N), tmp = new Float32Array(N);
  for (let i = 0; i < N; i++) around[i] = max(zbuf[i], -45);
  softBlur(around, tmp, SW, SH, 1, max(1, round(7*K/1.7)));
  const steps = [3,6,10,15,21,28,37,48,62,78];
  let x0 = SW, x1 = 0, y0 = SH, y1 = 0;
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
    const i = y*SW + x, kind = kinds[i];
    if (!kind) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    const o = i*9, depth = zbuf[i], nx = tr[o], ny = tr[o+1], nz = tr[o+2];
    const nook = tr[o+7]*(1 - 0.72*ss(0, 34, around[i] - depth));
    const facing = nx*LIGHT[0] + ny*LIGHT[1] + nz*LIGHT[2];
    const lit = clamp((facing + 0.12)/1.12, 0, 1) + 0.30*tr[o+8]*clamp(0.35 - facing, 0, 1);
    const px = (x - SHIFT[0])/K - CAM[0] - 10, py = (y - SHIFT[1])/K - CAM[1] + 60;
    const pool = 0.34 + 0.66*exp(-0.5*pow(pow(px/300, 2) + pow(py/420, 2), 1.4));
    let dark = 0;
    for (const s of steps) {
      const c = clamp(x + LIGHT[0]*s*K, 0, SW-1) | 0, r = clamp(y + LIGHT[1]*s*K, 0, SH-1) | 0;
      const above = zbuf[r*SW + c] - depth - LIGHT[2]*s;
      if (above < 70) dark = max(dark, clamp((above - 1.2)/(5 + 0.12*s), 0, 1));
    }
    const power = 1.34*pool*(1 - 0.8*dark);
    const shine = clamp(nx*HALF[0] + ny*HALF[1] + nz*HALF[2], 0, 1), sat = kind === SAT;
    const gleam = (sat ? 0.72*pow(shine, 26) + 0.18*pow(shine, 5) : tr[o+6]*pow(shine, 14))*power*nook;
    const key = lit*power*(0.35 + 0.65*nook), amb = 0.11*nook, fill = 0.20*nook*clamp(nx*FILL_DIR[0] + ny*FILL_DIR[1] + nz*FILL_DIR[2], 0, 1);
    for (let c = 0; c < 3; c++)
      still[i*3+c] = tr[o+3+c]*(key*KEY[c] + amb*AMB[c] + fill*FILLC[c]) + gleam*KEY[c]*(sat ? SHINE_C[c] : 1);
  }
  stillKind.set(kinds);
  box = [x0, x1, y0, y1];
}

/* ───── bend field: the original's lean, plus wind on top ───── */
const SHR = 8, BR = ceil(SH/SHR) + 1, BC = ceil(SW/SHR) + 1;
const anchors = FLOWERS.map((f, i) => [f[0][0], f[0][1], ...HEAD_BENDS[i]]).concat(BENDS);
const NA = anchors.length, weights = new Float32Array(BR*BC*NA), bend = new Float32Array(BR*BC*2);
for (let r = 0; r < BR; r++) for (let c = 0; c < BC; c++) {
  const x = (c*SHR - SHIFT[0])/K, y = (r*SHR - SHIFT[1])/K;
  const w = anchors.map(a => exp(-((x-a[0])**2 + (y-a[1])**2)/(78*78))), sum = w.reduce((s, v) => s+v, 0) + 0.02;
  w.forEach((v, i) => weights[(r*BC+c)*NA+i] = v/sum);
}
function setBend(t, wind) {
  const move = anchors.map((a, i) => {
    /* flower heads and the leaf tips sway; knot and stem feet stay put */
    const amp = i < 12 ? 5.5 : (i === 13 || i === 14) ? 2.5 : 0, ph = a[0]*0.012 + i*0.7;
    return [a[2] + wind*amp*(sin(t*1.25 + ph) - sin(ph) + 0.3*(sin(t*2.6 + 2*ph) - sin(2*ph))),
            a[3] + wind*amp*0.3*(sin(t*1.7 + ph) - sin(ph))];
  });
  for (let n = 0; n < BR*BC; n++) {
    let x = 0, y = 0;
    for (let i = 0; i < NA; i++) { const w = weights[n*NA+i]; x += w*move[i][0]; y += w*move[i][1]; }
    bend[n*2] = x*K; bend[n*2+1] = y*K;
  }
}

const image = new Float32Array(N*3), kind = new Uint8Array(N);
/* warp the lit frame; `grow` < 1 reveals it outward from the knot */
function lean(light, grow) {
  image.fill(0); kind.fill(0);
  const [x0, x1, y0, y1] = box, slack = 30;
  const kx = KNOT[0]*K + SHIFT[0], ky = KNOT[1]*K + SHIFT[1], edge = 40 + grow*900;
  for (let y = max(0, y0-slack); y < min(SH, y1+slack); y++) {
    const r = floor(y/SHR), fr = y/SHR - r;
    for (let x = max(0, x0-slack); x < min(SW, x1+slack); x++) {
      const c = floor(x/SHR), fc = x/SHR - c, a = (r*BC+c)*2, b = a+2, d = a + BC*2, e = d+2;
      const mx = (bend[a]*(1-fr) + bend[d]*fr)*(1-fc) + (bend[b]*(1-fr) + bend[e]*fr)*fc;
      const my = (bend[a+1]*(1-fr) + bend[d+1]*fr)*(1-fc) + (bend[b+1]*(1-fr) + bend[e+1]*fr)*fc;
      const sx = clamp(x - mx, 0, SW - 1.01), sy = clamp(y - my, 0, SH - 1.01);
      const ix = sx | 0, iy = sy | 0, fx = sx - ix, fy = sy - iy, p = iy*SW + ix;
      const near = p + (fx > 0.5 ? 1 : 0) + (fy > 0.5 ? SW : 0);
      if (!stillKind[p] && !stillKind[p+1] && !stillKind[p+SW] && !stillKind[p+SW+1]) continue;
      let m = light;
      if (grow < 1) { m *= clamp((edge - hypot(x-kx, y-ky))/40, 0, 1); if (m <= 0) continue; }
      const o = (y*SW+x)*3, q = p*3, q2 = q + SW*3;
      for (let k = 0; k < 3; k++) image[o+k] = m*((still[q+k]*(1-fx) + still[q+3+k]*fx)*(1-fy) + (still[q2+k]*(1-fx) + still[q2+3+k]*fx)*fy);
      kind[y*SW+x] = stillKind[near];
    }
  }
}

/* ───── drifting petals ───── */
const DR = data('drift'), NU = ceil(1.15*50*1.3*DENSITY) + 3, NV = ceil(2.6*50*0.2*1.3*DENSITY) + 4;
const shape = new Float32Array(NU*NV*3), dcol = new Float32Array(NU*NV*3);
for (let i = 0; i < NU; i++) {
  const u = i/(NU-1), tip = pow(clamp(1 - pow(clamp((u-0.6)/0.4, 0, 1), 2.6), 0, 1), 0.55);
  const half = 0.2*(0.45 + 0.62*ss(0, 0.62, u))*tip, w = ss(0.02, 0.30, u);
  for (let j = 0; j < NV; j++) {
    const v = -1 + 2*j/(NV-1), o = (i*NV+j)*3;
    shape[o] = half*v; shape[o+1] = u - 0.5; shape[o+2] = 0.55*(u-0.5)**2 + 0.5*half*v*v;
    const s = 1 - 0.16*cos(2.6*Math.PI*v)**2;
    for (let c = 0; c < 3; c++) dcol[o+c] = (PETAL_B[c] + (PETAL_C[c]-PETAL_B[c])*w)*s;
  }
}
const shapeN = gridNormals(shape, NU, NV);
const turning = (x, y, z) => {
  const T = [1,0,0, 0,cos(x),-sin(x), 0,sin(x),cos(x)], R = [cos(y),0,sin(y), 0,1,0, -sin(y),0,cos(y)],
        S = [cos(z),-sin(z),0, sin(z),cos(z),0, 0,0,1];
  const mm = (a, b) => [0,1,2,3,4,5,6,7,8].map(n => { const r = n/3|0, c = n%3; return a[r*3]*b[c] + a[r*3+1]*b[3+c] + a[r*3+2]*b[6+c]; });
  return mm(mm(T, R), S);
};
function drift(t, light) {
  const tall = SH/K + 200, top = CAM[1] - tall/2;
  for (let n = 0; n < 22; n++) {
    const d = DR.subarray(n*13, n*13+13), [x0, y0, front, len] = d;
    const spin = turning(t*(0.25 + (n%5)*0.09), t*(0.18 + (n%3)*0.11), t*((n%2 ? 1 : -1)*0.22));
    const base = d.subarray(4, 13);
    const M = [0,1,2,3,4,5,6,7,8].map(k => { const r = k/3|0, c = k%3; return base[r*3]*spin[c] + base[r*3+1]*spin[3+c] + base[r*3+2]*spin[6+c]; });
    const speed = (front ? 26 : 15) + (n%4)*3;
    const cx = x0 + 14*(sin(t*0.6 + n) - sin(n)), cy = top + ((y0 - top + t*speed) % tall);
    stamp(M, len, cx, cy, (front ? 1 : 0.55)*1.10*1.34*light, front);
  }
}
function stamp(M, len, cx, cy, dim, front) {
    for (let o = 0; o < NU*NV*3; o += 3) {
      const a = shape[o]*len, b = shape[o+1]*len, c = shape[o+2]*len;
      const x = floor((a*M[0] + b*M[3] + c*M[6] + cx)*K + SHIFT[0]), y = floor((a*M[1] + b*M[4] + c*M[7] + cy)*K + SHIFT[1]);
      if (x < 0 || y < 0 || x >= SW || y >= SH) continue;
      const i = y*SW + x;
      if (!front && kind[i]) { if (kind[i] !== PETAL || image[i*3+2] >= 0) continue; }
      const A = shapeN[o], B = shapeN[o+1], C = shapeN[o+2];
      let nx = A*M[0] + B*M[3] + C*M[6], ny = A*M[1] + B*M[4] + C*M[7], nz = A*M[2] + B*M[5] + C*M[8];
      if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const f = nx*LIGHT[0] + ny*LIGHT[1] + nz*LIGHT[2];
      const l = (0.20 + clamp(f, 0, 1) + 0.30*clamp(0.35 - f, 0, 1))*dim;
      image[i*3] = dcol[o]*l*KEY[0]; image[i*3+1] = dcol[o+1]*l*KEY[1]; image[i*3+2] = dcol[o+2]*l*KEY[2];
      kind[i] = PETAL;
    }
}

/* ───── motes and four-point sparkles ───── */
const MO = data('motes'), SP = data('sparks');
function spot(x, y, reach, fn) {
  const l = max(0, (x|0) - reach), r = min(SW, (x|0) + reach + 1), t = max(0, (y|0) - reach), b = min(SH, (y|0) + reach + 1);
  for (let j = t; j < b; j++) for (let i = l; i < r; i++) fn(j*SW+i, abs(i+0.5-x), abs(j+0.5-y));
}
function addLight(i, g, col, limit, k) {
  image[i*3] += g*col[0]; image[i*3+1] += g*col[1]; image[i*3+2] += g*col[2];
  if (g > limit) kind[i] = k;
}
function specks(t, light) {
  const mc = tone([255,196,96]), sc = tone([255,240,212]);
  for (let n = 0; n < 120; n++) {
    const [px, py, l0, sz] = MO.subarray(n*4, n*4+4);
    const l = l0*(1 + 0.35*sin(t*1.9 + n) - 0.35*sin(n))*light;
    if (l <= 0.06) continue;
    const x = (px + 9*(sin(t*0.5 + n*2.1) - sin(n*2.1)))*K + SHIFT[0];
    const y = (py + 12*(sin(t*0.37 + n) - sin(n)))*K + SHIFT[1];
    const s = max(0.75, sz*K);
    spot(x, y, ceil(2.5*s), (i, dx, dy) => addLight(i, l*exp(-(dx*dx+dy*dy)/(s*s)), mc, 0.25, MOTE));
  }
  for (let n = 0; n < 64; n++) {
    const [px, py, l0, reach] = SP.subarray(n*4, n*4+4);
    const rate = 0.9 + (n%7)*0.22, ph = n*2.4;
    const l = clamp(l0*(0.5 + 0.5*cos(t*rate)) + 0.8*(max(0, sin(t*rate*0.5 + ph))**12 - max(0, sin(ph))**12), 0, 1)*light;
    if (l <= 0.03) continue;
    let x = px*K + SHIFT[0], y = py*K + SHIFT[1];
    const b = (clamp(floor(y/SHR), 0, BR-1)*BC + clamp(floor(x/SHR), 0, BC-1))*2;
    x += bend[b]; y += bend[b+1];
    const arm = reach*K*(0.45 + 0.55*l), thin = max(0.6, K), a2 = 0.55*arm;
    spot(x, y, ceil(1.5*arm), (i, dx, dy) => {
      const s = exp(-((dy/thin)**2) - (dx/a2)**2) + exp(-((dx/thin)**2) - (dy/a2)**2) + 0.8*exp(-(dx*dx+dy*dy)/((2.2*K)**2));
      addLight(i, 3*l*s, sc, 0.35, SPARK);
    });
  }
}

/* ───── bloom ───── */
const SHRINK = 3, GH = ceil(SH/SHRINK), GW = ceil(SW/SHRINK), GN = GW*GH*3;
const bright = new Float32Array(GN), g1 = new Float32Array(GN), g2 = new Float32Array(GN), glow = new Float32Array(GN);
function bloom(amount) {
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const p = ((y*3+j)*SW + x*3+i)*3; r += min(image[p], 1); g += min(image[p+1], 1); b += min(image[p+2], 1);
    }
    r /= 9; g /= 9; b /= 9;
    const k = clamp((max(r, g, b) - 0.40)/0.60, 0, 1), o = (y*GW+x)*3;
    bright[o] = r*k; bright[o+1] = g*k; bright[o+2] = b*k;
  }
  glow.fill(0);
  [[2, 0.20], [6, 0.16], [18, 0.12]].forEach(([rad, gain]) => {
    g1.set(bright); softBlur(g1, g2, GW, GH, 3, max(1, round(rad*SW/WIDTH*4/SHRINK)));
    for (let i = 0; i < GN; i++) glow[i] += gain*g1[i];
  });
  const tint = [1.0, 0.84, 0.62];
  for (let i = 0; i < GN; i++) glow[i] = max(glow[i]*tint[i%3] - 0.003, 0)*amount;
}
/* bilinear upsample tables */
const table = (full, small, scale) => Array.from({length: full}, (_, i) => {
  const p = clamp((i+0.5)*scale - 0.5, 0, small-1), l = min(floor(p), small-2); return [l, p-l]; });
const GY = table(SH, GH, 1/SHRINK), GX = table(SW, GW, 1/SHRINK);
function glowAt(r0, c0, out) {
  const [y, fy] = r0, [x, fx] = c0, a = (y*GW+x)*3, b = a + GW*3;
  for (let k = 0; k < 3; k++) out[k] = (glow[a+k]*(1-fy) + glow[b+k]*fy)*(1-fx) + (glow[a+3+k]*(1-fy) + glow[b+3+k]*fy)*fx;
}

/* ───── characters ───── */
const EDGE_CHARS = "/\\|_-=()[]<>^v~'`\",.:;+*LJTYV7rjilcoxzbdpq";
const WORDS = [null, "dayseyedaisybloom", "sunlight", "stem", "leaf", "satinribbon", "\u00b7*", "*+\u00b7"];
const code = c => CHARS.indexOf(c), BLANK = code(" ");
const wordCodes = WORDS.map(w => w && Array.from(w, code));
const edgeCodes = [...new Set(EDGE_CHARS)].map(code), NE = edgeCodes.length, shapes = new Float32Array(NE*NS);
edgeCodes.forEach((c, e) => {
  const a = ATLAS.subarray(c*CW*CH, (c+1)*CW*CH), s = new Float32Array(NS);
  for (let j = 0; j < AY; j++) for (let i = 0; i < AX; i++) {       // area-average 4×6 down to 3×5
    let sum = 0, area = 0;
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      const w = max(0, min(x+1, (i+1)*CW/AX) - max(x, i*CW/AX))*max(0, min(y+1, (j+1)*CH/AY) - max(y, j*CH/AY));
      sum += w*a[y*CW+x]; area += w;
    }
    s[j*AX+i] = sum/area/255;
  }
  const mean = s.reduce((p, v) => p+v, 0)/NS, len = max(hypot(...s.map(v => v-mean)), 1e-6);
  for (let k = 0; k < NS; k++) shapes[e*NS+k] = (s[k]-mean)/len;
});
const SRY = 1600, rowSrc = table(SRY, SH, SH/SRY);
const kindRow = Int32Array.from({length: SRY}, (_, i) => floor((i+0.5)*SH/SRY));
const NC = COLS*ROWS, ch = new Int16Array(NC), front = new Float32Array(NC*3), back = new Float32Array(NC*3);
const cellKind = new Uint8Array(NC), color = new Float32Array(NC*3), level = new Float32Array(NC),
      l1 = new Float32Array(NC), around = new Float32Array(NC), blocks = new Float32Array(NC*NS*3);
function expose(r, g, b, out, o, mul) {
  const gray = 0.30*r + 0.59*g + 0.11*b;
  r = max(gray + (r-gray)*1.22, 0)*1.30; g = max(gray + (g-gray)*1.22, 0)*1.30; b = max(gray + (b-gray)*1.22, 0)*1.30;
  const peak = max(r, g, b, 1e-6), shown = peak > 0.75 ? 1 - 0.25*exp(-(peak-0.75)/0.25) : peak, s = shown/peak;
  const w = 0.60*ss(0.85, 2.2, peak);
  r *= s; g *= s; b *= s;
  out[o] = (r + (shown-r)*w)*mul; out[o+1] = (g + (shown-g)*w)*mul; out[o+2] = (b + (shown-b)*w)*mul;
}
const flat = (list, k) => Float32Array.from(list, v => v[k]);
const rowL = Int32Array.from(rowSrc, v => v[0]), rowF = flat(rowSrc, 1);
const gyL = Int32Array.from(GY, v => v[0]), gyF = flat(GY, 1), gxL = Int32Array.from(GX, v => v[0]), gxF = flat(GX, 1);
function characters() {
  level.fill(1e-4);
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    const idx = row*COLS + col;
    let kd = 0;
    for (let j = 0; j < AY; j++) {
      const kr = kindRow[row*AY + j]*SW + col*AX;
      for (let i = 0; i < AX; i++) if (kind[kr+i] > kd) kd = kind[kr+i];
    }
    cellKind[idx] = kd; ch[idx] = BLANK;
    if (!kd) continue;
    let R = 0, Gs = 0, B = 0;
    for (let j = 0; j < AY; j++) {
      const sy = row*AY + j, y = rowL[sy], f = rowF[sy];
      for (let i = 0; i < AX; i++) {
        const x = col*AX + i, a = (y*SW + x)*3, b = a + SW*3, p = (idx*NS + j*AX + i)*3, fx = gxF[x];
        const g = (gyL[y]*GW + gxL[x])*3, h = g + GW*3, fy = gyF[y], w00 = (1-fy)*(1-fx), w01 = (1-fy)*fx, w10 = fy*(1-fx), w11 = fy*fx;
        for (let c = 0; c < 3; c++) {
          const v = image[a+c]*(1-f) + image[b+c]*f + 0.25*(glow[g+c]*w00 + glow[g+3+c]*w01 + glow[h+c]*w10 + glow[h+3+c]*w11);
          blocks[p+c] = v < 0 ? 0 : v > 1 ? 1 : v;
        }
        R += blocks[p]; Gs += blocks[p+1]; B += blocks[p+2];
      }
    }
    R /= NS; Gs /= NS; B /= NS;
    color[idx*3] = R; color[idx*3+1] = Gs; color[idx*3+2] = B;
    if (max(R, Gs, B) >= 0.030) ch[idx] = wordCodes[kd][(col + 5*row) % wordCodes[kd].length];
    level[idx] = max(0.30*R + 0.59*Gs + 0.11*B, 1e-4);
  }
  boxBlur(level, l1, COLS, ROWS, 1, 1, 0); boxBlur(l1, around, COLS, ROWS, 1, 1, 1);
  const light = new Float32Array(NS), share = new Float32Array(NS);
  for (let idx = 0; idx < NC; idx++) {
    if (!cellKind[idx]) continue;
    const o = idx*3, k = clamp(1 + 0.80*(1 - around[idx]/level[idx]), 0.65, 1.5);
    expose(color[o]*k, color[o+1]*k, color[o+2]*k, front, o, 1);
    back[o] = front[o]*0.62; back[o+1] = front[o+1]*0.62; back[o+2] = front[o+2]*0.62;
    let lo = 1e9, hi = -1e9;
    for (let n = 0; n < NS; n++) {
      const p = (idx*NS+n)*3, l = 0.30*blocks[p] + 0.59*blocks[p+1] + 0.11*blocks[p+2];
      light[n] = l; if (l < lo) lo = l; if (l > hi) hi = l;
    }
    if (!(hi - lo > max(0.07, 0.26*hi))) continue;
    let mean = 0;
    for (let n = 0; n < NS; n++) { share[n] = (light[n]-lo)/(hi-lo); mean += share[n]; }
    mean /= NS;
    let best = -1e9, pick = 0;
    for (let e = 0; e < NE; e++) {
      let s = 0; for (let n = 0; n < NS; n++) s += (share[n]-mean)*shapes[e*NS+n];
      if (s > best) { best = s; pick = e; }
    }
    if (cellKind[idx] !== SPARK) ch[idx] = edgeCodes[pick];
    let br = 0, bg = 0, bb = 0, bw = 0, dr = 0, dg = 0, db = 0, dw = 0, mr = 0, mg = 0, mb = 0;
    for (let n = 0; n < NS; n++) {
      const p = (idx*NS+n)*3, a = share[n]**2, b = (1-share[n])**2;
      br += blocks[p]*a; bg += blocks[p+1]*a; bb += blocks[p+2]*a; bw += a;
      dr += blocks[p]*b; dg += blocks[p+1]*b; db += blocks[p+2]*b; dw += b;
      mr += blocks[p]; mg += blocks[p+1]; mb += blocks[p+2];
    }
    expose(br/bw*1.12, bg/bw*1.12, bb/bw*1.12, front, o, 1);
    dr /= dw; dg /= dw; db /= dw;
    expose(dr + (mr/NS-dr)*0.35, dg + (mg/NS-dg)*0.35, db + (mb/NS-db)*0.35, back, o, 0.62);
  }
}

/* ───── letters layer (1080×1920) and the small glow layer ───── */
function compose(px) {
  px.fill(0xff000000);
  let letters = 0;
  for (let idx = 0; idx < NC; idx++) {
    if (!cellKind[idx]) continue;
    const c = ch[idx], o = idx*3, x0 = (idx % COLS)*CW, y0 = (idx / COLS | 0)*CH;
    if (c !== BLANK) letters++;
    const fr = clamp(front[o], 0, 1)*255, fg = clamp(front[o+1], 0, 1)*255, fb = clamp(front[o+2], 0, 1)*255;
    const br = clamp(back[o], 0, 1)*255, bg = clamp(back[o+1], 0, 1)*255, bb = clamp(back[o+2], 0, 1)*255;
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      const q = ATLAS[c*CW*CH + y*CW + x]/255;
      px[(y0+y)*WIDTH + x0 + x] = 0xff000000 | ((bb + (fb-bb)*q + 0.5) << 16) | ((bg + (fg-bg)*q + 0.5) << 8) | (br + (fr-br)*q + 0.5);
    }
  }
  return letters;
}
function glowLayer(out) {
  for (let i = 0, o = 0; i < GN; i += 3, o += 4) {
    out[o] = min(glow[i], 1)*255 + 0.5; out[o+1] = min(glow[i+1], 1)*255 + 0.5; out[o+2] = min(glow[i+2], 1)*255 + 0.5; out[o+3] = 255;
  }
}

/* with no wind the warp never changes, so keep a copy */
let kept = null, keptKey = '';
function warp(p) {
  const key = p.wind === 0 && p.grow === 1 ? 'still' + p.light : '';
  if (key && key === keptKey) { image.set(kept[0]); kind.set(kept[1]); return; }
  setBend(p.t, p.wind); lean(p.light, p.grow);
  keptKey = key;
  if (key) kept = [image.slice(), kind.slice()];
}
return {
  build(open) {
    zbuf = new Float32Array(N).fill(-90); tr = new Float32Array(N*9); kinds = new Uint8Array(N);
    still.fill(0); keptKey = '';
    buildDaisies(open); buildGreens(); buildBow(); shadeScene();
    zbuf = tr = kinds = null;
  },
  /* eight loose petals in letters, 160×160 px each, for the page to animate */
  sprites(px) {
    image.fill(0); kind.fill(0); glow.fill(0);
    for (let n = 0; n < 8; n++) {
      const d = DR.subarray(n*13, n*13+13), x = (60 + (n%4)*120 - SHIFT[0])/K, y = (60 + (n/4|0)*120 - SHIFT[1])/K;
      stamp(d.subarray(4, 13), d[3], x, y, 1.10*1.34, true);
    }
    characters(); compose(px);
    const letters = new Array(8).fill(0);
    for (let i = 0; i < NC; i++) if (cellKind[i] && ch[i] !== BLANK) {
      const c = (i % COLS)*CW/160 | 0, r = (i/COLS | 0)*CH/160 | 0; if (c < 4 && r < 2) letters[r*4+c]++;
    }
    return letters;
  },
  /* the whole picture; `bare` leaves out everything that moves */
  frame(p, px, halo) {
    warp(p);
    if (!p.bare) { drift(p.t, p.light); specks(p.t, p.light*p.grow); }
    bloom(p.glow);
    characters();
    glowLayer(halo);
    return compose(px);
  }
};
}
