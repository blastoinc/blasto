// Test library only. Never package this file or its output with the app.
#include "blasto.h"

BlastoResult blasto_v1_u32_u8_to_u32_price(uint32_t version, int64_t status, int64_t unused) {
    (void)unused;
    // The sentinel must never reach the caller on error.
    if (version != BLASTO_ABI_VERSION) {
        return (BlastoResult){BLASTO_OK, 123};
    }
    return (BlastoResult){status, 123};
}
