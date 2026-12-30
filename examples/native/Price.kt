import blasto.ffi.*
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.useContents

@OptIn(ExperimentalForeignApi::class)
fun price(cents: Long, discount: Long): Long =
    blasto_v1_u32_u8_to_u32_price(BLASTO_ABI_VERSION, cents, discount).useContents {
        check(status == BLASTO_OK.toLong()) { "Price failed with status $status" }
        value
    }
