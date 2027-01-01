using System;
using System.IO;
using System.Runtime.InteropServices;

namespace Blasto;

/// Call the versioned price helper in the app's native folder.
public static class Price
{
    private const string Library = "blasto_price";

    private static string LibraryFile()
    {
        if (OperatingSystem.IsWindows()) return "blasto.dll";
        if (OperatingSystem.IsMacOS()) return "libblasto.dylib";
        if (OperatingSystem.IsLinux()) return "libblasto.so";
        throw new PlatformNotSupportedException("Build the price kit on Windows, macOS or Linux.");
    }

    private static bool IsLocal(FileSystemInfo entry) =>
        entry.Exists && !entry.Attributes.HasFlag(FileAttributes.ReparsePoint) && entry.LinkTarget == null;

    [StructLayout(LayoutKind.Sequential)]
    private readonly struct Result
    {
        public readonly long Status;
        public readonly long Value;
    }

    [DllImport(Library, EntryPoint = "blasto_v1_u32_u8_to_u32_price",
        ExactSpelling = true, CallingConvention = CallingConvention.Cdecl)]
    private static extern Result Calculate(uint version, long original, long discount);

    static Price()
    {
        // The resolver belongs to this binding's assembly. A missing kit must
        // never fall back to searching the working directory or system path.
        NativeLibrary.SetDllImportResolver(typeof(Price).Assembly, (name, _, _) =>
        {
            if (name != Library) return IntPtr.Zero;
            var kit = new DirectoryInfo(Path.Combine(AppContext.BaseDirectory, "native"));
            var file = new FileInfo(Path.Combine(kit.FullName, LibraryFile()));
            if (!IsLocal(kit) || !IsLocal(file))
                throw new DllNotFoundException("Expected a regular library in the app's native folder.");
            return NativeLibrary.Load(file.FullName);
        });
    }

    /// Return whole cents after discount. A successful zero is a valid price.
    public static long Cents(long original, long discount)
    {
        // Keep both signed values wide. Blasto checks bounds before narrowing.
        Result reply = Calculate(1, original, discount);
        return reply.Status switch
        {
            0 when reply.Value >= 0 && reply.Value <= original => reply.Value,
            1 => throw new InvalidOperationException("Incompatible price ABI."),
            2 => throw new ArgumentException("Expected cents in 0..4294967295 and discount in 0..100."),
            3 => throw new ArithmeticException("Price calculation failed."),
            _ => throw new InvalidOperationException("Unexpected price reply.")
        };
    }
}
