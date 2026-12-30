// Add blasto.h to the target's bridging header and link the matching library.
enum PriceError: Error, Equatable {
    case incompatibleVersion
    case outOfRange
    case calculationFailed
    case unknownStatus(Int64)
}

func checkedPrice(_ reply: BlastoResult) throws -> Int64 {
    switch reply.status {
    case Int64(BLASTO_OK): return reply.value
    case Int64(BLASTO_VERSION_ERROR): throw PriceError.incompatibleVersion
    case Int64(BLASTO_RANGE_ERROR): throw PriceError.outOfRange
    case Int64(BLASTO_CALCULATION_ERROR): throw PriceError.calculationFailed
    default: throw PriceError.unknownStatus(reply.status)
    }
}

func price(cents: Int64, discount: Int64) throws -> Int64 {
    let reply = blasto_v1_u32_u8_to_u32_price(UInt32(BLASTO_ABI_VERSION), cents, discount)
    return try checkedPrice(reply)
}
