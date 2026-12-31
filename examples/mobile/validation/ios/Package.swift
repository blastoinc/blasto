// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "PriceValidation",
    platforms: [.iOS(.v15)],
    products: [.library(name: "PriceValidation", targets: ["PriceValidation"])],
    targets: [
        .binaryTarget(name: "BlastoPrice", path: "BlastoPrice.xcframework"),
        .target(name: "PriceValidation", dependencies: ["BlastoPrice"]),
        .testTarget(name: "PriceValidationTests", dependencies: ["PriceValidation", "BlastoPrice"]),
    ]
)
