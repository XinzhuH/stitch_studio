# Stitch Studio Web

网页版是独立的移动优先工作室。支持本地毛线库存及流水、预留与消耗、PDF 图样、项目阶段和行计数、样片、Gauge 与尺码、用线换算、完工洗护快照与 JSON 备份。示例工作区和个人数据单独保存。

## 运行

在仓库根目录执行：

    python3 -m http.server 3000 --directory Web

用浏览器打开 http://localhost:3000/。部署时将此目录作为 HTTPS 静态站点。首次联网加载后，Service Worker 可缓存应用。iOS Safari 支持通过分享菜单添加到主屏幕。

业务测试使用 Node.js 自带测试运行器：

    node --test Web/domain.test.js

## 数据与边界

IndexedDB 保存当前浏览器及站点下的资料，PDF 与照片都包含在网页版备份。换浏览器、换设备或换站点时先导出再导入。网页版与 SwiftData 的备份格式独立，暂未加入账号、云同步、线上授权毛线搜索。PDF 显示取决于浏览器；页码可手动保存，部分移动浏览器适合用单独标签页阅读。首次加载需联网。
