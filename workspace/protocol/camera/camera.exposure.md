---
status: generated
contract: true
generated: true
domain: camera
feature: camera.exposure
registry: contract/registry/domains/camera/domain.yaml
lastReviewed: 2026-12-24
---

# camera.exposure

草案写法与 RPC 示例遵循[协议草案约定](../draft-conventions.md)。VM33 PRO 的依据为[业务需求](../../business/camera-image-settings.md#vm33-pro-曝光设置)与[逐项读写流程](../../flows/camera-image-settings.md#12-vm33-pro-曝光设置)。

## 0. 速读结论

| 项目 | 内容 |
|---|---|
| 这个能力做什么 | 管理相机曝光设置。VM33 PRO 使用六项独立读写。 |
| 当前状态 | VM33 PRO 六对逐项读写已采纳并生成。通用曝光方案仍在评审。 |
| 实现依据 | VM33 PRO 逐项读写见[生成协议](../../../contract/generated/protocol.md#cameragetexposuremode)。 |
| 主要交互 | VM33 PRO 使用 `AXTP-WS-JSON` RPC，逐项 get 和 set。 |
| 是否使用 STREAM | 否 |
| Registry readiness | `[REVIEW-OK]`，VM33 PRO 的方法、值 schema 和能力已编号，见第 11 节。 |
| Conformance | 待覆盖单项读写、档位和边界、模式与开关联动、失败后会话可用。 |
| 主要未决问题 | 恢复默认的联动范围待产品确认。 |

## 1. 功能说明

`camera.exposure` 用于摄像头曝光链路配置。VM33 PRO 的曝光模式、ISO、快门、曝光补偿、曝光锁定和人脸优先测光各自拥有独立读写操作。整组配置、能力查询、重置和事件是已有通用草案候选，适用于后续通用场景评审。

## 2. 能力边界

| 类型 | 内容 |
|---|---|
| VM33 PRO 本次交付 | 两种曝光模式及五个配置参数的单项 WebSocket RPC，设备端值管理和状态校验。 |
| 通用草案范围 | 整组读写、能力查询、恢复默认、变化事件、ISO/gain、WDR 和工频等原有候选。 |
| 本次范围之外 | 抗频闪、WDR、基础画质、白平衡、镜头控制、视频编码及 ISP 实现。恢复默认按钮的联动另行确认。 |
| 数据面 | 不使用 STREAM。 |

## 3. 方法 Methods

### 3.0 方法速览

#### 通用草案候选

| Method | 调用类型 | 用途 | Params Schema | Result Schema | 是否触发事件 | 状态 |
|---|---|---|---|---|---|---|
| `camera.getExposureCapabilities` | query | 查询曝光模式、字段范围、单位和依赖关系。 | `GetExposureCapabilitiesParams` | `ExposureCapabilities` | 否 | `[REVIEW-DRAFT]` |
| `camera.getExposureConfig` | query | 查询当前曝光配置。 | `GetExposureConfigParams` | `ExposureConfig` | 否 | `[REVIEW-DRAFT]` |
| `camera.setExposureConfig` | command | 部分更新曝光配置。 | `SetExposureConfigParams` | `SetExposureConfigResult` | 是 | `[REVIEW-DRAFT]` |
| `camera.resetExposureConfig` | command | 恢复曝光默认值。 | `ResetExposureConfigParams` | `SetExposureConfigResult` | 是 | `[REVIEW-DRAFT]` |

#### VM33 PRO 已采纳的逐项读写

| Method | 调用类型 | 用途 | Params Schema | Result Schema | 是否触发事件 | 状态 |
|---|---|---|---|---|---|---|
| `camera.getExposureMode` | query | 读取曝光模式 | `Empty` | `CameraExposureMode` | 否 | `[REVIEW-OK]` |
| `camera.setExposureMode` | command | 设置曝光模式 | `CameraExposureMode` | `Empty` | 否 | `[REVIEW-OK]` |
| `camera.getExposureIso` | query | 读取ISO | `Empty` | `CameraExposureIso` | 否 | `[REVIEW-OK]` |
| `camera.setExposureIso` | command | 设置ISO | `CameraExposureIso` | `Empty` | 否 | `[REVIEW-OK]` |
| `camera.getExposureShutter` | query | 读取快门 | `Empty` | `CameraExposureShutter` | 否 | `[REVIEW-OK]` |
| `camera.setExposureShutter` | command | 设置快门 | `CameraExposureShutter` | `Empty` | 否 | `[REVIEW-OK]` |
| `camera.getExposureCompensation` | query | 读取曝光补偿 | `Empty` | `CameraExposureCompensation` | 否 | `[REVIEW-OK]` |
| `camera.setExposureCompensation` | command | 设置曝光补偿 | `CameraExposureCompensation` | `Empty` | 否 | `[REVIEW-OK]` |
| `camera.getExposureLock` | query | 读取曝光锁定 | `Empty` | `CameraExposureSwitch` | 否 | `[REVIEW-OK]` |
| `camera.setExposureLock` | command | 设置曝光锁定 | `CameraExposureSwitch` | `Empty` | 否 | `[REVIEW-OK]` |
| `camera.getFacePriorityMetering` | query | 读取人脸优先测光 | `Empty` | `CameraExposureSwitch` | 否 | `[REVIEW-OK]` |
| `camera.setFacePriorityMetering` | command | 设置人脸优先测光 | `CameraExposureSwitch` | `Empty` | 否 | `[REVIEW-OK]` |

### 3.1 `camera.getExposureCapabilities`

| 项 | 内容 |
|---|---|
| 调用类型 | query |
| Params Schema | `GetExposureCapabilitiesParams` |
| Result Schema | `ExposureCapabilities` |
| 是否触发事件 | 否 |
| 幂等性 / 异步性 | 幂等。 |
| 常见错误 | `NOT_SUPPORTED`, `INVALID_ARGUMENT`, `PERMISSION_DENIED`, `UNAVAILABLE` |

#### 3.1.1 请求参数 Params：`GetExposureCapabilitiesParams`

可选 `cameraId`，见[第 6.2 节](#62-请求与响应-schemas)。

#### 3.1.2 返回结果 Result：`ExposureCapabilities`

返回 `capability`、`modes` 与字段描述，见[第 5 节](#5-capability)。

#### 3.1.3 d block 示例

request:

```json
{
  "id": 101,
  "method": "camera.getExposureCapabilities",
  "params": {
    "cameraId": "main"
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
    "capability": "camera.exposure",
    "modes": [
      "auto",
      "manual"
    ],
    "fields": {}
  }
}
```

#### 3.1.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| 无 | 查询不改变配置。 | none | 无需处理。 |

#### 3.1.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `NOT_SUPPORTED` | 设备不支持曝光控制。 | 隐藏曝光设置。 |

### 3.2 `camera.getExposureConfig`

| 项 | 内容 |
|---|---|
| 调用类型 | query |
| Params Schema | `GetExposureConfigParams` |
| Result Schema | `ExposureConfig` |
| 是否触发事件 | 否 |
| 幂等性 / 异步性 | 幂等。 |
| 常见错误 | `NOT_SUPPORTED`, `INVALID_ARGUMENT`, `PERMISSION_DENIED`, `UNAVAILABLE` |

#### 3.2.1 请求参数 Params：`GetExposureConfigParams`

可选 `cameraId`，见[第 6.2 节](#62-请求与响应-schemas)。

#### 3.2.2 返回结果 Result：`ExposureConfig`

返回 `mode` 和可用配置，见[第 6.4 节](#64-config--state-总结构)。

#### 3.2.3 d block 示例

request:

```json
{
  "id": 102,
  "method": "camera.getExposureConfig",
  "params": {
    "cameraId": "main"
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
    "mode": "auto",
    "ev": 0,
    "powerLineFrequency": "50hz",
    "wdr": true
  }
}
```

#### 3.2.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| 无 | 查询不改变配置。 | none | 无需处理。 |

#### 3.2.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `UNAVAILABLE` | sensor 状态不可读。 | 返回 unavailable detail。 |

### 3.3 `camera.setExposureConfig`

| 项 | 内容 |
|---|---|
| 调用类型 | command |
| Params Schema | `SetExposureConfigParams` |
| Result Schema | `SetExposureConfigResult` |
| 是否触发事件 | 是，配置实际变化后触发 `camera.exposureConfigChanged`。 |
| 幂等性 / 异步性 | 建议幂等；支持 partial update，非法组合必须整体失败。 |
| 常见错误 | `NOT_SUPPORTED`, `INVALID_ARGUMENT`, `OUT_OF_RANGE`, `DEVICE_MODE_CONFLICT`, `BUSY`, `PERMISSION_DENIED` |

#### 3.3.1 请求参数 Params：`SetExposureConfigParams`

携带目标 `config`，可指定 `cameraId` 及 `expectedVersion`，见[第 6.2 节](#62-请求与响应-schemas)。

#### 3.3.2 返回结果 Result：`SetExposureConfigResult`

返回 `config`、`applyState` 及可选 `version`，见[第 6.2 节](#62-请求与响应-schemas)。

#### 3.3.3 d block 示例

request:

```json
{
  "id": 103,
  "method": "camera.setExposureConfig",
  "params": {
    "cameraId": "main",
    "config": {
      "mode": "auto",
      "powerLineFrequency": "50hz"
    },
    "expectedVersion": 4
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
    "config": {
      "mode": "auto",
      "powerLineFrequency": "50hz"
    },
    "applyState": "applied",
    "version": 5
  }
}
```

#### 3.3.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| `camera.exposureConfigChanged` | 配置实际变化。 | `ExposureConfigChangedEvent` | 更新 UI；根据 mode 禁用/启用字段。 |

#### 3.3.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `DEVICE_MODE_CONFLICT` | auto mode 下写 manual-only 字段。 | 返回 required mode。 |
| `OUT_OF_RANGE` | ISO/gain/shutter/EV 越界。 | 返回合法范围。 |
| `INVALID_ARGUMENT` | 字段组合非法。 | 整体失败，不部分生效。 |

### 3.4 `camera.resetExposureConfig`

| 项 | 内容 |
|---|---|
| 调用类型 | command |
| Params Schema | `ResetExposureConfigParams` |
| Result Schema | `SetExposureConfigResult` |
| 是否触发事件 | 是 |
| 幂等性 / 异步性 | 幂等。 |
| 常见错误 | `NOT_SUPPORTED`, `INVALID_ARGUMENT`, `BUSY`, `PERMISSION_DENIED` |

#### 3.4.1 请求参数 Params：`ResetExposureConfigParams`

可选 `cameraId` 与 `fields`，见[第 6.2 节](#62-请求与响应-schemas)。

#### 3.4.2 返回结果 Result：`SetExposureConfigResult`

返回 `config`、`applyState` 及可选 `version`，见[第 6.2 节](#62-请求与响应-schemas)。

#### 3.4.3 d block 示例

request:

```json
{
  "id": 104,
  "method": "camera.resetExposureConfig",
  "params": {
    "cameraId": "main"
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
    "config": {
      "mode": "auto",
      "ev": 0
    },
    "applyState": "applied"
  }
}
```

#### 3.4.4 可能触发的事件

| Event | 触发条件 | Payload Schema | 客户端处理建议 |
|---|---|---|---|
| `camera.exposureConfigChanged` | reset 后配置变化。 | `ExposureConfigChangedEvent` | 更新 UI。 |

#### 3.4.5 错误

| 错误 | 场景 | 返回建议 |
|---|---|---|
| `BUSY` | sensor 正忙。 | 稍后重试。 |

### VM33 PRO 单项操作共通规则

- 十二条 RPC 均作用于当前直连设备的曝光配置。get 使用 `Empty` 请求，set 仅携带本项的目标值。set 的 `Empty` 成功响应表示该项配置写入已经提交，App 通过 get 确认回显。模式切换引起的参数变化由设备管理。
- get 与可写条件独立。设备能提供符合 schema 的值时返回该项设备值。启用了该操作但暂时无法提供有效值时返回 `UNAVAILABLE`。App 对读取失败的项目显示 `N/A`。
- 设备按处理请求时的实际模式和开关状态校验 set。对同一设备，写入的状态校验与提交在同一串行执行范围内。被拒绝的请求不得改变曝光配置。处于允许写入状态时，重复写入同值可以成功。即使目标值等于当前值，也要先检查可写条件。

### 3.5 `camera.getExposureMode`

查询曝光模式。同步查询，无写入及事件副作用。

#### 3.5.1 请求参数 Params：Empty

无业务字段。

#### 3.5.2 返回结果 Result：CameraExposureMode

`mode`，见 [`CameraExposureMode`](#cameraexposuremode)。

#### 3.5.3 d block 示例

request:

```json
{"id": 106, "method": "camera.getExposureMode"}
```

success:

```json
{"id": 106, "status": {"ok": true, "code": 0}, "result": {"mode": "manual"}}
```

**规则与错误**。返回读取时的设备模式。 启用了该操作但暂时无有效值时返回 `UNAVAILABLE`。设备不提供该操作时返回 `NOT_SUPPORTED`。

### 3.6 `camera.setExposureMode`

设置曝光模式。同步写入目标值，按单项写入共通规则处理重复调用。本操作无事件。

#### 3.6.1 请求参数 Params：CameraExposureMode

`mode`，见 [`CameraExposureMode`](#cameraexposuremode)。

#### 3.6.2 返回结果 Result：Empty

无业务字段。确认配置值时调用对应 get。

#### 3.6.3 d block 示例

request:

```json
{"id": 107, "method": "camera.setExposureMode", "params": {"mode": "manual"}}
```

success:

```json
{"id": 107, "status": {"ok": true, "code": 0}, "result": {}}
```

**规则与错误**。可在 `auto` 与 `manual` 间切换。设备决定切换后的实际参数值；进入自动模式时，设备须保证曝光锁定与人脸优先测光的有效状态不会同时为 `1`。 `INVALID_ARGUMENT`：模式值非法。 其他适用错误见[第 8 节](#8-错误)。

### 3.7 `camera.getExposureIso`

查询ISO。同步查询，无写入及事件副作用。

#### 3.7.1 请求参数 Params：Empty

无业务字段。

#### 3.7.2 返回结果 Result：CameraExposureIso

`iso`，见 [`CameraExposureIso`](#cameraexposureiso)。

#### 3.7.3 d block 示例

request:

```json
{"id": 108, "method": "camera.getExposureIso"}
```

success:

```json
{"id": 108, "status": {"ok": true, "code": 0}, "result": {"iso": 400}}
```

**规则与错误**。当前不可写时仍可读取设备能提供的值。 启用了该操作但暂时无有效值时返回 `UNAVAILABLE`。设备不提供该操作时返回 `NOT_SUPPORTED`。

### 3.8 `camera.setExposureIso`

设置ISO。同步写入目标值，按单项写入共通规则处理重复调用。本操作无事件。

#### 3.8.1 请求参数 Params：CameraExposureIso

`iso`，见 [`CameraExposureIso`](#cameraexposureiso)。

#### 3.8.2 返回结果 Result：Empty

无业务字段。确认配置值时调用对应 get。

#### 3.8.3 d block 示例

request:

```json
{"id": 109, "method": "camera.setExposureIso", "params": {"iso": 400}}
```

success:

```json
{"id": 109, "status": {"ok": true, "code": 0}, "result": {}}
```

**规则与错误**。仅手动曝光可写。 `NOT_SUPPORTED`：当前为自动模式。`OUT_OF_RANGE`：整数不在 ISO 档位表内。 其他适用错误见[第 8 节](#8-错误)。

### 3.9 `camera.getExposureShutter`

查询快门。同步查询，无写入及事件副作用。

#### 3.9.1 请求参数 Params：Empty

无业务字段。

#### 3.9.2 返回结果 Result：CameraExposureShutter

`shutterDenominator`，见 [`CameraExposureShutter`](#cameraexposureshutter)。

#### 3.9.3 d block 示例

request:

```json
{"id": 110, "method": "camera.getExposureShutter"}
```

success:

```json
{"id": 110, "status": {"ok": true, "code": 0}, "result": {"shutterDenominator": 240}}
```

**规则与错误**。当前不可写时仍可读取设备能提供的值。 启用了该操作但暂时无有效值时返回 `UNAVAILABLE`。设备不提供该操作时返回 `NOT_SUPPORTED`。

### 3.10 `camera.setExposureShutter`

设置快门。同步写入目标值，按单项写入共通规则处理重复调用。本操作无事件。

#### 3.10.1 请求参数 Params：CameraExposureShutter

`shutterDenominator`，见 [`CameraExposureShutter`](#cameraexposureshutter)。

#### 3.10.2 返回结果 Result：Empty

无业务字段。确认配置值时调用对应 get。

#### 3.10.3 d block 示例

request:

```json
{"id": 111, "method": "camera.setExposureShutter", "params": {"shutterDenominator": 240}}
```

success:

```json
{"id": 111, "status": {"ok": true, "code": 0}, "result": {}}
```

**规则与错误**。仅手动曝光可写。示例 `240` 表示 `1/240` 秒。 `NOT_SUPPORTED`：当前为自动模式。`OUT_OF_RANGE`：整数不在快门档位表内。 其他适用错误见[第 8 节](#8-错误)。

### 3.11 `camera.getExposureCompensation`

查询曝光补偿。同步查询，无写入及事件副作用。

#### 3.11.1 请求参数 Params：Empty

无业务字段。

#### 3.11.2 返回结果 Result：CameraExposureCompensation

`compensation`，见 [`CameraExposureCompensation`](#cameraexposurecompensation)。

#### 3.11.3 d block 示例

request:

```json
{"id": 112, "method": "camera.getExposureCompensation"}
```

success:

```json
{"id": 112, "status": {"ok": true, "code": 0}, "result": {"compensation": 20}}
```

**规则与错误**。当前不可写时仍可读取设备能提供的值。 启用了该操作但暂时无有效值时返回 `UNAVAILABLE`。设备不提供该操作时返回 `NOT_SUPPORTED`。

### 3.12 `camera.setExposureCompensation`

设置曝光补偿。同步写入目标值，按单项写入共通规则处理重复调用。本操作无事件。

#### 3.12.1 请求参数 Params：CameraExposureCompensation

`compensation`，见 [`CameraExposureCompensation`](#cameraexposurecompensation)。

#### 3.12.2 返回结果 Result：Empty

无业务字段。确认配置值时调用对应 get。

#### 3.12.3 d block 示例

request:

```json
{"id": 113, "method": "camera.setExposureCompensation", "params": {"compensation": 20}}
```

success:

```json
{"id": 113, "status": {"ok": true, "code": 0}, "result": {}}
```

**规则与错误**。仅自动曝光、曝光锁定关闭时可写。人脸优先测光开启时仍允许写入。 `NOT_SUPPORTED`：当前为手动模式。`INVALID_STATE`：曝光锁定开启。`OUT_OF_RANGE`：整数超出 0–100。 其他适用错误见[第 8 节](#8-错误)。

### 3.13 `camera.getExposureLock`

查询曝光锁定。同步查询，无写入及事件副作用。

#### 3.13.1 请求参数 Params：Empty

无业务字段。

#### 3.13.2 返回结果 Result：CameraExposureSwitch

`enabled`，见 [`CameraExposureSwitch`](#cameraexposureswitch)。

#### 3.13.3 d block 示例

request:

```json
{"id": 114, "method": "camera.getExposureLock"}
```

success:

```json
{"id": 114, "status": {"ok": true, "code": 0}, "result": {"enabled": 1}}
```

**规则与错误**。当前不可写时仍可读取设备能提供的值。 启用了该操作但暂时无有效值时返回 `UNAVAILABLE`。设备不提供该操作时返回 `NOT_SUPPORTED`。

### 3.14 `camera.setExposureLock`

设置曝光锁定。同步写入目标值，按单项写入共通规则处理重复调用。本操作无事件。

#### 3.14.1 请求参数 Params：CameraExposureSwitch

`enabled`，见 [`CameraExposureSwitch`](#cameraexposureswitch)。

#### 3.14.2 返回结果 Result：Empty

无业务字段。确认配置值时调用对应 get。

#### 3.14.3 d block 示例

request:

```json
{"id": 115, "method": "camera.setExposureLock", "params": {"enabled": 1}}
```

success:

```json
{"id": 115, "status": {"ok": true, "code": 0}, "result": {}}
```

error（自动曝光下人脸优先测光已开启）:

```json
{"id": 115, "status": {"ok": false, "code": 4, "msg": "Exposure lock cannot change while face priority metering is enabled."}}
```

**规则与错误**。仅自动曝光、人脸优先测光关闭时可写。使用 `1` 开启、`0` 关闭。开启后，曝光补偿和人脸优先测光不可写。 `NOT_SUPPORTED`：当前为手动模式。`INVALID_STATE`：人脸优先测光开启。`OUT_OF_RANGE`：整数超出 0–1。 其他适用错误见[第 8 节](#8-错误)。

### 3.15 `camera.getFacePriorityMetering`

查询人脸优先测光。同步查询，无写入及事件副作用。

#### 3.15.1 请求参数 Params：Empty

无业务字段。

#### 3.15.2 返回结果 Result：CameraExposureSwitch

`enabled`，见 [`CameraExposureSwitch`](#cameraexposureswitch)。

#### 3.15.3 d block 示例

request:

```json
{"id": 116, "method": "camera.getFacePriorityMetering"}
```

success:

```json
{"id": 116, "status": {"ok": true, "code": 0}, "result": {"enabled": 1}}
```

**规则与错误**。当前不可写时仍可读取设备能提供的值。 启用了该操作但暂时无有效值时返回 `UNAVAILABLE`。设备不提供该操作时返回 `NOT_SUPPORTED`。

### 3.16 `camera.setFacePriorityMetering`

设置人脸优先测光。同步写入目标值，按单项写入共通规则处理重复调用。本操作无事件。

#### 3.16.1 请求参数 Params：CameraExposureSwitch

`enabled`，见 [`CameraExposureSwitch`](#cameraexposureswitch)。

#### 3.16.2 返回结果 Result：Empty

无业务字段。确认配置值时调用对应 get。

#### 3.16.3 d block 示例

request:

```json
{"id": 117, "method": "camera.setFacePriorityMetering", "params": {"enabled": 1}}
```

success:

```json
{"id": 117, "status": {"ok": true, "code": 0}, "result": {}}
```

**规则与错误**。仅自动曝光、曝光锁定关闭时可写。使用 `1` 开启、`0` 关闭。开启后，曝光补偿可写，曝光锁定不可写。 `NOT_SUPPORTED`：当前为手动模式。`INVALID_STATE`：曝光锁定开启。`OUT_OF_RANGE`：整数超出 0–1。 其他适用错误见[第 8 节](#8-错误)。

## 4. 事件 Events

VM33 PRO 的逐项读写以 RPC 响应与 get 回读更新页面。下述事件为通用草案候选。

### 4.0 事件速览

| Event | 触发条件 | Payload Schema | 客户端处理建议 | 状态 |
|---|---|---|---|---|
| `camera.exposureConfigChanged` | set/reset/profile/auto algorithm 改变配置。 | `ExposureConfigChangedEvent` | 更新 UI 或调用 get 校准。 | `[REVIEW-DRAFT]` |

### 4.1 `camera.exposureConfigChanged`

#### Payload：`ExposureConfigChangedEvent`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `cameraId` | string | no | device-defined | `main` | 摄像头对象。 |
| `changedFields` | string[] | no | field path array | omitted | 变化字段。 |
| `config` | `ExposureConfig` | yes | see schema | none | 变化后的配置。 |
| `applyState` | string enum | yes | `applied`, `pending_restart`, `failed` | none | 应用状态。 |
| `reason` | string enum | no | `user_request`, `reset_to_default`, `auto_algorithm`, `profile_changed`, `legacy_adapter`, `unknown` | `unknown` | 变化原因。 |

#### d block 示例

```json
{
  "event": "camera.exposureConfigChanged",
  "intent": 1,
  "data": {
    "changedFields": [
      "mode",
      "powerLineFrequency"
    ],
    "config": {
      "mode": "auto",
      "powerLineFrequency": "50hz"
    },
    "applyState": "applied",
    "reason": "user_request"
  }
}
```


#### 客户端处理建议

| 场景 | 建议 |
|---|---|
| mode 变化 | 重新计算字段启用状态。 |
| event 丢失或重连 | 调用 `camera.getExposureConfig`。 |

## 5. Capability

VM33 PRO 复用 AXTP 通用能力发现。`camera.exposure` 已采纳为布尔能力标识，支持的逐项方法按实际实现声明，设备值通过对应 get 获取。

| 能力名 | 类型 | 启用值 | 说明 |
|---|---|---|---|
| `camera.exposure` | bool | `true` | 支持逐项曝光操作。 |

VM33 PRO 的固定取值与写入条件分别见[单项值](#65-vm33-pro-单项值-schemas)和[写入矩阵](#66-vm33-pro-写入状态矩阵)。

下列字段是通用能力查询草案 `ExposureCapabilities` 的候选字段。VM33 PRO 的逐项读写流程复用通用能力发现。

| 能力字段 | 类型 | 必填 | 取值范围 / 枚举 | 说明 |
|---|---|---:|---|---|
| `capability` | string | yes | fixed `camera.exposure` | capability 名称。 |
| `modes` | string[] | yes | `auto`, `manual`, `auto_iso`, `auto_shutter` candidate | 支持模式。 |
| `fields` | object | yes | descriptors | ISO/gain/shutter/EV/WDR/frequency 范围。 |
| `modeDependencies` | object | no | field -> modes | 字段可写依赖。 |
| `partialUpdate` | bool | no | true/false | 是否支持部分更新。 |
| `events` | string[] | no | event names | 支持事件。 |

## 6. 字段 / Schemas

### 6.1 Schema 层级速览

| 层级 | 用在哪里 | 作用 |
|---|---|---|
| `ExposureCapabilities` | get capabilities result | 描述模式、字段范围、单位和依赖。 |
| `ExposureConfig` | get/set/reset/event | 表示曝光配置。 |
| `SetExposureConfigResult` | set/reset result | 表示应用状态和最终配置。 |
| `CameraExposureMode`、`CameraExposureIso`、`CameraExposureShutter`、`CameraExposureCompensation`、`CameraExposureSwitch` | VM33 PRO 单项 set 请求 / get 成功结果 | 只表示当前方法对应的一项配置。 |
| `Empty` | VM33 PRO 单项 get 请求 / set 成功结果 | 已采纳的空对象 schema。 |

### 6.2 请求与响应 Schemas

#### `GetExposureCapabilitiesParams` / `GetExposureConfigParams`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `cameraId` | string | no | device-defined | `main` | 摄像头对象。 |

#### `SetExposureConfigParams`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `cameraId` | string | no | device-defined | `main` | 摄像头对象。 |
| `config` | `ExposureConfig` | yes | see schema | none | 目标配置或 patch。 |
| `expectedVersion` | uint32 | no | version token | omitted | 并发保护。 |

#### `ResetExposureConfigParams`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `cameraId` | string | no | device-defined | `main` | 摄像头对象。 |
| `fields` | string[] | no | field names or `all` | `all` | reset 范围。 |

#### `SetExposureConfigResult`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `config` | `ExposureConfig` | yes | see schema | none | 最终配置。 |
| `applyState` | string enum | yes | `applied`, `pending_restart`, `failed` | none | 应用状态。 |
| `version` | uint32 | no | monotonically increasing | omitted | 配置版本。 |

### 6.3 Capability Schemas

#### `ExposureCapabilities`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `capability` | string | yes | fixed `camera.exposure` | none | capability 名称。 |
| `modes` | string[] | yes | exposure modes | none | 支持模式。 |
| `fields` | object | yes | descriptors | none | 字段范围、默认值和单位。 |
| `modeDependencies` | object | no | field -> modes | omitted | 哪些字段在哪些 mode 可写。 |
| `events` | string[] | no | event names | omitted | 支持事件。 |

### 6.4 Config / State 总结构

#### `ExposureConfig`

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `mode` | string enum | yes | `auto`, `manual`, `auto_iso`, `auto_shutter` candidate | none | 曝光模式。 |
| `iso` | uint32 | no | capability range | omitted | ISO 值；与 `gain` 关系待确认。 |
| `gain` | number | no | capability range | omitted | sensor gain，单位待确认。 |
| `shutterUs` | uint32 | no | microseconds candidate | omitted | 快门时间候选单位。 |
| `ev` | int16 | no | capability range | omitted | 曝光补偿。 |
| `wdr` | bool | no | true/false | omitted | WDR 开关。 |
| `powerLineFrequency` | string enum | no | `auto`, `50hz`, `60hz`, `off` | omitted | 防频闪/工频。 |
| `version` | uint32 | no | monotonically increasing | omitted | 配置版本。 |

### 6.5 VM33 PRO 单项值 Schemas

以下字段均为必填、不可空，schema 不提供默认值。数值字段的 JSON 表达为整数。get 成功结果和对应的 set 请求使用同一值域。五个单项值 schema 各自的字段编号为 `0x01`。

#### CameraExposureMode

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `mode` | enum | yes | `auto`、`manual` | 无 | 自动、手动曝光模式。JSON 表示为字符串。 |

#### CameraExposureIso

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `iso` | uint16 | yes | 100、125、160、200、250、320、400、500、640、800、1000、1250、1600、2000、2500、3200 | 无 | 16 个 ISO 档位，按离散集合校验。 |

#### CameraExposureShutter

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `shutterDenominator` | uint16 | yes | 30、40、50、60、80、100、120、160、200、240、320、400、500、640、800、1000、1250、1600、2000、2500、3200、4000、5000、6400、8000 | 无 | 25 个档位。值为 `n` 时表示 `1/n` 秒，精确保留分数档位。 |

#### CameraExposureCompensation

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `compensation` | uint8 | yes | 0–100 | 无 | 产品曝光补偿刻度，包含两端。 |

#### CameraExposureSwitch

| 字段名 | 类型 | 必填 | 取值范围 / 枚举 | 默认值 | 说明 |
|---|---|---:|---|---|---|
| `enabled` | uint8 | yes | 0、1 | 无 | `0` 关闭，`1` 开启。所属开关由方法名确定。 |

### 6.6 VM33 PRO 写入状态矩阵

曝光模式可独立切换。此表用于五项参数的 set 校验，get 的可用性按单项操作规则处理。

| 设备当前状态 | ISO | 快门 | 曝光补偿 | 曝光锁定 | 人脸优先测光 |
|---|---|---|---|---|---|
| 手动 | 可写 | 可写 | 禁止 | 禁止 | 禁止 |
| 自动，两个开关均关闭 | 禁止 | 禁止 | 可写 | 可开启 | 可开启 |
| 自动，曝光锁定开启 | 禁止 | 禁止 | 禁止 | 可关闭 | 禁止 |
| 自动，人脸优先测光开启 | 禁止 | 禁止 | 可写 | 禁止 | 可关闭 |

标为可开启或可关闭的开关，在符合方法写入前置条件时也允许重复写入当前值。设备负责在状态转换期间维持自动模式下开关互斥。

## 7. 交互流程示例 Flow Examples

### 7.1 切换手动曝光并设置 ISO 与快门

1. App 调用 `camera.setExposureMode` 提交 `mode: "manual"`。切换后分别 get 六项，并按读出的模式计算可编辑项。
2. 用户分别选择 ISO 和快门。App 分别调用 `camera.setExposureIso` 与 `camera.setExposureShutter`，并各自读回。
3. 若其中一项 get 失败，该项显示 `N/A`，已成功读取的项目继续显示设备值。

### 7.2 自动曝光开启人脸优先测光

1. 两个开关均关闭时，App 调用 `camera.setFacePriorityMetering` 提交 `enabled: 1`。
2. App 分别读回两个开关和曝光补偿。人脸优先测光开启后仍可调用 `camera.setExposureCompensation`。此时尝试写曝光锁定会被设备以 `INVALID_STATE` 拒绝。
3. 调用 `camera.setFacePriorityMetering` 提交 `enabled: 0` 后，再分别读回三项并更新控件。

写入结果不明时按流程读取受影响项，根据 get 结果更新回显。

## 8. 错误

下表为 VM33 PRO 已采纳的错误映射。按通用规则先判断操作是否可用，再校验字段与开关联动。错误复用[现有错误注册表](../../../contract/registry/error/error_code.yaml)。通用草案的候选错误见其各方法小节。

| 错误 | VM33 PRO 触发条件 | 结果 |
|---|---|---|
| `NOT_SUPPORTED` | 设备未提供已注册的方法，或当前模式不支持该 set。 | 当前请求失败，会话保持可用。 |
| `INVALID_ARGUMENT` | set 缺少本项必填字段，类型错误，或模式枚举非法。 | 当前请求失败，配置保持原值。 |
| `OUT_OF_RANGE` | set 的整数不在档位集合或闭区间内。 | 当前请求失败，配置保持原值。 |
| `INVALID_STATE` | 自动模式下，已开启的开关使目标项不可写。 | 当前请求失败，App 可按流程 get 相关状态。 |
| `UNAVAILABLE` | get 已启用，设备暂时无法提供符合 schema 的当前值。 | App 对应项显示 `N/A`。 |

## 9. Legacy 映射

| legacy 项 | 候选映射 | 状态 | 说明 |
|---|---|---|---|
| `CommonSetPowerLineFreq` / `CommonGetPowerLineFreq` | `powerLineFrequency` | candidate | 枚举映射待确认。 |
| `CommonSetWdrState` / `CommonGetWdrState` | `wdr` | candidate | WDR 当前候选归 exposure。 |
| VM33 `Exposure.Mode` | `mode` | candidate | mode 枚举待确认。 |
| VM33 `Exposure.ExposureValue` | `ev` 或 sensor sensitivity | `[REVIEW-ASK]` | 注释和命名不完全一致。 |
| 旧 VM33 `Exposure.Mode`、`ISO`、`ShutterSpeed`、`ExposureValue` | VM33 PRO 单项曝光配置的对照材料 | 仅供追溯 | 本次按产品取值与截图定义模式、档位和补偿刻度。旧快门档位、ISO 自动值和旧补偿标度无直接迁移约定。[旧 VM33 协议](../../legacy-migration/evidence/VM33协议文档.md) |


## 10. 测试要点

| 类型 | 要点 |
|---|---|
| happy path | 查询能力，设置 manual exposure，事件同步。 |
| error path | auto mode 下写 shutter、ISO 越界、unsupported WDR。 |
| boundary case | shutter/EV/ISO min/max、partial update、reset。 |
| capability discovery | UI 根据 modeDependencies 启禁字段。 |
| event | set/reset/auto algorithm/profile 变化均同步。 |

VM33 PRO 增量用例：

| 用例 | 验证 |
|---|---|
| 六项独立读写 | 逐条验证请求和成功结果。模拟一项 get 失败，验证其他操作及会话可用，App 只将该项显示为 `N/A`。 |
| 模式及状态矩阵 | 两个方向分别执行模式 set。按第 6.6 节验证允许和禁止的写入，并检查曝光锁定与人脸优先测光开启及关闭后的行为。 |
| 档位、类型与边界 | 校验 16 档 ISO、25 档快门。档位间的整数和零不合法。覆盖补偿 0、100、越界值、小数，以及开关数值 0、1 和非法值。 |
| 设备状态变化 | App 读完模式或开关后，另一请求改变设备状态。验证设备按提交时状态拒绝冲突写入，并能正常 get。 |
| 并发开关 | 自动模式下两个开关均关闭时交错提交两个开启请求。至多一个成功，get 不得反映两个开关同时开启。 |

## 11. 采纳范围

2026-12-24 用户确认按草案采纳 VM33 PRO 的十二条逐项曝光操作，包含快门整数分母、`Empty` 写入成功结果及现有错误码映射。`[REVIEW-OK]` 已登记至 [camera 源注册表](../../../contract/registry/domains/camera/domain.yaml)。

| 配置项 | get / set methodId | get / set bitOffset |
|---|---|---|
| 曝光模式 | `0x070D` / `0x070E` | 0 / 1 |
| ISO | `0x070F` / `0x0710` | 2 / 3 |
| 快门 | `0x0711` / `0x0712` | 4 / 5 |
| 曝光补偿 | `0x0713` / `0x0714` | 6 / 7 |
| 曝光锁定 | `0x0715` / `0x0716` | 8 / 9 |
| 人脸优先测光 | `0x0717` / `0x0718` | 10 / 11 |

能力 `camera.exposure` 的 capabilityId 为 `0x0701`。方法编号从 `0x070D` 起，避开已有 [camera 方法候选](../../registry-planning/candidates/method-candidates.md#67-camera) 的编号。五个值 schema 各有一个 `0x01` 字段。

通用批量读写、重置、事件和衍生模式继续作为草案候选。新增候选由草案评审后采纳，已采纳语义的后续调整走 `amend-adopted-protocol`。

## 12. 待确认问题

| 问题 | 影响 | 当前建议 | 状态 |
|---|---|---|---|
| 「恢复图像默认设置」是否也重置 VM33 PRO 的这六项？ | 现有按钮的影响范围。 | 单独确认恢复范围，当前十二条操作可独立评审。 | `[REVIEW-ASK]` |
| ISO 与 gain 是否同字段？ | 影响 schema。 | 先保留二者，采纳前确认互斥或别名。 | `[REVIEW-ASK]` |
| 通用草案的 shutter 单位是什么？ | 影响通用 schema 与兼容。 | 原草案候选为 `shutterUs`。 | `[REVIEW-ASK]` |
| WDR 是否归 exposure？ | 影响 feature 边界。 | 当前归 exposure，若产品认为是 enhancement 再拆。 | `[REVIEW-DRAFT]` |
