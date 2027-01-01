package dev.blasto.price;

/** The price helper in examples/native/price.blasto, callable from Kotlin or Java. */
public final class Price {
    static {
        // Windows does not search java.library.path for dependencies of
        // the bridge. Load the sibling DLL from the same kit first.
        if ("blasto.dll".equals(System.mapLibraryName("blasto"))) {
            System.loadLibrary("blasto");
        }
        System.loadLibrary("blasto_price");
    }

    private Price() {}

    /**
     * @return discounted price in cents, rounded down, including a valid zero
     * @throws IllegalArgumentException for prices outside u32 or discounts outside 0..100
     * @throws ArithmeticException if the calculation failed
     * @throws IllegalStateException for an incompatible library or unknown status
     */
    public static native long cents(long original, long discount);
}
