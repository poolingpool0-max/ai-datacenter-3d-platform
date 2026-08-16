#!/bin/zsh
# ============================================================================
# 构建脚本：把 src/ 业务源码与 vendor/ 三方库拼接为单文件 platform.html
# 单文件内嵌全部 JS/CSS，双击即可在浏览器运行（file:// 协议可用）
# 用法：./build.sh
# ============================================================================
set -e
cd "$(dirname "$0")"

OUT="platform.html"
SRC="src"
VENDOR="vendor"

{
  # 1. HTML 头 + 全部 CSS + body 骨架 + <script type="module"> 开场
  cat "$SRC/head.html"

  # 2. three.module.js 全文（自包含，无 import）
  cat "$VENDOR/three.module.js"

  # 3. OrbitControls + RoomEnvironment（删除 import 块；包进块级作用域避免与
  #    three 顶层私有变量冲突，改由 globalThis 导出供业务代码使用）
  echo "{"
  sed -e "/^import {\$/,/^} from 'three';\$/d" \
      -e "s/^export { OrbitControls };\$/globalThis.OrbitControls = OrbitControls;/" \
      "$VENDOR/OrbitControls.js"
  echo "}"
  echo "{"
  sed -e "/^import {\$/,/^} from 'three';\$/d" \
      -e "s/^export { RoomEnvironment };\$/globalThis.RoomEnvironment = RoomEnvironment;/" \
      "$VENDOR/RoomEnvironment.js"
  echo "}"

  # 4. 设备配置数据 + 首页集群场景（顺序无关，由 app.js 统一注册）
  cat "$SRC/dev-home.js"
  cat "$SRC/dev-optical.js"
  cat "$SRC/dev-gpu.js"
  cat "$SRC/dev-server.js"
  cat "$SRC/dev-switch.js"
  cat "$SRC/dev-rack.js"
  cat "$SRC/dev-liquid.js"

  # 4.5 方案编辑器（独立模块：设备库/拖放/连线/序列化/分享）
  cat "$SRC/dev-editor.js"

  # 5. 通用引擎（建模器 / 爆炸 / X-Ray / 拾取 / 树联动 / 设备切换）
  cat "$SRC/app.js"

  # 6. 收尾
  printf '</script>\n</body>\n</html>\n'
} > "$OUT"

echo "built: $OUT ($(du -h "$OUT" | cut -f1))"
