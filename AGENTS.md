# Stitch Studio

- iOS 18 原生 SwiftUI 项目，通过 StitchStudio.xcodeproj 构建。
- Core 只依赖 Foundation，业务使用统一度量单位。运行 swift test 验证计算和数据规则。
- 通过环境注入 StudioStore。相关写入必须在一次变更中提交，失败应回滚。
- SwiftData 模型变更需升级版本及迁移计划。JSON 备份独立版本化，校验后才可替换。
- PDF 保留原件，分别保存资料库与项目阅读位置。
- 库存余额来自流水，预留独立。防止重复扣减，完成时冻结材料和洗护快照。
- 未知规格保留 nil。洗护限制不得被未知字段放宽。禁止编造在线数据或硬编码外部密钥。
- 开发验收状态维护在 docs/DEVELOPMENT_PLAN.md。
