// Add blasto.h to the target's bridging header and link the matching library.
enum PriceError: Error {
    case calculation(Int64)
}

func price(cents: Int64, discount: Int64) throws -> Int64 {
    let reply = blasto_v1_u32_u8_to_u32_price(BLASTO_ABI_VERSION, cents, discount)
    guard reply.status == BLASTO_OK else { throw PriceError.calculation(reply.status) }
    return reply.value
}
