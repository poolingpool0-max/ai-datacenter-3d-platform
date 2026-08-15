# 智算中心 · 全设备 3D 交互可视化平台

纯前端 Three.js 实现的智算中心硬件 3D 可视化演示平台：**首页全域机房集群总览** + **六大核心设备精细化拆解** 双模式，统一交互、统一 UI、统一动画。

单文件交付、零后端依赖、零环境要求——`platform.html` 双击即可在浏览器运行完整演示。

## 功能特性

### 首页模式：智算中心全域集群场景

- 标准化机房场景：防静电地板、吊顶灯带、冷通道标识、顶部走线桥架
- 12 台 42U 机柜阵列：算力区（8 柜）/ 网络区（2 柜）/ 液冷散热区（2 柜）
- 动态数据流：光纤链路流动粒子（蓝色业务流 / 白色回传流 / 青色冷却液），流速可调
- 设备呼吸灯：3 秒周期明暗渐变（绿=正常，预留红/蓝告警接口）
- 镜头漫游：默认自动环绕巡览，手动操作暂停，静置 5 秒自动恢复
- hover 高亮 + 点击跳转：点击机柜 / TOR 交换机 / GPU 卡 / 光模块 / 液冷机组，直接进入对应设备拆解视图

### 设备模式：六类设备精细拆解

| 设备 | 可拆分部件数 | 特色内容 |
|---|---|---|
| QSFP-DD / OSFP 高速光模块 | 12 | TX/RX 信号链路图 |
| AI GPU 加速卡 | 11 | 张量计算 / HBM / NVLink 要点 |
| 2U 标准智算服务器 | 11 | 异构架构 / 散热风道 |
| 数据中心高速交换机 | 9 | 交换芯片 / ECMP / 无损网络 |
| 42U 标准智算机柜 | 10 | 部署拓扑 / 供电分区 |
| 机柜液冷散热模块 | 8 | 蛇形流道 X-Ray 透视 |

每台设备均支持：

- **X-RAY 透视**：外壳半透明，内部结构可视（透视下点击自动穿透外壳）
- **EXPLODE 爆炸展开**：全部零件沿轴向平滑分离，再按一次复位
- **AUTO ROTATE 自动旋转** / RESET 一键复位
- **零件点击**：高亮发光 + 左侧组件树定位 + 右侧科普文档联动 + 镜头聚焦
- 鼠标拖拽旋转 / 滚轮缩放 / hover 部件名提示

## 快速开始

### 方式一：直接打开（推荐）

双击 `platform.html`，浏览器直接运行（文件已内嵌全部 JS/CSS，无任何外部请求）。

### 方式二：本地服务器

```bash
python3 -m http.server 8931
# 访问 http://127.0.0.1:8931/platform.html
```

## 目录结构

```
├── platform.html        # ★ 最终产物：单文件（约 1.4MB），双击即用
├── build.sh             # 构建脚本：src/ + vendor/ → platform.html
├── src/                 # 配置化源码（修改后 ./build.sh 重新打包）
│   ├── head.html        #   全部 CSS + 三栏布局骨架
│   ├── dev-home.js      #   首页集群场景配置（机房布局/数据流/文案）
│   ├── dev-optical.js   #   光模块
│   ├── dev-gpu.js       #   GPU 加速卡
│   ├── dev-server.js    #   2U 服务器
│   ├── dev-switch.js    #   交换机
│   ├── dev-rack.js      #   42U 机柜
│   ├── dev-liquid.js    #   液冷模块
│   └── app.js           #   通用引擎（建模/爆炸/X-Ray/拾取/场景切换）
├── vendor/              # 本地化的 three.js r160 / OrbitControls / RoomEnvironment
└── index.html + js/ css/ # 早期单设备光模块演示（保留对照）
```

## 二次开发

### 修改文案 / 部件 / 布局

所有设备结构、科普文案、爆炸向量、相机机位、首页机房布局全部为 JSON 配置，直接编辑 `src/dev-*.js` 后重新构建：

```bash
./build.sh   # 输出新的 platform.html
```

### 新增一台设备

1. 新建 `src/dev-xxx.js`，按既有 schema 编写部件配置
2. `build.sh` 中添加一行 `cat "$SRC/dev-xxx.js"`
3. `app.js` 的 `DEVICES` 数组注册
4. `./build.sh`

### 接入真实 GLB 模型

当前模型为配置驱动的程序化建模（等效拆分命名零件）。生产环境经 HTTP 部署后，可在 `app.js` 的 `loadDevice()` 预留分支用 `GLTFLoader` 加载 `.glb`，按节点名匹配部件配置写入 `userData` 即可——交互层（爆炸/透视/拾取/文案）无需改动。

### 扩展接口（已预留）

```js
HW3D.setLiveData(deviceId, dataMap)   // 实时温度/功耗/流量数据对接
HW3D.setAlarm(deviceId, partId, lv)   // 设备告警灯光
HW3D.showTopology(nodeIds)            // 机柜拓扑连线
HW3D.playScheduling(job)              // AI 算力调度动态演示
HW3D.enterWalkthrough()               // 机房第一视角漫游
```

## 技术栈

- Three.js r160（WebGL，已本地化内嵌）
- 原生 HTML / CSS / ES Module，无框架、无构建依赖
- IBL 环境光照（RoomEnvironment + PMREM）、ACES 色调映射、Additive Blending 粒子流
