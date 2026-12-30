import dev.blasto.price.Price;
import java.util.function.LongBinaryOperator;

public final class PriceCheck {
    private static void expect(LongBinaryOperator price, long cents, long percent,
                               Class<? extends RuntimeException> problem) {
        try {
            price.applyAsLong(cents, percent);
            throw new AssertionError("Expected " + problem.getName());
        } catch (RuntimeException error) {
            if (error.getClass() != problem) {
                throw error;
            }
        }
    }

    // The same inputs as examples/migration/compare.py, through the packaged JNI bridge.
    public static void check(LongBinaryOperator price) {
        for (long cents : new long[]{0, 1, 99, 100, 101, 4294967295L}) {
            for (long pct = 0; pct <= 100; pct++) {
                long expected = cents * (100 - pct) / 100;
                if (price.applyAsLong(cents, pct) != expected) {
                    throw new AssertionError("Mismatch at " + cents + " cents and " + pct + "%");
                }
            }
        }
        for (long cents : new long[]{-1, 4294967296L, Long.MIN_VALUE, Long.MAX_VALUE}) {
            expect(price, cents, 0, IllegalArgumentException.class);
        }
        for (long pct : new long[]{-1, 101, 256, Long.MIN_VALUE, Long.MAX_VALUE}) {
            expect(price, 500, pct, IllegalArgumentException.class);
        }
        if (price.applyAsLong(500, 20) != 400) {
            throw new AssertionError("Call after invalid input failed");
        }
        System.out.println("606 prices, input bounds and recovery passed.");
    }

    public static void main(String[] args) {
        if (args.length == 0) {
            check(Price::cents);
        } else {
            // A separate JVM loads the test library for statuses the valid
            // price helper cannot produce with the current ABI.
            expect(Price::cents, 1, 0, IllegalStateException.class);
            expect(Price::cents, 2, 0, IllegalArgumentException.class);
            expect(Price::cents, 3, 0, ArithmeticException.class);
            expect(Price::cents, 99, 0, IllegalStateException.class);
            System.out.println("JNI exception mapping passed.");
        }
    }
}
