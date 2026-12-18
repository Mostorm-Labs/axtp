---
status: generated
contract: true
generated: true
domain: license
feature: license.planSelfService
registry: contract/registry/domains/license/domain.yaml
lastReviewed: 2026-12-18
---

# license.planSelfService

> Adoption note (2026-12-15): 已按 2026-12-15 用户确认的套餐自助设计采纳写入 `contract/registry/domains/license/domain.yaml`（domain `0x19`）与 `contract/registry/error/error_code.yaml`（vendor `0x7005`–`0x7007`），并于同日完成 Stage 50 生成刷新——IR 与 generated/mcp 产物已含本 feature 全部事实（本草案 `status: generated`）。后续语义变更 MUST 走 `amend-adopted-protocol`。

**Registry item 分配**（截至 2026-12-18）：

| Registry item | Assignment | Binding |
|---|---|---|
| method `license.applyTrial` | id `0x1906`, bitOffset `5`, since `1.0.0` | `contract/registry/domains/license/domain.yaml` |
| method `license.getCurrentPlan` | id `0x1907`, bitOffset `6`, since `1.0.0` | 同上 |
| method `license.requestTrialExpiryReminder` | id `0x1908`, bitOffset `7`, since `1.0.0` | 同上 |
| schema `RequestTrialExpiryReminderResult` | fieldId `0x01` | 同上 |
| capability `license.planSelfService` | id `0x1904`（capability 独立编号空间，与 method `0x1904` 无冲突） | 同上 |
| schema `ApplyTrialResult` | fieldIds `0x01`–`0x03` | 同上 |
| schema `GetCurrentPlanResult` | fieldIds `0x01`–`0x07` | 同上 |
| schema `LicensePlanSummary` | fieldIds `0x01`–`0x05` | 同上 |
| schema `LicensePlanSelfServiceCapabilities` | fieldIds `0x01`–`0x03` | 同上 |
| vendor error `LICENSE_DEVICE_NOT_BOUND` | id `0x7005`（domain: vendor） | `contract/registry/error/error_code.yaml` |
| vendor error `LICENSE_TRIAL_ALREADY_USED` | id `0x7006`（domain: vendor） | 同上 |
| vendor error `LICENSE_PLAN_UNAVAILABLE` | id `0x7007`（domain: vendor） | 同上 |
| vendor error `LICENSE_TRIAL_REMINDER_NOT_ELIGIBLE` | id `0x7008` | 同上 |
| vendor error `LICENSE_ADMIN_EMAIL_UNAVAILABLE` | id `0x7009` | 同上 |

## 0. 速读结论

| 项目 | 内容 |
|---|---|
| 这个能力做什么 | 设备本机经同一云反连 `APP_READY` 会话查询当前套餐（实时求值）、申请终身一次的试用期，并可由用户主动请求平台邮件提醒空间管理员；云端按当前会话可信绑定的设备求值套餐与受理试用，凭证仍经既有下发与对账收敛。 |
| 当前状态 | generated（已采纳写入 registry 并刷新到 generated 产物，2026-12-18） |
| 是否可直接实现 | 是。正式实现合同以 `contract/protocol/axtp.protocol.yaml` / `contract/generated/**` 为准。 |
| 主要交互 | RPC（设备→云调用，三个方法均须显式 `m.dst` 定向云服务 Endpoint；零自定义事件） |
| 是否使用 STREAM | 否 |
| Registry readiness | ready（已采纳写入 registry 并随 Stage 50 刷新 generated） |
| Conformance | needed（一致性用例另行登记，本草案不声明运行时结论） |
| 主要未决问题 | 无协议事实未决；真机/SDK 门槛与部署前置见 §3.1.6 / §10，不属于本草案可静态验证的事实。 |

## 1. 功能说明

设备（接收桥 + 设备侧身份模块）在既有 `AXTP-WS-CLOUD-REVERSE` 反连会话进入 `APP_READY` 后，经本 feature 的三个方法查询当前套餐、申请试用及请求到期提醒。云端从**当前会话可信绑定的设备**取得调用身份（不收目标参数），实时按 `TRIAL > FREE > NONE` 求值套餐；试用受理终身一次、按事务提交即成功，凭证签发与交付仍由既有 `license.deliverCredential` / `license.reconcile` 链路收敛。本 feature 不引入新凭证格式、新事件或新的凭证存储结构，提醒去重与邮件任务由平台内部持久化；`NONE` 与无期限字段以显式 `null` 表达。

公共 RPC envelope、错误约定与 schema 展开遵循 [Protocol Draft Conventions](../draft-conventions.md)。既有授权生命周期（上线、注册、下发、回执、对账）见 [license-entitlement-lifecycle flow](../../flows/license-entitlement-lifecycle.md) 与同目录其余三篇 license 草案；本草案定义套餐查询、试用申请与用户主动发起的试用到期提醒。

> 方向与寻址：cloud-reverse 通道中设备为逻辑服务端、云为逻辑客户端，二者均可在 `APP_READY` 会话发起 Request。Request 缺省 `m.dst` 指向当前会话的逻辑服务端（即设备），因此本 feature 的**设备→云 RPC 必须显式设置 `m.dst` 为云服务 Endpoint ID**；设备由可信服务配置取得该 ID（云端按 `specs/20-core.md` 的稳定 `service:<namespace>:<stableResourceId>` 端点标识规则或既有已配置的 opaque Endpoint ID 声明，配置值与云声明一致），**缺少该 ID 时禁止回退默认路由**。不新增发现字段，不从 `sid` 或未经验证的对端声明推导目标。既有方法的寻址合同不改。

## 2. 能力边界

| 类型 | 内容 |
|---|---|
| 包含 | 套餐实时查询（`TRIAL > FREE > NONE` + 试用历史 + 求值时间）、试用申请（终身一次、幂等受理、月末收敛的 3 个日历月有效期）、凭证未收敛标志（credentialPending）、试用到期邮件提醒、设备侧套餐自助能力声明。 |
| 不包含 | 凭证签发/下发/回执/对账（归既有三个 license feature，链路复用不改线格式）；权益判定本身（设备内部，依据已安装凭证）；工作空间绑定与管理（设备须已绑定工作空间方可申请试用，绑定行为非本 feature）；试用撤销、套餐目录与定价管理（管理面）。 |
| 数据面 | 所有操作均通过 RPC method 完成；本 feature 不定义 STREAM，零自定义事件。 |

## 3. 方法 Methods

### 3.0 方法速览

| Method | 调用类型 | 用途 | Params Schema | Result Schema | 是否触发事件 | 状态 |
|---|---|---|---|---|---|---|
| `license.applyTrial` | command | 申请终身一次的设备试用期（受理即按 3 个日历月生效） | `Empty`（封闭空参数，见 §3.1.6） | `ApplyTrialResult` | 否 | draft |
| `license.getCurrentPlan` | query | 实时查询当前套餐与试用历史 | `Empty`（封闭空参数，见 §3.2.6） | `GetCurrentPlanResult` | 否 | draft |
| `license.requestTrialExpiryReminder` | command | 用户请求平台邮件提醒空间管理员 | `Empty`（封闭空参数） | `RequestTrialExpiryReminderResult` | 否 | draft |

三个方法均：`rpc_op: request_response`、`since: 1.0.0`、推荐编码仅 JSON（cloud-reverse 通道）、建议超时 10 秒、只声明上行限频 `BUSY`（见 §8）。调用身份恒为当前会话可信绑定的设备，方法不携带目标参数。

### 3.1 `license.applyTrial`

**用途**：设备为当前会话可信绑定的设备主体申请试用期；云端校验会话设备与资格后受理（终身一次），按生效 UTC 时刻加 3 个日历月设定有效期，凭证异步签发并经既有交付/对账链路收敛。

| 项 | 内容 |
|---|---|
| 调用类型 | command |
| Params Schema | `Empty`（封闭空参数：缺席或 `{}` 合法，其余拒绝——见 §3.1.6） |
| Result Schema | `ApplyTrialResult` |
| 是否触发事件 | 否（零自定义事件，见 §4） |
| 幂等性 / 异步性 | 每设备终身一次；并发申请不能多发；已处于试用有效期内重复申请返回 ALREADY_ACTIVE 且不改变起止时间；凭证签发/交付异步完成，受理事务提交即应答成功 |
| 建议超时 | 10 秒 |
| 常见错误 | `INVALID_ARGUMENT`（params 非空）、`BUSY`（上行限频）、`INTERNAL_ERROR`、`SEC_AUTH_REQUIRED`（会话有效但无可信设备绑定）、`LICENSE_IDENTITY_INVALID`、`LICENSE_DEVICE_NOT_FOUND`、`LICENSE_DEVICE_NOT_BOUND` / `LICENSE_TRIAL_ALREADY_USED` / `LICENSE_PLAN_UNAVAILABLE`（试用业务拒绝，见 §8） |

#### 3.1.1 请求参数 Params：`Empty`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| （无业务字段） | — | — | — | — | 封闭空参数：发送方使用 `{}`，接收方也接受未携带 `params` 的请求；其余取值按 §3.1.6 在裁剪前原样拒绝。调用设备恒取当前会话可信绑定，不设目标参数。 |

#### 3.1.2 返回结果 Result：`ApplyTrialResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `outcome` | string enum | yes | `GRANTED` / `ALREADY_ACTIVE` | none | 首次受理（事务提交即成功，之后等待凭证收敛）/ 已处于试用有效期内（起止时间不变）。 |
| `plan` | `LicensePlanSummary` | yes | 见 §6.2 | none | 受理/在效的试用套餐摘要；本方法返回的 `planKind` 恒为 `TRIAL`。 |
| `credentialPending` | bool | yes | true / false | none | true = 凭证签发或交付仍未收敛（随后经既有 `license.deliverCredential` 推送或 `license.reconcile` 对账取得）；凭证已确认收敛为 false。 |

#### 3.1.3 d block 示例

request:

```json
{
  "id": 101,
  "method": "license.applyTrial",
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
    "outcome": "GRANTED",
    "plan": {
      "planKind": "TRIAL",
      "planCode": "trial-3m",
      "planName": "标准试用（3 个日历月）",
      "effectiveAt": "2026-12-15T08:00:00Z",
      "expiresAt": "2027-03-15T08:00:00Z"
    },
    "credentialPending": true
  }
}
```

读法：试用有效期 = 生效 UTC 时刻 + 3 个日历月（本例 2026-12-15 → 2027-03-15）；`credentialPending=true` 表示凭证尚未收敛，设备勿同步等待，等推送或主动对账。失败响应无 `result`，按 §8 错误表返回数值码。

#### 3.1.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| （无） | 本方法不触发任何自定义事件 | — | 受理结果由本方法同步应答；凭证到达经既有 `license.deliverCredential` 承载，未收敛可经 `license.reconcile` 主动收敛。 |

#### 3.1.5 错误

失败响应恒为 `status.ok=false` + 注册表数值码 + 无 `result`；设备按错误码本地化，诊断文本与到期时间不是失败响应的线合同，不新增必需 status 扩展。

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `INVALID_ARGUMENT`（0x000A） | `d.params` 为非空对象、标量、数组或 `null`（缺席或 `{}` 合法，裁剪前校验）。 | 单次 RPC 拒绝；消息不被标为解码失效，会话保持；设备不得先假设字段被忽略而重发非空 params。 |
| `SEC_AUTH_REQUIRED`（0x1401） | 会话有效但没有可信设备绑定（云端无法把本会话归属于一个已信任的设备主体）。 | 部署/绑定问题，重试无意义；先恢复设备绑定再调用。 |
| `LICENSE_IDENTITY_INVALID`（0x7001） | 有可信绑定但 license 身份不符合采纳规则。 | 同既有处置（见 `license.registration` §3.1.5），MUST NOT 重建本地身份的情形照旧。 |
| `LICENSE_DEVICE_NOT_FOUND`（0x7002） | 已确定设备但其授权主体记录不存在（平台数据异常，与「未绑定工作空间」的 0x7005 区分）。 | 记录诊断，稍后重试。 |
| `LICENSE_DEVICE_NOT_FOUND` 与 `SEC_AUTH_REQUIRED` 的分层 | 未进入 `APP_READY` 或 `sid` 无效由核心会话层拒绝，不经本方法映射；三层身份错误以上两行为准，不混用。 | — |
| `LICENSE_DEVICE_NOT_BOUND`（0x7005） | 设备主体未绑定工作空间。 | 固定业务拒绝：不创建记录、不消耗资格；绑定工作空间后可再申请。 |
| `LICENSE_TRIAL_ALREADY_USED`（0x7006） | 本设备试用资格已消耗（试用已到期或被撤销）。 | 固定业务拒绝：终身一次资格已用尽，不随套餐状态恢复。 |
| `LICENSE_PLAN_UNAVAILABLE`（0x7007） | 套餐未初始化或相关目录项已退休。 | 固定业务拒绝：等待运营配置；不消耗资格。 |
| `BUSY`（0x0005） | 上行限频：每设备调用超过部署设定的频次阈值。 | 可重试：按退避重试；限频拒绝不改变试用资格、签发或交付状态。 |
| `INTERNAL_ERROR`（0x000E） | 平台内部错误。 | 稍后重试。 |

#### 3.1.6 规则

- 试用终身一次：资格按设备主体记录；并发申请不能多发，已处于试用有效期内的重复申请返回 `ALREADY_ACTIVE` 且不改变既有起止时间。
- 有效期计算：首次试用按生效 UTC 时刻加 3 个日历月；目标月缺少原日期时取该月最后一日（月末收敛），时分秒保留。时间为 RFC 3339 UTC 整秒。
- 事务提交即成功：`GRANTED` 应答时试用记录已提交；凭证尚未收敛时 `credentialPending=true`，随后经既有交付/对账链路收敛。
- 三种业务拒绝（0x7005 / 0x7006 / 0x7007）均为固定码、不可重试（`retryable: false`），拒绝不创建记录、不消耗资格。
- 上行限频：每设备调用频次超过部署设定阈值时返回可重试 `BUSY`；阈值由部署确定，不引入新错误码。
- 封闭空参数（本方法专用，裁剪前校验）：服务端先按 capability/profile 策略判定本方法可用，不可用时回 `NOT_SUPPORTED` 或 `RPC_METHOD_NOT_FOUND`、不进入本检验；方法可用且会话及 RPC 封装已合法解析后，在过滤或转换字段前检验原始 JSON `d.params`——只有**缺席或空对象**合法；非空对象、标量、数组或 `null` 返回 `INVALID_ARGUMENT`，不能先裁剪再验。该规则让方法拒绝一次可解析的 RPC：不将 message 标为解码失效，不关闭会话。此规则仅当方法明文采用封闭空参数合同且只推荐 JSON 时启用；默认 `Empty` 语义与其他方法的未知可选字段跳过规则不变。
- 设备侧声明：`license.planSelfService` capability 是设备侧功能声明，不作为云端支持或授权的证明；上线前须验证实际 SDK 支持该调用方向与 `m.dst` 寻址（见 §10 真机门槛）。

### 3.2 `license.getCurrentPlan`

**用途**：设备实时查询当前会话可信绑定设备的当前套餐（`TRIAL > FREE > NONE`）、试用历史与求值时间；不读缓存、不回传权益列表。

| 项 | 内容 |
|---|---|
| 调用类型 | query |
| Params Schema | `Empty`（封闭空参数：缺席或 `{}` 合法，其余拒绝——见 §3.2.6） |
| Result Schema | `GetCurrentPlanResult` |
| 是否触发事件 | 否（零自定义事件，见 §4） |
| 幂等性 / 异步性 | 同步应答、无副作用；应答时按当前状态实时求值，两次调用结果可随台账演进不同 |
| 建议超时 | 10 秒 |
| 常见错误 | `INVALID_ARGUMENT`（params 非空）、`BUSY`（上行限频）、`INTERNAL_ERROR`、`SEC_AUTH_REQUIRED`（会话有效但无可信设备绑定）、`LICENSE_IDENTITY_INVALID`、`LICENSE_DEVICE_NOT_FOUND`（分层同 §3.1.5） |

#### 3.2.1 请求参数 Params：`Empty`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| （无业务字段） | — | — | — | — | 封闭空参数：发送方使用 `{}`，接收方也接受未携带 `params` 的请求；其余取值按 §3.2.6 在裁剪前原样拒绝。调用设备恒取当前会话可信绑定，不设目标参数。 |

#### 3.2.2 返回结果 Result：`GetCurrentPlanResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `planKind` | string enum | yes | `NONE` / `FREE` / `TRIAL` | none | 当前套餐档位：实时按 `TRIAL > FREE > NONE` 求值（试用在效 > 有效免费 > 无套餐）。 |
| `planCode` | string | yes | ≤ 64 字符；`NONE` 时为 `null` | none | 套餐代码；仅 `NONE` 为 `null`。 |
| `planName` | string | yes | ≤ 200 字符；`NONE` 时为 `null` | none | 套餐显示名；仅 `NONE` 为 `null`。 |
| `effectiveAt` | string | yes | RFC 3339 UTC 整秒，≤ 32 字符；`NONE` 时为 `null` | none | 当前套餐生效时刻；仅 `NONE` 为 `null`。 |
| `expiresAt` | string | yes | RFC 3339 UTC 整秒，≤ 32 字符；可空 | none | 套餐到期时刻；仅 `TRIAL` 非空（`FREE` 恒为 `null`，无期限；`NONE` 为 `null`）。 |
| `trialClaimed` | bool | yes | true / false | none | 本设备试用资格是否已消耗（true 含已到期与已撤销的试用）。 |
| `evaluatedAt` | string | yes | RFC 3339 UTC 整秒，≤ 32 字符 | none | 本次求值时刻（应答时实时求值）。 |

`null` 在 JSON 中显式存在，不能省略字段：可空字段在 `NONE` / 无期限场景必须写出 `"field": null`。

#### 3.2.3 d block 示例

request:

```json
{
  "id": 102,
  "method": "license.getCurrentPlan",
  "params": {}
}
```

success:

```json
{
  "id": 102,
  "status": {
    "ok": true,
    "code": 0
  },
  "result": {
    "planKind": "TRIAL",
    "planCode": "trial-3m",
    "planName": "标准试用（3 个日历月）",
    "effectiveAt": "2026-12-15T08:00:00Z",
    "expiresAt": "2027-03-15T08:00:00Z",
    "trialClaimed": true,
    "evaluatedAt": "2026-12-15T08:00:01Z"
  }
}
```

变体（无套餐，必传 `null` 显式出现）：

```json
{
  "id": 102,
  "status": {
    "ok": true,
    "code": 0
  },
  "result": {
    "planKind": "NONE",
    "planCode": null,
    "planName": null,
    "effectiveAt": null,
    "expiresAt": null,
    "trialClaimed": false,
    "evaluatedAt": "2026-12-15T08:00:01Z"
  }
}
```

读法：第一个成功应答为试用在效时。仅 `planKind=NONE` 时 `planCode` / `planName` / `effectiveAt` 为 `null`；`expiresAt` 仅 `TRIAL` 非空（`FREE` 无期限恒为 `null`）。失败响应无 `result`，按 §8 错误表返回数值码。

#### 3.2.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| （无） | 本方法不触发任何自定义事件 | — | 套餐变化经凭证交付/对账体现；设备执行权益只依据已安装凭证，不以本方法应答为权益依据。 |

#### 3.2.5 错误

失败响应恒为 `status.ok=false` + 注册表数值码 + 无 `result`。错误集合与分层同 §3.1.5（无三种试用业务拒绝）：`INVALID_ARGUMENT`（封闭空参数）、`SEC_AUTH_REQUIRED`（无可信设备绑定）、`LICENSE_IDENTITY_INVALID`、`LICENSE_DEVICE_NOT_FOUND`、`BUSY`（上行限频）、`INTERNAL_ERROR`。会话层拒绝（未 `APP_READY` / `sid` 无效）不经本方法映射。

#### 3.2.6 规则

- 实时求值：应答时按 `TRIAL > FREE > NONE` 求值，不读缓存；试用失效后回落至有效免费（`FREE`），否则 `NONE`。
- 试用历史：`trialClaimed` 含已到期与已撤销的试用；本方法不回传权益列表。
- 权益边界：设备执行权益只依据已安装凭证；本方法应答是套餐视图，不是权益授权凭证。
- `null` 显式存在：可空字段在 `NONE` / 无期限场景必须写出 `null`，不能省略字段。
- 封闭空参数（本方法专用）：规则同 §3.1.6——先判本方法可用（不可用时不进入校验），再于会话及封装合法解析后、过滤或转换前检验原始 JSON `d.params`；缺席或空对象合法，非空对象、标量、数组、`null` 返回 `INVALID_ARGUMENT`；不将 message 标为解码失效，不关闭会话。
- 上行限频：每设备调用频次超过部署设定阈值时返回可重试 `BUSY`；阈值由部署确定。

### 3.3 `license.requestTrialExpiryReminder`

用户在设备上点击「提醒空间管理员」后，设备向平台请求发送试用到期提醒邮件。仅用户主动操作可触发，上线、查询、进入提醒窗口均不得自动发起。沿用 §1 的可信设备会话与显式 `m.dst`，无需额外用户登录。

#### 3.3.1 请求参数 Params：`Empty`

沿用 §3.1.6 的封闭空参数校验。设备不得指定设备、空间、收件人、到期时间或邮件正文。

#### 3.3.2 返回结果 Result：`RequestTrialExpiryReminderResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 说明 |
|---|---|---|---|---|
| `outcome` | string enum | yes | `ACCEPTED` / `ALREADY_REQUESTED` | 邮件任务已持久化 / 过去 24 小时内已受理，不重复建任务。两者均不保证送达。 |

#### 3.3.3 d block 示例

request:

```json
{"id":103,"method":"license.requestTrialExpiryReminder","params":{}}
```

success:

```json
{"id":103,"status":{"ok":true,"code":0},"result":{"outcome":"ACCEPTED"}}
```

设备可显示「已提交提醒」或「24 小时内已提交过提醒」，不得提示已送达。

#### 3.3.4 事件与邮件

无自定义事件。平台异步向当前空间全部有效且邮箱可用的管理员发送邮件。建议包含工作空间名称、设备名称及编号、试用套餐、到期时间、剩余天数和套餐管理入口。模板、渠道和失败重试由平台内部管理，不向设备返回邮箱或投递状态。

#### 3.3.5 错误

复用 §3.2.5 的会话、身份、参数、限频和内部错误，以及 §8 的未绑定空间错误和两项提醒专用错误。失败无 `result`，不创建任务、不占用提醒额度。任务提交失败返回 `INTERNAL_ERROR`。上行限频 `BUSY` 与正常去重应答分开处理。

#### 3.3.6 规则

1. 设备可用 §3.2 的 `planKind=TRIAL` 且 `0 < expiresAt - evaluatedAt ≤ 604800 秒` 展示入口。平台受理时按自身 UTC 时间和实时台账重新校验，不能信任设备时间或先前查询。先检查当前空间绑定，再检查试用在效且剩余时间在上述窗口内。
2. 按设备主体、当前工作空间、试用记录联合去重。距上次成功受理不足 86400 秒返回 `ALREADY_REQUESTED`，不延长窗口。达到 86400 秒且仍符合条件可再次受理。
3. 首次或重新受理时，平台解析全部有效管理员的可用邮箱。无可用邮箱则拒绝。去重判断、受理记录与邮件任务提交须保证原子性，并发点击或应答丢失后重试不得重复建任务。提交后返回 `ACCEPTED`。
4. 发送前复核空间绑定和收件人权限，避免向已失去权限的管理员泄露设备信息。投递失败由平台重试，设备无需重发。提醒不改变试用资格、期限、套餐、凭证或授权状态。

## 4. 事件 Events

本 feature 不定义任何自定义事件。套餐视图、试用与提醒受理结果全部经 Request/Response 表达。

设计约束（与 license 域一致）：license 域零自定义事件——SDK broker 对带点号的未注册事件名静默丢弃，事件通道不可依赖。

## 5. Capability

Capability name: `license.planSelfService`。`[REVIEW-OK]`

本 feature 三个方法均为设备→云调用（云端实现），capability 面向设备侧声明「设备本机具备套餐查询、试用申请及可选的到期提醒发起能力」。capability ID 属独立编号空间：`0x1904` 与 method `0x1904`（`license.deliverCredential`）无冲突，已采纳登记。capability 声明不作为云端支持或授权的证明。

| 能力字段 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `capability` | string | yes | fixed `license.planSelfService` | none | capability 名称。 |
| `supportsPlanQuery` | bool | yes | true / false | none | 设备支持发起套餐查询并展示结果。 |
| `supportsTrialApplication` | bool | yes | true / false | none | 设备支持发起试用申请。 |
| `supportsTrialExpiryReminder` | bool | no | true / false | false | 支持用户主动请求提醒，缺失按不支持处理。 |

## 6. 字段 / Schemas

### 6.1 Schema 层级速览

方法字段表已在方法小节直接展开；本章集中展开跨方法共享对象 `LicensePlanSummary`。

| Schema | 用途 | 定义位置 |
|---|---|---|
| `ApplyTrialResult` | 试用受理应答（outcome / plan / credentialPending） | §3.1.2 |
| `RequestTrialExpiryReminderResult` | 提醒受理应答 | §3.3.2 |
| `GetCurrentPlanResult` | 套餐查询应答（planKind + 可空字段 + 试用历史 + 求值时间） | §3.2.2 |
| `LicensePlanSummary` | 套餐摘要（`ApplyTrialResult.plan` 内嵌；`planKind` 恒 `TRIAL`） | §6.2 |
| `LicensePlanSelfServiceCapabilities` | 设备侧套餐自助能力声明 | §5 |

### 6.2 共享对象：`LicensePlanSummary`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `planKind` | string enum | yes | `FREE` / `TRIAL` | none | 套餐档位；本对象不含 `NONE`（无套餐时 `ApplyTrialResult` 不会出现——试用受理必有试用套餐）。 |
| `planCode` | string | yes | ≤ 64 字符 | none | 套餐代码。 |
| `planName` | string | yes | ≤ 200 字符 | none | 套餐显示名。 |
| `effectiveAt` | string | yes | RFC 3339 UTC 整秒，≤ 32 字符 | none | 生效时刻。 |
| `expiresAt` | string | yes | RFC 3339 UTC 整秒，≤ 32 字符；可空 | none | 到期时刻；`FREE`（无期限）为 `null`，`TRIAL` 非空。 |

复用范围：`ApplyTrialResult.plan`（本 feature 内嵌；`planKind` 恒 `TRIAL`）。既有 `cborBase64` 的不透明字节合同保持不变，本 feature 不触碰凭证内容结构。

## 7. 交互流程示例 Flow Examples

```text
设备反连 + 会话握手进入 APP_READY（同一云反连会话，零自定义事件）
→ 设备调用 license.getCurrentPlan（m.dst = 云服务 Endpoint ID，空 params）
← NONE / FREE / TRIAL 套餐视图 + trialClaimed + evaluatedAt（实时求值）
→ 设备调用 license.applyTrial（m.dst = 云服务 Endpoint ID，空 params）
← GRANTED（试用受理事务提交，credentialPending=true）
   ｜  ALREADY_ACTIVE：已在试用有效期内，起止时间不变
→ 云端异步签发试用凭证 → license.resolveCredential 探测设备版本
→ 探测允许时，云端经 license.deliverCredential 推送（既有链路）
→ 设备安装回执 license.reportReceipt(INSTALLED)（既有链路）
（业务拒绝：0x7005 未绑定 / 0x7006 试用已用 / 0x7007 套餐不可用——不消耗资格）
```

试用剩余不超过 7 天时的独立流程：

```text
用户点击提醒 → 设备调用 license.requestTrialExpiryReminder（m.dst 指向云服务，空 params）
→ 平台校验绑定及试用窗口 → 24 小时内已受理则返回 ALREADY_REQUESTED
→ 否则解析管理员邮箱并提交邮件任务 → 返回 ACCEPTED → 平台异步发信
```

## 8. 错误

本 feature 不新增通用错误；五个 vendor 错误 0x7005–0x7009 已采纳（domain: vendor，`contract/registry/error/error_code.yaml`，均为 `draft`、`retryable: false`）。错误分层（身份三层不混用）：

| 层 | 错误 | 场景 |
|---|---|---|
| 核心会话层 | （不经 license 映射） | 会话未进入 `APP_READY` 或 `sid` 无效——核心会话层直接拒绝，不进入本 feature 处理。 |
| 会话鉴权层 | `SEC_AUTH_REQUIRED`（0x1401，已采纳） | 会话有效但没有可信设备绑定；云端不得以参数、裸 `sid` 或可伪造的自报标识作为授权。 |
| license 身份层 | `LICENSE_IDENTITY_INVALID`（0x7001，已采纳） | 有可信绑定但 license 身份不符合采纳规则。 |
| license 主体层 | `LICENSE_DEVICE_NOT_FOUND`（0x7002，已采纳） | 已确定设备但其授权主体记录不存在。 |

| 错误 | 适用场景 | 说明 |
|---|---|---|
| `LICENSE_DEVICE_NOT_BOUND` | 设备主体未绑定工作空间（试用申请与到期提醒均须已绑定工作空间）。 | **已采纳：0x7005**（domain: vendor；`retryable: false`）。0x7005 原为「码位保留不启用」，2026-12-15 解除该预留并由本 feature 启用（见 `license.registration` §8 修订记录）。 |
| `LICENSE_TRIAL_ALREADY_USED` | 试用资格已消耗（试用已到期或被撤销），终身一次。 | **已采纳：0x7006**（domain: vendor；`retryable: false`）。 |
| `LICENSE_PLAN_UNAVAILABLE` | 套餐未初始化或相关目录项已退休。 | **已采纳：0x7007**（domain: vendor；`retryable: false`）。 |
| `LICENSE_TRIAL_REMINDER_NOT_ELIGIBLE` | 非试用、已到期、已撤销或剩余超过 7 天。 | 0x7008，仅提醒，刷新套餐视图。 |
| `LICENSE_ADMIN_EMAIL_UNAVAILABLE` | 当前空间没有有效管理员的可用邮箱。 | 0x7009，仅提醒，待管理面修复。 |
| `INVALID_ARGUMENT` | 封闭空参数违反（非空对象、标量、数组、`null`）。 | 已采纳 0x000A；裁剪前校验，单次 RPC 拒绝、不关闭会话（本 feature 三个方法启用该规则）。 |
| `BUSY` | 上行限频。 | **已采纳：0x0005**（domain: common，`retryable: true`）；本 feature 三方法与既有 `registerIdentity` / `reportReceipt` / `reconcile` 共六个上行方法声明限频；阈值部署确定。 |
| `SEC_AUTH_REQUIRED` | 会话有效但无可信设备绑定。 | 已采纳 0x1401（domain: auth）。 |
| `INTERNAL_ERROR` | 平台内部错误。 | 已采纳 0x000E。 |

## 9. Legacy 映射

暂无（新 feature，无 legacy 来源）。

## 10. 测试重点与采纳风险

| 类型 | 要点 |
|---|---|
| registry readiness | adopted——已写入 `contract/registry/domains/license/domain.yaml`（0x1906–0x1908 / capability 0x1904 / 五个 schema）与 `contract/registry/error/error_code.yaml`（0x7005–0x7009，vendor），并经 Stage 50 刷新 generated（2026-12-18）。 |
| happy path | 首次试用 GRANTED（起止时刻按 UTC + 3 个日历月）；`getCurrentPlan` 三档返回与到期/撤销后回落（`TRIAL > FREE > NONE`）。 |
| boundary case | 月底生效时刻收敛（如 11 月 30 日 + 3 月 → 2 月末取月末、保留时分秒）；`NONE` 必传 `null` 显式出现；`FREE` 的 `expiresAt=null`；`credentialPending` 与后续交付/对账收敛闭环。 |
| 并发 / 幂等 | 并发申请不能多发；重复申请 `ALREADY_ACTIVE` 且起止时刻不变（跨步骤同一试用起止时刻一致）。 |
| error case | 封闭空参数：非空对象、标量、数组、`null` 均按 `INVALID_ARGUMENT` 拒绝且不关闭会话（缺席与 `{}` 通过）；身份三层不混用（核心会话层拒绝 / `SEC_AUTH_REQUIRED` / `LICENSE_IDENTITY_INVALID` / `LICENSE_DEVICE_NOT_FOUND`）；三种试用业务拒绝固定码且不消耗资格；失败响应无 `result`。 |
| 提醒边界 | 未点击不发送。剩余 604801 秒拒绝，604800 秒和 1 秒可受理，0 秒、撤销、FREE/NONE 拒绝。未绑定回 0x7005，无收件人回 0x7009。 |
| 提醒去重与投递 | 并发或应答丢失只建一个任务，86399 秒重复不延长窗口，86400 秒重新校验。验证全部有效管理员、空间变更、无效邮箱、投递失败重试及旧设备缺失能力字段。 |
| rate limit | 六个上行方法限频 `BUSY` 可重试；限频拒绝不改变试用资格、签发或交付状态。 |
| 真机 / 部署门槛（不在本草案静态验收内） | 设备→云 RPC 的 `m.dst` 定向：上线前须验证实际 SDK 支持该方向与寻址；会话设备绑定的可信性由部署保证；既有旧端点对未登记方法返回 `RPC_METHOD_NOT_FOUND` / `NOT_SUPPORTED` 且会话保持，用既有通用降级用例覆盖，不重复登记。 |

## 11. 待确认问题

| 问题 | 影响 | 当前建议 | 状态 |
|---|---|---|---|
| 0x7005 码位原为「保留不启用」处置——是否解除并按 0x7005–0x7007 启用三个试用候选错误？ | registry / 错误语义 | **已裁决：解除预留**——`BUSY` 已承载限频，无需保留旧限流候选；0x7005–0x7007 按本草案启用（随本 feature 采纳落地） | decided（2026-12-15 确认设计 §8）`[REVIEW-OK]` |
| 封闭空参数校验只对这两个新方法启用，还是全仓统一？ | specs / codec | **已裁决：仅新方法**——全仓或域级统一会改变 `registerIdentity` 明文兼容行为（忽略多余字段）；窄规则由 `specs/30-registry.md` 与 `specs/40-codec.md` 澄清 | decided（2026-12-15 确认设计 §8）`[REVIEW-OK]` |
| 失败响应是否携带机器可读诊断文本（`result.message` 等）？ | 线合同 | **已裁决：不携带**——失败以 `status.code` 数值码为机器合同、无 `result`；诊断需求未来单独设计 | decided（2026-12-15 确认设计 §8）`[REVIEW-OK]` |
| 试用有效期月末规则与 UTC 口径 | 业务语义 | 生效 UTC 时刻 + 3 个日历月，目标月缺原日期取月末、保留时分秒 | decided（2026-12-15 确认设计 §10）`[REVIEW-OK]` |

## 修订记录

| 日期 | 变更 | 理由 / 来源 | 兼容性决策 |
|---|---|---|---|
| 2026-12-15 | 初版起草（method 候选 0x1906 / 0x1907、capability 候选 0x1904、schema 候选 `ApplyTrialResult` / `GetCurrentPlanResult` / `LicensePlanSummary` / `LicensePlanSelfServiceCapabilities`、vendor 错误候选 0x7005–0x7007）。 | 2026-12-15 用户确认的套餐自助设计（设备套餐查询 + 试用申请，复用云反连通道，不引入新凭证格式或事件）。 | 新增可选 `draft` feature；既有方法线格式、ID、bitOffset、字段与编码不变；封闭空参数规则仅对本 feature 两方法启用；0x7005 预留解除随采纳落地。 |
| 2026-12-15 | Stage 30 采纳（method 0x1906 / 0x1907、capability 0x1904、schema `ApplyTrialResult` / `GetCurrentPlanResult` / `LicensePlanSummary` / `LicensePlanSelfServiceCapabilities`、vendor 错误 0x7005–0x7007），并经 Stage 50 刷新 generated（本草案 `status: generated`）。 | 草案评审通过后 registry/generated 落地。 | 既有方法线格式、ID、bitOffset、字段与编码不变。 |
| 2026-12-18 | 新增 0x1908、提醒结果、可选能力字段 0x03 和错误 0x7008–0x7009，扩展 0x7005 适用方法。 | 用户确认主动提醒、7 天窗口、24 小时去重、全部有效管理员、到期后拒绝。 | 增量 draft，沿用既有编号与查询合同。更新 `contract/registry/domains/license/domain.yaml` 和 `contract/registry/error/error_code.yaml`。 |

## 附录 C. Registry 草案输入（已采纳定稿）

已采纳（2026-12-18 更新）——以下为实际分配值，与 `contract/registry/domains/license/domain.yaml` 及 `contract/registry/error/error_code.yaml` 一致。

```yaml
# contract/registry/domains/license/domain.yaml（节选——本 feature 部分，实际分配值）
methods:
  - id: 0x1906
    name: license.applyTrial
    domain: license
    status: draft
    bitOffset: 5
    since: 1.0.0
    description: Apply once per device lifetime for the trial plan of the device bound to the session. The device MUST set m.dst to the cloud service Endpoint ID. Closed Empty request; validate the original JSON d.params before field filtering, accepting omission or an empty object only. A committed grant may have a pending credential.
    rpc_op: request_response
    request_schema: Empty            # 封闭空参数（缺席或 {} 合法；仅本方法明文启用裁剪前校验）
    response_schema: ApplyTrialResult
    recommended_encoding: [json]
    capabilities: [license.planSelfService]
    errors: [SUCCESS, INVALID_ARGUMENT, BUSY, INTERNAL_ERROR, SEC_AUTH_REQUIRED, LICENSE_IDENTITY_INVALID, LICENSE_DEVICE_NOT_FOUND, LICENSE_DEVICE_NOT_BOUND, LICENSE_TRIAL_ALREADY_USED, LICENSE_PLAN_UNAVAILABLE]   # 0x7005–0x7007（domain: vendor，已采纳）
  - id: 0x1907
    name: license.getCurrentPlan
    domain: license
    status: draft
    bitOffset: 6
    since: 1.0.0
    description: Query the effective plan in real time (TRIAL > FREE > NONE) and trial history for the device bound to the session, without returning entitlements. The device MUST set m.dst to the cloud service Endpoint ID. Closed Empty request; validate the original JSON d.params before field filtering, accepting omission or an empty object only.
    rpc_op: request_response
    request_schema: Empty            # 封闭空参数（缺席或 {} 合法；仅本方法明文启用裁剪前校验）
    response_schema: GetCurrentPlanResult
    recommended_encoding: [json]
    capabilities: [license.planSelfService]
    errors: [SUCCESS, INVALID_ARGUMENT, BUSY, INTERNAL_ERROR, SEC_AUTH_REQUIRED, LICENSE_IDENTITY_INVALID, LICENSE_DEVICE_NOT_FOUND]
  - id: 0x1908
    name: license.requestTrialExpiryReminder
    domain: license
    status: draft
    bitOffset: 7
    since: 1.0.0
    description: >-
      On explicit user action, request an email reminder for all active administrators with valid email addresses
      in the session-bound device's current workspace. The device MUST set m.dst to the cloud service Endpoint ID.
      Closed Empty request; validate the original JSON d.params before field filtering, accepting omission or an empty object only.
      The cloud requires an active trial with more than zero and at most 7 days remaining by server time.
      Atomically queue at most one task per device, workspace and trial in a rolling 24-hour period.
      ACCEPTED means committed for asynchronous delivery, not delivered. ALREADY_REQUESTED queues no duplicate.
    rpc_op: request_response
    request_schema: Empty
    response_schema: RequestTrialExpiryReminderResult
    recommended_encoding: [json]
    capabilities: [license.planSelfService]
    errors: [SUCCESS, INVALID_ARGUMENT, BUSY, INTERNAL_ERROR, SEC_AUTH_REQUIRED, LICENSE_IDENTITY_INVALID, LICENSE_DEVICE_NOT_FOUND, LICENSE_DEVICE_NOT_BOUND, LICENSE_TRIAL_REMINDER_NOT_ELIGIBLE, LICENSE_ADMIN_EMAIL_UNAVAILABLE]
capabilities:
  - id: 0x1904
    name: license.planSelfService
    domain: license
    status: draft
    since: 1.0.0
    description: Device supports querying its effective plan and applying for a trial over AXTP without user login. User-initiated trial expiry reminders are optional.
    type: object
    schema: LicensePlanSelfServiceCapabilities
types:
  RequestTrialExpiryReminderResult:
    kind: object
    fields:
      - id: 0x01
        name: outcome
        type: enum
        enum: [ACCEPTED, ALREADY_REQUESTED]
        required: true
  ApplyTrialResult:
    kind: object
    fields:
      - id: 0x01
        name: outcome
        type: enum
        enum: [GRANTED, ALREADY_ACTIVE]
        required: true
      - id: 0x02
        name: plan
        type: LicensePlanSummary   # planKind 恒 TRIAL
        required: true
      - id: 0x03
        name: credentialPending
        type: bool
        required: true
  GetCurrentPlanResult:
    kind: object
    fields:
      - id: 0x01
        name: planKind
        type: enum
        enum: [NONE, FREE, TRIAL]
        required: true
      - id: 0x02
        name: planCode
        type: string
        required: true
        max_length: 64
        nullable: true             # 仅 NONE 为 null（显式出现，不能省略字段）
      - id: 0x03
        name: planName
        type: string
        required: true
        max_length: 200
        nullable: true             # 仅 NONE 为 null
      - id: 0x04
        name: effectiveAt
        type: string
        required: true
        max_length: 32
        nullable: true             # 仅 NONE 为 null
      - id: 0x05
        name: expiresAt
        type: string
        required: true
        max_length: 32
        nullable: true             # 仅 TRIAL 非空；FREE/NONE 为 null
      - id: 0x06
        name: trialClaimed
        type: bool
        required: true
      - id: 0x07
        name: evaluatedAt
        type: string
        required: true
        max_length: 32
  LicensePlanSummary:
    kind: object
    description: Plan summary; planKind is always TRIAL inside ApplyTrialResult.
    fields:
      - id: 0x01
        name: planKind
        type: enum
        enum: [FREE, TRIAL]
        required: true
      - id: 0x02
        name: planCode
        type: string
        required: true
        max_length: 64
      - id: 0x03
        name: planName
        type: string
        required: true
        max_length: 200
      - id: 0x04
        name: effectiveAt
        type: string
        required: true
        max_length: 32
      - id: 0x05
        name: expiresAt
        type: string
        required: true
        max_length: 32
        nullable: true             # FREE（无期限）为 null
  LicensePlanSelfServiceCapabilities:
    kind: object
    fields:
      - id: 0x01
        name: supportsPlanQuery
        type: bool
        required: true
      - id: 0x02
        name: supportsTrialApplication
        type: bool
        required: true
      - id: 0x03
        name: supportsTrialExpiryReminder
        type: bool
        required: false
        description: Device supports user-initiated trial expiry reminders. Absence means unsupported.
```

```yaml
# contract/registry/error/error_code.yaml（节选——本 feature 部分，实际分配值；均 domain: vendor、status: draft、retryable: false）
  - id: 0x7005
    name: LICENSE_DEVICE_NOT_BOUND
  - id: 0x7006
    name: LICENSE_TRIAL_ALREADY_USED
  - id: 0x7007
    name: LICENSE_PLAN_UNAVAILABLE
  - id: 0x7008
    name: LICENSE_TRIAL_REMINDER_NOT_ELIGIBLE
    domain: vendor
    status: draft
    description: The device has no active trial expiring within the next 7 days.
    retryable: false

  - id: 0x7009
    name: LICENSE_ADMIN_EMAIL_UNAVAILABLE
    domain: vendor
    status: draft
    description: No active administrator of the device's current workspace has a usable email address for the trial expiry reminder.
    retryable: false
```
