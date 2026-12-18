# Device Remote Script Execution Protocol Interaction Flow

> Status: flow design
> Scope: 平台管理后台向设备下发 shell / powershell 脚本并异步执行（`AXTP-WS-CLOUD-REVERSE` 通道）
> Source inputs: 用户需求「平台管理员可以在后台直接下发任意脚本（shell、powershell）到设备上执行，异步执行脚本」；无 UI 原型、无 PRD、无 legacy 命令
> Protocol lifecycle: Stage 10 `plan-protocol-flow`

本流程说明平台和设备的分工。四个业务方法均为 [system.scriptExecution 草案](../protocol/system/system.scriptExecution.md)候选，尚未采纳。正式合同以 Registry 和生成产物为准。

## 0. 速读结论

| 项目 | 内容 |
|---|---|
| Flow 目标 | 管理员向单台设备提交脚本，平台轮询任务，终态响应同时返回输出。 |
| 当前协议覆盖 | partial。云反连、RPC 请求与响应、通用错误码已有生成合同。 |
| 涉及 domain.feature | `system.scriptExecution`（draft），复用现有草案。 |
| 首版范围 | 平台排队，设备一次执行一个任务。四个方法、五个设备状态、六个能力字段。无事件、无 STREAM。 |
| 缺口 | 四个方法尚未采纳。安全规范已逐项核查，正式评审结论待确认，目标产品尚待上线验收。 |
| Legacy | [已有证据](../legacy-migration/evidence/NearHub-Launcher设备管理命令.md)中未发现脚本执行指令。 |
| 下一步 | 按 §10 确认安全规范评审结论，产品上线前另做实机验收。 |

## 1. Story Summary

管理员在管理后台选择一台设备、解释器并提交脚本。平台立即建立任务记录，向管理员显示是否已下发。设备在线且允许执行时，平台发起创建。设备同步受理，异步执行。管理员可以申请取消，也可以查看最终状态、可用的退出码和有限输出。

管理后台和云平台负责授权、调度、历史记录与审计。设备执行服务负责执行、停止与短期结果缓存。

## 2. Source Observations

### 2.1 UI / Prototype

没有 UI 原型或截图，以下控件按需求推定 `[REVIEW-ASK]`，需原型确认。

| Screen or control | Observed behavior | Protocol relevance |
|---|---|---|
| 目标设备选择 | 首版选择单台目标设备，显示在线和支持状态。 | 平台维护在线状态，设备能力通过查询获取。 |
| 解释器选择 | `shell` / `powershell`，可选项受设备能力约束 | capability 中的解释器列表 |
| 脚本内容 | 文本编辑框。 | create 请求携带内联文本。 |
| 时限 | 区分平台下发有效期与设备运行时限。 | 仅运行时限来自设备能力。 |
| 提交与取消 | 下发登记前可直接撤销，登记后显示取消待确认。 | 只有设备确认停止后才显示设备已取消。 |
| 任务详情 | 显示状态、原因、可用的退出码、stdout / stderr 和截断提示。 | 轮询同一任务，终态读取输出后停止。 |
| 校验提示 | 区分设备离线、忙、禁用、无权、不支持、超限和结果未知。 | 结合平台记录、能力和 RPC 响应判断。 |

### 2.2 Requirement Notes

- 需求仅涉及管理员手动提交的内联 UTF-8 脚本。平台生成全局唯一、永不复用的 `executionId`。RPC `id` 只关联单次请求和响应。
- 提交和实际下发前核实设备归属、管理员权限及有效期。查询、取消和展示历史结果前复核原授权范围。换绑后仅凭设备或任务 ID 不得访问旧任务。常规日志不记录脚本或输出。
- 平台用同一条任务记录处理撤销和下发。发送前将仍有效、未撤销的待下发记录原子地保存为「受理未知」。仅成功变更的一方可发送一次，保存失败不发送。平台重启后遇到该标记只按原 ID 查询，即使崩溃发生在实际发送前。

### 2.3 Device / System State Observations

设备主动连接，仍为 Logical Server，云端为 Logical Client。双方核实身份、加密并授权后，在 `APP_READY` 会话上使用 JSON RPC。设备本地默认关闭。关闭时仍可授权查询和取消，已受理任务继续受原策略限制。

断线不改变已受理任务。设备或执行服务重启后不恢复执行，不保证结果可读。无法确认旧进程已清理时，新任务返回 `BUSY`。

## 3. Assumptions And Non-Goals

首版只面向支持云反连且提供 `shell` 或 `powershell` 的设备。设备本地选择实际解释器和受限身份。平台不能指定身份或提升权限。首版不支持批量编排、定时执行、交互终端、附件、实时输出和跨重启结果保证。

## 4. Protocol Coverage

| Need | Coverage state | AXTP protocol | Evidence | Next action |
|---|---|---|---|---|
| 平台到设备通道 | generated | `AXTP-WS-CLOUD-REVERSE` | `contract/generated/protocol.md:132`、`:147-184` | implement |
| 脚本执行能力声明 | draft | capability `system.scriptExecution`、`system.getScriptExecutionCapabilities` | §8.2 | 评审草案 |
| 创建执行（异步受理） | draft | `system.createScriptExecution` | §8.2 | 评审草案 |
| 轮询状态与读取输出 | draft | `system.getScriptExecution` | §8.2 | 验证运行中及终态响应 |
| 取消 | draft | `system.cancelScriptExecution` | §8.2 | 评审草案 |
| 平台调度与审计 | non-protocol | 离线排队、忙时等待、过期、撤销、历史记录 | §6 | 平台实现 |
| 界面展示 | local-only | 展示截断、未知及取消待确认等提示 | §7 | 后台实现 |

## 5. End-To-End Sequence

```mermaid
sequenceDiagram
    actor A as 管理员
    participant P as 云平台
    participant D as 设备
    A->>P: 选择设备并提交脚本
    P->>P: 校验权限，登记任务，离线时等待
    P-->>A: 返回平台任务记录
    Note over P,D: 目标设备身份已核实，管理会话已授权且 APP_READY
    P->>D: system.getScriptExecutionCapabilities
    D-->>P: 启用状态、解释器、限制
    opt 能力满足且下发前复核通过
        P->>P: 将待下发记录原子保存为受理未知
        break 已撤销、被其他调度者登记或保存失败
            P->>P: 本次不发送
        end
        P->>D: system.createScriptExecution
        alt 明确拒绝受理
            D-->>P: BUSY 或其他错误
            P->>P: 仅本次明确 BUSY 且符合条件时重新排队
        else 已受理或响应丢失
            alt 设备响应送达
                D-->>P: 当前任务快照
            else 无明确响应
                P->>P: 保持受理未知，不重发创建请求
            end
            loop 直到取得终态结果或停止对账
                P->>D: system.getScriptExecution
                alt 任务运行中
                    D-->>P: running
                    opt 管理员要求取消且尚未登记取消
                        P->>D: system.cancelScriptExecution
                        D-->>P: 当前快照或错误
                    end
                else 已到终态
                    D-->>P: 终态、可用退出码和输出
                else 查不到记录
                    D-->>P: NOT_FOUND
                    P->>P: 按受理情况和对账窗口处理
                end
            end
            P-->>A: 展示任务结果或未确认提示
        end
    end
```

## 6. Interaction Steps

| 步骤 | 参与方 | 动作与前提 | 调用 | 关键字段 | 结果 | 覆盖 | 异常处理 |
|---|---|---|---|---|---|---|---|
| 1 | 平台 | 管理员提交 | 本地登记 | 设备、executionId | 待下发 | non-protocol | 无权拒绝，离线等待，过期或撤销不发送。 |
| 2 | 设备、平台 | 建立可信会话 | Hello / Identify / Identified | 会话身份 | APP_READY | generated | 无法核实目标设备或管理端时禁止下发。 |
| 3 | 平台 | 首次下发前，重连后下发新任务前 | `system.getScriptExecutionCapabilities` | capability | 校验开关、解释器和字节限制 | draft | 禁用、方法不存在或不支持时说明原因。 |
| 4 | 平台 | 复核权限且成功保存下发登记 | `system.createScriptExecution` | executionId、interpreter、script | 当前快照，可能已到终态 | draft | 仅本次明确 BUSY、无更早未确认发送、任务有效且未取消时重新排队。无响应转步骤 5。 |
| 5 | 平台 | 已受理或受理未知，核实原设备和授权范围 | `system.getScriptExecution` | executionId | 运行中继续轮询，终态连同输出一起返回 | draft | NOT_FOUND 按 §7 处理。创建或取消已返回终态时也要查询输出。 |
| 6 | 平台 | 已确认运行且管理员有权取消 | `system.cancelScriptExecution` | executionId | 接受取消后 cancelRequested 为 true，回到步骤 5 | draft | INVALID_STATE 时继续查询，NOT_FOUND 不能证明已取消。 |
| 7 | 后台 | 收到终态结果 | 保存并展示 | state、reason、exitCode、stdout、stderr、truncated | 结束轮询 | local-only | 输出按普通文本展示，截断时提示。 |

## 7. State Changes And Events

首版无事件。下表只列设备状态。离线、待下发、过期、受理未知和结果未知由平台维护。

| 设备状态 | 确认条件 | 平台处理 |
|---|---|---|
| `running` | 已受理，包含启动、执行和等待停止确认 | 继续轮询。已接受取消显示取消待确认，出现 `stopUnconfirmed` 时提示停止未确认。 |
| `succeeded` | 自然完成且退出码为 0 | 展示输出。 |
| `failed` | 启动失败、启动确认超时、非零退出或执行异常 | 展示原因和可用退出码。启动未确认时提示可能已产生影响。 |
| `timedOut` | 先达到运行时限，已确认停止 | 提示超时。 |
| `canceled` | 先接受取消，已确认停止 | 提示已取消。 |

- 设备按最先确定的结束原因处理。只有确认不会再启动且所有派生进程和解释器均已结束，才能发布终态并释放名额。停止不撤销已有副作用。
- 受理未知时，首次 `NOT_FOUND` 可能早于设备登记。自平台下发登记起在有限窗口内退避重查，重连或平台重启不延长窗口。期间要求取消时先记录意图，查到运行任务后复核权限再取消。窗口结束仍查不到则显示结果未知，必要时提示取消未确认，停止自动操作。
- 已确认受理后记录丢失，未知终态显示结果未知，已知终态保留并提示详情不可用。迟到响应不得使状态回退。终态冲突时保留原记录，停止合并输出并转人工核查。
- 去重仅在设备记录存在时有效。记录丢失后迟到的重复请求可能再次执行。管理员确认风险后才可用新 ID 重新执行。

## 8. Protocol Details

### 8.1 Adopted / Generated Protocols

- [云反连与 JSON RPC](../../contract/generated/protocol.md)提供握手、请求和响应。握手实现差异沿用[授权流程 OQ-1](license-entitlement-lifecycle.md)跟踪。
- [通用错误码](../../contract/registry/error/error_code.yaml)覆盖方法不存在、不支持、权限不足、参数非法、容量超限、忙、状态不允许和查无记录。脚本失败或超时通过任务终态表达。

### 8.2 Draft Or Missing Protocol Gaps

四个方法见[草案 §3](../protocol/system/system.scriptExecution.md#3-方法-methods)。[能力 §5](../protocol/system/system.scriptExecution.md#5-能力-capability)仅暴露 `enabled`、`interpreters`、`maxScriptBytes`、`maxOutputBytes`、`executionTimeLimitMs` 和 `resultRetentionMs`。运行时限从实际启动计时，保留期从终态计时。

[快照与查询结果 §6](../protocol/system/system.scriptExecution.md#6-共享-schema-与状态规则)规定运行中省略输出，终态在快照同层返回两路文本和一个截断标志。首版无需额外接口。如验证发现业务语义缺口，用 `draft-business-protocol` 修订现有草案。

## 9. Test / Conformance Notes

| Given | When | Then | 依据 |
|---|---|---|---|
| 设备离线 | 上线前任务过期、撤销、权限撤回或归属变化 | 不发创建请求。 | §6 步骤 1–4 |
| 设备关闭或会话无权 | 尝试创建 | 关闭时能力显示 `enabled=false`，无权不泄露记录。 | 草案 §2 |
| 设备已有运行记录 | 在原授权范围内分别提交同 ID 同参数、同 ID 不同参数、不同 ID | 依次返回已有快照、INVALID_ARGUMENT、BUSY。 | 草案 §3.2 |
| 权限撤销后旧会话仍连接 | 使用原权限请求创建、查询或取消 | 拒绝访问，不返回旧任务输出。 | 草案 §2.1 |
| 设备已受理但无法使用受限身份启动 | 尝试启动 | 禁止改用服务身份执行，确认未启动且无残留后报告 launchFailed。 | 草案 §6.4 |
| 已查询到运行或终态 | 收到早先的 BUSY | 不重新排队，不覆盖已确认状态。 | 草案 §6.4 |
| 两个调度者与撤销竞争 | 分别模拟撤销先成功、下发登记先成功、保存失败 | 分别为零次发送、最多一次发送、零次发送。 | 草案 §6.4 |
| 平台已保存受理未知 | 分别在发送前、发送后未收到响应时重启 | 重启后只查询，不补发，不重置窗口。窗口结束仍未知时转人工。 | 草案 §6.4 |
| 设备换绑且旧记录仍存在 | 新管理方用旧 ID 查询、取消、重复创建或查看平台历史 | 平台拒绝越权操作。若请求到达设备，设备拒绝访问，不泄露结果、不改变旧任务。 | 草案 §2.1 |
| 创建响应丢失 | 首次查询早于登记，随后重连 | 按原 ID 查询，平台、SDK 和网关都不重放。 | 草案 §6.4 |
| 脚本快速完成或运行中 | 查询任务 | 运行中无输出，终态一次返回输出。退出码丢失时报告执行异常。 | 草案 §6.2–6.4 |
| 两路输出含多字节字符和转义符 | 一路超限或预算为零 | 各取总预算一半向下取整，不借用额度。保留完整字符，任一路丢弃内容即标记截断，完整响应不超限。 | 草案 §5–6 |
| 取消和超时竞争 | 解释器已退出，子进程仍在 | 保持 running，拒绝新任务。清理确认后按最先确定的原因结束。 | 草案 §6.4 |
| 受理未知且要求取消 | 对账窗口结束仍查不到 | 显示结果未知、取消未确认，不自动补发取消。 | 草案 §6.4 |
| 设备或服务重启 | 查询原 ID 并提交新任务 | 不恢复执行。旧记录缺失按 §7 处理，旧进程清理未确认时返回 BUSY。 | 草案 §6.4 |

## 10. Acceptance Gates

- **已确认的首版限制**　仅在任务记录存在时去重。记录丢失后，迟到的重复请求可能再次执行，重启后结果可能不可用。管理员须核实未知结果并确认风险才能重新执行。
- **协议采纳前**　完成[草案 §12](../protocol/system/system.scriptExecution.md#12-待确认问题)的安全规范评审，记录结论后按 `adopt-protocol-draft` 复核资格。
- **产品上线前**　目标机型须通过 §9 场景、[草案附录 A](../protocol/system/system.scriptExecution.md#附录-a-产品上线验收清单)及安全审计。未通过时不得启用。

## 11. Open Questions

| 问题 | 影响 | 负责人 | 状态 | 下一步 |
|---|---|---|---|---|
| 安全规范评审结论 | 协议采纳 | 协议、安全 | [REVIEW-BLOCKER] | 确认[五项核查结果](../protocol/system/system.scriptExecution.md#121-安全规范核查记录)，在草案 §12 记录通过或待修结论。 |
| 目标机型、权限及资源配置是否满足约束 | 产品上线 | 产品、固件、安全 | 待验证 | 按附录 A 验证身份、资源上限、报文大小、时限与进程清理。 |
| 发送与恢复路径是否符合约束 | 产品上线 | 平台、SDK、网关 | 待验证 | 验证无自动重放、换绑隔离、审计权限及结果丢失提示。 |
