// Full-screen 3D story scenes: the main-menu hillside, the frozen alarm clock, and the station finale.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { pbr, solid, clockFaceTexture } from './Materials.js';
import { Character } from './Characters.js';
import { buildEnvironment } from './World.js';

function lightRig(scene, target, shadow = true) {
  scene.add(new THREE.HemisphereLight('#ffe9cf', '#6a7a4a', 1.1));
  const sun = new THREE.DirectionalLight('#ffe2b8', 2.6);
  sun.position.set(target.x + 6, target.y + 9, target.z + 8); sun.target.position.copy(target);
  sun.castShadow = shadow; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02;
  const c = sun.shadow.camera; c.left = -10; c.right = 10; c.top = 10; c.bottom = -10; c.near = 1; c.far = 40;
  scene.add(sun, sun.target);
  return sun;
}

export function makeScene(kind, opts) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 16 / 9, .1, 600);
  const chars = [];
  let update = () => {};
  if (kind === 'town') {
    scene.fog = new THREE.Fog('#f2c9a0', 30, 120);
    const env = buildEnvironment(scene, 10, 6, 'garden', 5, '7:42');
    // a grassy hill in the foreground
    const hill = new THREE.Mesh(new THREE.SphereGeometry(14, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), pbr('grass', { repeat: 6 }));
    hill.scale.set(1.6, .22, .9); hill.position.set(8, .9, -3); hill.receiveShadow = true; scene.add(hill);
    const eli = new Character('eli'); eli.attach(scene); eli.root.position.set(9.4, 3.82, 1.2); chars.push(eli);
    const watchLight = new THREE.PointLight('#ffd27a', 1.6, 3, 2); scene.add(watchLight);
    lightRig(scene, new THREE.Vector3(9, 3, 0));
    let t = 0;
    update = (dt, reduced) => {
      t += dt;
      env.update(dt, t, [], reduced);
      eli.update(dt, { face: -1, reduced });
      eli.arms[1].rotation.set(-1.2, 0, .2);
      const hand = new THREE.Vector3(); eli.arms[1].children[1].getWorldPosition(hand); watchLight.position.copy(hand).add(new THREE.Vector3(0, .05, .15));
      watchLight.intensity = 1.4 + (reduced ? 0 : Math.sin(t * 2.4) * .5);
      const a = reduced ? 0 : Math.sin(t * .08) * .12;
      camera.position.set(9.4 - 3.5 + Math.sin(a) * 2, 4.8, 9.5);
      camera.lookAt(6.5, 5.2, -4);
    };
  } else if (kind === 'clock') {
    scene.background = new THREE.Color('#3a4a5c');
    const back = new THREE.Mesh(new THREE.PlaneGeometry(20, 12), pbr('wallpaper_blue', { repeat: 4 })); back.position.set(0, 3, -2.5); back.receiveShadow = true; scene.add(back);
    const table = new THREE.Mesh(new RoundedBoxGeometry(6, .3, 3, 3, .05), pbr('wood', { repeat: 2 })); table.position.set(0, -.15, 0); table.receiveShadow = true; table.castShadow = true; scene.add(table);
    // window with frozen dawn and a light shaft
    const win = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2), new THREE.MeshStandardMaterial({ color: '#ffe0b0', emissive: '#ffc884', emissiveIntensity: 1.6 })); win.position.set(2.6, 3, -2.45); scene.add(win);
    const frame = pbr('paintwood', { color: '#f5efe3' });
    [[2.6, 4.05, 2.8, .12], [2.6, 1.95, 2.8, .12], [1.25, 3, .12, 2.2], [3.95, 3, .12, 2.2], [2.6, 3, .08, 2], [2.6, 3, 2.6, .08]].forEach(([x, y, w, h]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .12), frame); m.position.set(x, y, -2.4); m.castShadow = true; scene.add(m); });
    // the alarm clock
    const clock = new THREE.Group(); clock.position.set(-.4, 0, 0); scene.add(clock);
    const bodyMat = solid('#c23b28', { roughness: .25, metalness: .35 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .6, 48), bodyMat); body.rotation.x = Math.PI / 2; body.position.y = 1.25; body.castShadow = true; clock.add(body);
    const face = new THREE.Mesh(new THREE.CircleGeometry(.86, 48), new THREE.MeshStandardMaterial({ map: clockFaceTexture('7:42'), roughness: .25 })); face.position.set(0, 1.25, .31); clock.add(face);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(.9, 32, 16, 0, Math.PI * 2, 0, .5), new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: .9, roughness: .05, thickness: .1, transparent: true, opacity: .25 })); glass.rotation.x = Math.PI / 2; glass.position.set(0, 1.25, .2); clock.add(glass);
    const brass = solid('#d6a43e', { metalness: .95, roughness: .2 });
    [-1, 1].forEach(s => { const b = new THREE.Mesh(new THREE.SphereGeometry(.38, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), brass); b.position.set(s * .62, 2.15, 0); b.rotation.z = -s * .5; b.castShadow = true; clock.add(b); });
    [-1, 1].forEach(s => { const l = new THREE.Mesh(new THREE.CylinderGeometry(.06, .08, .35, 10), brass); l.position.set(s * .6, .2, 0); l.rotation.z = s * .3; clock.add(l); });
    const second = new THREE.Mesh(new THREE.BoxGeometry(.02, .78, .01), solid('#c23b28')); second.geometry.translate(0, .36, 0); second.position.set(0, 1.25, .33); clock.add(second);
    const lamp = new THREE.PointLight('#ffcf8a', 2.5, 8); lamp.position.set(2.5, 2.5, 1.5); scene.add(lamp);
    lightRig(scene, new THREE.Vector3(0, 1, 0));
    let t = 0;
    update = (dt, reduced) => {
      t += dt;
      second.rotation.z = -Math.PI * 1.45 + (reduced ? 0 : Math.sin(t * 40) * .03); // shivering, never advancing
      clock.rotation.y = -.25 + (reduced ? 0 : Math.sin(t * .4) * .05);
      camera.position.set(-1 + (reduced ? 0 : Math.sin(t * .2) * .3), 2.2, 5.2); camera.lookAt(.2, 1.6, 0);
    };
  } else if (kind === 'station') {
    scene.fog = new THREE.Fog('#d9b49a', 20, 90);
    const env = buildEnvironment(scene, 14, 5, 'station', 11, '7:41');
    const plat = new THREE.Mesh(new RoundedBoxGeometry(40, 1, 6, 2, .05), pbr('stationbrick', { repeat: 8 })); plat.position.set(7, .5, 0); plat.receiveShadow = true; scene.add(plat);
    const boards = new THREE.Mesh(new THREE.PlaneGeometry(40, 6), pbr('wood', { repeat: 10, color: '#b9a48c' })); boards.rotation.x = -Math.PI / 2; boards.position.set(7, 1.01, 0); boards.receiveShadow = true; scene.add(boards);
    const iron = solid('#2b3a44', { metalness: .6, roughness: .45 });
    for (let x = -2; x < 20; x += 5) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, 4, 12), iron); p.position.set(x, 3, -2.2); p.castShadow = true; scene.add(p); }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(30, .2, 4), pbr('roof', { repeat: 6, color: '#8aa0b0' })); canopy.position.set(7, 5.05, -1); canopy.rotation.x = .1; canopy.castShadow = true; scene.add(canopy);
    const clockG = new THREE.Group(); clockG.position.set(4, 4.2, -1.6); scene.add(clockG);
    const cf = new THREE.Mesh(new THREE.CircleGeometry(.5, 40), new THREE.MeshStandardMaterial({ map: clockFaceTexture('7:42'), roughness: .3 })); cf.position.z = .06; clockG.add(cf);
    const cr = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, .12, 40), solid('#1d2b36', { metalness: .6 })); cr.rotation.x = Math.PI / 2; clockG.add(cr);
    const gus = new Character('gus'), eli = new Character('eli'), felix = new Character('felix'), lamp = new Character('lamplighter');
    [[gus, 3.2], [eli, 5.2], [felix, 6.2], [lamp, 13.5]].forEach(([c, x]) => { c.attach(scene); c.root.position.set(x, 1.02, .4); c.root.scale.setScalar(1.25); chars.push(c); });
    // the streetlamp the Lamplighter is putting out
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.06, .09, 3.2, 12), iron); post.position.set(14.5, 2.6, -.4); post.castShadow = true; scene.add(post);
    const lampMat = new THREE.MeshStandardMaterial({ color: '#fff0c8', emissive: '#ffcf7a', emissiveIntensity: 2.5 });
    const lampHead = new THREE.Mesh(new RoundedBoxGeometry(.4, .5, .4, 2, .05), lampMat); lampHead.position.set(14.5, 4.4, -.4); scene.add(lampHead);
    const lampLight = new THREE.PointLight('#ffcf80', 3, 6, 1.6); lampLight.position.set(14.5, 4.1, .2); scene.add(lampLight);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 3.4, 8), solid('#16141a')); pole.position.set(14.1, 3.1, .2); pole.rotation.z = .3; scene.add(pole);
    lightRig(scene, new THREE.Vector3(7, 1, 0));
    let t = 0;
    update = (dt, reduced) => {
      t += dt;
      env.update(dt, t, [], reduced);
      gus.update(dt, { face: 1, reduced, talking: opts?.speaker === 'gus' }); eli.update(dt, { face: 1, reduced, talking: opts?.speaker === 'eli' });
      felix.update(dt, { face: 1, reduced, talking: opts?.speaker === 'felix' }); lamp.update(dt, { face: -1, reduced });
      // the lamp dims and flickers out over a few seconds, then stays dark
      const k = Math.max(0, 1 - Math.max(0, t - 2) / 3);
      const fl = reduced ? 1 : (k > 0 && k < 1 ? .6 + Math.random() * .4 : 1);
      lampMat.emissiveIntensity = 2.5 * k * fl; lampLight.intensity = 3 * k * fl;
      camera.position.set(6.5 + (reduced ? 0 : Math.sin(t * .1) * .6), 3.4, 11.5); camera.lookAt(8.5, 2.6, 0);
    };
  }
  return { scene, camera, chars, update, setSpeaker: s => { opts = { ...(opts || {}), speaker: s }; } };
}
