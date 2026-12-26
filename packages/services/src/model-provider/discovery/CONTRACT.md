# model-catalog-http

从当前普通 API Key 端点按页读取模型。所有页面须业务成功，已声明的总数须与最终去重条数相符。仅返回经过筛选的能力字段。异常或不完整的列表不得用于下架判断。

状态顺序与人工验收见仓库根目录 `spec/model-discovery.md`。
