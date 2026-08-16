// ============================================================================
// 方案编辑器 · 拖拽式机房搭建（核心模块）
// ----------------------------------------------------------------------------
// 设备库：6 类智算设备（与 dev-*.js 同源，编辑器场景下使用简化版程序化模型）
// 交互：拖入视口 → 选中拖动/旋转/删除 → 连线（选源→选目标→选类型）
// 持久化：JSON 序列化 + localStorage + URL hash 分享
// ============================================================================

// ----------------------------------------------------------------------------
// 设备库元数据（编辑器场景专用：体积/缩略图/语义描述/接口锚点）
// ----------------------------------------------------------------------------
const LIB_META = {
  rack: {
    cn: '42U 标准机柜', en: '42U RACK', tag: '承载',
    size: [3, 9.5, 5], color: 0x5c6a7c,
    thumb: 'rack',
    desc: '标准 42U 机柜，承载服务器/交换机',
    inner: { base: 0.25, top: 9.2 },   // 柜内可用堆叠空间（底边/顶边高度）
    ports: [
      { id: 'top',   pos: [0, 9.5, 0], dir: 'up',   kind: 'net'  },
      { id: 'pduA',  pos: [-1.4, 4.7, -2.4], dir: 'side', kind: 'power' },
      { id: 'pduB',  pos: [1.4,  4.7, -2.4], dir: 'side', kind: 'power' },
      { id: 'cool_in',  pos: [-1.0, 0.5, 2.4], dir: 'side', kind: 'coolant' },
      { id: 'cool_out', pos: [1.0,  0.5, 2.4], dir: 'side', kind: 'coolant' },
    ],
  },
  server: {
    cn: '2U GPU 服务器', en: '2U SERVER', tag: '算力',
    size: [3, 0.88, 5], color: 0x303c4c,
    thumb: 'server',
    desc: '2U 双路 GPU 服务器（4 卡级）',
    ports: [
      { id: 'nic',     pos: [0, 0.44, 2.5], dir: 'front', kind: 'net' },
      { id: 'psuA',    pos: [-1.2, 0.44, -2.5], dir: 'rear', kind: 'power' },
      { id: 'psuB',    pos: [1.2,  0.44, -2.5], dir: 'rear', kind: 'power' },
    ],
  },
  switch: {
    cn: '1U 高速交换机', en: '1U SWITCH', tag: '网络',
    size: [3, 0.42, 5], color: 0x2c3644,
    thumb: 'switch',
    desc: 'TOR / Leaf / Spine 高速交换机',
    ports: [
      { id: 'down', pos: [0, 0.21, 2.5], dir: 'front', kind: 'net' },
      { id: 'up1',   pos: [-1.0, 0.21, -2.5], dir: 'rear', kind: 'net' },
      { id: 'up2',   pos: [1.0,  0.21, -2.5], dir: 'rear', kind: 'net' },
    ],
  },
  gpu: {
    cn: 'GPU 加速卡', en: 'GPU CARD', tag: '算力核心',
    size: [2.2, 0.5, 3.2], color: 0x1a2f4a,
    thumb: 'gpu',
    desc: 'AI 训练 GPU 加速卡（展示位）',
    ports: [
      { id: 'io', pos: [0, 0.25, 1.6], dir: 'edge', kind: 'net' },
    ],
  },
  optical: {
    cn: '高速光模块', en: 'OPTICAL MODULE', tag: '光电转换',
    size: [0.6, 0.35, 1.6], color: 0x9aa7b4,
    thumb: 'optical',
    desc: '400G/800G QSFP-DD 光模块（展示位）',
    ports: [
      { id: 'lc', pos: [0, 0.17, -0.8], dir: 'edge', kind: 'net' },
    ],
  },
  liquid: {
    cn: '液冷 CDU', en: 'CDU UNIT', tag: '散热',
    size: [2.4, 7.5, 4.2], color: 0x1c2732,
    thumb: 'liquid',
    desc: '冷却液分配单元（CDU）',
    ports: [
      { id: 'supply',  pos: [-0.9, 4.0, 2.1], dir: 'front', kind: 'coolant' },
      { id: 'return',  pos: [0.9,  4.0, 2.1], dir: 'front', kind: 'coolant' },
      { id: 'ctrl',    pos: [0, 7.5, 0], dir: 'up', kind: 'net' },
    ],
  },
};

// ----------------------------------------------------------------------------
// SVG 缩略图（设备库卡片使用）
// ----------------------------------------------------------------------------
function thumbSVG(kind) {
  const wrap = (rect) =>
    `<svg width="34" height="34" viewBox="0 0 34 34" xmlns="http://www.w3.org/2000/svg">${rect}</svg>`;
  switch (kind) {
    case 'rack':
      return wrap(`
        <rect x="9" y="4" width="16" height="26" fill="#5c6a7c" stroke="#7d94ad" stroke-width="0.6"/>
        <line x1="9" y1="9"  x2="25" y2="9"  stroke="#0a1420" stroke-width="0.5"/>
        <line x1="9" y1="14" x2="25" y2="14" stroke="#0a1420" stroke-width="0.5"/>
        <line x1="9" y1="19" x2="25" y2="19" stroke="#0a1420" stroke-width="0.5"/>
        <line x1="9" y1="24" x2="25" y2="24" stroke="#0a1420" stroke-width="0.5"/>
        <circle cx="12" cy="11.5" r="0.7" fill="#35e0a1"/>
        <circle cx="12" cy="16.5" r="0.7" fill="#35e0a1"/>
        <circle cx="12" cy="21.5" r="0.7" fill="#35e0a1"/>
      `);
    case 'server':
      return wrap(`
        <rect x="3" y="13" width="28" height="8" fill="#303c4c" stroke="#5c6a7c" stroke-width="0.5"/>
        <rect x="5" y="15" width="3" height="4" fill="#1a2f4a"/>
        <rect x="10" y="15" width="3" height="4" fill="#1a2f4a"/>
        <rect x="15" y="15" width="3" height="4" fill="#1a2f4a"/>
        <rect x="20" y="15" width="3" height="4" fill="#1a2f4a"/>
        <circle cx="6.5" cy="17" r="0.6" fill="#35e0a1"/>
        <circle cx="11.5" cy="17" r="0.6" fill="#35e0a1"/>
        <circle cx="16.5" cy="17" r="0.6" fill="#35e0a1"/>
        <circle cx="21.5" cy="17" r="0.6" fill="#35e0a1"/>
      `);
    case 'switch':
      return wrap(`
        <rect x="3" y="14" width="28" height="6" fill="#2c3644" stroke="#5c6a7c" stroke-width="0.5"/>
        ${Array.from({ length: 8 }).map((_, i) => `<rect x="${5 + i * 3}" y="16" width="2" height="2" fill="#0a1420"/>`).join('')}
        <circle cx="6" cy="17" r="0.5" fill="#38b6ff"/>
        <circle cx="12" cy="17" r="0.5" fill="#38b6ff"/>
        <circle cx="18" cy="17" r="0.5" fill="#38b6ff"/>
        <circle cx="24" cy="17" r="0.5" fill="#38b6ff"/>
      `);
    case 'gpu':
      return wrap(`
        <rect x="6" y="9" width="22" height="16" fill="#1a2f4a" stroke="#38b6ff" stroke-width="0.6"/>
        <rect x="10" y="13" width="14" height="8" fill="#0d5a34" stroke="#35e0a1" stroke-width="0.3"/>
        <rect x="12" y="15" width="3" height="4" fill="#1a2f4a"/>
        <rect x="16" y="15" width="3" height="4" fill="#1a2f4a"/>
        <rect x="20" y="15" width="3" height="4" fill="#1a2f4a"/>
        <text x="17" y="29" font-size="3" fill="#7d94ad" text-anchor="middle">GPU</text>
      `);
    case 'optical':
      return wrap(`
        <rect x="11" y="11" width="12" height="6" fill="#9aa7b4" stroke="#ffcf6b" stroke-width="0.4"/>
        <rect x="14" y="17" width="6" height="3" fill="#7d94ad"/>
        <circle cx="17" cy="13" r="0.6" fill="#ffcf6b"/>
        <text x="17" y="26" font-size="3" fill="#7d94ad" text-anchor="middle">800G</text>
      `);
    case 'liquid':
      return wrap(`
        <rect x="9" y="4" width="16" height="26" fill="#1c2732" stroke="#5c6a7c" stroke-width="0.5"/>
        <line x1="11" y1="6" x2="11" y2="28" stroke="#2a6ac2" stroke-width="1.5"/>
        <line x1="13" y1="6" x2="13" y2="28" stroke="#c23a3a" stroke-width="1.5"/>
        <circle cx="17" cy="14" r="1.5" fill="#38b6ff"/>
        <circle cx="17" cy="22" r="1.5" fill="#38b6ff"/>
      `);
    default:
      return wrap(`<rect x="6" y="6" width="22" height="22" fill="#5c6a7c"/>`);
  }
}

// ----------------------------------------------------------------------------
// 设备库 UI 渲染
// ----------------------------------------------------------------------------
function renderDeviceLibrary() {
  const orderCore = ['rack', 'server', 'gpu', 'switch'];
  const orderNetCool = ['optical', 'liquid'];
  const make = (key) => {
    const m = LIB_META[key];
    const el = document.createElement('div');
    el.className = 'lib-card';
    el.draggable = true;
    el.dataset.kind = key;
    el.innerHTML = `
      <div class="lib-thumb">${thumbSVG(m.thumb)}</div>
      <div class="lib-meta">
        <div class="cn">${m.cn}</div>
        <div class="en">${m.en} · ${m.tag}</div>
        <div class="dim">${m.size[0]} × ${m.size[2]} × ${m.size[1]}</div>
      </div>
    `;
    el.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/x-hw3d-kind', key);
      e.dataTransfer.effectAllowed = 'copy';
      el.classList.add('dragging');
    });
    el.addEventListener('dragend', () => {
      el.classList.remove('dragging');
    });
    // 双击：直接添加到场景中心（经 window.__editor 桥接——本函数在 Editor 闭包外，
    // 词法作用域访问不到闭包内的 addDevice，直接引用会 ReferenceError）
    el.addEventListener('dblclick', () => {
      if (!window.__editor) return;
      const dev = window.__editor.addDevice(key, 0, 0);
      if (dev) window.__editor.tryMount(dev);   // 原点处有机柜时直接装入
    });
    return el;
  };
  const core = document.getElementById('lib-core');
  const netcool = document.getElementById('lib-netcool');
  core.innerHTML = '';
  netcool.innerHTML = '';
  orderCore.forEach((k) => core.appendChild(make(k)));
  orderNetCool.forEach((k) => netcool.appendChild(make(k)));
}

// ----------------------------------------------------------------------------
// 编辑器场景（机房地面 + 网格；无围墙，保持视野开阔）
// ----------------------------------------------------------------------------
function buildEditorScene(cfg) {
  const group = new THREE.Group();
  group.name = 'editor-scene';
  const FW = cfg.floorW, FD = cfg.floorD;

  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(FW, 0.2, FD),
    new THREE.MeshStandardMaterial({ color: 0x131e30, metalness: 0.4, roughness: 0.65 })
  );
  floor.position.y = -0.1;
  group.add(floor);

  // 网格（拖放对齐参考）
  const grid = new THREE.GridHelper(Math.max(FW, FD), Math.max(FW, FD) / 2, 0x14304f, 0x0e1f36);
  grid.position.y = 0.01;
  grid.material.transparent = true;
  grid.material.opacity = 0.45;
  grid.userData.editorGrid = true;
  group.add(grid);

  return { group };
}

// ----------------------------------------------------------------------------
// 设备模型（编辑器场景下的简化版：体积 + 标记 + 接口球）
// ----------------------------------------------------------------------------
function buildDeviceModel(kind, meta) {
  const root = new THREE.Group();
  root.name = `dev-${kind}`;
  const [W, H, D] = meta.size;

  // 主体（X-Ray 透明外壳；机柜外壳更透，柜内堆叠的设备可见）
  const shellMat = new THREE.MeshStandardMaterial({
    color: meta.color, metalness: 0.7, roughness: 0.45,
    transparent: true, opacity: kind === 'rack' ? 0.45 : 0.92,
  });
  const main = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), shellMat);
  main.position.y = H / 2;
  main.userData.editorMain = true;
  root.add(main);

  // 顶面装饰：呼吸灯条 / 端口排
  if (kind === 'rack') {
    const ledMat = new THREE.MeshStandardMaterial({ color: 0x0a1420, emissive: 0x35e0a1, emissiveIntensity: 0.9 });
    const led = new THREE.Mesh(new THREE.BoxGeometry(W - 0.4, 0.06, 0.1), ledMat);
    led.position.set(0, H - 0.05, D / 2 - 0.15);
    root.add(led);
  } else if (kind === 'server' || kind === 'switch') {
    const faceMat = new THREE.MeshStandardMaterial({ color: 0x3a5a7a, metalness: 0.6, roughness: 0.4 });
    const face = new THREE.Mesh(new THREE.BoxGeometry(W, H * 0.6, 0.05), faceMat);
    face.position.set(0, H / 2, D / 2 + 0.03);
    root.add(face);
    // 端口装饰
    const portCount = kind === 'switch' ? 8 : 4;
    const ledMat = new THREE.MeshStandardMaterial({ color: 0x0a1420, emissive: 0x38b6ff, emissiveIntensity: 0.9 });
    for (let i = 0; i < portCount; i++) {
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.18, H * 0.25, 0.04), ledMat);
      led.position.set(-W / 2 + 0.5 + (i % 4) * (W - 1) / 3, H / 2, D / 2 + 0.06);
      root.add(led);
    }
  } else if (kind === 'gpu') {
    const chip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.55, 0.06, D * 0.5),
      new THREE.MeshStandardMaterial({ color: 0x0d5a34, metalness: 0.6, roughness: 0.3, emissive: 0x35e0a1, emissiveIntensity: 0.4 }));
    chip.position.set(0, H + 0.03, 0);
    root.add(chip);
  } else if (kind === 'optical') {
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0a1420, emissive: 0xffcf6b, emissiveIntensity: 0.7 });
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.05), eyeMat);
    eye.position.set(0, H * 0.7, -D / 2 - 0.03);
    root.add(eye);
  } else if (kind === 'liquid') {
    const blue = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, H * 0.92, 12),
      new THREE.MeshStandardMaterial({ color: 0x2a6ac2, metalness: 0.8, roughness: 0.3 }));
    blue.position.set(-W * 0.35, H / 2, D / 2 + 0.1);
    root.add(blue);
    const red = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, H * 0.92, 12),
      new THREE.MeshStandardMaterial({ color: 0xc23a3a, metalness: 0.8, roughness: 0.3 }));
    red.position.set(W * 0.35, H / 2, D / 2 + 0.1);
    root.add(red);
  }

  // 顶部标签条
  const labelDiv = document.createElement('div');
  labelDiv.className = 'editor-label';
  labelDiv.textContent = meta.cn;
  // 通过 CSS2DRenderer 替代方案：直接用 Sprite-less 方式（保持单文件，无新依赖）。
  // 用一个细薄板代替标签（视觉够用，不需要 CSS2DRenderer）。
  // 跳过文字标签，简化代码：用顶端小球标记名称首字母
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0x38b6ff, emissive: 0x38b6ff, emissiveIntensity: 0.6 }));
  cap.position.set(W / 2 + 0.2, H - 0.4, 0);
  cap.userData.editorCap = true;
  root.add(cap);

  // 选中边框（默认隐藏）
  const selFrame = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(W + 0.04, H + 0.04, D + 0.04)),
    new THREE.LineBasicMaterial({ color: 0xffcf6b, transparent: true, opacity: 0.0 })
  );
  selFrame.position.y = H / 2;
  selFrame.userData.editorSelFrame = true;
  root.add(selFrame);

  // 接口锚点（连线用的小球 + 引线）
  for (const p of meta.ports) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8),
      new THREE.MeshStandardMaterial({
        color: portColor(p.kind),
        emissive: portColor(p.kind),
        emissiveIntensity: 0.7,
        transparent: true, opacity: 0.0,
      }));
    dot.position.set(p.pos[0], p.pos[1], p.pos[2]);
    dot.userData.editorPort = true;
    dot.userData.portId = p.id;
    dot.userData.portKind = p.kind;
    root.add(dot);
  }

  return root;
}

function portColor(kind) {
  if (kind === 'net') return 0x38b6ff;
  if (kind === 'coolant') return 0x35e0d0;
  if (kind === 'power') return 0xffcf6b;
  return 0xffffff;
}

// ----------------------------------------------------------------------------
// 连线渲染（90° 折线 + 粒子流）
// ----------------------------------------------------------------------------
function buildLinkLine(pts, linkType) {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(pts.length * 3);
  pts.forEach((p, i) => { positions[i * 3] = p[0]; positions[i * 3 + 1] = p[1]; positions[i * 3 + 2] = p[2]; });
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const color = linkTypeColor(linkType);
  const mat = new THREE.LineBasicMaterial({ color, linewidth: 2, transparent: true, opacity: 0.85 });
  return new THREE.Line(geo, mat);
}

function linkTypeColor(t) {
  return t === 'fiber' ? 0x38b6ff
       : t === 'ethernet' ? 0x35e0a1
       : t === 'coolant' ? 0x35e0d0
       : 0xffcf6b;
}

function linkTypeLabel(t) {
  return t === 'fiber' ? '光纤'
       : t === 'ethernet' ? '以太网'
       : t === 'coolant' ? '冷却液'
       : '供电';
}

// 启发式 90° 折线路径：起点 → 沿 X 方向 → 沿 Z 方向 → 终点
// 优先走顶部桥架高度（Y = 11）或地板（Y = 0.5）；视起止位置自动选择
function autoRoute(a, b, linkType) {
  const AX = a[0], AY = a[1], AZ = a[2];
  const BX = b[0], BY = b[1], BZ = b[2];
  // 走线高度：液冷/供电走低（0.6），网络走高（10.5）
  const midY = (linkType === 'coolant' || linkType === 'power') ? 0.6 : 10.5;
  // 起点与终点先垂直上升到 midY，再做 Z 字形
  const pts = [];
  pts.push([AX, AY, AZ]);
  pts.push([AX, midY, AZ]);
  if (Math.abs(AX - BX) > 0.01 && Math.abs(AZ - BZ) > 0.01) {
    const mx = (AX + BX) / 2;
    pts.push([mx, midY, AZ]);
    pts.push([mx, midY, BZ]);
  } else {
    // 一维对齐直接走
  }
  pts.push([BX, midY, BZ]);
  pts.push([BX, BY, BZ]);
  return pts;
}

// ----------------------------------------------------------------------------
// 数据流粒子（沿连线正向移动）
// ----------------------------------------------------------------------------
function buildLinkParticles(pts, color) {
  const COUNT = 8;
  const positions = new Float32Array(COUNT * 3);
  const colors = new Float32Array(COUNT * 3);
  const c = new THREE.Color(color);
  for (let i = 0; i < COUNT; i++) {
    positions[i * 3] = pts[0][0]; positions[i * 3 + 1] = pts[0][1]; positions[i * 3 + 2] = pts[0][2];
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.3, vertexColors: true, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return {
    points,
    update(dt, speedScale) {
      const totalLen = pathLength(pts);
      const t0 = (performance.now() / 1000 * speedScale) % 1;
      for (let i = 0; i < COUNT; i++) {
        const t = (t0 + i / COUNT) % 1;
        const p = samplePath(pts, t);
        positions[i * 3] = p[0]; positions[i * 3 + 1] = p[1]; positions[i * 3 + 2] = p[2];
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

function pathLength(pts) {
  let L = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    L += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1], pts[i + 1][2] - pts[i][2]);
  }
  return L;
}

function samplePath(pts, t) {
  const L = pathLength(pts);
  let target = t * L;
  for (let i = 0; i < pts.length - 1; i++) {
    const seg = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1], pts[i + 1][2] - pts[i][2]);
    if (target <= seg) {
      const k = target / seg;
      return [
        pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k,
        pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k,
        pts[i][2] + (pts[i + 1][2] - pts[i][2]) * k,
      ];
    }
    target -= seg;
  }
  return pts[pts.length - 1];
}

// ============================================================================
// 编辑器主控（Editor）：场景状态 / 交互模式 / 序列化 / 持久化 / 分享
// ============================================================================
// 设计要点：
//  - 通过闭包访问 scene/camera/controls/renderer/pointer/raycaster（同一 module 作用域）
//  - 状态机：select（默认） / add（拖放激活） / link（连线流程）
//  - 拖动/旋转用自定义平面 raycast 实现（不依赖 TransformControls 依赖）
//  - 序列化格式：{ name, devices:[{uid,kind,name,pos,rot}], links:[{uid,a,b,type,pts}] }
// ============================================================================

const Editor = (function () {
  const FLOOR_W = 80, FLOOR_D = 60;
  const LS_KEY = 'hw3d-plan-v1';
  const HASH_KEY = 'plan=';

  let sceneGroup = null;          // 编辑器场景 group（地面/网格/墙）
  let contentGroup = null;        // 用户放置的设备 + 连线 container
  let linkSystems = [];           // [{ line, points, update }] 用于动画
  let devices = [];               // [{ uid, kind, name, pos:[x,y,z], rot:yRad, mesh, meta }]
  let links = [];                 // [{ uid, a:{uid,portId}, b:{uid,portId}, type, line, points, particle, mesh }]
  let selectedUid = null;
  let mode = 'select';            // 'select' | 'link' | 'present'
  let linkStep = 0;               // 0:空闲；1:已选源；2:已选源+目标，等待选类型
  let linkSrcUid = null;
  let flowSpeed = 1;

  // ====== 缺失的核心函数补全 ======
  function setStatus(text) {
    const el = document.getElementById('editor-status');
    if (el) el.textContent = text;
  }

  function nextUid() {
    return 'u' + Math.random().toString(36).slice(2, 9);
  }

  function getDevice(uid) { return devices.find((d) => d.uid === uid); }

  // 可装入机柜的设备类型（机架式设备）
  const RACKABLE = { server: true, switch: true, gpu: true };

  function addDevice(kind, x, z) {
    const meta = LIB_META[kind];
    if (!meta) return null;
    const mesh = buildDeviceModel(kind, meta);
    // 模型 root 原点已在设备底部（buildDeviceModel 内 main.position.y = H/2），
    // 落地放置 Y 必须为 0 —— 此前误用 H/2 导致所有设备悬空半个身高
    mesh.position.set(x, 0, z);
    mesh.userData.editorDevice = true;
    let uid;
    do { uid = nextUid(); } while (getDevice(uid));
    mesh.userData.uid = uid;
    mesh.userData.kind = kind;
    contentGroup.add(mesh);
    const dev = {
      uid,
      kind,
      name: meta.cn,
      pos: [x, 0, z],
      rot: 0,
      mount: null,     // { rackUid, y }：非空表示已装入机柜（y 为柜内底边高度）
      mesh,
      meta,
    };
    devices.push(dev);
    selectDevice(dev.uid);
    refreshPlanUI();
    return dev;
  }

  function setSelFrame(uid) {
    for (const d of devices) {
      const frame = d.mesh.children.find((c) => c.userData && c.userData.editorSelFrame);
      if (frame) frame.material.opacity = (d.uid === uid) ? 0.9 : 0;
    }
    for (const d of devices) {
      d.mesh.traverse((o) => {
        if (o.userData && o.userData.editorPort) {
          o.material.opacity = (d.uid === uid) ? 0.95 : 0;
        }
      });
    }
  }

  function selectDevice(uid) {
    selectedUid = uid;
    setSelFrame(uid);
    refreshPlanUI();
    refreshAttrPanel();
  }

  function deleteDevice(uid) {
    const idx = devices.findIndex((d) => d.uid === uid);
    if (idx < 0) return;
    const d = devices[idx];
    // 删除机柜：柜内设备原地落回地面（保留，不连带删除）
    if (d.kind === 'rack') {
      for (const m of devices) {
        if (m.mount && m.mount.rackUid === uid) unmount(m);
      }
    }
    contentGroup.remove(d.mesh);
    disposeGroup(d.mesh);
    devices.splice(idx, 1);
    const remain = [];
    for (const lk of links) {
      if (lk.a.uid === uid || lk.b.uid === uid) {
        contentGroup.remove(lk.line);
        contentGroup.remove(lk.particle.points);
        lk.line.geometry.dispose();
        lk.line.material.dispose();
        lk.particle.points.geometry.dispose();
        lk.particle.points.material.dispose();
      } else {
        remain.push(lk);
      }
    }
    links = remain;
    if (selectedUid === uid) { selectedUid = null; setSelFrame(null); }
    refreshPlanUI();
    refreshAttrPanel();
  }

  function rotateDevice(uid) {
    const d = getDevice(uid);
    if (!d) return;
    d.rot = (d.rot + Math.PI / 2) % (Math.PI * 2);
    d.mesh.rotation.y = d.rot;
    // 机柜旋转：柜内设备朝向跟随（居中放置，位置不变）
    if (d.kind === 'rack') {
      for (const m of devices) {
        if (m.mount && m.mount.rackUid === uid) {
          m.rot = d.rot;
          m.mesh.rotation.y = d.rot;
          rebuildLinksFor(m.uid);
        }
      }
    }
    rebuildLinksFor(uid);
    refreshPlanUI();
  }

  // ----- 机柜挂载（服务器/交换机/GPU 装入机柜，从底向上堆叠） -----

  // 点 (x,z) 是否落在机柜占位范围内（含 90° 旋转后的宽高互换，0.3 容差便于触发）
  function insideFootprint(rack, x, z) {
    const dx = Math.abs(x - rack.mesh.position.x);
    const dz = Math.abs(z - rack.mesh.position.z);
    const rot90 = Math.abs(Math.round(rack.rot / (Math.PI / 2))) % 2 === 1;
    const W = rot90 ? rack.meta.size[2] : rack.meta.size[0];
    const D = rot90 ? rack.meta.size[0] : rack.meta.size[2];
    return dx <= W / 2 + 0.3 && dz <= D / 2 + 0.3;
  }

  function findRackAt(x, z) {
    for (const d of devices) {
      if (d.kind === 'rack' && insideFootprint(d, x, z)) return d;
    }
    return null;
  }

  // 在机柜内从底向上找能放下高度 h 的空闲底边位置；放不下返回 null
  function findRackSlot(rack, h) {
    const inner = LIB_META.rack.inner;
    const occ = [];
    for (const m of devices) {
      if (m.mount && m.mount.rackUid === rack.uid) {
        occ.push([m.mount.y, m.mount.y + m.meta.size[1]]);
      }
    }
    occ.sort((a, b) => a[0] - b[0]);
    let y = inner.base;
    for (const [s, e] of occ) {
      if (y + h <= s + 1e-6) return y;   // 当前间隙放得下
      y = Math.max(y, e);
    }
    return (y + h <= inner.top + 1e-6) ? y : null;
  }

  function mountIntoRack(d, rack, slotY) {
    d.mount = { rackUid: rack.uid, y: slotY };
    d.mesh.position.set(rack.mesh.position.x, slotY, rack.mesh.position.z);
    d.pos[0] = rack.mesh.position.x; d.pos[1] = slotY; d.pos[2] = rack.mesh.position.z;
    d.rot = rack.rot;
    d.mesh.rotation.y = rack.rot;
    rebuildLinksFor(d.uid);
  }

  function unmount(d) {
    d.mount = null;
    d.mesh.position.y = 0;
    d.pos[1] = 0;
    rebuildLinksFor(d.uid);
  }

  // 放置后尝试入柜（拖放/双击添加时调用）；返回挂载到的机柜或 null
  function tryMount(dev) {
    if (!RACKABLE[dev.kind]) return null;
    const rack = findRackAt(dev.pos[0], dev.pos[2]);
    if (!rack) return null;
    const slotY = findRackSlot(rack, dev.meta.size[1]);
    if (slotY === null) {
      setStatus(`${rack.name} 空间不足，无法装入 ${dev.name}`);
      return null;
    }
    mountIntoRack(dev, rack, slotY);
    refreshPlanUI();
    refreshAttrPanel();
    setStatus(`${dev.name} 已装入 ${rack.name}`);
    return rack;
  }

  // 拖动经过机柜时的金框高亮提示（endDrag 时统一清除）
  let dropHintUid = null;
  function setDropHint(uid) {
    if (dropHintUid === uid) return;
    dropHintUid = uid;
    for (const d of devices) {
      if (d.kind !== 'rack' || d.uid === selectedUid) continue;
      const frame = d.mesh.children.find((c) => c.userData && c.userData.editorSelFrame);
      if (frame) frame.material.opacity = (d.uid === uid) ? 0.9 : 0;
    }
  }

  function pickDeviceOrPort(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const portObjs = [];
    for (const d of devices) {
      d.mesh.traverse((o) => { if (o.userData && o.userData.editorPort) portObjs.push(o); });
    }
    const portHits = raycaster.intersectObjects(portObjs, false);
    if (portHits.length) {
      let obj = portHits[0].object;
      while (obj && !obj.userData.editorDevice) obj = obj.parent;
      if (obj) {
        return {
          uid: obj.userData.uid,
          portId: portHits[0].object.userData.portId,
          portKind: portHits[0].object.userData.portKind,
        };
      }
    }
    const hits = raycaster.intersectObjects(contentGroup.children, true);
    // 柜内设备优先于机柜外壳：透过半透明机柜可直接选中内部设备；
    // 点在机柜无设备区域（框架/顶部）仍选中机柜本身
    let rackHit = null;
    for (const h of hits) {
      let obj = h.object;
      while (obj && !obj.userData.editorDevice) obj = obj.parent;
      if (!obj) continue;
      const uid = obj.userData.uid;
      const dd = getDevice(uid);
      if (dd && dd.kind === 'rack') { if (!rackHit) rackHit = { uid }; continue; }
      return { uid };
    }
    return rackHit;
  }

  function getPortWorldPos(uid, portId) {
    const d = getDevice(uid);
    if (!d) return null;
    const port = d.meta.ports.find((p) => p.id === portId);
    if (!port) return null;
    const v = new THREE.Vector3(port.pos[0], port.pos[1], port.pos[2]);
    v.applyEuler(d.mesh.rotation);
    v.add(d.mesh.position);
    return [v.x, v.y, v.z];
  }

  function buildLink(aUid, aPort, bUid, bPort, type) {
    const a = getPortWorldPos(aUid, aPort);
    const b = getPortWorldPos(bUid, bPort);
    if (!a || !b) return null;
    const pts = autoRoute(a, b, type);
    const line = buildLinkLine(pts, type);
    contentGroup.add(line);
    const particle = buildLinkParticles(pts, linkTypeColor(type));
    contentGroup.add(particle.points);
    const link = {
      uid: nextUid(),
      a: { uid: aUid, portId: aPort },
      b: { uid: bUid, portId: bPort },
      type,
      pts,
      line,
      particle,
    };
    links.push(link);
    refreshPlanUI();
    return link;
  }

  function rebuildLinksFor(uid) {
    const remaining = [];
    for (const lk of links) {
      const involve = lk.a.uid === uid || lk.b.uid === uid;
      contentGroup.remove(lk.line);
      contentGroup.remove(lk.particle.points);
      lk.line.geometry.dispose(); lk.line.material.dispose();
      lk.particle.points.geometry.dispose(); lk.particle.points.material.dispose();
      if (!involve) { remaining.push(lk); continue; }
      const na = getPortWorldPos(lk.a.uid, lk.a.portId);
      const nb = getPortWorldPos(lk.b.uid, lk.b.portId);
      if (!na || !nb) continue;
      const pts = autoRoute(na, nb, lk.type);
      const line = buildLinkLine(pts, lk.type);
      contentGroup.add(line);
      const particle = buildLinkParticles(pts, linkTypeColor(lk.type));
      contentGroup.add(particle.points);
      remaining.push(Object.assign({}, lk, { pts, line, particle }));
    }
    links = remaining;
  }

  function deleteLink(uid) {
    const idx = links.findIndex((l) => l.uid === uid);
    if (idx < 0) return;
    const lk = links[idx];
    contentGroup.remove(lk.line);
    contentGroup.remove(lk.particle.points);
    lk.line.geometry.dispose(); lk.line.material.dispose();
    lk.particle.points.geometry.dispose(); lk.particle.points.material.dispose();
    links.splice(idx, 1);
    refreshPlanUI();
  }

  // ====== 拖动相关（懒构造：避免 IIFE 顶层立即执行时 THREE 尚未初始化）======
  let drag = null;                // { uid, offset }
  let dragPlane = null;           // THREE.Plane
  let dragHit = null;             // THREE.Vector3

  function beginDrag(uid, clientX, clientY) {
    const d = getDevice(uid);
    if (!d) return;
    if (!dragPlane) dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    if (!dragHit) dragHit = new THREE.Vector3();
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    dragPlane.constant = -d.mesh.position.y; // 设备当前 Y 作为平面
    raycaster.ray.intersectPlane(dragPlane, dragHit);
    drag = {
      uid,
      offset: [
        d.mesh.position.x - dragHit.x,
        0,
        d.mesh.position.z - dragHit.z,
      ],
    };
    controls.enabled = false;
  }

  function moveDrag(clientX, clientY) {
    if (!drag) return;
    if (!dragPlane) dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    if (!dragHit) dragHit = new THREE.Vector3();
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const d = getDevice(drag.uid);
    dragPlane.constant = -d.mesh.position.y;
    if (!raycaster.ray.intersectPlane(dragPlane, dragHit)) return;
    const x = clamp(dragHit.x + drag.offset[0], -FLOOR_W / 2 + 1, FLOOR_W / 2 - 1);
    const z = clamp(dragHit.z + drag.offset[2], -FLOOR_D / 2 + 1, FLOOR_D / 2 - 1);
    // 吸附到 0.5
    let sx = Math.round(x * 2) / 2;
    let sz = Math.round(z * 2) / 2;

    // —— 机柜挂载：入柜吸附 / 出柜落地 ——
    if (d.mount) {
      const rack = getDevice(d.mount.rackUid);
      if (rack && insideFootprint(rack, sx, sz)) {
        sx = rack.mesh.position.x;   // 柜内保持居中吸附
        sz = rack.mesh.position.z;
      } else {
        unmount(d);                  // 拖出机柜范围：落回地面
        setStatus(`${d.name} 已移出机柜`);
        refreshAttrPanel();
        // 拖动平面由 slotY 变为地面，重算命中与偏移避免位置跳变
        dragPlane.constant = 0;
        if (raycaster.ray.intersectPlane(dragPlane, dragHit)) {
          drag.offset[0] = sx - dragHit.x;
          drag.offset[2] = sz - dragHit.z;
        }
      }
    } else if (RACKABLE[d.kind]) {
      const rack = findRackAt(sx, sz);
      let hinted = null;
      if (rack) {
        const slotY = findRackSlot(rack, d.meta.size[1]);
        if (slotY !== null) {
          mountIntoRack(d, rack, slotY);
          sx = rack.mesh.position.x;
          sz = rack.mesh.position.z;
          setStatus(`${d.name} 已装入 ${rack.name}`);
          refreshAttrPanel();
          // 拖动平面由地面变为 slotY，重算命中与偏移避免位置跳变
          dragPlane.constant = -slotY;
          if (raycaster.ray.intersectPlane(dragPlane, dragHit)) {
            drag.offset[0] = sx - dragHit.x;
            drag.offset[2] = sz - dragHit.z;
          }
          hinted = rack.uid;
        } else {
          setStatus(`${rack.name} 空间不足，${d.name} 无法装入`);
        }
      }
      setDropHint(hinted);
    }

    d.mesh.position.x = sx;
    d.mesh.position.z = sz;
    d.pos[0] = sx; d.pos[2] = sz;

    // 机柜移动：柜内设备跟随
    if (d.kind === 'rack') {
      for (const m of devices) {
        if (m.mount && m.mount.rackUid === d.uid) {
          m.mesh.position.x = sx; m.mesh.position.z = sz;
          m.pos[0] = sx; m.pos[2] = sz;
          rebuildLinksFor(m.uid);
        }
      }
    }
    rebuildLinksFor(drag.uid);
  }

  function endDrag() {
    if (!drag) return;
    drag = null;
    controls.enabled = true;
    setDropHint(null);
    setSelFrame(selectedUid);
    refreshPlanUI();
    refreshAttrPanel();
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // ----- 序列化 -----
  function serialize(name) {
    return {
      name: name || (document.getElementById('plan-name') ? document.getElementById('plan-name').value : '未命名方案'),
      v: 1,
      devices: devices.map((d) => ({
        uid: d.uid, kind: d.kind, name: d.name,
        pos: [d.pos[0], d.pos[1], d.pos[2]], rot: d.rot,
        mount: d.mount ? { rackUid: d.mount.rackUid, y: d.mount.y } : null,
      })),
      links: links.map((l) => ({
        uid: l.uid, a: l.a, b: l.b, type: l.type,
      })),
    };
  }

  function clearAll() {
    for (const d of devices) {
      contentGroup.remove(d.mesh);
      disposeGroup(d.mesh);
    }
    for (const lk of links) {
      contentGroup.remove(lk.line);
      contentGroup.remove(lk.particle.points);
      lk.line.geometry.dispose(); lk.line.material.dispose();
      lk.particle.points.geometry.dispose(); lk.particle.points.material.dispose();
    }
    devices = [];
    links = [];
    selectedUid = null;
    setSelFrame(null);
    refreshPlanUI();
    refreshAttrPanel();
  }

  function loadPlan(plan) {
    if (!plan || !Array.isArray(plan.devices)) return false;
    clearAll();
    // 先建设备（一律落地，挂载关系第二遍恢复——机柜可能在设备之后出现）
    const uidMap = {};
    for (const sd of plan.devices) {
      const dev = addDevice(sd.kind, sd.pos[0], sd.pos[2]);
      if (!dev) continue;
      uidMap[sd.uid] = dev;
      if (typeof sd.name === 'string' && sd.name) dev.name = sd.name;
      if (typeof sd.rot === 'number') {
        dev.rot = sd.rot % (Math.PI * 2);
        dev.mesh.rotation.y = dev.rot;
      }
    }
    // 恢复机柜挂载（信任序列化数据中的槽位高度）
    for (const sd of plan.devices) {
      if (!sd.mount) continue;
      const dev = uidMap[sd.uid];
      const rack = uidMap[sd.mount.rackUid];
      if (dev && rack && rack.kind === 'rack' && typeof sd.mount.y === 'number') {
        mountIntoRack(dev, rack, sd.mount.y);
      }
    }
    // 再建连线
    if (Array.isArray(plan.links)) {
      for (const sl of plan.links) {
        buildLink(sl.a.uid, sl.a.portId, sl.b.uid, sl.b.portId, sl.type);
      }
    }
    if (typeof plan.name === 'string') {
      const ni = document.getElementById('plan-name');
      if (ni) ni.value = plan.name;
    }
    refreshPlanUI();
    return true;
  }

  function saveLocal() {
    const plan = serialize();
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(plan));
      setStatus(`已保存到本地 · ${devices.length} 设备 / ${links.length} 连线`);
      return true;
    } catch (e) {
      setStatus('保存失败：' + e.message);
      return false;
    }
  }

  function loadLocal() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return false;
      return loadPlan(JSON.parse(raw));
    } catch (e) {
      return false;
    }
  }

  // 简易 base64 + LZ-string 风格压缩（URL-safe）
  function encodeForHash(plan) {
    const json = JSON.stringify(plan);
    // 用 encodeURIComponent + unescape 转 UTF-8，再 btoa
    const utf8 = unescape(encodeURIComponent(json));
    let bin = '';
    for (let i = 0; i < utf8.length; i++) bin += String.fromCharCode(utf8.charCodeAt(i));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeFromHash(b64) {
    try {
      const pad = b64.length % 4 ? 4 - (b64.length % 4) : 0;
      const std = b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(pad);
      const bin = atob(std);
      let utf8 = '';
      for (let i = 0; i < bin.length; i++) utf8 += '%' + ('00' + bin.charCodeAt(i).toString(16)).slice(-2);
      return JSON.parse(decodeURIComponent(utf8));
    } catch (e) {
      return null;
    }
  }

  function shareLink() {
    const plan = serialize();
    const enc = encodeForHash(plan);
    const base = location.href.split('#')[0];
    const url = `${base}#${HASH_KEY}${enc}`;
    // 复制到剪贴板
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(
        () => setStatus(`分享链接已复制 · 长度 ${url.length} 字符 · 含 ${devices.length} 设备 / ${links.length} 连线`),
        () => fallbackCopy(url, plan)
      );
    } else {
      fallbackCopy(url, plan);
    }
    // 显示一个预览窗口（替代方案：直接更新 status）
    showShareDialog(url);
  }

  function fallbackCopy(url, plan) {
    const ta = document.createElement('textarea');
    ta.value = url;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); setStatus('分享链接已复制（兼容模式）'); }
    catch (e) { setStatus('复制失败，请手动从控制台获取：' + url); }
    document.body.removeChild(ta);
  }

  function showShareDialog(url) {
    let dlg = document.getElementById('share-dialog');
    if (!dlg) {
      dlg = document.createElement('div');
      dlg.id = 'share-dialog';
      dlg.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:rgba(10,20,38,0.96);border:1px solid var(--accent);border-radius:6px;padding:16px;z-index:9999;width:min(640px,90vw);box-shadow:0 0 24px rgba(56,182,255,.45);';
      dlg.innerHTML = `
        <div style="font-size:13px;color:var(--accent-2);margin-bottom:8px;letter-spacing:1px;">分享方案 · SHARE PLAN</div>
        <textarea readonly style="width:100%;height:120px;font-family:ui-monospace,monospace;font-size:11px;color:var(--text);background:#050a14;border:1px solid var(--line);border-radius:3px;padding:8px;"></textarea>
        <div style="display:flex;gap:8px;margin-top:10px;justify-content:flex-end;">
          <button class="ctl-btn" id="share-copy">复制链接</button>
          <button class="ctl-btn ghost" id="share-close">关闭</button>
        </div>
        <div style="font-size:10px;color:var(--text-dim);margin-top:8px;line-height:1.7;">提示：将此链接发给客户，对方浏览器打开即可看到完整方案（无需后端、无需登录）。链接已包含方案全部设备与连线信息。</div>
      `;
      document.body.appendChild(dlg);
      dlg.querySelector('#share-close').addEventListener('click', () => dlg.style.display = 'none');
      dlg.querySelector('#share-copy').addEventListener('click', () => {
        const ta = dlg.querySelector('textarea');
        ta.select();
        try { document.execCommand('copy'); } catch (e) {}
      });
    }
    dlg.style.display = 'block';
    dlg.querySelector('textarea').value = url;
  }

  function loadFromHash() {
    const h = location.hash || '';
    const i = h.indexOf(HASH_KEY);
    if (i < 0) return false;
    const plan = decodeFromHash(h.slice(i + HASH_KEY.length));
    if (!plan) return false;
    return loadPlan(plan);
  }

  function exportJSON() {
    const plan = serialize();
    const blob = new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${plan.name || 'plan'}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatus(`已导出 ${a.download}`);
  }

  function importJSON() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'application/json';
    inp.addEventListener('change', () => {
      const f = inp.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const plan = JSON.parse(r.result);
          if (loadPlan(plan)) setStatus(`已导入 ${f.name}`);
        } catch (e) { setStatus('导入失败：' + e.message); }
      };
      r.readAsText(f);
    });
    inp.click();
  }

  // ----- UI 刷新 -----
  function refreshPlanUI() {
    const devList = document.getElementById('plan-devices');
    const linkList = document.getElementById('plan-links');
    document.getElementById('stat-device').textContent = devices.length;
    document.getElementById('stat-link').textContent = links.length;

    if (!devices.length) {
      devList.innerHTML = '<li class="plan-empty" style="cursor:default;">尚未添加设备</li>';
    } else {
      devList.innerHTML = '';
      devices.forEach((d) => {
        const li = document.createElement('li');
        li.dataset.uid = d.uid;
        if (d.uid === selectedUid) li.classList.add('active');
        li.innerHTML = `
          <span class="ic">${kindIcon(d.kind)}</span>
          <span class="cn">${d.name || LIB_META[d.kind].cn}</span>
          <span class="type">${d.kind.toUpperCase()}</span>
          <button class="del" title="删除">×</button>
        `;
        li.addEventListener('click', (e) => {
          if (e.target.classList.contains('del')) {
            deleteDevice(d.uid);
            return;
          }
          selectDevice(d.uid);
        });
        devList.appendChild(li);
      });
    }

    if (!links.length) {
      linkList.innerHTML = '<li class="plan-empty" style="cursor:default;">尚未建立连线</li>';
    } else {
      linkList.innerHTML = '';
      links.forEach((l) => {
        const da = getDevice(l.a.uid), db = getDevice(l.b.uid);
        const li = document.createElement('li');
        li.dataset.uid = l.uid;
        li.innerHTML = `
          <span class="ic" style="color:${'#' + linkTypeColor(l.type).toString(16).padStart(6, '0')}">⇢</span>
          <span class="cn">${da ? da.name : '?'} → ${db ? db.name : '?'}</span>
          <span class="type">${linkTypeLabel(l.type)}</span>
          <button class="del" title="删除">×</button>
        `;
        li.addEventListener('click', (e) => {
          if (e.target.classList.contains('del')) { deleteLink(l.uid); return; }
        });
        linkList.appendChild(li);
      });
    }
  }

  function kindIcon(k) {
    return k === 'rack' ? '▮' : k === 'server' ? '▭' : k === 'switch' ? '⊞' : k === 'gpu' ? '◆' : k === 'optical' ? '◇' : k === 'liquid' ? '⌬' : '○';
  }

  function refreshAttrPanel() {
    const wrap = document.getElementById('attr-panel');
    const body = document.getElementById('attr-body');
    if (!wrap || !body) return;
    if (!selectedUid) { wrap.style.display = 'none'; return; }
    const d = getDevice(selectedUid);
    if (!d) { wrap.style.display = 'none'; return; }
    wrap.style.display = 'block';
    const rack = d.mount ? getDevice(d.mount.rackUid) : null;
    body.innerHTML = `
      <div class="attr-row"><span class="k">类型</span><span class="v">${LIB_META[d.kind].cn}</span></div>
      <div class="attr-row"><span class="k">名称</span><input id="attr-name" type="text" value="${d.name || LIB_META[d.kind].cn}"/></div>
      <div class="attr-row"><span class="k">安装</span><span class="v">${rack ? `装入 ${rack.name}（底高 ${d.mount.y.toFixed(2)}）` : '落地放置'}</span></div>
      <div class="attr-row"><span class="k">X 坐标</span><input id="attr-x" type="number" step="0.5" value="${d.pos[0].toFixed(2)}" ${rack ? 'disabled' : ''}/></div>
      <div class="attr-row"><span class="k">Z 坐标</span><input id="attr-z" type="number" step="0.5" value="${d.pos[2].toFixed(2)}" ${rack ? 'disabled' : ''}/></div>
      <div class="attr-row"><span class="k">旋转</span><input id="attr-rot" type="number" step="15" value="${Math.round(d.rot * 180 / Math.PI)}" ${rack ? 'disabled' : ''}/></div>
      <div class="attr-divider">操作</div>
      <div class="attr-actions">
        ${rack
          ? '<button class="ctl-btn" id="attr-unmount">⇱ 移出机柜</button>'
          : '<button class="ctl-btn" id="attr-rotate">↻ 旋转 90°</button>'}
        <button class="ctl-btn danger" id="attr-delete">✕ 删除</button>
      </div>
      <div class="attr-divider">精细拆解（跳转）</div>
      <div class="attr-actions">
        <button class="ctl-btn" id="attr-jump">→ ${LIB_META[d.kind].cn} 精细拆解</button>
      </div>
    `;
    document.getElementById('attr-name').addEventListener('change', (e) => {
      d.name = e.target.value || LIB_META[d.kind].cn;
      refreshPlanUI();
    });
    document.getElementById('attr-x').addEventListener('change', (e) => {
      const v = parseFloat(e.target.value);
      if (!isNaN(v)) { d.mesh.position.x = v; d.pos[0] = v; rebuildLinksFor(d.uid); refreshPlanUI(); }
    });
    document.getElementById('attr-z').addEventListener('change', (e) => {
      const v = parseFloat(e.target.value);
      if (!isNaN(v)) { d.mesh.position.z = v; d.pos[2] = v; rebuildLinksFor(d.uid); refreshPlanUI(); }
    });
    document.getElementById('attr-rot').addEventListener('change', (e) => {
      const deg = parseFloat(e.target.value) || 0;
      d.rot = (deg * Math.PI / 180) % (Math.PI * 2);
      d.mesh.rotation.y = d.rot;
      rebuildLinksFor(d.uid);
      refreshPlanUI();
    });
    const btnRot = document.getElementById('attr-rotate');
    if (btnRot) btnRot.addEventListener('click', () => rotateDevice(d.uid));
    const btnUnmount = document.getElementById('attr-unmount');
    if (btnUnmount) btnUnmount.addEventListener('click', () => {
      unmount(d);
      setStatus(`${d.name} 已移出机柜`);
      refreshPlanUI();
      refreshAttrPanel();
    });
    document.getElementById('attr-delete').addEventListener('click', () => deleteDevice(d.uid));
    document.getElementById('attr-jump').addEventListener('click', () => {
      // 跳转到对应单设备精细拆解视图
      const map = { rack: 'rack', server: 'server', switch: 'switch', gpu: 'gpu', optical: 'optical', liquid: 'liquid' };
      if (map[d.kind] && typeof loadDevice === 'function') loadDevice(map[d.kind]);
    });
  }

  // ----- 演示模式 -----
  function togglePresent() {
    mode = (mode === 'present') ? 'select' : 'present';
    document.body.classList.toggle('mode-present', mode === 'present');
    if (mode === 'present') {
      controls.autoRotate = true;
      setStatus('演示模式 · 鼠标右键/左键拖拽旋转视角，再次点击退出');
    } else {
      controls.autoRotate = false;
      btnRotate.classList.remove('active');   // 退出演示回到编辑器默认（不旋转），同步按钮态
      setStatus('已退出演示模式');
    }
  }

  // ----- 入口：构建场景 + 挂事件 -----
  function init() {
    // 渲染设备库 UI
    renderDeviceLibrary();

    // 场景
    const scene3D = buildEditorScene({ floorW: FLOOR_W, floorD: FLOOR_D });
    sceneGroup = scene3D.group;
    contentGroup = new THREE.Group();
    contentGroup.name = 'editor-content';
    sceneGroup.add(contentGroup);
    scene.add(sceneGroup);

    // 视口拖放接收
    const viewportEl = document.getElementById('viewport');
    viewportEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      viewportEl.classList.add('drag-over');
    });
    viewportEl.addEventListener('dragleave', (e) => {
      if (e.target === viewportEl) viewportEl.classList.remove('drag-over');
    });
    viewportEl.addEventListener('drop', (e) => {
      e.preventDefault();
      viewportEl.classList.remove('drag-over');
      const kind = e.dataTransfer.getData('text/x-hw3d-kind');
      if (!kind || !LIB_META[kind]) { setStatus('拖放格式无效'); return; }
      const rect = viewportEl.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      pointer.set(x, y);
      raycaster.setFromCamera(pointer, camera);
      const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const hit = new THREE.Vector3();
      if (!raycaster.ray.intersectPlane(ground, hit)) { setStatus('放置点超出地面'); return; }
      const cx = clamp(Math.round(hit.x * 2) / 2, -FLOOR_W / 2 + 2, FLOOR_W / 2 - 2);
      const cz = clamp(Math.round(hit.z * 2) / 2, -FLOOR_D / 2 + 2, FLOOR_D / 2 - 2);
      const dev = addDevice(kind, cx, cz);
      setStatus(`已添加 ${LIB_META[kind].cn} @ (${cx.toFixed(1)}, ${cz.toFixed(1)})`);
      // 落点在机柜上且设备可入柜：自动装入（成功/满员时覆盖状态提示）
      if (dev) tryMount(dev);
    });

    // 视口点击：选中 / 连线流程
    let downXY = null;
    renderer.domElement.addEventListener('pointerdown', (e) => {
      downXY = [e.clientX, e.clientY];
      if (mode === 'present') return;
      const hit = pickDeviceOrPort(e.clientX, e.clientY);
      if (mode === 'link') {
        if (!hit) return;
        if (linkStep === 0) {
          linkSrcUid = hit.uid;
          linkStep = 1;
          setStatus(`连线：已选源 ${getDevice(hit.uid).name}，请点击目标设备`);
        } else if (linkStep === 1) {
          if (!hit.uid || hit.uid === linkSrcUid) return;
          linkStep = 2;
          // 默认端口选择：源选最后一个 net 端口，目标选第一个 net 端口（简化）
          const srcDev = getDevice(linkSrcUid);
          const dstDev = getDevice(hit.uid);
          const aPort = srcDev.meta.ports.find((p) => p.kind === 'net') || srcDev.meta.ports[0];
          const bPort = dstDev.meta.ports.find((p) => p.kind === 'net') || dstDev.meta.ports[0];
          // 弹出连线类型选择
          showLinkTypePicker(linkSrcUid, aPort.id, hit.uid, bPort.id);
        }
        return;
      }
      // select 模式
      if (!hit) { selectDevice(null); return; }
      selectDevice(hit.uid);
      beginDrag(hit.uid, e.clientX, e.clientY);
    });
    renderer.domElement.addEventListener('pointermove', (e) => {
      if (drag) moveDrag(e.clientX, e.clientY);
    });
    renderer.domElement.addEventListener('pointerup', () => { endDrag(); });

    // 工具栏
    document.getElementById('ed-tool-add').addEventListener('click', () => {
      setStatus('点击下方设备库卡片即可添加（双击添加到原点）');
    });
    document.getElementById('ed-tool-link').addEventListener('click', () => {
      mode = (mode === 'link') ? 'select' : 'link';
      document.body.classList.toggle('linking', mode === 'link');
      linkStep = 0; linkSrcUid = null;
      setStatus(mode === 'link' ? '连线模式：选源设备' : '已退连线模式');
    });
    document.getElementById('ed-tool-del').addEventListener('click', () => {
      if (selectedUid) deleteDevice(selectedUid);
      else setStatus('请先选中一个设备');
    });
    document.getElementById('ed-tool-rotate').addEventListener('click', () => {
      if (selectedUid) rotateDevice(selectedUid);
      else setStatus('请先选中一个设备');
    });
    document.getElementById('ed-tool-save').addEventListener('click', saveLocal);
    document.getElementById('ed-tool-export').addEventListener('click', exportJSON);
    document.getElementById('ed-tool-import').addEventListener('click', importJSON);
    document.getElementById('ed-tool-share').addEventListener('click', shareLink);
    document.getElementById('ed-tool-present').addEventListener('click', togglePresent);
    document.getElementById('ed-tool-clear').addEventListener('click', () => {
      if (confirm('确定清空当前方案？')) clearAll();
    });

    // 连线类型选择
    document.querySelectorAll('#link-types-panel .t-row').forEach((row) => {
      row.addEventListener('click', () => {
        document.querySelectorAll('#link-types-panel .t-row').forEach((r) => r.classList.remove('selected'));
        row.classList.add('selected');
      });
    });

    // 键盘快捷键
    window.addEventListener('keydown', (e) => {
      if (mode === 'present') return;
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedUid) { deleteDevice(selectedUid); e.preventDefault(); }
      } else if (e.key === 'r' || e.key === 'R') {
        if (selectedUid) rotateDevice(selectedUid);
      } else if (e.key === 'Escape') {
        if (mode === 'link') {
          mode = 'select'; linkStep = 0; linkSrcUid = null;
          document.body.classList.remove('linking');
          setStatus('已退连线模式');
        } else {
          selectDevice(null);
        }
      }
    });

    // 尝试加载：URL hash 优先，其次 localStorage
    const ok = loadFromHash();
    if (!ok) loadLocal();
    refreshPlanUI();
    refreshAttrPanel();
    setStatus(ok ? '已从分享链接还原方案' : (devices.length ? '已从本地恢复上次方案' : '编辑器就绪 · 从左侧设备库拖入设备'));

    // 暴露到 window（供调试 / 双击 handler / 属性面板跳转等使用）
    window.__editor = {
      addDevice, selectDevice, deleteDevice, rotateDevice,
      buildLink, deleteLink, clearAll, loadPlan, tryMount,
      saveLocal, loadLocal, loadFromHash, exportJSON, importJSON, shareLink,
      togglePresent, setFlowSpeed,
      get devices() { return devices; },
      get links() { return links; },
    };
  }

  function showLinkTypePicker(srcUid, srcPort, dstUid, dstPort) {
    // 临时把 link 模式下选好源 + 目标，等用户在左上连线类型面板里选类型
    pendingLink = { srcUid, srcPort, dstUid, dstPort };
    document.body.classList.add('linking');
    mode = 'link';
    setStatus('请在左上角选择连线类型');
    // 选中第一行作为默认
    const first = document.querySelector('#link-types-panel .t-row');
    if (first && !document.querySelector('#link-types-panel .t-row.selected')) first.classList.add('selected');
  }

  let pendingLink = null;

  // 暴露给 HTML 事件
  document.addEventListener('click', (e) => {
    if (!pendingLink) return;
    const row = e.target.closest('#link-types-panel .t-row');
    if (!row) return;
    const type = row.dataset.linkType;
    buildLink(pendingLink.srcUid, pendingLink.srcPort, pendingLink.dstUid, pendingLink.dstPort, type);
    pendingLink = null;
    mode = 'select';
    document.body.classList.remove('linking');
    setStatus('连线已建立');
  });

  // 每帧动画：粒子流
  function tick(dt) {
    for (const lk of links) lk.particle.update(dt, flowSpeed);
  }

  function setFlowSpeed(s) { flowSpeed = s; }

  return {
    init,
    tick,
    addDevice,
    loadPlan,
    saveLocal,
    loadLocal,
    loadFromHash,
    exportJSON,
    importJSON,
    shareLink,
    clearAll,
    setFlowSpeed,
    tryMount,
    get devices() { return devices; },
    get links() { return links; },
  };
})();
