import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createOpticalModule } from './model.js';
import { OVERVIEW, COMPONENTS, LINKS } from './data.js';

/* ================= 基础场景 ================= */
const viewport = document.getElementById('viewport');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050a14);
scene.fog = new THREE.Fog(0x050a14, 25, 60);

const camera = new THREE.PerspectiveCamera(45, viewport.clientWidth / viewport.clientHeight, 0.1, 200);
const CAM_HOME = new THREE.Vector3(6.5, 4.5, 8.5);
camera.position.copy(CAM_HOME);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(viewport.clientWidth, viewport.clientHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
viewport.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 3;
controls.maxDistance = 25;
controls.target.set(0, 0, 0.4);
controls.autoRotate = true;
controls.autoRotateSpeed = 1.2;

/* ================= 光照 ================= */
scene.add(new THREE.AmbientLight(0x8fb8e8, 0.55));

const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
keyLight.position.set(6, 10, 6);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0x6aa9ff, 0.5);
fillLight.position.set(-8, 4, -6);
scene.add(fillLight);

const rimLight = new THREE.PointLight(0x38b6ff, 12, 30);
rimLight.position.set(0, 5, -6);
scene.add(rimLight);

/* ================= 星空背景 ================= */
function createStars() {
  const count = 700;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = 35 + Math.random() * 30;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = Math.abs(r * Math.cos(phi)) * (Math.random() > 0.3 ? 1 : -0.4);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xbfe2ff, size: 0.12, transparent: true, opacity: 0.85,
    sizeAttenuation: true, fog: false,
  });
  return new THREE.Points(geo, mat);
}
scene.add(createStars());

/* ================= 地面网格 ================= */
const grid = new THREE.GridHelper(50, 50, 0x1c4a75, 0x0d2238);
grid.position.y = -2.2;
grid.material.transparent = true;
grid.material.opacity = 0.45;
scene.add(grid);

/* ================= 光模块模型 ================= */
const { module: opticalModule, parts } = createOpticalModule();
scene.add(opticalModule);

const partById = new Map(parts.map((p) => [p.userData.id, p]));
const XRAY_IDS = new Set(['topCover', 'base', 'mpo', 'pulltab']);

/* ================= 状态 ================= */
let explodeTarget = 0;      // 0 = 装配态, 1 = 爆炸态
let explodeCurrent = 0;
let xrayOn = false;
let selectedId = null;

/* ================= 爆炸动画 ================= */
function applyExplode(t) {
  for (const part of parts) {
    const { basePos, explode } = part.userData;
    part.position.copy(basePos).addScaledVector(explode, t);
  }
}

/* ================= X-Ray 透视 ================= */
function setXray(on) {
  xrayOn = on;
  for (const id of XRAY_IDS) {
    const part = partById.get(id);
    part.traverse((obj) => {
      if (!obj.isMesh) return;
      const m = obj.material;
      if (m.userData.origOpacity === undefined) {
        m.userData.origOpacity = m.opacity;
        m.userData.origTransparent = m.transparent;
        m.userData.origDepthWrite = m.depthWrite;
      }
      if (on) {
        m.transparent = true;
        m.opacity = 0.12;
        m.depthWrite = false;
      } else {
        m.transparent = m.userData.origTransparent;
        m.opacity = m.userData.origOpacity;
        m.depthWrite = m.userData.origDepthWrite;
      }
      m.needsUpdate = true;
    });
  }
}

/* ================= 选中高亮 ================= */
function setHighlight(part, on) {
  part.traverse((obj) => {
    if (!obj.isMesh) return;
    const m = obj.material;
    if (m.userData.origEmissive === undefined) {
      m.userData.origEmissive = m.emissive ? m.emissive.getHex() : 0x000000;
      m.userData.origEmissiveIntensity = m.emissiveIntensity ?? 1;
    }
    if (on) {
      m.emissive = new THREE.Color(0x38b6ff);
      m.emissiveIntensity = 0.45;
    } else {
      m.emissive = new THREE.Color(m.userData.origEmissive);
      m.emissiveIntensity = m.userData.origEmissiveIntensity;
    }
  });
}

/* ================= 左侧组件列表 ================= */
const listEl = document.getElementById('component-list');
for (const c of COMPONENTS) {
  const li = document.createElement('li');
  li.dataset.id = c.id;
  li.innerHTML = `<div class="cn">${c.cn}</div><div class="en">${c.en}</div>`;
  li.addEventListener('click', () => selectComponent(c.id));
  listEl.appendChild(li);
}

/* ================= 右侧信息面板 ================= */
const infoTitleText = document.getElementById('info-title-text');
const infoTitleEn = document.getElementById('info-title-en');
const infoBody = document.getElementById('info-body');

function renderInfo(data) {
  infoTitleText.textContent = data.cn;
  infoTitleEn.textContent = data.en;
  const specRows = (data.specs || [])
    .map(([k, v]) => `<div class="spec-row"><span class="k">${k}</span><span class="v">${v}</span></div>`)
    .join('');
  infoBody.innerHTML = `
    <span class="info-tag">${data.tag}</span>
    <p class="info-desc">${data.desc}</p>
    ${specRows ? `<div class="info-specs">${specRows}</div>` : ''}
  `;
}

/* TX / RX 链路图 */
function renderLink(chain, containerId) {
  const el = document.getElementById(containerId);
  const cls = chain.label === 'RX' ? 'rx' : 'tx';
  const nodes = chain.nodes
    .map((n) => `<span class="link-node">${n}</span>`)
    .join('<span class="link-arrow">▶</span>');
  el.className = `link-chain ${cls}`;
  el.innerHTML = `<span class="link-label">${chain.label}</span>${nodes}<div class="link-note">${chain.name}：${chain.note}</div>`;
}
renderLink(LINKS.tx, 'link-tx');
renderLink(LINKS.rx, 'link-rx');

/* ================= 选中逻辑 ================= */
function selectComponent(id) {
  if (selectedId) setHighlight(partById.get(selectedId), false);
  listEl.querySelectorAll('li').forEach((li) => li.classList.toggle('active', li.dataset.id === id));

  if (!id) {
    selectedId = null;
    renderInfo(OVERVIEW);
    return;
  }
  selectedId = id;
  setHighlight(partById.get(id), true);
  const data = COMPONENTS.find((c) => c.id === id);
  renderInfo(data);
}
renderInfo(OVERVIEW);

/* ================= 射线检测（点击 / 悬停） ================= */
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const tooltip = document.getElementById('tooltip');

function pickPart(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(opticalModule.children, true);
  for (const hit of hits) {
    let obj = hit.object;
    while (obj && !obj.userData.id) obj = obj.parent;
    if (!obj) continue;
    // X-Ray 模式下跳过透明外壳，让点击穿透到内部部件
    if (xrayOn && XRAY_IDS.has(obj.userData.id)) continue;
    return obj.userData.id;
  }
  return null;
}

// 点击（与拖拽区分：位移小于阈值才算点击）
let downX = 0, downY = 0;
renderer.domElement.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (e.button !== 0) return;
  if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
  const id = pickPart(e.clientX, e.clientY);
  selectComponent(id === selectedId ? null : id);
});

// 悬停 tooltip
renderer.domElement.addEventListener('pointermove', (e) => {
  const id = pickPart(e.clientX, e.clientY);
  if (id) {
    const data = COMPONENTS.find((c) => c.id === id);
    tooltip.textContent = data ? data.cn : id;
    tooltip.style.display = 'block';
    tooltip.style.left = `${e.clientX - viewport.getBoundingClientRect().left + 14}px`;
    tooltip.style.top = `${e.clientY - viewport.getBoundingClientRect().top + 10}px`;
    renderer.domElement.style.cursor = 'pointer';
  } else {
    tooltip.style.display = 'none';
    renderer.domElement.style.cursor = 'grab';
  }
});

/* ================= 控制按钮 ================= */
const btnExplode = document.getElementById('btn-explode');
const btnXray = document.getElementById('btn-xray');
const btnRotate = document.getElementById('btn-rotate');
const btnReset = document.getElementById('btn-reset');

btnExplode.addEventListener('click', () => {
  explodeTarget = explodeTarget === 1 ? 0 : 1;
  btnExplode.classList.toggle('active', explodeTarget === 1);
});

btnXray.addEventListener('click', () => {
  setXray(!xrayOn);
  btnXray.classList.toggle('active', xrayOn);
});

btnRotate.addEventListener('click', () => {
  controls.autoRotate = !controls.autoRotate;
  btnRotate.classList.toggle('active', controls.autoRotate);
});

btnReset.addEventListener('click', () => {
  explodeTarget = 0;
  btnExplode.classList.remove('active');
  setXray(false);
  btnXray.classList.remove('active');
  controls.autoRotate = true;
  btnRotate.classList.add('active');
  selectComponent(null);
  camera.position.copy(CAM_HOME);
  controls.target.set(0, 0, 0.4);
});

/* ================= 自适应 ================= */
window.addEventListener('resize', () => {
  camera.aspect = viewport.clientWidth / viewport.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(viewport.clientWidth, viewport.clientHeight);
});

/* ================= 渲染循环 ================= */
function animate() {
  requestAnimationFrame(animate);
  // 爆炸系数平滑过渡
  explodeCurrent += (explodeTarget - explodeCurrent) * 0.08;
  if (Math.abs(explodeTarget - explodeCurrent) < 0.001) explodeCurrent = explodeTarget;
  applyExplode(explodeCurrent);

  controls.update();
  renderer.render(scene, camera);
}
animate();
