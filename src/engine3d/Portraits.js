// Live 3D portraits for the dialogue box: a small separate renderer draws the speaker's head and shoulders,
// talking and blinking while their line types out. Falls back to nothing if WebGL is unavailable.
import * as THREE from 'three';
import { Character } from './Characters.js';
import { clockFaceTexture, solid } from './Materials.js';

export class Portraits {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.gl.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.gl.outputColorSpace = THREE.SRGBColorSpace; this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(24, 1, .05, 20);
    this.scene.add(new THREE.HemisphereLight('#fff1dd', '#6a5a4a', 1.4));
    const key = new THREE.DirectionalLight('#ffe3c0', 2.6); key.position.set(1.5, 2, 3); this.scene.add(key);
    const rim = new THREE.DirectionalLight('#9cc4ff', 1.8); rim.position.set(-2, 1.5, -1.5); this.scene.add(rim);
    this.cache = {}; this.current = null; this.talking = false; this.t = 0;
  }

  _make(who) {
    if (this.cache[who]) return this.cache[who];
    let obj;
    if (who === 'watch') {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(.32, .32, .1, 48), solid('#d6a43e', { metalness: .95, roughness: .2 })); body.rotation.x = Math.PI / 2; g.add(body);
      const face = new THREE.Mesh(new THREE.CircleGeometry(.28, 48), new THREE.MeshStandardMaterial({ map: clockFaceTexture('7:42'), roughness: .3 })); face.position.z = .051; g.add(face);
      const crown = new THREE.Mesh(new THREE.TorusGeometry(.07, .022, 10, 24), solid('#d6a43e', { metalness: .95, roughness: .2 })); crown.position.y = .4; g.add(crown);
      g.position.set(0, .82, 0);
      obj = { root: g, update: (dt, talking) => { g.rotation.y = Math.sin(this.t * .8) * .3; g.rotation.z = talking ? Math.sin(this.t * 9) * .04 : 0; } };
    } else if (who === 'note') {
      const g = new THREE.Group();
      const paper = new THREE.Mesh(new THREE.PlaneGeometry(.5, .62), new THREE.MeshStandardMaterial({ map: noteTexture(), roughness: .9, side: THREE.DoubleSide }));
      paper.rotation.z = -.12; g.add(paper); g.position.set(0, .82, 0);
      obj = { root: g, update: () => { g.rotation.y = Math.sin(this.t * .7) * .15; } };
    } else {
      const ch = new Character(who === 'lamplighter' ? 'lamplighter' : who);
      ch.attach(this.scene); this.scene.remove(ch.root);
      obj = { root: ch.root, ch, update: (dt, talking) => ch.update(dt, { face: 1, talking, reduced: this.reduced }) };
      ch.turn.rotation.y = .35;
    }
    this.cache[who] = obj;
    return obj;
  }

  show(who) {
    if (this.current) this.scene.remove(this.current.root);
    this.current = who ? this._make(who) : null;
    if (this.current) this.scene.add(this.current.root);
    if (this.current?.ch?.tail) this.current.ch.tail.segs.forEach(s => this.scene.add(s));
  }

  resize() {
    const w = this.canvas.clientWidth || 120, h = this.canvas.clientHeight || 120;
    this.gl.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  render(dt) {
    if (!this.current) return;
    this.t += dt;
    this.current.update(dt, this.talking);
    this.camera.position.set(.08, .86, 1.15); this.camera.lookAt(0, .78, 0);
    this.gl.render(this.scene, this.camera);
  }
}

function noteTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 320;
  const g = c.getContext('2d');
  g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 256, 320);
  g.strokeStyle = '#b9cbe3'; g.lineWidth = 2; for (let y = 50; y < 320; y += 28) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  g.strokeStyle = '#e08a8a'; g.beginPath(); g.moveTo(36, 0); g.lineTo(36, 320); g.stroke();
  g.strokeStyle = '#2d4f8a'; g.lineWidth = 3; for (let y = 72; y < 280; y += 28) { g.beginPath(); g.moveTo(46, y); for (let x = 46; x < 220 - (y % 3) * 20; x += 8) g.lineTo(x, y + Math.sin(x * .3 + y) * 3); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
