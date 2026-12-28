# 自建 GLB 的节点与挂载点

## 建模约定

使用 Blender Empty 定义转轴、出纸口和插孔中心。机身与运动部件分开，动件的原点放在真实转轴上。导出前应用缩放，保持父子关系并保留名称。下面的方向和坐标均指 glTF 导入 Three.js 后的局部坐标。桌面为 XZ 平面，Y 向上，机器正面沿 +Z，正对机器时左为 −X。若在 Blender 按米建模，导入后放入缩放为 10 的外层容器，将米换成场景分米。相应的局部位移也要按比例换算。

建议先只替换静态外壳。沿用程序生成的胶片、计数器、表盘、贴图和拟音，确认挂点后再分批换动件。以下名称与工程对应。

| 节点 | 建议原点及父节点 | 绑定 |
| --- | --- | --- |
| `CAM_Root` | 相机底面中心。场景 X = −1.65，Z = 0.05，绕 Y 转 +0.24 rad | 用 `ground(root)` 对齐桌面 |
| `CAM_Body`、`CAM_Finder` | 固定机身与取景窗 | 机身拾取动作 `camera` |
| `CAM_Lens` → `CAM_LensBarrel` → `CAM_LensFocus` | 固定圈光轴 (0, 1.061, 0.319)。子节点与父级同轴 | 关机中段和前段局部 Z 分别为 0 和 −0.098。开机后 24 / 50 / 103 mm 中段分别为 0.053 / 0.155 / 0.252，前段为 −0.039 / 0.052 / 0.161。刻度和镜片随前段平移旋转 |
| `CAM_Power` → `CAM_PowerSlider`、`CAM_PowerLED` | 右肩开关 (0.576, 1.89, −0.036)，绕 X 旋转 −90° | 动作 `power`，拨钮沿局部 X 滑动，LED 独立发光 |
| `CAM_LensRing` → `CAM_LensScale` | 跟随 `CAM_LensFocus` 前组，刻度面单独 UV | 环带绑定 `lens`，保留透明中心的拾取通道和动态刻字 |
| `CAM_Eyepiece` → `CAM_Finder` | 取景窗中心 (−0.626, 1.68, 0.378)，光轴沿局部 +Z | 父组绑定 `finder`，与背面目镜同轴 |
| `CAM_RearShell`、`CAM_RearEyecup` → `CAM_RearEyepiece` | 背面玻璃中心在相机根节点局部坐标 (−0.626, 1.68, −0.754) | 眼位沿机身 −Z 退 0.74，沿 +Z 取景。目镜组绑定 `finder`，运镜基于根节点 `localToWorld` |
| `CAM_Shutter` → `CAM_ShutterCap` | 护圈中心和活动键帽中心，静止时记录初始 Z | 父级动作 `shutter`，键帽沿局部 −Z 下压约 0.039 |
| `CAM_Exposure` | 黑白拨轮中心，局部 +Z 为轴线 | 动作 `ev`，仅旋转拨轮，固定刻度保持不动 |
| `CAM_Flash` | 菲涅尔灯面中心 | 独立自发光材质，保留场景 PointLight 脉冲 |
| `CAM_FilmChamber`、`CAM_GuideL`、`CAM_GuideR` | 固定在机身下方，导轨平行于局部 +Z | 中间留出片盒和滚轴空间 |
| `CAM_FilmHinge` → `CAM_FilmDoor` → `CAM_FilmSlot` | 铰链位于 (0, 0.068, 0.916)，绕 +X 转约 69° | 动作 `reload`。把 `CAM_RollerTop` 与 `CAM_RollerBottom` 挂在槽口内，滚轴平行 X |
| `CAM_FilmLatch` → `CAM_LatchSlider`、独立的 `CAM_Counter` | 左卡扣与右计数窗固定在相机两侧 | 卡扣动作 `reload`，小窗使用独立两位动态纹理 |
| `CAM_EmptyPack`、`CAM_FreshPack` | 片盒中心就位坐标 (0, 0.209, 0.266) | 动作 `pull`、`insert`。留出沿 +Z 方向到 1.66 的直线行程 |
| `CAM_DarkSlide` | 先挂在新盒上，局部位置 (0, 0.030, 0.022) | 出卡时改挂在 `CAM_Root` 保持世界位置，动作 `slide` |
| `CAM_PrintExit` | 相机根节点下的 Empty。局部坐标 (0, 0.239, 0.98) | +Z 指向出纸方向，X 与缝平行。使用 `localToWorld` 沿槽口送纸 |
| `DECK_Root` → `DECK_Frame` | 底座中心和壳体中心。场景 X = 1.70，Z = −0.10，绕 Y 转 −0.22 rad | 壳体沿局部 X 后倾 10°，根节点保留桌面找平 |
| `DECK_Well` | 机身内部固定磁头和两侧导带轮 | 保持固定，不跟随舱门旋转 |
| `DECK_Hinge` → `DECK_Door`、`DECK_Cassette` | 底部横轴位于 Frame 局部 (−0.32, −0.487, 0.298) | 沿 +X 打开约 45°。舱门和磁带共同旋转，磁带额外沿局部 Y 方向弹起。二者动作 `tape` |
| `TAPE_Reel_L`、`TAPE_Reel_R` | 各自齿轮轴心，父节点为 `DECK_Cassette` | 沿局部 Z 旋转，不改变轮毂尺寸 |
| `TAPE_Winding_L`、`TAPE_Winding_R` | 分别与齿轮同心 | 只缩放 XY，保留轴向厚度 |
| `TAPE_Label` | 磁带正面独立 UV 区 | 换带与本地导入时重绘 CanvasTexture |
| `DECK_Keys` → `KEY_PLAY`、`KEY_PAUSE`、`KEY_REW`、`KEY_FF`、`KEY_STOP`、`KEY_EJECT` | 每枚键帽独立为子节点，轴向遵循倾斜键床 | 动作名为去掉前缀的小写名称，沿键床局部 −Y 压入 |
| `DECK_Volume` → `DECK_Knob` | 圆盘中心，指示线与旋钮共用父节点 | 动作 `volume`，沿局部 Z 旋转 |
| `DECK_VU` → `DECK_Needle` | 表盘下方指针轴心 | 沿局部 Z 摆动，沿用 RMS 和弹簧 |
| `DECK_LED`、`DECK_Counter`、`DECK_Phones` | 电源灯、三位计数窗、侧面耳机孔中心 | 分别挂载自发光、动态纹理和耳机插头 |

## 接入步骤

1. 将自建模型放入项目本地，用 Three.js 的 GLTFLoader 加载。通过 `getObjectByName` 获取上表节点，启动前检查关键节点是否存在。
2. 在 `src/camera.js`、`src/film-bay.js`、`src/deck.js` 中把几何构建部分换成导入节点，保持现有返回对象的字段和 `update`、`fire`、`press` 接口。保留 `src/parts.js` 的 `interactive`，给活动部件或其父节点设置拾取动作。射线检测会逐级向父节点查找动作。
3. 使用独立材质引用处理 LED、灯面与表盘，避免同一材质的自发光强度同时影响外壳。程序化标签需要正面 UV。计数窗和针轴前后应保留间隙。
4. 全部子节点安装后在世界坐标中执行 `ground(root)`，再次验证最低点、开舱极限、按键下压和六张相纸的间隙。腕绳和耳机线位于 `src/finishing.js`，调整机身尺寸时同步移动端点与接触阴影。
5. 如果后续仍需单文件离线分发，将自建 GLB 的字节也嵌入打包结果并交给 `GLTFLoader.parseAsync`，避免文件模式下跨文件请求。当前单文件构建器只需合并现有 JavaScript 和 CSS。
