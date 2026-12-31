using System;
using Blasto;

static void Expect<T>(long original, long discount) where T : Exception
{
    try
    {
        Price.Cents(original, discount);
    }
    catch (T)
    {
        return;
    }
    throw new Exception($"Expected {typeof(T).Name} for {original} cents, {discount}%.");
}

if (args.Length > 0)
{
    if (args[0] == "errors")
    {
        // The same fake library used by the Java checks returns a sentinel value.
        Expect<InvalidOperationException>(1, 0);
        Expect<ArgumentException>(2, 0);
        Expect<ArithmeticException>(3, 0);
        Expect<InvalidOperationException>(99, 0);
        Console.WriteLine("C# status mapping passed.");
    }
    else if (args[0] == "missing")
    {
        Expect<DllNotFoundException>(500, 20);
    }
    else throw new ArgumentException("Unknown test.");
    return;
}

foreach (long amount in new long[] { 0, 1, 99, 100, 101, uint.MaxValue })
{
    for (long pct = 0; pct <= 100; ++pct)
    {
        long expected = amount - (amount * pct + 99) / 100;
        if (Price.Cents(amount, pct) != expected)
            throw new Exception($"Wrong result for {amount} cents at {pct}%.");
    }
}
foreach (long amount in new long[] { -1, 4294967296, long.MinValue, long.MaxValue })
    Expect<ArgumentException>(amount, 0);
foreach (long pct in new long[] { -1, 101, 256, long.MinValue, long.MaxValue })
    Expect<ArgumentException>(500, pct);
if (Price.Cents(500, 20) != 400) throw new Exception("Call after bad input failed.");
Console.WriteLine("C# passed 606 prices, bounds and recovery.");
