# Stitch Studio Web

## 本机运行

在仓库根目录执行：

    python3 Web/serve.py --open

默认地址为 http://localhost:3000/。服务只监听 127.0.0.1。终端保持开启，按 Ctrl+C 停止。端口被占用时可执行：

    python3 Web/serve.py --port 3100 --open

需要 Python 3，无需 Xcode、Node.js 或安装依赖。Node.js 22+ 仅用于运行测试：

    node --test Web/domain.test.js

localhost 指打开网页的设备。从 Mac 上运行时，只有该 Mac 可以访问这个监听地址。浏览器按站点、协议和端口隔离数据。若要从旧云预览或另一个端口迁入资料，在旧网页先导出 JSON，再在 localhost 恢复。

## V1 工作流

- 工作室概览、快速添加、继续项目及独立示例库。
- 按产品、颜色、批次管理毛线，支持多成分、照片、库存流水、分组和筛选。预留独立记账。编辑已有产品时，共享该产品的批次一起更新。批次关联项目或样片时，可在用完后归档。
- 导入本地 PDF、图片或图样链接。使用浏览器原生 PDF 阅读，图库和不同项目分别记录页码，页码手动保存。
- 项目阶段、状态、用线分配、独立及项目行计数。完成项目时只扣尚未记账的用量，并保存成品和洗护快照。
- 样片定型前后 Gauge、身体尺寸历史、带松量的局部尺寸计算、花样倍数、用线估算、加减针和校准屏幕尺。
- IndexedDB 保存数据。完整网页版 JSON 可跨浏览器恢复，包含资源、实体关系和流水。已有 V1 格式备份会迁移到 V2 数据模型。网页备份与原生 iOS 备份使用不同格式。
- 首次在线加载成功后，Service Worker 缓存应用。首次离线访问需要此前加载过该地址。

## 在线毛线搜索

从仓库根目录启动 `python3 Web/serve.py --open`。库存 → 搜索毛线会显示本机启用的数据源。不配置时仍可本地搜索和手动录入。

在 `Web/.env` 中设置 `OPENAI_API_KEY` 后，商品名称查询默认使用 OpenAI Web Search，搜索时会向 OpenAI 发送查询词，选取并自动填写时会发送所选商品页网址，两步均可能产生 API 费用。默认模型是 `gpt-5.4-mini`，可用 `STITCH_OPENAI_WEB_MODEL` 指定其他支持 Web Search 的模型。选取结果后可以按可点击的商品页引用核对预填规格。色号和图片仍通过已接入的目录或获准读取的商品页提供。要继续使用 Brave 作为商品发现服务，可只配置 Brave 密钥。

如果已有 Brave 密钥，在仓库下创建 `Web/.env`，写入 `BRAVE_SEARCH_API_KEY=你的密钥`。启动器会自动读取该文件，系统环境变量优先。Windows 可在 PowerShell 执行：

    Copy-Item Web/.env.example Web/.env
    notepad Web/.env
    py -3 Web/serve.py --open

保存时确认文件名是 `.env`。此文件已被 Git 忽略，网页服务不会对外提供它。修改后按 Ctrl+C 停止服务，再重新启动。

仅配置 Brave 即可搜索已知品牌官网的商品链接。点击“打开官网”可直接看当时的规格、配色和价格。需要在工作室内自动填入规格时，再按实际许可配置商品路径。

搜索同时查询已启用的本机来源和设置中的自定义 HTTPS 服务。品牌和商品名一致时，结果显示在同一张卡片，仍可分别打开各来源的资料。选定资料后可核对预填规格，选择色号并预览其对应图片。保存时记录所选色号的图片链接，库存优先显示用户上传的批次照片。商品主图仅用于预览。

配置 Ravelry 后，库存搜索会在输入时先显示本地库存，然后查询 Ravelry。选择商品才读取规格及色号。可按名称或色号筛选，给多个色号分别填写重量和染批，也可以添加手动批次及上传照片。Ravelry 的商品照片不用于配色。Malabrigo 的已有色卡接入会异步匹配产品和色号，其他来源按下方许可配置。品牌覆盖和测试数据见 [Ravelry API 调研](../docs/RAVELRY_API.md)。

### 接入获准使用的色卡目录

将 `STITCH_COLORWAY_SOURCES=Web/colorway-sources.local.json` 加到 `Web/.env`，并创建本地 JSON 数组。每项映射对应一个经核实的 Ravelry 商品。请保存允许自动读取和展示图片的书面依据，在 `permission` 填入可追踪的引用。完整字段如下。

| 字段 | 含义 |
| --- | --- |
| `ravelryId`, `ravelryPermalink` | 已确认对应的 Ravelry 数字 ID 和页面短名。适配器检查两者。 |
| `provider`, `productKey`, `productUrl` | `shopify` 使用官方商品的 handle 和商品页。服务从同一路径请求一次 `.js`。`structured` 使用供应商产品 ID 和目录出处。 |
| `imageHosts`, `permission` | 获准展示的图片域名数组和许可引用。图片由浏览器通过原始 HTTPS 链接展示。 |
| `colorOption`, `skuIsColorCode` | Shopify 的颜色选项名称。只有供应商已确认 SKU 是色号时，才设 `skuIsColorCode: true`。适配器使用变体专属图片。达到 Shopify 的 250 变体上限时，请使用完整的结构化目录。 |
| `catalogUrl`, `apiTokenEnv` | 结构化目录的授权 HTTPS URL。响应格式为 `{"productId":"供应商商品ID","complete":true,"colorways":[{"name":"…","code":"…","image":"https://…"}]}`。可将 `apiTokenEnv` 指向本地的 `STITCH_COLORWAY_TOKEN_...` Bearer 环境变量。 |
| `numericCodePrefix`, `aliases` | 可选。经核实共享数值色号时，填写品牌大写前缀，空字符串表示只按纯数字调和前导零。经核实的别名以 Ravelry 色号 ID 为键，每项包括供应商 `code` 和 `evidence`。 |

参数 `STITCH_YARN_SOURCES` 继续用于已有的授权商品页读取。目录映射和密钥文件仅保存在本机。

For automatic product discovery from an authorized brand feed, point `STITCH_COLORWAY_POLICIES` at a local JSON array of policies. Each policy specifies `brand`, `searchUrl`, `productHosts`, `imageHosts`, `permission`, `automatedRetrieval`, `imageDisplay`, and optionally `attribution`, `retainMappings`, and `retainImageReferences`. The two permission flags must both be true. The search endpoint accepts `q` and optionally `productId` and returns `products` with exact `brand` and `name`, optional `weight`, `productId`, `source`, and a whole `catalog`. The supported payloads are complete structured colorways, Shopify Product JSON, a complete WooCommerce variation export, and identity-tagged JSON-LD with explicit variants. Use `colorOption` and `skuIsColorCode` when needed. An optional `STITCH_COLORWAY_REGISTRY` file stores verified product identity hints when the policy permits retention. Remove a stale entry from that file or revise the source policy to force rediscovery. Image references are retained only where the source policy allows it.

| 数据源 | 启用方式 | 实际行为 |
| --- | --- | --- |
| Ravelry API | 设置 `RAVELRY_ACCESS_KEY` 与 `RAVELRY_PERSONAL_KEY` | 搜索目录、读取指定产品、识别匹配的 Ravelry 图样库毛线链接。生产凭证须有对应读取权限。 |
| 品牌官网、授权零售商 | 复制 `Web/yarn-sources.example.json` 为 `Web/yarn-sources.local.json`，按实际许可填写，并设 `STITCH_YARN_SOURCES=Web/yarn-sources.local.json` | 从显式授权路径读取 robots.txt 和产品页，提取 JSON-LD 及有明确单位的网页规格。可按登记网址匹配或直接粘贴产品链接。 |
| Brave Search API | 设置 `BRAVE_SEARCH_API_KEY` | 优先发现已知品牌官网及自定义授权站点的商品页。搜索结果标题和摘要不会作为已验证规格入库。 |
| OpenAI 辅助提取 | 设置 `OPENAI_API_KEY`、`STITCH_OPENAI_MODEL`（支持 Structured Outputs 的模型），并设置授权网站的 `allowAI: true` | 用户每次主动选择“AI 辅助读取”并确认。仅发送该页面的公开截取文本。验证原文引句，数值与单位由确定性代码解析。 |

配置环境变量后重启本机服务。示例：

    cp Web/yarn-sources.example.json Web/yarn-sources.local.json
    # 在编辑器中替换示例域名及许可依据后：
    STITCH_YARN_SOURCES=Web/yarn-sources.local.json python3 Web/serve.py --open

网站配置中的 `permission` 是操作者取得授权的记录。网站公开可访问或允许 robots.txt 并不等于可批量复用、保存或发送给第三方处理。保留精确到产品路径的最小允许范围；只有许可明确允许第三方处理时才开启 `allowAI`。获取失败、需要登录、robots 拒绝和重定向均不会自动绕过。配置 `imageHosts` 可指定获准在应用内显示的图片域名。仅显示网页明确归属于相应颜色的 HTTPS 图片。图片通过浏览器显示，应用不会下载入库或写进备份。商品页有明确的 Offer 和币种时才显示标价，多价冲突或未指定颜色的图片不会作为该色的资料。规格冲突或缺少证据时，相关字段留空并提示核对。

网页读取优先使用已获许可的官网，其次 Ravelry、零售商。产品候选显示可点击的原始来源。保存前可展开“字段来源”查看原文和提取方式。手动编辑已提取字段时，旧证据不会继续归给新值。保留原来的自定义 HTTPS 服务选项，设置后覆盖本机网关；协议仍是 GET /search?q=... 返回数组、GET /product?id=... 返回单项。

权限和上线现状：

- Ravelry 公共 API 文档跳转登录，API 域名的无凭证查询返回 401。搜索和详情已通过受控 API 响应测试，真实账号的字段和许可待验证。 [Ravelry API](https://www.ravelry.com/api) · [Ravelry 条款](https://www.ravelry.com/about/terms)
- 已调查 Yarnspirations、DROPS 与 Wool Warehouse 的公开爬虫入口。未取得这些站点的程序读取、缓存及再使用许可，因此没有预置为启用来源。 [Yarnspirations 条款](https://www.yarnspirations.com/policies/terms-of-service) · [DROPS robots.txt](https://www.garnstudio.com/robots.txt) · [Wool Warehouse robots.txt](https://www.woolwarehouse.co.uk/robots.txt)
- Brave 搜索调用按公开文档接线。使用前确认订阅条款允许所需查询、展示方式和保留范围。 [Brave Web Search](https://api-dashboard.search.brave.com/documentation/services/web-search) · [Brave API 条款](https://api-dashboard.search.brave.com/terms-of-service)
- AI 用 Responses API 严格 JSON Schema，设 `store: false`。启用前仍应核对组织账户和配置的服务端数据处理条款。 [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)

本机搜索测试：

    python3 -m unittest discover -s Web -p 'test_yarn_gateway.py'

## 范围

详见 [V1 交付记录](../docs/WEB_V1.md)。Safari 的 PDF 预览和物理屏幕尺精度随设备、缩放和浏览器而异。变更缩放或设备后可重新校准。
