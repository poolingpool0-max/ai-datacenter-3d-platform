// ============================================================================
// 智算中心全设备 3D 交互可视化平台 · 通用引擎（双模式：首页集群 + 单设备拆解）
// （本文件由 build.sh 拼接在 three.module.js / OrbitControls / 设备配置之后，
//   three 的全部导出标识符在当前作用域直接可用）
// ============================================================================

// ---- THREE 命名空间聚合 ----
const THREE = {
  Scene, Color, Fog, PerspectiveCamera, WebGLRenderer, ACESFilmicToneMapping,
  AmbientLight, DirectionalLight, PointLight,
  BufferGeometry, BufferAttribute, PointsMaterial, Points, GridHelper,
  Group, Mesh, MeshStandardMaterial, BoxGeometry, CylinderGeometry,
  Vector2, Vector3, Raycaster, Box3, DoubleSide, AdditiveBlending,
  Plane, EdgesGeometry, LineBasicMaterial, LineSegments, Line, SphereGeometry, Sprite,
};

// ---- 设备注册表（新增设备只需在此追加） ----
const DEVICES = [DEVICE_OPTICAL, DEVICE_GPU, DEVICE_SERVER, DEVICE_SWITCH, DEVICE_RACK, DEVICE_LIQUID];

// ================= 基础场景 =================
const viewport = document.getElementById('viewport');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050a14);
scene.fog = new THREE.Fog(0x050a14, 60, 200);

const camera = new THREE.PerspectiveCamera(45, viewport.clientWidth / viewport.clientHeight, 0.1, 400);
// 必须在 OrbitControls 构造前给出非零初始位置：
// position=(0,0,0) 与 target 重合时球坐标半径为 0，autoRotate 增量会在退化状态
// 累积异常极角，把相机甩到异常轨道
camera.position.set(HOME_SCENE.camera.pos[0], HOME_SCENE.camera.pos[1], HOME_SCENE.camera.pos[2]);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(viewport.clientWidth, viewport.clientHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;
viewport.appendChild(renderer.domElement);

// IBL 环境光照：金属/高金属度材质暗部反射细节（设备质感关键）
const pmremGenerator = new PMREMGenerator(renderer);
scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 2;
controls.maxDistance = 120;
controls.autoRotateSpeed = 0.8;

// ================= 光照 =================
scene.add(new THREE.AmbientLight(0xa8ccf0, 1.25));

const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
keyLight.position.set(12, 20, 12);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0x6aa9ff, 0.75);
fillLight.position.set(-14, 8, -10);
scene.add(fillLight);

const rimLight = new THREE.PointLight(0x38b6ff, 80, 120);
rimLight.position.set(0, 14, -16);
scene.add(rimLight);

// ================= 星空背景 =================
function createStars() {
  const count = 800;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = 80 + Math.random() * 60;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = Math.abs(r * Math.cos(phi)) * (Math.random() > 0.3 ? 1 : -0.4);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xbfe2ff, size: 0.22, transparent: true, opacity: 0.85,
    sizeAttenuation: true, fog: false,
  });
  return new THREE.Points(geo, mat);
}
scene.add(createStars());

// ================= 通用工具 =================
function disposeGroup(group) {
  group.traverse((obj) => {
    if (obj.isMesh) {
      obj.geometry.dispose();
      obj.material.dispose();
    }
  });
}

function setHighlight(part, on) {
  part.traverse((obj) => {
    if (!obj.isMesh) return;
    const m = obj.material;
    if (m.userData.origEmissive === undefined) {
      m.userData.origEmissive = m.emissive ? m.emissive.getHex() : 0x000000;
      m.userData.origEmissiveIntensity = m.emissiveIntensity ?? 1;
    }
    if (on) {
      m.emissive.setHex(0x38b6ff);
      m.emissiveIntensity = Math.max(0.45, (m.userData.origEmissiveIntensity ?? 1) * 0.6);
    } else {
      m.emissive.setHex(m.userData.origEmissive);
      m.emissiveIntensity = m.userData.origEmissiveIntensity;
    }
  });
}

// ================= 全局状态 =================
let current = null;          // { mode:'home'|'device', group, parts:Map, device?, flowSystem?, breathMats? }
let explodeTarget = 0;
let explodeCurrent = 0;
let xrayOn = false;
let selectedId = null;
let homeHoverId = null;
let flowSpeed = 1;           // 数据流速倍率
let roamEnabled = true;      // 首页漫游开关
let lastManualInput = -1e9;  // 最近一次手动操作时间戳（静置恢复漫游用）
let desiredTarget = new THREE.Vector3();

// 相机归位：直接设定（position 与 target 重合时 OrbitControls 球坐标半径为 0，
// lerp 过渡会与 update() 互相抵消导致相机长时间漂移，故不做位置插值）
function applyCamera(cam) {
  camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
  controls.target.set(cam.target[0], cam.target[1], cam.target[2]);
  desiredTarget.set(cam.target[0], cam.target[1], cam.target[2]);
  controls.update();   // 立即同步 OrbitControls 内部球坐标状态
}

// ================= 爆炸动画（仅设备模式） =================
function applyExplode(t) {
  if (!current || current.mode !== 'device') return;
  for (const part of current.parts.values()) {
    const { basePos, explode } = part.userData;
    if (basePos && explode) part.position.copy(basePos).addScaledVector(explode, t);
  }
}

// ================= X-Ray 透视（双模式通用） =================
function setXray(on) {
  xrayOn = on;
  if (!current) return;
  current.group.traverse((node) => {
    if (!node.userData || !node.userData.xray) return;
    node.traverse((obj) => {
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
  });
}

// ================= 通用建模器（设备模式） =================
function makeMaterial(p) {
  return new THREE.MeshStandardMaterial({
    color: p.c !== undefined ? p.c : 0x8b98a5,
    metalness: p.mt !== undefined ? p.mt : 0.6,
    roughness: p.ro !== undefined ? p.ro : 0.45,
    transparent: p.o !== undefined,
    opacity: p.o !== undefined ? p.o : 1,
    emissive: p.e !== undefined ? p.e : 0x000000,
    emissiveIntensity: p.ei !== undefined ? p.ei : 1,
    side: THREE.DoubleSide,
  });
}

function buildPieceMesh(p, offset) {
  let geo;
  if (p.t === 'box') {
    geo = new THREE.BoxGeometry(p.s[0], p.s[1], p.s[2]);
  } else {
    geo = new THREE.CylinderGeometry(p.r, p.r, p.h, 20);
  }
  const mesh = new THREE.Mesh(geo, makeMaterial(p));
  mesh.position.set(p.p[0] + offset[0], p.p[1] + offset[1], p.p[2] + offset[2]);
  if (p.rt) mesh.rotation.set(p.rt[0], p.rt[1], p.rt[2]);
  return mesh;
}

function buildPart(cfg) {
  const g = new THREE.Group();
  g.name = cfg.id;
  g.userData = {
    id: cfg.id,
    explode: new THREE.Vector3(cfg.explode[0], cfg.explode[1], cfg.explode[2]),
    xray: !!cfg.xray,
  };
  for (const p of cfg.pieces) {
    if (p.arr) {
      const [count, dx, dy, dz] = p.arr;
      for (let i = 0; i < count; i++) g.add(buildPieceMesh(p, [dx * i, dy * i, dz * i]));
    } else {
      g.add(buildPieceMesh(p, [0, 0, 0]));
    }
  }
  g.userData.basePos = g.position.clone();
  return g;
}

// ================= 左侧树（双模式） =================
const treeEl = document.getElementById('component-tree');
const treeTitleText = document.querySelector('.panel-left .panel-title');

function renderDeviceTree(device) {
  treeEl.innerHTML = '';
  let lastGroup = null;
  let list = null;
  for (const part of device.parts) {
    if (part.group !== lastGroup) {
      lastGroup = part.group;
      const gh = document.createElement('div');
      gh.className = 'tree-group';
      gh.textContent = part.group;
      treeEl.appendChild(gh);
      list = document.createElement('ul');
      list.className = 'component-list';
      treeEl.appendChild(list);
    }
    const li = document.createElement('li');
    li.dataset.id = part.id;
    li.innerHTML = `<div class="cn">${part.cn}</div><div class="en">${part.en}</div>`;
    li.addEventListener('click', () => selectComponent(part.id, true));
    list.appendChild(li);
  }
}

function renderHomeTree(home) {
  treeEl.innerHTML = '';
  // 根节点：整机房
  const root = document.createElement('div');
  root.className = 'tree-root-node tree-node';
  root.innerHTML = `智算中心机房<div class="en">DATA CENTER HALL · 12 RACKS</div>`;
  root.addEventListener('click', () => {
    renderInfo(home.overview);
    desiredTarget.set(...home.camera.target);
    markTreeActive(null);
  });
  treeEl.appendChild(root);

  for (const zone of home.zones) {
    const gh = document.createElement('div');
    gh.className = 'tree-group';
    gh.textContent = zone.name;
    treeEl.appendChild(gh);
    const list = document.createElement('ul');
    list.className = 'component-list';
    treeEl.appendChild(list);

    for (const rc of zone.racks) {
      const li = document.createElement('li');
      li.dataset.id = rc.id;
      li.innerHTML = `<div class="cn">${rc.name}</div><div class="en">42U RACK · 点击聚焦</div>`;
      li.addEventListener('click', () => {
        const node = current.parts.get(rc.id);
        renderInfo(node.userData.info);
        desiredTarget.set(...node.userData.focus);
        markTreeActive(rc.id);
      });
      list.appendChild(li);

      // 设备级叶子：点击直接跳转对应拆解视图
      const leaves = [{ cn: '整机柜精细拆解', jump: 'rack' }];
      if (zone.type === 'compute') {
        leaves.push({ cn: 'GPU 服务器', jump: 'server' }, { cn: 'TOR 交换机', jump: 'switch' });
        if (rc.id === 'rack-a1') leaves.push({ cn: 'AI GPU 加速卡', jump: 'gpu' });
      } else if (zone.type === 'network') {
        leaves.push({ cn: '核心交换机', jump: 'switch' });
        if (rc.id === 'rack-n1') leaves.push({ cn: '高速光模块', jump: 'optical' });
      } else if (zone.type === 'cooling') {
        leaves.push({ cn: 'CDU 液冷机组', jump: 'liquid' });
      }
      for (const leaf of leaves) {
        const sub = document.createElement('li');
        sub.className = 'tree-leaf';
        sub.style.marginLeft = '14px';
        sub.innerHTML = `<div class="cn">${leaf.cn}</div>`;
        sub.addEventListener('click', () => loadDevice(leaf.jump));
        list.appendChild(sub);
      }
    }
  }
}

function markTreeActive(id) {
  treeEl.querySelectorAll('li').forEach((li) => li.classList.toggle('active', li.dataset.id === id));
}

// ================= 右侧信息面板 =================
const infoTitleText = document.getElementById('info-title-text');
const infoTitleEn = document.getElementById('info-title-en');
const infoBody = document.getElementById('info-body');
const bottomBlock = document.getElementById('bottom-block');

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

function renderDeviceBottom(device) {
  if (device.links) {
    const chainHtml = (chain) => {
      const cls = chain.label === 'RX' ? 'rx' : 'tx';
      const nodes = chain.nodes.map((n) => `<span class="link-node">${n}</span>`).join('<span class="link-arrow">▶</span>');
      return `<div class="link-chain ${cls}"><span class="link-label">${chain.label}</span>${nodes}<div class="link-note">${chain.name}：${chain.note}</div></div>`;
    };
    bottomBlock.innerHTML = `
      <div class="panel-title small"><span class="panel-title-bar"></span>TX / RX 信号链路<span class="panel-title-en">SIGNAL PATH</span></div>
      ${chainHtml(device.links.tx)}${chainHtml(device.links.rx)}
    `;
  } else if (device.keyPoints) {
    bottomBlock.innerHTML = `
      <div class="panel-title small"><span class="panel-title-bar"></span>核心技术要点<span class="panel-title-en">KEY POINTS</span></div>
      <ul class="keypoints">${device.keyPoints.map((k) => `<li>${k}</li>`).join('')}</ul>
    `;
  } else {
    bottomBlock.innerHTML = '';
  }
}

function renderHomeBottom(home) {
  bottomBlock.innerHTML = `
    <div class="panel-title small"><span class="panel-title-bar"></span>数据流控制<span class="panel-title-en">FLOW CONTROL</span></div>
    <div class="flow-ctl"><span>流速</span><input type="range" id="flow-speed" min="0.2" max="3" step="0.1" value="${flowSpeed}"><span class="flow-val" id="flow-speed-val">${flowSpeed.toFixed(1)}×</span></div>
    <div class="panel-title small"><span class="panel-title-bar"></span>集群技术要点<span class="panel-title-en">KEY POINTS</span></div>
    <ul class="keypoints">${home.keyPoints.map((k) => `<li>${k}</li>`).join('')}</ul>
  `;
  const slider = document.getElementById('flow-speed');
  const val = document.getElementById('flow-speed-val');
  slider.addEventListener('input', () => {
    flowSpeed = parseFloat(slider.value);
    val.textContent = `${flowSpeed.toFixed(1)}×`;
  });
}

// ================= 选中逻辑（设备模式） =================
function selectComponent(id, focus = false) {
  if (!current || current.mode !== 'device') return;
  if (selectedId) setHighlight(current.parts.get(selectedId), false);
  treeEl.querySelectorAll('li').forEach((li) => li.classList.toggle('active', li.dataset.id === id));

  if (!id) {
    selectedId = null;
    renderInfo(current.device.overview);
    desiredTarget.set(...current.device.camera.target);
    return;
  }
  selectedId = id;
  const partCfg = current.device.parts.find((p) => p.id === id);
  const part3d = current.parts.get(id);
  setHighlight(part3d, true);
  renderInfo(partCfg);

  const li = treeEl.querySelector(`li[data-id="${id}"]`);
  if (li) li.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

  if (focus) {
    const center = new THREE.Vector3();
    new THREE.Box3().setFromObject(part3d).getCenter(center);
    desiredTarget.copy(center);
  }
}

// ================= 射线拾取（双模式通用） =================
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const tooltip = document.getElementById('tooltip');

function pickPart(clientX, clientY) {
  if (!current || current.mode === 'editor') return null;   // 编辑器模式有自己的拾取逻辑
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(current.group.children, true);
  for (const hit of hits) {
    let obj = hit.object;
    let xrayHit = false;
    while (obj && !obj.userData.id) {
      if (obj.userData.xray) xrayHit = true;
      obj = obj.parent;
    }
    if (!obj) continue;
    // X-Ray 模式下跳过透明外壳，让点击穿透到内部
    if (xrayOn && (xrayHit || obj.userData.xray)) continue;
    return obj.userData.id;
  }
  return null;
}

let downX = 0, downY = 0;
renderer.domElement.addEventListener('pointerdown', (e) => {
  downX = e.clientX; downY = e.clientY;
  markManualInput();
});
renderer.domElement.addEventListener('wheel', markManualInput, { passive: true });

renderer.domElement.addEventListener('pointerup', (e) => {
  if (e.button !== 0) return;
  if (current && current.mode === 'editor') return;   // 编辑器点击由 dev-editor.js 处理
  if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
  const id = pickPart(e.clientX, e.clientY);
  if (current && current.mode === 'home') {
    if (!id) return;
    const node = current.parts.get(id);
    const ud = node.userData;
    if (ud.jumpTo) {
      loadDevice(ud.jumpTo);   // 点击设备点位 → 跳转对应拆解视图
    } else if (ud.info) {
      renderInfo(ud.info);
      desiredTarget.set(...ud.focus);
    }
  } else {
    selectComponent(id === selectedId ? null : id, true);
  }
});

renderer.domElement.addEventListener('pointermove', (e) => {
  if (current && current.mode === 'editor') return;   // 编辑器 hover 由 dev-editor.js 处理
  const id = pickPart(e.clientX, e.clientY);
  if (current && current.mode === 'home') {
    // 首页 hover 高亮
    if (id !== homeHoverId) {
      if (homeHoverId) setHighlight(current.parts.get(homeHoverId), false);
      homeHoverId = id;
      if (homeHoverId) setHighlight(current.parts.get(homeHoverId), true);
    }
    if (id) {
      const ud = current.parts.get(id).userData;
      tooltip.textContent = ud.jumpTo ? `${ud.name} · 点击查看拆解` : ud.name;
      tooltip.style.display = 'block';
      positionTooltip(e);
      renderer.domElement.style.cursor = 'pointer';
    } else {
      tooltip.style.display = 'none';
      renderer.domElement.style.cursor = 'grab';
    }
    return;
  }
  // 设备模式 hover：仅 tooltip
  if (id && current) {
    const cfg = current.device.parts.find((p) => p.id === id);
    tooltip.textContent = cfg ? cfg.cn : id;
    tooltip.style.display = 'block';
    positionTooltip(e);
    renderer.domElement.style.cursor = 'pointer';
  } else {
    tooltip.style.display = 'none';
    renderer.domElement.style.cursor = 'grab';
  }
});

function positionTooltip(e) {
  const vrect = viewport.getBoundingClientRect();
  tooltip.style.left = `${e.clientX - vrect.left + 14}px`;
  tooltip.style.top = `${e.clientY - vrect.top + 10}px`;
}

// ================= 漫游（首页）：手动暂停 + 静置 5s 恢复 =================
function markManualInput() {
  if (current && current.mode === 'home') {
    lastManualInput = performance.now();
    controls.autoRotate = false;
  }
}

// ================= 场景切换 =================
const deviceSelect = document.getElementById('device-select');
const currentDeviceName = document.getElementById('current-device-name');
const loadingMask = document.getElementById('loading-mask');
const btnHome = document.getElementById('btn-home');
const btnExplode = document.getElementById('btn-explode');
const btnXray = document.getElementById('btn-xray');
const btnRotate = document.getElementById('btn-rotate');
const btnReset = document.getElementById('btn-reset');

// 下拉框：占位项 + 设备项
{
  const ph = document.createElement('option');
  ph.value = '';
  ph.disabled = true;
  ph.textContent = '—— 选择设备进入拆解 ——';
  deviceSelect.appendChild(ph);
  for (const d of DEVICES) {
    const opt = document.createElement('option');
    opt.value = d.id;
    opt.textContent = d.cn;
    deviceSelect.appendChild(opt);
  }
}

function unloadCurrent() {
  if (!current) return;
  if (current.mode !== 'editor') {
    scene.remove(current.group);
    disposeGroup(current.group);
  }
  if (homeHoverId) { homeHoverId = null; }
  current = null;
}

function resetSharedState() {
  explodeTarget = 0; explodeCurrent = 0;
  if (xrayOn) { setXray(false); }
  xrayOn = false;
  btnXray.classList.remove('active');
  btnExplode.classList.remove('active');
  selectedId = null;
  tooltip.style.display = 'none';
}

function loadHome() {
  unloadCurrent();
  resetSharedState();
  exitEditorUI();
  document.body.classList.add('mode-home');

  const built = buildHomeScene(HOME_SCENE);
  scene.add(built.group);
  current = {
    mode: 'home',
    home: HOME_SCENE,
    group: built.group,
    parts: built.nodes,
    flowSystem: built.flowSystem,
    breathMats: built.breathMats,
  };

  // UI 适配
  btnHome.classList.add('active');
  btnExplode.style.display = 'none';          // 首页隐藏爆炸拆解
  deviceSelect.value = '';
  currentDeviceName.textContent = '智算中心集群';
  renderHomeTree(HOME_SCENE);
  renderInfo(HOME_SCENE.overview);
  renderHomeBottom(HOME_SCENE);

  // 漫游：默认开启
  roamEnabled = true;
  controls.autoRotate = true;
  btnRotate.classList.add('active');
  lastManualInput = -1e9;

  applyCamera(HOME_SCENE.camera);
}

function loadDevice(id) {
  const device = DEVICES.find((d) => d.id === id);
  if (!device) return;
  unloadCurrent();
  resetSharedState();
  exitEditorUI();
  document.body.classList.add('mode-device');

  // —— GLB 替换预留：生产环境部署 HTTP 服务后，可在此用 GLTFLoader 加载
  //    device.glb，按节点名匹配 parts 配置写入 userData，交互层无需改动。
  const group = new THREE.Group();
  group.name = `device-${device.id}`;
  const parts = new Map();
  for (const partCfg of device.parts) {
    const part = buildPart(partCfg);
    group.add(part);
    parts.set(partCfg.id, part);
  }
  scene.add(group);
  current = { mode: 'device', device, group, parts };

  // UI 适配
  btnHome.classList.remove('active');
  btnExplode.style.display = '';
  deviceSelect.value = id;
  currentDeviceName.textContent = device.cn;
  renderDeviceTree(device);
  renderInfo(device.overview);
  renderDeviceBottom(device);

  // 设备模式：自动旋转开（无静置恢复逻辑）
  controls.autoRotate = true;
  btnRotate.classList.add('active');

  applyCamera(device.camera);
}

deviceSelect.addEventListener('change', () => {
  if (!deviceSelect.value) return;
  loadingMask.classList.add('show');
  requestAnimationFrame(() => {
    loadDevice(deviceSelect.value);
    loadingMask.classList.remove('show');
  });
});

btnHome.addEventListener('click', () => {
  if (current && current.mode === 'home') return;
  loadingMask.classList.add('show');
  requestAnimationFrame(() => {
    loadHome();
    loadingMask.classList.remove('show');
  });
});

// ================= 编辑器模式入口 =================
const btnEditor = document.getElementById('btn-editor');
let editorInitialized = false;

function loadEditor() {
  unloadCurrent();
  resetSharedState();
  document.body.classList.remove('mode-home', 'mode-device');
  document.body.classList.add('mode-editor');
  btnHome.classList.remove('active');
  btnEditor.classList.add('active');
  btnExplode.style.display = 'none';
  btnRotate.style.display = '';              // 编辑器保留自动旋转开关（默认关）
  btnRotate.classList.remove('active');
  controls.autoRotate = false;               // 编辑操作默认不旋转，避免拖拽/连线时视角漂移
  deviceSelect.style.display = 'none';
  document.querySelectorAll('.panel-left .device-select-wrap').forEach((el) => el.style.display = 'none');
  document.querySelectorAll('.panel-left .panel-title:not(.editor-only *)').forEach((el) => {
    if (!el.closest('.editor-only')) el.style.display = 'none';
  });
  document.querySelectorAll('.panel-left .panel-title').forEach((el) => {
    if (el.closest('.editor-only')) el.style.display = '';
  });
  currentDeviceName.textContent = '方案编辑器 · EDITOR';

  if (!editorInitialized) {
    Editor.init();
    editorInitialized = true;
  }
  // 编辑器相机（略微抬高俯瞰）
  applyCamera({ pos: [28, 22, 36], target: [0, 2, 0] });
  current = { mode: 'editor' };
}

btnEditor.addEventListener('click', () => {
  if (current && current.mode === 'editor') return;
  loadingMask.classList.add('show');
  requestAnimationFrame(() => {
    loadEditor();
    loadingMask.classList.remove('show');
  });
});

// 离开编辑器时清理 body class（让其它模式 UI 正常显示）
function exitEditorUI() {
  document.body.classList.remove('mode-editor', 'mode-present', 'linking');
  btnEditor.classList.remove('active');
  btnRotate.style.display = '';
  deviceSelect.style.display = '';
  document.querySelectorAll('.panel-left .device-select-wrap').forEach((el) => el.style.display = '');
  document.querySelectorAll('.panel-left .panel-title').forEach((el) => {
    if (el.closest('.editor-only')) el.style.display = 'none';
  });
}

// ================= 底部功能按钮 =================
btnExplode.addEventListener('click', () => {
  if (!current || current.mode !== 'device') return;
  explodeTarget = explodeTarget === 1 ? 0 : 1;
  btnExplode.classList.toggle('active', explodeTarget === 1);
});

btnXray.addEventListener('click', () => {
  setXray(!xrayOn);
  btnXray.classList.toggle('active', xrayOn);
});

btnRotate.addEventListener('click', () => {
  if (current && current.mode === 'home') {
    // 首页：漫游显式开关（关闭后不再静置恢复）
    roamEnabled = !roamEnabled;
    controls.autoRotate = roamEnabled;
    if (roamEnabled) lastManualInput = -1e9;
    btnRotate.classList.toggle('active', roamEnabled);
  } else {
    controls.autoRotate = !controls.autoRotate;
    btnRotate.classList.toggle('active', controls.autoRotate);
  }
});

btnReset.addEventListener('click', () => {
  if (!current) return;
  resetSharedState();
  btnExplode.style.display = current.mode === 'home' ? 'none' : '';
  if (current.mode === 'home') {
    roamEnabled = true;
    controls.autoRotate = true;
    btnRotate.classList.add('active');
    lastManualInput = -1e9;
    renderInfo(current.home.overview);
    markTreeActive(null);
    applyCamera(current.home.camera);
  } else {
    controls.autoRotate = true;
    btnRotate.classList.add('active');
    selectComponent(null);
    applyCamera(current.device.camera);
  }
});

// ================= 自适应 =================
window.addEventListener('resize', () => {
  camera.aspect = viewport.clientWidth / viewport.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(viewport.clientWidth, viewport.clientHeight);
});

// ================= 渲染循环 =================
let lastFrameTime = performance.now();

function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
  lastFrameTime = now;

  if (current) {
    // 编辑器模式：连线粒子流
    if (current.mode === 'editor') {
      Editor.tick(dt);
    } else if (current.mode === 'device') {
      // 爆炸系数平滑过渡（设备模式）
      explodeCurrent += (explodeTarget - explodeCurrent) * 0.08;
      if (Math.abs(explodeTarget - explodeCurrent) < 0.001) explodeCurrent = explodeTarget;
      applyExplode(explodeCurrent);
    } else {
      // 首页：数据流粒子 + 呼吸灯 + 静置恢复漫游
      if (current.flowSystem) current.flowSystem.update(dt, flowSpeed, HOME_SCENE.flow.speed);
      if (current.breathMats) {
        const t = now / 1000;
        for (const bm of current.breathMats) {
          bm.mat.emissiveIntensity = bm.base * (0.55 + 0.45 * Math.sin(t * 2.094 + bm.phase));
        }
      }
      if (roamEnabled && !controls.autoRotate && now - lastManualInput > 5000) {
        controls.autoRotate = true;
      }
    }
  }

  // 聚焦平滑（仅 target 插值，不影响 OrbitControls 半径）
  controls.target.lerp(desiredTarget, 0.1);

  controls.update();
  renderer.render(scene, camera);
}

// ================= 初始加载：URL hash 含 plan= 则进编辑器；否则首页 =================
if (location.hash && location.hash.indexOf('plan=') >= 0) {
  loadEditor();
} else {
  loadHome();
}
animate();

// 调试句柄（亦供外部集成诊断用）
window.__dbg = { scene, camera, controls, renderer, get current() { return current; } };

// ================= 扩展预留接口（需求九：后续可迭代） =================
window.HW3D = {
  /** 实时数据对接：setLiveData('server', { gpuCard: { temp: 78, power: 420 } }) */
  setLiveData(deviceId, dataMap) { console.debug('[HW3D] setLiveData', deviceId, dataMap); },
  /** 告警灯光：setAlarm('rack', 'tor', 'critical') → 预留驱动部件红闪/呼吸告警 */
  setAlarm(deviceId, partId, level) { console.debug('[HW3D] setAlarm', deviceId, partId, level); },
  /** 拓扑连线：showTopology(['rack-A01','rack-A02']) → 预留绘制柜间/机房间连线 */
  showTopology(nodeIds) { console.debug('[HW3D] showTopology', nodeIds); },
  /** 算力调度演示：playScheduling(job) → 预留 AI 算力调度动态演示 */
  playScheduling(job) { console.debug('[HW3D] playScheduling', job); },
  /** 第一视角漫游：enterWalkthrough() → 预留机房漫游第一视角模式 */
  enterWalkthrough() { console.debug('[HW3D] enterWalkthrough'); },
};
