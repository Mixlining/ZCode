# 供应商配置规则

配置层负责稀疏覆盖和序列化。个人精确规则只用 `pendingConfirmationList` 记录尚未核实的字段。远端能力标签和清单仅供设置页展示，不参与请求配置叠加。批量新增、刷新标签和同值核实共用 ProviderConfigService 的个人配置事务，不改变已有成员或排序。详见 `spec/model-discovery.md`。
