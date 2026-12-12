# Architecture

SwiftUI 根界面组织五个工作区。Feature 通过环境读取 StudioStore，计算及校验在纯 Swift Core 执行。Core 可用独立 Swift Package 编译及测试。示例模式切入独立内存数据库。

主线程 Store 将修改施加于资料库值副本，并在一次 SwiftData 保存中提交清单和媒体。保存失败则回滚。独立的媒体记录避免计数时将 PDF 再次编码到清单。完整备份组装为自含 JSON。SwiftData 使用 VersionedSchema 和 SchemaMigrationPlan，当前为初始版本。

YarnSearchProvider 划分网络边界。URLSession 使用 async/await，校验及去重后展示候选。选择候选后仍需填写实际库存信息。在线搜索未配置时可查询本地并录入标签。PDFKit 读取原始媒体。PhotosUI 导入照片，并在保存前缩小和重新编码。

## Web 毛线目录和库存

浏览器先过滤本地库存，再防抖查询 `/api/yarn/suggest`。该路由只查 Ravelry，空结果最多用已输入完整的词再查一次。更换输入时取消旧请求并忽略过期结果。选中商品后，`/api/yarn/product` 读取规格和 `include=colorways`。Ravelry 的 Basic Auth 留在回环服务，私有缓存按完整 URL 存储，所有后续命中带 ETag 重新验证。并发同查询复用请求，HTTP 429 按 `Retry-After` 暂停上游请求。

色号图片与目录详情通过独立路由加载。`ColorwayImageResolver` 按已核实的商品身份取得完整色卡。Malabrigo 适配器从同一商品的公开色卡保留原图链接。Shopify 适配器读取单个产品的全部变体。结构化接口必须确认商品身份和目录完整性。只有已记录许可的外部来源可通过配置启用。匹配依据保留在所选色号上，冲突保留空图，商品相册不参与匹配。详见 [Ravelry API 和来源验收](RAVELRY_API.md)。

选色和填写批次无需等待图片。多色或手动批次先校验重量和上传照片，再将产品、色号、批次及购入流水一次写入 IndexedDB。同次请求稍后返回的图片可补到刚保存的匹配色号。图片保存为 HTTPS 来源链接，用户上传的照片按既有备份规则保存。

For new products, `SourcePolicyRegistry` gates brand feeds before any request and `ProductSourceDiscovery` verifies the returned product's brand, name and optional weight. `PlatformDetector` selects the complete feed format, and `ColorwayCatalogProvider` extracts variants and passes evidence to the shared resolver. The optional `ProductMappingRegistry` saves a verified product identity hint where the policy allows it. Each subsequent lookup revalidates the identity using the same policy and feed. Malabrigo's existing adapter now derives the official page from the Ravelry brand and permalink and verifies the embedded product title and colorway ownership.
