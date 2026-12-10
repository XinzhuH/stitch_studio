# Stitch Studio

原生 iOS 18 编织工作室。默认打开空白个人资料库。Settings → Use sample workspace 可进入独立的临时示例库。

## 网页版

无需 Xcode。在仓库根目录运行 `python3 Web/serve.py --open`，默认从 http://localhost:3000/ 使用。详见 [Web/README.md](Web/README.md)。

## 安装和运行

1. 在 Mac 上使用 Xcode 16 或更新版本打开 StitchStudio.xcodeproj。
2. 选择共享的 StitchStudio scheme 和运行 iOS 18 或更新版本的 iPhone Simulator，按 ⌘R。
3. 真机运行时，在 Signing & Capabilities 中选择自己的 Team。如果默认 bundle identifier 不可用，改为自己的标识。

在终端构建模拟器版本：

    xcodebuild -project StitchStudio.xcodeproj -scheme StitchStudio -sdk iphonesimulator -configuration Debug CODE_SIGNING_ALLOWED=NO build

运行纯 Swift 测试：

    swift test

项目无第三方包。当前 Linux 环境可验证纯 Swift 业务、Swift 源文件语法及 Xcode 工程结构。完整 iOS 构建、模拟器截图和真机验证需要 macOS 与 Apple SDK。

## 使用流程

- Stash → Add Yarn。复用本地产品或手动录入品牌、产品、颜色和购入量。加减库存通过流水操作。
- Patterns → Import Pattern。导入合法取得的本地 PDF；独立阅读及项目阅读分别保存最后一页。
- Studio → Swatches。录入实际测量区域和针行，可分定型前后记录。Measurements 保留有日期的身体测量。
- Projects → New Project。关联图样、档案和样片，添加编织阶段，分配和预留多个毛线批次。通过 Adapt sizing 保存局部尺寸，通过阶段计数器跟踪行数。
- Complete project。填写尚未记录的实际用量。完工释放预留并在 Finished Objects 保留材料和洗护快照。
- Settings → Export full backup / Restore from backup。备份包含关系、库存流水、进度、PDF 及照片。恢复前校验内容并确认替换。

## 授权毛线搜索

当前没有可使用的授权目录或已部署的搜索端点。App 在未配置时提供本地检索和手工录入。接入时，将合法授权的目录封装为 HTTPS 服务，凭证留在服务端，在 Settings → Online yarn search 输入服务根地址。

| 方法 | 路径 | 响应 |
| --- | --- | --- |
| GET | /search?q=... | 产品对象数组 |
| GET | /product?id=... | 单个产品对象 |

对象包含 id、name、source，以及可选 brand、grams、meters。source 是 HTTPS 产品来源链接，未知规格传 null。服务需遵守授权目录的查询、缓存、署名及图片使用条款。Ravelry API 入口在当前环境跳转到登录页，账户授权与许可范围尚未确认。

## 已知限制

- [开发计划](docs/DEVELOPMENT_PLAN.md) 记录 Phase 1 缺口、验收状态和后续工作。
- SwiftData 使用版本化清单和独立媒体记录。领域关系由 Swift 校验，目前没有逐实体的 SwiftData 关系。
- 官方色卡、字段级来源合并和超洗筛选待完成。
- PDFKit 提供滚动、缩放和位置恢复。全文搜索、书签、标注、相册与扫描导入待完成。
- 调整适用于线性区域。复杂结构和全量图样版本历史待完成。
- 简体中文本地化覆盖导航和部分词条，部分输入支持英寸。其余本地化和单位待完成。
- 单个 PDF 上限 50 MB，JSON 备份导入上限 150 MB。用户偏好和设备校准单独保存。
