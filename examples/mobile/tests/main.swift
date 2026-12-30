// Exercise the generated C declaration through the same Swift adapter as the app.
let maximum = Int64(UInt32.max)
for amount in [0, 1, 99, 100, 101, maximum] {
    for percent in Int64(0)...100 {
        let due = try price(cents: amount, discount: percent)
        precondition(due == amount * (100 - percent) / 100)
    }
}

func expect(_ problem: PriceError, _ call: () throws -> Int64) throws {
    do {
        _ = try call()
        fatalError("Expected a price error")
    } catch let error as PriceError {
        precondition(error == problem)
    }
}

for amount in [-1, maximum + 1, Int64.min, Int64.max] {
    try expect(.outOfRange) { try price(cents: amount, discount: 0) }
}
for percent in [-1, 101, 256, Int64.min, Int64.max] {
    try expect(.outOfRange) { try price(cents: 500, discount: percent) }
}
try expect(.incompatibleVersion) {
    try checkedPrice(blasto_v1_u32_u8_to_u32_price(0, 500, 20))
}
try expect(.calculationFailed) {
    try checkedPrice(BlastoResult(status: Int64(BLASTO_CALCULATION_ERROR), value: 123))
}
try expect(.unknownStatus(99)) {
    try checkedPrice(BlastoResult(status: 99, value: 123))
}
let recovered = try price(cents: 500, discount: 20)
precondition(recovered == 400)
print("606 prices, bounds, error mapping and recovery passed.")
