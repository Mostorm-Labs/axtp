---
status: generated
contract: true
generated: true
domain: system
feature: system.scriptExecution
registry: ../../../contract/registry/domains/system/domain.yaml
lastReviewed: 2026-12-18
---

# system.scriptExecution

## 0. 速读结论

| 项目 | 内容 |
|---|---|
| 这个能力做什么 | 平台管理员向一台目标设备提交 Shell 或 PowerShell 脚本。设备先受理，再异步执行。平台查询状态、退出码和有限长度的输出，也可申请取消。 |
| 当前状态 | `[REVIEW-OK]` 首版已采纳至 Registry，条目状态为 `draft`。设备单任务执行，平台轮询。 |
| 是否可直接实现 | 已生成。实现以 Registry 和[生成协议](../../../contract/generated/protocol.md)为准，产品启用前仍须通过附录 A。 |
| 主要交互 | 查询能力 → 创建任务 → 轮询 `system.getScriptExecution`，终态响应包含输出。可申请取消。 |
| 是否使用 STREAM | 否。脚本和有限长度的输出由云反连 JSON RPC 承载。 |
| Registry readiness | 已写入 `system` 域，编号见 §10。安全规范评审通过，产品上线仍须通过附录 A。 |
| Conformance | needed。§11 为候选测试，尚未形成正式用例。 |
| 评审边界 | 已接受有限期去重和重启后结果可能丢失。Legacy 映射不在采纳范围内。 |

## 1. 功能说明

对应[设备远程脚本执行流程](../../flows/device-remote-script-execution.md)。本草案的任务标识、去重和重连对账规则见 [§6](#6-共享-schema-与状态规则)。管理员在管理后台提交，云端通过目标设备已认证且加密的 `AXTP-WS-CLOUD-REVERSE` 会话发起调用。设备在会话进入 `APP_READY` 后处理业务请求。管理员提交、查看结果和取消的权限由平台校验。设备侧独立管理员授权协议不在本阶段范围内。

沿用 `system.scriptExecution`，执行任务归属设备 OS/runtime，见[域归属规则](../../../specs/30-registry.md)和[草案公共约定](../draft-conventions.md)。

## 2. 能力边界

| 范围 | 约束 |
|---|---|
| 首版业务 | 每次任务由管理员明确提交给一台支持该能力的目标设备。脚本是内联 UTF-8 文本，解释器从设备声明的选项中选择。 |
| 设备执行策略 | 默认关闭，由设备本地启用。解释器、执行身份、运行时限由设备本地策略决定。平台可查询时限。设备还应限制执行资源和输出。 |
| 数据面 | 复用 [AXTP 云反连 JSON RPC](../../../specs/20-core.md)。状态和输出通过查询获取。 |
| 平台任务管理 | 管理员校验、离线或设备忙时排队、待下发取消、平台过期和审计在管理面完成。设备只看到已发出的执行请求。 |
| 首版范围外 | 交互式终端、自动定时执行、跨设备编排、实时输出、脚本附件、独立参数列表、自定义环境、远程选择执行身份，以及解绑或换绑时是否终止运行中的任务。 |

### 2.1 接入与本地开关

- 平台在提交、每次下发、查询、取消和展示历史结果前校验管理员权限及任务原属设备和管理范围。设备仅接受已认证、加密且获授权的云反连管理会话，逐次校验操作权限。`APP_READY` 和 `executionId` 均不能代替授权。
- 设备按当前授权校验每次调用。权限撤销或换绑后，旧会话不得沿用原权限。对已有任务，还须核实调用方属于登记时的管理范围。无法核实时返回 `PERMISSION_DENIED`，不得披露快照、输出或修改任务。重复创建同样适用。
- 默认关闭。设备无法确认可信管理端身份或平台无法核实目标设备时，不得启用或下发。断线本身不改变已受理任务。重连后，平台核实同一设备，设备重新校验管理会话权限。
- 本地关闭后拒绝新任务，已受理任务继续受原策略限制。授权平台仍可查能力、查询任务和申请取消。常规日志不记录脚本或输出。

### 2.2 设备执行策略

- 仅允许设备本地授权启用。设备使用预先配置的受限身份执行脚本，不接受 RPC 指定身份、提升权限或修改安全策略。
- 设备必须限制 CPU、内存、进程数量、运行时间和输出容量，并能停止和清理解释器及其派生进程。无法满足这些条件时不得启用。
- 执行器须在允许脚本执行前建立独立的运行时限保护，无法建立时禁止启动。从解释器实际启动起按单调时钟计时，到期仍有任务进程时立即发起停止，不等待启动确认、状态上报或平台连接恢复。
- 生产启用权限、目标机型及具体资源上限由产品、固件和安全负责人在上线前确认。未通过附录 A 的产品验收时不得启用。

## 3. 方法 Methods

### 3.0 方法速览

| Method | 调用类型 | 用途 | Params Schema | Result Schema | 是否触发事件 | 状态 |
|---|---|---|---|---|---|---|
| `system.getScriptExecutionCapabilities` | query | 查询设备执行能力和限制 | `GetScriptExecutionCapabilitiesParams` | `GetScriptExecutionCapabilitiesResult` | 否 | draft |
| `system.createScriptExecution` | action | 受理一个异步任务 | `CreateScriptExecutionParams` | `ScriptExecutionSnapshot` | 否 | draft |
| `system.getScriptExecution` | query | 查询状态，终态同时返回输出 | `ScriptExecutionRef` | `ScriptExecutionResult` | 否 | draft |
| `system.cancelScriptExecution` | action | 请求取消或取得已有终态 | `ScriptExecutionRef` | `ScriptExecutionSnapshot` | 否 | draft |

### 3.1 `system.getScriptExecutionCapabilities`

同步读取设备能力，无副作用。首次下发前和重连后下发新任务前刷新能力，查询已发送任务可直接用原 `executionId`。本地关闭时查询成功，返回 `enabled=false`。方法未注册返回 `RPC_METHOD_NOT_FOUND`，已注册但当前不可用返回 `NOT_SUPPORTED`。能力查询成功不代表设备已受理任务。

#### 3.1.1 请求参数 Params：`GetScriptExecutionCapabilitiesParams`

空对象 `{}`。

#### 3.1.2 返回结果 Result：`GetScriptExecutionCapabilitiesResult`

| 字段 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `capability` | [ScriptExecutionCapability](#51-scriptexecutioncapability) | 是 | — | 当前能力描述和限制。 |

#### 3.1.3 d block 示例

request:

```json
{"id":101,"method":"system.getScriptExecutionCapabilities","params":{}}
```

success:

```json
{"id":101,"status":{"ok":true,"code":0},"result":{"capability":{"enabled":true,"interpreters":["shell"],"maxScriptBytes":8192,"maxOutputBytes":4096,"executionTimeLimitMs":30000,"resultRetentionMs":300000}}}
```

### 3.2 `system.createScriptExecution`

同步受理，异步执行。设备不排队。新任务登记后立即发起启动，不等待执行结束。平台发送前及响应丢失时遵循 [§6.4](#64-状态迁移和时间边界)。

#### 3.2.1 请求参数 Params：`CreateScriptExecutionParams`

| 字段 | 类型 | 必填 | 范围 / 枚举 | 默认 | 说明 |
|---|---|---|---|---|---|
| `executionId` | string | 是 | 见 [ScriptExecutionRef](#61-scriptexecutionref) | — | 由平台生成的任务标识。 |
| `interpreter` | enum | 是 | `shell` / `powershell` | — | 选择设备声明的解释器种类。 |
| `script` | string | 是 | 非空 UTF-8，字节数 ≤ `maxScriptBytes` | — | 禁止包含 NUL 或以 BOM（U+FEFF）开头。解码后原样执行，不裁剪空白、不转换换行、不做 Unicode 归一化。 |

#### 3.2.2 返回结果 Result：`ScriptExecutionSnapshot`

返回[当前快照](#62-scriptexecutionsnapshot)，可能已到终态。输出只通过 `system.getScriptExecution` 读取。

#### 3.2.3 d block 示例

request:

```json
{"id":102,"method":"system.createScriptExecution","params":{"executionId":"exec-demo-01","interpreter":"shell","script":"echo AXTP_OK"}}
```

success:

```json
{"id":102,"status":{"ok":true,"code":0},"result":{"executionId":"exec-demo-01","state":"running"}}
```

#### 3.2.4 受理与错误

设备按以下顺序判定，查重与新任务登记必须原子完成。

1. 校验会话、操作权限和方法可用性，再检查消息大小及请求格式。
2. 按本机 `executionId` 查重。已有记录先校验访问权限，再比较解码后的 `interpreter` 和 `script` 原值，忽略 JSON 字段顺序和 RPC `id`。相同则返回当前快照，不受本地关闭或设备忙影响。
3. 仅新任务检查开关、解释器、脚本大小及容量。登记时占用唯一执行名额，预留结果空间，固定授权范围、解释器、受限身份和执行策略。登记成功后才允许启动。

| 情况 | 错误 | 效果 |
|---|---|---|
| 同一个键提交不同内容、任务 ID 非法、解释器枚举非法或脚本为空、含 NUL 或以 BOM 开头 | `INVALID_ARGUMENT` | 保持已存在的记录，非法新请求不受理。 |
| 解释器枚举合法，但设备未声明支持该种类 | `NOT_SUPPORTED` | 不受理新任务。 |
| 解码后的脚本超过 `maxScriptBytes` 或完整报文超过接收限制 | `CAPABILITY_LIMIT_EXCEEDED` | 业务层拒绝时不登记。传输层拒收且无响应时按受理未知处理。 |
| 已有运行任务、结果缓存无空位或旧进程清理未确认 | `BUSY` | 不登记新任务，不提前删除保留期内的记录。 |
| 本地执行策略关闭 | `NOT_SUPPORTED` | 不受理新任务。 |

### 3.3 `system.getScriptExecution`

同步查询，无副作用，不延长保留期。运行中只返回快照，终态同时返回输出。查不到记录返回 `NOT_FOUND`，不代表任务未执行。

#### 3.3.1 请求参数 Params：`ScriptExecutionRef`

只需传入 `executionId`，见[共享 schema](#61-scriptexecutionref)。

#### 3.3.2 返回结果 Result：`ScriptExecutionResult`

见[查询结果](#63-scriptexecutionresult)。下例为终态，收到后停止轮询。

#### 3.3.3 d block 示例

request:

```json
{"id":103,"method":"system.getScriptExecution","params":{"executionId":"exec-demo-01"}}
```

success:

```json
{"id":103,"status":{"ok":true,"code":0},"result":{"executionId":"exec-demo-01","state":"succeeded","exitCode":0,"stdout":"AXTP_OK\n","stderr":"","truncated":false}}
```

### 3.4 `system.cancelScriptExecution`

同步登记取消，异步停止。重复取消返回当前快照，已到终态时保持原结果。只有确认不会再启动且所有任务进程均已停止，才能报告 `canceled`。

#### 3.4.1 请求参数 Params：`ScriptExecutionRef`

只需传入 `executionId`，见[共享 schema](#61-scriptexecutionref)。

#### 3.4.2 返回结果 Result：`ScriptExecutionSnapshot`

见[状态快照](#62-scriptexecutionsnapshot)。下例只确认取消已登记，平台继续查询至终态。

#### 3.4.3 d block 示例

request:

```json
{"id":105,"method":"system.cancelScriptExecution","params":{"executionId":"exec-demo-02"}}
```

success:

```json
{"id":105,"status":{"ok":true,"code":0},"result":{"executionId":"exec-demo-02","state":"running","cancelRequested":true}}
```

若设备已因运行超时或启动异常确定停止原因且尚无终态，取消返回 `INVALID_STATE`，原停止原因保持。平台继续查询。以下为超时停止期间的取消响应。

```json
{"id":105,"status":{"ok":false,"code":4}}
```

找不到记录返回 `NOT_FOUND`，不能据此确认已取消。下发与取消同时发生时按 §6.4 处理。

## 4. 事件 Events

### 4.0 事件速览

| Event | 触发条件 | Payload Schema | 客户端处理建议 | 状态 |
|---|---|---|---|---|
| 无 | — | — | 轮询 `system.getScriptExecution`，终态响应包含结果。 | 首版无事件 |

## 5. 能力 Capability

`enabled` 表示本地策略开关，设备忙时仍可为 `true`。§3.1 数值仅为示例，不规定产品默认值。

### 5.1 ScriptExecutionCapability

| 字段 | 类型 | 必填 | 范围 / 枚举 | 说明 |
|---|---|---|---|---|
| `enabled` | bool | 是 | `true` / `false` | 本地是否启用脚本执行，不表示执行名额空闲。 |
| `interpreters` | enum[] | 是 | `shell` / `powershell` | 不重复，启用时至少一种。每种对应设备本地选定的解释器。 |
| `maxScriptBytes` | uint32 | 是 | ≥ 1 | 解码后脚本 UTF-8 字节上限。 |
| `maxOutputBytes` | uint32 | 是 | ≥ 0 | 两个输出字段合计可返回的 UTF-8 字节上限。 |
| `executionTimeLimitMs` | uint32 | 是 | ≥ 1 | 设备当前的运行时限，单位毫秒。从脚本进程实际启动开始计时，到期发起停止，清理可晚于该时限完成。 |
| `resultRetentionMs` | uint32 | 是 | ≥ 1 | 正常运行时，任务进入终态后的最短状态及结果保留时长，单位毫秒。 |

设备按最长合法标识、完整封装和最坏 JSON 转义预留空间，确保声明范围内的紧凑请求与查询结果能通过当前通道。无法容纳最小请求和必要响应时不得启用。

## 6. 共享 Schema 与状态规则

创建和取消返回快照，查询在相同层级补充终态输出。查询和取消共用任务引用。

### 6.1 ScriptExecutionRef

| 字段 | 类型 | 必填 | 范围 / 枚举 | 默认 | 说明 |
|---|---|---|---|---|---|
| `executionId` | string | 是 | 1–64 个 ASCII 字母、数字、`_`、`-` | — | 平台生成全局唯一标识，不同任务永久不得复用。任务记录的访问范围由现有会话认证确定。 |

### 6.2 ScriptExecutionSnapshot

| 字段 | 类型 | 必填 | 范围 / 枚举 | 默认 | 说明 |
|---|---|---|---|---|---|
| `executionId` | string | 是 | 同 §6.1 | — | 原任务标识。 |
| `state` | enum | 是 | `running` / `succeeded` / `failed` / `timedOut` / `canceled` | — | 仅 running 为非终态，包含启动和停止确认过程。 |
| `cancelRequested` | bool | 否 | true / false | false | 设备接受取消后置为 true，保持到记录清理。 |
| `exitCode` | int64 | 条件 | 真实解释器退出码 | 省略 | `succeeded` 必填 0，`failed / nonZeroExit` 必填非零值，其余情况省略。 |
| `reason` | enum | 条件 | 见 §6.4 | 省略 | 区分启动失败、执行失败与停止未确认。 |

### 6.3 ScriptExecutionResult

完整包含 §6.2 的字段，以下字段与 `state` 同级。运行中全部省略，终态全部必填，与终态一起固定并可读。

| 字段 | 类型 | 必填 | 范围 / 枚举 | 默认 | 说明 |
|---|---|---|---|---|---|
| `stdout`、`stderr` | string | 条件 | 各 ≤ floor(maxOutputBytes / 2) 字节 | — | UTF-8 完整字符前缀，无输出时为空串。 |
| `truncated` | bool | 条件 | true / false | — | 任一流因限额丢弃内容即为 true。 |

持续读取两路输出，超限后丢弃多余内容，避免阻塞。无效编码替换为 U+FFFD，再按 UTF-8 字节截断。两路额度不转借。平台按普通文本展示。

### 6.4 状态迁移和时间边界

平台管理排队、离线、过期和结果未知。设备受理即进入 `running`，只允许转入一次终态。平台过期仅阻止未下发的任务。

| 状态 | 判定 | reason |
|---|---|---|
| `running` | 已受理，尚未确认所有进程结束。停止确认超过本地期限后继续清理并占用名额。 | 仅停止未确认时返回 `stopUnconfirmed` |
| `succeeded` | 自然结束，退出码为 0 | 省略 |
| `failed` | 确认未启动 / 启动确认超时 / 非零退出 / 执行异常（含退出码丢失） | 分别为 `launchFailed` / `launchUnconfirmed` / `nonZeroExit` / `executionError` |
| `timedOut` | 运行时限先到，已确认停止 | 省略 |
| `canceled` | 先接受取消，已确认停止，`cancelRequested=true` | 省略 |

- 启动前若无法应用登记时的受限身份、资源限制、时限保护或指定解释器，禁止启动，不得改用服务进程身份或其他解释器。确认未启动且无残留后返回 `failed / launchFailed`。启动确认超过本地期限时立即清理，脚本可能已产生影响。运行时限从实际启动起独立计时，见 §2.2。
- 若取消先于启动，禁止再启动。设备按最先确定的结束原因处理。已接受取消后再超时仍按取消处理。先因超时或启动异常停止时，后到的取消返回 `INVALID_STATE`。迟到的启动确认不得撤销清理。
- 只有确认不会再启动且解释器和所有派生进程均已结束，才发布终态并释放名额。任何终态都不承诺回滚副作用。

#### 去重期限与恢复

正常运行时，设备保留未完成记录，终态及输出至少保留 `resultRetentionMs`。重复请求不延长保留期。设备或执行服务重启后不恢复执行，也不保证记录可用。未确认旧进程清理完成前，新任务返回 `BUSY`。

`[REVIEW-OK]` 首版接受有限期去重和重启后结果可能丢失。设备只在记录存在时去重。记录丢失后，迟到的重复请求可能再次执行，相同终态无法区分两次执行。平台禁止自动换 ID 补发。管理员确认重复执行风险后才可用新 ID 重新执行。

#### 下发、取消与对账

平台用同一条任务记录协调下发和撤销。发送 create 前，先复核授权、有效期和取消状态，再原子地将待下发记录保存为「受理未知」。只有成功完成这次变更的一方可发送一次。保存失败不发送。该标记仅供平台使用。

| 情况 | 平台处理 |
|---|---|
| 撤销先于下发登记 | 平台直接撤销，禁止再发送。登记在先则显示取消待确认，按原 ID 查询。 |
| 本次创建明确返回 `BUSY` | 仅接受与本次请求匹配的响应。没有更早未确认发送、任务仍有效且未取消时才可重新排队。已确认受理或终态的任务不得因迟到响应重新排队。 |
| 其他明确拒绝或已撤销 | 不自动重试。提示拒绝原因，已申请取消且确认未受理时由平台撤销。 |
| 发送结果不明，包括平台重启后仍为受理未知 | 平台、SDK 和网关不自动重发。核实同一设备后按原 ID 查询。即使登记后、发送前崩溃，也按受理未知处理。 |
| 受理未知且离线或 `NOT_FOUND` | 从平台下发登记起，在有限窗口内等待重连或退避重查，重连和平台重启均不重置窗口。到期仍未确认则停止轮询，提示结果未知，转人工核实。有取消申请时同时提示取消未确认，不自动补发。 |
| 查到 `running` | 继续轮询。有有效取消申请且设备尚未登记取消时，复核权限后请求取消。 |
| 已确认受理后查不到记录 | 保留已知终态并提示结果详情不可用。终态未知则提示结果未知。 |

只合并同一设备、同一任务的响应。迟到快照不得覆盖终态或撤销已确认的取消和停止异常提示。终态一致时可补充输出，状态、原因、取消标志或退出码冲突时保留原记录并转人工核查。

## 7. 交互流程示例 Flow Examples

| 场景 | 顺序 | 客户端收敛方式 |
|---|---|---|
| 正常执行 | 查能力 → create → 轮询 get | 首次取得终态及输出后停止查询。create 已返回终态时也需 get 一次读取输出。 |
| 设备忙 | create 明确返回 `BUSY` → 平台等待 | 按 §6.4 复核权限、有效期和取消情况后再尝试。 |
| 断线 | create 响应丢失 → 重连核实设备 → 按原 ID 查询 | 不补发 create。窗口结束仍查不到时转人工。 |
| 取消 | cancel → get | 仅收到 `canceled` 才显示已取消。 |

## 8. 错误处理

复用[通用错误注册表](../../../contract/registry/error/error_code.yaml)。脚本失败和超时通过成功查询中的任务状态表达。

| 错误 | 判定与后果 |
|---|---|
| `PERMISSION_DENIED` | 已认证会话缺少操作权限或不属于任务原授权范围，拒绝请求且不披露任务内容。平台侧管理员无权时直接拦截，不发 RPC。 |
| `RPC_METHOD_NOT_FOUND` | 接收方 Registry 未注册该方法。 |
| `NOT_SUPPORTED` | 方法已注册但当前设备、运行环境或 Profile 不支持，或新任务被本地开关、解释器能力限制。 |
| `INVALID_ARGUMENT`、`CAPABILITY_LIMIT_EXCEEDED`、`BUSY` | 分别表示参数错误（包括各方法的非法 `executionId`）、消息或脚本超限、当前容量或恢复状态不允许受理，详见 §3.2。 |
| `NOT_FOUND` | 已通过权限检查，但设备没有该任务记录。不能据此断言从未执行或已取消。 |
| `INVALID_STATE` | 取消已因超时或启动异常进入停止流程的任务，平台继续查询。 |

## 9. Legacy 映射

[迁移证据](../../legacy-migration/evidence/NearHub-Launcher设备管理命令.md)未提供远程脚本指令，本次不建立 Legacy 映射。若后续取得具体旧值，另行评审。

## 10. Registry 与 Conformance

2026-12-18 已采纳至 [system 域 Registry](../../../contract/registry/domains/system/domain.yaml)。复用云反连 JSON RPC 和通用错误码，不新增事件、Profile 或 STREAM。方法与能力的 Registry 状态均为 `draft`。

| 方法 | methodId | bitOffset |
|---|---|---|
| `system.getScriptExecutionCapabilities` | `0x0305` | 4 |
| `system.createScriptExecution` | `0x0306` | 5 |
| `system.getScriptExecution` | `0x0307` | 6 |
| `system.cancelScriptExecution` | `0x0308` | 7 |

能力 `system.scriptExecution` 使用 `0x0302`。空请求无字段。其余 Schema 按表中顺序从 `0x01` 编号。查询结果前五个字段与快照一致，随后依次为 `stdout`、`stderr`、`truncated`（`0x06–0x08`）。解释器列表沿用本域字符串数组表示，元素限于创建请求的解释器枚举。

未采纳的扩展先更新提案，再走 `adopt-protocol-draft`。已采纳语义变更走 `amend-adopted-protocol`。

## 11. 测试备注

| 场景 | 预期 |
|---|---|
| 离线等待期间权限撤销、设备归属变化或任务过期 | 禁止下发。未发送时的取消只在平台处理。 |
| 未授权、未加密、缺少受限身份或进程清理能力 | 禁止执行。无权查询不得泄露记录。 |
| 权限已撤销但旧会话仍连接 | 拒绝旧权限下的创建、查询和取消，不返回历史输出。 |
| 受理后、启动前受限身份失效 | 不切换身份，确认未启动且无残留后返回 `failed / launchFailed`。 |
| 已查询到运行或终态后收到早先的 BUSY | 保留已确认状态，不重新排队。 |
| 设备换绑后，新管理会话持旧任务 ID 查询、取消或重复创建 | 原记录仍在时拒绝跨范围访问，不泄露结果、不改变原任务、不重新执行。 |
| 两个调度者和撤销操作竞争，或平台在下发登记后崩溃 | 撤销先成功或保存失败时不发。登记成功后最多发送一次。无论发送前后崩溃，受理未知时恢复后只查询，不重置窗口。 |
| 同 ID 并发提交、异 ID 竞争唯一名额 | 同内容只执行一次，内容冲突返回 INVALID_ARGUMENT，其他新任务返回 BUSY。 |
| 本地关闭或缓存已满 | 拒绝新任务，已有记录仍可授权查询和去重。 |
| 非法解释器、未支持的解释器、脚本含 NUL 或前导 BOM、超限 | 分别返回 INVALID_ARGUMENT、NOT_SUPPORTED、INVALID_ARGUMENT、CAPABILITY_LIMIT_EXCEEDED，不登记。 |
| 创建响应丢失，首次查询早于登记，或重启丢失记录 | SDK、网关、平台均不重放。旧进程清理未确认时新任务返回 BUSY。 |
| 运行中查询、快速结束、非零退出、退出码丢失 | 运行中无输出字段，终态一次返回结果，按 §6.4 判断状态。 |
| 无法建立时限保护、启动确认延迟、解释器退出但子进程仍存活 | 无保护不启动。运行超时不等待启动确认，清理未完成不报终态。 |
| 取消与超时竞争、重复取消、迟到响应 | 保留最先确定的原因，未确认停止不释放名额，终态不回退。 |
| 超长双流、多字节字符、零预算、JSON 转义 | 固定等分，截断标志准确，完整消息不超限，重复读取一致。 |

## 12. 待确认问题

| 问题 | 影响 | 当前建议 | 状态 |
|---|---|---|---|
| 安全规范评审结论 | 协议采纳 | 2026-12-18 经用户确认，协议与安全负责人已通过 §12.1 五项规则评审。 | `[REVIEW-OK]` |
| 首版接口及行为 | 互操作 | 四个方法、五个状态、六个能力字段。单任务、仅轮询，取消与超时均须确认停止。 | `[REVIEW-OK]` |
| 记录丢失后可能重复执行或无法读取结果 | 业务副作用与历史追查 | 已接受这两项限制。保留已知终态，未知结果由管理员核实，不承诺回滚。 | `[REVIEW-OK]` |
| 实机验证时点 | 产品上线 | 实机验证是产品上线条件，验证结果见附录 A。 | `[REVIEW-OK]` |
| 关联流程是否与本稿一致 | 联调和验收 | 已同步[设备远程脚本执行流程](../../flows/device-remote-script-execution.md)，平台排队，设备单任务执行，四方法，仅轮询。 | `[REVIEW-OK]` |

### 12.1 安全规范核查记录

2026-12-18 已核对协议文本和异常路径，五项安全规范评审通过。结论仅覆盖协议约束，实机验收另见附录 A。

| 核查项 | 依据 | 核查结果 |
|---|---|---|
| 可信接入 | §2.1 | 仅授权的加密云反连管理会话可调用，连接就绪不授予权限。 |
| 原授权范围隔离 | §2.1、§3.2 | 补明旧会话失权和跨范围重复创建均须拒绝。 |
| 受限执行 | §2.2、§6.4 | 补明启动前限制失效时禁止改用服务身份执行。 |
| 停止确认 | §6.4 | 清理未确认时保留运行名额，服务重启后仍未确认时拒绝新任务。 |
| 禁止自动重放 | §6.4 | 补明迟到的忙碌响应不得使已受理任务重新排队。受理未知时只查询。 |

## 附录 A. 产品上线验收清单

以下各项均待验证。协议采纳不代表产品已通过验收。目标机型开放此能力前须完成安全审计和以下检查。

| 负责人 | 验收内容 |
|---|---|
| 云平台、固件 | 验证加密、双方身份和任务授权范围，拒绝其他接入路径及换绑后的越权访问。 |
| 固件、安全 | 核实本地启用权限、受限身份及资源上限。实测启动异常、取消、超时和服务重启后的进程清理，未确认停止前不得释放执行名额。 |
| 平台、SDK、网关 | 模拟响应丢失、断线、重连及平台重启，确认受理未知时仅查询，不自动重放创建请求。 |
| 产品、固件 | 确认机型、解释器、脚本与输出上限、运行时限、启动和停止确认期限及结果保留期。按 §5、§6.3 验证双流等分、字符边界和完整报文大小。 |
| 平台、产品 | 验证重启后结果丢失提示、人工重执行前的风险确认及历史记录权限。 |
