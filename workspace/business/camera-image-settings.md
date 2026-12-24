# Camera Image Settings 需求

## 背景

摄像设备需要提供图像质量和成像链路参数配置，用于适配会议室光照、肤色还原、抗频闪、逆光、不同传感器和不同产品默认风格。用户希望在 App 或上位机中调整 ISO、曝光、白平衡、亮度、对比度、饱和度、锐度、WDR、防频闪等配置，并能恢复默认、监听变化和处理不支持项。

本需求用于整理成像参数类业务，不直接定义协议 schema。后续 flow 会把基础图像参数、曝光参数和白平衡参数分别映射到 `camera.image`、`camera.exposure`、`camera.whiteBalance`。

## 用户目标

用户、App 或上位机希望完成以下目标：

- 查询摄像头支持哪些图像参数、每个参数的范围、默认值、单位和是否自动控制。
- 获取当前图像配置。
- 设置亮度、对比度、饱和度、锐度、色调、图像风格或视角类基础参数。
- 设置曝光模式、ISO / gain、shutter、EV、WDR、防频闪或 power-line frequency。
- 设置白平衡模式、色温、RGB gain 或手动白平衡参数。
- 一键恢复默认图像配置。
- 设备因场景、profile、恢复默认或本地操作改变配置时，App 能刷新状态。

## 范围

本需求包含：

- `camera.image`：亮度、对比度、饱和度、锐度、色调、图像风格、视角等基础图像参数。
- `camera.exposure`：auto/manual exposure、ISO/gain、shutter、EV、WDR、防频闪、power-line frequency。
- `camera.whiteBalance`：auto/manual white balance、色温、RGB gain、白平衡锁定。
- 获取能力、获取配置、设置配置、恢复默认和配置变化同步。
- legacy Camera 配置中的字段拆分线索。

## 非目标

本需求不包含：

- PTZ、zoom、focus 或 autofocus。
- framing、gallery、speaker tracking 或区域追踪。
- 视频编码、码率、分辨率、帧率和 STREAM 数据。
- 传感器校准、工厂调试和产测。
- ISP 内部算法实现或厂商私有调参文件传输。

## 场景

- 用户打开图像设置页，App 查询支持的 image / exposure / white balance 参数和当前值。
- 用户调整亮度、对比度、饱和度、锐度，App 做本地范围校验后提交。
- 用户从自动曝光切换到手动曝光，并设置 ISO / gain、shutter 或 EV。
- 用户开启或关闭 WDR，改善逆光场景。
- 用户设置防频闪为 50Hz、60Hz 或 auto。
- 用户从自动白平衡切换到手动白平衡，并设置色温或 RGB gain。
- 用户恢复默认图像参数，设备返回最终生效配置。
- 固件 profile、场景模式或其他客户端改变图像配置，App 收到变化事件后刷新页面。
- 某些参数只在特定模式下可写，例如手动曝光下才允许写 shutter，手动白平衡下才允许写色温。

## 约束

- 图像参数应按 capability 暴露范围、默认值、单位和模式依赖，不应写死统一范围。
- 设置操作应支持部分更新，但需要说明设备是否原子应用。
- 自动模式和手动字段存在依赖关系，非法组合应返回明确错误。
- 某些图像参数可能需要重启摄像头 pipeline 才生效，flow 中需区分 immediate / pending restart。
- [REVIEW-ASK] ISO、gain、shutter、EV 的单位和枚举需要由传感器/固件确认。
- [REVIEW-ASK] VM33 Camera 配置中的 WhiteBalance / Exposure 字段需要拆到对应能力，不能全部保留在 `camera.image`。

## 旧协议线索

- `CommonSetImageStyle` / `CommonGetImageStyle` 候选映射到 `camera.setImageConfig` / `camera.getImageConfig`。
- `CommonSetSightAngle` / `CommonGetSightAngle` 候选映射到 `camera.image`，但需确认视角是否应归 lens / framing。
- `CommonSetPowerLineFreq` / `CommonGetPowerLineFreq` 候选映射到 `camera.exposure`。
- `CommonSetWdrState` / `CommonGetWdrState` 候选映射到 `camera.exposure`。
- VM33 Camera 配置中出现 `WhiteBalance.Mode`、`WhiteBalance.Temperature`、`Exposure.Mode`、`Exposure.ExposureValue` 等字段，需要拆到 `camera.whiteBalance` 和 `camera.exposure`。
- 旧分类中 `Config.MultiGet:Camera` / `Config.MultiGet:camera` 暂归 `camera.image`，但已经标记需要继续拆分。

## 开放问题

- [REVIEW-ASK] 基础图像参数的 MVP 字段集合是什么：brightness、contrast、saturation、sharpness、hue、style、sightAngle 是否都需要？
- [REVIEW-ASK] ISO 与 gain 是否使用同一字段，还是分别建模？
- [REVIEW-ASK] shutter 单位使用微秒、分母式曝光时间，还是设备枚举？
- [REVIEW-ASK] 白平衡手动模式使用 color temperature，RGB gain，还是二者都支持？
- [REVIEW-ASK] WDR 属于曝光能力还是 image enhancement 子能力？当前建议归 `camera.exposure`。

## VM33 PRO 曝光设置

**状态**：Stage 00 已确认曝光设置的交付范围与读写行为。

### 目标与范围

VM33 PRO 用户可在 App 的图像设置中查看和切换自动、手动两种曝光模式，调整当前状态下可设置的参数。曝光模式、ISO、快门、曝光补偿、曝光锁定和人脸优先测光各有一条独立的 set 和一条独立的 get。App 通过 WebSocket 与设备逐项读写。

来源为本次需求说明及四张截图。图一和图四展示手动与自动模式的控件状态，图二和图三提供 ISO 与快门的档位。图四展示了人脸优先测光开启、曝光锁定不可编辑、曝光补偿可编辑的状态。两图均显示“恢复图像默认设置”按钮，其是否影响这六项配置待确认。配置实际值由设备提供。

本次范围限定为 VM33 PRO 的六项曝光设置。抗频闪、白平衡、基础画质、WDR、ISP 算法实现、其他机型及旧 VM33 兼容改动均在本次交付范围之外。固件版本暂不作为本阶段的评审条件。

### 可设置条件

曝光模式可在自动和手动之间切换。下表描述各状态下的写入权限。

| 当前状态 | ISO | 快门 | 曝光补偿 | 曝光锁定 | 人脸优先测光 |
|---|---|---|---|---|---|
| 手动 | 可设置 | 可设置 | 不可设置 | 不可设置 | 不可设置 |
| 自动，两个开关均关闭 | 不可设置 | 不可设置 | 可设置 | 可开启 | 可开启 |
| 自动，曝光锁定开启 | 不可设置 | 不可设置 | 不可设置 | 可关闭 | 不可设置 |
| 自动，人脸优先测光开启 | 不可设置 | 不可设置 | 可设置 | 不可设置 | 可关闭 |

### 参数取值

| 参数 | VM33 PRO 业务取值 |
|---|---|
| 曝光模式 | 自动曝光、手动曝光 |
| ISO（图二，16 档） | 100、125、160、200、250、320、400、500、640、800、1000、1250、1600、2000、2500、3200 |
| 快门（图三，25 档，单位为秒） | 1/30、1/40、1/50、1/60、1/80、1/100、1/120、1/160、1/200、1/240、1/320、1/400、1/500、1/640、1/800、1/1000、1/1250、1/1600、1/2000、1/2500、1/3200、1/4000、1/5000、1/6400、1/8000 |
| 曝光补偿 | 0 至 100 的整数，包含 0 和 100 |
| 曝光锁定、人脸优先测光 | 各为 0（关闭）或 1（开启） |

### 场景、职责与验收

- **读取与回显**。App 逐项通过 get 读取设备值。每项读取成功时显示设备返回值，读取失败时该项显示 `N/A`。设置后的回显也以设备读取结果为准，App 根据读到的模式和开关状态更新可编辑项。
- **手动曝光**。App 只开放 ISO 和快门参数供编辑，选项与表中档位一致。设备接受合法档位，拦截其他档位及手动模式下的曝光补偿、曝光锁定和人脸优先测光写入。
- **自动曝光**。App 停用 ISO 和快门编辑。两个开关均关闭时可调整曝光补偿，也可开启任一个开关。曝光补偿须接受边界值 0 和 100，拒绝小数与越界值。两个开关须接受 0 和 1，拒绝其他值。
- **自动模式联动**。开启曝光锁定后，App 停用曝光补偿和人脸优先测光编辑。开启人脸优先测光后，App 保持曝光补偿可编辑，停用曝光锁定编辑。当前开启的开关可关闭，两个开关都关闭后恢复相应控件的可编辑状态。
- **独立设置与校验**。每次 set 只针对一项配置。设备按实际状态校验写入，越界或当前不可写的参数不得生效。

App 负责读取和展示设备值并限制编辑。VM33 PRO 固件负责管理每项配置的实际值，包括默认值、切换模式时的值和保留策略，以及按当前状态处理写入和提供读取结果。已知交互参与方为用户、App 和设备，当前未提出云端参与、时延指标或发布期限。

### 相关证据与 AXTP 影响

- 旧 VM33 `VideoIn.Exposure` 有模式、ISO、快门和补偿线索。旧快门使用分母且档位与本次截图有差异，旧补偿标度也与本次 0–100 不同。VM33 PRO 的业务取值采用本次需求和截图。[旧 VM33 协议文档](../legacy-migration/evidence/VM33协议文档.md)
- VM33 PRO 的六项独立读写已由图像设置流程承接，并纳入 `camera.exposure` 的生成协议。[图像设置流程](../flows/camera-image-settings.md#12-vm33-pro-曝光设置) · [生成协议](../../contract/generated/protocol.md#cameragetexposuremode)

### 开放问题

| 待确认问题 | 负责人 | 影响与下一步 |
|---|---|---|
| [REVIEW-ASK] 截图中的“恢复图像默认设置”按钮是否也重置这六项曝光配置？ | 产品、固件 | 确认现有按钮与本次曝光设置的联动范围。 |

## 下一步

- 交互和协议覆盖由 `workspace/flows/camera-image-settings.md` 承接。
- VM33 PRO 的 App 与固件可绑定包含曝光方法的 spec tag 或精确 commit，对照生成协议实现 WebSocket 逐项读写。
- Flow 识别出的协议缺口再进入 `camera.image`、`camera.exposure`、`camera.whiteBalance` 或相关 protocol 草案。
