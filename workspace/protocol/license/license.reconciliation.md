---
status: generated
contract: true
generated: true
domain: license
feature: license.reconciliation
registry: contract/registry/domains/license/domain.yaml
lastReviewed: 2026-11-29
---

# license.reconciliation

> Adoption note (2026-11-18): 已采纳写入 `contract/registry/domains/license/domain.yaml`（domain `0x19`）并于同日完成 Stage 50 生成刷新——IR 与 generated/mcp 产物已含本域全部事实（本草案 `status: generated`）。后续语义变更 MUST 走 `amend-adopted-protocol`。

**Registry item 分配**（本 feature 部分）：

| Registry item | New assignment | Binding |
|---|---|---|
| method `license.reconcile` | id `0x1903`, bitOffset `2`, since `1.0.0` | `contract/registry/domains/license/domain.yaml` |
| method `license.resolveCredential` | id `0x1905`, bitOffset `4`, since `1.0.0` | 同上 |
| capability `license.reconciliation` | id `0x1903` | 同上 |
| schema `ReconcileParams` | fieldIds `0x01`–`0x02` | 同上 |
| schema `ReconcileResult` | fieldIds `0x01`–`0x04`（`0x02` 已移除且不复用） | 同上 |
| schema `ResolveCredentialParams` | fieldId `0x01` | 同上 |
| schema `ResolveCredentialResult` | fieldIds `0x01`–`0x02` | 同上 |
| schema `LicenseCredentialInfo` | fieldIds `0x01`–`0x05` | 同上 |
| schema `LicenseVersionPair` | fieldIds `0x01`–`0x02`（`0x03` 已移除且不复用） | 同上 |
| schema `LicenseReconciliationCapabilities` | fieldId `0x01` | 同上 |
| vendor error `LICENSE_DEVICE_NOT_FOUND` | id `0x7002`（domain: vendor） | `contract/registry/error/error_code.yaml` |

## 0. 速读结论

| 项目 | 内容 |
|---|---|
| 这个能力做什么 | 设备上线/重连对账（拉通道，凭证版本对比对、三应答形态；设备版本超前台账时受理版本调和与更高版本补签，不再返回 0x7003）与下发前版本纯探测（永不携带凭证字节；2026-12-15 起云在每次下发前探测）。 |
| 当前状态 | generated（已写入 registry 并刷新到 generated 产物；2026-12-15 套餐自助修订已采纳落地） |
| 是否可直接实现 | 是。正式实现合同以 `contract/protocol/axtp.protocol.yaml` / `contract/generated/**` 为准。 |
| 主要交互 | RPC（设备→云对账 + 云→设备探测；零自定义事件） |
| 是否使用 STREAM | 否 |
| Registry readiness | ready（registry + generated 均已刷新，validate/test 全绿；2026-11-27 amend（移除 policyVersion）、2026-11-29 amend（reconcile errors 声明、deviceId 口径、判定顺序、0x7003 对账方向）已重新生成；2026-12-15 amend（对账设备超前改补签受理 + uint32 版本上限、errors 加 BUSY 移除 0x7003/0x7004、0x7003 描述重写）已随套餐自助修订采纳重新生成） |
| Conformance | needed |
| 主要未决问题 | 无。 |

## 1. 功能说明

下发是尽力而为的（超时/断连由平台记为失败、不立刻重发），对账保证最终一致：设备上线/重连时必须发起对账，平台先按台账重新评估权益，再比对设备上报的凭证版本对 (authorityRevision, credentialGeneration)：重新评估结果与选定凭证不同即受理补签；设备版本超前台账时受理版本调和——抬高云端记录并按补签受理形态应答、异步签发严格更高的版本（2026-12-15 起，不再返回 0x7003）；否则按版本对返回台账最新凭证或已最新。受理补签前先检查既有双 `uint32` 版本空间能否生成严格更高版本，不可能时以已声明的 `INTERNAL_ERROR` 拒绝（不回绕、不改账、不补签）。云端在每次下发前经 `license.resolveCredential` 纯探测设备持有版本（2026-12-15 起，探测应答无凭证、版本落后或与待下发版本相等时继续下发；设备超前或无法应答时不发送本次凭证）。2026-12-15 起本 feature 的上行方法（`reconcile`）声明限频 `BUSY`。

公共 RPC envelope、错误约定与 schema 展开遵循 [Protocol Draft Conventions](../draft-conventions.md)。业务场景与协议覆盖分析见 [license-entitlement-lifecycle flow](../../flows/license-entitlement-lifecycle.md)；接口素材来源：上游业务规格（设备权益授权系统，平台侧特性规格）的设备通道方法契约；2026-12-15 修订素材来源：同期确认的套餐自助设计（`license.planService` 草案）。对账为权威、回执为受采信条件约束的加速信号；台账未收敛集路由与 sweep 兜底为平台内部行为，不入协议。

> 方向术语：本文以「设备→云 / 云→设备」描述调用方向。cloud-reverse 通道中设备为逻辑服务端（`contract/protocol/axtp.protocol.yaml:164-169`）——`resolveCredential` 为逻辑客户端（云）的正向调用、`reconcile` 为设备发起的反向 Request；SDK 实装角色模型存在待裁决矛盾（flow OQ-1），方向建模见 §11。

## 2. 能力边界

| 类型 | 内容 |
|---|---|
| 包含 | 对账拉取（三应答形态）、凭证版本对比对语义、版本对上报、纯探测（永不携带凭证字节）。 |
| 不包含 | 凭证下发与回执（归 `license.credentialDelivery`）；注册（归 `license.registration`）；补签/清权/修订的签发链执行、未收敛集路由、sweep 调度（平台内部）；凭证格式合同（axlic 冻结面）。 |
| 数据面 | 所有操作均通过 RPC method 完成；本 feature 不定义 STREAM。 |

## 3. 方法 Methods

### 3.0 方法速览

| Method | 调用类型 | 用途 | Params Schema | Result Schema | 是否触发事件 | 状态 |
|---|---|---|---|---|---|---|
| `license.reconcile` | query | 设备上线/重连对账（拉通道） | `ReconcileParams` | `ReconcileResult` | 否 | draft |
| `license.resolveCredential` | query | 下发前版本纯探测（队列 worker） | `ResolveCredentialParams` | `ResolveCredentialResult` | 否 | draft |

### 3.1 `license.reconcile`

**用途**：设备上报当前持有的凭证版本对，平台比对台账后以三种形态之一应答：已最新 / 携带台账最新凭证 / 补签受理（异步重走签发链；含设备版本超前台账时的版本调和受理——2026-12-15 起，不再返回 0x7003）。

| 项 | 内容 |
|---|---|
| 调用类型 | query |
| Params Schema | `ReconcileParams` |
| Result Schema | `ReconcileResult` |
| 是否触发事件 | 否（零自定义事件，见 §4） |
| 幂等性 / 异步性 | 同步应答；补签受理异步完成（幂等键防重），产物经 `license.deliverCredential` 推送或后续对账取得；设备重放对账无副作用 |
| 常见错误 | `INVALID_ARGUMENT`、`BUSY`（0x0005，上行限频）、`LICENSE_IDENTITY_INVALID`（0x7001）、`LICENSE_DEVICE_NOT_FOUND`（0x7002）、`INTERNAL_ERROR`（含版本空间耗尽，见 §3.1.5 / §8）；`LICENSE_CREDENTIAL_STALE`（0x7003）与 `LICENSE_DEVICE_DISABLED`（0x7004）自 2026-12-15 起不再由本方法返回/声明（见 §8） |

#### 3.1.1 请求参数 Params：`ReconcileParams`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `deviceId` | string | yes | `^axldev_[0-9a-f]{32}$` | none | 平台分配的设备标识，不论本连接当前以哪个键寻址（deviceId 或 identity 回退）都填同一个值——首次注册的同一条连接上自报键仍是 identity_value，但请求里已填注册响应返回的 deviceId。平台校验它与连接自报身份解析到**同一设备主体**（不是字符串相等），不一致返回 `LICENSE_IDENTITY_INVALID`（0x7001）。 |
| `version` | `LicenseVersionPair` | no | 见 §6.3 | 省略 | 设备当前持有的凭证版本对（修订号/代次）——**无凭证时整体省略**（复用共享 schema，§11 decided）。 |

#### 3.1.2 返回结果 Result：`ReconcileResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `upToDate` | bool | yes | true / false | none | 设备已最新（指针自洽且聚合一致）时 true。「应签而未签」形态（见 §3.1.6）MUST NOT 为 true。 |
| `credential` | `LicenseCredentialInfo` | no | 见 §6.2 | 省略 | 台账最新凭证（upToDate=false 且已有工件时）。 |
| `reissueAccepted` | bool | no | true / false | 省略 | 补签受理形态标志（应签而未签/清权未产出/聚合漂移——无凭证字节可返回时），与 `credential` 互斥。 |

三应答形态（互斥）。**建模已定案**：字段缺席 + 互斥规则（§11 decided，2026-11-18），不引入显式变体/discriminator。

| 形态 | 字段组合 | 语义 |
|---|---|---|
| ① 已最新 | `upToDate=true` | 设备保持现状。 |
| ② 携带最新凭证 | `upToDate=false` + `credential` | 设备安装最新版（单调不回退、不重复）。 |
| ③ 补签受理 | `upToDate=false` + `reissueAccepted=true` | 异步重走签发链（自动签发/清权/修订），产物经推送或后续对账取得；**2026-12-15 起含设备版本超前台账的受理**——平台抬高云端记录至设备版本并异步签发严格更高版本，不返回凭证字节。 |

#### 3.1.3 d block 示例

request:

```json
{
  "id": 301,
  "method": "license.reconcile",
  "params": {
    "deviceId": "axldev_0123456789abcdef0123456789abcdef",
    "version": {
      "authorityRevision": 3,
      "credentialGeneration": 7
    }
  }
}
```

success:

```json
{
  "id": 301,
  "status": {
    "ok": true,
    "code": 0
  },
  "result": {
    "upToDate": false,
    "credential": {
      "credentialId": "3f9d2c68-7b4e-4f2a-9c1d-5e8a7b6c4d21",
      "authorityRevision": 4,
      "credentialGeneration": 8,
      "reason": "REVISE",
      "cborBase64": "o2JheExpY2Vuc2UuY3JlZGVudGlhbAE…（截断示意）"
    }
  }
}
```

补签受理形态 success（无凭证字节；含设备版本超前台账的受理，本例设备上报 rev 9 / gen 2 高于台账）:

```json
{
  "id": 301,
  "status": {
    "ok": true,
    "code": 0
  },
  "result": {
    "upToDate": false,
    "reissueAccepted": true
  }
}
```

读法：三种形态互斥；形态③ 不携带凭证字节，与「已最新」明确区分——设备收到后等待推送或再次对账，勿轮询加压。设备版本超前台账时（2026-12-15 起）同样以形态③ 应答：平台受理版本调和并异步签发严格更高版本，设备保留现有凭证。

#### 3.1.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| （无） | 本方法不触发任何自定义事件 | — | 补签产物经 `license.deliverCredential` 推送到达。 |

#### 3.1.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `LICENSE_IDENTITY_INVALID`（0x7001） | 请求 `deviceId` 与连接自报身份没有解析到同一个设备主体（任一侧解析不到，或不是同一主体）。 | 设备重新 `registerIdentity` 取回 deviceId 并保存后重试；MUST NOT 重建本地身份，MUST NOT 清空已安装凭证。 |
| `LICENSE_DEVICE_NOT_FOUND`（0x7002） | 平台数据异常（设备的下发指针行缺失），正常流程到不了。 | 记录诊断，稍后重试。 |
| `INVALID_ARGUMENT` | 版本对只带一半（要么齐备、要么整体省略）等字段非法。 | 返回字段路径。 |
| `BUSY`（0x0005） | 上行限频：每设备对账调用频次超过部署设定阈值。 | 可重试：按退避重试；限频拒绝不改变授权或交付状态。 |
| `INTERNAL_ERROR` | 平台内部错误；**含版本空间耗尽**——设备版本超前台账但既有双 `uint32` 版本空间无法生成严格更高版本（2026-12-15 起，受理补签前检查）。 | 稍后重试；平台不回绕版本、不改台账、不补签，设备保留现有凭证。 |
| `LICENSE_CREDENTIAL_STALE`（0x7003）——**2026-12-15 起不再返回** | （历史）设备上报的版本对高于平台台账的对账方向。 | 新行为：受理版本调和与更高版本补签，以补签受理形态应答（§3.1.6）；设备保留现有凭证。0x7003 编号保留、描述重写为下发拒绝语义（见 §8）。 |
| `LICENSE_DEVICE_DISABLED`（0x7004）——**2026-12-15 起废弃保留** | （历史）设备主体被平台禁用。 | 历史语义不变（可恢复：保留本地身份、注册引用与已安装凭证，按退避重试）；新行为不再返回/声明该码（errors 声明移除），接收端仍可识别历史码（历史兼容，见 §8）。 |

#### 3.1.6 规则

- 对账为权威：比对设备上报的凭证版本对 (authorityRevision, credentialGeneration) 与台账选定凭证，并以平台端重新评估的权益结果为准；离线设备上线后经对账收敛，不丢失、不重复、不取旧版。
- 平台先重新评估权益、再比对设备版本对：只要重新评估结果与选定凭证不同（例如来源到期、授权变化），不论设备上报的版本对是否与台账一致，MUST NOT 把旧凭证作为最新返回——以补签受理形态受理重签。
- 「应签而未签」形态（例如授权链未建立、应清权而清权凭证未产出、签发最终失败；具体未收敛类别属平台内部口径）MUST NOT 应答 upToDate=true，同以补签受理形态受理。
- 设备版本超前台账（2026-12-15 起）：平台受理版本调和——抬高云端记录至设备上报版本，并以补签受理形态应答（`upToDate=false, reissueAccepted=true`，不返回凭证字节），异步签发严格更高的版本；设备保留现有凭证，不回退、不丢弃。
- 版本空间上限（2026-12-15 起）：受理前先检查既有双 `uint32` 版本空间 (authorityRevision, credentialGeneration) 能否生成严格更高版本；不可能（版本空间耗尽）时以已声明的 `INTERNAL_ERROR` 拒绝本次对账——不回绕版本、不改台账、不补签。
- 已放弃送达（粘性终态）的链，设备主动对账仍可触发清权补签；台账观测态不因晚到收敛翻回（平台侧语义）。
- 补签受理幂等（幂等键防重）；设备重放对账无副作用。
- 上行限频：每设备对账调用频次超过部署设定阈值时返回可重试 `BUSY`（0x0005）；阈值由部署确定。

### 3.2 `license.resolveCredential`

**用途**：平台在每次下发前探测设备当前持有版本（纯探测，2026-12-15 起为每次下发的固定前置）：应答无凭证、版本落后或与待下发版本相等时平台继续下发（同版本幂等重装）；应答设备版本超前台账或设备无法应答探测（旧固件不支持）时平台不发送本次凭证。

| 项 | 内容 |
|---|---|
| 调用类型 | query |
| Params Schema | `ResolveCredentialParams` |
| Result Schema | `ResolveCredentialResult` |
| 是否触发事件 | 否（零自定义事件，见 §4） |
| 幂等性 / 异步性 | 同步应答、纯探测、无副作用 |
| 常见错误 | `INVALID_ARGUMENT`；`LICENSE_DEVICE_NOT_FOUND`（0x7002，已采纳，见 §8） |

#### 3.2.1 请求参数 Params：`ResolveCredentialParams`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `deviceId` | string | yes | `^axldev_[0-9a-f]{32}$` | none | 平台分配的设备标识，与 `reportReceipt` / `reconcile` 口径一致；本方法由平台发起，平台寻址连接（优先 deviceId，未命中经 identity 映射回退）后在 `params.deviceId` 里填入的也是平台分配值，寻址键本身不出现在参数里。 |

#### 3.2.2 返回结果 Result：`ResolveCredentialResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `hasCredential` | bool | yes | true / false | none | 设备是否持有凭证。 |
| `version` | `LicenseVersionPair` | no | 见 §6.3 | 省略 | hasCredential=true 时必填——与 `ReconcileParams.version` 同构复用（§11 decided）。 |

#### 3.2.3 d block 示例

request:

```json
{
  "id": 302,
  "method": "license.resolveCredential",
  "params": {
    "deviceId": "axldev_0123456789abcdef0123456789abcdef"
  }
}
```

success:

```json
{
  "id": 302,
  "status": {
    "ok": true,
    "code": 0
  },
  "result": {
    "hasCredential": true,
    "version": {
      "authorityRevision": 3,
      "credentialGeneration": 7
    }
  }
}
```

读法：本方法**永不返回凭证字节**——探测与下发的载荷语义分离；平台比对结果决定是否走 `license.deliverCredential`。

#### 3.2.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| （无） | 本方法不触发任何自定义事件 | — | — |

#### 3.2.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `LICENSE_DEVICE_NOT_FOUND`（0x7002） | deviceId 无法定位主体。 | 已采纳（domain: vendor，见 §8）。 |
| `INVALID_ARGUMENT` | 字段非法。 | 返回字段路径。 |

#### 3.2.6 规则

- 纯探测：result 为设备持有版本上报，本方法 MUST NOT 携带凭证字节。
- 版本对与 `license.reconcile` params 复用同一共享 schema `LicenseVersionPair`（§11 decided，2026-11-18；2026-11-27 更名）。
- 下发前探测（2026-12-15 起）：云在每次下发前调用本方法；应答无凭证、版本落后或与待下发版本相等 → 继续下发（有效同版本凭证幂等重装）；应答设备版本超前台账或设备无法应答（旧固件不支持探测）→ 不发送本次凭证。下发业务被拒（`accepted=false`）后，云对仍在线设备补探一次。在网设备能否应答本方法、同版本重装是否补报 `INSTALLED` 由真机验证；未验证前不宣称零升级（见 §10）。

## 4. 事件 Events

本 feature 不定义任何自定义事件。

设计约束（来自 flow §7）：licensing 域零自定义事件——SDK broker 对带点号的未注册事件名静默丢弃，事件通道不可依赖。

## 5. Capability

Capability name（候选）: `license.reconciliation`。`[REVIEW-DRAFT]`

`resolveCredential` 为设备侧实现（云→设备调用），capability 面向设备侧声明版本持久化与上报能力。OQ-5 已裁决（2026-11-18）：按业务域登记方法、不加「实现方」标注位；capability 维持设备侧声明，`reconcile` 等云侧实现方法不设 capability（见 §11）。

| 能力字段 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `capability` | string | yes | fixed `license.reconciliation` | none | capability 名称。 |
| `persistentHeldVersion` | bool | yes | true / false | none | 设备是否本地持久化已持有的凭证版本对，供对账/探测上报。 |

## 6. 字段 / Schemas

### 6.1 Schema 层级速览

方法字段表已在方法小节直接展开；本章集中展开跨方法/跨草案复用对象 `LicenseCredentialInfo` 与 `LicenseVersionPair`。

| Schema | 用途 | 定义位置 |
|---|---|---|
| `ReconcileParams` | 对账请求（deviceId + 可选 version 版本对） | §3.1.1 |
| `ReconcileResult` | 对账三形态应答（字段缺席 + 互斥，已定案） | §3.1.2 |
| `ResolveCredentialParams` | 探测请求（deviceId） | §3.2.1 |
| `ResolveCredentialResult` | 探测应答（hasCredential + version 版本对） | §3.2.2 |
| `LicenseCredentialInfo` | 台账最新凭证对象（reconcile result 内嵌；**被 `license.credentialDelivery` 复用**，§11 decided） | §6.2 |
| `LicenseVersionPair` | 凭证版本对（`ReconcileParams.version` 与 `ResolveCredentialResult.version` 复用，§11 decided） | §6.3 |

### 6.2 请求与响应 Schemas：`LicenseCredentialInfo`（跨草案共享）

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `credentialId` | string | yes | uuid 格式 | none | 凭证工件标识。 |
| `authorityRevision` | uint32 | yes | ≥ 0 | none | 凭证修订号。 |
| `credentialGeneration` | uint32 | yes | ≥ 0 | none | 凭证代次。 |
| `reason` | string enum | yes | `ISSUE` / `REVISE` / `REVOKE` | none | 签发语义（REVOKE = 空权益集清权凭证）。 |
| `cborBase64` | string | yes | Base64（RFC 4648）；工件 ≤ 64 KiB → 编码后 ≤ 87384 字符（含填充） | none | 不透明凭证字节（axlic 冻结 CBOR V1 工件）。 |

### 6.3 共享对象：`LicenseVersionPair`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `authorityRevision` | uint32 | yes | ≥ 0 | none | 凭证修订号。 |
| `credentialGeneration` | uint32 | yes | ≥ 0 | none | 凭证代次。 |

复用范围（§11 decided，2026-11-18）：`ReconcileParams.version`（设备上报）与 `ResolveCredentialResult.version`（探测应答）同构复用；两字段要么齐备、要么随 `version` 整体省略。原 `policyVersion`（`0x03`）已移除且不复用。

## 7. 交互流程示例 Flow Examples

```text
设备离线期间台账两次演进（吊销 + 策略发布）
→ 设备上线，调用 license.reconcile（版本对：rev 3 / gen 7）
← 形态②：upToDate=false + credential(REVISE, rev 4 / gen 8)
→ 设备验签安装 → license.reportReceipt(INSTALLED)（见 license.credentialDelivery 草案）

签发最终失败的设备上线对账：
→ license.reconcile（无凭证，版本对省略）
← 形态③：upToDate=false + reissueAccepted=true（无凭证字节）
→ 补签产物经 license.deliverCredential 推送到达

设备版本超前台账（2026-12-15 起，原 0x7003 对账方向改受理）：
→ license.reconcile（版本对 rev 9 / gen 2，高于台账）
← 形态③：upToDate=false + reissueAccepted=true（版本调和 + 更高版本补签，无凭证字节）
→ 平台异步签发严格更高版本；版本空间耗尽时以 INTERNAL_ERROR 拒绝（不回绕、不改账、不补签）
```

## 8. 错误

| 错误 | 适用场景 | 说明 |
|---|---|---|
| `LICENSE_DEVICE_NOT_FOUND` | 平台数据异常：回执采信或返回凭证时设备的下发指针行缺失，正常流程到不了。 | **已采纳：0x7002**（domain: vendor，`contract/registry/error/error_code.yaml`，2026-11-18）。 |
| `LICENSE_IDENTITY_INVALID`（关联） | 对账请求的 `deviceId` 与连接自报身份未解析到同一设备主体——设备重新 `registerIdentity` 取回 deviceId，不重建身份、不清凭证。 | **已采纳：0x7001**（domain: vendor）；详见 `license.registration` §8。 |
| `LICENSE_CREDENTIAL_STALE`（关联，2026-12-15 起仅下发方向） | **`license.reconcile` 不再返回本码**（2026-12-15 起，对账设备版本超前台账改受理版本调和与更高版本补签，见 §3.1.6）。0x7003 编号保留、描述重写为下发拒绝与相关回执语义——见 `license.credentialDelivery` §8。 | **已采纳：0x7003**（domain: vendor）；**本方法 errors 声明移除该码**（registry 已随套餐自助修订采纳更新）。 |
| `LICENSE_DEVICE_DISABLED`（关联，废弃保留） | （历史）设备主体被平台禁用——保留身份与凭证、按退避重试。 | **已采纳：0x7004**（domain: vendor）；**2026-12-15 起废弃保留**——编号、名称与 `retryable: true` 不变，状态改 deprecated，新行为不再发送，接收端仍可识别历史码；本方法 errors 声明移除该码；详见 `license.registration` §8。 |
| `BUSY`（上行限频） | `reconcile` 调用频次超过部署设定阈值。 | **已采纳：0x0005**（domain: common，`retryable: true`）；七个上行方法（`registerIdentity` / `reportReceipt` / `reconcile` / `applyTrial` / `getCurrentPlan` / `requestTrialExpiryReminder` / `getTrialStatus`）声明限频，阈值部署确定，2026-12-15 起纳入 errors 声明。 |
| `INTERNAL_ERROR`（版本空间耗尽） | 设备版本超前台账但双 `uint32` 版本空间无法生成严格更高版本（2026-12-15 起）。 | 平台不回绕版本、不改台账、不补签；已声明码，无新错误。 |

上游候选码 NOT_ENTITLED / RATE_LIMITED / INTERNAL 不进本提案（0x7004 已于 2026-11-29 分配给 `LICENSE_DEVICE_DISABLED`；0x7005–0x7007 码位已由 `license.planService` 启用为试用错误，0x7006 已废弃保留），处置口径见 `license.registration` §8。

## 9. Legacy 映射

暂无。

## 10. 测试重点与采纳风险

| 类型 | 要点 |
|---|---|
| registry readiness | adopted + amended——已写入 `contract/registry/domains/license/domain.yaml`（0x1903/0x1905）与 `error_code.yaml`（0x7002）；2026-11-19 amend（deviceId 口径）、2026-11-27 amend（移除 policyVersion）、2026-11-29 amend（reconcile errors 声明、deviceId 口径、判定顺序、0x7003 对账方向）已刷新 generated；2026-12-15 amend（对账设备超前改补签受理 + uint32 版本上限、errors 加 BUSY 移除 0x7003/0x7004）已随套餐自助修订采纳重新生成。 |
| conformance focus | 三应答形态互斥、重新评估优先（结果不同即不返回旧凭证）、「应签而未签」形态不答 upToDate=true、设备版本超前台账 → 补签受理（不再返回 0x7003）、版本空间耗尽 → INTERNAL_ERROR（不回绕/不改账/不补签）、探测永不携带凭证字节、下发前探测分支（无凭证/落后/相等继续；超前或无应答跳过）、版本对整体省略规则、上行限频 BUSY。 |
| happy path | 离线演进后上线对账取最新凭证；无凭证设备对账受理补签。 |
| boundary case | 无凭证（版本对省略）；放弃送达链主动对账仍触发清权补签；双 `uint32` 版本空间边界（无法生成严格更高版本时拒绝）。 |
| error case | 请求 deviceId 与连接身份不一致 → 0x7001（重新注册取回 deviceId，不重建身份、不清凭证）；版本对部分省略拒绝；平台数据异常 → 0x7002；上行限频可重试 BUSY；版本空间耗尽 → INTERNAL_ERROR；0x7003 不再由 `reconcile` 返回、0x7004 废弃保留（新行为不返回，接收端仍可识别）。 |
| compatibility | 仅 JSON 编码；版本对在 `ReconcileParams.version` 与 `ResolveCredentialResult.version` 同构复用；通道侧不再承载 policyVersion（draft 状态 breaking correction，已移除的 fieldId 不复用）；0x1905 的 errors 不变；真机门槛：在网设备能否应答 `resolveCredential`、同版本重装是否补报 `INSTALLED` 未验证前不宣称零升级。 |

## 11. 待确认问题

| 问题 | 影响 | 当前建议 | 状态 |
|---|---|---|---|
| 三应答形态的协议层建模：字段缺席表达 vs 显式 result 变体（discriminator）？ | schema | **已裁决：字段缺席 + 互斥规则**（§3.1.2 已标注）；TLV 演进时再评估变体 | decided（2026-11-18 用户裁决）`[REVIEW-OK]` |
| `LicenseCredentialInfo` 是否抽共享 schema 供 `license.credentialDelivery` 复用？ | schema | **已裁决：抽共享**——下发 params 内嵌 credential 对象与本草案 §6.2 同构（credentialDelivery §3.1.1 已按此更新） | decided（2026-11-18）`[REVIEW-OK]` |
| 专属错误码落位（vendor 段 vs 共享码） | registry | **已裁决：vendor 段**（上游提案 0x7001–0x7006）；specs/30-registry.md vendor 段规则已登记，0x7002 已采纳 | decided（2026-11-18）`[REVIEW-OK]` |
| 云侧实现方法（reconcile）的 capability 表达与双向 RPC registry 建模 | registry / capability | **已裁决：按业务域登记方法，不加「实现方」标注位**——capability 维持设备侧声明（本 feature capability 描述设备版本持久化上报能力）；随 flow OQ-5 关闭 | decided（2026-11-18）`[REVIEW-OK]` |
| 探测应答版本对与 reconcile params 是否复用同一 schema | schema | **已裁决：复用**——抽共享 `LicenseVersionTriple`（§6.3 已定义，两处引用；2026-11-27 随 policyVersion 移除更名为 `LicenseVersionPair`） | decided（2026-11-18）`[REVIEW-OK]` |
| 与 `system.license` 草案命名冲突（同 license.registration §11） | registry | **已裁决：新域定案时标记 superseded**（Stage 30 执行） | decided（执行时点 = Stage 30）`[REVIEW-OK]` |
| 对账时设备版本超前台账的处置：0x7003 拒绝还是受理补签？ | 语义 / 错误 | **已裁决：受理补签**——平台抬高云端记录并以补签受理形态应答（`upToDate=false, reissueAccepted=true`），异步签发严格更高版本；0x7003 不再由 `reconcile` 返回（描述重写为下发拒绝语义）；受理前检查双 `uint32` 版本空间，耗尽时以已声明 `INTERNAL_ERROR` 拒绝（不回绕、不改账、不补签） | decided（2026-12-15 套餐自助设计确认）`[REVIEW-OK]` |
| 下发前探测的范围：每次下发前探测，还是仅队列 worker？ | 语义 / 部署 | **已裁决：每次下发前探测**——无凭证、落后、相等继续（同版本幂等重装）；设备超前或无法应答探测时不发送本次凭证；在网设备能否应答探测为真机验证门槛与部署前提 | decided（2026-12-15 套餐自助设计确认）`[REVIEW-OK]` |
| 上行限频错误码与 0x7004 处置（同 license.registration §11） | registry / 错误语义 | **已裁决：复用 `BUSY`（0x0005）；0x7004 废弃保留**——`reconcile` errors 声明加 BUSY、移除 0x7003 与 0x7004；`resolveCredential`（云→设备）的 errors 不变 | decided（2026-12-15 套餐自助设计确认）`[REVIEW-OK]` |

## 修订记录

| 日期 | 变更 | 理由 / 来源 | 兼容性决策 |
|---|---|---|---|
| 2026-11-18 | 初版采纳（0x1903 / 0x1905 / capability 0x1903 / vendor 0x7002），随 v0.19.0 生成发布。 | Stage 30 采纳。 | — |
| 2026-11-19 | `ReconcileParams.deviceId` / `ResolveCredentialParams.deviceId` 格式改 `^axldev_[0-9a-f]{32}$`（40 字符，max_length 36→40），语义 = 连接寻址键当前自报值（已注册形态，平台分配）；补平台回退寻址时该字段填连接当前自报值的口径。 | 同步上游设备身份定案（flow OQ-7）。 | draft 状态下 breaking correction——id/fieldId/bitOffset/name/status/since 全部保持；YAML 仅改 max_length 与 description；generated 产物经 Stage 50 重新生成。 |
| 2026-11-27 | 删除 `ReconcileResult.policyVersion`（`0x02`）；共享类型 `LicenseVersionTriple` 更名 `LicenseVersionPair` 并删除 `policyVersion`（`0x03`），`ReconcileParams.version` / `ResolveCredentialResult.version` 引用同步；`LicenseReconciliationCapabilities.persistentPolicyVersion` 更名 `persistentHeldVersion`（fieldId `0x01` 不变），含义收窄为「是否本地持久化已持有的凭证版本对」；方法 0x1903 / 0x1905 与 capability 0x1903 的 description 同步为版本对语义。 | 上游授权数据模型不存在「策略行集版本」概念（一张凭证可聚合多份许可证）；收敛判定由凭证版本对加平台端重新评估承载。 | draft 状态下 breaking correction。方法与 capability ID、bitOffset、status/since 全部保持，存续 fieldId 未被重新编号（更名仅限上文所列）；已移除的 fieldId 登记为 `retired_field_ids` 不复用；generated 产物经 Stage 50 重新生成。 |
| 2026-11-29 | ① `license.reconcile` 的 errors 改为 `[SUCCESS, INVALID_ARGUMENT, INTERNAL_ERROR, LICENSE_IDENTITY_INVALID, LICENSE_DEVICE_NOT_FOUND, LICENSE_CREDENTIAL_STALE, LICENSE_DEVICE_DISABLED]`（移除平台不返回的 `NOT_FOUND`）；② `ReconcileParams.deviceId` / `ResolveCredentialParams.deviceId` 口径改为平台分配值——与连接当前以哪个键寻址无关，平台校验解析到同一设备主体而非字符串相等；③ 判定顺序改为「平台先重新评估权益、再比对设备版本对」；④ 探测只拦截「设备版本超前台账」一种情况；⑤ 对账错误补 0x7001 / 0x7003（对账方向）/ 0x7004 的设备处置，0x7003 说明补对账方向；⑥ 未收敛类别不再枚举平台内部口径。 | 同步上游平台 license 实现的现行口径。 | draft 状态下修正。方法与 capability ID、bitOffset、fieldId、name、status/since 全部保持，既有错误码取值不变，`max_length` 不变；0x1905 的 errors 不变；generated 产物经 Stage 50 重新生成。 |
| 2026-12-15 | ① 对账设备版本超前台账改受理：平台抬高云端记录并以补签受理形态应答（`upToDate=false, reissueAccepted=true`，不返回凭证字节），异步签发严格更高版本；`reconcile` 不再返回 0x7003（三应答形态线格式不变，形态③ 语义扩展）；② 版本空间上限：受理前检查既有双 `uint32` 版本空间能否生成严格更高版本，不可能时以已声明 `INTERNAL_ERROR` 拒绝——不回绕、不改台账、不补签；③ 下发前探测：云在每次下发前调用 `resolveCredential`，应答无凭证、版本落后或与待下发版本相等时继续下发（同版本幂等重装），设备超前或无法应答探测时不发送本次凭证，下发被拒后对仍在线设备补探一次；④ `license.reconcile` 的 errors 声明目标改为 `[SUCCESS, INVALID_ARGUMENT, INTERNAL_ERROR, LICENSE_IDENTITY_INVALID, LICENSE_DEVICE_NOT_FOUND, BUSY]`（新增上行限频 `BUSY` 0x0005，移除 0x7003 与 0x7004）；`resolveCredential` 的 errors 不变；⑤ 0x7003 描述重写为下发拒绝与相关回执语义（对账分支删除）；0x7004 废弃保留（编号/名称/retryable 不变，状态 deprecated，新行为不再发送，接收端仍可识别历史码）。 | 2026-12-15 用户确认的套餐自助设计（设计 §§3–8）。 | 本修订随 `license.planService` 提案采纳落地：registry YAML 与 generated 产物由 Stage 30/50 在采纳后更新，本草案先行记录已确认语义。方法与 capability ID、bitOffset、fieldId、name、status/since 全部保持；三应答形态与响应线格式不变（形态③ 语义扩展）；0x1905 的 errors 不变。 |

## 附录 C. Registry 草案输入（已采纳定稿）

已采纳（2026-11-18）——以下为实际分配值，与 `contract/registry/domains/license/domain.yaml` 一致。

> 2026-12-15 修订（套餐自助）已采纳——本节已同步为当前分配值（`license.reconcile` errors `[SUCCESS, INVALID_ARGUMENT, BUSY, INTERNAL_ERROR, LICENSE_IDENTITY_INVALID, LICENSE_DEVICE_NOT_FOUND]`、`LICENSE_CREDENTIAL_STALE`（0x7003）描述删除对账分支、`LICENSE_DEVICE_DISABLED`（0x7004）状态 deprecated）。

```yaml
# contract/registry/domains/license/domain.yaml（节选——本 feature 部分，实际分配值）
methods:
  - id: 0x1903
    name: license.reconcile
    domain: license
    status: draft
    bitOffset: 2
    since: 1.0.0
    description: Reconcile the held credential on device online or reconnect. If the device is ahead, accept reissue at a strictly higher version without returning a credential; reject without changes if no higher version is representable.
    rpc_op: request_response
    request_schema: ReconcileParams
    response_schema: ReconcileResult
    recommended_encoding: [json]
    errors: [SUCCESS, INVALID_ARGUMENT, BUSY, INTERNAL_ERROR, LICENSE_IDENTITY_INVALID, LICENSE_DEVICE_NOT_FOUND]   # 上行限频 BUSY（0x0005）；0x7003/0x7004 已移除声明
  - id: 0x1905
    name: license.resolveCredential
    domain: license
    status: draft
    bitOffset: 4
    since: 1.0.0
    description: Pure pre-delivery version probe; returns the device-held version pair and never carries credential bytes.
    rpc_op: request_response
    request_schema: ResolveCredentialParams
    response_schema: ResolveCredentialResult
    recommended_encoding: [json]
    errors: [SUCCESS, INVALID_ARGUMENT, NOT_FOUND, LICENSE_DEVICE_NOT_FOUND]
capabilities:
  - id: 0x1903
    name: license.reconciliation
    domain: license
    status: draft
    since: 1.0.0
    description: Device persists the held credential version pair and reports it for reconciliation and pre-delivery probes.
    type: object
    schema: LicenseReconciliationCapabilities
types:
  ReconcileParams:
    kind: object
    fields:
      - id: 0x01
        name: deviceId
        type: string
        required: true
        max_length: 40
      - id: 0x02
        name: version
        type: LicenseVersionPair    # 共享 schema（域内单文件定义，§11 decided）
        required: false
  ReconcileResult:
    kind: object
    fields:
      - id: 0x01
        name: upToDate
        type: bool
        required: true
      - id: 0x03
        name: credential
        type: LicenseCredentialInfo
        required: false
      - id: 0x04
        name: reissueAccepted
        type: bool
        required: false
    retired_field_ids:
      - 0x02
  ResolveCredentialParams:
    kind: object
    fields:
      - id: 0x01
        name: deviceId
        type: string
        required: true
        max_length: 40
  ResolveCredentialResult:
    kind: object
    fields:
      - id: 0x01
        name: hasCredential
        type: bool
        required: true
      - id: 0x02
        name: version
        type: LicenseVersionPair
        required: false
  LicenseCredentialInfo:
    kind: object
    description: Shared credential object reused by license.reconcile result and license.credentialDelivery params.
    fields:
      - id: 0x01
        name: credentialId
        type: string
        required: true
        max_length: 36
      - id: 0x02
        name: authorityRevision
        type: uint32
        required: true
      - id: 0x03
        name: credentialGeneration
        type: uint32
        required: true
      - id: 0x04
        name: reason
        type: enum
        enum: [ISSUE, REVISE, REVOKE]
        required: true
      - id: 0x05
        name: cborBase64
        type: string
        required: true
        max_length: 87384         # 64KiB 工件 Base64（含填充）上限（2026-11-18 已确认）
  LicenseVersionPair:
    kind: object
    description: Shared version pair reused by reconcile params and the resolveCredential answer.
    fields:
      - id: 0x01
        name: authorityRevision
        type: uint32
        required: true
      - id: 0x02
        name: credentialGeneration
        type: uint32
        required: true
    retired_field_ids:
      - 0x03
  LicenseReconciliationCapabilities:
    kind: object
    fields:
      - id: 0x01
        name: persistentHeldVersion
        type: bool
        required: true
```
