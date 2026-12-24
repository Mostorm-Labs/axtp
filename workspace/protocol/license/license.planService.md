---
status: generated
contract: true
generated: true
domain: license
feature: license.planService
registry: contract/registry/domains/license/domain.yaml
lastReviewed: 2026-12-24
---

# license.planService

> Adoption note (2026-12-15): 已按 2026-12-15 用户确认的套餐自助设计采纳写入 `contract/registry/domains/license/domain.yaml`（domain `0x19`）与 `contract/registry/error/error_code.yaml`（vendor `0x7005`–`0x7007`），并于同日完成 Stage 50 生成刷新——IR 与 generated/mcp 产物已含本 feature 全部事实（本草案 `status: generated`）。后续语义变更 MUST 走 `amend-adopted-protocol`。

## 0. 修订范围

本次依据《AXTP-License协议调整说明》对已采纳的 `draft` 做不兼容修订。展示套餐、试用记录和凭证同步进度分别查询或判定。同一套餐可由试用、管理员或自动发放，设备不得用机器码、名称或截止时间推断来源。设备只依据已安装凭证执行权益。

## 1. 功能说明

设备在 `AXTP-WS-CLOUD-REVERSE` 的 `APP_READY` 会话内向云端发起请求。公共信封遵循 [Protocol Draft Conventions](../draft-conventions.md)，凭证签发、交付和对账见 [授权生命周期](../../flows/license-entitlement-lifecycle.md)。

> 方向与寻址：cloud-reverse 通道中设备为逻辑服务端、云为逻辑客户端，二者均可在 `APP_READY` 会话发起 Request。Request 缺省 `m.dst` 指向当前会话的逻辑服务端（即设备），因此本 feature 的**设备→云 RPC 必须显式设置 `m.dst` 为云服务 Endpoint ID**；设备由可信服务配置取得该 ID（云端按 `specs/20-core.md` 的稳定 `service:<namespace>:<stableResourceId>` 端点标识规则或既有已配置的 opaque Endpoint ID 声明，配置值与云声明一致），**缺少该 ID 时禁止回退默认路由**。不新增发现字段，不从 `sid` 或未经验证的对端声明推导目标。既有方法的寻址合同不改。

## 2. 能力边界

四个方法均使用 `license.planService`、`request_response` 和 JSON，`since: 1.0.0`，建议超时 10 秒。工作空间管理、试用目标配置和签发任务由平台负责。时间采用 RFC 3339 UTC 整秒，生效时刻包含在有效期内，截止时刻不包含在内。

- 身份只取自会话可信绑定的设备。首次试用只放宽工作空间条件，设备身份校验照常执行。
- 四个请求均使用封闭的 `Empty`。先检查方法可用性，未登记或不可用时按既有策略返回 `RPC_METHOD_NOT_FOUND` 或 `NOT_SUPPORTED`。会话和信封解析通过后，在过滤、裁剪或转换之前校验原始 `d.params`。仅允许省略或 `{}`。显式 `null`、数组、标量及任何字段（包括设备编号、工作空间、套餐、序号或期限）均返回 `INVALID_ARGUMENT`，无写入，会话保持可用。其他方法的 `Empty` 语义不变。
- 所有结果字段必传。标为可空的字段须显式返回 JSON `null` 或合法值。失败响应不携带 `result`。

## 3. 方法 Methods

### 3.0 方法速览

| Method | 调用类型 | Params Schema | Result Schema | ID | bitOffset | 状态 |
|---|---|---|---|---|---|---|
| `license.applyTrial` | command | `Empty` | `ApplyTrialResult` | `0x1906` | 5 | draft |
| `license.getCurrentPlan` | query | `Empty` | `GetCurrentPlanResult` | `0x1907` | 6 | draft |
| `license.requestTrialExpiryReminder` | command | `Empty` | `RequestTrialExpiryReminderResult` | `0x1908` | 7 | draft |
| `license.getTrialStatus` | query | `Empty` | `GetTrialStatusResult` | `0x1909` | 8 | draft |

### 3.1 `license.applyTrial`

#### 3.1.1 受理规则

按第 3.4 节的优先级重新校验。设备和工作空间共用两次资格，已绑定设备也从第一次开始。首次可未绑定，第二次新领须绑定。到期或撤销仍计次，绑定变化、更换目标或切换展示套餐不重置记录，管理员和自动发放不计次。

校验和发放须保证并发下只提交一次。新授权提交即成功，异步签发凭证。当前有有效试用时重复申请返回 `ALREADY_ACTIVE`，即使次数为零、目标已更换或设备已解绑，也不新增授权、不延长有效期、不计次。业务拒绝不消耗资格。

#### 3.1.2 返回结果 `ApplyTrialResult`

仅返回 `0x01 outcome`（`GRANTED` 或 `ALREADY_ACTIVE`）和 `0x03 credentialPending`（bool）。退役 `0x02 plan`，禁止附带套餐、次数和有效期。

`credentialPending` 独立于 `outcome`，沿用 `license.registerIdentity` 的判断。平台按全部有效授权核对最新凭证内容、版本及设备确认回执。仍需签发、仅完成排队或网络发送、仅有旧回执、已签发未确认时均为 true，只有当前凭证已获有效确认才为 false。

#### 3.1.3 d block 示例

request:

```json
{"id":101,"method":"license.applyTrial","params":{}}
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
    "credentialPending": true
  }
}
```

### 3.2 `license.getCurrentPlan`

#### 3.2.1 展示选择

按展示优先级、生效时刻、License ID 依次降序选取一份有效授权。其他有效授权仍参与权益合并。查询只读，按应答时刻实时求值。

#### 3.2.2 返回结果 `GetCurrentPlanResult`

平铺五个必传字段，不加外层对象，不含套餐类型、试用历史或权益列表。退役 `0x01 planKind` 与 `0x06 trialClaimed`。

| 字段 ID | 名称 | 类型与约束 |
|---|---|---|
| `0x02` | `planCode` | 非空字符串，最长 64，或 null |
| `0x03` | `planName` | 非空字符串，最长 200，或 null |
| `0x04` | `effectiveAt` | 时间字符串，最长 32，或 null |
| `0x05` | `expiresAt` | 时间字符串，最长 32，或 null |
| `0x07` | `evaluatedAt` | 服务端求值时间，最长 32，不可空 |

无有效授权时前四项均为 null。有有效授权时前三项均有值，此时 `expiresAt` 为 null 表示永久。不得用空字符串替代 null。

#### 3.2.3 d block 示例

request:

```json
{"id":102,"method":"license.getCurrentPlan","params":{}}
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
    "planCode": null,
    "planName": null,
    "effectiveAt": null,
    "expiresAt": null,
    "evaluatedAt": "2026-12-24T08:00:00Z"
  }
}
```

### 3.3 `license.requestTrialExpiryReminder`

#### 3.3.1 提醒条件与投递

仅在用户主动操作时发起。设备可根据 `latestTrialStatus` 展示入口。平台受理时重新核验最近一次成功领取的试用，已开始且未撤销即可继续检查，包括距截止超过七天或已到期的情况。无记录或最近一期已撤销时拒绝，不回退。剩余次数、当前展示和目标变化均不影响提醒。必须绑定工作空间且有可用管理员邮箱，首次未绑定试用也须先绑定。

按设备、当前工作空间和该期 License 原子去重并提交任务。距上次受理不足 86400 秒的重试不延长窗口，达到 86400 秒后重新校验。下一期独立计算。发送前复核原授权、原工作空间、最新试用记录及全部有效管理员的收件权限。新一期开始、原授权撤销或空间变更时停止旧任务，不得替换截止时间。平台负责投递重试，提醒不改变授权或凭证。

#### 3.3.2 返回结果 `RequestTrialExpiryReminderResult`

`0x01 outcome` 为 `ACCEPTED`（已提交异步任务，不保证送达）或 `ALREADY_REQUESTED`（未重复建任务）。

#### 3.3.3 d block 示例

request:

```json
{"id":103,"method":"license.requestTrialExpiryReminder","params":{}}
```

success:

```json
{
  "id": 103,
  "status": {
    "ok": true,
    "code": 0
  },
  "result": {
    "outcome": "ACCEPTED"
  }
}
```

### 3.4 `license.getTrialStatus`

#### 3.4.1 实时求值

只读，不领取或预留次数。在同一 `evaluatedAt` 下按下表首个匹配条件返回 `status`。查询资格不足仍返回成功。

| 顺序 | status | 条件 |
| --- | --- | --- |
| 1 | `ACTIVE` | 正在试用，即使剩余次数为零或已更换目标 |
| 2 | `EXHAUSTED` | 已领两次且当前无有效试用 |
| 3 | `UNAVAILABLE` | 未配置目标或目标不可发放 |
| 4 | `PLAN_ALREADY_ACTIVE` | 通过其他途径持有有效的同一目标套餐 |
| 5 | `WORKSPACE_REQUIRED` | 领取第二次前须绑定工作空间 |
| 6 | `AVAILABLE` | 当前可以申请，申请时重新校验 |

**最近一期的判定**

仅按成功领取顺序取最近一期，排除管理员手动发放和自动发放。即使新目标与原套餐不同，也不能据此清空历史。撤销优先于到期，已撤销时不回退到更早的一期。

| 最近一次领取 | `latestTrialStatus` | `activeTrial` | 到期提醒 |
| --- | --- | --- | --- |
| 从未领取，已用次数为 0 | null | null | 不可申请 |
| 仍有效 | `ACTIVE` | 该期授权摘要 | 可继续核验绑定与收件人 |
| 已到截止时刻且未撤销 | `EXPIRED` | null | 可继续核验绑定与收件人 |
| 已撤销，包括到期后撤销 | `REVOKED` | null | 不可申请 |

`status` 和 `latestTrialStatus` 只有在试用生效时才会同时为 `ACTIVE`。第一次试用到期和第一次被撤销都可能允许第二次申请，但只有到期且未撤销的那一期可以请求提醒。次数耗尽也不影响对最近一期的提醒判断。

#### 3.4.2 返回结果 `GetTrialStatusResult`

以下八项按表中顺序分配 `0x01` 至 `0x08`。

| 字段 | 类型 | 语义 |
| --- | --- | --- |
| `maxClaims` | 整数 | 当前为 2 |
| `claimedCount` | 整数 | 已成功领取次数，含已到期及撤销记录 |
| `remainingClaims` | 整数 | 总次数减去已领次数，与当下是否可领取分开判断 |
| `status` | 枚举 | 当前试用申请资格，按第 3.4.1 节首个满足的条件返回 |
| `latestTrialStatus` | 枚举或 null | 最近一次成功领取的试用授权状态，取 `ACTIVE`、`EXPIRED`、`REVOKED`，从未领取时为 null |
| `trialPlan` | 对象或 null | 当前配置的试用目标。无目标时为 null。包括 `planCode`、`planName` 和套餐有效期 `duration` |
| `activeTrial` | 对象或 null | 正在生效的试用授权摘要。无有效试用时为 null |
| `evaluatedAt` | 时间字符串 | 服务端判定时刻 |

#### 3.4.3 d block 示例

request:

```json
{"id":104,"method":"license.getTrialStatus","params":{}}
```

success:

```json
{
  "id": 104,
  "status": {
    "ok": true,
    "code": 0
  },
  "result": {
    "maxClaims": 2,
    "claimedCount": 2,
    "remainingClaims": 0,
    "status": "ACTIVE",
    "latestTrialStatus": "ACTIVE",
    "trialPlan": {
      "planCode": "enterprise",
      "planName": "企业版",
      "duration": {
        "unit": "MONTH",
        "value": 1
      }
    },
    "activeTrial": {
      "planCode": "professional",
      "planName": "专业版",
      "effectiveAt": "2026-12-01T00:00:00Z",
      "expiresAt": "2026-12-31T00:00:00Z"
    },
    "evaluatedAt": "2026-12-24T08:00:00Z"
  }
}
```

## 4. 事件 Events

无自定义事件，不使用 STREAM。凭证仍经 `license.deliverCredential` 和 `license.reconcile` 同步。

## 5. Capability

`license.planService`（`0x1904`，独立编号空间）为设备侧声明，不能证明云端支持或授予权限。`LicensePlanServiceCapabilities` 的字段均为 bool。

| ID | 字段 | 必填 | 说明 |
|---|---|---|---|
| `0x01` | `supportsPlanQuery` | 是 | 查询展示套餐 |
| `0x02` | `supportsTrialApplication` | 是 | 申请试用 |
| `0x03` | `supportsTrialExpiryReminder` | 否 | 主动提醒，缺失视为不支持 |
| `0x04` | `supportsTrialStatusQuery` | 否 | 独立查询试用状态，缺失视为不支持 |

## 6. 复合类型

- `LicenseTrialPlan` 表示当前配置的试用目标。`0x01 planCode` 和 `0x02 planName` 非空，长度限制同展示套餐。`0x03 duration` 使用 `LicenseTrialDuration`。三项均必传，无目标时整个 `trialPlan` 显式为 null。
- `LicenseTrialDuration` 必传 `0x01 unit`（`DAY`、`MONTH` 或 `YEAR`）及 `0x02 value`（正整数）。月和年按 UTC 日历计算，目标月缺少对应日期时取月末，保留时分秒。设备以服务端实际截止时间为准。
- `LicensePlanSummary` 退役 `0x01 planKind`，保留 `0x02 planCode`、`0x03 planName`、`0x04 effectiveAt` 和 `0x05 expiresAt`。四项均必传，长度限制同展示套餐。仅永久授权可将截止时间置为 null，`activeTrial` 内四项均不可为 null。
- 退役字段均在所属类型的 `retired_field_ids` 保留编号，禁止复用。

## 7. 典型流程

首次申请成功返回 `GRANTED` 与 `credentialPending=true`。设备通过交付或对账同步凭证，按需查询 `getCurrentPlan` 刷新展示、查询 `getTrialStatus` 刷新试用信息。若在试用期内再次申请，确认前为 `ALREADY_ACTIVE/true`，确认后为 `ALREADY_ACTIVE/false`。无需靠反复申请同步凭证。

## 8. 错误

未进入 `APP_READY` 或 `sid` 无效由核心会话层拒绝。四个方法共用 `INVALID_ARGUMENT`、可退避重试的 `BUSY`、`INTERNAL_ERROR`、`SEC_AUTH_REQUIRED`（无可信设备绑定）、`LICENSE_IDENTITY_INVALID`（身份无效）和 `LICENSE_DEVICE_NOT_FOUND`（主体缺失）。限频阈值由部署确定。失败时 `status.ok=false`，按数值码处理。

下表业务拒绝均不可自动重试。两项查询均不返回这些错误。

| 编号 | 名称 | 条件 |
|---|---|---|
| `0x7005` | `LICENSE_DEVICE_NOT_BOUND` | 第二次新领或请求提醒时未绑定工作空间 |
| `0x7006` | `LICENSE_TRIAL_ALREADY_USED` | 废弃保留，仅识别历史响应，新实现不发送 |
| `0x7007` | `LICENSE_PLAN_UNAVAILABLE` | 申请时缺少配置、未初始化、空权益或套餐及相关目录项已退休 |
| `0x7008` | `LICENSE_TRIAL_REMINDER_NOT_ELIGIBLE` | 提醒时没有已开始且未撤销的最近一期 |
| `0x7009` | `LICENSE_ADMIN_EMAIL_UNAVAILABLE` | 提醒时无有效管理员可用邮箱 |
| `0x700A` | `LICENSE_TRIAL_EXHAUSTED` | 申请时已领取两次且无有效试用 |
| `0x700B` | `LICENSE_PLAN_ALREADY_ACTIVE` | 申请时已通过其他途径持有有效目标套餐 |
| `0x700C` | `LICENSE_ENTITLEMENT_CONFLICT` | 申请时权益组合冲突或超限 |

## 9. Legacy 映射

无。

## 10. 一致性与部署

[License 用例](../../../conformance/cases/license) 覆盖展示三种形态、两次试用、重试与并发、资格优先级、目标变更、最新一期提醒、原始参数校验及业务拒绝。部署前须验证 SDK 的设备到云寻址、能力声明、会话身份、枚举与必传可空字段、凭证确认和旧端点降级。

## 11. 待确认问题

无待确认的协议事实。运行时发布与设备联调独立验收。

## 修订记录

| 日期 | 变更 | 理由 / 来源 | 兼容性决策 |
|---|---|---|---|
| 2026-12-15 | 初版起草（method 候选 0x1906 / 0x1907、capability 候选 0x1904、schema 候选 `ApplyTrialResult` / `GetCurrentPlanResult` / `LicensePlanSummary` / `LicensePlanServiceCapabilities`、vendor 错误候选 0x7005–0x7007）。 | 2026-12-15 用户确认的套餐自助设计（设备套餐查询 + 试用申请，复用云反连通道，不引入新凭证格式或事件）。 | 新增可选 `draft` feature；既有方法线格式、ID、bitOffset、字段与编码不变；封闭空参数规则仅对本 feature 两方法启用；0x7005 预留解除随采纳落地。 |
| 2026-12-15 | Stage 30 采纳（method 0x1906 / 0x1907、capability 0x1904、schema `ApplyTrialResult` / `GetCurrentPlanResult` / `LicensePlanSummary` / `LicensePlanServiceCapabilities`、vendor 错误 0x7005–0x7007），并经 Stage 50 刷新 generated（本草案 `status: generated`）。 | 草案评审通过后 registry/generated 落地。 | 既有方法线格式、ID、bitOffset、字段与编码不变。 |
| 2026-12-18 | 新增 0x1908、提醒结果、可选能力字段 0x03 和错误 0x7008–0x7009，扩展 0x7005 适用方法。 | 用户确认主动提醒、7 天窗口、24 小时去重、全部有效管理员、到期后拒绝。 | 增量 draft，沿用既有编号与查询合同。更新 `contract/registry/domains/license/domain.yaml` 和 `contract/registry/error/error_code.yaml`。 |
| 2026-12-24 | 新增试用查询和能力字段，分离展示与试用，调整申请、提醒及错误。 | 《AXTP-License协议调整说明》确认同一套餐可由多种途径发放，申请与凭证同步分开判断。 | `draft` 不兼容变更，保留原方法、bitOffset、能力及存续字段编号。在 `contract/registry/domains/license/domain.yaml` 登记新类型和退役字段，在 `contract/registry/error/error_code.yaml` 废弃 0x7006 并新增 0x700A–0x700C。 |
| 2026-12-24 | 将 feature 和能力统一命名为 `license.planService`，关联类型改为 `LicensePlanServiceCapabilities`。 | 按用户确认的名称统一套餐服务入口。 | `contract/registry/domains/license/domain.yaml` 直接更名，不提供旧别名。保留能力 ID 0x1904、四个方法的名称、ID、bitOffset 及全部字段编号。按能力名匹配的调用方须同步迁移。 |
