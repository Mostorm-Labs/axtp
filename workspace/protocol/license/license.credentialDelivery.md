---
status: generated
contract: true
generated: true
domain: license
feature: license.credentialDelivery
registry: contract/registry/domains/license/domain.yaml
lastReviewed: 2026-11-29
---

# license.credentialDelivery

> Adoption note (2026-11-18): 已采纳写入 `contract/registry/domains/license/domain.yaml`（domain `0x19`）并于同日完成 Stage 50 生成刷新——IR 与 generated/mcp 产物已含本域全部事实（本草案 `status: generated`）。后续语义变更 MUST 走 `amend-adopted-protocol`。

**Registry item 分配**（本 feature 部分）：

| Registry item | New assignment | Binding |
|---|---|---|
| method `license.reportReceipt` | id `0x1902`, bitOffset `1`, since `1.0.0` | `contract/registry/domains/license/domain.yaml` |
| method `license.deliverCredential` | id `0x1904`, bitOffset `3`, since `1.0.0` | 同上 |
| capability `license.credentialDelivery` | id `0x1902` | 同上 |
| schema `DeliverCredentialParams` | fieldIds `0x01`–`0x03`（`0x02` 已移除且不复用） | 同上 |
| schema `DeliverCredentialResult` | fieldIds `0x01`–`0x02` | 同上 |
| schema `ReportReceiptParams` | fieldIds `0x01`–`0x05` | 同上 |
| schema `ReportReceiptResult` | fieldId `0x01` | 同上 |
| schema `LicenseCredentialDeliveryCapabilities` | fieldIds `0x01`–`0x03` | 同上 |
| vendor error `LICENSE_CREDENTIAL_STALE` | id `0x7003`（domain: vendor；2026-12-15 起描述重写——移除对账返回分支，仅承载下发拒绝与相关回执） | `contract/registry/error/error_code.yaml` |

## 0. 速读结论

| 项目 | 内容 |
|---|---|
| 这个能力做什么 | 平台向设备串行下发签名授权凭证（云→设备；每次下发前先经 `license.resolveCredential` 探测），设备回报安装/导出/拒绝回执（设备→云），回执经采信条件推进台账收敛（`EXPORTED`、重复回执与非当前最新未确认凭证的 `REJECTED` 不采信）。 |
| 当前状态 | generated（已写入 registry 并刷新到 generated 产物；2026-12-15 套餐自助修订已采纳落地） |
| 是否可直接实现 | 是。正式实现合同以 `contract/protocol/axtp.protocol.yaml` / `contract/generated/**` 为准。 |
| 主要交互 | RPC（云→设备下发 + 设备→云回执；零自定义事件） |
| 是否使用 STREAM | 否 |
| Registry readiness | ready（registry + generated 均已刷新，validate/test 全绿；2026-11-27 amend（移除 policyVersion）、2026-11-29 amend（reportReceipt errors 声明、交付失败归类、同版本幂等重装）已重新生成；2026-12-15 amend（回执过滤、下发前探测、errors 加 BUSY 移除 0x7004、0x7003 描述重写）已随套餐自助修订采纳重新生成） |
| Conformance | needed |
| 主要未决问题 | 无。 |

## 1. 功能说明

平台签发的授权凭证（CBOR V1 签名工件，axlic 冻结格式）经 `license.deliverCredential` 由云推送到设备；**云在每次下发前先经 `license.resolveCredential` 探测设备持有版本**（现网部署前提：在网设备须可应答探测），探测继续时才发起本次下发；设备侧验证方验签、身份匹配、原子安装后，经 `license.reportReceipt` 回报结果。回执只在关联正确且类型/状态可采信时被采信（`EXPORTED`、重复回执和非当前最新未确认凭证的 `REJECTED` 返回 `accepted: false`）；S2D 调用响应的 ACK 与回执走同一采信逻辑，重复到达幂等。2026-12-15 起本 feature 的上行方法（`reportReceipt`）声明限频 `BUSY`，并移除已废弃 `0x7004` 的错误声明（历史兼容见 §8）。

2026-12-15 修订素材来源：同期确认的套餐自助设计（`license.planService` 草案）；旧设备把下发业务拒绝码当 RPC 失败上报的行为由云容错，不声明为规范路径（见 §3.1.6）。

公共 RPC envelope、错误约定与 schema 展开遵循 [Protocol Draft Conventions](../draft-conventions.md)。业务场景与协议覆盖分析见 [license-entitlement-lifecycle flow](../../flows/license-entitlement-lifecycle.md)；接口素材来源：上游业务规格（设备权益授权系统，平台侧特性规格）的设备通道方法契约。凭证字节格式合同权威在设备侧验证方冻结合同（axlic 冻结面），本草案只约束通道传输形态，不定义 CBOR 内部结构。

> 方向术语：本文以「云→设备 / 设备→云」描述调用方向。cloud-reverse 通道中设备为逻辑服务端（`contract/protocol/axtp.protocol.yaml:164-169`）——`deliverCredential` 为逻辑客户端（云）的正向调用、`reportReceipt` 为设备发起的反向 Request；SDK 实装角色模型存在待裁决矛盾（flow OQ-1），方向建模见 §11。

## 2. 能力边界

| 类型 | 内容 |
|---|---|
| 包含 | 凭证下发（串行、通道侧元数据捎带）、设备拒绝语义（防回滚）、安装/导出/拒绝回执上报、回执采信结果返回。 |
| 不包含 | 注册（归 `license.registration`）；对账拉取与版本探测（归 `license.reconciliation`）；凭证签发/吊销/清权判定（平台内部）；设备侧验签/安装/权益判定行为本身（设备内部，axlic 冻结合同）。 |
| 数据面 | 所有操作均通过 RPC method 完成；本 feature 不定义 STREAM。凭证字节为大载荷 RPC result 字段，不经 STREAM 传输。 |

## 3. 方法 Methods

### 3.0 方法速览

| Method | 调用类型 | 用途 | Params Schema | Result Schema | 是否触发事件 | 状态 |
|---|---|---|---|---|---|---|
| `license.deliverCredential` | command | 凭证下发（推通道、串行） | `DeliverCredentialParams` | `DeliverCredentialResult` | 否 | draft |
| `license.reportReceipt` | command | 安装/导出/拒绝回执上报 | `ReportReceiptParams` | `ReportReceiptResult` | 否 | draft |

### 3.1 `license.deliverCredential`

**用途**：平台（逻辑客户端）向设备推送一张签名凭证工件；设备侧验签、身份匹配、原子安装成功后返回 accepted。

| 项 | 内容 |
|---|---|
| 调用类型 | command |
| Params Schema | `DeliverCredentialParams` |
| Result Schema | `DeliverCredentialResult` |
| 是否触发事件 | 否（零自定义事件，见 §4） |
| 幂等性 / 异步性 | 平台侧串行约束（同设备同时刻至多一张在途凭证）；**每次下发前云先经 `license.resolveCredential` 探测**（探测继续才下发，见 3.1.6 规则）；超时/断连 = 平台记为失败、不立刻重发（由上线、对账、巡检补发）；平台侧**双键回退寻址**（优先已注册 deviceId，未命中经 identity 映射回退 identity_value——首注册同连接窗口；设备侧对寻址无感知） |
| 常见错误 | 设备拒绝以 `accepted=false` + `errorCode` 表达（`LICENSE_CREDENTIAL_STALE`（已采纳 0x7003））；通道级错误沿用通用错误 |

#### 3.1.1 请求参数 Params：`DeliverCredentialParams`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `deliveryId` | string | yes | 平台下发尝试标识 | none | 当次下发尝试 id——设备回执 `reportReceipt.deliveryRef` 原样引用（采信条件闭环来源）。 |
| `credential` | `LicenseCredentialInfo` | yes | 见 `license.reconciliation` §6.2（共享 schema） | none | 凭证对象（credentialId / authorityRevision / credentialGeneration / reason / cborBase64）——与 `license.reconcile` 应答内嵌对象**同构共享**（§11 decided，2026-11-18）。 |

凭证五字段（credentialId / 修订号 / 代次 / reason / cborBase64）的取值与语义统一由共享对象 `LicenseCredentialInfo` 定义（见 `license.reconciliation` §6.2），此处不重复展开。

#### 3.1.2 返回结果 Result：`DeliverCredentialResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `accepted` | bool | yes | true / false | none | 设备侧验签 + 身份匹配 + 原子安装成功为 true；版本与设备当前持有版本相等的下发按幂等重装处理，同样应答 true。 |
| `errorCode` | string | no | `LICENSE_CREDENTIAL_STALE`（已采纳 0x7003） | none | accepted=false 时必填；当前唯一拒绝码（版本低于设备高水位/验签失败，防回滚）。字段形态（string）见 §11。 |

#### 3.1.3 d block 示例

request:

```json
{
  "id": 201,
  "method": "license.deliverCredential",
  "params": {
    "deliveryId": "d-8a41c7",
    "credential": {
      "credentialId": "3f9d2c68-7b4e-4f2a-9c1d-5e8a7b6c4d21",
      "authorityRevision": 4,
      "credentialGeneration": 8,
      "reason": "ISSUE",
      "cborBase64": "o2JheExpY2Vuc2UuY3JlZGVudGlhbAE…（截断示意，≤87384 字符）"
    }
  }
}
```

success:

```json
{
  "id": 201,
  "status": {
    "ok": true,
    "code": 0
  },
  "result": {
    "accepted": true
  }
}
```

设备拒绝示意（业务 result 形态，非通道错误）:

```json
{
  "id": 201,
  "status": {
    "ok": true,
    "code": 0
  },
  "result": {
    "accepted": false,
    "errorCode": "LICENSE_CREDENTIAL_STALE"
  }
}
```

读法：设备拒绝（防回滚/验签失败）以**业务 result** 表达——`status.ok=true` + `accepted=false` + 错误名（与上游契约及 `reportReceipt` 的 accepted=false 形态一致）；`LICENSE_CREDENTIAL_STALE` = **0x7003**（vendor 段，已采纳，见 §8）。通道级错误（载荷字段非法等）才走 `status.ok=false` + 通用码。

#### 3.1.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| （无） | 本方法不触发任何自定义事件 | — | 安装结果经 `license.reportReceipt` 回报（或本调用响应 accepted=true 作为同一逻辑尝试的 ACK）。 |

#### 3.1.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `LICENSE_CREDENTIAL_STALE` | 凭证 (修订号, 代次) 严格低于设备本地高水位（防回滚）或验签失败；版本相等不属于拒绝情形（按正常安装处理）。 | 业务 result 形态：accepted=false + errorCode（非通道错误）；平台不重发旧版（补发永远取台账最新）。 |
| `INVALID_ARGUMENT`（占位） | 载荷字段非法/工件损坏。 | 返回字段路径。 |

#### 3.1.6 规则

- 串行下发：同设备同时刻至多一张在途凭证；多授权来源在平台侧聚合为一份凭证，设备对多 Grant 无感知。
- 下发前探测（2026-12-15 起）：云在每次下发前先经 `license.resolveCredential` 纯探测设备持有版本——探测应答无凭证、版本落后或与待下发版本相等时可以继续（有效同版本凭证按幂等重装处理）；探测应答设备版本超前台账或设备无法应答探测（旧固件不支持）时不发送本次凭证。在网设备能否应答 `resolveCredential`、同版本重装是否补报 `INSTALLED` 由真机验证；未验证前不宣称零升级（见 §10）。下发业务被拒（`accepted=false`）后，云对仍在线设备补探一次。
- 旧固件容错（非规范路径）：旧设备把业务拒绝码 `LICENSE_CREDENTIAL_STALE` 的 `result.errorCode` 形态误作 RPC 失败处理时，云可容错；该旧行为不声明为规范路径。
- 通道调用超时、调用中连接断开、设备忙、资源不足等没有拿到设备结论的下发结果，平台在交付事件里记为失败并带原因码；平台 MUST NOT 因此立刻重发，也 MUST NOT 以旧版覆盖新版本——补发由设备上线、对账、定时巡检触发，始终下发台账当前的选定凭证。设备在平台发包前就不在线时，平台不记事件，等设备上线。设备可能其实已经装上这份凭证，之后的补发按同版本幂等重装处理。
- 版本相等的下发 MUST 按正常安装流程处理并应答 `accepted: true`，不得拒绝；只有版本严格低于设备当前持有版本才拒绝（`accepted: false` + `LICENSE_CREDENTIAL_STALE`）。平台发现设备已持有选定版本时仍会下发一次，设备若拒绝同版本下发，平台将永远等不到确认。
- 本调用响应 accepted=true 可作为安装确认（DEVICE_ACK）依据——平台对本方法响应 ACK 与 `reportReceipt` 走同一采信逻辑（deliveryRef = 当次 deliveryId），二者重复到达幂等、acknowledged 指针只进不退。
- `deliveryId` / `reason` 为通道侧元数据（axlic 冻结载荷不可增字段），不进入 CBOR 工件。
- 本调用为 S2D：平台侧统一**双键回退寻址**——优先已注册 deviceId，未命中经 identity 映射回退 identity_value（首注册同连接窗口），设备侧对寻址无感知。
- 设备侧验签、身份匹配（凭证载荷 device_id 与本地保存的注册引用比对）、原子安装与权益判定是设备内部行为（axlic 冻结合同）；验证失败 fail-closed 判无权限，不得导致接收桥变砖。

### 3.2 `license.reportReceipt`

**用途**：设备向平台回报一次下发/导出尝试的结果（安装确认/离线导出/拒绝），平台按采信条件更新台账。

| 项 | 内容 |
|---|---|
| 调用类型 | command |
| Params Schema | `ReportReceiptParams` |
| Result Schema | `ReportReceiptResult` |
| 是否触发事件 | 否（零自定义事件，见 §4） |
| 幂等性 / 异步性 | 同步受理；同一逻辑下发尝试的回执事件幂等（重复上报返回 `accepted: false`，台账不变）；acknowledged 指针只进不退 |
| 常见错误 | `INVALID_ARGUMENT`（`outcome` 非法、REJECTED 缺 `errorCode`）、`BUSY`（0x0005，上行限频）、`LICENSE_IDENTITY_INVALID`（0x7001，见 §3.2.5）、`LICENSE_DEVICE_NOT_FOUND`（0x7002，平台数据异常）、`INTERNAL_ERROR`；采信不满足（含 `EXPORTED`、重复回执、过期 `REJECTED`）时以 accepted=false 应答而非错误；`LICENSE_DEVICE_DISABLED`（0x7004）自 2026-12-15 起废弃保留、本方法不再声明（见 §8） |

#### 3.2.1 请求参数 Params：`ReportReceiptParams`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `deviceId` | string | yes | `^axldev_[0-9a-f]{32}$` | none | 平台分配的设备标识，不论本连接当前以哪个键寻址（deviceId 或 identity 回退）都填同一个值——首次注册的同一条连接上自报键仍是 identity_value，但请求里已填注册响应返回的 deviceId。平台校验它与连接自报身份解析到**同一设备主体**（不是字符串相等），不一致返回 `LICENSE_IDENTITY_INVALID`（0x7001）。 |
| `credentialId` | string | yes | uuid 格式 | none | 回执针对的凭证工件标识。 |
| `outcome` | string enum | yes | `INSTALLED` / `EXPORTED` / `REJECTED` | none | 安装确认 / 离线导出记录 / 拒绝。 |
| `errorCode` | string | no | `LICENSE_CREDENTIAL_STALE`（已采纳 0x7003） | none | outcome=REJECTED 时必填；亦为设备拒绝 `deliverCredential` 的唯一拒绝码。 |
| `deliveryRef` | string | no | 平台下发尝试标识（deliveryId 原样回传） | none | 通道链路回执必填；离线导出（无通道下发）场景可缺省——平台按 credentialId 反查台账校验采信条件。 |

#### 3.2.2 返回结果 Result：`ReportReceiptResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `accepted` | bool | yes | true / false | none | true = 回执被受理记录；false = 不满足采信条件（无对应下发尝试/工件不符），或回执类型/状态不被采信（2026-12-15 起：`EXPORTED`、重复回执、非当前最新未确认凭证的 `REJECTED` 均返回 false），台账不变。accepted=true 仅表示受理，安装指针仅由 INSTALLED 推进。 |

#### 3.2.3 d block 示例

request:

```json
{
  "id": 202,
  "method": "license.reportReceipt",
  "params": {
    "deviceId": "axldev_0123456789abcdef0123456789abcdef",
    "credentialId": "3f9d2c68-7b4e-4f2a-9c1d-5e8a7b6c4d21",
    "outcome": "INSTALLED",
    "deliveryRef": "d-8a41c7"
  }
}
```

success:

```json
{
  "id": 202,
  "status": {
    "ok": true,
    "code": 0
  },
  "result": {
    "accepted": true
  }
}
```

读法：`accepted=true` 表示回执被采信，台账 acknowledged 指针推进（只进不退）；不可关联/工件不符，以及 `EXPORTED`、重复回执、过期 `REJECTED`（2026-12-15 起不采信）时同为 `status.ok=true` + `accepted=false`（业务拒绝非通道错误）。

#### 3.2.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| （无） | 本方法不触发任何自定义事件 | — | 台账收敛状态可经 `license.reconcile` 查询。 |

#### 3.2.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `INVALID_ARGUMENT` | 字段非法（`outcome` 非法、REJECTED 缺 `errorCode`）。 | 返回字段路径。 |
| `LICENSE_IDENTITY_INVALID`（0x7001） | 请求 `deviceId` 与连接自报身份没有解析到同一个设备主体（任一侧解析不到，或不是同一主体）。 | 设备重新 `registerIdentity` 取回 deviceId 并保存后重试；MUST NOT 重建本地身份，MUST NOT 清空已安装凭证。 |
| `LICENSE_DEVICE_NOT_FOUND`（0x7002） | 回执采信时设备的下发指针行缺失——平台数据异常，正常流程到不了。 | 记录诊断，稍后重试。 |
| `BUSY`（0x0005） | 上行限频：每设备回执调用频次超过部署设定阈值。 | 可重试：按退避重试；限频拒绝不改变授权或交付状态。 |
| `INTERNAL_ERROR` | 平台内部错误。 | 稍后重试。 |
| `LICENSE_DEVICE_DISABLED`（0x7004）——**2026-12-15 起废弃保留** | （历史）设备主体被平台禁用。 | 历史语义不变（可恢复：保留本地身份、注册引用与已安装凭证，按退避重试）；新行为不再返回/声明该码（errors 声明移除），接收端仍可识别历史码（历史兼容，见 §8）。 |

已定案：回执不满足采信条件（无法关联真实下发尝试 / 工件不符，含离线导出 credentialId 反查失败）以 `accepted=false` **业务应答**表达，MUST NOT 使用 NOT_FOUND 通道错误（§11 decided，2026-11-18）。2026-12-15 起采信范围收窄：`EXPORTED`、重复回执和非当前最新未确认凭证的 `REJECTED` 一律返回 `accepted=false`（见 §3.2.6）。

#### 3.2.6 规则

- 采信条件（2026-12-15 起收窄）：回执必须可关联平台真实下发尝试（deliveryRef 闭环或 credentialId 反查）且与该次尝试选定工件一致，**且类型/状态可采信**——`EXPORTED`、重复回执、非当前最新未确认凭证的 `REJECTED` 一律返回 `accepted=false`，台账不变。
- `EXPORTED` 不采信（2026-12-15 起，历史行为「仅记录事件」保留于修订记录）：MUST NOT 视为安装成功，返回 `accepted=false`；离线导出场景同口径。
- `REJECTED` 仅在针对当前最新未确认凭证时被采信并记录设备拒绝事件（可经回执请求的 `params.errorCode` 上报与下发响应的 `result.errorCode` 同名的拒绝原因，如 `LICENSE_CREDENTIAL_STALE`；两者都是 string，不是 RPC 状态）；针对非当前最新未确认凭证的过期 `REJECTED` 返回 `accepted=false`。
- 重复回执幂等：同一逻辑下发尝试的重复上报返回 `accepted=false`，不产生双重计数。
- 已知风险（会话层无鉴权现状）：不可关联假回执由采信条件拦截；可关联假回执（冒用连接持真 deliveryId 代确认）为已登记已知风险，通道鉴权/回执签名为演进项（flow OQ-4）。云端只处理当前会话可信绑定的设备，不得以参数或裸 `sid` 作为采信授权依据。
- 采信判定与台账指针推进是平台侧行为；本协议只定义回执结构与受理结果。
- 上行限频：每设备回执调用频次超过部署设定阈值时返回可重试 `BUSY`（0x0005）；阈值由部署确定。

## 4. 事件 Events

本 feature 不定义任何自定义事件。下发进度、安装结果、收敛信号全部经 Request/Response 表达。

设计约束（来自 flow §7）：licensing 域零自定义事件——SDK broker 对带点号的未注册事件名静默丢弃，事件通道不可依赖。

## 5. Capability

Capability name（候选）: `license.credentialDelivery`。`[REVIEW-DRAFT]`

`deliverCredential` / `resolveCredential` 为设备侧实现（云→设备调用），capability 面向设备侧声明接收/安装能力。OQ-5 已裁决（2026-11-18）：按业务域登记方法、不加「实现方」标注位；capability 维持设备侧声明，`reportReceipt` 等云侧实现方法不设 capability（见 §11）。

| 能力字段 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `capability` | string | yes | fixed `license.credentialDelivery` | none | capability 名称。 |
| `maxArtifactBytes` | uint32 | yes | ≤ 65536 | none | 设备可接收的单工件字节上限（64 KiB）。 |
| `maxEntitlements` | uint32 | yes | ≤ 256 | none | 单凭证权益条目数上限。 |
| `supportedReasons` | array\<string\> | yes | `ISSUE` / `REVISE` / `REVOKE` 子集 | none | 支持的下发语义。 |

## 6. 字段 / Schemas

简单 feature：字段表已在方法小节直接展开，本章仅保留索引。

| Schema | 用途 | 定义位置 |
|---|---|---|
| `DeliverCredentialParams` | 下发请求（deliveryId + 内嵌共享凭证对象） | §3.1.1 |
| `LicenseCredentialInfo` | 共享凭证对象（与 `license.reconciliation` 同一定义） | `license.reconciliation` §6.2 |
| `DeliverCredentialResult` | 下发应答（accepted / errorCode） | §3.1.2 |
| `ReportReceiptParams` | 回执请求（outcome / deliveryRef 闭环） | §3.2.1 |
| `ReportReceiptResult` | 回执受理结果 | §3.2.2 |

## 7. 交互流程示例 Flow Examples

```text
平台签发完成（台账新增聚合凭证 + 下发指针 selected）
→ 云调用 license.resolveCredential（下发前纯探测，2026-12-15 起每次下发前执行）
← hasCredential / version（无凭证、落后或与待下发版本相等 → 继续下发；超前或无应答 → 不发送本次凭证）
→ 云调用 license.deliverCredential（串行，deliveryId = d-8a41c7）
→ 设备验签 / 身份匹配 / 原子安装
→ 设备调用 license.reportReceipt(INSTALLED, deliveryRef = d-8a41c7)
← accepted=true → 台账 acknowledged 指针推进 → 已确认收敛
（EXPORTED / 重复回执 / 过期 REJECTED → accepted=false，台账不变【2026-12-15 起】）
（通道超时 → 平台记为失败、不立刻重发 → 设备上线 / 对账 / 巡检时补发或经 license.reconcile 收敛，见 license.reconciliation 草案）
```

## 8. 错误

| 错误 | 适用场景 | 说明 |
|---|---|---|
| `LICENSE_CREDENTIAL_STALE` | 凭证版本严格低于设备高水位（防回滚）或验签失败——设备拒绝下发 / 针对当前最新未确认凭证的 REJECTED 回执的唯一拒绝码。版本相等的凭证为有效凭证，按幂等重装处理，不返回本码。**2026-12-15 起不再用于对账方向**：`license.reconcile` 设备版本超前台账改为受理版本调和与更高版本补签（见 `license.reconciliation` §3.1.6），0x7003 描述重写、删除旧对账返回分支。 | **已采纳：0x7003**（domain: vendor，`contract/registry/error/error_code.yaml`，2026-11-18；2026-11-29 说明补对账方向；2026-12-15 描述重写移除对账分支——registry 已随套餐自助修订采纳更新）。 |
| `LICENSE_DEVICE_NOT_FOUND`（关联） | 平台数据异常：回执采信或返回凭证时设备的下发指针行缺失，正常流程到不了。 | **已采纳：0x7002**（domain: vendor）；详见 `license.reconciliation` 草案 §8。 |
| `LICENSE_IDENTITY_INVALID`（关联） | 回执请求的 `deviceId` 与连接自报身份未解析到同一设备主体——设备重新 `registerIdentity` 取回 deviceId，不重建身份、不清凭证。 | **已采纳：0x7001**（domain: vendor）；详见 `license.registration` §8。 |
| `LICENSE_DEVICE_DISABLED`（关联，废弃保留） | （历史）设备主体被平台禁用——保留身份与凭证、按退避重试。 | **已采纳：0x7004**（domain: vendor）；**2026-12-15 起废弃保留**——编号、名称与 `retryable: true` 不变，状态改 deprecated，新行为不再发送，接收端仍可识别历史码；详见 `license.registration` §8。 |
| `BUSY`（上行限频） | `reportReceipt` 调用频次超过部署设定阈值。 | **已采纳：0x0005**（domain: common，`retryable: true`）；七个上行方法（`registerIdentity` / `reportReceipt` / `reconcile` / `applyTrial` / `getCurrentPlan` / `requestTrialExpiryReminder` / `getTrialStatus`）声明限频，阈值部署确定，2026-12-15 起纳入 errors 声明。 |

上游候选码 NOT_ENTITLED / RATE_LIMITED / INTERNAL 不进本提案（0x7004 已于 2026-11-29 分配给 `LICENSE_DEVICE_DISABLED`；0x7005–0x7007 码位已由 `license.planService` 启用为试用错误，0x7006 已废弃保留），处置口径见 `license.registration` §8。

## 9. Legacy 映射

暂无。

## 10. 测试重点与采纳风险

| 类型 | 要点 |
|---|---|
| registry readiness | adopted + amended——已写入 `contract/registry/domains/license/domain.yaml`（0x1902/0x1904）与 `error_code.yaml`（0x7003）；2026-11-19 amend（deviceId/双键回退）、2026-11-27 amend（移除 policyVersion）、2026-11-29 amend（reportReceipt errors 声明、deviceId 口径、交付失败归类、同版本幂等重装）已刷新 generated；2026-12-15 amend（回执过滤、下发前探测、errors 加 BUSY 移除 0x7004、0x7003 描述重写）已随套餐自助修订采纳重新生成。 |
| conformance focus | 串行下发不变量（同设备至多一张在途）、下发前探测（无凭证/落后/相等继续，超前或无应答跳过）、超时/断连记为失败且不立即重发、同版本幂等重装（accepted=true）、回执采信条件（`EXPORTED`、重复回执、过期 `REJECTED` → accepted=false）、ACK 与回执同一采信逻辑幂等、上行限频 BUSY。 |
| happy path | 探测（继续）→ ISSUE 下发 → INSTALLED 回执 → accepted=true 收敛。 |
| boundary case | 空权益集清权凭证（reason=REVOKE）为合法工件必须可安装；Base64 大载荷（≈87KB）通道承载；同版本重装是否补报 `INSTALLED` 由真机验证。 |
| error case | 防回滚拒绝（严格更低版本的凭证）；同版本重装应答 accepted=true；不可关联回执 / `EXPORTED` / 重复回执 / 过期 `REJECTED` accepted=false；REJECTED 缺 errorCode 拒请求；回执 deviceId 与连接身份不一致 → 0x7001（重新注册，不重建身份）；上行限频可重试 BUSY。 |
| compatibility | 仅 JSON 编码；通道侧不再承载 policyVersion（draft 状态 breaking correction，已移除的 fieldId 不复用）；`errorCode`/`deliveryRef` 字段语义与上游契约对齐（其数值码引用误引已登记 flow OQ-6，以 registry 值为准）；旧固件把业务拒绝码当 RPC 失败由云容错（非规范路径）；0x7004 历史兼容（接收端仍可识别）。 |

## 11. 待确认问题

| 问题 | 影响 | 当前建议 | 状态 |
|---|---|---|---|
| 专属错误码落位：vendor 段（上游提案 0x7001–0x7006）还是共享码/业务段？ | registry | **已裁决：vendor 段**——specs/30-registry.md vendor 段规则已登记；0x7003 已采纳 | decided（2026-11-18 用户裁决）`[REVIEW-OK]` |
| result 中 `errorCode` 字段形态：候选错误名 string（上游契约形态）vs 采纳后数值？ | schema | **已裁决：字符串错误名**（与上游契约一致）；采纳定码后再评估数值化 | decided（2026-11-18）`[REVIEW-OK]` |
| 采信不满足时「accepted=false 应答 vs NOT_FOUND 通道错误」二选一 | schema / 语义 | **已裁决：accepted=false 业务应答**（业务语义、台账不变可观测；§3.2.5 已按此收口） | decided（2026-11-18）`[REVIEW-OK]` |
| 凭证字段共享 schema：抽共享 `LicenseCredentialInfo`（下发 params 内嵌 credential 对象，与对账应答同构） | schema | **已裁决：抽共享**——§3.1.1 / §3.1.3 / 附录 C 已按内嵌结构更新 | decided（2026-11-18）`[REVIEW-OK]` |
| 云侧实现方法（reportReceipt）的 capability 表达与双向 RPC registry 建模 | registry / capability | **已裁决：按业务域登记方法，不加「实现方」标注位**——capability 维持设备侧声明（本 feature capability 描述设备接收/验签/安装能力），云侧实现方法不设 capability；随 flow OQ-5 关闭 | decided（2026-11-18）`[REVIEW-OK]` |
| 与 `system.license` 草案命名冲突（同 license.registration §11） | registry | **已裁决：新域定案时标记 superseded**（Stage 30 执行） | decided（执行时点 = Stage 30）`[REVIEW-OK]` |
| `EXPORTED` 回执的采信结果：记录事件（accepted=true）还是不采信（accepted=false）？ | 语义 / 台账 | **已裁决：不采信**——`EXPORTED`、重复回执和非当前最新未确认凭证的 `REJECTED` 一律返回 `accepted=false`，台账不变（2026-12-15 套餐自助设计确认；历史「仅记录事件」行为保留于修订记录） | decided（2026-12-15）`[REVIEW-OK]` |
| 云端下发是否前置探测：每次下发前先 `resolveCredential`，还是仅队列 worker 探测？ | 语义 / 部署 | **已裁决：每次下发前先探测**——无凭证、版本落后或与待下发版本相等时继续（同版本幂等重装）；设备超前或无法应答探测时不发送本次凭证；在网设备能否应答探测由真机验证，对现网支持是部署前提 | decided（2026-12-15 套餐自助设计确认）`[REVIEW-OK]` |
| 上行限频错误码与 0x7004 处置（同 license.registration §11） | registry / 错误语义 | **已裁决：复用 `BUSY`（0x0005）；0x7004 废弃保留**（编号/名称/retryable 不变，状态 deprecated，新行为不再发送，接收端仍可识别）——`reportReceipt` errors 声明加 BUSY、移除 0x7004 | decided（2026-12-15 套餐自助设计确认）`[REVIEW-OK]` |

## 修订记录

| 日期 | 变更 | 理由 / 来源 | 兼容性决策 |
|---|---|---|---|
| 2026-11-18 | 初版采纳（0x1902 / 0x1904 / capability 0x1902 / vendor 0x7003），随 v0.19.0 生成发布。 | Stage 30 采纳。 | — |
| 2026-11-19 | `ReportReceiptParams.deviceId` 格式改 `^axldev_[0-9a-f]{32}$`（40 字符，max_length 36→40），语义 = 连接寻址键当前自报值（已注册形态）；`deliverCredential` 补平台侧双键回退寻址规则（优先 deviceId，未命中回退 identity_value）；设备侧身份匹配口径改为「凭证载荷 device_id 与本地注册引用比对」。 | 同步上游设备身份定案（flow OQ-7）。 | draft 状态下 breaking correction——id/fieldId/bitOffset/name/status/since 全部保持；YAML 仅改 max_length 与 description；generated 产物经 Stage 50 重新生成。 |
| 2026-11-27 | 删除 `DeliverCredentialParams.policyVersion`（`0x02`，原必填）；params 收敛为 `{ deliveryId, credential }`；通道侧元数据只保留 `deliveryId` 与 `reason`。 | 同 `license.reconciliation` 修订记录（2026-11-27）：上游授权数据模型不存在「策略行集版本」概念。 | draft 状态下 breaking correction。方法与 capability ID、bitOffset、status/since、其余 fieldId（`0x01`、`0x03`）和 name 全部保持；已移除的 fieldId `0x02` 登记为 `retired_field_ids` 不复用；generated 产物经 Stage 50 重新生成。 |
| 2026-11-29 | ① `license.reportReceipt` 的 errors 改为 `[SUCCESS, INVALID_ARGUMENT, INTERNAL_ERROR, LICENSE_IDENTITY_INVALID, LICENSE_DEVICE_NOT_FOUND, LICENSE_DEVICE_DISABLED]`；② `ReportReceiptParams.deviceId` 口径改为平台分配值——与连接当前以哪个键寻址无关，平台校验的是解析到同一设备主体而非字符串相等；③ 下发结果分类调整：通道超时、调用中连接断开、设备忙、资源不足等未拿到设备结论的结果由平台记为失败并带原因码，平台不立刻重发，补发由上线 / 对账 / 巡检触发且始终取台账当前选定凭证；④ 新增设备侧约束：版本相等的下发按正常安装处理并应答 `accepted: true`，仅严格更低版本才拒绝（`DeliverCredentialResult.accepted` 说明同步）；⑤ 0x7003 说明补对账方向。 | 同步上游平台 license 实现的现行口径。 | draft 状态下修正。方法与 capability ID、bitOffset、fieldId、name、status/since 全部保持，既有错误码取值不变，`max_length` 不变；generated 产物经 Stage 50 重新生成。 |
| 2026-12-15 | ① 回执采信范围收窄：`EXPORTED`、重复回执和非当前最新未确认凭证的 `REJECTED` 一律返回 `accepted=false`（`ReportReceiptResult.accepted` 说明同步；历史「`EXPORTED` 仅记录事件」行为保留于本记录）；② 下发前探测：云在每次下发前先经 `license.resolveCredential` 纯探测——无凭证、版本落后或与待下发版本相等时继续下发（同版本幂等重装），设备超前或无法应答探测时不发送本次凭证，下发被拒后对仍在线设备补探一次；对现网支持是部署前提，真机门槛见 §10；③ 旧固件把业务拒绝码误作 RPC 失败的行为由云容错，不声明为规范路径；④ `license.reportReceipt` 的 errors 声明目标改为 `[SUCCESS, INVALID_ARGUMENT, INTERNAL_ERROR, LICENSE_IDENTITY_INVALID, LICENSE_DEVICE_NOT_FOUND, BUSY]`（新增上行限频 `BUSY` 0x0005，移除 0x7004）；⑤ `LICENSE_DEVICE_DISABLED`（0x7004）废弃保留（编号/名称/retryable 不变，状态 deprecated，新行为不再发送，接收端仍可识别历史码）；⑥ 0x7003 描述重写：删除「对账返回设备超前」分支，仅描述下发拒绝与相关回执（版本相等为有效凭证，幂等重装不返回本码），`license.reconcile` 不再返回该码。 | 2026-12-15 用户确认的套餐自助设计（设计 §§3–8）。 | 本修订随 `license.planService` 提案采纳落地：registry YAML 与 generated 产物由 Stage 30/50 在采纳后更新，本草案先行记录已确认语义。方法与 capability ID、bitOffset、fieldId、name、status/since、`max_length` 全部保持；0x1904 / 0x1905 的 errors 不变；`LICENSE_DEVICE_DISABLED` 编号与 `retryable: true` 保持、仅状态改 deprecated。 |

## 附录 C. Registry 草案输入（已采纳定稿）

已采纳（2026-11-18）——以下为实际分配值，与 `contract/registry/domains/license/domain.yaml` 一致。

> 2026-12-15 修订（套餐自助）已采纳——本节已同步为当前分配值（`license.reportReceipt` errors `[SUCCESS, INVALID_ARGUMENT, BUSY, INTERNAL_ERROR, LICENSE_IDENTITY_INVALID, LICENSE_DEVICE_NOT_FOUND]`、`LICENSE_DEVICE_DISABLED`（0x7004）状态 deprecated、`LICENSE_CREDENTIAL_STALE`（0x7003）描述删除对账分支）。

```yaml
# contract/registry/domains/license/domain.yaml（节选——本 feature 部分，实际分配值）
methods:
  - id: 0x1904
    name: license.deliverCredential
    domain: license
    status: draft
    bitOffset: 3
    since: 1.0.0
    description: Push one signed credential artifact to the device over dual-key fallback addressing (deviceId first, identity fallback) with channel-side metadata; the device verifies, matches, and atomically installs it.
    rpc_op: request_response
    request_schema: DeliverCredentialParams
    response_schema: DeliverCredentialResult
    recommended_encoding: [json]
    errors: [SUCCESS, INVALID_ARGUMENT]        # LICENSE_CREDENTIAL_STALE 走 result 形态业务拒绝（0x7003）
  - id: 0x1902
    name: license.reportReceipt
    domain: license
    status: draft
    bitOffset: 1
    since: 1.0.0
    description: Report a receipt for a delivery attempt. Ignore EXPORTED, duplicate receipts, uncorrelated receipts, and rejections not targeting the latest unconfirmed credential.
    rpc_op: request_response
    request_schema: ReportReceiptParams
    response_schema: ReportReceiptResult
    recommended_encoding: [json]
    errors: [SUCCESS, INVALID_ARGUMENT, BUSY, INTERNAL_ERROR, LICENSE_IDENTITY_INVALID, LICENSE_DEVICE_NOT_FOUND]   # 采信不满足走 accepted=false 业务应答，不用 NOT_FOUND；上行限频 BUSY（0x0005），0x7004 已移除声明
capabilities:
  - id: 0x1902
    name: license.credentialDelivery
    domain: license
    status: draft
    since: 1.0.0
    description: Device receives signed credentials, verifies and installs them atomically, and reports delivery receipts.
    type: object
    schema: LicenseCredentialDeliveryCapabilities
types:
  DeliverCredentialParams:
    kind: object
    fields:
      - id: 0x01
        name: deliveryId
        type: string
        required: true
        max_length: 64
      - id: 0x03
        name: credential
        type: LicenseCredentialInfo   # 共享 schema（域内单文件定义，§11 decided）
        required: true
    retired_field_ids:
      - 0x02
  ReportReceiptParams:
    kind: object
    fields:
      - id: 0x01
        name: deviceId
        type: string
        required: true
        max_length: 40
      - id: 0x02
        name: credentialId
        type: string
        required: true
        max_length: 36
      - id: 0x03
        name: outcome
        type: enum
        enum: [INSTALLED, EXPORTED, REJECTED]
        required: true
      - id: 0x04
        name: errorCode
        type: string
        required: false           # REJECTED 时必填（规则层表达）
        max_length: 64
      - id: 0x05
        name: deliveryRef
        type: string
        required: false
        max_length: 64
  LicenseCredentialDeliveryCapabilities:
    kind: object
    fields:
      - id: 0x01
        name: maxArtifactBytes
        type: uint32
        required: true
        max: 65536
      - id: 0x02
        name: maxEntitlements
        type: uint32
        required: true
        max: 256
      - id: 0x03
        name: supportedReasons
        type: array
        array:
          item_type: string
        required: true
```
