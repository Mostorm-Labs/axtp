---
status: generated
contract: true
generated: true
domain: system
feature: system.lifecycle
registry: ../../../../contract/registry/domains/system/domain.yaml
lastReviewed: 2026-12-08
---

# system.lifecycle

## 0. 速读结论

| 项目 | 内容 |
|---|---|
| 这个能力做什么 | 定时重启计划、定时关机计划的查询与全量替换，以及计划变化通知；立即重启、立即关机、生命周期状态读取保持草案。 |
| 当前状态 | generated（部分采纳） |
| 是否可直接实现 | 4 个定时计划方法已进入 registry / generated（`system.getRebootSchedule`、`system.setRebootSchedule`、`system.getShutdownSchedule`、`system.setShutdownSchedule`）；其余 5 个方法仍是草案，以 registry / generated 为准。 |
| 主要交互 | RPC + EVENT |
| 是否使用 STREAM | 否 |
| Registry readiness | generated：`contract/registry/domains/system/domain.yaml`（方法 `0x0301`-`0x0304`、事件 `0x0301`、能力 `0x0301`） |
| Conformance | needed |
| 主要未决问题 | 固件星期编号约定和出厂默认计划的 `time`、`days` 待确认（见 §12）；cancel、`getLifecycleState`、`reboot`、`shutdown` 仍是草案。 |

## 1. 功能说明

`system.lifecycle` 用于系统立即重启、计划重启、graceful shutdown、计划关机、生命周期状态读取和生命周期状态变化通知。

## 2. 能力边界

| 类型 | 内容 |
|---|---|
| 包含 | 定时重启计划、定时关机计划的查询、全量替换和计划变化通知（已采纳）。 |
| 包含 | 立即重启、立即关机、取消计划、生命周期状态读取（草案，未采纳）。 |
| 不包含 | 不承载其他 capability feature 的业务语义；跨域关系通过 schema 字段、引用或数据面 stream/file 表达。 |
| 不包含 | 定时开机；AXTP 本轮不定义定时开机，定时关机后设备保持关机。 |
| 数据面 | 本 feature 默认不定义 STREAM payload，所有操作均通过 RPC method/event 完成。 |

## 3. 方法 Methods

### 3.0 方法速览

| Method | methodId | 调用类型 | 用途 | Params Schema | Result Schema | 是否触发事件 | 状态 |
|---|---|---|---|---|---|---|---|
| `system.getRebootSchedule` | `0x0301` | query | 查询当前保存的重启计划 | `SystemGetRebootScheduleParams` | `SystemRebootScheduleResult` | 否 | generated |
| `system.setRebootSchedule` | `0x0302` | command | 全量替换重启计划 | `SystemSetRebootScheduleParams` | `SystemRebootScheduleResult` | 是，计划实际变化后触发 `system.lifecycleStateChanged` | generated |
| `system.cancelRebootSchedule` | TBD after adoption | action | 取消指定重启计划 | `CancelRebootScheduleParams` | `CancelScheduleResult` | 是，`system.lifecycleStateChanged` | draft |
| `system.getShutdownSchedule` | `0x0303` | query | 查询当前保存的关机计划 | `SystemGetShutdownScheduleParams` | `SystemShutdownScheduleResult` | 否 | generated |
| `system.setShutdownSchedule` | `0x0304` | command | 全量替换关机计划 | `SystemSetShutdownScheduleParams` | `SystemShutdownScheduleResult` | 是，计划实际变化后触发 `system.lifecycleStateChanged` | generated |
| `system.cancelShutdownSchedule` | TBD after adoption | action | 取消指定关机计划 | `CancelShutdownScheduleParams` | `CancelScheduleResult` | 是，`system.lifecycleStateChanged` | draft |
| `system.getLifecycleState` | TBD after adoption | query | 查询当前 lifecycle 状态和待执行动作 | `GetLifecycleStateParams` | `LifecycleState` | 否 | draft |
| `system.reboot` | TBD after adoption | action | 请求设备执行重启动作 | `RebootParams` | `LifecycleActionResult` | 是，`system.lifecycleStateChanged` | draft |
| `system.shutdown` | TBD after adoption | action | 请求设备执行关机动作 | `ShutdownParams` | `LifecycleActionResult` | 是，`system.lifecycleStateChanged` | draft |

### 3.1 `system.getRebootSchedule`

**用途**：查询设备当前保存的重启计划；从未配置过时返回出厂默认计划。

| 项 | 内容 |
|---|---|
| 调用类型 | query |
| Params Schema | `SystemGetRebootScheduleParams` |
| Result Schema | `SystemRebootScheduleResult` |
| 是否触发事件 | 否 |
| 幂等性 / 异步性 | 幂等；同步返回当前保存的计划。 |
| 常见错误 | `NOT_SUPPORTED`, `INTERNAL_ERROR` |

#### 3.1.1 请求参数 Params：`SystemGetRebootScheduleParams`

无请求字段（`fields: []`）；调用即返回当前保存的重启计划。

#### 3.1.2 返回结果 Result：`SystemRebootScheduleResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `schedule` | `SystemSchedule` | yes | see §6.2.1 | none | 当前保存的重启计划（`enabled`、`triggerType`、`trigger`）；按保存形态返回，保存时省略的 `timezone` 在结果中同样省略。 |

#### 3.1.3 d block 示例

request:

```json
{
  "id": 101,
  "method": "system.getRebootSchedule"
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
    "schedule": {
      "enabled": true,
      "triggerType": "weekly",
      "trigger": {
        "time": "03:00",
        "days": [1, 2, 3, 4, 5],
        "timezone": "Asia/Shanghai"
      }
    }
  }
}
```

#### 3.1.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| 无 | query method 不应因查询触发状态变化事件。 | none | 无需处理。 |

#### 3.1.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `NOT_SUPPORTED` | 设备不支持定时重启计划（capability `supportsRebootSchedule` 为 `false`）。 | 先查询 `system.lifecycle` 能力再调用。 |
| `INTERNAL_ERROR` | 设备读取计划时内部错误。 | 稍后重试。 |

#### 3.1.6 规则

- get 返回设备当前保存的那一条计划；没配置过时返回出厂默认计划（§3.10 规则 1）。
- 按保存时的形态返回：调用方设置时省略了 `timezone`，结果同样省略 `timezone`，设备不回填（§3.10 规则 1）。

### 3.2 `system.setRebootSchedule`

**用途**：全量替换重启计划；校验通过才保存，返回保存后的计划。幂等。

| 项 | 内容 |
|---|---|
| 调用类型 | command |
| Params Schema | `SystemSetRebootScheduleParams` |
| Result Schema | `SystemRebootScheduleResult` |
| 是否触发事件 | 是，计划实际变化后触发 `system.lifecycleStateChanged`（reason 为 `schedule_updated`）；值未变化时不触发。 |
| 幂等性 / 异步性 | 幂等；重复提交相同计划成功且不重复发事件。 |
| 常见错误 | `NOT_SUPPORTED`, `INVALID_ARGUMENT`, `INVALID_STATE`, `PERMISSION_DENIED`, `INTERNAL_ERROR` |

#### 3.2.1 请求参数 Params：`SystemSetRebootScheduleParams`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `schedule` | `SystemSchedule` | yes | see §6.2.1 | none | 全量替换的重启计划；`enabled`、`triggerType`、`trigger` 均必填，字段见 §6.2.1。 |

#### 3.2.2 返回结果 Result：`SystemRebootScheduleResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `schedule` | `SystemSchedule` | yes | see §6.2.1 | none | 校验通过并保存后的计划；保存时省略的 `timezone` 保持省略。 |

#### 3.2.3 d block 示例

请求省略了 `timezone`，success 中的保存结果同样省略。

request:

```json
{
  "id": 102,
  "method": "system.setRebootSchedule",
  "params": {
    "schedule": {
      "enabled": true,
      "triggerType": "weekly",
      "trigger": {
        "time": "03:00",
        "days": [1, 2, 3, 4, 5]
      }
    }
  }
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
    "schedule": {
      "enabled": true,
      "triggerType": "weekly",
      "trigger": {
        "time": "03:00",
        "days": [1, 2, 3, 4, 5]
      }
    }
  }
}
```

#### 3.2.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| `system.lifecycleStateChanged` | 保存的计划实际变化（提交内容与已保存计划不同）。 | `SystemLifecycleStateChangedEvent` | 用事件携带的计划快照对账；需要全量状态时调用对应 get method 校准。 |

#### 3.2.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `NOT_SUPPORTED` | 设备不支持定时重启计划（capability `supportsRebootSchedule` 为 `false`）。 | 先查询 `system.lifecycle` 能力再调用。 |
| `INVALID_ARGUMENT` | `time` 不符合 `HH:mm` 正则、`days` 含 1–7 以外的值或重复、`timezone` 不是合法 IANA 时区 ID。 | 不保存；修正后重试。 |
| `INVALID_STATE` | 本计划启用后与另一条已启用计划按各自生效时区换算落在同一时刻。 | 不保存；调整时间，或按 §3.10 规则 6 的三步对调两条计划。 |
| `PERMISSION_DENIED` | 调用方无权设置定时重启计划。 | 授权后重试。 |
| `INTERNAL_ERROR` | 设备保存计划时内部错误。 | 稍后重试；set 幂等，可安全重发。 |

#### 3.2.6 规则

- 全量替换这一条计划，幂等；校验通过才保存，返回保存后的计划（§3.10 规则 2）。
- 参数校验失败返回 `INVALID_ARGUMENT` 且不保存（§3.10 规则 3）。
- 与另一条已启用计划同刻冲突返回 `INVALID_STATE` 且不保存（§3.10 规则 5）；对调两条计划的时间按 §3.10 规则 6 的三步执行。
- 设备串行地校验和保存 set 请求，并发到达的两个 set 不能绕过冲突校验（§3.10 规则 5）。
- 两条计划因其他原因（例如本地面板的改动）同时到点时，只执行重启、跳过当次关机（§3.10 规则 5）。
- 设备 SHOULD 对计划触发的动作做频控（最小间隔由产品定义），并 SHOULD 要求新设置或改动的计划在保存之后至少经过由产品定义的提前量才第一次执行；超过限制的那一次跳过不执行（§3.10 规则 13）。
- 设置计划要求调用方有相应权限，否则 `PERMISSION_DENIED`（§3.10 规则 12）。
- 保存的计划未实际变化时成功但不发事件（§3.10 规则 10）。

### 3.3 `system.cancelRebootSchedule`

> **采纳状态**：本轮不采纳（保持 draft）。取消计划可用 `system.setRebootSchedule` 把 `enabled` 设为 `false` 代替（全量替换语义，需带完整计划）。

**用途**：查询已配置的重启计划。

| 项 | 内容 |
|---|---|
| 调用类型 | action |
| Params Schema | `CancelRebootScheduleParams` |
| Result Schema | `CancelScheduleResult` |
| 是否触发事件 | 是，状态实际变化后触发 `system.lifecycleStateChanged`。 |
| 幂等性 / 异步性 | 建议幂等；重复提交相同目标状态应成功，可不重复触发事件。 |
| 常见错误 | `NOT_SUPPORTED`, `INVALID_ARGUMENT`, `INVALID_STATE`, `BUSY`, `PERMISSION_DENIED` |

#### 3.3.1 请求参数 Params：`CancelRebootScheduleParams`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `target` | string | no | target id | `default` | 动作对象；具体 target 集合由 capability 声明。 |
| `reason` | string | no | caller-defined reason | omitted | 调用方给出的动作原因。 |

#### 3.3.2 返回结果 Result：`CancelScheduleResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `accepted` | boolean | yes | `true`, `false` | none | 设备是否接受动作请求。 |
| `actionId` | string | no | opaque action id | omitted | 动作 ID，用于日志或异步关联。 |

#### 3.3.3 d block 示例

request:

```json
{
  "id": 103,
  "method": "system.cancelRebootSchedule",
  "params": {
    "target": "system",
    "scheduleId": "reboot-nightly",
    "reason": "user_request"
  }
}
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
    "accepted": true,
    "actionId": "cancel-reboot-nightly"
  }
}
```

#### 3.3.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| `system.lifecycleStateChanged` | 该方法导致状态、配置或动作状态实际变化。 | `SystemLifecycleStateChangedEvent` | 可直接更新 UI；需要完整状态时调用对应 get method 校准。 |

#### 3.3.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `NOT_SUPPORTED` | 设备不支持该 feature、method、target 或 scope。 | 返回 unsupported feature/method/target。 |
| `INVALID_ARGUMENT` | 请求字段非法、枚举非法或范围非法。 | 返回具体字段路径和合法范围。 |
| `PERMISSION_DENIED` | 调用方无权执行该操作。 | 返回权限错误。 |
| `BUSY` | 设备正在处理冲突操作。 | 建议稍后重试。 |

### 3.4 `system.getShutdownSchedule`

**用途**：查询设备当前保存的关机计划；从未配置过时返回出厂默认计划。

| 项 | 内容 |
|---|---|
| 调用类型 | query |
| Params Schema | `SystemGetShutdownScheduleParams` |
| Result Schema | `SystemShutdownScheduleResult` |
| 是否触发事件 | 否 |
| 幂等性 / 异步性 | 幂等；同步返回当前保存的计划。 |
| 常见错误 | `NOT_SUPPORTED`, `INTERNAL_ERROR` |

#### 3.4.1 请求参数 Params：`SystemGetShutdownScheduleParams`

无请求字段（`fields: []`）；调用即返回当前保存的关机计划。

#### 3.4.2 返回结果 Result：`SystemShutdownScheduleResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `schedule` | `SystemSchedule` | yes | see §6.2.1 | none | 当前保存的关机计划（`enabled`、`triggerType`、`trigger`）；按保存形态返回，保存时省略的 `timezone` 在结果中同样省略。 |

#### 3.4.3 d block 示例

request:

```json
{
  "id": 104,
  "method": "system.getShutdownSchedule"
}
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
    "schedule": {
      "enabled": false,
      "triggerType": "weekly",
      "trigger": {
        "time": "22:00",
        "days": [6, 7]
      }
    }
  }
}
```

#### 3.4.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| 无 | query method 不应因查询触发状态变化事件。 | none | 无需处理。 |

#### 3.4.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `NOT_SUPPORTED` | 设备不支持定时关机计划（capability `supportsShutdownSchedule` 为 `false`）。 | 先查询 `system.lifecycle` 能力再调用。 |
| `INTERNAL_ERROR` | 设备读取计划时内部错误。 | 稍后重试。 |

#### 3.4.6 规则

- get 返回设备当前保存的那一条计划；没配置过时返回出厂默认计划（§3.10 规则 1）。
- 按保存时的形态返回：调用方设置时省略了 `timezone`，结果同样省略 `timezone`，设备不回填（§3.10 规则 1）。

### 3.5 `system.setShutdownSchedule`

**用途**：全量替换关机计划；校验通过才保存，返回保存后的计划。幂等。

| 项 | 内容 |
|---|---|
| 调用类型 | command |
| Params Schema | `SystemSetShutdownScheduleParams` |
| Result Schema | `SystemShutdownScheduleResult` |
| 是否触发事件 | 是，计划实际变化后触发 `system.lifecycleStateChanged`（reason 为 `schedule_updated`）；值未变化时不触发。 |
| 幂等性 / 异步性 | 幂等；重复提交相同计划成功且不重复发事件。 |
| 常见错误 | `NOT_SUPPORTED`, `INVALID_ARGUMENT`, `INVALID_STATE`, `PERMISSION_DENIED`, `INTERNAL_ERROR` |

#### 3.5.1 请求参数 Params：`SystemSetShutdownScheduleParams`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `schedule` | `SystemSchedule` | yes | see §6.2.1 | none | 全量替换的关机计划；`enabled`、`triggerType`、`trigger` 均必填，字段见 §6.2.1。 |

#### 3.5.2 返回结果 Result：`SystemShutdownScheduleResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `schedule` | `SystemSchedule` | yes | see §6.2.1 | none | 校验通过并保存后的计划；保存时省略的 `timezone` 保持省略。 |

#### 3.5.3 d block 示例

request:

```json
{
  "id": 105,
  "method": "system.setShutdownSchedule",
  "params": {
    "schedule": {
      "enabled": true,
      "triggerType": "weekly",
      "trigger": {
        "time": "22:00",
        "days": [1, 2, 3, 4, 5, 6, 7]
      }
    }
  }
}
```

success:

```json
{
  "id": 105,
  "status": {
    "ok": true,
    "code": 0
  },
  "result": {
    "schedule": {
      "enabled": true,
      "triggerType": "weekly",
      "trigger": {
        "time": "22:00",
        "days": [1, 2, 3, 4, 5, 6, 7]
      }
    }
  }
}
```

#### 3.5.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| `system.lifecycleStateChanged` | 保存的计划实际变化（提交内容与已保存计划不同）。 | `SystemLifecycleStateChangedEvent` | 用事件携带的计划快照对账；需要全量状态时调用对应 get method 校准。 |

#### 3.5.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `NOT_SUPPORTED` | 设备不支持定时关机计划（capability `supportsShutdownSchedule` 为 `false`）。 | 先查询 `system.lifecycle` 能力再调用。 |
| `INVALID_ARGUMENT` | `time` 不符合 `HH:mm` 正则、`days` 含 1–7 以外的值或重复、`timezone` 不是合法 IANA 时区 ID。 | 不保存；修正后重试。 |
| `INVALID_STATE` | 本计划启用后与另一条已启用计划按各自生效时区换算落在同一时刻。 | 不保存；调整时间，或按 §3.10 规则 6 的三步对调两条计划。 |
| `PERMISSION_DENIED` | 调用方无权设置定时关机计划。 | 授权后重试。 |
| `INTERNAL_ERROR` | 设备保存计划时内部错误。 | 稍后重试；set 幂等，可安全重发。 |

#### 3.5.6 规则

- 全量替换这一条计划，幂等；校验通过才保存，返回保存后的计划（§3.10 规则 2）。
- 参数校验失败返回 `INVALID_ARGUMENT` 且不保存（§3.10 规则 3）。
- 与另一条已启用计划同刻冲突返回 `INVALID_STATE` 且不保存（§3.10 规则 5）；对调两条计划的时间按 §3.10 规则 6 的三步执行。
- 设备串行地校验和保存 set 请求，并发到达的两个 set 不能绕过冲突校验（§3.10 规则 5）。
- 两条计划因其他原因（例如本地面板的改动）同时到点时，只执行重启、跳过当次关机（§3.10 规则 5）。
- 设备 SHOULD 对计划触发的动作做频控（最小间隔由产品定义），并 SHOULD 要求新设置或改动的计划在保存之后至少经过由产品定义的提前量才第一次执行；超过限制的那一次跳过不执行（§3.10 规则 13）。
- 定时关机后设备保持关机；调用方只在产品提供了开机途径时启用定时关机（§3.10 规则 11）。
- 设置计划要求调用方有相应权限，否则 `PERMISSION_DENIED`（§3.10 规则 12）。
- 保存的计划未实际变化时成功但不发事件（§3.10 规则 10）。

### 3.6 `system.cancelShutdownSchedule`

> **采纳状态**：本轮不采纳（保持 draft）。取消计划可用 `system.setShutdownSchedule` 把 `enabled` 设为 `false` 代替（全量替换语义，需带完整计划）。

**用途**：查询已配置的重启计划。

| 项 | 内容 |
|---|---|
| 调用类型 | action |
| Params Schema | `CancelShutdownScheduleParams` |
| Result Schema | `CancelScheduleResult` |
| 是否触发事件 | 是，状态实际变化后触发 `system.lifecycleStateChanged`。 |
| 幂等性 / 异步性 | 建议幂等；重复提交相同目标状态应成功，可不重复触发事件。 |
| 常见错误 | `NOT_SUPPORTED`, `INVALID_ARGUMENT`, `INVALID_STATE`, `BUSY`, `PERMISSION_DENIED` |

#### 3.6.1 请求参数 Params：`CancelShutdownScheduleParams`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `target` | string | no | target id | `default` | 动作对象；具体 target 集合由 capability 声明。 |
| `reason` | string | no | caller-defined reason | omitted | 调用方给出的动作原因。 |

#### 3.6.2 返回结果 Result：`CancelScheduleResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `accepted` | boolean | yes | `true`, `false` | none | 设备是否接受动作请求。 |
| `actionId` | string | no | opaque action id | omitted | 动作 ID，用于日志或异步关联。 |

#### 3.6.3 d block 示例

request:

```json
{
  "id": 106,
  "method": "system.cancelShutdownSchedule",
  "params": {
    "target": "system",
    "scheduleId": "shutdown-weekend",
    "reason": "operator_cancelled"
  }
}
```

success:

```json
{
  "id": 106,
  "status": {
    "ok": true,
    "code": 0
  },
  "result": {
    "accepted": true,
    "actionId": "cancel-shutdown-weekend"
  }
}
```

#### 3.6.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| `system.lifecycleStateChanged` | 该方法导致状态、配置或动作状态实际变化。 | `SystemLifecycleStateChangedEvent` | 可直接更新 UI；需要完整状态时调用对应 get method 校准。 |

#### 3.6.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `NOT_SUPPORTED` | 设备不支持该 feature、method、target 或 scope。 | 返回 unsupported feature/method/target。 |
| `INVALID_ARGUMENT` | 请求字段非法、枚举非法或范围非法。 | 返回具体字段路径和合法范围。 |
| `PERMISSION_DENIED` | 调用方无权执行该操作。 | 返回权限错误。 |
| `BUSY` | 设备正在处理冲突操作。 | 建议稍后重试。 |

### 3.7 `system.getLifecycleState`

**用途**：查询已配置的重启计划。

| 项 | 内容 |
|---|---|
| 调用类型 | query |
| Params Schema | `GetLifecycleStateParams` |
| Result Schema | `LifecycleState` |
| 是否触发事件 | 否 |
| 幂等性 / 异步性 | 幂等；同步返回当前快照。 |
| 常见错误 | `NOT_SUPPORTED`, `INVALID_ARGUMENT`, `PERMISSION_DENIED`, `UNAVAILABLE` |

#### 3.7.1 请求参数 Params：`GetLifecycleStateParams`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `target` | string | no | target id | `default` | 示例值 `system`；查询对象。 |

#### 3.7.2 返回结果 Result：`LifecycleState`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `lifecycleState` | string | yes | see example | none | 当前生命周期状态。 |
| `uptimeSeconds` | uint32 | yes | see example | none | 启动后运行时长，单位秒。 |
| `pendingAction` | string or null | yes | see example | none | 待执行动作；没有待执行动作时可为空。 |
| `sampledAt` | string timestamp | no | RFC 3339 | omitted | 结果采样时间；客户端可用于缓存和校准。 |

#### 3.7.3 d block 示例

request:

```json
{
  "id": 107,
  "method": "system.getLifecycleState",
  "params": {
    "target": "system"
  }
}
```

success:

```json
{
  "id": 107,
  "status": {
    "ok": true,
    "code": 0
  },
  "result": {
    "lifecycleState": "running",
    "uptimeSeconds": 86400,
    "pendingAction": null,
    "sampledAt": "2026-06-21T21:00:00Z"
  }
}
```

#### 3.7.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| 无 | query method 不应因查询触发状态变化事件。 | none | 无需处理。 |

#### 3.7.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `NOT_SUPPORTED` | 设备不支持该 feature、method、target 或 scope。 | 返回 unsupported feature/method/target。 |
| `INVALID_ARGUMENT` | 请求字段非法、枚举非法或范围非法。 | 返回具体字段路径和合法范围。 |
| `PERMISSION_DENIED` | 调用方无权执行该操作。 | 返回权限错误。 |
| `BUSY` | 设备正在处理冲突操作。 | 建议稍后重试。 |

### 3.8 `system.reboot`

**用途**：查询已配置的重启计划。

| 项 | 内容 |
|---|---|
| 调用类型 | action |
| Params Schema | `RebootParams` |
| Result Schema | `LifecycleActionResult` |
| 是否触发事件 | 是，状态实际变化后触发 `system.lifecycleStateChanged`。 |
| 幂等性 / 异步性 | 建议幂等；重复提交相同目标状态应成功，可不重复触发事件。 |
| 常见错误 | `NOT_SUPPORTED`, `INVALID_ARGUMENT`, `INVALID_STATE`, `BUSY`, `PERMISSION_DENIED` |

#### 3.8.1 请求参数 Params：`RebootParams`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `target` | string | no | target id | `default` | 动作对象；具体 target 集合由 capability 声明。 |
| `reason` | string | no | caller-defined reason | omitted | 调用方给出的动作原因。 |

#### 3.8.2 返回结果 Result：`LifecycleActionResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `accepted` | boolean | yes | `true`, `false` | none | 设备是否接受动作请求。 |
| `actionId` | string | no | opaque action id | omitted | 动作 ID，用于日志或异步关联。 |

#### 3.8.3 d block 示例

request:

```json
{
  "id": 108,
  "method": "system.reboot",
  "params": {
    "target": "system",
    "delaySeconds": 30,
    "policy": "graceful",
    "reason": "firmware_update_complete"
  }
}
```

success:

```json
{
  "id": 108,
  "status": {
    "ok": true,
    "code": 0
  },
  "result": {
    "accepted": true,
    "actionId": "reboot-20260621-001"
  }
}
```

#### 3.8.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| `system.lifecycleStateChanged` | 该方法导致状态、配置或动作状态实际变化。 | `SystemLifecycleStateChangedEvent` | 可直接更新 UI；需要完整状态时调用对应 get method 校准。 |

#### 3.8.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `NOT_SUPPORTED` | 设备不支持该 feature、method、target 或 scope。 | 返回 unsupported feature/method/target。 |
| `INVALID_ARGUMENT` | 请求字段非法、枚举非法或范围非法。 | 返回具体字段路径和合法范围。 |
| `PERMISSION_DENIED` | 调用方无权执行该操作。 | 返回权限错误。 |
| `BUSY` | 设备正在处理冲突操作。 | 建议稍后重试。 |

### 3.9 `system.shutdown`

**用途**：查询已配置的重启计划。

| 项 | 内容 |
|---|---|
| 调用类型 | action |
| Params Schema | `ShutdownParams` |
| Result Schema | `LifecycleActionResult` |
| 是否触发事件 | 是，状态实际变化后触发 `system.lifecycleStateChanged`。 |
| 幂等性 / 异步性 | 建议幂等；重复提交相同目标状态应成功，可不重复触发事件。 |
| 常见错误 | `NOT_SUPPORTED`, `INVALID_ARGUMENT`, `INVALID_STATE`, `BUSY`, `PERMISSION_DENIED` |

#### 3.9.1 请求参数 Params：`ShutdownParams`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `target` | string | no | target id | `default` | 动作对象；具体 target 集合由 capability 声明。 |
| `reason` | string | no | caller-defined reason | omitted | 调用方给出的动作原因。 |

#### 3.9.2 返回结果 Result：`LifecycleActionResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `accepted` | boolean | yes | `true`, `false` | none | 设备是否接受动作请求。 |
| `actionId` | string | no | opaque action id | omitted | 动作 ID，用于日志或异步关联。 |

#### 3.9.3 d block 示例

request:

```json
{
  "id": 109,
  "method": "system.shutdown",
  "params": {
    "target": "system",
    "delaySeconds": 60,
    "policy": "graceful",
    "reason": "scheduled_maintenance"
  }
}
```

success:

```json
{
  "id": 109,
  "status": {
    "ok": true,
    "code": 0
  },
  "result": {
    "accepted": true,
    "actionId": "shutdown-20260621-001"
  }
}
```

#### 3.9.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| `system.lifecycleStateChanged` | 该方法导致状态、配置或动作状态实际变化。 | `SystemLifecycleStateChangedEvent` | 可直接更新 UI；需要完整状态时调用对应 get method 校准。 |

#### 3.9.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `NOT_SUPPORTED` | 设备不支持该 feature、method、target 或 scope。 | 返回 unsupported feature/method/target。 |
| `INVALID_ARGUMENT` | 请求字段非法、枚举非法或范围非法。 | 返回具体字段路径和合法范围。 |
| `PERMISSION_DENIED` | 调用方无权执行该操作。 | 返回权限错误。 |
| `BUSY` | 设备正在处理冲突操作。 | 建议稍后重试。 |

### 3.10 定时计划通用规则

以下规则适用于 `system.getRebootSchedule`、`system.setRebootSchedule`、`system.getShutdownSchedule`、`system.setShutdownSchedule` 和 `system.lifecycleStateChanged`：

1. get 返回设备当前保存的那一条计划；没配置过时返回出厂默认计划。get 按保存时的形态返回：调用方设置时省略了 `timezone`，结果同样省略 `timezone`，设备不回填。
2. set 全量替换这一条计划，幂等；校验通过才保存，返回保存后的计划。
3. `time` 不符合 `^([01]\d|2[0-3]):[0-5]\d$`、`days` 含 1–7 以外的值或重复、`timezone` 不是合法的 IANA 时区 ID 时，返回 `INVALID_ARGUMENT`，不保存。
4. `days` 为空表示不触发；`enabled` 为 true 且 `days` 为空是合法取值，用于无损承载平台默认值。
5. 冲突判定：两条计划都启用，且按各自的生效时区（显式指定的或设备本地的）换算后落在同一时刻，则不保存，返回 `INVALID_STATE`。设备必须串行地校验和保存 set 请求，并发到达的两个 set 不能绕过冲突判定。两条计划因其他原因（例如本地面板的改动）仍然同时到点时，只执行重启、跳过当次关机。
6. 对调两条计划的触发时间：先把关机计划设为不启用，再设重启计划，最后把关机计划设回启用。两次 set 不是原子操作；某一步失败时设备处于中间状态，set 幂等，重试该步即可。
7. 触发按生效时区（显式指定的 timezone，省略时是设备本地时区）的日历时间判断。某天该日历时间不存在（夏令时拨快）当天跳过；出现两次（拨回）取第一次。
8. 错过的触发不补执行：触发时刻设备不处于运行状态（已关机、休眠），或时钟跳变越过触发时刻，视为错过、等下一次；设备 MAY 容忍产品定义的短时抖动。「最近一次已执行」标记 MUST 在设备重启后保持；同一生效时区的日历时刻最多执行一次。
9. 计划在设备重启、断电、launcher 重启后保持；恢复出厂设置后回到默认。默认计划为 `enabled` 为 false、`triggerType` 为 weekly；出厂 `time` 和 `days` 由产品定义但必须合法（见 §12）。
10. 只有计划实际变化才发 `system.lifecycleStateChanged`，事件带变化后的计划；set 触发的 reason 是 `schedule_updated`，恢复出厂是 `restore_default`。
11. 定时关机后设备保持关机；AXTP 本轮不定义定时开机，调用方只在产品提供了开机途径时启用定时关机。
12. 设置计划要求调用方有相应权限，否则返回 `PERMISSION_DENIED`。
13. 设备 SHOULD 对计划触发的动作做频控（最小间隔由产品定义），并 SHOULD 要求新设置或改动的计划在保存之后至少经过由产品定义的提前量才第一次执行；超过限制的那一次跳过不执行。
9. 计划在设备重启、断电、launcher 重启后保持；恢复出厂设置后回到默认。默认计划为 `enabled` 为 false、`triggerType` 为 weekly；出厂 `time` 和 `days` 由产品定义但必须合法（见 §12）。
10. 只有计划实际变化才发 `system.lifecycleStateChanged`，事件带变化后的计划；set 触发的 reason 是 `schedule_updated`，恢复出厂是 `restore_default`。
11. 定时关机后设备保持关机；AXTP 本轮不定义定时开机，调用方只在产品提供了开机途径时启用定时关机。
12. 设置计划要求调用方有相应权限，否则返回 `PERMISSION_DENIED`。

## 4. 事件 Events

### 4.0 事件速览

| Event | 触发条件 | Payload Schema | 客户端处理建议 | 状态 |
|---|---|---|---|---|
| `system.lifecycleStateChanged` | 保存的重启或关机计划实际变化（set 或恢复出厂） | `SystemLifecycleStateChangedEvent` | 用事件携带的计划快照对账；事件丢失或重连后调用对应 get method 校准 | generated |
| `system.stateChanged` | runtime online、health、uptime 或 recovery 状态变化 | `StateChangedEvent` | 更新 UI 或调用对应 get method 校准 | draft |

### 4.1 `system.lifecycleStateChanged`

**触发条件**：保存的重启或关机计划实际变化；由 `system.setRebootSchedule` / `system.setShutdownSchedule` 触发，恢复出厂设置导致的计划回默认同样触发。提交内容与已保存计划一致时 MUST NOT 发事件。

事件编号说明：已采纳事件从 `0x0301` 起顺序分配，本事件取 `0x0301`；归档候选表（docs/archive 的 event-candidates 附录 5.4 节）曾把本事件记为 `0x0302`，以 registry / generated 为准。

#### 4.1.1 Payload：`SystemLifecycleStateChangedEvent`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `changedFields` | string[] | yes | `rebootSchedule`, `shutdownSchedule` | none | 实际变化的计划字段名。 |
| `source` | string enum | no | `remoteApp`, `localPanel`, `devicePolicy`, `adapter`, `unknown` | omitted | 变化来源。 |
| `reason` | string enum | no | `schedule_updated`, `restore_default`, `unknown` | omitted | 变化原因；set 为 `schedule_updated`，恢复出厂为 `restore_default`。 |
| `stateRevision` | uint32 | no | 单调递增 | omitted | 计划状态版本，用于多端同步和事件去重。 |
| `rebootSchedule` | `SystemSchedule` | no | see §6.2.1 | omitted | 变化后的重启计划快照；`changedFields` 含 `rebootSchedule` 时携带。 |
| `shutdownSchedule` | `SystemSchedule` | no | see §6.2.1 | omitted | 变化后的关机计划快照；`changedFields` 含 `shutdownSchedule` 时携带。 |

#### 4.1.2 d block 示例

```json
{
  "event": "system.lifecycleStateChanged",
  "intent": 1,
  "data": {
    "changedFields": ["rebootSchedule"],
    "source": "remoteApp",
    "reason": "schedule_updated",
    "stateRevision": 5,
    "rebootSchedule": {
      "enabled": true,
      "triggerType": "weekly",
      "trigger": {
        "time": "03:00",
        "days": [1, 2, 3, 4, 5]
      }
    }
  }
}
```

#### 4.1.3 客户端处理建议

| 场景 | 建议 |
|---|---|
| 事件携带变化后的计划快照 | 直接用快照对账并更新本地缓存；需要全量状态时调用对应 get method。 |
| `changedFields` 只含一个字段 | 另一条计划未变化，无需重新 get。 |
| event 丢失或重连 | 重连后调用 `system.getRebootSchedule` / `system.getShutdownSchedule` 校准。 |

#### 4.1.4 规则

- Event MUST 使用 `op=6`。
- Event MUST NOT 携带 `d.id`。
- Event payload MUST 放在 `d.data` 中。
- 只有保存的计划实际变化才发事件；重复 set 相同内容成功但 MUST NOT 发事件（§3.10 规则 10）。
- set 触发时 `reason` 为 `schedule_updated`；恢复出厂触发时为 `restore_default`。

### 4.2 `system.stateChanged`

**触发条件**：runtime online、health、uptime 或 recovery 状态变化。

#### 4.2.1 Payload：`StateChangedEvent`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `changedFields` | string[] | no | field path array | omitted | 变化字段路径。 |
| `state` | object | no | see schema | omitted | 变化后的状态、配置或摘要。 |
| `source` | string enum | no | `remoteApp`, `localPanel`, `devicePolicy`, `adapter`, `unknown` | `unknown` | 状态变化来源。 |
| `reason` | string enum | no | feature-specific | `unknown` | 状态变化原因。 |
| `stateRevision` | uint32 | no | monotonic counter | omitted | 状态版本，用于多端同步和去重。 |

#### 4.2.2 d block 示例

```json
{
  "event": "system.stateChanged",
  "intent": 1,
  "data": {
    "changedFields": [
      "state"
    ],
    "state": {
      "target": "device",
      "allowRemoteReboot": true,
      "drainTimeoutSeconds": 30
    },
    "source": "remoteApp",
    "reason": "lifecycle_action",
    "stateRevision": 1
  }
}
```

#### 4.2.3 客户端处理建议

| 场景 | 建议 |
|---|---|
| payload 是完整状态 | 可直接更新 UI 或本地缓存。 |
| payload 是变化片段 | 调用对应 get method 校准完整状态。 |
| event 丢失或重连 | 重连后主动调用 get method 校准。 |

#### 4.2.4 规则

- Event MUST 使用 `op=6`。
- Event MUST NOT 携带 `d.id`。
- Event payload MUST 放在 `d.data` 中。

## 5. Capability

Capability name: `system.lifecycle`（capabilityId `0x0301`）。

设备通过 capability 声明是否支持该 feature，以及支持哪些范围、模式、对象或约束。Capability 字段只描述“设备能做什么”，不得混入 method params/result 或 event payload。

| 能力字段 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `supportsRebootSchedule` | boolean | yes | `true`, `false` | none | 是否支持定时重启计划（`system.getRebootSchedule` / `system.setRebootSchedule`）。 |
| `supportsShutdownSchedule` | boolean | yes | `true`, `false` | none | 是否支持定时关机计划（`system.getShutdownSchedule` / `system.setShutdownSchedule`）。 |
| `supportedTriggerTypes` | string[] | yes | `SystemSchedule.triggerType` 枚举子集（当前 `weekly`） | none | 支持的触发方式。 |

## 6. 字段 / Schemas

### 6.1 Schema 层级速览

```text
SystemGetRebootScheduleParams / SystemGetShutdownScheduleParams   空请求（fields: []）
SystemSetRebootScheduleParams / SystemSetShutdownScheduleParams   schedule
SystemRebootScheduleResult / SystemShutdownScheduleResult         schedule
SystemSchedule                                                    enabled / triggerType / trigger（variants 判别）
SystemWeeklyTrigger                                               time / days / timezone
SystemLifecycleStateChangedEvent                                  changedFields / source / reason / stateRevision / rebootSchedule / shutdownSchedule
SystemLifecycleCapability                                         supportsRebootSchedule / supportsShutdownSchedule / supportedTriggerTypes
```

### 6.2 请求与响应 Schemas

| Schema | 用途 | 字段定义 |
|---|---|---|
| `SystemGetRebootScheduleParams` | `system.getRebootSchedule` request params | 无字段（`fields: []`），见 §3.1。 |
| `SystemRebootScheduleResult` | `system.getRebootSchedule` / `system.setRebootSchedule` result | `schedule` 一个字段，见 §3.1。 |
| `SystemSetRebootScheduleParams` | `system.setRebootSchedule` request params | `schedule` 一个字段，见 §3.2。 |
| `SystemGetShutdownScheduleParams` | `system.getShutdownSchedule` request params | 无字段（`fields: []`），见 §3.4。 |
| `SystemShutdownScheduleResult` | `system.getShutdownSchedule` / `system.setShutdownSchedule` result | `schedule` 一个字段，见 §3.4。 |
| `SystemSetShutdownScheduleParams` | `system.setShutdownSchedule` request params | `schedule` 一个字段，见 §3.5。 |
| `SystemSchedule` | 重启、关机计划共享对象（params/result/event） | 见 §6.2.1。 |
| `SystemWeeklyTrigger` | weekly 触发对象（`SystemSchedule.trigger` 变体） | 见 §6.2.2。 |

#### 6.2.1 计划对象：`SystemSchedule`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `enabled` | boolean | yes | `true`, `false` | none | 是否启用。`enabled` 为 true 且 `days` 为空是合法取值，表示计划启用但永不触发（§3.10 规则 4）。 |
| `triggerType` | string enum | yes | `weekly` | none | 触发方式，判别 `trigger` 的变体 schema。 |
| `trigger` | object | yes | `weekly` → `SystemWeeklyTrigger` | none | 触发定义；`triggerType` 的取值选择变体 schema。 |

计划对象语义（详见 §3.10）：set 全量替换、get 返回保存形态；计划在设备重启、断电、launcher 重启后保持，恢复出厂后回到默认（`enabled` 为 false、`triggerType` 为 weekly，出厂 `time` 和 `days` 由产品定义，见 §12）。

#### 6.2.2 周触发对象：`SystemWeeklyTrigger`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `time` | string | yes | `HH:mm`，正则 `^([01]\d|2[0-3]):[0-5]\d$` | none | 日历时间；按生效时区（显式指定的 timezone，省略时是设备本地时区）判断触发，夏令时拨快当天跳过、拨回取第一次，错过不补执行（§3.10 规则 7、8）。 |
| `days` | uint8[] | yes | 1–7，1=周一；不得重复，顺序不计，可为空 | none | 生效星期。1–7 以外的值或重复返回 `INVALID_ARGUMENT`；空数组表示不触发。 |
| `timezone` | string | no | IANA 时区 ID | omitted | 评估 `time`、`days` 与冲突判定用的生效时区；省略表示设备本地时区。按保存形态返回，省略保持省略。 |

### 6.3 Capability Schemas

| Schema | Capability | 字段定义 |
|---|---|---|
| `SystemLifecycleCapability` | `system.lifecycle` | `supportsRebootSchedule`、`supportsShutdownSchedule`、`supportedTriggerTypes`，见 §5。 |

### 6.4 Event Schemas

| Schema | Event | 字段定义 |
|---|---|---|
| `SystemLifecycleStateChangedEvent` | `system.lifecycleStateChanged` | 见 `system.lifecycleStateChanged` 事件小节。 |
| `StateChangedEvent` | `system.stateChanged` | 见 `system.stateChanged` 事件小节。 |

## 9. Legacy 映射（旧指令映射）

> **证据源**：旧协议命令定义见 `workspace/legacy-migration/evidence/NearHub-Launcher数字标牌设备管理通用管理命令.md`（GetScheduleConfig :677、SetScheduleConfig :712）；平台 AXDP 契约为 `{ enabled, time "HH:mm", days [1-7], 1=周一 }`、shutdown 与 reboot 各一条（平台仓库 `packages/device-sdk/src/protocol/rpc-contract.ts`，不在本仓库）。

### 9.0 映射总览

| Legacy entry | 证据源 / 状态 | Direction | AXTP target |
|---|---|---|---|
| `GetScheduleConfig` | 已研发（evidence :677） | Server ↔ Device 双向 | `system.getShutdownSchedule` + `system.getRebootSchedule` |
| `SetScheduleConfig` | 已研发（evidence :712） | Server ↔ Device 双向 | `system.setShutdownSchedule` + `system.setRebootSchedule`（先关机后重启） |

### 9.1 GetScheduleConfig

Legacy 请求无参数，响应为顶层 `{ shutdown: {...}, reboot: {...} }`。Adapter 拆成两次 AXTP get 调用后合并。

| Legacy 字段 | Legacy 类型 | AXTP 字段 | 类型 | 转换说明 |
|---|---|---|---|---|
| *(无参数)* | — | *(无参数)* | — | 两个 get 的 Params 均为空（`fields: []`）。 |
| `shutdown.enabled` | Boolean | `result.schedule.enabled`（`system.getShutdownSchedule`） | bool | 直传。 |
| `shutdown.time` | String（`HH:mm`） | `result.schedule.trigger.time` | string | 直传；AXTP 校验正则 `^([01]\d|2[0-3]):[0-5]\d$`。 |
| `shutdown.days` | Number[]（`[1..7]`，1=周一） | `result.schedule.trigger.days` | uint8[] | 直传；AXTP 取值 1–7 且 1=周一。 |
| `reboot.enabled` / `reboot.time` / `reboot.days` | 同 `shutdown.*` | `system.getRebootSchedule` 的 `result.schedule.*` 对应字段 | — | 同上，命令换成 `system.getRebootSchedule`。 |

> **Adapter 说明**：Legacy 响应是顶层 `shutdown` / `reboot` 两个对象；AXTP 按动作拆成两个独立 method。Adapter 需发起两次 get 并把结果拼回 legacy 顶层结构。`days` 对账时顺序不计。

### 9.2 SetScheduleConfig

Legacy 请求为顶层 `{ shutdown: {...}, reboot: {...} }`，响应 `{ ok: true }`。Adapter 拆成两次 AXTP set：先 `system.setShutdownSchedule`，后 `system.setRebootSchedule`。

| Legacy 字段 | Legacy 类型 | AXTP 字段 | 类型 | 转换说明 |
|---|---|---|---|---|
| `shutdown.enabled` / `shutdown.time` / `shutdown.days` | Boolean / String / Number[] | `params.schedule.enabled` / `params.schedule.trigger.time` / `params.schedule.trigger.days`（`system.setShutdownSchedule`） | bool / string / uint8[] | 直传；shutdown 对 `shutdownSchedule`。AXTP 需补 `triggerType: "weekly"`。 |
| `reboot.enabled` / `reboot.time` / `reboot.days` | Boolean / String / Number[] | `params.schedule.enabled` / `params.schedule.trigger.time` / `params.schedule.trigger.days`（`system.setRebootSchedule`） | bool / string / uint8[] | 直传；reboot 对 `rebootSchedule`。AXTP 需补 `triggerType: "weekly"`。 |
| `ok` | Boolean | *(标准 success status)* | — | Legacy `{ ok: true }` 映射为 AXTP `status: { ok: true, code: 0 }`。AXTP 的 set 返回保存后的计划，Adapter 可丢弃或留作对账。 |

> **Adapter 说明**：
> - 任一 set 返回 `INVALID_STATE` 时先区分原因：只有对调两条计划的触发时间时才按 §3.10 规则 6 的三步执行（先禁用关机计划，再设重启计划，最后重新启用关机计划）；如果是两条计划真的被设成同一时刻的误配，不套用三步，修正期望值（调整其中一条的触发时间）后再重新同步。
> - 三步执行里第 3 步被拒绝时，关机计划会停留在不启用状态，调用方要重新同步。
> - 两次 set 不是原子的：第一步成功、第二步失败时设备处于中间状态；set 幂等，重试失败的那一步即可。
> - 星期编号按 1=周一（1–7）登记；legacy 证据与平台 AXDP 契约一致，但现有固件的实际约定要由适配层核对（见 §12）。

## 12. 待确认问题

| 问题 | 影响 | 当前建议 | 状态 |
|---|---|---|---|
| 现有固件的星期编号约定（AXTP `days` 按 1=周一登记） | Adapter 直传还是换算 `days`；固件若不是 1=周一需要映射表 | 协议固定 1=周一（ISO 8601）；适配层在接入固件前核对实际约定 | `[REVIEW-ASK]` |
| 出厂默认计划的 `time` 和 `days` | get 在未配置时的返回值、恢复出厂后的值 | 协议只要求默认计划不启用且取值合法；具体 `time`、`days` 由产品定义后补充（legacy 证据文档的 22:00/04:00、days 1–7 只是 legacy 默认值，不等于本协议设备的出厂默认） | `[REVIEW-ASK]` |
