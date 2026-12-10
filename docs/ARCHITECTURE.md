# Architecture

SwiftUI 根界面组织五个工作区。Feature 通过环境读取 StudioStore，计算及校验在纯 Swift Core 执行。Core 可用独立 Swift Package 编译及测试。示例模式切入独立内存数据库。

主线程 Store 将修改施加于资料库值副本，并在一次 SwiftData 保存中提交清单和媒体。保存失败则回滚。独立的媒体记录避免计数时将 PDF 再次编码到清单。完整备份组装为自含 JSON。SwiftData 使用 VersionedSchema 和 SchemaMigrationPlan，当前为初始版本。

YarnSearchProvider 划分网络边界。URLSession 使用 async/await，校验及去重后展示候选。选择候选后仍需填写实际库存信息。在线搜索未配置时可查询本地并录入标签。PDFKit 读取原始媒体。PhotosUI 导入照片，并在保存前缩小和重新编码。
