package dev.blasto.validation;

import dev.blasto.price.Price;
import org.junit.Test;

public final class PriceBridgeTest {
    @Test
    public void pricesBoundsAndRecovery() {
        PriceCheck.check(Price::cents);
    }
}
