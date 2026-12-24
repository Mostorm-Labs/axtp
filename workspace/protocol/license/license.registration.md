---
status: generated
contract: true
generated: true
domain: license
feature: license.registration
registry: contract/registry/domains/license/domain.yaml
lastReviewed: 2026-11-29
---

# license.registration

> Adoption note (2026-11-18): 已采纳写入 `contract/registry/domains/license/domain.yaml`（domain `0x19`）并于同日完成 Stage 50 生成刷新——IR 与 generated/mcp 产物已含本域全部事实（本草案 `status: generated`）。后续语义变更 MUST 走 `amend-adopted-protocol`。

**Registry item 分配**（本 feature 部分）：

| Registry item | New assignment | Binding |
|---|---|---|
| domain `license` | high_byte `0x19` | `contract/registry/core/domain_registry.yaml` |
| method `license.registerIdentity` | id `0x1901`, bitOffset `0`, since `1.0.0` | `contract/registry/domains/license/domain.yaml` |
| capability `license.registration` | id `0x1901` | 同上 |
| schema `RegisterIdentityResult` | fieldIds `0x01`–`0x03` | 同上 |
| schema `LicenseRegistrationCapabilities` | fieldId `0x01` | 同上 |
| vendor error `LICENSE_IDENTITY_INVALID` | id `0x7001`（domain: vendor） | `contract/registry/error/error_code.yaml` |
| vendor error `LICENSE_DEVICE_DISABLED` | id `0x7004`（domain: vendor；2026-12-15 起废弃保留，历史兼容） | `contract/registry/error/error_code.yaml` |

## 0. 速读结论

| 项目 | 内容 |
|---|---|
| 这个能力做什么 | 设备经云反连通道识别成功后向平台注册设备主体（幂等），返回注册结果与未收敛标志；注册不再触发授权签发——授权签发由设备上线的免费套餐评估与试用受理驱动（套餐自助见 `license.planService` 草案）。 |
| 当前状态 | generated（已写入 registry 并刷新到 generated 产物；2026-12-15 套餐自助修订已采纳落地） |
| 是否可直接实现 | 是。正式实现合同以 `contract/protocol/axtp.protocol.yaml` / `contract/generated/**` 为准。 |
| 主要交互 | RPC（设备→云调用；零自定义事件） |
| 是否使用 STREAM | 否 |
| Registry readiness | ready（registry + generated 均已刷新，validate/test 全绿；2026-11-29 amend（errors 声明、0x7001 四情形处置、新增 0x7004）已重新生成；2026-12-15 amend（注册不触发签发、errors 加 BUSY 移除 0x7004、0x7004 废弃保留、解除 0x7005 预留）已随套餐自助修订采纳重新生成） |
| Conformance | needed |
| 主要未决问题 | 无（OQ-1 helloSender 属 axtp 维护事项，不在本域范围）。 |

## 1. 功能说明

设备（接收桥 + 设备侧身份模块）经 `AXTP-WS-CLOUD-REVERSE` 通道反连、会话识别成功（`device.getInfo` 双态自报：未注册设备自报 identity_value〔128 位小写 hex P-256 公钥〕/ 已注册设备自报平台分配 deviceId）后，主动调用本方法完成设备主体注册。平台从连接上下文采纳自报值登记主体并（首次）**分配 deviceId**，返回注册结果与未收敛标志。**注册不触发授权签发**（2026-12-15 起）：设备上线触发云端免费套餐评估，授权签发由套餐状态（免费评估 / 试用受理）异步驱动，凭证经 `license.deliverCredential` 推送或后续 `license.reconcile` 取得。注册与工作空间归属解耦、与授权签发为独立记录的事实。2026-12-15 起本方法声明上行限频 `BUSY`（阈值部署确定），并移除已废弃 `0x7004` 的错误声明（历史兼容见 §8）。

公共 RPC envelope、错误约定与 schema 展开遵循 [Protocol Draft Conventions](../draft-conventions.md)。业务场景与协议覆盖分析见 [license-entitlement-lifecycle flow](../../flows/license-entitlement-lifecycle.md)；接口素材来源：上游业务规格（设备权益授权系统，平台侧特性规格）的设备通道方法契约；2026-12-15 修订素材来源：同期确认的套餐自助设计（`license.planService` 草案）。

> 方向术语：本文以「设备→云」描述调用方向。cloud-reverse 通道中设备为逻辑服务端（`contract/protocol/axtp.protocol.yaml:164-169`），设备→云调用为逻辑服务端发起的反向 Request；SDK 实装角色模型存在待裁决矛盾（flow OQ-1），方向建模见 §11。

## 2. 能力边界

| 类型 | 内容 |
|---|---|
| 包含 | 设备主体注册（幂等、采纳连接身份）、注册状态返回（REGISTERED / EXISTING）、未收敛标志（credentialPending）。 |
| 不包含 | 授权签发触发（2026-12-15 起由上线免费套餐评估与试用受理驱动，评估/试用语义归 `license.planService`，签发链路为平台内部）；凭证下发与回执（归 `license.credentialDelivery`）；对账与版本探测（归 `license.reconciliation`）；吊销与设备禁用/启用（平台内部与管理面操作，非协议面；设备级吊销为终态，管理面无恢复操作，平台也不提供设备间凭证迁移）。 |
| 数据面 | 所有操作均通过 RPC method 完成；本 feature 不定义 STREAM。 |

## 3. 方法 Methods

### 3.0 方法速览

| Method | 调用类型 | 用途 | Params Schema | Result Schema | 是否触发事件 | 状态 |
|---|---|---|---|---|---|---|
| `license.registerIdentity` | command | 设备主体注册（幂等，返回注册结果与未收敛标志；不触发签发） | `Empty`（已采纳，见 §11） | `RegisterIdentityResult` | 否 | draft |

### 3.1 `license.registerIdentity`

**用途**：识别成功后由设备调用，平台采纳连接上下文中的自报值（双态：未注册 = identity_value / 已注册 = 平台分配 deviceId）登记设备主体；新主体返回 REGISTERED 并由平台分配 deviceId，已注册主体幂等返回 EXISTING（恒返回同一 deviceId）。注册只登记主体并返回注册状态，不触发授权签发（2026-12-15 起：设备上线触发云端免费套餐评估，签发由套餐状态异步驱动）。

| 项 | 内容 |
|---|---|
| 调用类型 | command |
| Params Schema | `Empty`（已定案复用；空对象，演进预留——见 3.1.6 规则） |
| Result Schema | `RegisterIdentityResult` |
| 是否触发事件 | 否（零自定义事件，见 §4） |
| 幂等性 / 异步性 | 同步受理、幂等（identity_value 或 deviceId 命中恒返回同一 deviceId）；签发不由本方法触发——上线免费套餐评估与试用受理异步驱动，凭证勿在此同步等待 |
| 常见错误 | `LICENSE_IDENTITY_INVALID`（0x7001，按情形处置，见 §3.1.5 / §8）、`BUSY`（0x0005，上行限频）、`INTERNAL_ERROR`；`LICENSE_DEVICE_DISABLED`（0x7004）自 2026-12-15 起废弃保留、本方法不再声明（见 §8） |

#### 3.1.1 请求参数 Params：`Empty`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| （无业务字段） | — | — | — | — | 空对象。自报值恒取连接上下文（识别绑定的双态自报身份），请求不携带、也无法覆盖。已定案：复用已注册 `Empty` schema（§11 decided）。 |

#### 3.1.2 返回结果 Result：`RegisterIdentityResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `deviceId` | string | yes | `^axldev_[0-9a-f]{32}$`（40 字符） | none | **平台注册时分配**的设备主体标识（`axldev_`+32hex，注册响应返回）；设备 MUST 本地持久化该引用并在后续连接经 `identity.deviceId` 自报（非权威引用，权威身份 = identity_value 公钥）。 |
| `status` | string enum | yes | `REGISTERED` / `EXISTING` | none | 新注册（identity_value 首次采纳、平台分配 deviceId）/ 幂等命中（identity_value 或 deviceId 命中恒返回同一 deviceId，不产生重复主体）。 |
| `credentialPending` | bool | yes | true / false | none | 当前凭证尚未获确认或仍有变化待签时为 true（未收敛类别属平台内部口径、会随平台演进变化，协议面不枚举）——凭证经推送或后续对账取得；凭证已确认收敛时为 false。 |

#### 3.1.3 d block 示例

request:

```json
{
  "id": 101,
  "method": "license.registerIdentity",
  "params": {}
}
```

success:

```json
{
  "id": 101,
  "status": {
    "ok": true,
    "code": 0
  },
  "result": {
    "deviceId": "axldev_0123456789abcdef0123456789abcdef",
    "status": "REGISTERED",
    "credentialPending": true
  }
}
```

error（自报值双态格式均不匹配——终态错误示意）:

```json
{
  "id": 101,
  "status": {
    "ok": false,
    "code": 28673
  }
}
```

读法：`code: 28673` 即 `LICENSE_IDENTITY_INVALID`（**0x7001**，vendor 段，已采纳，见 §8）。该码覆盖四种情形、处置各不相同（见 §3.1.5）：仅双态正则均不匹配（identity_value `^[0-9a-f]{128}$` / deviceId `^axldev_[0-9a-f]{32}$`）为**终态错误**——设备侧视为致命错误、重建本地身份后重试；其余情形 MUST NOT 重建本地身份，也不是可原样重试的暂态错误。

#### 3.1.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| （无） | 本方法不触发任何自定义事件 | — | 未收敛信号由 `credentialPending` 表达；凭证到达经 `license.deliverCredential` 调用。 |

#### 3.1.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `LICENSE_IDENTITY_INVALID`（0x7001） | (a) 自报值双态正则（identity_value `^[0-9a-f]{128}$` / deviceId `^axldev_[0-9a-f]{32}$`）均不匹配；(b) 自报 deviceId 形态但平台无此设备（本地保存的注册引用陈旧或伪造，例如平台数据库重建过）；(d) identity_value 已映射非设备主体，或 deviceId 被非设备主体占用。 | (a) 终态：设备重建本地身份后重试，勿原样重试；(b) 设备丢弃本地保存的 deviceId 引用、改以 identity_value 重新注册，**不重建身份**；(d) 平台数据异常，设备侧无法处理。 |
| `BUSY`（0x0005） | 上行限频：每设备注册调用频次超过部署设定阈值。 | 可重试：按退避重试；限频拒绝不改变授权或交付状态。 |
| `INTERNAL_ERROR` | 平台内部错误。 | 稍后重试。 |
| `LICENSE_DEVICE_DISABLED`（0x7004）——**2026-12-15 起废弃保留** | （历史）设备主体被平台禁用。 | 历史语义不变（可恢复：保留本地身份、注册引用与已安装凭证，按退避重试）；新行为不再返回/声明该码（errors 声明移除），接收端仍可识别历史码（历史兼容，见 §8）。 |

该码的情形 (c)——请求 `deviceId` 与连接自报身份未解析到同一设备主体——只出现在 `license.reconcile` / `license.reportReceipt`，处置见 `license.reconciliation` §3.1.5 与 `license.credentialDelivery` §3.2.5。本方法 params 为空对象且全字段忽略，没有可校验的参数，不返回 `INVALID_ARGUMENT`。

#### 3.1.6 规则

- 识别成功是注册前置：连接识别由会话层 `device.getInfo` 完成（双态自报、识别层仅校验非空），身份未就绪的连接被断开重试属连接层正确行为，不构成本方法错误。
- responder MUST 忽略 params 全部字段（含未来扩展字段）——自报值恒以连接上下文为准，params 为纯演进预留，防参数层覆盖连接身份。
- 采纳校验为双态正则：匹配 identity_value `^[0-9a-f]{128}$` 且无既有映射 → 创建主体并由平台分配 deviceId（`axldev_`+32hex，响应返回）；匹配 deviceId `^axldev_[0-9a-f]{32}$` 或 identity_value 命中既有映射 → 幂等 EXISTING 恒返回**同一** deviceId（identity 重解析恒回同一主体；本地注册引用丢失的设备自报 identity_value 重解析即恢复）。
- 自报 deviceId 形态但平台不存在该设备（本地保存的注册引用陈旧或伪造，例如平台数据库重建过）→ 0x7001；设备 MUST 丢弃本地保存的 deviceId 引用、改以 identity_value 重新注册，MUST NOT 因此重建本地身份（重建身份即成为一台新设备，原凭证全部无法安装）。
- 注册幂等仅约束主体唯一（一 identity_value / deviceId 至多映射一个设备主体）；注册不触发任何授权签发（2026-12-15 起），签发由设备上线的免费套餐评估与试用受理驱动并自带幂等键（重放无害）。
- 权威态已吊销（REVOKED，设备级吊销）的主体重连注册：EXISTING 幂等命中，不恢复任何授权；设备级吊销为终态，管理面没有恢复操作（仅吊销单条授权时授权链与绑定不动，恢复权利需重新手动签发，会新建一条授权）。
- 注册不携带、也不推断工作空间归属；license 域零工作空间信息（试用申请等工作空间约束归 `license.planService` 草案）。
- 上行限频：每设备注册调用频次超过部署设定阈值时返回可重试 `BUSY`（0x0005）；阈值由部署确定，限频拒绝不改变授权或交付状态。

## 4. 事件 Events

本 feature 不定义任何自定义事件。状态与未收敛信号全部经 Request/Response 表达；凭证到达经 `license.deliverCredential` 云→设备调用承载。

设计约束（来自 flow §7）：licensing 域零自定义事件——SDK broker 对带点号的未注册事件名静默丢弃，事件通道不可依赖。

## 5. Capability

Capability name（候选）: `license.registration`。`[REVIEW-DRAFT]`

本方法为云侧实现（设备→云调用），capability 的设备侧语义为「设备完成识别后会主动发起注册」。OQ-5 已裁决（2026-11-18）：按业务域登记方法、不加「实现方」标注位；capability 维持设备侧声明，云侧实现方法不设 capability（见 §11）。

| 能力字段 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `capability` | string | yes | fixed `license.registration` | none | capability 名称。 |
| `deviceIdFormat` | string | yes | 双态格式声明：identity_value `^[0-9a-f]{128}$` / deviceId `^axldev_[0-9a-f]{32}$` | none | 设备自报值的双态格式声明（采纳校验口径：未注册自报 identity_value、已注册自报平台分配 deviceId）。 |

## 6. 字段 / Schemas

简单 feature：字段表已在方法小节直接展开，本章仅保留索引。

| Schema | 用途 | 定义位置 |
|---|---|---|
| `Empty` | 注册请求空对象（复用已注册 Empty schema） | §3.1.1 |
| `RegisterIdentityResult` | 注册应答（deviceId / status / credentialPending） | §3.1.2 |

## 7. 交互流程示例 Flow Examples

```text
设备本地生成身份密钥对（对外仅 identity_value = 128hex P-256 公钥）
→ 反连 + 会话握手 + device.getInfo 识别（双态自报，会话层，generated 事实）
→ 设备调用 license.registerIdentity（空 params，自报值取连接上下文）
← REGISTERED（含平台分配 deviceId，设备持久化）/ EXISTING + credentialPending
（设备上线触发云端免费套餐评估 → 签发由套餐状态异步驱动【2026-12-15 起，注册不触发签发】
 → 凭证经 license.deliverCredential 推送，见 license.credentialDelivery 草案）
```

## 8. 错误

| 错误 | 适用场景 | 说明 |
|---|---|---|
| `LICENSE_IDENTITY_INVALID` | 自报值无法被平台采纳，覆盖四种情形：(a) 双态正则（identity_value `^[0-9a-f]{128}$` / deviceId `^axldev_[0-9a-f]{32}$`）均不匹配——终态，设备重建本地身份后重试；(b) 自报 deviceId 平台未知——设备丢弃本地保存的 deviceId 引用、以 identity_value 重新注册，保留本地身份；(c) `reconcile` / `reportReceipt` 的请求 deviceId 与连接身份未解析到同一设备主体——设备重新 `registerIdentity` 取回 deviceId，保留本地身份与已安装凭证；(d) identity_value 或 deviceId 被非设备主体占用——平台数据异常。仅 (a) 为终态，其余情形 MUST NOT 重建本地身份。 | **已采纳：0x7001**（domain: vendor，`contract/registry/error/error_code.yaml`，2026-11-18；2026-11-19 修正为双态正则 + 占用语义；2026-11-29 扩为四情形处置语义；specs/30-registry.md vendor 段使用规则已同步登记）。 |
| `LICENSE_DEVICE_DISABLED` | 设备主体被平台禁用（历史：`registerIdentity` / `reportReceipt` / `reconcile` 曾共用）。可恢复：设备保留本地身份、注册引用与已安装凭证，按退避间隔重试；平台重新启用后即恢复。 | **已采纳：0x7004**（domain: vendor，`contract/registry/error/error_code.yaml`，2026-11-29 amend；`retryable: true`）。**2026-12-15 起废弃保留**：编号、名称与 `retryable: true` 不变，状态改 deprecated 并注明历史含义——既有新行为不再发送，接收端仍可识别历史码；三个设备方法的 errors 声明移除该码（registry 已随套餐自助修订更新）。不复用 common `PERMISSION_DENIED`（mvp，`retryable: false`，表达不可恢复的权限拒绝）。 |

其余上游候选码不进本提案（处置口径，另两份草案 §8 同引）：

| 候选码（上游提案） | 处置 | 理由 |
|---|---|---|
| `LICENSE_NOT_ENTITLED`（上游候选编号 0x7004） | 不注册 | 正常流不出现（无有效授权时不会到达方法语义层）。0x7004 已于 2026-11-29 分配给 `LICENSE_DEVICE_DISABLED`；该候选如需表达须另行提案取新码位。 |
| `LICENSE_RATE_LIMITED`（0x7005） | 不注册；**0x7005 预留已于 2026-12-15 解除**——该码位已由 `license.planService` 启用为 `LICENSE_DEVICE_NOT_BOUND`（已采纳） | 上游定案 D2S responder 不加独立限流（千级设备并发上线为合法场景，重放幂等无危害）；七个上行方法（`registerIdentity` / `reportReceipt` / `reconcile` / `applyTrial` / `getCurrentPlan` / `requestTrialExpiryReminder` / `getTrialStatus`）的上行限频由已采纳通用码 `BUSY`（0x0005，可重试）承载，阈值部署确定。 |
| `LICENSE_INTERNAL`（0x7006） | 不注册；**0x7006 码位已由 `license.planService` 启用为 `LICENSE_TRIAL_ALREADY_USED`**（2026-12-24 起废弃保留，不复用） | 复用共享 `INTERNAL_ERROR`（0x000E）。 |

## 9. Legacy 映射

暂无（legacy SN 桥接体系已废除，见 flow 速读结论）。

## 10. 测试重点与采纳风险

| 类型 | 要点 |
|---|---|
| registry readiness | adopted + amended——已写入 `contract/registry/domains/license/domain.yaml`（0x1901）与 `error_code.yaml`（0x7001、0x7004），domain 0x19 已注册；2026-11-19 amend（deviceId 平台分配/双态）、2026-11-29 amend（errors 声明、0x7001 四情形、新增 0x7004）已刷新 generated；2026-12-15 amend（注册不触发签发、errors 加 BUSY 移除 0x7004、0x7004 废弃保留）已随套餐自助修订采纳重新生成。 |
| conformance focus | 幂等（重复注册不产生重复主体、identity 重解析恒回同一主体）、params 全字段忽略（连接身份不可被参数覆盖；旧 extra fields 仍忽略）、注册不触发签发（上线免费套餐评估驱动）、吊销主体重注册不恢复授权、上行限频 BUSY。 |
| happy path | 首次注册（自报 identity_value）返回 REGISTERED + 平台分配 deviceId + credentialPending=true；重连再注册（自报 deviceId 或 identity_value）返回 EXISTING 同一 deviceId。 |
| boundary case | 非 axlic 客户端自报任意非空串：识别成功但注册恒拒（双态正则均不匹配，终态 0x7001）——「识别成功 × 采纳永拒」组合失效模式的契约出口。 |
| error case | 格式不符终态拒绝（重建本地身份）；自报 deviceId 平台未知（丢弃本地引用、以 identity_value 重新注册，不重建身份）；上行限频（可重试 BUSY）；0x7004 为废弃保留的历史码，新行为不再返回。 |
| compatibility | 仅 JSON 编码（cloud-reverse 通道）；TLV 为演进；0x7004 历史兼容（接收端仍可识别）。 |

## 11. 待确认问题

| 问题 | 影响 | 当前建议 | 状态 |
|---|---|---|---|
| 专属错误码落位：vendor 段（上游提案 0x7001–0x7006）还是复用共享错误码？ | registry | **已裁决：vendor 段**——specs/30-registry.md vendor 段使用规则已登记；0x7001 已采纳 | decided（2026-11-18 用户裁决）`[REVIEW-OK]` |
| 空 params 复用已注册 `Empty` schema，还是定义 feature 专属空 params（演进预留语义入 schema）？ | schema | **已裁决：复用 `Empty`**——「忽略全部字段」由方法规则层承载（§3.1.6） | decided（2026-11-18）`[REVIEW-OK]` |
| 云侧实现方法的 capability 表达（设备声明注册意愿 vs 云声明受理能力）与双向 RPC 的 registry 建模 | registry / capability | **已裁决：按业务域登记方法，不加「实现方」标注位**——capability 维持设备侧声明（本 feature 的 `license.registration` 为设备侧行为声明），云侧实现方法不设 capability；随 flow OQ-5 关闭 | decided（2026-11-18）`[REVIEW-OK]` |
| 与既有 `workspace/protocol/system/system.license.md` 草案的命名冲突处置（泛型配置 CRUD 语义 vs 设备授权链语义） | registry / 命名治理 | **已裁决：新 license 域定案（Stage 30 采纳）时将旧草案标记 superseded**；本轮仅记录决定 | decided（执行时点 = Stage 30）`[REVIEW-OK]` |
| cloud-reverse 角色模型矛盾（协议 IR helloSender=Device vs SDK 实装）对方向描述的影响 | spec 一致性 | 不阻塞本草案；以 flow OQ-1 裁决为准，必要时 `amend-adopted-protocol` | open（axtp 维护事项） |
| 方法命名与上游契约一致性（`license.registerIdentity`） | 跨仓对齐 | 保持同名对齐（上游平台已按此实现） | decided（2026-11-18 用户确认）`[REVIEW-OK]` |
| 设备主体被平台禁用时用哪个错误码表达：复用 common `PERMISSION_DENIED`（mvp，`retryable: false`）还是新增 license 专用码？ | registry / 错误语义 | **已裁决：新增 vendor 码 `LICENSE_DEVICE_DISABLED`（0x7004，`retryable: true`）**——禁用是可恢复状态，与不可重试的权限拒绝语义不同；平台侧禁用场景的返回码随之切到 0x7004。**2026-12-15 起该码废弃保留**（编号/名称/retryable 不变，状态 deprecated，新行为不再发送，接收端仍可识别历史码），三个设备方法的 errors 声明移除该码 | decided（2026-11-29 用户裁决；2026-12-15 套餐自助设计确认废弃保留）`[REVIEW-OK]` |
| 注册是否继续作为授权签发的触发点？ | 语义 / 套餐模型 | **已裁决：否**——注册只登记主体并返回注册结果；设备上线触发云端免费套餐评估，签发由套餐状态（免费评估 / 试用受理）异步驱动（套餐查询与试用申请见 `license.planService` 草案）；`credentialPending` 语义收窄为「当前凭证尚未获确认或仍有变化待签」 | decided（2026-12-15 套餐自助设计确认）`[REVIEW-OK]` |
| 上行限频错误码：新候选 `LICENSE_RATE_LIMITED`（0x7005）还是复用通用码？ | registry / 错误语义 | **已裁决：复用通用 `BUSY`（0x0005，可重试）**——七个上行方法（`registerIdentity` / `reportReceipt` / `reconcile` / `applyTrial` / `getCurrentPlan` / `requestTrialExpiryReminder` / `getTrialStatus`）声明限频；阈值部署确定；0x7005 预留解除、由 `license.planService` 提案启用为 `LICENSE_DEVICE_NOT_BOUND` | decided（2026-12-15 套餐自助设计确认）`[REVIEW-OK]` |

## 修订记录

| 日期 | 变更 | 理由 / 来源 | 兼容性决策 |
|---|---|---|---|
| 2026-11-18 | 初版采纳（0x1901 / capability 0x1901 / vendor 0x7001），随 v0.19.0 生成发布。 | Stage 30 采纳。 | — |
| 2026-11-19 | deviceId 产生方修正：设备本地产生（`dev_`+32hex、36 字符）→ **平台注册时分配**（`^axldev_[0-9a-f]{32}$`、40 字符、设备 MUST 持久化、非权威引用）；设备对外身份 = identity_value（`^[0-9a-f]{128}$` P-256 公钥）；device.getInfo 双态自报；0x7001 改双态正则 + identity_value 占用语义；`deviceIdFormat` 改双态格式声明（max_length 32→64）。 | 同步上游设备身份定案（flow OQ-7）。 | draft 状态下 breaking correction——id/fieldId/bitOffset/name/status/since 全部保持；YAML 仅改 max_length 与 description；generated 产物经 Stage 50 重新生成。 |
| 2026-11-29 | ① `license.registerIdentity` 的 errors 改为 `[SUCCESS, INTERNAL_ERROR, LICENSE_IDENTITY_INVALID, LICENSE_DEVICE_DISABLED]`（移除平台不返回的 `INVALID_ARGUMENT`、`UNAVAILABLE`）；② 0x7001 说明扩为四情形处置语义——仅双态格式均不匹配为终态，自报 deviceId 平台未知、对账/回执 deviceId 与连接身份不一致均 MUST NOT 重建本地身份；③ 新增 vendor 错误 `LICENSE_DEVICE_DISABLED`（0x7004，`retryable: true`）承载可恢复的设备禁用；④ `credentialPending` 说明不再枚举平台内部未收敛类别；⑤ 错误示例改用已采纳数值码；⑥ 明确设备级吊销为终态、无恢复与换绑操作。 | 同步上游平台 license 实现的现行口径。 | draft 状态下修正。方法与 capability ID、bitOffset、fieldId、name、status/since 全部保持，既有错误码取值不变，仅新增 0x7004；generated 产物经 Stage 50 重新生成。 |
| 2026-12-15 | ① 注册不再触发授权签发：签发改由设备上线的免费套餐评估与试用受理驱动（套餐查询与试用申请见新草案 `license.planService`）；`credentialPending` 说明同步为「当前凭证尚未获确认或仍有变化待签」；② errors 声明目标改为 `[SUCCESS, INTERNAL_ERROR, LICENSE_IDENTITY_INVALID, BUSY]`（新增上行限频 `BUSY` 0x0005，移除 0x7004；不加 `INVALID_ARGUMENT`，params 全字段忽略语义不变）；③ `LICENSE_DEVICE_DISABLED`（0x7004）废弃保留：编号、名称与 `retryable: true` 不变，状态改 deprecated 并注明历史含义，新行为不再发送，接收端仍可识别历史码；④ 解除 0x7005「码位保留」处置：该码位由 `license.planService` 提案启用为 `LICENSE_DEVICE_NOT_BOUND`（候选待采纳）。 | 2026-12-15 用户确认的套餐自助设计（设计 §§3–8）。 | 本修订随 `license.planService` 提案采纳落地：registry YAML 与 generated 产物由 Stage 30/50 在采纳后更新，本草案先行记录已确认语义。方法与 capability ID、bitOffset、fieldId、name、status/since 全部保持；`LICENSE_DEVICE_DISABLED` 编号与 `retryable: true` 保持、仅状态改 deprecated。 |

## 附录 C. Registry 草案输入（已采纳定稿）

已采纳（2026-11-18）——以下为实际分配值，与 `contract/registry/domains/license/domain.yaml` 一致。

> 2026-12-15 修订（套餐自助）已采纳——本节已同步为当前分配值（`license.registerIdentity` errors `[SUCCESS, BUSY, INTERNAL_ERROR, LICENSE_IDENTITY_INVALID]`、`LICENSE_DEVICE_DISABLED`（0x7004）状态 deprecated；新 feature 条目见 `license.planService` 附录 C）。

```yaml
# contract/registry/domains/license/domain.yaml（节选——本 feature 部分，实际分配值）
methods:
  - id: 0x1901
    name: license.registerIdentity
    domain: license
    status: draft
    bitOffset: 0
    since: 1.0.0
    description: Return the deviceId and registration status for the device resolved from the dual-form connection identity (idempotent). Ignores request fields and does not trigger plan issuance.
    rpc_op: request_response
    request_schema: Empty            # 复用已注册 Empty（§11 decided）
    response_schema: RegisterIdentityResult
    recommended_encoding: [json]     # cloud-reverse 通道仅 JSON；TLV 为演进
    errors: [SUCCESS, BUSY, INTERNAL_ERROR, LICENSE_IDENTITY_INVALID]   # 0x7001（domain: vendor）；上行限频 BUSY（0x0005）；0x7004 已移除声明
capabilities:
  - id: 0x1901
    name: license.registration
    domain: license
    status: draft
    since: 1.0.0
    description: Device registers its identity after successful connection identification and accepts credentials that the platform issues asynchronously from its online plan evaluation.
    type: object
    schema: LicenseRegistrationCapabilities
types:
  RegisterIdentityResult:
    kind: object
    fields:
      - id: 0x01
        name: deviceId
        type: string
        required: true
        max_length: 40
      - id: 0x02
        name: status
        type: enum
        enum: [REGISTERED, EXISTING]
        required: true
      - id: 0x03
        name: credentialPending
        type: bool
        required: true
  LicenseRegistrationCapabilities:
    kind: object
    fields:
      - id: 0x01
        name: deviceIdFormat
        type: string
        required: true
        max_length: 64
```
