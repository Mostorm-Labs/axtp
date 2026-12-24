# Camera Image Settings Protocol Interaction Flow

> Status: flow design
> Scope: Camera image quality, exposure, ISO/gain, shutter, WDR, anti-flicker, and white balance settings
> Source inputs: `workspace/business/camera-image-settings.md`, `workspace/protocol/camera/camera.image.md`, `workspace/protocol/camera/camera.exposure.md`, `workspace/protocol/camera/camera.whiteBalance.md`, `workspace/legacy-migration/classification/camera.md`, `contract/generated/protocol.md`
> Protocol lifecycle: Stage 10 `plan-protocol-flow`

本文根据 camera image settings 业务需求，梳理 App / Host 加载图像参数能力、读取配置、编辑并保存 image / exposure / white balance 设置、恢复默认和接收配置变化的 AXTP 交互流程。

VM33 PRO 本次交付采用[第 12 节的逐项读写流程](#12-vm33-pro-曝光设置)。下方通用图像设置流程保留供其他场景参考。

VM33 PRO 逐项曝光方法已纳入[生成协议](../../contract/generated/protocol.md#cameragetexposuremode)。下方通用整组配置、事件、基础图像和白平衡交互为草案。

## 0. 速读结论

| 项目 | 内容 |
|---|---|
| Flow 目标 | 让 App / Host 能读取和设置基础图像参数、曝光/ISO/WDR/防频闪、白平衡/色温/RGB gain，并处理模式依赖和恢复默认。 |
| 当前协议覆盖 | partial |
| 涉及 domain.feature | `camera.image`, `camera.exposure`, `camera.whiteBalance` |
| 已有 adopted/generated | AXTP session/RPC envelope、core errors，以及第 12 节的 VM33 PRO 逐项曝光方法。 |
| 缺口 | 三个 camera 配置草案需要补能力字段、模式依赖、单位/范围、partial update、reset 和事件 payload。 |
| 是否需要新增协议草案 | no，已有 camera 草案；需要后续修订/采纳。 |
| 是否涉及 Legacy | yes |
| 是否涉及 STREAM | no |
| 下一步 | draft protocol；修订 `camera.image`、`camera.exposure`、`camera.whiteBalance` 草案后进入 adoption。 |

## 1. Story Summary

| Item | Content |
|---|---|
| User goal | 用户在图像设置页查看当前成像参数，调整画质、曝光和白平衡，并可恢复默认。 |
| Trigger | App / Host 建立 AXTP session 后进入摄像头图像设置页，或设备 profile / 本地操作导致配置变化。 |
| Success result | App 展示支持字段、当前值和模式依赖；设置成功后设备返回最终配置；外部变化通过事件或轮询同步。 |
| Primary actors | User, App / Host, Device AXTP server, image/ISP service, exposure service, white balance service |
| Product scope | 支持可调摄像头图像参数的会议摄像设备。 |

## 2. Source Observations

### 2.1 UI / Prototype

| Screen or control | Observed behavior | Protocol relevance |
|---|---|---|
| Image sliders | brightness、contrast、saturation、sharpness 等滑条。 | `camera.image` capability/config。 |
| Image style selector | 用户选择图像风格或视角。 | `camera.image` config；sight angle 归属需确认。 |
| Exposure mode selector | auto/manual/partial auto。 | `camera.exposure` mode；控制 ISO/gain/shutter/EV 可写性。 |
| ISO / gain / shutter controls | 手动曝光下可编辑。 | `camera.exposure` fields with ranges/units。 |
| WDR / anti-flicker controls | 用户启用 WDR，选择 50Hz / 60Hz / auto。 | `camera.exposure` config。 |
| White balance mode selector | auto/manual/locked。 | `camera.whiteBalance` mode。 |
| Color temperature / RGB gain controls | 手动白平衡下可编辑。 | `camera.whiteBalance` fields。 |
| Reset button | 恢复当前页或全部图像参数默认值。 | reset config candidate。 |

### 2.2 Requirement Notes

- `camera.image` 管基础图像参数，不承载曝光和白平衡的复杂模式依赖。
- `camera.exposure` 管 exposure mode、ISO/gain、shutter、EV、WDR、防频闪。
- `camera.whiteBalance` 管 white balance mode、色温、RGB gain、lock。
- 配置接口应支持 partial update，但需要确认原子性和跨 feature 更新边界。
- 自动模式下的手动字段通常不可写，App 需要基于 capability 和当前 mode 做本地禁用。
- 某些设置可能需要 camera pipeline restart，需要 result 或 event 表达 `applyState`。

### 2.3 Device / System State Observations

| State | Meaning | Protocol relevance |
|---|---|---|
| capabilities loaded | App 已知道可配置字段、范围、默认值和单位。 | query；get capabilities draft。 |
| config loaded | App 已加载当前 image/exposure/WB 配置。 | query；get config draft。 |
| editing local draft | 用户正在本地编辑但未提交。 | local-only；本地校验。 |
| applying | 设备正在应用 ISP 或 sensor 参数。 | response/event；apply state。 |
| applied | 配置已生效。 | response/event；刷新 UI。 |
| pending restart | 需要重启摄像头 pipeline 才生效。 | result/event；提示用户。 |
| unavailable | 摄像头未打开、隐私遮挡、传感器忙或模式冲突。 | error/state；禁用控件。 |

## 3. Assumptions And Non-Goals

| Type | Item | Status |
|---|---|---|
| Assumption | camera image settings 拆为 `camera.image`、`camera.exposure`、`camera.whiteBalance` 三个 feature。 | `[REVIEW-OK]` |
| Assumption | WDR 和 power-line frequency 当前归 `camera.exposure`。 | `[REVIEW-DRAFT]` |
| Assumption | VM33 Camera 大配置需要拆分字段，不全部塞进 `camera.image`。 | `[REVIEW-OK]` |
| Question | ISO/gain/shutter/EV 的单位、范围和默认值由固件 capability 暴露。 | `[REVIEW-ASK]` |
| Non-goal | 不处理 PTZ/zoom/focus/autofocus。 | `[REVIEW-OK]` |
| Non-goal | 不处理视频 stream/encoder/recording。 | `[REVIEW-OK]` |

## 4. Protocol Coverage

| Need | Coverage state | AXTP protocol | Evidence | Next action |
|---|---|---|---|---|
| 建立 AXTP session 和 RPC 调用 | generated | AXTP RPC/session | `contract/generated/protocol.md` | 可按 generated core 实现。 |
| 查询基础图像能力 | draft | `camera.getImageCapabilities` | `workspace/protocol/camera/camera.image.md` | 补字段范围、默认值、单位和 reset scope。 |
| 读取/设置基础图像配置 | draft | `camera.getImageConfig`, `camera.setImageConfig` | `workspace/protocol/camera/camera.image.md` | 补 partial update 和 changed event payload。 |
| 查询曝光能力 | draft | `camera.getExposureCapabilities` | `workspace/protocol/camera/camera.exposure.md` | 补 mode、ISO/gain、shutter、EV、WDR、anti-flicker。 |
| 读取/设置曝光配置 | draft | `camera.getExposureConfig`, `camera.setExposureConfig` | `workspace/protocol/camera/camera.exposure.md` | 补自动/手动依赖和 units。 |
| 查询白平衡能力 | draft | `camera.getWhiteBalanceCapabilities` | `workspace/protocol/camera/camera.whiteBalance.md` | 补 color temperature、RGB gain、lock。 |
| 读取/设置白平衡配置 | draft | `camera.getWhiteBalanceConfig`, `camera.setWhiteBalanceConfig` | `workspace/protocol/camera/camera.whiteBalance.md` | 补 mode 依赖和事件。 |
| 恢复默认图像设置 | draft/missing | `reset*Config` candidates | `workspace/protocol/camera/*.md` | 确认按 feature reset 还是统一 reset。 |
| 配置变化同步 | draft | `camera.imageConfigChanged`, `camera.exposureConfigChanged`, `camera.whiteBalanceConfigChanged` | appendix event candidates, protocol drafts | 确认 event payload 完整状态还是 patch。 |

## 5. End-To-End Sequence

```mermaid
sequenceDiagram
    participant User
    participant App as App / Host
    participant Device as Device AXTP Server
    participant Image as Image / ISP Service
    participant Exposure as Exposure Service
    participant WB as White Balance Service

    User->>App: Open image settings page
    App->>Device: AXTP session / RPC ready
    App->>Device: camera.getImageCapabilities / getExposureCapabilities / getWhiteBalanceCapabilities (draft)
    Device-->>App: ranges, modes, defaults, units
    App->>Device: camera.getImageConfig / getExposureConfig / getWhiteBalanceConfig (draft)
    Device-->>App: current configs
    User->>App: Edit exposure mode and ISO
    App->>App: Local validation by capability/mode
    App->>Device: camera.setExposureConfig (draft)
    Device->>Exposure: Apply sensor exposure settings
    Device-->>App: applied or pending_restart
    Device-->>App: camera.exposureConfigChanged
    User->>App: Reset white balance defaults
    App->>Device: camera.resetWhiteBalanceConfig (draft/missing)
    Device->>WB: Restore defaults
    Device-->>App: final white balance config
```

## 6. Interaction Steps

| Step | Actor | Action | Capability / precondition | Protocol call/event | Payload fields | Result / state change | Coverage | Error / fallback |
|---:|---|---|---|---|---|---|---|---|
| 1 | App | 建立连接并加载 generated registry。 | AXTP session ready。 | generated RPC/session | session fields | 可调用设备 RPC。 | generated | 连接失败则不可进入页面。 |
| 2 | App / Device | 查询 image/exposure/WB 能力。 | camera settings supported。 | get capabilities candidates | cameraId, sections | 返回字段范围、默认值、单位和模式依赖。 | draft | 某 feature 不支持则隐藏对应区域。 |
| 3 | App / Device | 查询当前配置。 | capabilities loaded。 | `camera.getImageConfig`, `camera.getExposureConfig`, `camera.getWhiteBalanceConfig` | cameraId | 返回当前配置。 | draft | 读取失败时显示未知并允许重试。 |
| 4 | User / App | 用户编辑基础图像滑条。 | field supported。 | local-only validation | brightness/contrast/saturation/sharpness | 本地 draft 更新。 | local-only | 超范围时本地阻止提交。 |
| 5 | App / Device | 保存基础图像配置。 | fields supported。 | `camera.setImageConfig` | partial image config | 返回 applied config。 | draft | 不支持字段返回 invalid argument。 |
| 6 | User / App | 用户切换曝光模式。 | exposure mode supported。 | local validation + `camera.setExposureConfig` | mode, optional ISO/gain/shutter/EV | exposure applied 或 pending restart。 | draft | 自动模式下手动字段非法时返回 mode conflict/invalid。 |
| 7 | User / App | 用户设置 WDR 或防频闪。 | field supported。 | `camera.setExposureConfig` | wdr, powerLineFrequency | exposure config changed。 | draft | 不支持 50/60Hz 时返回 not supported。 |
| 8 | User / App | 用户切换白平衡模式或色温。 | WB supported。 | `camera.setWhiteBalanceConfig` | mode, colorTemperature/RGB gains | WB applied。 | draft | 自动模式下手动字段不可写。 |
| 9 | User / App | 恢复默认配置。 | reset supported。 | reset config candidates | feature/scope | 返回最终 config，触发 changed event。 | draft/missing | 需要确认按 feature reset 还是跨 feature reset。 |
| 10 | Device / App | 上报配置变化。 | event subscribed。 | config changed events | changedFields, config, applyState, reason | App 刷新页面。 | draft | 事件丢失后调用 get 校准。 |

## 7. State Changes And Events

| State change | Trigger | Event needed | Payload | Client handling | Coverage |
|---|---|---|---|---|---|
| image config changed | set/reset/profile/local control | `camera.imageConfigChanged` | changedFields, config, reason, applyState | 更新 image 控件。 | draft |
| exposure config changed | set/reset/auto algorithm/profile | `camera.exposureConfigChanged` | changedFields, config, reason, applyState | 更新 exposure 控件和 mode 依赖。 | draft |
| white balance config changed | set/reset/auto algorithm/profile | `camera.whiteBalanceConfigChanged` | changedFields, config, reason, applyState | 更新 WB 控件。 | draft |
| pending restart | 某些 ISP/sensor 参数需要重启 pipeline | config changed event or set result | applyState=pending_restart | 提示用户重启或等待生效。 | draft/missing |

## 8. Protocol Details

### 8.1 Adopted / Generated Protocols

| Method/Event | Purpose in this flow | Source |
|---|---|---|
| AXTP RPC/session | 承载 camera image settings 查询、设置和事件。 | `contract/generated/protocol.md` |
| Core errors | unsupported、invalid argument、out of range、busy、permission denied 等错误基础。 | `contract/registry/error/error_code.yaml` |

### 8.2 Draft Or Missing Protocol Gaps

| Gap | Candidate domain.feature | Candidate method/event/schema | Routed skill | Review question |
|---|---|---|---|---|
| 基础图像字段集合不完整 | `camera.image` | image capabilities/config schema | `draft-business-protocol` | `[REVIEW-ASK]` MVP 是否包含 brightness/contrast/saturation/sharpness/hue/style/sightAngle？ |
| exposure 单位和模式依赖 | `camera.exposure` | exposure capabilities/config schema | `draft-business-protocol` | `[REVIEW-ASK]` ISO/gain/shutter/EV 的单位和合法组合是什么？ |
| WDR/anti-flicker 归属 | `camera.exposure` | wdr, powerLineFrequency fields | `draft-business-protocol` | `[REVIEW-ASK]` WDR 是否应拆到 image enhancement？ |
| white balance 手动字段 | `camera.whiteBalance` | colorTemperature, rgbGain, lock | `draft-business-protocol` | `[REVIEW-ASK]` 手动白平衡支持色温、RGB gain 还是二者都支持？ |
| reset 范围 | `camera.image` / `camera.exposure` / `camera.whiteBalance` | reset config methods | `draft-business-protocol` | `[REVIEW-ASK]` 按 feature reset 还是统一 camera image reset？ |
| VM33 Camera 配置拆分 | camera settings features | legacy field mapping | `draft-business-protocol` | `[REVIEW-ASK]` VM33 `Camera` 配置字段如何拆到 image/exposure/WB？ |

## 9. Test / Conformance Notes

| Case | Given | When | Then | Protocol evidence |
|---|---|---|---|---|
| happy path | 设备支持 image/exposure/WB | 用户加载页面 | 返回能力和当前配置 | camera settings get capabilities/config |
| image set | brightness 在合法范围内 | 用户保存 image config | 返回 applied config，事件同步 | `camera.setImageConfig`, `camera.imageConfigChanged` |
| exposure mode conflict | 当前 auto exposure | 用户提交 manual-only shutter | 返回 invalid/mode conflict，配置不部分生效 | `camera.setExposureConfig` |
| white balance manual | 设备支持手动色温 | 用户设置 color temperature | 返回 applied WB config | `camera.setWhiteBalanceConfig` |
| reset | 用户恢复默认 | 设备执行 reset | 返回默认配置并触发 changed event | reset candidate, changed events |

## 10. Acceptance Gates

- App 只把 generated core 当稳定合同，camera settings 方法继续按 draft gap 路由。
- 每个 UI 字段都能映射到 image、exposure 或 whiteBalance 之一，不能混在泛 `camera.image`。
- 自动/手动模式依赖和单位范围由 capability 明确提供。
- reset、pending restart 和事件同步都有后续协议草案 owner。

## 11. Open Questions

| Question | Impact | Owner | Status | Next action |
|---|---|---|---|---|
| 基础图像 MVP 字段集合是什么？ | product/protocol | Product/Firmware | REVIEW-ASK | 修订 `camera.image` 草案。 |
| ISO/gain/shutter/EV 的单位和范围是什么？ | firmware/protocol | Firmware | REVIEW-ASK | 修订 `camera.exposure` 草案。 |
| 白平衡手动控制采用色温还是 RGB gain？ | firmware/product | Firmware/Product | REVIEW-ASK | 修订 `camera.whiteBalance` 草案。 |
| VM33 Camera 配置如何拆分？ | legacy/protocol | Architecture | REVIEW-ASK | 补 legacy mapping。 |

## 12. VM33 PRO 曝光设置

### 12.1 速读结论

| 项目 | 内容 |
|---|---|
| 流程目标 | 用户在 App 中读取和调整 VM33 PRO 的曝光设置，按设备返回的模式与开关状态更新控件。 |
| 状态 / 总体协议覆盖 | generated / complete。六条 get 和六条 set 已生成。 |
| 涉及的业务能力 | `camera.exposure`。 |
| 复用的合同 | `AXTP-WS-JSON`、RPC 会话与请求响应、逐项曝光方法。 |
| 待确认 | 恢复默认按钮的作用范围，以及 App 的重连与未知状态处理。 |
| Legacy | 旧 VM33 数据供追溯，本次通过 AXTP 直连设备。 |
| STREAM | 本次使用 WebSocket RPC。 |
| 下一阶段 | App 与固件按生成协议实现并验证逐项读写。 |

### 12.2 来源、控件与参与方

业务规则、完整 ISO 和快门档位来自 [VM33 PRO 曝光业务需求](../business/camera-image-settings.md#vm33-pro-曝光设置)及其四张截图。旧 VM33 的曝光模式、快门档位及补偿标度仅用于追溯差异，VM33 PRO 新业务走 AXTP。[旧 VM33 证据](../legacy-migration/evidence/VM33协议文档.md) · [VM33 迁移计划](../legacy-migration/plans/vm33-protocol-migration-plan.md)

| 控件 | 截图及业务规则 | 所需交互 |
|---|---|---|
| 曝光模式下拉框 | 图一为手动，图四为自动。 | 单项读取与切换。 |
| ISO 下拉框 | 图二给出 16 档。手动模式可编辑，自动模式置灰。 | 单项读取与设置 ISO。 |
| 快门下拉框 | 图三给出 25 档曝光时间。手动模式可编辑，自动模式置灰。 | 单项读取与设置快门。 |
| 曝光补偿滑条 | 图四在人脸优先测光开启时仍可调。业务取值为 0–100 的整数。 | 单项读取与设置补偿。 |
| 曝光锁定开关 | 图四在人脸优先测光开启时置灰。取值为 0 或 1。 | 单项读取与切换锁定。 |
| 人脸优先测光开关 | 图四展示开启状态。取值为 0 或 1。 | 单项读取与切换测光。 |
| 抗频闪及恢复默认 | 图一和图四均可见。抗频闪在本次交付范围外，恢复默认按钮对这六项的影响待确认。 | 本流程仅安排六项读写。 |

用户在 App 中操作控件。App 发起单项请求、展示 get 结果并维护控件可编辑状态。设备作为 AXTP 服务端，管理默认值、切换模式后的值和保留策略，按当时的设备状态校验 set，并提供各项 get 结果。固件版本暂不作为本流程的条件。

### 12.3 状态和可编辑项

下表只约束设置操作。各项 get 独立读取，以设备响应为准。曝光模式可在自动、手动之间单独切换。

| 已读到的设备状态 | 可编辑项 | 状态变化后的回读 |
|---|---|---|
| 手动 | ISO 和快门。 | 切换模式后逐项刷新六项。 |
| 自动，两个开关均关闭 | 曝光补偿，开启任一个开关。 | 改动任一开关后逐项刷新两个开关与曝光补偿。 |
| 自动，曝光锁定开启 | 关闭曝光锁定。 | 关闭后逐项刷新两个开关与曝光补偿，再计算可编辑项。 |
| 自动，人脸优先测光开启 | 曝光补偿，关闭人脸优先测光。 | 关闭后逐项刷新两个开关与曝光补偿，再计算可编辑项。 |
| 单项读取失败 | 失败项显示 `N/A`。若模式或开关状态未知，暂缓依赖该状态的编辑（`[REVIEW-DRAFT]`）。 | 后续该项 get 成功时恢复设备值并重新计算相关控件状态。 |

### 12.4 端到端交互

```mermaid
sequenceDiagram
    participant User as 用户
    participant App
    participant Device as VM33 PRO
    User->>App: 打开曝光设置
    opt WebSocket 会话未就绪
        App->>Device: 建立 AXTP-WS-JSON 连接
        Device-->>App: Hello
        App->>Device: Identify
        Device-->>App: Identified
    end
    loop 六个配置项分别读取
        App->>Device: 当前项的 get
        Device-->>App: 当前项值或读取错误
        App->>App: 显示设备值或 N/A
    end
    User->>App: 编辑一个配置项
    App->>App: 按读到的状态和合法取值校验
    App->>Device: 当前项的 set，提交目标值
    Device-->>App: 单项操作结果
    loop 回读该项及受影响的配置项
        App->>Device: 对应项的 get
        Device-->>App: 设备值或读取错误
        App->>App: 更新回显与控件可编辑状态
    end
```

| 步骤 | 参与方 | 前置条件与操作 | 请求 / 响应要点 | 覆盖 | 失败路径 |
|---:|---|---|---|---|---|
| 1 | App、设备 | 复用已就绪的 WebSocket 会话，或建立会话至 `APP_READY`。 | 通用 Hello、Identify、Identified。 | generated | 会话不可用时无业务 RPC，读不到的项目显示 `N/A`。 |
| 2 | App、设备 | 页面打开时分别读取六项，单项失败后继续处理其余项。 | 每条 get 对应一个配置项。成功取得该项设备值。 | generated | 仅失败项显示 `N/A`。 |
| 3 | 用户、App | 按已读到的模式和开关状态编辑一项。 | 本地计算可编辑性并校验取值。 | local-only | 当前不可写或取值不合法时不提交。 |
| 4 | App、设备 | 发送一条 set，设备按处理请求时的实际状态校验。 | 请求携带该项的目标值。响应给出本次操作结果。 | generated | 越界或状态冲突时，该项写入不得生效。结果不明时以后续 get 核对。 |
| 5 | App、设备 | 按第 12.3 节回读。ISO、快门、曝光补偿的单项更新读回本项。 | 各 get 独立返回值或失败。 | generated / local-only | App 回显仅取自 get，读取失败的项目显示 `N/A`。 |
| 6 | App、设备 | 会话恢复且页面仍打开时，再次逐项读取六项（`[REVIEW-DRAFT]`）。 | 复用通用会话与相同的六条 get。 | generated / local-only | 单项失败按步骤 2 处理。 |

### 12.5 状态更新与事件

| 变化 | App 的处理 | 协议依赖 |
|---|---|---|
| 用户切换曝光模式 | 根据六项 get 更新实际值并重新计算可编辑项。 | 模式 set 和各项 get。 |
| 用户切换任一自动模式开关 | 回读两个开关和曝光补偿，根据当前值更新控件。 | 对应开关 set 和三项 get。 |
| 读取失败或写入结果不明 | 获取失败的项目显示 `N/A`。会话可用时按受影响项读回设备状态。 | 单项 get 和通用 RPC 失败语义。 |

本次交付的页面同步使用上述回读流程，曝光变化事件和周期轮询不作为前置条件。

### 12.6 协议覆盖与后续路由

| 需求 | 覆盖 | 证据与下一步 |
|---|---|---|
| WebSocket 直连、会话和 RPC 响应 | generated | 复用 `AXTP-WS-JSON` 和通用 RPC。[生成协议](../../contract/generated/protocol.md) · [核心规范](../../specs/20-core.md#transport-profile-传输配置) |
| 曝光模式、ISO、快门、曝光补偿 | generated | 各项有独立 get 和 set，快门值使用秒数的整数分母。[生成协议](../../contract/generated/protocol.md#cameragetexposuremode) |
| 曝光锁定、人脸优先测光 | generated | 各项有独立 get 和 set，设备按当前模式和实际开关状态校验写入。[生成协议](../../contract/generated/protocol.md#camerasetexposurelock) |
| 非法取值、当前状态不可写、无法取得单项值 | generated | 复用现有错误码，各方法声明适用错误。[生成协议](../../contract/generated/protocol.md#cameragetexposuremode) |
| 控件置灰和 `N/A` 回显 | local-only | App 按模式和开关的 get 结果处理。 |

App 和固件以生成协议中的方法名、schema 和错误语义为实现依据。

### 12.7 验收用例

| Given | When | Then | 验证依据 |
|---|---|---|---|
| 曝光页可访问，六项设备值可读 | App 加载该页 | 六项分别调用 get，逐项回显设备值。 | 六条 get。 |
| 六项中仅快门 get 失败 | App 加载或刷新 | 快门显示 `N/A`，其余五项显示各自读取值。 | 单项 get 失败及 App 回显。 |
| 设备支持两种曝光模式 | 切换到手动，再切回自动 | 每次切换仅发送模式 set，六项逐项回读，可编辑项随设备状态更新。 | 模式 set 和六条 get。 |
| 设备处于手动模式 | 分别提交合法 ISO 和快门，再尝试写曝光补偿或任一开关 | 两个有效 set 逐项生效。三个自动专用项的写入均不得生效。 | 五项单独写入，get 读回。 |
| 设备处于手动模式 | 提交档位表以外的 ISO 或快门 | 设备拒绝写入。 | ISO 和快门取值校验。 |
| 设备处于自动模式，两个开关均关闭 | 分别设置曝光补偿 0、100、越界值和小数，并尝试设置 ISO 或快门 | 0 和 100 可写，其余列出的写入被拒绝。 | 曝光补偿边界及设备状态校验。 |
| 自动模式，两个开关均关闭 | 开启曝光锁定，尝试写补偿或人脸优先测光，然后关闭锁定 | 锁定开启时两项均不可写，关闭后按读回状态恢复可编辑项。 | 曝光锁定 set，三个相关 get。 |
| 自动模式，两个开关均关闭 | 开启人脸优先测光，再分别尝试写补偿和曝光锁定 | 补偿可写，锁定写入被拒绝。两个开关各自拒绝 0 和 1 以外的值。 | 两个开关和补偿的单项 set/get。 |
| 设备状态在 App 读取后改变 | App 提交旧状态下可用、设备当前状态下不可写的操作 | 设备按当前状态拒绝写入。App 按回读结果更新。 | 设备状态校验与单项读回。 |

### 12.8 待确认事项

| 事项 | 影响 | 负责人 | 状态 | 下一步 |
|---|---|---|---|---|
| 截图中的「恢复图像默认设置」是否也重置这六项？ | 现有按钮的影响范围。 | 产品、固件 | `[REVIEW-ASK]` | 按业务需求单独确认，先推进六项读写。 |
| 依赖状态读取失败时暂缓编辑，以及重连后页面自动回读。 | App 控件状态和刷新时机。 | App、产品 | `[REVIEW-DRAFT]` | 按本流程方案评审。 |
