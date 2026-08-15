// ============================================================================
// 首页场景配置：智算中心全域集群
// 布局/机柜/数据流/灯光全部配置化；buildHomeScene 按配置生成 3D 场景
// ============================================================================
const HOME_SCENE = {
  id: 'home',
  cn: '智算中心 · 集群总览',
  en: 'AI DATA CENTER CLUSTER',
  camera: { pos: [30, 10, 38], target: [0, 4, -3] },
  overview: {
    cn: '智算中心 · 集群总览', en: 'AI DATA CENTER CLUSTER', tag: '集群',
    desc: '标准化中小型智算中心机房：算力区两排 8 柜面对面部署（冷热通道隔离），网络区 2 台核心交换柜承担全集群互联，散热区 2 套液冷机组为高热密度机柜供冷。全集群经 400G/800G 光模块与光纤组网，构成"Spine-Leaf"两级 CLOS 架构。点击任意机柜/设备可进入对应单设备精细拆解视图。',
    specs: [
      ['机柜规模', '12 × 42U 标准柜'],
      ['算力配置', '8 柜 × 8 台 2U GPU 服务器'],
      ['网络架构', 'Spine-Leaf CLOS · RoCEv2'],
      ['散热体系', '风冷 + 冷板液冷混合'],
      ['设计 PUE', '< 1.25（液冷区 < 1.15）'],
    ],
  },
  keyPoints: [
    '<b>冷热通道隔离</b>：两排机柜面对面进风（冷通道），背对背排热（热通道），蓝色光带标识冷通道区域。',
    '<b>数据流可视化</b>：蓝色粒子流 = 算力柜 → 核心交换的业务数据；白色粒子流 = 反向回传；青色粒子流 = 液冷管路冷却液循环。',
    '<b>呼吸灯语义</b>：柜内绿色呼吸 = 正常运行；预留红色告警、蓝色待机状态接口（HW3D.setAlarm）。',
    '<b>镜头漫游</b>：默认自动环绕巡览机房；拖拽/缩放后暂停，静置 5 秒自动恢复。',
  ],
  // 机房基础参数
  hall: { floorW: 130, floorD: 92, ceilY: 13.2, bridgeY: 11.2, aisleZ: -3 },
  rack: { w: 3, d: 5, h: 9.5 },
  // 分区与机柜布局（pos: [x, y, z]，type 决定内置设备与跳转行为）
  zones: [
    {
      id: 'zone-a', name: '算力区 · A 排', type: 'compute',
      desc: '算力区 A 排 4 柜：每柜 8 台 2U GPU 服务器，柜顶 TOR 交换机双上联核心。面向冷通道进风，是集群训练算力主力。',
      racks: [
        { id: 'rack-a1', name: '算力柜 A1', pos: [-12, 0, -9] },
        { id: 'rack-a2', name: '算力柜 A2', pos: [-6, 0, -9] },
        { id: 'rack-a3', name: '算力柜 A3', pos: [0, 0, -9] },
        { id: 'rack-a4', name: '算力柜 A4', pos: [6, 0, -9] },
      ],
    },
    {
      id: 'zone-b', name: '算力区 · B 排', type: 'compute',
      desc: '算力区 B 排 4 柜：与 A 排面对面组成封闭冷通道，布局与配置对称，按需弹性扩缩。',
      racks: [
        { id: 'rack-b1', name: '算力柜 B1', pos: [-12, 0, 3] },
        { id: 'rack-b2', name: '算力柜 B2', pos: [-6, 0, 3] },
        { id: 'rack-b3', name: '算力柜 B3', pos: [0, 0, 3] },
        { id: 'rack-b4', name: '算力柜 B4', pos: [6, 0, 3] },
      ],
    },
    {
      id: 'zone-net', name: '网络区', type: 'network',
      desc: '网络区 2 柜：核心 Spine 交换机与光配线架，全集群东西向流量在此汇聚交换；400G/800G 光模块成排插接。',
      racks: [
        { id: 'rack-n1', name: '核心网络柜 N1', pos: [12, 0, -9] },
        { id: 'rack-n2', name: '核心网络柜 N2', pos: [18, 0, -9] },
      ],
    },
    {
      id: 'zone-cool', name: '散热区（液冷）', type: 'cooling',
      desc: '散热区 2 柜：CDU 冷量分配单元与液冷管路，为高热密度算力柜输送 32°C 冷却液，回液升温后换热循环。',
      racks: [
        { id: 'rack-c1', name: '液冷机组 C1', pos: [12, 0, 3] },
        { id: 'rack-c2', name: '液冷机组 C2', pos: [18, 0, 3] },
      ],
    },
  ],
  // 数据流参数
  flow: { speed: 8, perLink: 10, color: 0x38b6ff, reverseColor: 0xdff4ff, coolantColor: 0x35e0d0 },
};

// ----------------------------------------------------------------------------
// 首页场景构建器（three 标识符由 app.js 同作用域提供，经 THREE 聚合使用）
// ----------------------------------------------------------------------------
function buildHomeScene(cfg) {
  const group = new THREE.Group();
  group.name = 'home-scene';
  const nodes = new Map();       // 可拾取节点：id -> Group(userData.id/jumpTo/info/focus)
  const breathMats = [];         // 呼吸灯材质：{ mat, base, phase }
  const RW = cfg.rack.w, RD = cfg.rack.d, RH = cfg.rack.h;

  function registerNode(g, id, extra) {
    g.userData = { id, ...extra };
    nodes.set(id, g);
    group.add(g);
  }

  /* ---------- 机房基础环境 ---------- */
  // 地面
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(cfg.hall.floorW, 0.2, cfg.hall.floorD),
    new THREE.MeshStandardMaterial({ color: 0x131e30, metalness: 0.4, roughness: 0.65 })
  );
  floor.position.y = -0.1;
  group.add(floor);
  // 防静电地板网格
  const tileGrid = new THREE.GridHelper(cfg.hall.floorW, 46, 0x14304f, 0x0e1f36);
  tileGrid.position.y = 0.01;
  tileGrid.material.transparent = true;
  tileGrid.material.opacity = 0.5;
  group.add(tileGrid);
  // 冷通道标识光带
  const aisle = new THREE.Mesh(
    new THREE.BoxGeometry(42, 0.03, 4.2),
    new THREE.MeshStandardMaterial({ color: 0x0e2a44, emissive: 0x1a6ab0, emissiveIntensity: 0.22, metalness: 0.3, roughness: 0.5 })
  );
  aisle.position.set(-3, 0.02, cfg.hall.aisleZ);
  group.add(aisle);
  // 吊顶 + 灯带
  const ceiling = new THREE.Mesh(
    new THREE.BoxGeometry(cfg.hall.floorW, 0.3, cfg.hall.floorD),
    new THREE.MeshStandardMaterial({ color: 0x070d18, metalness: 0.4, roughness: 0.7 })
  );
  ceiling.position.y = cfg.hall.ceilY;
  group.add(ceiling);
  for (const z of [-9, 3]) {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(40, 0.05, 0.5),
      new THREE.MeshStandardMaterial({ color: 0xbfe2ff, emissive: 0x9fd4ff, emissiveIntensity: 0.75 })
    );
    lamp.position.set(-3, cfg.hall.ceilY - 0.35, z);
    group.add(lamp);
  }
  // 顶部桥架（数据流走线槽）
  const bridge = new THREE.Mesh(
    new THREE.BoxGeometry(42, 0.28, 1.3),
    new THREE.MeshStandardMaterial({ color: 0x2c3644, metalness: 0.8, roughness: 0.4 })
  );
  bridge.position.set(-3, cfg.hall.bridgeY, cfg.hall.aisleZ);
  group.add(bridge);

  /* ---------- 单柜构建 ---------- */
  function buildRack(rc, zoneType) {
    const [rx, , rz] = rc.pos;
    const rack = new THREE.Group();
    rack.position.set(rx, 0, rz);

    // 柜体（X-Ray 透明化部分）
    const shell = new THREE.Group();
    shell.userData.xray = true;
    const shellMat = new THREE.MeshStandardMaterial({ color: 0x5c6a7c, metalness: 0.8, roughness: 0.38 });
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x3a5a7a, metalness: 0.3, roughness: 0.15, transparent: true, opacity: 0.28 });
    const post = new THREE.BoxGeometry(0.18, RH, 0.18);
    for (const [px, pz] of [[-RW / 2 + 0.1, -RD / 2 + 0.1], [RW / 2 - 0.1, -RD / 2 + 0.1], [-RW / 2 + 0.1, RD / 2 - 0.1], [RW / 2 - 0.1, RD / 2 - 0.1]]) {
      const p = new THREE.Mesh(post, shellMat);
      p.position.set(px, RH / 2, pz);
      shell.add(p);
    }
    const topB = new THREE.Mesh(new THREE.BoxGeometry(RW, 0.25, RD), shellMat);
    topB.position.y = RH - 0.12;
    shell.add(topB);
    const botB = new THREE.Mesh(new THREE.BoxGeometry(RW, 0.25, RD), shellMat);
    botB.position.y = 0.12;
    shell.add(botB);
    const doorF = new THREE.Mesh(new THREE.BoxGeometry(RW - 0.2, RH - 0.5, 0.07), doorMat);
    doorF.position.set(0, RH / 2, RD / 2 - 0.05);
    shell.add(doorF);
    rack.add(shell);

    if (zoneType === 'cooling') {
      // 液冷机组：柜内大箱体 + 红蓝立管
      const unit = new THREE.Group();
      unit.userData = {
        id: rc.id + '-cdu', name: rc.name + ' · CDU 液冷机组', jumpTo: 'liquid',
        focus: [rx, 4.5, rz],
        info: { cn: 'CDU 冷量分配单元', en: 'COOLANT DISTRIBUTION UNIT', tag: '液冷', desc: '液冷机组核心：泵驱冷却液经 Manifold 分送至各算力柜冷板，回液在此与机房冷冻水换热。内置冗余泵组与漏液检测，点击进入液冷模块精细拆解。', specs: [['换热量', '100kW+ 级'], ['供液', '32~40°C'], ['泵组', 'N+1 冗余']] },
      };
      const box = new THREE.Mesh(new THREE.BoxGeometry(2.4, 7.5, 4.2), new THREE.MeshStandardMaterial({ color: 0x1c2732, metalness: 0.7, roughness: 0.4 }));
      box.position.y = 4;
      unit.add(box);
      const pipeB = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 7.5, 12), new THREE.MeshStandardMaterial({ color: 0x2a6ac2, metalness: 0.8, roughness: 0.3 }));
      pipeB.position.set(-0.9, 4, 2.2);
      unit.add(pipeB);
      const pipeR = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 7.5, 12), new THREE.MeshStandardMaterial({ color: 0xc23a3a, metalness: 0.8, roughness: 0.3 }));
      pipeR.position.set(0.9, 4, 2.2);
      unit.add(pipeR);
      const tank = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.9, 3.4), new THREE.MeshStandardMaterial({ color: 0x2c3644, metalness: 0.8, roughness: 0.35 }));
      tank.position.y = 8.2;
      unit.add(tank);
      rack.add(unit);
      nodes.set(unit.userData.id, unit);
    } else {
      // 服务器层叠（呼吸灯）
      const layers = zoneType === 'network' ? 5 : 8;
      const srvGeo = new THREE.BoxGeometry(RW - 0.5, 0.72, RD - 0.6);
      const srvMat = new THREE.MeshStandardMaterial({ color: 0x303c4c, metalness: 0.65, roughness: 0.45 });
      const ledGeo = new THREE.BoxGeometry(RW - 0.9, 0.16, 0.06);
      for (let i = 0; i < layers; i++) {
        const y = 1.3 + i * 0.88;
        const srv = new THREE.Mesh(srvGeo, srvMat);
        srv.position.set(0, y, 0);
        rack.add(srv);
        const ledColor = zoneType === 'network' ? 0x38b6ff : 0x35e0a1;
        const ledMat = new THREE.MeshStandardMaterial({ color: 0x0a1420, emissive: ledColor, emissiveIntensity: 0.8 });
        const led = new THREE.Mesh(ledGeo, ledMat);
        led.position.set(0, y, RD / 2 - 0.28);
        rack.add(led);
        breathMats.push({ mat: ledMat, base: 0.8, phase: Math.random() * Math.PI * 2 });
      }
      // 柜顶 TOR 交换机（可点击跳转 switch）
      const tor = new THREE.Group();
      tor.userData = {
        id: rc.id + '-tor', name: rc.name + ' · TOR 交换机', jumpTo: 'switch',
        focus: [rx, 9, rz],
        info: { cn: 'TOR 交换机', en: 'TOP-OF-RACK SWITCH', tag: '网络', desc: '柜顶交换机：下联柜内全部服务器，双上联 Spine。点击进入交换机精细拆解视图，查看交换芯片、PHY、端口笼等内部结构。', specs: [['形态', '1U'], ['下联', '32 × 400G'], ['上联', '800G × 2']] },
      };
      const torBox = new THREE.Mesh(new THREE.BoxGeometry(RW - 0.5, 0.42, RD - 0.6), new THREE.MeshStandardMaterial({ color: 0x2c3644, metalness: 0.7, roughness: 0.4 }));
      torBox.position.y = RH - 0.55;
      tor.add(torBox);
      const torLedMat = new THREE.MeshStandardMaterial({ color: 0x0a1420, emissive: 0x38b6ff, emissiveIntensity: 0.9 });
      const torLed = new THREE.Mesh(new THREE.BoxGeometry(RW - 1.2, 0.12, 0.06), torLedMat);
      torLed.position.set(0, RH - 0.55, RD / 2 - 0.28);
      tor.add(torLed);
      breathMats.push({ mat: torLedMat, base: 0.9, phase: Math.random() * Math.PI * 2 });
      rack.add(tor);
      nodes.set(tor.userData.id, tor);
    }

    // 算力柜专属热点：服务器（跳转 server），A1 柜加 GPU 卡（跳转 gpu）
    if (zoneType === 'compute') {
      const srvNode = new THREE.Group();
      srvNode.userData = {
        id: rc.id + '-srv', name: rc.name + ' · GPU 服务器', jumpTo: 'server',
        focus: [rx, 4.5, rz],
        info: { cn: '2U GPU 服务器', en: '2U GPU SERVER', tag: '算力', desc: '柜内主力算力单元，点击进入 2U 智算服务器精细拆解视图，查看 CPU/GPU/内存/风扇墙内部结构。', specs: [['形态', '2U × 8 / 柜'], ['加速卡', '2~4 张 GPU'], ['网络', '400G RDMA']] },
      };
      const hl = new THREE.Mesh(new THREE.BoxGeometry(RW - 0.5, 1.6, RD - 0.6), new THREE.MeshStandardMaterial({ color: 0x2c3644, metalness: 0.7, roughness: 0.4, transparent: true, opacity: 0.001 }));
      hl.position.y = 4.5;
      srvNode.add(hl);
      rack.add(srvNode);
      nodes.set(srvNode.userData.id, srvNode);
    }
    if (rc.id === 'rack-a1') {
      const gpuNode = new THREE.Group();
      gpuNode.userData = {
        id: rc.id + '-gpu', name: rc.name + ' · AI GPU 加速卡', jumpTo: 'gpu',
        focus: [rx, 6, rz + 2],
        info: { cn: 'AI GPU 加速卡', en: 'AI GPU ACCELERATOR', tag: '算力核心', desc: '服务器内的算力核心板卡（展示位）。点击进入 GPU 加速卡精细拆解视图，查看 GPU 核心、HBM 显存、VRM 供电与散热结构。', specs: [['算力', 'FP16 989 TFLOPS 级'], ['显存', 'HBM3 80GB'], ['功耗', '350~700W']] },
      };
      const card = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 3.2), new THREE.MeshStandardMaterial({ color: 0x1a2f4a, metalness: 0.6, roughness: 0.4, emissive: 0x38b6ff, emissiveIntensity: 0.25 }));
      card.position.set(0, 6.5, RD / 2 + 0.8);
      gpuNode.add(card);
      rack.add(gpuNode);
      nodes.set(gpuNode.userData.id, gpuNode);
    }
    // 网络柜 N1 专属热点：高速光模块（跳转 optical）
    if (rc.id === 'rack-n1') {
      const optNode = new THREE.Group();
      optNode.userData = {
        id: rc.id + '-opt', name: rc.name + ' · 高速光模块', jumpTo: 'optical',
        focus: [rx, 5, rz + 2],
        info: { cn: 'QSFP-DD / OSFP 高速光模块', en: 'OPTICAL TRANSCEIVER', tag: '光电转换', desc: '核心交换机端口上插接的 400G/800G 光模块（展示位）。点击进入光模块精细拆解视图，查看 DSP、光引擎、透镜组与 TX/RX 链路。', specs: [['速率', '400G / 800G'], ['封装', 'QSFP-DD / OSFP'], ['调制', 'PAM4 + DSP']] },
      };
      const mod = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, 1.6), new THREE.MeshStandardMaterial({ color: 0x9aa7b4, metalness: 0.85, roughness: 0.3, emissive: 0xffcf6b, emissiveIntensity: 0.2 }));
      mod.position.set(-0.8, 5.2, RD / 2 + 0.5);
      optNode.add(mod);
      const mod2 = mod.clone();
      mod2.position.x = 0;
      optNode.add(mod2);
      const mod3 = mod.clone();
      mod3.position.x = 0.8;
      optNode.add(mod3);
      rack.add(optNode);
      nodes.set(optNode.userData.id, optNode);
    }

    // 整柜可点（jump rack）—— 放最后注册，让子节点优先命中
    rack.userData = {
      id: rc.id, name: rc.name, jumpTo: 'rack',
      focus: [rx, RH / 2, rz],
      info: { cn: rc.name, en: '42U RACK', tag: '机柜', desc: '标准 42U 智算机柜，点击进入机柜精细拆解视图，查看框架、服务器分区、PDU 供电与理线系统。', specs: [['容量', '42U · 19 英寸'], ['功耗', '20~60kW'], ['供电', 'A/B 双路 PDU']] },
    };
    nodes.set(rc.id, rack);
    group.add(rack);
  }

  for (const zone of cfg.zones) {
    for (const rc of zone.racks) buildRack(rc, zone.type);
  }

  /* ---------- 数据流链路 ---------- */
  const links = [];
  const BY = cfg.hall.bridgeY + 0.4;
  for (const zone of cfg.zones) {
    if (zone.type !== 'compute') continue;
    for (const rc of zone.racks) {
      const [x, , z] = rc.pos;
      links.push({
        points: [[x, 9.6, z], [x, BY, cfg.hall.aisleZ], [12, BY, cfg.hall.aisleZ], [12, 9.6, -9]],
        color: cfg.flow.color, reverseColor: cfg.flow.reverseColor, count: cfg.flow.perLink,
      });
    }
  }
  // 核心网络柜互联
  links.push({ points: [[12, 9.6, -9], [15, 10.4, -9], [18, 9.6, -9]], color: cfg.flow.color, reverseColor: cfg.flow.reverseColor, count: 6 });
  // 液冷管路流（青色，贴地）
  links.push({ points: [[12, 1.1, 3], [8, 1.1, 3], [6, 1.3, 3]], color: cfg.flow.coolantColor, count: 6 });
  links.push({ points: [[18, 1.1, 3], [18, 1.1, -3], [6, 1.1, -9]], color: cfg.flow.coolantColor, count: 8 });

  const flowSystem = buildFlowSystem(links);
  group.add(flowSystem.points);

  return { group, nodes, breathMats, flowSystem };
}

// ----------------------------------------------------------------------------
// 数据流粒子系统：沿折线路径匀速循环，双向模拟收发
// ----------------------------------------------------------------------------
function buildFlowSystem(links) {
  const particles = [];
  for (const link of links) {
    const pts = link.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const cum = [0];
    let len = 0;
    for (let i = 0; i < pts.length - 1; i++) { len += pts[i].distanceTo(pts[i + 1]); cum.push(len); }
    const fwd = link.count;
    const rev = Math.max(2, Math.ceil(link.count / 3));
    for (let i = 0; i < fwd; i++) particles.push({ pts, cum, len, t: i / fwd, dir: 1, color: new THREE.Color(link.color) });
    for (let i = 0; i < rev; i++) particles.push({ pts, cum, len, t: i / rev, dir: -1, color: new THREE.Color(link.reverseColor || link.color) });
  }

  const total = particles.length;
  const positions = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  particles.forEach((pt, i) => {
    colors[i * 3] = pt.color.r; colors[i * 3 + 1] = pt.color.g; colors[i * 3 + 2] = pt.color.b;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.34, vertexColors: true, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  function sample(pt, out) {
    let d = pt.t * pt.len;
    if (d < 0) d += pt.len;
    let i = 0;
    while (i < pt.cum.length - 2 && pt.cum[i + 1] < d) i++;
    const segStart = pt.cum[i];
    const segLen = pt.cum[i + 1] - segStart;
    const k = segLen === 0 ? 0 : (d - segStart) / segLen;
    out.copy(pt.pts[i]).lerp(pt.pts[i + 1], k);
  }

  const tmp = new THREE.Vector3();
  return {
    points,
    /** dt：秒；speedScale：流速倍率（流速滑杆） */
    update(dt, speedScale, baseSpeed) {
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        pt.t += (pt.dir * baseSpeed * speedScale * dt) / pt.len;
        if (pt.t > 1) pt.t -= 1;
        if (pt.t < 0) pt.t += 1;
        sample(pt, tmp);
        positions[i * 3] = tmp.x; positions[i * 3 + 1] = tmp.y; positions[i * 3 + 2] = tmp.z;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
