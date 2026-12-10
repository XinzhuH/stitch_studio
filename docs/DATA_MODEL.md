# Data model

| 实体 | 数据与关系 |
| --- | --- |
| Brand / YarnProduct | 品牌和产品分开。纤维及比例为数组，规格和来源可缺省。 |
| Colorway / YarnLot | 颜色属于产品。批次关联产品与颜色，保存批号、位置及本地照片。 |
| StockEntry / Reservation | 流水关联批次及可选项目。活动预留按项目和批次保存。 |
| PatternRecord | 图样元数据、来源、原 PDF 和资料库阅读位置。 |
| Project / ProjectSection | 关联图样、样片、档案和多个批次。阶段保存进度与行历史。 |
| Swatch / Reading | 记录测量范围、定型前后针行及库存关联。 |
| MeasurementProfile / Measurement | 保存有日期的身体测量历史。 |
| SizingResult | 关联单个项目，明确宽度基准，保存取整后的计数和实际尺寸。 |
| FinishedObject / UsedMaterial | 保留项目和材料快照，包括净用量、成分、护理及来源。 |

实体用 UUID 关联。SwiftData LibraryState 保存版本化的清单，LibraryAsset 保存二进制媒体。备份包含两者。允许删除独立批次，有历史或活跃关联的批次受保护。库存实物余额由流水合计，扣除预留后得到可用库存。项目消费不会使用其他项目的预留。完成时，消费、释放预留和快照一起提交。
