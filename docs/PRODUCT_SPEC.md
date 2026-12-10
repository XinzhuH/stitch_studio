# Stitch Studio — iOS App Product & Development Specification

## 1. 项目目标

开发一个完整的原生 iOS 编织工作室 App，面向 Knitting 和 Crochet 爱好者，集成：

- Yarn Stash Management：毛线库存管理
- Online Yarn Search：在线毛线产品搜索
- Pattern Library：图样收藏与阅读
- Pattern Adaptation：图样尺寸及 Gauge 适配
- Project Management：编织项目管理
- Swatch Library：样片数据库
- Measurement Profiles：个人身体尺寸档案
- Knitting Tools：编织辅助工具
- Needle & Hook Inventory：针具管理
- Finished Objects：成品档案
- Garment Care：成品洗护管理

这不是多个独立工具的集合，而是一个完整的编织工作流管理系统。各个模块之间的数据必须相互关联，避免重复录入。

典型工作流：

搜索毛线 → 添加库存 → 收藏图样 → 创建样片 → 选择或定制尺码 → 计算实际针数和用线量 → 创建项目 → 追踪编织进度 → 更新毛线库存 → 生成成品档案与洗护说明。

---

## 2. 技术要求

### 2.1 技术栈

- Native iOS application
- Swift
- SwiftUI
- SwiftData
- PDFKit
- Vision / VisionKit
- PhotosUI
- UniformTypeIdentifiers
- Swift Charts
- CloudKit（后续同步功能）
- WidgetKit（后续）
- ActivityKit（后续）
- XCTest / Swift Testing

优先使用 Apple 原生 Framework，避免不必要的第三方依赖。

最低系统版本暂定 iOS 18。根据实际开发环境及 API 兼容性确认。

### 2.2 架构

采用 Feature-based modular architecture。

建议目录：

```text
StitchStudio/
  App/
  Core/
    Models/
    Persistence/
    Networking/
    DesignSystem/
    Utilities/
    Localization/
  Services/
    YarnSearch/
    PatternSearch/
    PatternParser/
    Inventory/
    GaugeCalculator/
    PatternAdaptation/
    CareRules/
    FileStorage/
    ImageCache/
    Export/
  Features/
    Studio/
    YarnStash/
    PatternLibrary/
    Projects/
    Swatches/
    Measurements/
    Needles/
    Tools/
    FinishedObjects/
    Settings/
  Resources/
  Tests/
```

要求：

- UI、业务逻辑、数据库访问、网络访问分离。
- 使用 dependency injection。
- 计算引擎为独立、可单元测试的纯 Swift 模块。
- 使用 async/await 进行网络请求。
- 所有关键修改具有持久化能力。
- 设计数据库迁移机制。
- 不在客户端代码中硬编码 API Key。
- 所有 AI 输出必须经过结构化验证。
- 不使用模拟数据冒充真实在线搜索结果。

### 2.3 Local-first

以下功能必须支持完全离线运行：

- 毛线库存
- 本地 Pattern 阅读
- 项目管理
- Row Counter
- Swatch 管理
- 尺寸计算
- 基础 Pattern Adaptation
- 洗护规则
- 针具管理

联网功能包括：

- 在线毛线产品搜索
- 在线 Pattern 元数据搜索
- AI 图样解析
- AI 翻译
- 云端同步

网络不可用时不得影响已有项目的正常使用。

---

## 3. UI / UX Design System

### 3.1 视觉风格

设计风格参考现代日系手工杂志、精品毛线品牌网站和 Apple 原生应用。

关键词：

- Editorial
- Minimal
- Warm
- Tactile
- Modern
- Sophisticated
- Calm
- Organized

避免：

- 过度可爱的卡通风格
- 大量粉色
- 高饱和度颜色
- 过多渐变
- 传统企业管理软件风格
- 每个区域都使用厚重卡片
- 过度装饰影响实际操作

### 3.2 配色

Light Mode 建议色板：

- Background: #F6F5F1
- Surface: #FFFFFF
- Primary Text: #292D29
- Secondary Text: #787D76
- Primary Accent: #82947C
- Secondary Accent: #A8B5BD
- Border: #E4E5DF

Dark Mode 使用独立适配的低饱和色板。

所有颜色通过 Design Tokens 管理，不直接散落在各个 View 中。

### 3.3 设计规范

- 大面积留白
- 适度圆角
- 清晰的文字层级
- 毛线和成品照片作为主要视觉内容
- SF Symbols
- 系统 Dynamic Type
- 支持 VoiceOver
- 重要操作支持 Haptic Feedback
- 支持 Light / Dark / System Appearance
- 支持 Metric / Imperial 单位
- 支持 English / Simplified Chinese 本地化架构
- 高频操作尽量减少点击次数
- Row Counter 等编织中使用的功能应支持单手操作

### 3.4 Navigation

底部 Tab Bar：

1. Studio
2. Stash
3. Patterns
4. Projects
5. Tools

Swatches、Measurements、Needles 和 Finished Objects 可从相关页面及 Studio 进入。

---

## 4. Studio Dashboard

首页应展示：

### Active Projects

- 当前进行中的项目
- 项目封面
- 当前 section
- 当前行数
- 编织进度
- 上次操作时间
- Resume 按钮

点击 Resume 直接恢复到上次使用的 Pattern 页面及 Row Counter 状态。

### Overview

- 毛线库存数量
- 毛线总重量和长度
- 收藏图样数量
- 进行中项目数量
- 已完成作品数量

### Quick Tools

- Row Counter
- Ruler
- Gauge Calculator
- Yarn Calculator
- Increase / Decrease Calculator
- Needle Converter

### Recent Activity

- 最近添加的毛线
- 最近编辑的图样
- 最近编织的项目
- 最近完成的作品

### Quick Add

提供统一的添加入口：

- Add Yarn
- Import Pattern
- New Project
- Add Swatch
- Add Needle

---

## 5. Yarn Stash Management

### 5.1 数据模型

必须区分商业毛线产品与用户实际拥有的库存。

#### YarnBrand

- id
- name
- website
- logoURL
- country
- createdAt
- updatedAt

#### YarnProduct

- id
- brandID
- productName
- description
- yarnWeightCategory
- fiberComposition
- skeinWeightGrams
- skeinLengthMeters
- recommendedNeedleMinMM
- recommendedNeedleMaxMM
- recommendedHookMinMM
- recommendedHookMaxMM
- gaugeStitchesMin
- gaugeStitchesMax
- gaugeRowsMin
- gaugeRowsMax
- isSuperwash
- construction
- ply
- discontinued
- productImage
- productURL
- careProfileID
- externalIdentifiers
- createdAt
- updatedAt

fiberComposition 应采用结构化数组：

```json
[
  {
    "fiber": "Merino Wool",
    "percentage": 70
  },
  {
    "fiber": "Silk",
    "percentage": 30
  }
]
```

未知数据使用 null，而不是 0 或 AI 猜测值。

#### YarnColorway

- id
- yarnProductID
- colorCode
- colorName
- imageURL
- localImagePath
- representativeColor
- discontinued

#### YarnLot

表示用户实际拥有的某款毛线的某个颜色及批次。

- id
- yarnProductID
- colorwayID
- customColorName
- dyeLot
- purchaseDate
- purchasePrice
- currency
- purchaseLocation
- storageLocation
- initialWeightGrams
- initialLengthMeters
- initialSkeinCount
- personalPhotos
- notes

#### InventoryTransaction

- id
- yarnLotID
- projectID
- transactionType
- weightDelta
- lengthDelta
- timestamp
- notes

transactionType 包括：

- purchase
- consume
- return
- frog
- gift
- discard
- adjustment

库存预留单独使用 YarnReservation 实体管理，不应与实际消耗混淆。

库存必须通过 Transaction Ledger 计算。

不得仅保存一个可被任意覆盖的 remainingWeight 字段。

### 5.2 毛线库存展示

支持：

- Grid View
- List View
- 按品牌分组
- 按颜色分组
- 按纤维分组
- 按 Yarn Weight 分组
- 按存放位置分组

筛选条件：

- Brand
- Fiber
- Yarn Weight
- Color
- Superwash
- Available Weight
- Available Length
- Reserved / Unreserved
- In Stock / Used Up

展示毛线产品图、颜色、剩余重量、剩余长度、预留量和相关项目。

### 5.3 在线毛线搜索

这是 V1 核心功能，不得仅作为后续可选功能。

用户可以通过以下方式添加毛线：

- 搜索品牌名称
- 搜索产品系列
- 输入部分产品名称
- 输入色号
- 扫描条形码
- 扫描毛线标签
- 粘贴产品网址
- 手动创建

搜索流程：

1. 查询本地已有产品。
2. 查询已配置且获得授权的外部毛线数据库。
3. 查询品牌官方网站及其他可信公开来源。
4. 提取结构化产品信息。
5. 合并重复结果。
6. 展示候选产品。
7. 用户确认具体产品。
8. 选择颜色。
9. 输入实际购买数量、重量、批次及其他个人信息。
10. 添加至库存。

### 5.4 数据来源

优先调查并在许可范围内使用：

- Ravelry API
- Manufacturer websites
- Authorized retailer websites
- Search API
- AI-assisted web extraction
- Apple Vision OCR

在实现任何外部集成前，确认当前 API 文档、访问权限、图片许可、缓存限制和使用条款。

不得假设 Ravelry API 已经获得访问权限。

建立统一协议：

```swift
protocol YarnSearchProvider {
    func search(
        query: String
    ) async throws -> [YarnSearchResult]

    func fetchProduct(
        identifier: String
    ) async throws -> YarnProductDetails
}
```

各 provider 独立实现，方便未来更换数据源。

没有 API 凭证时，提供明确的未配置提示，并保留手动录入和本地搜索能力。

### 5.5 自动提取字段

尽可能获取：

- 品牌
- 产品名称
- 产品图片
- 官方色卡
- 色号
- 颜色名称
- 成分及比例
- 每球重量
- 每球长度
- Yarn Weight
- 推荐针号
- 推荐 Gauge
- Superwash 状态
- 官方洗护说明
- 产品来源链接

为重要字段记录：

- sourceURL
- sourceType
- retrievedAt
- confidence
- verificationStatus

来源优先级：

1. 用户确认的实物标签
2. 品牌官方网站
3. 获得授权的专业毛线数据库
4. 可信零售商
5. 其他来源

如果不同来源存在冲突，展示差异并要求用户确认。

AI 不得虚构产品名称、颜色图片、成分、规格或洗护要求。

### 5.6 图片管理

支持：

- 官方产品图
- 官方色卡
- 用户照片
- 图片缓存
- 缩略图
- 图片加载失败时的 placeholder

必须遵守图片来源的授权及缓存条款。

产品图片与具体 Colorway 图片分开。

不得把相似颜色的其他产品图片作为官方色卡使用。

### 5.7 OCR 标签识别

使用 Vision 识别：

- Brand
- Product name
- Fiber composition
- Weight
- Yardage / Meterage
- Needle size
- Color number
- Dye lot
- Care symbols
- Barcode

OCR 结果为待确认草稿。

优先使用识别出的名称搜索真实产品，再由用户核对标签。

### 5.8 库存预留与消耗

用户创建项目时可以从库存中预留毛线。

计算：

```text
Physical stock = Sum of inventory transactions
Available stock = Physical stock - Active reservations
```

要求：

- 支持整球和零散毛线。
- 支持直接录入克数。
- 支持剩余毛线称重。
- 支持多种毛线混织。
- 支持 holding double / triple。
- 支持拆线后退回库存。
- 防止重复扣除库存。
- 完成项目时确认实际用量。

---

## 6. Pattern Library

### 6.1 添加 Pattern

支持：

- PDF Import
- Files App
- Photos
- Camera Scan
- Website URL
- Ravelry URL
- Online Search
- Manual Entry

在线搜索尽可能获取：

- Pattern name
- Designer
- Cover image
- Craft type
- Garment category
- Available sizes
- Recommended yarn
- Yardage
- Needle sizes
- Gauge
- Difficulty
- Original purchase URL

不得绕过付费图样授权，不自动获取未经授权的付费 PDF。

允许用户导入自己已合法获得的 Pattern 文件。

### 6.2 Pattern 数据模型

#### Pattern

- id
- title
- designer
- craftType
- category
- coverImage
- sourceURL
- ravelryID
- difficulty
- constructionType
- description
- recommendedYarn
- recommendedNeedles
- originalGauge
- availableSizes
- techniques
- tags
- purchaseDate
- purchasePrice
- favorite
- notes

#### PatternFile

- id
- patternID
- fileType
- localFilePath
- originalFilename
- fileHash
- pageCount

#### PatternSize

- id
- patternID
- sizeName
- bodyMeasurements
- finishedMeasurements
- yarnRequirements
- stitchCounts
- rowCounts

### 6.3 Pattern Reader

使用 PDFKit 实现原生 PDF 阅读器。

必须包含：

- 页面导航
- 缩放
- 搜索文字
- 记住最后阅读页面
- Bookmark
- Highlight
- Annotation
- 手写标注
- 横向 Reading Guide
- 可调整 Reading Guide 高度
- 图解 Chart 放大
- 当前图解行定位
- 与项目 Row Counter 同屏显示
- 防止屏幕自动锁定的可选设置

支持不同项目分别保存同一个 Pattern 的阅读位置及标注。

不得覆盖原始 PDF。

### 6.4 Pattern Size Focus

对于多尺码文字：

```text
Cast on 88 (96) 104 (112) stitches.
```

用户选择尺码后，可以突出显示对应数字。

必须能够：

- 随时查看原文
- 手动修正识别结果
- 处理括号嵌套
- 处理不同尺码分组
- 区分针数、行数、尺寸、重复次数
- 在不确定时停止自动处理

不得简单按照数字出现顺序猜测尺码对应关系。

### 6.5 AI Pattern Parsing

后续实现将文字图样转换成结构化数据。

目标结构：

```text
Pattern
  Size
    Section
      Step
        Instruction
        Stitch Count
        Row Count
        Repeat
        Shaping Event
        Source Reference
```

AI 可以辅助：

- 提取尺码
- 提取 Gauge
- 提取用线量
- 识别衣服结构
- 提取编织步骤
- 识别加减针
- 识别重复花样
- 翻译图样
- 解释缩写和针法

每个解析结果必须保留原始页码及对应原文。

AI 结果必须经过校验和用户确认后才能用于自动计算。

---

## 7. Swatch Library

Swatch 是独立实体，可以关联 Yarn、Project 和 Pattern。

### 7.1 Swatch 字段

- id
- name
- yarnLotIDs
- needleID
- needleSizeMM
- hookSizeMM
- stitchPattern
- craftType
- workedFlatOrRound
- numberOfStrands
- preBlockingWidth
- preBlockingHeight
- preBlockingStitchCount
- preBlockingRowCount
- postBlockingWidth
- postBlockingHeight
- postBlockingStitchCount
- postBlockingRowCount
- dryWeightGrams
- blockingMethod
- washingMethod
- photos
- elasticity
- drape
- stitchDefinition
- softness
- personalRating
- notes
- createdAt

支持非 10 × 10 cm 样片。

用户可以输入任意实际测量宽度、长度和针行数量。

系统自动转换为每 10 cm 或每 4 inches 的 Gauge。

### 7.2 Gauge 计算

```text
Stitch gauge per cm = Measured stitches / Measured width

Row gauge per cm = Measured rows / Measured height
```

分别计算 Blocking 前后 Gauge。

记录宽度和长度变化百分比。

默认使用完成洗护处理后的 Swatch 进行最终尺寸计算，同时允许用户切换。

### 7.3 Swatch Reuse

用户可以搜索过去的样片：

- 相同毛线
- 相同针号
- 相同针法
- 相同单双股组合
- Flat / Round

新项目使用历史样片时，应明确显示所使用的样片及其测量条件。

不同针法、不同针具或不同编织方式的 Gauge 不应自动视为相同。

---

## 8. Measurement Profiles

允许创建多个身体尺寸档案。

例如：

- Myself
- Mother
- Grandmother
- Partner

支持以下尺寸：

### General

- Height
- Bust / Chest
- Waist
- Hip
- Shoulder width
- Neck circumference
- Back length

### Upper Body

- Arm length
- Upper arm circumference
- Wrist circumference
- Armhole depth
- Desired garment length

### Head

- Head circumference
- Head height
- Face opening

### Hands

- Palm circumference
- Palm length
- Thumb circumference
- Thumb length

### Feet

- Foot length
- Foot circumference
- Ankle circumference
- Calf circumference
- Heel diagonal

每个尺寸支持：

- Metric / Imperial
- 测量日期
- Notes
- Historical measurements

严格区分：

- Body measurements
- Finished garment measurements
- Ease

不得将身体胸围直接视为成品胸围。

---

## 9. Pattern Adaptation Engine

这是 App 的核心差异化功能，基础版必须在 V1 实现。

提供两种主要模式：

1. Adjust Existing Size for Actual Gauge
2. Create Custom Size

### 9.1 Gauge Adjustment

根据实际样片调整原版图样的针数及行数。

```text
Target stitch count =
Original stitch count × Actual stitch gauge / Original stitch gauge

Target row count =
Original row count × Actual row gauge / Original row gauge
```

所有 Gauge 在计算前统一单位。

需要显示：

- 原版 Gauge
- 实际 Gauge
- 原版针数
- 建议针数
- 原版行数
- 建议行数
- 不调整时的预计尺寸
- 调整后的预计尺寸
- 取整造成的尺寸误差

这些公式仅适用于对应的线性织物尺寸，不允许无条件按比例缩放整个复杂图样。

### 9.2 Existing Size Matching

根据实际 Gauge 重新估算原版各尺码的成品尺寸。

```text
Estimated finished width =
Original stitch count / Actual stitch gauge
```

如果原始针数缺失，在原版尺寸确实由对应 Gauge 决定的情况下，可使用 Gauge 比例估算，并标记为估算值。

系统比较：

- 目标胸围
- 肩宽
- 衣长
- 袖长
- 上臂围
- 袖窿深度
- 其他适用尺寸

优先寻找无需修改或仅需少量修改的原版尺码。

不得仅根据胸围认定整个尺码合适。

### 9.3 Custom Size

如果原版 Pattern 不包含用户所需尺码，允许输入自定义成品尺寸。

支持直接输入成品尺寸，或者从身体尺寸及 Ease 计算。

```text
Finished circumference =
Body circumference + Ease
```

允许 Positive Ease、Zero Ease 和 Negative Ease。

按 Garment Category 显示不同尺寸输入表单。

提供技术示意图，标注尺寸位置。

支持：

- Sweater
- Cardigan
- Vest
- Hat
- Socks
- Gloves
- Mittens
- Scarf
- Hood
- Shawl

### 9.4 尺寸转针数

```text
Raw stitch count = Target width × Stitch gauge per cm

Raw row count = Target height × Row gauge per cm
```

明确区分：

- 全部周长
- 平铺宽度
- 单独前片
- 单独后片
- 单个袖子
- 圈织
- 平织

不得混淆平铺宽度和周长。

### 9.5 Pattern Constraints

计算引擎支持：

- Stitch multiple
- Row multiple
- Selvedge stitches
- Fixed stitches
- Pattern repeat
- Ribbing repeat
- Symmetry
- Minimum stitch count
- Maximum stitch count
- Seam allowance
- Button band
- Center stitches

例如：

```text
Valid stitch count =
Fixed stitches + Repeat count × Pattern repeat
```

如果花样要求 8n + 2 针，不能简单取整到 8 的倍数。

应提供最接近的有效针数候选，并展示实际尺寸及与目标尺寸之间的差异。

### 9.6 Increase / Decrease Engine

用户输入：

- Starting stitch count
- Target stitch count
- Available shaping rows
- Stitches added or removed per event
- Allowed shaping rows
- RS-only / WS-only restrictions
- Symmetry requirements
- Pattern repeat constraints

计算：

- 加减针次数
- 每次加减针数量
- 加减针分布
- 具体行号
- 每次操作后的总针数
- 最终针数
- 剩余平织行数

如果不能等间距分布，应尽可能均匀安排，并明确展示具体行号。

如果无合法方案，应报告约束冲突，不得强行生成错误结果。

### 9.7 Construction Types

逐步支持不同衣服结构：

- Simple rectangular garment
- Drop shoulder
- Raglan
- Circular yoke
- Set-in sleeve
- Top-down
- Bottom-up
- Seamed construction
- Seamless construction
- Toe-up socks
- Cuff-down socks

复杂结构需要独立的计算逻辑。

Raglan、Circular Yoke、Set-in Sleeve、Short Rows 等不得使用通用比例缩放冒充完整尺码适配。

第一版优先实现基础几何计算和可控的局部塑形。

复杂结构在后续阶段逐个实现、验证。

### 9.8 Pattern Versioning

不得修改或覆盖原版 Pattern。

#### PatternVersion

- id
- originalPatternID
- versionName
- sourceSizeID
- measurementProfileID
- targetMeasurements
- swatchIDs
- adaptationParameters
- modifiedSections
- calculationResults
- warnings
- createdAt
- revisionNumber
- verificationStatus

支持：

- Original Pattern
- Custom Version 01
- Custom Version 02
- Compare Versions
- Undo Modification
- Export Custom Instructions

每项修改显示：

- Original instruction
- Modified instruction
- Calculation rationale
- Source reference
- Applied constraints
- Estimated finished measurement
- Validation status

用户确认后才可将修改版本关联到 Project。

### 9.9 中途修改

支持在项目进行过程中：

- 修改剩余衣长
- 修改袖长
- 更新实际 Gauge
- 重新规划后续加减针
- 修改成品尺寸

已完成行数和针数必须锁定为历史记录。

新版本只能修改未来步骤，除非用户明确选择拆线回退。

---

## 10. Yarn Estimation

### 10.1 基础用量转换

```text
Meters per gram = Skein length / Skein weight

Required grams = Required meters / Meters per gram
```

支持：

- Grams
- Ounces
- Meters
- Yards
- Skeins

### 10.2 Swatch-based Estimation

根据实际样片重量估计成品用线量。

```text
Weight per unit area =
Dry swatch weight / Swatch area

Estimated yarn weight =
Weight per unit area × Estimated garment area
```

支持添加自定义安全余量。

复杂织物应根据不同区域分别估算，例如：

- Stockinette
- Ribbing
- Cable
- Lace
- Colorwork

不能假设所有针法的单位面积重量一致。

结果应明确标记为 Estimate。

### 10.3 Multiple Strands

支持：

- Holding double
- Holding triple
- Different yarns held together
- Colorwork
- Separate accent yarn

分别计算每款毛线的需求及实际消耗。

例如两种不同毛线同时贯穿整个织物时，每款毛线都需要覆盖对应的编织路径长度，而不是将总长度平均除以股数。

### 10.4 Inventory Availability

根据预计用线量及当前可用库存展示：

- Required
- Available
- Reserved
- Shortage
- Additional skeins needed

支持直接生成 Shopping List。

---

## 11. Project Management

### 11.1 Project 模型

- id
- name
- patternID
- patternVersionID
- craftType
- category
- selectedSize
- measurementProfileID
- yarnAssignments
- needleAssignments
- swatchIDs
- status
- coverPhoto
- startDate
- completionDate
- lastWorkedAt
- progress
- notes
- tags

### 11.2 Project Status

- Planned
- Swatching
- In Progress
- On Hold
- Blocking
- Finished
- Frogged
- Archived

### 11.3 Project Sections

支持自定义编织阶段。

Sweater 示例：

- Neckband
- Yoke
- Body
- Hem
- Left Sleeve
- Right Sleeve
- Finishing
- Blocking

Sock 示例：

- Cuff
- Leg
- Heel Flap
- Heel Turn
- Gusset
- Foot
- Toe

用户可以：

- 添加阶段
- 删除阶段
- 重新排序
- 标记完成
- 设置预计针数和行数
- 关联独立 Row Counter
- 记录阶段照片
- 添加阶段备注

### 11.4 Progress Tracking

支持：

- 手动进度
- Section-based progress
- Row-based progress
- Step-based progress

进度计算方式应明确展示。

如果不同阶段没有合理权重，不得将完成一半阶段直接宣称为完成一半工作量。

### 11.5 Project Session

记录每次编织活动：

- Start time
- End time
- Duration
- Starting row
- Ending row
- Section
- Notes

提供：

- Start Timer
- Pause
- Resume
- Stop
- Manual time adjustment

### 11.6 Knitting Workspace

编织工作台是项目进行中最重要的页面。

同一页面应可以访问：

- 当前 Pattern 页面
- 当前修改版说明
- 当前 Section
- Row Counter
- Repeat Counter
- Shaping Reminders
- Timer
- Quick Notes

支持 iPad 分屏布局。

iPhone 上采用紧凑且适合单手操作的布局。

---

## 12. Row Counter

必须支持独立计数器和项目关联计数器。

### 12.1 基础功能

- Increment
- Decrement
- Reset
- Undo
- Redo
- Manual set value
- Persistent state
- Haptic feedback

### 12.2 高级功能

- Multiple counters
- Total rows
- Section rows
- Repeat counter
- Right side / Wrong side
- Shaping counter
- Linked counters
- Repeat completion reminders
- Increase / Decrease reminders
- Custom events

示例：

```text
Total rows completed: 26
Current row to work: 27
Pattern repeat: 8 rows
Completed repeats: 3
Current repeat row: 3
Next decrease: Row 30
```

明确区分已完成行数和当前待织行数，避免 off-by-one errors。

计数器修改应写入 CounterEvent 历史。

撤销时同步恢复相关联的计数器状态。

### 12.3 编织操作体验

- 大尺寸 Next Row 按钮
- 防误触
- 可选震动及声音反馈
- 可选保持屏幕开启
- 后台及 App 重启后恢复
- 不依赖网络
- 后续支持 Apple Watch
- 后续支持 Widget / Live Activity
- 后续评估语音计数

---

## 13. Knitting Tools

所有工具既可以独立使用，也可以从 Project 中调用。

### 13.1 Screen Ruler

- cm / mm / inches
- 横向及纵向刻度
- 用户校准功能
- 保存设备校准参数
- 支持标准银行卡等已知尺寸作为参考物

不得假设逻辑屏幕像素等于实际物理尺寸。

显示未校准状态。

### 13.2 Gauge Ruler

- 测量样片
- 输入任意测量区域
- 计算标准 Gauge
- 保存至 Swatch Library

### 13.3 Gauge Calculator

- Gauge conversion
- Stitches to width
- Width to stitches
- Rows to length
- Length to rows
- Original vs actual gauge
- Pattern repeat adjustment

### 13.4 Needle Converter

支持：

- Metric mm
- US
- UK
- Crochet hook size

使用经过核实的针号对照表。

对于不同品牌或标准存在差异的尺寸，显示实际毫米数及说明。

### 13.5 Yarn Calculator

- Weight to length
- Length to weight
- Skein calculation
- Multiple strands
- Yarn substitution
- Swatch-based estimation

### 13.6 Increase / Decrease Calculator

- 均匀分配加针
- 均匀分配减针
- 按行分配塑形
- 对称分配
- 花样倍数限制

输出具体操作计划。

### 13.7 Color Palette Builder

从毛线库存、官方色卡或自定义颜色创建配色方案。

支持：

- Drag and drop
- Reorder
- Main color
- Contrast color
- Accent color
- Stripe preview
- Save palette
- Link to project

屏幕颜色仅作为配色参考，不保证与实物颜色完全一致。

### 13.8 Stripe Planner

- 输入颜色
- 输入每种颜色行数
- 设置循环
- 预览条纹
- 估算各颜色用量

### 13.9 Colorwork Chart Editor

后续实现：

- 网格画布
- 自定义针数和行数
- 颜色填充
- 橡皮擦
- Undo / Redo
- Mirror
- Repeat
- 导入图片
- Export Chart

考虑实际 Stitch Gauge 和 Row Gauge，使预览可以反映针目非正方形的比例。

### 13.10 Stitch & Abbreviation Library

- Knitting terminology
- Crochet terminology
- US / UK crochet terminology
- Common abbreviations
- Technique descriptions
- 中文及英文对照

例如：

- K
- P
- K2tog
- SSK
- M1L
- M1R
- YO
- German Short Rows
- SC
- DC

内容应来自可靠资料或经核实的原创说明，不得直接复制受版权保护的完整教程。

---

## 14. Needle & Hook Inventory

管理已有针具。

字段：

- Brand
- Type
- Size in mm
- Length
- Cable length
- Material
- Quantity
- Interchangeable system
- Storage location
- Currently used by projects
- Notes

针具类型：

- Circular needle
- Interchangeable needle
- Straight needle
- Double-pointed needle
- Crochet hook
- Tunisian crochet hook

创建项目时显示所需针具是否已拥有，以及是否被其他项目占用。

---

## 15. Finished Objects

完成项目后生成成品档案。

保存：

- Name
- Cover photo
- Pattern
- Pattern version
- Recipient
- Completion date
- Final measurements
- Yarn used
- Actual yarn consumption
- Fiber composition
- Needle sizes
- Actual gauge
- Total knitting time
- Material cost
- Personal rating
- Modifications
- Lessons learned
- Care instructions

成品档案应保存关键数据快照。

即使原始 YarnProduct 后续更新、删除或更换洗护说明，也不能无提示地改变历史成品记录。

项目完成不应自动重复扣除已经记录的毛线消耗。

---

## 16. Garment Care System

洗护系统是核心功能。

### 16.1 CareProfile

使用结构化字段：

- washMethod
- maxWashTemperature
- machineWashAllowed
- handWashAllowed
- machineCycle
- bleachAllowed
- tumbleDryAllowed
- dryingMethod
- ironAllowed
- maxIronTemperature
- steamAllowed
- dryCleanAllowed
- agitationRestrictions
- detergentRecommendations
- blockingRecommendations
- sourceURL
- verificationStatus
- notes

必须区分：

- Manufacturer verified
- User label verified
- User confirmed
- General fiber guidance
- Unknown

### 16.2 Care Rules Engine

当项目使用多种毛线时，根据每种毛线的已验证洗护规则计算兼容的成品洗护要求。

原则：

- 采用所有材料共同允许的洗涤方法。
- 使用最低的已知允许温度上限。
- 如果任何材料明确禁止烘干，则成品禁止烘干。
- 如果任何材料明确禁止漂白，则成品禁止漂白。
- 考虑纽扣、装饰物及衬里。
- 未知字段不得被自动视为允许。
- 如果要求不兼容，则显示冲突并要求用户确认。
- 不使用 AI 猜测替代官方洗护要求。

示例：

```text
Yarn A: Machine washable, maximum 30°C
Yarn B: Hand wash only, maximum 20°C
Yarn C: Dry flat, no tumble drying

Combined recommendation:
Hand wash, maximum 20°C, dry flat, no tumble drying
```

以上示例仅在各材料均允许该组合时成立。

AI 可以提供额外的一般护理建议，但必须与官方规则分开显示。

### 16.3 Care Symbols

显示标准洗护符号及文字说明：

- Washing
- Bleaching
- Drying
- Ironing
- Professional cleaning

根据经过核实的符号标准及许可要求实现。

### 16.4 Wash Log

用户可以记录每次洗护：

- Date
- Wash method
- Temperature
- Detergent
- Drying method
- Blocking method
- Before measurements
- After measurements
- Shrinkage
- Stretching
- Pilling
- Felting
- Texture changes
- Photos
- Notes

自动关联所使用的 YarnProduct。

未来使用相同毛线创建项目时，展示过去的相关经验。

### 16.5 Care Card Export

生成可分享的洗护卡：

- 成品名称
- 图片
- 毛线成分
- 洗护符号
- 洗护步骤
- 特别注意事项
- Handmade information

支持：

- PDF
- PNG
- Share Sheet
- Print

适合在赠送手工作品时附带。

---

## 17. Data Relationships

核心关系：

```text
YarnBrand
  -> YarnProduct
      -> YarnColorway
          -> YarnLot
              -> InventoryTransaction
              -> YarnReservation

Pattern
  -> PatternFile
  -> PatternSize
  -> PatternVersion

MeasurementProfile
  -> PatternVersion

Swatch
  -> YarnLot
  -> Needle
  -> Project
  -> PatternVersion

Project
  -> Pattern
  -> PatternVersion
  -> ProjectYarn
  -> ProjectSection
  -> Counter
  -> ProjectSession
  -> FinishedObject

FinishedObject
  -> CareProfileSnapshot
  -> WashLog
```

一个 Pattern 可以关联多个 Project。

一个 Project 可以使用多个 YarnLot。

一个 YarnLot 可以被多个 Project 使用。

一个项目可以拥有多个 Swatch 和多个 Counter。

同一款毛线可以关联不同颜色、批次及使用经验。

删除实体时必须正确处理关联关系，避免孤立记录和历史数据丢失。

---

## 18. AI Integration

AI 为增强功能，而不是核心业务逻辑的唯一实现方式。

适用场景：

- 毛线信息搜索
- 标签结构化提取
- 图样结构化解析
- 图样翻译
- 针法解释
- 图样修改建议
- 复杂文字说明解析

建立独立 AIService protocol。

AI 服务提供商可替换。

API 密钥保存在安全后端，或在明确的个人开发模式中使用 Keychain 管理用户自己的凭证。

禁止将服务端密钥嵌入发行版 App。

所有计算必须由确定性 Swift Calculation Engine 完成。

AI 负责理解文字，Calculation Engine 负责数学及约束验证。

要求：

- Structured JSON output
- Schema validation
- Error handling
- Retry
- Cancellation
- Source references
- User confirmation
- Cost awareness

对于私有 Pattern 文件，在上传给第三方 AI 服务前，应明确告知用户并获得确认。

---

## 19. Settings & Data Management

Settings 包含：

- Appearance
- Language
- Measurement units
- Currency
- Haptic feedback
- Keep screen awake
- Search providers
- AI configuration
- Storage usage
- iCloud sync
- Backup
- Import
- Export
- Privacy

支持：

- JSON backup
- CSV export
- PDF export
- 用户数据备份及恢复
- 批量删除
- 导出照片及关联文件
- 数据库版本迁移

完整备份必须包含实体关系、库存 Ledger、用户文件和必要的图片，而不是只有 CSV 表格。

---

## 20. Development Roadmap

### Phase 0 — Foundation

- 创建可运行的 Xcode 项目
- 设置 SwiftUI Navigation
- 设置 Design System
- 创建核心 SwiftData Schema
- 建立 Services
- 建立测试环境
- 建立 README
- 建立示例数据模式

### Phase 1 — Functional MVP

必须完整实现：

- Studio Dashboard
- Yarn Stash CRUD
- Online Yarn Search provider architecture
- 至少一个真实可用且获得许可的在线搜索方案；如凭证不可用则明确标记阻塞
- Yarn Product / Colorway / Lot 管理
- 图片管理
- Inventory Ledger
- Pattern Import
- Basic PDF Reader
- Project Management
- Project Sections
- Row Counter
- Swatch Library
- Measurement Profiles
- Basic Gauge Adjustment
- Custom Size Calculator
- Pattern Repeat Constraints
- Yarn Calculator
- Basic Increase / Decrease Calculator
- Basic Screen Ruler
- Finished Objects
- Structured Care Profiles
- Care Rules Engine
- Local persistence
- Backup and restore

Phase 1 应该是一个可以真实日常使用的 App，而不是仅展示 UI 的 prototype。

### Phase 2 — Knitting Workspace

- Advanced PDF annotations
- Reading Guide
- Multiple linked counters
- Shaping reminders
- Project Timer
- Needle Inventory
- Pattern Versioning
- Existing Size Matching
- Advanced shaping calculations
- Swatch-based yarn estimation
- Wash Log
- Care Card Export

### Phase 3 — Intelligence

- OCR 标签识别
- Barcode search
- Advanced online yarn extraction
- Online pattern search
- AI Pattern Parsing
- Pattern Size Focus
- AI Translation
- Structured instructions
- Advanced garment adaptation
- Construction-specific calculation engines

### Phase 4 — Apple Ecosystem

- CloudKit synchronization
- iPad optimized layout
- WidgetKit
- Live Activity
- Apple Watch Row Counter
- Shortcuts / App Intents

### Phase 5 — Advanced Studio

- Color Palette Builder
- Stripe Planner
- Colorwork Chart Editor
- Smart stash recommendations
- Yarn substitution recommendations
- Stash-to-pattern matching
- Advanced garment design
- Project statistics

---

## 21. Testing Requirements

必须对以下逻辑编写单元测试：

### Inventory

- 购买增加库存
- 消耗减少库存
- 拆线退回
- 库存预留
- 释放预留
- 多项目共享毛线
- 多股毛线消耗
- 防止重复扣减
- 防止非法负库存

### Gauge & Sizing

测试示例：

```text
Original gauge: 20 stitches / 10 cm
Actual gauge: 23 stitches / 10 cm
Original stitch count: 180

Raw adjusted count: 207
Nearest multiple of 4: 208
Estimated finished circumference: 90.43 cm
```

其他测试：

- Metric / Imperial conversion
- 任意样片尺寸
- Zero and negative input
- Pattern repeat with fixed stitches
- Flat versus circular knitting
- Positive / Negative Ease
- Rounding error
- Blocking before and after

### Shaping

- 均匀加针
- 均匀减针
- 不可整除的行数
- RS-only shaping
- 对称性
- 最终针数验证
- 不可满足的约束

### Row Counter

- Increment
- Decrement
- Repeat boundary
- Undo
- Reset
- App restart
- Linked counter synchronization
- Shaping event off-by-one errors

### Care Engine

- Compatible care requirements
- Conflicting requirements
- Missing data
- Different wash temperature limits
- Machine wash restrictions
- Tumble dry restrictions
- Historical care snapshots

### Persistence

- App relaunch
- Database migration
- Backup / restore
- File references
- Referential integrity
- Historical snapshot preservation

---

## 22. Acceptance Criteria

第一版完成后，必须能够执行以下真实用户场景：

### Scenario A — Add Yarn

搜索一个真实商业毛线产品，查看来源及规格，选择颜色，输入购买重量，成功添加库存。

如果没有外部搜索凭证，能够明确提示并通过手动录入完成相同流程。

### Scenario B — Import Pattern

从 Files 导入 PDF，保存图样资料，关闭 App 后再次打开，文件及阅读位置仍存在。

### Scenario C — Custom Size

输入实际 Swatch Gauge、目标尺寸和花样倍数，获得正确针数、行数及预计实际成品尺寸。

保存计算结果并关联项目。

### Scenario D — Track Project

创建项目，选择图样和毛线，预留库存，添加编织阶段，使用 Row Counter 并关闭 App。

再次打开时，项目阶段及计数器恢复。

### Scenario E — Finish Project

记录实际用线量，更新库存，完成项目并生成成品档案。

根据实际使用的毛线生成有来源的洗护要求。

### Scenario F — Mixed Yarn Care

使用具有不同洗护要求的两种毛线，系统能够合并兼容规则，并在信息缺失或冲突时显示警告。

### Scenario G — Data Recovery

导出完整备份，在新的本地数据环境中恢复后，实体关系、项目进度和库存计算结果保持一致。

---

## 23. Instructions for Codex

请以 Senior iOS Engineer、Product Engineer 和 UX Designer 的角色执行本项目。

首先：

1. 检查当前 repository 和开发环境。
2. 确认 Xcode、Swift、iOS SDK 和模拟器可用情况。
3. 检查可用的 iOS 开发工具及插件。
4. 将本需求保存为 `docs/PRODUCT_SPEC.md`。
5. 创建 `docs/ARCHITECTURE.md`。
6. 创建 `docs/DATA_MODEL.md`。
7. 创建 `docs/DESIGN_SYSTEM.md`。
8. 创建 `docs/DEVELOPMENT_PLAN.md`。
9. 创建 `AGENTS.md`，记录架构、代码规范和开发约束。
10. 建立开发任务清单及当前完成状态。

随后直接开始 Phase 0 和 Phase 1 的实现。

不要只返回开发计划或代码示例。

必须实际创建、修改并维护 repository 中的代码。

开发原则：

- 每完成一个模块就编译并运行相关测试。
- 在支持的环境中使用 iPhone Simulator 检查实际界面。
- 检查页面截图及布局问题。
- 修复编译错误后再继续。
- 不要使用大量没有功能的 placeholder 页面。
- 不要将 mock data 误认为真实数据。
- 示例数据应明确标记，并允许关闭。
- 优先实现完整的端到端工作流。
- 不要为了表面上的开发速度牺牲数据正确性。
- 对重要架构决定记录原因。
- 对外部 API 和权限阻塞明确记录。
- 除非存在真正无法继续的阻塞，不要反复要求用户决定普通实现细节。
- 保留未来扩展能力，但避免过度工程化。

如果某项功能需要外部 API Key、Ravelry 授权、Apple Developer Account 或 CloudKit entitlement：

- 继续完成不依赖该权限的功能。
- 建立真实接口及配置流程。
- 在 README 中说明配置方式。
- 明确区分已实现、未配置和未实现状态。
- 不得伪造成功结果。

最终交付：

- 可编译的原生 iOS App
- 完整源代码
- SwiftData 数据模型
- 可复用的计算引擎
- 实际可操作的核心功能
- 自动化测试
- README
- 安装及运行说明
- 外部 API 配置说明
- 已知限制
- 后续开发任务清单

整个项目的优先级为：

**Data correctness → Functional completeness → Knitting workflow usability → Visual refinement → Advanced intelligence.**

现在开始检查环境、建立项目结构，并实现 Phase 0 和 Phase 1。
