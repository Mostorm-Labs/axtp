---
status: draft
contract: false
generated: false
domain: file
feature: file.transfer
registry:
lastReviewed: 2026-06-15
---

# file.transfer

## 0. 速读结论

| 项目 | 内容 |
|---|---|
| 这个能力做什么 | 通用文件上传、下载、分片、校验、断点续传和传输状态。 |
| 当前状态 | draft |
| 是否可直接实现 | 否。本文是 protocol draft；正式实现以 registry / generated 为准。 |
| 主要交互 | RPC + EVENT + STREAM |
| 是否使用 STREAM | 是，文件数据通过支持 STREAM 的 Standard Framed 链路传输。 |
| Registry readiness | partial |
| Conformance | needed |
| 主要未决问题 | schema 字段、错误模型、legacy 映射和 conformance case 仍需人工确认。 |

## 1. 功能说明

`file.transfer` 用于通用文件上传、下载、分片、校验、断点续传和传输状态。

## 2. 能力边界

| 类型 | 内容 |
|---|---|
| 包含 | file.transfer 的能力发现、配置、状态、动作或事件。 |
| 包含 | 与 file.transfer 直接相关的 method/event/schema 草案。 |
| 包含 | 已确认 legacy 协议到 file.transfer 的语义归类。 |
| 不包含 | 业务域决定传输什么文件；file 域只负责通用文件数据面和文件传输状态。 |
| 不包含 | method/event 数值 ID 分配；数值以 contract/registry/generated 为准。 |
| 不包含 | 未确认旧协议 payload 的稳定映射。 |
| 数据面 | 业务控制通过 RPC method/event 完成，文件数据复用 AXTP Core STREAM。 |

## 3. 方法 Methods

### 3.0 方法速览

| Method | 调用类型 | 用途 | Params Schema | Result Schema | 是否触发事件 | 状态 |
|---|---|---|---|---|---|---|
| `file.beginTransfer` | action | 开始文件上传或下载传输 | `BeginTransferParams` | `BeginTransferResult` | 是，`file.transferStateChanged` | draft |
| `file.endTransfer` | action | 结束文件传输 | `EndTransferParams` | `EndTransferResult` | 是，`file.transferStateChanged` | draft |
| `file.cancelTransfer` | action | 取消文件传输 | `CancelTransferParams` | `CancelTransferResult` | 是，`file.transferStateChanged` | draft |
| `file.resumeTransfer` | action | 恢复文件传输 | `ResumeTransferParams` | `ResumeTransferResult` | 是，`file.transferStateChanged` | draft |
| `file.getTransferState` | query | 查询文件传输状态 | `GetTransferStateParams` | `GetTransferStateResult` | 否 | draft |

### 3.1 `file.beginTransfer`

**用途**：开始文件上传或下载传输。

| 项 | 内容 |
|---|---|
| 调用类型 | action |
| Params Schema | `BeginTransferParams` |
| Result Schema | `BeginTransferResult` |
| 是否触发事件 | 是，状态实际变化后触发 `file.transferStateChanged`。 |
| 幂等性 / 异步性 | 建议幂等；重复提交相同目标状态应成功，可不重复触发事件。 |
| 常见错误 | `NOT_SUPPORTED`, `INVALID_ARGUMENT`, `INVALID_STATE`, `BUSY`, `PERMISSION_DENIED` |

#### 3.1.1 请求参数 Params：`BeginTransferParams`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `target` | string | no | target id | `default` | 动作对象；具体 target 集合由 capability 声明。 |
| `reason` | string | no | caller-defined reason | omitted | 调用方给出的动作原因。 |

#### 3.1.2 返回结果 Result：`BeginTransferResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `accepted` | boolean | yes | `true`, `false` | none | 设备是否接受动作请求。 |
| `actionId` | string | no | opaque action id | omitted | 动作 ID，用于日志或异步关联。 |

#### 3.1.3 d block 示例

request:

```json
{
  "id": 101,
  "method": "file.beginTransfer",
  "params": {
    "target": "file-transfer",
    "reason": "transfer_progress"
  }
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
    "accepted": true,
    "actionId": "file-begintransfer-20260615-001"
  }
}
```

#### 3.1.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| `file.transferStateChanged` | 该方法导致状态、配置或动作状态实际变化。 | `TransferStateChangedEvent` | 可直接更新 UI；需要完整状态时调用对应 get method 校准。 |

#### 3.1.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `NOT_SUPPORTED` | 设备不支持该 feature、method、target 或 scope。 | 返回 unsupported feature/method/target。 |
| `INVALID_ARGUMENT` | 请求字段非法、枚举非法或范围非法。 | 返回具体字段路径和合法范围。 |
| `PERMISSION_DENIED` | 调用方无权执行该操作。 | 返回权限错误。 |
| `BUSY` | 设备正在处理冲突操作。 | 建议稍后重试。 |

### 3.2 `file.endTransfer`

**用途**：结束文件传输。

| 项 | 内容 |
|---|---|
| 调用类型 | action |
| Params Schema | `EndTransferParams` |
| Result Schema | `EndTransferResult` |
| 是否触发事件 | 是，状态实际变化后触发 `file.transferStateChanged`。 |
| 幂等性 / 异步性 | 建议幂等；重复提交相同目标状态应成功，可不重复触发事件。 |
| 常见错误 | `NOT_SUPPORTED`, `INVALID_ARGUMENT`, `INVALID_STATE`, `BUSY`, `PERMISSION_DENIED` |

#### 3.2.1 请求参数 Params：`EndTransferParams`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `target` | string | no | target id | `default` | 动作对象；具体 target 集合由 capability 声明。 |
| `reason` | string | no | caller-defined reason | omitted | 调用方给出的动作原因。 |

#### 3.2.2 返回结果 Result：`EndTransferResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `accepted` | boolean | yes | `true`, `false` | none | 设备是否接受动作请求。 |
| `actionId` | string | no | opaque action id | omitted | 动作 ID，用于日志或异步关联。 |

#### 3.2.3 d block 示例

request:

```json
{
  "id": 102,
  "method": "file.endTransfer",
  "params": {
    "target": "file-transfer",
    "reason": "transfer_progress"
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
    "accepted": true,
    "actionId": "file-endtransfer-20260615-001"
  }
}
```

#### 3.2.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| `file.transferStateChanged` | 该方法导致状态、配置或动作状态实际变化。 | `TransferStateChangedEvent` | 可直接更新 UI；需要完整状态时调用对应 get method 校准。 |

#### 3.2.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `NOT_SUPPORTED` | 设备不支持该 feature、method、target 或 scope。 | 返回 unsupported feature/method/target。 |
| `INVALID_ARGUMENT` | 请求字段非法、枚举非法或范围非法。 | 返回具体字段路径和合法范围。 |
| `PERMISSION_DENIED` | 调用方无权执行该操作。 | 返回权限错误。 |
| `BUSY` | 设备正在处理冲突操作。 | 建议稍后重试。 |

### 3.3 `file.cancelTransfer`

**用途**：取消文件传输。

| 项 | 内容 |
|---|---|
| 调用类型 | action |
| Params Schema | `CancelTransferParams` |
| Result Schema | `CancelTransferResult` |
| 是否触发事件 | 是，状态实际变化后触发 `file.transferStateChanged`。 |
| 幂等性 / 异步性 | 建议幂等；重复提交相同目标状态应成功，可不重复触发事件。 |
| 常见错误 | `NOT_SUPPORTED`, `INVALID_ARGUMENT`, `INVALID_STATE`, `BUSY`, `PERMISSION_DENIED` |

#### 3.3.1 请求参数 Params：`CancelTransferParams`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `target` | string | no | target id | `default` | 动作对象；具体 target 集合由 capability 声明。 |
| `reason` | string | no | caller-defined reason | omitted | 调用方给出的动作原因。 |

#### 3.3.2 返回结果 Result：`CancelTransferResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `accepted` | boolean | yes | `true`, `false` | none | 设备是否接受动作请求。 |
| `actionId` | string | no | opaque action id | omitted | 动作 ID，用于日志或异步关联。 |

#### 3.3.3 d block 示例

request:

```json
{
  "id": 103,
  "method": "file.cancelTransfer",
  "params": {
    "target": "file-transfer",
    "reason": "transfer_progress"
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
    "actionId": "file-canceltransfer-20260615-001"
  }
}
```

#### 3.3.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| `file.transferStateChanged` | 该方法导致状态、配置或动作状态实际变化。 | `TransferStateChangedEvent` | 可直接更新 UI；需要完整状态时调用对应 get method 校准。 |

#### 3.3.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `NOT_SUPPORTED` | 设备不支持该 feature、method、target 或 scope。 | 返回 unsupported feature/method/target。 |
| `INVALID_ARGUMENT` | 请求字段非法、枚举非法或范围非法。 | 返回具体字段路径和合法范围。 |
| `PERMISSION_DENIED` | 调用方无权执行该操作。 | 返回权限错误。 |
| `BUSY` | 设备正在处理冲突操作。 | 建议稍后重试。 |

### 3.4 `file.resumeTransfer`

**用途**：恢复文件传输。

| 项 | 内容 |
|---|---|
| 调用类型 | action |
| Params Schema | `ResumeTransferParams` |
| Result Schema | `ResumeTransferResult` |
| 是否触发事件 | 是，状态实际变化后触发 `file.transferStateChanged`。 |
| 幂等性 / 异步性 | 建议幂等；重复提交相同目标状态应成功，可不重复触发事件。 |
| 常见错误 | `NOT_SUPPORTED`, `INVALID_ARGUMENT`, `INVALID_STATE`, `BUSY`, `PERMISSION_DENIED` |

#### 3.4.1 请求参数 Params：`ResumeTransferParams`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `target` | string | no | target id | `default` | 动作对象；具体 target 集合由 capability 声明。 |
| `reason` | string | no | caller-defined reason | omitted | 调用方给出的动作原因。 |

#### 3.4.2 返回结果 Result：`ResumeTransferResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `accepted` | boolean | yes | `true`, `false` | none | 设备是否接受动作请求。 |
| `actionId` | string | no | opaque action id | omitted | 动作 ID，用于日志或异步关联。 |

#### 3.4.3 d block 示例

request:

```json
{
  "id": 104,
  "method": "file.resumeTransfer",
  "params": {
    "target": "file-transfer",
    "reason": "transfer_progress"
  }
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
    "accepted": true,
    "actionId": "file-resumetransfer-20260615-001"
  }
}
```

#### 3.4.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| `file.transferStateChanged` | 该方法导致状态、配置或动作状态实际变化。 | `TransferStateChangedEvent` | 可直接更新 UI；需要完整状态时调用对应 get method 校准。 |

#### 3.4.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `NOT_SUPPORTED` | 设备不支持该 feature、method、target 或 scope。 | 返回 unsupported feature/method/target。 |
| `INVALID_ARGUMENT` | 请求字段非法、枚举非法或范围非法。 | 返回具体字段路径和合法范围。 |
| `PERMISSION_DENIED` | 调用方无权执行该操作。 | 返回权限错误。 |
| `BUSY` | 设备正在处理冲突操作。 | 建议稍后重试。 |

### 3.5 `file.getTransferState`

**用途**：查询文件传输状态。

| 项 | 内容 |
|---|---|
| 调用类型 | query |
| Params Schema | `GetTransferStateParams` |
| Result Schema | `GetTransferStateResult` |
| 是否触发事件 | 否 |
| 幂等性 / 异步性 | 幂等；同步返回当前快照。 |
| 常见错误 | `NOT_SUPPORTED`, `INVALID_ARGUMENT`, `PERMISSION_DENIED`, `UNAVAILABLE` |

#### 3.5.1 请求参数 Params：`GetTransferStateParams`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `target` | string | no | target id | `default` | 示例值 `file-transfer`；查询对象。 |

#### 3.5.2 返回结果 Result：`GetTransferStateResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `state` | object | yes | see schema | none | 当前结果对象；示例字段包括 `target`、`transferId`、`state`、`transferredBytes`。 |
| `sampledAt` | string timestamp | no | RFC 3339 | omitted | 结果采样时间；客户端可用于缓存和校准。 |

#### 3.5.3 d block 示例

request:

```json
{
  "id": 105,
  "method": "file.getTransferState",
  "params": {
    "target": "file-transfer"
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
    "state": {
      "target": "file-transfer",
      "transferId": "transfer-20260615-001",
      "state": "running",
      "transferredBytes": 524288
    },
    "sampledAt": "2026-06-15T08:00:05Z"
  }
}
```

#### 3.5.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| 无 | query method 不应因查询触发状态变化事件。 | none | 无需处理。 |

#### 3.5.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `NOT_SUPPORTED` | 设备不支持该 feature、method、target 或 scope。 | 返回 unsupported feature/method/target。 |
| `INVALID_ARGUMENT` | 请求字段非法、枚举非法或范围非法。 | 返回具体字段路径和合法范围。 |
| `PERMISSION_DENIED` | 调用方无权执行该操作。 | 返回权限错误。 |
| `BUSY` | 设备正在处理冲突操作。 | 建议稍后重试。 |

## 4. 事件 Events

### 4.0 事件速览

| Event | 触发条件 | Payload Schema | 客户端处理建议 | 状态 |
|---|---|---|---|---|
| `file.transferStateChanged` | 文件传输状态变化 | `TransferStateChangedEvent` | 更新 UI 或调用对应 get method 校准 | draft |
| `file.transferProgressReported` | 文件传输进度上报 | `TransferProgressReportedEvent` | 更新 UI 或调用对应 get method 校准 | draft |

### 4.1 `file.transferStateChanged`

**触发条件**：文件传输状态变化。

#### 4.1.1 Payload：`TransferStateChangedEvent`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `changedFields` | string[] | no | field path array | omitted | 变化字段路径。 |
| `state` | object | no | see schema | omitted | 变化后的状态、配置或摘要。 |
| `source` | string enum | no | `remoteApp`, `localPanel`, `devicePolicy`, `adapter`, `unknown` | `unknown` | 状态变化来源。 |
| `reason` | string enum | no | feature-specific | `unknown` | 状态变化原因。 |
| `stateRevision` | uint32 | no | monotonic counter | omitted | 状态版本，用于多端同步和去重。 |

#### 4.1.2 d block 示例

```json
{
  "event": "file.transferStateChanged",
  "intent": 1,
  "data": {
    "changedFields": [
      "state",
      "transferredBytes"
    ],
    "state": {
      "target": "file-transfer",
      "direction": "download",
      "fileId": "logs/system.log",
      "resume": true
    },
    "source": "remoteApp",
    "reason": "transfer_progress",
    "stateRevision": 1
  }
}
```

#### 4.1.3 客户端处理建议

| 场景 | 建议 |
|---|---|
| payload 是完整状态 | 可直接更新 UI 或本地缓存。 |
| payload 是变化片段 | 调用对应 get method 校准完整状态。 |
| event 丢失或重连 | 重连后主动调用 get method 校准。 |

#### 4.1.4 规则

- Event MUST 使用 `op=6`。
- Event MUST NOT 携带 `d.id`。
- Event payload MUST 放在 `d.data` 中。

### 4.2 `file.transferProgressReported`

**触发条件**：文件传输进度上报。

#### 4.2.1 Payload：`TransferProgressReportedEvent`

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
  "event": "file.transferProgressReported",
  "intent": 1,
  "data": {
    "changedFields": [
      "state",
      "transferredBytes"
    ],
    "state": {
      "target": "file-transfer",
      "direction": "download",
      "fileId": "logs/system.log",
      "resume": true
    },
    "source": "remoteApp",
    "reason": "transfer_progress",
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

Capability name: `file.transfer`。

设备通过 capability 声明是否支持该 feature，以及支持哪些范围、模式、对象或约束。Capability 字段只描述“设备能做什么”，不得混入 method params/result 或 event payload。

| 能力字段 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `capability` | string | yes | fixed `file.transfer` | none | capability 名称。 |
| `supportedTargets` | string[] | no | target id array | omitted | 支持的对象、通道、端口、组件或 scope。 |

## 文件传输字段补充

[REVIEW-DRAFT] 以下字段用于将文件传输 RPC 与 [AXTP Core STREAM](../../../specs/20-core.md#stream) 关联。示例遵循 [协议草案约定](../draft-conventions.md)。

| Schema | 新增字段 | 说明 |
|---|---|---|
| BeginTransferParams / ResumeTransferParams | `direction: string`, `path: string`, `objectKind: string` | `upload` 或 `download`。路径与 file.storage 一致。`objectKind` 默认 `file`，目录上传使用 `directory`。 |
| BeginTransferParams / ResumeTransferParams | `transferKey: string`, `size: uint64` | 普通文件上传要求 32 位十六进制字符（16 字节）和总大小。相同 key 必须对应相同路径、大小和内容。 |
| BeginTransferParams / ResumeTransferParams | `offset: uint64`, `length: uint64`, `expectedSize: uint64`, `expectedMtimeNs: uint64` | 下载范围，默认偏移 0。默认窗口模式最多 262144 字节，适合预览。连续模式省略 length 时发送到文件末尾。已有文件版本时同时传两个 expected 字段。 |
| BeginTransferParams / ResumeTransferParams | `continuous: boolean` | 可选，仅下载使用。true 建立连续下载 STREAM，false 或省略时保留窗口模式。 |
| BeginTransferResult / ResumeTransferResult | `continuous: boolean` | 连续下载被接受时必须返回 true。 |
| BeginTransferResult / ResumeTransferResult | `transferId: uint32`, `streamId: uint32`, `offset: uint64`, `length: uint64`, `size: uint64`, `mtimeNs: uint64` | 传输与 stream 在当前会话内绑定。上传 offset 为暂存文件当前长度，下载 offset/length 标识本窗口。目录长度为 0。 |
| EndTransferParams / CancelTransferParams / GetTransferStateParams | `transferId: uint32` | 填写当前会话中的传输 ID。 |
| GetTransferStateResult.state | `transferId: uint32`, `direction: string`, `status: string`, `offset: uint64`, `size: uint64`, `transferError: uint16` | 状态为 `active`、`complete`、`canceled` 或 `failed`。offset 可用于确认已写入的位置。失败时以 transferError 表示原因。 |

文件数据使用 AXTP STREAM 的 `streamId`、`seqId` 和 `cursor`，其中 `seqId` 从 0 递增，`cursor` 是文件字节偏移。每个 STREAM 帧使用现有 AXTP CRC。下载先返回 RPC 响应，再按顺序发送接受范围内的 STREAM。连续下载只创建一次传输，所有帧沿用同一个 streamId，seqId 从 0 递增，cursor 为本帧数据起始处的文件字节偏移。设备分批读取文件，直到发送完响应 length 指定的字节数。窗口和连续下载都在发送完该范围后自动完成，无须调用 end。若设备在响应后读失败，使用相同 transferId 发送状态为 failed 的 file.transferStateChanged 并停止发送。客户端已接收的数据可用于续传，重新连接后从已保存的 offset 发起新的连续下载。客户端也可从稍早的 offset 开始，在同一个 STREAM 中核对本地已有的重叠字节后再续写。上传先写暂存文件，end 校验长度并发布，目标已存在时报错。取消、关闭会话或拔线保留暂存文件以供同一 transferKey 恢复。目录上传通过 begin 和 end 创建目录，不发送 STREAM。

### d block 示例

request:

```json
{"id":2,"method":"file.beginTransfer","params":{"direction":"download","path":"recordings/clip.mp4","offset":"4096","length":"8192"}}
```

success:

```json
{"id":2,"status":{"ok":true,"code":0},"result":{"accepted":true,"transferId":1,"streamId":1,"offset":"4096","length":"8192","size":"182400","mtimeNs":"1781520000000000000"}}
```

### USB Bulk 承载草案

[REVIEW-DRAFT] Vendor Bulk IN/OUT 可作为 AXTP Standard Framed 链路的一种承载。以下帧提交、零长度包和协商参数仅适用于本 USB Bulk 承载草案。

发送端将 12 字节 header、payload 和 2 字节 CRC 作为一个连续缓冲区，一帧一次提交给 Bulk 传输层。USB 控制器可按端点包长拆成多个 USB 数据包。接收端缓存实际收到的字节，按 header 中的 payload 长度提取完整帧并校验 CRC。设备发送的 Bulk IN 帧小于 16384 字节且帧长为端点最大包长的整数倍时，用零长度包结束该次 USB 传输。

CONTROL OPEN / ACCEPT 协商 512–16384 字节范围内的整帧大小上限，使用 JSON RPC 和 `ackMode=NONE`。每个 STREAM 数据块和每条 CONTROL 消息各使用一帧，RPC 可以按 Standard Frame 分片。客户端可通过关闭 USB 连接中止正在发送的下载，设备在链路失败或 Bulk 发送超时后释放会话。

### 连续下载示例

客户端只发一次 begin，省略 length 时下载到 EOF。

```json
{"id":3,"method":"file.beginTransfer","params":{"direction":"download","path":"recordings/clip.mp4","continuous":true,"offset":"4096"}}
```

设备先返回范围和 STREAM 标识，再连续发送该范围。

```json
{"id":3,"status":{"ok":true,"code":0},"result":{"accepted":true,"continuous":true,"transferId":2,"streamId":2,"offset":"4096","length":"178304","size":"182400","mtimeNs":"1781520000000000000"}}
```

## 6. 字段 / Schemas

### 6.1 Schema 层级速览

```text
TransferCapability
  capability / supportedTargets
TransferState
  target / status / sampledAt
TransferChangedEvent
  changedFields / state / source / reason / stateRevision
```

### 6.2 请求与响应 Schemas

| Schema | 用途 | 字段定义 |
|---|---|---|
| `BeginTransferParams` | `file.beginTransfer` request params | 见 `file.beginTransfer` 方法小节。 |
| `BeginTransferResult` | `file.beginTransfer` result | 见 `file.beginTransfer` 方法小节。 |
| `EndTransferParams` | `file.endTransfer` request params | 见 `file.endTransfer` 方法小节。 |
| `EndTransferResult` | `file.endTransfer` result | 见 `file.endTransfer` 方法小节。 |
| `CancelTransferParams` | `file.cancelTransfer` request params | 见 `file.cancelTransfer` 方法小节。 |
| `CancelTransferResult` | `file.cancelTransfer` result | 见 `file.cancelTransfer` 方法小节。 |
| `ResumeTransferParams` | `file.resumeTransfer` request params | 见 `file.resumeTransfer` 方法小节。 |
| `ResumeTransferResult` | `file.resumeTransfer` result | 见 `file.resumeTransfer` 方法小节。 |
| `GetTransferStateParams` | `file.getTransferState` request params | 见 `file.getTransferState` 方法小节。 |
| `GetTransferStateResult` | `file.getTransferState` result | 见 `file.getTransferState` 方法小节。 |

### 6.3 Capability Schemas


### 6.4 Event Schemas

| Schema | Event | 字段定义 |
|---|---|---|
| `TransferStateChangedEvent` | `file.transferStateChanged` | 见 `file.transferStateChanged` 事件小节。 |
| `TransferProgressReportedEvent` | `file.transferProgressReported` | 见 `file.transferProgressReported` 事件小节。 |