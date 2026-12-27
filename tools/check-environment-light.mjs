import assert from 'node:assert/strict';
import {
  BoxGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial,
  PerspectiveCamera, PointLight, Scene, Vector3
} from 'three';
import {cabinPreview} from '../environment-light.js';
import {preset} from '../environment-study.js';

// Keep the real light types and the shirt material lookup without a renderer.
const scene = new Scene(), model = new Group();
scene.environmentIntensity = .32;
const shirt = new Mesh(new BoxGeometry(), new MeshStandardMaterial({color: 0x912405}));
shirt.name = 'Top_tee';
model.add(shirt);
scene.add(model);
const lights = {
  hemi: new HemisphereLight(0xf9fcff, 0xf1e7e3, .62),
  key: new DirectionalLight(0xfff9f5, 2.05),
  soft: new DirectionalLight(0xe2efff, .61),
  rim: new DirectionalLight(0xe6efff, 2.95),
  fill: new PointLight(0xf5f8ff, .45, 1.95, 2),
  bounce: new PointLight(0xfff2df, .42, 1.12, 2)
};
Object.values(lights).forEach((light, i) => {
  light.position.set(-1 + i, 2.1, .4 + i);
  scene.add(light);
  if (light.target) {
    light.target.position.set(0, .78, 0);
    scene.add(light.target);
  }
});
function snapshot() {
  return {
    children: scene.children.map(o => o.uuid),
    env: scene.environmentIntensity, shirt: shirt.material.color.toArray(),
    lights: Object.values(lights).map(l => [
      l.color.toArray(), l.groundColor?.toArray(), l.intensity,
      l.position.toArray(), l.target?.position.toArray()
    ])
  };
}
const original = snapshot();
const preview = cabinPreview({scene, lights, driver: {model}});
assert.deepEqual(snapshot(), original);

// Through the lowered visor, around its edges, and ending before the visor.
// The oblique ray also distinguishes camera depth from radial distance.
function lens(near = .015, z = .75) {
  const camera = new PerspectiveCamera(85, 16/9, near, 8);
  camera.position.set(.022, 1.175, z);
  camera.updateMatrixWorld();
  return {camera};
}
const mount = lens();
const point = (x, y, z) => new Vector3(.022 + x, 1.175 + y, z);
const rows = [
  point(0, 0, 0), point(.3, 0, 0), point(.48, 0, 0), point(0, -.41, 0), point(0, 0, .55)
].map(p => ({point: p, status: 'visible', reason: 'Clear view'}));
rows.push(
  {point: point(0, 0, 0), status: 'blocked', reason: 'Steering wheel'},
  {point: point(0, 0, 0), status: 'outside', reason: 'Outside frame'},
  {point: null, status: 'unknown', reason: 'Missing landmark'},
  {point: null, status: 'invalid', reason: 'Invalid lens'}
);
const inputs = JSON.stringify(rows);
const raised = preview.inspect(rows, mount, false);
const lowered = preview.inspect(rows, mount, true);
assert.deepEqual(raised, rows);
assert.deepEqual(lowered.slice(0, 2), rows.slice(0, 2).map(r =>
  ({...r, status: 'blocked', reason: 'Sun visor'})));
assert.deepEqual(lowered.slice(2), rows.slice(2));
// The entire visor is less than .45 m deep. The slanted ray reaches it
// after travelling more than .45 m, but the near plane still clips it.
const clipped = rows.slice();
clipped[4] = {...rows[4], status: 'outside', reason: 'Outside frame'};
assert.deepEqual(preview.inspect(clipped, lens(.45), true), clipped);
const inside = lens(.015, .317);
assert.deepEqual(preview.inspect(rows, inside, false), rows);
assert.ok(preview.inspect(rows, inside, true).every(r =>
  r.status === 'invalid' && r.reason === 'Camera inside visor'));
assert.ok(preview.inspect(rows, {...mount, warning: 'Camera inside seat'}, true).every(r =>
  r.status === 'invalid' && r.reason === 'Camera inside seat'));

let visor;
function render(settings, fail = false) {
  let appearance;
  preview.draw(settings, () => {
    appearance = snapshot();
    const extra = scene.children.filter(o => !original.children.includes(o.uuid));
    assert.equal(extra.length, settings.visor ? 1 : 0);
    if (settings.visor) {
      visor = extra[0];
      assert.ok(visor.isMesh && visor.castShadow);
    }
    assert.deepEqual(preview.inspect(rows, mount, settings.visor), settings.visor ? lowered : raised);
    if (fail) throw new Error('Simulated draw failure');
  });
  assert.deepEqual(snapshot(), original);
  return appearance;
}

const day = render(preset('Day'));
const night = render(preset('Night'));
assert.notDeepEqual(day.lights, night.lights);
assert.notDeepEqual(day.env, night.env);
assert.deepEqual(day.shirt, night.shirt);
for (const [control, value] of [['interior', 90], ['dash', 0], ['azimuth', 90], ['cloud', 97], ['fog', 85]]) {
  assert.notDeepEqual(render({...preset('Day'), [control]: value}).lights, day.lights);
}
const alternate = {...preset('Dusk'), visor: true, shirt: 'Ivory'};
const dusk = render(alternate);
assert.notDeepEqual(dusk.shirt, day.shirt);
assert.equal(visor.parent, null);
assert.throws(() => render({...preset('Night'), visor: true, shirt: 'Slate'}, true),
  /Simulated draw failure/);
assert.equal(visor.parent, null);
assert.deepEqual(snapshot(), original);
assert.deepEqual(render(preset('Day')), day);
assert.equal(JSON.stringify(rows), inputs);
const disposed = [];
visor.geometry.addEventListener('dispose', () => disposed.push('geometry'));
visor.material.addEventListener('dispose', () => disposed.push('material'));
preview.dispose();
assert.deepEqual(disposed.sort(), ['geometry', 'material']);
assert.deepEqual(snapshot(), original);
console.log('Cabin lighting passed · unchanged sightlines, clipped and finite visor rays, invalid mounts, ' +
  'normal and exceptional draw restoration, resource disposal.');
