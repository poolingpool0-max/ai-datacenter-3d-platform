import * as THREE from 'three';

/**
 * 程序化构建 QSFP 光模块
 * 坐标约定：X=左右，Y=上下，Z=前后（金手指在 -Z 尾部，MPO 光口在 +Z 前端）
 * 每个零部件为独立 Group，userData: { id, explode } —— 等效于 GLB 中拆分命名的零件节点
 */

function metalMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness: 0.85,
    roughness: 0.35,
    ...opts,
  });
}

function chipMat(color = 0x11161c) {
  return new THREE.MeshStandardMaterial({ color, metalness: 0.4, roughness: 0.55 });
}

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

function cyl(r, h, mat, x = 0, y = 0, z = 0, rotX = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), mat);
  m.rotation.x = rotX;
  m.position.set(x, y, z);
  return m;
}

export function createOpticalModule() {
  const module = new THREE.Group();
  module.name = 'QSFP-Module';
  const parts = [];

  function addPart(id, explode, buildFn) {
    const g = new THREE.Group();
    g.name = id;
    g.userData = { id, explode };
    buildFn(g);
    g.userData.basePos = g.position.clone();
    module.add(g);
    parts.push(g);
    return g;
  }

  /* ---------- 上壳体（含散热鳍片） ---------- */
  addPart('topCover', new THREE.Vector3(0, 2.4, 0), (g) => {
    const shell = metalMat(0x9aa7b4);
    g.add(box(1.9, 0.28, 6.4, shell, 0, 0.62, 0));            // 顶盖
    for (let i = 0; i < 6; i++) {                              // 散热鳍片
      g.add(box(1.7, 0.22, 0.12, shell, 0, 0.87, -2.4 + i * 0.95));
    }
    g.add(box(0.08, 0.34, 6.4, shell, -0.91, 0.42, 0));        // 侧墙
    g.add(box(0.08, 0.34, 6.4, shell, 0.91, 0.42, 0));
  });

  /* ---------- 下壳体（底座） ---------- */
  addPart('base', new THREE.Vector3(0, -1.7, 0), (g) => {
    const shell = metalMat(0x8b98a5);
    g.add(box(1.9, 0.14, 6.4, shell, 0, -0.42, 0));            // 底板
    g.add(box(0.08, 0.34, 6.4, shell, -0.91, -0.2, 0));        // 侧墙
    g.add(box(0.08, 0.34, 6.4, shell, 0.91, -0.2, 0));
    g.add(box(1.9, 0.34, 0.1, shell, 0, -0.2, 3.15));          // 前端挡板(光口侧)
  });

  /* ---------- 高速 PCB ---------- */
  addPart('pcb', new THREE.Vector3(0, -0.6, 0), (g) => {
    const board = new THREE.MeshStandardMaterial({ color: 0x0d5a34, metalness: 0.2, roughness: 0.7 });
    g.add(box(1.6, 0.06, 5.6, board, 0, 0, -0.3));
    // 表面走线装饰
    const trace = new THREE.MeshStandardMaterial({ color: 0x1e8f56, metalness: 0.4, roughness: 0.4 });
    for (let i = 0; i < 5; i++) {
      g.add(box(0.05, 0.012, 1.6, trace, -0.5 + i * 0.25, 0.036, -1.9));
    }
  });

  /* ---------- DSP 主芯片 ---------- */
  addPart('dsp', new THREE.Vector3(0, 1.0, 0), (g) => {
    g.add(box(1.05, 0.1, 1.05, chipMat(), 0, 0.09, -1.3));      // 芯片本体
    g.add(box(0.85, 0.03, 0.85, metalMat(0xb9c4cf, { metalness: 0.9, roughness: 0.25 }), 0, 0.155, -1.3)); // 金属盖
    // 底部焊球阵列示意
    const ball = metalMat(0xd8b25a, { metalness: 0.95, roughness: 0.2 });
    for (let ix = 0; ix < 4; ix++) {
      for (let iz = 0; iz < 4; iz++) {
        g.add(box(0.06, 0.02, 0.06, ball, -0.42 + ix * 0.28, 0.03, -1.72 + iz * 0.28));
      }
    }
  });

  /* ---------- 激光驱动器 ---------- */
  addPart('driver', new THREE.Vector3(-0.55, 0.6, 0), (g) => {
    g.add(box(0.5, 0.08, 0.42, chipMat(0x141a22), -0.38, 0.07, 0.1));
    g.add(box(0.34, 0.02, 0.28, metalMat(0xaebac6), -0.38, 0.12, 0.1));
  });

  /* ---------- TIA 跨阻放大器 ---------- */
  addPart('tia', new THREE.Vector3(0.55, 0.55, 0), (g) => {
    g.add(box(0.42, 0.07, 0.36, chipMat(0x181e26), 0.38, 0.065, 0.1));
    g.add(box(0.28, 0.02, 0.24, metalMat(0xaebac6), 0.38, 0.11, 0.1));
  });

  /* ---------- 光引擎 TOSA/ROSA ---------- */
  addPart('engine', new THREE.Vector3(0, 0.4, 0.5), (g) => {
    const gold = metalMat(0xc7a24f, { metalness: 0.95, roughness: 0.25 });
    g.add(box(0.95, 0.16, 0.85, gold, 0, 0.11, 0.75));                       // 金属封装
    g.add(cyl(0.09, 0.3, gold, -0.2, 0.24, 0.45, Math.PI / 2));              // TOSA 管壳
    g.add(cyl(0.09, 0.3, gold, 0.2, 0.24, 0.45, Math.PI / 2));               // ROSA 管壳
    g.add(box(0.7, 0.05, 0.2, chipMat(0x0c1014), 0, 0.06, 1.25));            // 耦合基座
  });

  /* ---------- 光纤阵列 ---------- */
  addPart('fiber', new THREE.Vector3(0, 1.0, 0.9), (g) => {
    const colors = [0x4fc3ff, 0x4fc3ff, 0xffd54f, 0xffd54f];
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: colors[i], transparent: true, opacity: 0.85,
        metalness: 0.1, roughness: 0.3, emissive: colors[i], emissiveIntensity: 0.35,
      });
      const x = -0.18 + i * 0.12;
      // 两段折线模拟弯曲跳纤
      const seg1 = cyl(0.028, 0.7, mat, x, 0.22, 1.5, Math.PI / 2.4);
      const seg2 = cyl(0.028, 0.8, mat, x, 0.3, 2.15, Math.PI / 2);
      g.add(seg1, seg2);
    }
    g.add(box(0.62, 0.08, 0.18, chipMat(0x1a2028), 0, 0.3, 2.5));            // V 槽基板
  });

  /* ---------- MPO 光接口 ---------- */
  addPart('mpo', new THREE.Vector3(0, 0.35, 1.7), (g) => {
    const housing = new THREE.MeshStandardMaterial({ color: 0x22608f, metalness: 0.3, roughness: 0.5 });
    g.add(box(0.9, 0.42, 0.7, housing, 0, 0.1, 2.85));
    g.add(box(0.5, 0.2, 0.12, chipMat(0x0a0e12), 0, 0.1, 3.22));             // MT 插芯端面
    const ferrule = new THREE.MeshStandardMaterial({ color: 0xdde5ec, metalness: 0.2, roughness: 0.3 });
    g.add(box(0.44, 0.14, 0.06, ferrule, 0, 0.1, 3.28));
  });

  /* ---------- 金手指 ---------- */
  addPart('finger', new THREE.Vector3(0, 0.4, -1.5), (g) => {
    const gold = metalMat(0xd8b25a, { metalness: 0.95, roughness: 0.18 });
    for (let i = 0; i < 10; i++) {
      g.add(box(0.09, 0.015, 0.5, gold, -0.68 + i * 0.15, 0.045, -2.85));    // 顶面一排
      g.add(box(0.09, 0.015, 0.5, gold, -0.68 + i * 0.15, -0.045, -2.85));   // 底面一排
    }
  });

  /* ---------- 解锁拉环 ---------- */
  addPart('pulltab', new THREE.Vector3(0, 0.35, 2.4), (g) => {
    const plastic = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, metalness: 0.05, roughness: 0.6 });
    g.add(box(0.7, 0.06, 0.5, plastic, 0, 0.34, 3.5));
    g.add(box(0.06, 0.3, 0.06, plastic, -0.32, 0.2, 3.5));
    g.add(box(0.06, 0.3, 0.06, plastic, 0.32, 0.2, 3.5));
  });

  return { module, parts };
}
