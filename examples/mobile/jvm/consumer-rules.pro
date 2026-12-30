# JNI resolves the exported symbol from both names.
-keep class dev.blasto.price.Price {
    public static native long cents(long, long);
}
