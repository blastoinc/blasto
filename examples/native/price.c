#include "blasto.h"
#include <inttypes.h>
#include <stdio.h>

int main(void) {
    BlastoResult result = blasto_v1_u32_u8_to_u32_price(BLASTO_ABI_VERSION, 500, 20);
    if (result.status != BLASTO_OK) {
        fprintf(stderr, "Price failed with status %" PRId64 "\n", result.status);
        return 1;
    }
    printf("%" PRId64 "\n", result.value);
    return 0;
}
