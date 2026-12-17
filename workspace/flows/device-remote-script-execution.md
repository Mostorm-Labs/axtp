# Device Remote Script Execution Protocol Interaction Flow

> Status: flow design
> Scope: 平台管理后台向设备下发 shell / powershell 脚本并异步执行（`AXTP-WS-CLOUD-REVERSE` 通道）
> Source inputs: 用户需求「平台管理员可以在后台直接下发任意脚本（shell、powershell）到设备上执行，异步执行脚本」；无 UI 原型、无 PRD、无 legacy 命令
> Protocol lifecycle: Stage 10 `plan-protocol-flow`

本文根据业务场景和交互 story 梳理需要使用的 AXTP 协议、已有覆盖状态和协议缺口。本文不是最终协议事实源；已采纳事实以 `contract/registry/**/*.yaml`、`contract/registry/domains/**/*.yaml` 和 `contract/generated/**` 为准，新增或修改协议必须转入 `workspace/protocol/**` 草案和后续采纳流程。

Flow 文档负责：

- 描述业务场景和交互步骤。
- 判断每一步协议覆盖状态。
- 识别协议缺口。
- 将缺口路由到 candidate `domain.feature`。

Flow 文档不负责：

- 定义完整 method schema。
- 分配 methodId / eventId / errorCode / fieldId。
- 作为 runtime implementation contract。
- 替代 `workspace/protocol/<domain>/<feature>.md`。

完整 method / event / schema / capability 定义必须进入 `workspace/protocol/<domain>/<feature>.md`。

本文中标注 `(candidate)` 的 `system.scriptExecution` 及其方法、事件、字段都是本 flow 提出的候选名，尚未 adopted/generated；正式名称以草案评审为准。

## 0. 速读结论

| 项目 | 内容 |
|---|---|
| Flow 目标 | 平台管理员在管理后台选择设备并提交 shell / powershell 脚本，平台经 `AXTP-WS-CLOUD-REVERSE` 下发，设备异步执行，平台通过事件和查询拿到状态、退出码与输出。 |
| 当前协议覆盖 | missing |
| 涉及 domain.feature | `system.scriptExecution`（candidate，missing；domain 归属已选 `system`） |
| 已有 adopted/generated | `AXTP-WS-CLOUD-REVERSE`、基础握手、RPC `REQUEST` / `REQUEST_RESPONSE` / `EVENT`、capability registry、通用错误码。`device.enrollment` 已生成（registry status 为 `draft`）。模式先例包括 `cast.controlOperations` 和 `firmware.update`。Identify `eventMasks` 有规范文字，生成合同及 SDK 支持情况待核实。 |
| 缺口 | `system.scriptExecution`（candidate）的能力发现、异步受理、状态与结果查询、取消和状态通知。需明确受理未知、重启后的结果、事件与查询的状态合并，以及设备执行策略和资源上限。低频进度通知为 P1。大脚本与附件随 `file.transfer` 草案后续评估。 |
| 是否需要新增协议草案 | yes |
| 是否涉及 Legacy | no（legacy 证据中没有脚本执行类指令） |
| 是否涉及 STREAM | no（云端通道仅 JSON RPC） |
| 下一步 | 用 `draft-business-protocol` 起草 `system.scriptExecution`。若核实事件订阅需要修订既有核心合同，转 `amend-adopted-protocol`。 |

## 1. Story Summary

| Item | Content |
|---|---|
| User goal | 管理员不接触设备，就能让指定设备执行一段脚本并拿到结果（退出码、stdout / stderr、耗时）。 |
| Trigger | 管理员在平台管理后台提交脚本任务。 |
| Success result | 管理后台提交后立即返回平台任务记录，设备在线时异步受理。后台可区分待下发、受理未知、运行中和终态，并在结果仍保留时展示退出码、输出和耗时。离线任务在有效期内首次下发。已经发出但失去执行记录时，后台显示结果未知。 |
| Primary actors | 平台管理员，Cloud management console（REST 管理面，non-protocol），Cloud / Server（AXTP Logical Client），Device AXTP server（Logical Server），设备脚本执行服务 |
| Product scope | 支持 `AXTP-WS-CLOUD-REVERSE` 且具备 shell 或 powershell 解释器的产品线，具体型号待确认 `[REVIEW-ASK]`。 |

## 2. Source Observations

### 2.1 UI / Prototype

没有 UI 原型或截图，以下控件按需求推定 `[REVIEW-ASK]`，需原型确认。

| Screen or control | Observed behavior | Protocol relevance |
|---|---|---|
| 目标设备选择 | 单台或多选设备（是否需要批量 `[REVIEW-ASK]`），显示在线状态和是否支持脚本执行 | 在线状态来自平台连接状态（non-protocol）；是否支持来自 capability 查询 |
| 解释器选择 | `shell` / `powershell`，可选项受设备能力约束 | capability 中的解释器列表 |
| 脚本内容 | 文本编辑框或上传脚本文件 | create 请求中的脚本内容（内联文本） |
| 执行参数 | 超时、参数、环境变量、执行身份、是否采集输出 | create 请求参数 |
| 提交 / 取消 | 提交后进入任务列表。待下发时由平台取消，已下发时显示取消请求与设备确认结果 | 待下发取消为平台逻辑。已准入的任务走 candidate cancel |
| 任务详情 | 状态、开始 / 结束时间、退出码、stdout / stderr | 状态 / 结果查询与事件 |
| 校验提示 | 脚本过大、解释器不支持、设备离线、任务已过期 | 本地校验 + 设备错误码回显 |

### 2.2 Requirement Notes

- 任意脚本：协议不约束脚本内容，只约束解释器、大小、超时、并发等资源上限。
- 异步执行：创建请求在设备准入后立即返回，不等待脚本结束；结果经事件和查询获取。AXTP RPC 没有 pending 响应 op（`contract/registry/core/rpc_op.yaml:32-56`）。
- 通道：平台到设备走 `AXTP-WS-CLOUD-REVERSE`，设备主动连接但保持 Logical Server，云端是 Logical Client；该 profile 仅 JSON RPC，无 STREAM（`contract/generated/protocol.md:132`、`:142`、`:147-184`）。脚本内容和输出只能通过 RPC / 事件承载。
- 事件订阅：`specs/20-core.md:340` 定义了 Identify 的 `eventMasks`，`specs/30-registry.md:110` 约束可选事件发送。只有在当前会话支持订阅且候选事件已可订阅时，云端才依赖该会话接收事件，每次重连复核。查询无需事件订阅，事件未送达时由状态查询兜底。
- 通道约束：WS Unframed JSON 没有 CONTROL 和 Standard Frame，规范没有定义报文上限和协商机制（`specs/20-core.md:65`、`:103`），所以请求、脚本、输出上限由 capability 声明并按解码后字节计，平台在下发前按能力快照预校验；WS JSON MUST NOT 承载 STREAM，高频连续数据 MUST 使用 STREAM（`specs/20-core.md:344`、`specs/30-registry.md:104`），所以实时输出不在此通道，进度事件只做低频计数；`RPC_RESPONSE_TIMEOUT` 只有错误码、没有规范数值（`contract/registry/error/error_code.yaml`），create 和 cancel 只做有界准入登记，不等解释器启动或进程结束。
- 离线与结果未知：平台区分「从未下发」和「已下发、受理未知」。从未下发的任务在设备上线后进入首次下发流程。未发送即到平台过期时间的任务由平台标为 `expired`。请求已发出但响应丢失时，平台保留受理未知状态。只有同一 runtime epoch、仍在可确认的去重窗口内且任务未取消、未申请取消且未过平台过期时间，才允许按原请求重试。条件无法确认时只查询，不把查询失败当作未执行。runtime epoch 变化时，旧 epoch 下已发出且尚无确定终态的任务标为平台侧 `interrupted`，界面显示「设备执行服务已重启或切换，结果未知」。尚未下发的任务继续按首次下发处理，已确认的终态保留。
- 去重与设备等待时限：重试沿用原 executionId 和请求内容。去重窗口以设备首次准入为起点，响应丢失后的可判定边界由草案确认。create、状态查询、结果查询和 cancel 携带 runtimeInstanceId，epoch 不符返回 `INVALID_STATE`（candidate）。设备侧 `ttlMs` 自准入起算，约束等待启动的时长。到期仍未启动转为 `canceled`、reason=expired（[REVIEW-DRAFT]）。运行时长由 timeoutMs 约束。平台过期时间用于判断是否仍可下发。
- 状态合并：设备事件和状态查询都可更新平台任务。平台只在任务对应的设备与 runtime epoch 一致时应用更新，允许终态早于 create 响应到达。迟到的较早状态不能覆盖已确认的后续状态，例如排队响应不能覆盖运行中或终态。
- 管理员权限由平台负责：提交、查看结果和取消都经过平台的管理员权限与设备访问范围校验。平台负责审批与审计。设备通信沿用现有云反连接入、会话认证和绑定机制，实际支持待核实。本阶段的设备策略只描述功能启用、支持的解释器、执行身份及资源上限。
- 脚本、参数、环境变量和输出可能包含敏感信息。沿用本流程要求的加密传输与敏感信息处理。设备本地启用策略、执行身份和权限上限作为运行条件，现有会话信任边界由云反连接入负责。
- Legacy：NearHub-Launcher SDK 的 `ServerToDeviceCommands` 只有 Restart / UpdateFirmware（`workspace/legacy-migration/evidence/NearHub-Launcher设备管理命令.md:82-90`），全仓 legacy 证据中没有脚本执行类指令。
- 参考模型：任务执行状态机可参考 [AWS IoT Jobs](https://docs.aws.amazon.com/iot/latest/apireference/API_JobExecution.html) 的 JobExecutionStatus（`QUEUED` / `IN_PROGRESS` / `SUCCEEDED` / `FAILED` / `TIMED_OUT` / `REJECTED` / `CANCELED`），使后台状态与业内习惯一致 `[REVIEW-DRAFT]`；其中 REJECTED 与本 flow 的同步拒绝模型不同，不采用。

### 2.3 Device / System State Observations

| State | Meaning | Protocol relevance |
|---|---|---|
| offline | 设备没有到云端的 WS 反连 | 平台排队（non-protocol） |
| RPC 会话就绪 | 云反连建立，握手完成并进入可发业务 RPC 的状态 | 查询能力、下发及查询可进行。是否能收事件取决于当前会话的订阅支持 |
| capability 不支持 | 设备未声明或未实现脚本执行能力 | 返回 `NOT_SUPPORTED` 或 `RPC_METHOD_NOT_FOUND`，后台置灰 |
| 已声明但策略禁用 | 能力已声明，但设备策略禁用（能力快照显示未启用） | 返回 `NOT_SUPPORTED` |
| 管理员无操作权限 | 平台判定没有该设备对应的提交、查看或取消权限 | 平台直接拒绝，不发业务 RPC（non-protocol） |
| 待下发 / 受理未知 | 平台尚未发送，或已发送但没有确定的受理结果 | 待下发可由平台直接取消。受理未知时先对账，避免重复执行 |
| 准入饱和 | 待执行或保留容量不足 | create 返回 `BUSY`，平台稍后重试；任何记录至少保留到「准入 + 去重窗口」，区间内不得淘汰 |
| queued | 已准入，等待调度或解释器启动 | 状态事件 / 查询 |
| running | 解释器进程运行中 | 状态事件 / 进度事件 / 查询 |
| terminal | 设备执行终态为 `succeeded` / `failed` / `timedOut` / `canceled` | 通过状态查询或事件确认。记录清理后可返回 `NOT_FOUND`，后台保留已确认的终态 |
| 重连后 runtime epoch 变化 | 旧 epoch 的执行结果可能已经无法查询 | 已发送且终态未知的任务显示 `interrupted`（结果未知）。待下发任务和已确认终态按各自状态继续处理 |

## 3. Assumptions And Non-Goals

| Type | Item | Status |
|---|---|---|
| Assumption | 脚本以 UTF-8 文本内联下发。执行身份默认最低权限。设备启用开关默认关闭并仅在本地开启。能力声明限额。执行记录与输出由设备有界保留。未终态记录保留至终态，终态结果在声明的保留期内可查，且记录至少保留至「准入 + 去重窗口」。容量不足时返回 `BUSY`。 | `[REVIEW-DRAFT]` |
| Assumption | 实时输出 v1 不做（通道不允许 STREAM），进度事件为低频计数、P1；协议面与连接 profile 无关，本 flow 只覆盖云端通道；domain 归属已选 `system`，备选 `diagnostic` | `[REVIEW-OK]` |
| Question | 目标产品线与操作系统、执行身份可选项、设备侧现有接入机制的实际支持、批量下发、大小上限、重启后的记录保留方式和去重窗口判定。 | `[REVIEW-ASK]` |
| Non-goal | 定时或周期执行、交互式终端与实时输出、管理后台 REST API、独立的设备侧管理员授权协议、依赖包与大文件分发。 | `[REVIEW-OK]` |

## 4. Protocol Coverage

| Need | Coverage state | AXTP protocol | Evidence | Next action |
|---|---|---|---|---|
| 平台到设备通道 | generated | `AXTP-WS-CLOUD-REVERSE` | `contract/generated/protocol.md:132`、`:147-184` | implement |
| 事件订阅机制 | missing | Identify `eventMasks` 的生成合同和互操作证据待核实 | [核心规范](../../specs/20-core.md) `:298`、`:340`。[事件规则](../../specs/30-registry.md) `:94-110` | 核实 SDK。若确认既有核心合同需修订，走 `amend-adopted-protocol`。状态查询独立可用 |
| 脚本执行能力声明 | missing | capability `system.scriptExecution`、`system.getScriptExecutionCapabilities`（candidate） | - | draft protocol |
| 创建执行（异步受理） | missing | `system.createScriptExecution`（candidate） | - | draft protocol |
| 状态查询 | missing | `system.getScriptExecutionState`（candidate） | - | draft protocol |
| 结果查询 | missing | `system.getScriptExecutionResult`（candidate） | - | draft protocol |
| 取消 | missing | `system.cancelScriptExecution`（candidate） | - | draft protocol |
| 管理员操作与结果访问 | non-protocol | 平台按管理员权限及目标设备范围校验提交、查看与取消，输出沿用平台访问控制 | 需求范围 | 平台实现 |
| 状态变化事件 | missing | `system.scriptExecutionStateChanged`（candidate） | - | draft protocol |
| 进度事件 | missing | `system.scriptExecutionProgressReported`（candidate，P1） | - | draft protocol |
| 幂等、去重与过期语义 | missing | 随 create 与 capability 起草，参照 cast 先例 | `specs/45-cast-control.md:156-163`、`:42-45` | draft protocol |
| runtime epoch | missing | capability 声明 runtimeInstanceId 与去重窗口；create、`getScriptExecutionState`、`getScriptExecutionResult`、`cancelScriptExecution` 携带 runtimeInstanceId，不符返回 `INVALID_STATE` | `contract/protocol/axtp.protocol.yaml:4864`（cast `replayWindowMs` 先例） | draft protocol |
| 重启后的执行记录 | missing | 旧 epoch 下已发送且无确定终态的任务显示结果未知。跨重启保留记录与否待确认 | - | `draft-business-protocol` |
| 能力注册结构 | generated | 业务 capability 放在域 YAML 的 capabilities 里，`domain.feature` 命名 | `contract/registry/domains/cast/domain.yaml:4186-4192`、`contract/generated/capability_registry.generated.md:32` | no action |
| 异步操作先例 | generated | `cast.controlOperations`（`CastControlLimits`）、`cast.getControlOperation` | `contract/registry/domains/cast/domain.yaml:4186-4192`、`contract/generated/capability_registry.generated.md:32`、`contract/protocol/axtp.protocol.yaml`（`CastControlLimits` 起于 :4841）、`contract/generated/method_registry.generated.md:90` | 只借鉴模式 |
| 长任务先例 | generated | `firmware.beginUpdate` / `firmware.finishUpdate` / `firmware.getUpdateState`、`firmware.updateProgressReported` / `firmware.updateStateChanged` | `contract/registry/domains/firmware/domain.yaml:19-86`、`contract/generated/event_registry.generated.md:7-8` | 只借鉴模式 |
| 错误码 | generated | `NOT_SUPPORTED`、`RPC_METHOD_NOT_FOUND`、`PERMISSION_DENIED`、`BUSY`、`INVALID_ARGUMENT`、`CAPABILITY_LIMIT_EXCEEDED`、`INVALID_STATE`、`NOT_FOUND` | `contract/registry/error/error_code.yaml`、`contract/generated/error_code.generated.md` | 复用，不新造通用码 |
| 既有云反连接入与绑定 | generated | `device.enrollment` 已生成，registry status 为 `draft`。现有会话认证和绑定的部署支持待核实 | [生成合同](../../contract/generated/protocol.md) `:207`、`:2525-2571` | 核实现有接入能力 |
| 设备执行策略与资源上限 | missing | 设备是否启用、支持的解释器、执行身份与资源上限 | §2.2、§8.2 | `draft-business-protocol` |
| 多设备批量下发 | non-protocol | 多目标由调用方发多个独立 Request（`specs/20-core.md:275`）；`REQUEST_BATCH` 仍是 draft（`contract/registry/core/rpc_op.yaml`）；executionId 按设备唯一 | - | 是否需要批量 `[REVIEW-ASK]` |
| 平台排队、状态对账与待下发取消 | non-protocol | 平台区分未发送、受理未知和已受理，协调首次下发与取消，并合并响应、事件和查询 | §5–§7 | 平台实现 |
| 审批、审计与平台结果访问 | non-protocol | 平台管理面 | - | 平台实现 |
| 大脚本 / 附件通道 | draft | `file.transfer` | `workspace/protocol/file/file.transfer.md` | draft-business-protocol（v1 后按需修订该草案） |
| Legacy 映射 | non-protocol | 与 2.2 的限定表述一致 | `workspace/legacy-migration/evidence/NearHub-Launcher设备管理命令.md:82-90` | no action |

说明：generated 方法注册表 119 条里 115 条的 `status` 列是 `draft`，只有 4 条 `audio.algorithm` 方法是 `stable`（`contract/generated/method_registry.generated.md`）。`generated` 只表示已进入生成产物，不代表已稳定；上面两个模式先例的 `status` 都是 `draft`。

Coverage 取值：

| Coverage | Meaning |
|---|---|
| generated | 已进入 `contract/generated/**` 或 protocol IR，可作为实现合同视图。 |
| adopted | 已写入 registry YAML，但当前 flow 未直接引用 generated 输出。 |
| draft | 已有 `workspace/protocol/**` 草案，但尚未 adopted/generated。 |
| missing | 没有合适的 adopted/generated/draft 协议覆盖。 |
| local-only | App/UI/runtime 本地逻辑，不需要 AXTP 协议。 |
| non-protocol | 产品规则、人工流程、运营策略或文档说明，不进入协议。 |

## 5. End-To-End Sequence

```mermaid
sequenceDiagram
    participant Admin as 平台管理员
    participant Console as Cloud management console
    participant Cloud as Cloud / Server
    participant Device as Device AXTP server

    Note over Cloud,Device: 在线时，沿用现有云反连接入和会话握手
    Admin->>Console: 选设备、填脚本并提交
    Console->>Console: 校验平台权限，记录任务与审计
    Console-->>Admin: 返回平台任务记录
    opt 首次下发前设备离线
        Console->>Console: 排队，等待设备上线
    end

    alt 下发前已经取消或超过平台过期时间
        Console->>Console: 标记已取消或已过期
    else 任务仍可下发
        Device->>Cloud: 按既有流程建立或恢复云反连
        opt 现有会话支持候选事件订阅
            Note over Cloud,Device: 在握手时订阅，重连后重新订阅
        end
        Cloud->>Device: 查询能力并刷新 runtime epoch（candidate）
        Cloud->>Device: 首次下发 create（candidate）
        opt 已订阅且异步状态先于 create 响应到达
            Device-->>Cloud: 状态变化事件
        end
        alt 得到明确的 create 响应
            Device-->>Cloud: 已受理及当前状态，或明确拒绝
        else 响应丢失
            Cloud->>Console: 标记受理未知
            opt 设备重连
                Cloud->>Device: 重新查询能力与 runtime epoch
            end
            alt runtime epoch 已变化
                Cloud->>Console: 标记 interrupted，结果未知
            else runtime epoch 未变
                Cloud->>Device: 查询状态（candidate）
                Device-->>Cloud: 当前状态或记录未找到
                Note over Cloud,Device: 仅在可确认仍处于去重保证且任务未过期时，才允许同内容重试
            end
        end
    end

    opt 管理员申请取消
        Admin->>Console: 请求取消
        alt 任务确认尚未下发
            Console->>Console: 取消排队任务并阻止后续下发
        else 已发送且仍可能执行
            Console->>Console: 标记取消待确认并停止重试 create
            opt 已确认设备仍有该执行记录
                Cloud->>Device: cancel（candidate）
                Device-->>Cloud: 返回处理时的状态
            end
        end
    end

    opt 当前会话已订阅且收到候选事件
        Device-->>Cloud: 后续状态变化
    end
    opt 已发出、epoch 未变且状态仍待确认
        Cloud->>Device: 同一 runtime epoch 下查询状态
        Device-->>Cloud: 当前状态，或结果未知
    end
    opt 已确认终态且结果仍可查询
        Cloud->>Device: 查询结果（candidate）
        Device-->>Cloud: 可用的退出码、输出与耗时
    end
    Console-->>Admin: 展示任务状态及可用结果
```

## 6. Interaction Steps

| Step | Actor | Action | Capability / precondition | Protocol call/event | Payload fields | Result / state change | Coverage | Error / fallback |
|---:|---|---|---|---|---|---|---|---|
| 1 | Device / Cloud | 建立云反连会话 | 现有接入与绑定机制 | Hello / Identify / Identified。订阅可用时按会话订阅 | - | RPC 就绪，事件接收视订阅支持而定。重连后刷新步骤 2 | generated（基础握手） | 离线则待下发。事件订阅不可用时走状态查询 |
| 2 | Cloud | 查询脚本执行能力 | 每次 Identified 后（含重连） | `system.getScriptExecutionCapabilities`（candidate） | supported、interpreters、runtimeInstanceId、去重窗口、结果保留期、大小 / 超时 / 并发 / 保留上限、启用策略 | 云端缓存能力快照（runtimeInstanceId、去重窗口、各项限额与保留期、启用策略） | missing | `NOT_SUPPORTED` / `RPC_METHOD_NOT_FOUND`，后台置灰 |
| 3 | Admin | 选设备、选解释器、填脚本和参数 | 能力快照已知 | -（local-only） | interpreter、script、args、env、timeoutMs | 无 | local-only | 平台按能力快照预校验脚本大小和解释器，超限报文可能在方法派发前就被拒收；前端拦截 |
| 4 | Admin / Console | 提交 | 平台校验管理员权限及目标设备范围 | -（non-protocol） | - | 创建平台任务与审计记录，立即返回平台任务记录 | non-protocol | 权限不足则拒绝，未发设备 RPC |
| 5 | Console | 排队或结束尚未下发的任务 | 平台确认从未下发 | -（non-protocol） | 平台过期时间 | 在线且任务仍有效时走首次下发。取消与下发在平台协调，已取消或已过期的任务不会再下发 | non-protocol | 无法确认是否发出时进入步骤 7 的对账分支 |
| 6 | Cloud | 首次下发 | 既有会话可发 RPC、设备能力支持、平台任务仍可下发 | `system.createScriptExecution`（candidate） | executionId、runtimeInstanceId、interpreter、script、args、env、timeoutMs、ttlMs、执行身份 | 设备登记后返回已受理及当前状态。明确拒绝则平台记录拒绝原因 | missing | 能力或策略禁用、忙碌、参数或限额错误、epoch 不符按候选错误处理。响应丢失进入步骤 7 |
| 7 | Cloud / Console | 对账受理未知 | create 已发出但响应未知。重连时先刷新步骤 2 | 优先查询状态。满足条件时才可重试同一 create（candidate） | 原任务引用。重试沿用原请求 | 同一 epoch、可确认仍在去重保证内且任务未取消、未申请取消且未过期时，重试以原请求对账。已知状态可由查询或事件恢复 | missing | 条件无法确认时只查询。同 epoch 返回 `NOT_FOUND` 则保留结果未知，交人工核对。epoch 已变则标记 `interrupted` |
| 8 | Device | 异步执行 | 已准入 | -（local-only） | - | queued → running → 终态 | local-only | 解释器启动失败则 `failed`；到 ttlMs 仍未启动则转终态 canceled，reason=expired `[REVIEW-DRAFT]`，不执行；脚本运行时长由 timeoutMs 约束 |
| 9 | Device / Cloud | 上报并合并状态 | 当前会话支持并订阅候选事件 | `system.scriptExecutionStateChanged`（candidate） | executionId、state、exitCode、reason、startedAt、endedAt | 平台应用对应任务及 epoch 的状态，已确认的后续状态不会被迟到的 create 响应或旧状态覆盖 | missing | 事件只通知异步状态变化。未订阅、丢失或重连时走步骤 11 |
| 10 | Device | 上报进度 | running | `system.scriptExecutionProgressReported`（candidate） | executionId、elapsedMs、outputBytes | 平台展示进度 | missing | 低频计数、P1；是否需要待定 `[REVIEW-ASK]` |
| 11 | Cloud | 查询状态 | 已发出且状态未知，且任务对应的 runtime epoch 仍有效。无需订阅事件 | `system.getScriptExecutionState`（candidate） | runtimeInstanceId、executionId | 获取 state、exitCode、reason、时间戳，并合并到平台状态 | missing | 同 epoch `NOT_FOUND` 表示结果未知。设备返回 `INVALID_STATE` 时刷新能力，确认 epoch 已变后按旧任务的已知情况判断是否 `interrupted` |
| 12 | Cloud | 获取结果 | 已确认终态且可能仍在保留期内 | `system.getScriptExecutionResult`（candidate） | runtimeInstanceId、executionId | 取得可用的 stdout、stderr、truncated、exitCode、durationMs | missing | `NOT_FOUND` 或 epoch 不符时，结果详情可能不可用，保留已确认的任务终态 |
| 13 | Admin / Console / Cloud | 取消任务 | 平台校验管理员权限及目标设备范围 | 待下发时由平台取消。设备记录已确认时走 `system.cancelScriptExecution`（candidate） | 平台任务标识。设备取消使用 runtimeInstanceId 和 executionId | 待下发任务直接取消。已发送任务先显示取消待确认并停止重试 create，设备确认终态后更新 | missing（设备取消）。non-protocol（排队取消） | 受理未知时先对账。设备已自然结束则显示其实际终态。未知记录或 epoch 变化时不显示取消成功 |
| 14 | Device | 超时处理 | 进程运行超过 timeoutMs（计时起点为进程启动 `[REVIEW-DRAFT]`） | `system.scriptExecutionStateChanged`（candidate） | state=timedOut | 设备终止进程树 | missing | - |
| 15 | Device | 清理记录 | 超过 capability 声明的保留期且已过「准入 + 去重窗口」保证期 | -（local-only） | - | 只清理已过保证期且超过保留期的记录；未终态记录保留到终态，终态后结果在保留期内可查询，保证期内不得淘汰；之后删除记录和输出 | local-only | 容量不足时 create 返回 `BUSY`，不淘汰保证期内记录 |
| 16 | Console | 展示状态及结果 | 平台已有任务状态，查看者有设备访问权限 | -（non-protocol） | - | 显示确认的状态和可用结果。受理未知、设备执行中断导致的结果未知、终态已知但结果详情不可用分别说明 | non-protocol | 对账仍不确定时保留未知状态 |

## 7. State Changes And Events

| State change | Trigger | Event needed | Payload | Client handling | Coverage |
|---|---|---|---|---|---|
| 准入 → queued | create 准入 | 无专门的准入事件，由 create 响应表达 | - | 如已收到同任务的更新状态，保留更新状态 | missing |
| queued → running | 解释器进程启动 | `system.scriptExecutionStateChanged`（candidate） | 加 startedAt | 更新开始时间 | missing |
| queued → failed | 解释器启动失败 | `system.scriptExecutionStateChanged`（candidate） | state=failed、reason | 标记失败 | missing |
| queued → canceled（reason=expired） | 到 ttlMs 仍未启动 | `system.scriptExecutionStateChanged`（candidate） | state=canceled、reason=expired `[REVIEW-DRAFT]` | 标记过期，不执行 | missing |
| running → succeeded / failed | 进程退出 | `system.scriptExecutionStateChanged`（candidate） | 加 exitCode、endedAt | 拉取结果 | missing |
| running → timedOut | 超过 timeoutMs | `system.scriptExecutionStateChanged`（candidate） | state=timedOut | 标记超时并拉取已产生的输出 | missing |
| queued 或 running → canceled | cancel | `system.scriptExecutionStateChanged`（candidate） | state=canceled | 标记取消 | missing |
| 输出增长 | 进程写 stdout / stderr | `system.scriptExecutionProgressReported`（candidate，P1） | elapsedMs、outputBytes | 展示进度 | missing |
| 记录清理 | 超过 capability 声明的保留期且已过「准入 + 去重窗口」保证期 | 无事件 | - | 查询返回 `NOT_FOUND`；保证期内不得淘汰，容量不足 create 返回 `BUSY` | local-only |
| runtime epoch 变化 | 设备重连后能力查询返回不同 epoch，或旧 epoch 查询被拒绝后刷新确认 | 无事件 | - | 仅将旧 epoch 下已发送且未确认终态的任务标为平台侧 `interrupted`。待下发任务或已确认终态保留其状态 | non-protocol |
| 待下发 → 平台侧已取消 / expired | 首次发送前管理员取消或平台过期时间到达 | 无设备事件 | - | 平台终止待下发任务 | non-protocol |
| 已发出 → 受理未知 / 取消待确认 | create 响应丢失或管理员申请取消 | 通过后续事件或同 epoch 查询对账 | - | 未确认前保留待确认状态。确认已自然结束则显示实际终态 | non-protocol |

## 8. Protocol Details

### 8.1 Adopted / Generated Protocols

| Method/Event | Purpose in this flow | Source |
|---|---|---|
| `AXTP-WS-CLOUD-REVERSE`（Cloud Reverse Hello / Identify / Identified） | 建立云到设备的 RPC 会话，设备上线后云端才能下发；Hello 发送方在 SDK 实装与协议文本上的矛盾见 `workspace/flows/license-entitlement-lifecycle.md`（其 OQ-1） | `contract/generated/protocol.md:132`、`:147-184` |
| `device.enrollment` | 已生成的设备接入与绑定背景。现有部署如何保障会话可信仍需核实 | [生成合同](../../contract/generated/protocol.md) `:207`、`:2525-2571` |
| capability registry（业务 capability 放在域 YAML 的 `capabilities` 里，`domain.feature` 命名） | 设备声明是否支持脚本执行及其限额 | `contract/registry/domains/cast/domain.yaml:4186-4192`、`contract/generated/capability_registry.generated.md:32` |
| `cast.getControlOperation`、`CastControlLimits` | 异步操作的准入上限、去重窗口、结果保留上限的建模先例；本 flow 只借鉴模式，不调用 | `contract/generated/method_registry.generated.md:90`、`contract/generated/capability_registry.generated.md:32`、`contract/protocol/axtp.protocol.yaml`（`CastControlLimits` 起于 :4841） |
| `firmware.beginUpdate` / `firmware.finishUpdate` / `firmware.getUpdateState`、`firmware.updateProgressReported` / `firmware.updateStateChanged` | 「同步受理 + 进度 / 状态事件 + 轮询兜底」的长任务先例；本 flow 只借鉴模式，不调用 | `contract/registry/domains/firmware/domain.yaml:19-86`、`contract/generated/event_registry.generated.md:7-8` |
| 错误码 `NOT_SUPPORTED`、`RPC_METHOD_NOT_FOUND`、`PERMISSION_DENIED`、`BUSY`、`INVALID_ARGUMENT`、`CAPABILITY_LIMIT_EXCEEDED`、`INVALID_STATE`、`NOT_FOUND` | 供候选方法评审时复用。本流程中管理员权限拒绝在平台层完成 | `contract/registry/error/error_code.yaml`、`contract/generated/error_code.generated.md` |

### 8.2 Draft Or Missing Protocol Gaps

| Gap | Candidate domain.feature | Candidate method/event/schema | Routed skill | Review question |
|---|---|---|---|---|
| 脚本执行能力声明 | `system.scriptExecution` | `system.getScriptExecutionCapabilities`，用于发现解释器、资源限额、设备执行策略及 runtime epoch | `draft-business-protocol` | 限额以目标产品支持情况为准 |
| 创建执行 | `system.scriptExecution` | `system.createScriptExecution`，覆盖准入、受理未知、幂等去重与等待过期 | `draft-business-protocol` | 去重保证期在响应丢失时如何安全判定 `[REVIEW-ASK]` |
| 状态查询 | `system.scriptExecution` | `system.getScriptExecutionState` | `draft-business-protocol` | 是否与结果查询合并；是否需要 list 查询用于重连对账 `[REVIEW-ASK]` |
| 结果查询 | `system.scriptExecution` | `system.getScriptExecutionResult`，返回仍保留的结果详情 | `draft-business-protocol` | 输出上限、截断或分页策略 `[REVIEW-ASK]` |
| 取消 | `system.scriptExecution` | `system.cancelScriptExecution`，覆盖请求受理、最终取消及自然结束竞态 | `draft-business-protocol` | 待下发任务由平台取消 |
| 状态变化事件 | `system.scriptExecution` | `system.scriptExecutionStateChanged`（核心），可与查询结果和响应合并 | `draft-business-protocol` | 与现有订阅机制的互操作待核实 |
| 进度事件（P1） | `system.scriptExecution` | `system.scriptExecutionProgressReported`（P1） | `draft-business-protocol` | - |
| runtime epoch 与同内容去重 | `system.scriptExecution` | 任务引用旧 epoch 时与同 epoch 内记录不存在使用不同结果。去重保证从初次准入起算，参照 `cast.controlOperations` | `draft-business-protocol` | 成功响应丢失时无法确认仍在保证期的任务只查询 `[REVIEW-DRAFT]` |
| 过期语义 | `system.scriptExecution` | 协议字段为相对时长 `ttlMs`，自准入起算、设备用 host monotonic time 计时（cast 先例 `contract/registry/domains/cast/domain.yaml:3318`）；只约束「准入后多久之内必须启动」，到 ttlMs 仍未启动 → 终态 canceled、reason=expired；脚本运行时长由 timeoutMs 约束；设备不判断绝对过期，「任务何时不再下发」是平台内部概念（平台过期时间，non-protocol） | `draft-business-protocol` | `[REVIEW-DRAFT]` |
| 设备执行策略与资源上限 | `system.scriptExecution` | 设备本地启用、受限执行身份、资源上限、敏感数据处理和执行清理 | `draft-business-protocol`，草案完成后做安全审计 | 核实目标产品约束 |
| 核心事件订阅合同 | 现有核心握手 | `eventMasks` 已见于 specs，生成合同与 SDK 支持待核实。业务查询独立可用 | 如确认需要修订既有合同，走 `amend-adopted-protocol` | 发布前通过实现方核实 `[REVIEW-ASK]` |
| 重启后的执行记录 | `system.scriptExecution` | 当前流按旧记录无法查询仍可对账来描述。保留记录方案由草案确认 | `draft-business-protocol` | 跨重启持久化与查询语义 `[REVIEW-ASK]` |
| 大脚本 / 附件通道 | `file.transfer`（仅草案） | - | `draft-business-protocol`（v1 后按需修订该草案） | 单脚本大小上限 `[REVIEW-ASK]` |

domain 归属已选 `system`，capability 为 `system.scriptExecution`。依据：规范把 `system` 定义为「OS/runtime 状态和生命周期」（`specs/30-registry.md:23`），reboot、shutdown 都属于 system（`specs/30-registry.md:27`），且 `contract/registry/domains/system/domain.yaml` 已存在；任意脚本执行是同类的高危管理操作。备选 `diagnostic.scriptExecution`：能力专属域（`specs/30-registry.md`），目前只有 10 份草案、没有已采纳方法，适合把范围限定在排障脚本。两个域在 `contract/registry/core/domain_registry.yaml` 中都是 stable。

## 9. Test / Conformance Notes

| Case | Given | When | Then | Protocol evidence |
|---|---|---|---|---|
| 正常执行 | 平台权限校验通过，设备 RPC 会话就绪并声明支持 `shell` | 管理员提交，设备受理并执行 | 后台先获得平台任务记录，再显示设备执行状态。终态后可查询可用的退出码和输出 | candidate create / getState / getResult |
| 能力查询失败后台置灰 | 设备未声明脚本执行能力 | 能力查询返回 `NOT_SUPPORTED` 或 `RPC_METHOD_NOT_FOUND` | 后台该设备脚本入口置灰并说明原因 | candidate getCapabilities |
| 离线首次下发 | 设备离线时创建任务，平台确认从未发送 | 设备上线，任务仍有效，平台刷新能力后首次下发 | 平台按首次下发处理，设备受理后返回现有执行状态 | candidate create |
| 响应丢失后对账 | create 已发送，设备已受理，平台未收到响应 | 平台在原 epoch 查询，或在确认去重保证期仍有效时按原请求重试 | 恢复同一执行记录，设备不会再次执行 | candidate getState / create |
| 同 ID 不同内容被拒 | 同一 `executionId` 已受理且在去重窗口内 | 平台重推内容不同的 create | 返回 `INVALID_ARGUMENT`，原执行不受影响 | candidate create |
| 无法确认重试条件 | 去重窗口已过、无法确认仍在窗口内，或超过平台过期时间，epoch 未变 | 平台查询状态，设备返回 `NOT_FOUND` | 平台保留结果未知，交人工核对。没有再次发送 create | candidate getState |
| 平台不下发已过期任务 | 任务在平台侧已过平台过期时间 | 平台不调用 create，任务置为 expired | 平台侧行为（non-protocol），设备不产生执行记录；协议没有「过期 create 被拒」语义 | non-protocol |
| 已准入未启动到 ttlMs | 执行已准入但一直未启动 | ttlMs 到期 | 设备不执行，终态 canceled、reason=expired `[REVIEW-DRAFT]`，事件与查询结果一致 | candidate stateChanged / getState |
| 能力不可用 | 设备未声明或未实现脚本执行能力 | 调用 create | 返回 `NOT_SUPPORTED` 或 `RPC_METHOD_NOT_FOUND`，不产生执行记录 | candidate create |
| 设备策略禁用 | 能力已声明但设备策略禁用（能力快照显示未启用） | 调用 create | 返回 `NOT_SUPPORTED`，不产生执行记录 | candidate create |
| 平台权限不足 | 管理员没有目标设备的提交、结果访问或取消权限 | 在后台请求相应操作 | 平台拒绝，不发对应业务 RPC | non-protocol |
| 不支持的解释器 | 设备只声明 `shell` | create 指定 `powershell` | 返回 `INVALID_ARGUMENT`，不产生执行记录 | candidate create |
| 准入饱和 | 待执行或保留容量不足 | 调用 create | 返回 `BUSY`；保证期内记录不得被淘汰 | candidate create |
| 脚本过大 | 脚本超过设备声明的上限 | 调用 create | 返回 `CAPABILITY_LIMIT_EXCEEDED` | candidate create |
| 解释器启动失败 | 已准入的执行无法启动解释器 | 设备判定启动失败 | 终态 `failed`，事件携带原因 | candidate stateChanged |
| 非零退出 | 脚本退出码非 0 | 执行结束 | RPC 不报错；终态为 `failed`，结果携带真实退出码 | candidate stateChanged / getResult |
| 超时 | `timeoutMs` 到期脚本仍在运行 | 设备终止进程树 | 终态 `timedOut`，结果保留终止前的输出 | candidate stateChanged |
| 已下发任务的取消 | 执行处于 queued 或 running，且执行记录已确认 | 管理员请求取消 | 后台先显示取消待确认，设备确认 `canceled` 后再显示已取消 | candidate cancel / getState |
| 未下发任务的取消 | 设备离线，平台任务未发送 | 管理员取消后设备上线 | 平台任务显示已取消，设备没有收到 create | non-protocol |
| 取消与首次下发竞争 | 设备上线，首次下发和取消同时发生 | 平台处理两个操作 | 取消先确定则不下发。若发送已发生或无法排除已发送，显示取消待确认，先核对设备结果 | non-protocol / candidate getState / cancel |
| 终态后取消 | 执行已是终态 | 调用 cancel | 返回当前状态，不变更、不发事件 | candidate cancel |
| 事件丢失 | 终态事件未送达 | 平台查询状态 | 查询返回终态，随后可查询仍保留的结果 | candidate getState / getResult |
| 终态事件先到 | create 的准入响应延迟，终态通知先到 | 平台收到终态，再收到较早的准入或运行中状态 | 后台保持已确认的终态 | candidate create / stateChanged |
| 运行中先于排队响应到达 | 设备已启动执行，准入响应延迟 | 平台先收到运行中状态，再收到早期排队状态 | 后台保持运行中 | candidate create / stateChanged / getState |
| 未订阅不收事件 | 云端 Identify 未订阅 `system` 域候选事件 | 执行状态变化 | 设备不发事件，平台靠查询收敛 | `specs/20-core.md:340` |
| 记录不存在 | `executionId` 未知或已清理（超过保留期且已过「准入 + 去重窗口」保证期） | 调用 get state / result | 返回 `NOT_FOUND`（结果未知，不是未执行） | candidate getState / getResult |
| 重连后 epoch 变化 | runtimeInstanceId 已变化，旧任务已发送且未确认终态 | 平台刷新能力。若旧 epoch 的查询已在途，设备返回 `INVALID_STATE`（candidate） | 任务显示 `interrupted`（结果未知），没有再次发送 create。从未下发的有效任务仍可按首次下发处理 | candidate getCapabilities / getState |
| 重启或清理后结果详情不可用 | 平台已确认终态，设备结果已无法查询 | 平台尝试获取结果 | 平台保留已确认的终态，并说明结果详情不可用 | candidate getResult |
| 取消撞上自然结束 | 平台已申请取消，设备先确认执行自然结束 | 返回终态响应、事件或查询结果 | 后台显示实际的成功或失败终态 | candidate cancel / getState |

## 10. Acceptance Gates

- `system.scriptExecution` 候选草案完成评审并通过安全审计后才进入采纳；远程执行任意脚本是高危能力。
- 设备通过 capability 声明支持情况、解释器、限额、runtimeInstanceId、去重窗口与结果保留期和策略；不支持时后台可见并说明原因。
- 平台提交后返回任务记录。设备 create 响应表示同步受理。事件订阅不可用、未订阅或事件丢失时可独立查询。迟到响应和旧事件不能使状态倒退。
- 首次下发、响应丢失后的对账、同 epoch 的 `NOT_FOUND` 与旧 epoch 的 `INVALID_STATE` 各有明确流程和验收用例。重连后先刷新能力。只有旧 epoch 下已发出且未确认终态的任务显示 `interrupted`。
- 仅在同一 runtime epoch、可确认去重保证仍有效且任务未取消、未申请取消、未过期时重试同一 create。条件不明的任务继续查询，结果未知时保留该状态。
- 平台不得下发已过平台过期时间的任务（non-protocol）；已准入未启动的执行到 ttlMs 转为终态 canceled（reason=expired `[REVIEW-DRAFT]`），不执行，脚本运行时长由 timeoutMs 约束。
- 平台校验管理员对目标设备的提交、结果访问与取消权限。部署侧核实现有云反连接入、会话认证与设备绑定。取消待下发任务会阻止后续发送，已下发任务的取消结果以设备终态为准。
- 后台展示不支持、策略禁用、无权限、忙碌、超限、超时、取消、结果未知和过期等结果。区分已确认终态与结果详情是否仍可用。
- 业务协议缺口由协议负责人通过 `draft-business-protocol` 跟进。核心事件订阅由 SDK 与协议负责人核实，确认需要修订既有合同时转 `amend-adopted-protocol`。

## 11. Open Questions

| Question | Impact | Owner | Status | Next action |
|---|---|---|---|---|
| domain 归属（已选 `system`，备选 `diagnostic`） | protocol | - | decided | 进入 `draft-business-protocol` |
| 目标产品线与操作系统；`shell` 在各平台对应哪个解释器 | protocol / firmware | TBD | REVIEW-ASK | 确认后写入 capability 的解释器列表 |
| 执行身份与权限级别。生产设备是否允许开启、由谁在本地开启 | firmware / security | firmware / security | REVIEW-ASK | 核实设备本地执行策略和资源限制 |
| 现有云反连接入、会话认证及设备绑定在目标部署中的实际支持 | deployment / protocol | Cloud / firmware | REVIEW-ASK | 核实已有部署与 SDK 行为 |
| 进度事件是否需要 | protocol | TBD | REVIEW-ASK | 草案中定 P1 取舍 |
| 是否需要设备侧绝对过期校验作为纵深防御（依赖可信时钟） | protocol / security | security | REVIEW-ASK | 安全评审 |
| 是否批量下发到多台设备；分批 / 灰度是否属于平台编排 | product / protocol | TBD | REVIEW-ASK | 默认按平台编排处理 |
| 单脚本和输出的大小上限、截断策略 | protocol / firmware | TBD | REVIEW-ASK | 在 capability schema 中定义 |
| 状态与结果查询是否合并；是否需要 list 查询用于重连对账 | protocol | TBD | REVIEW-ASK | 草案中定 |
| 设备重启后执行记录是否持久化 | protocol / firmware | TBD | REVIEW-ASK | 草案中定 |
| 平台审计中操作人和执行原因的留存要求 | product / security | Cloud / security | REVIEW-ASK | 确认平台审计字段与访问权限 |
| 超过内联上限的脚本如何分发 | protocol | TBD | REVIEW-ASK | v1 后评估 |
| `eventMasks` 有 specs 定义，当前生成合同和协议 IR 未检索到字段，SDK 对该字段的支持待核实 | protocol / firmware | SDK / protocol | REVIEW-ASK | 核实后判断是否需要 `amend-adopted-protocol`。业务查询独立可用 |
| 候选事件的 bitOffset 在采纳前未分配，无法形成正式订阅 | protocol | TBD | REVIEW-ASK | 采纳时分配 |
| 传输加密（TLS）要求归哪个文档 | protocol / security | TBD | REVIEW-ASK | 评审时定 |
| create 响应丢失时，平台依据什么确认仍在设备去重保证窗口内 | protocol / Cloud | protocol / Cloud | REVIEW-ASK | 在 `draft-business-protocol` 中确认。无法确认时只查询与对账 |
