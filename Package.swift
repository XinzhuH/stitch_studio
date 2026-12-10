// swift-tools-version: 6.0
import PackageDescription
let package = Package(
    name: "StudioEngine",
    platforms: [.iOS(.v18), .macOS(.v15)],
    products: [.library(name: "StudioEngine", targets: ["StudioEngine"])],
    targets: [
        .target(name: "StudioEngine", path: "Core"),
        .testTarget(name: "StudioEngineTests", dependencies: ["StudioEngine"], path: "Tests/StudioEngineTests")
    ]
)
