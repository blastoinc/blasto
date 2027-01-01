// Standalone measurement harness. The generated module keeps forbid(unsafe_code).
use std::alloc::{GlobalAlloc, Layout, System};
use std::sync::atomic::{AtomicU64, Ordering::Relaxed};

#[path = "input.rs"]
mod program;

static CALLS: AtomicU64 = AtomicU64::new(0);
static RESIZES: AtomicU64 = AtomicU64::new(0);
static FREES: AtomicU64 = AtomicU64::new(0);
static RELEASED: AtomicU64 = AtomicU64::new(0);
static BLOCKS: AtomicU64 = AtomicU64::new(0);
static PEAK_BLOCKS: AtomicU64 = AtomicU64::new(0);
static REQUESTED: AtomicU64 = AtomicU64::new(0);
static LIVE: AtomicU64 = AtomicU64::new(0);
static PEAK: AtomicU64 = AtomicU64::new(0);

struct Counter;

#[global_allocator]
static ALLOCATOR: Counter = Counter;

// No allocating operations, locks, formatting or panics inside allocator hooks.
fn allocate(size: usize) {
    CALLS.fetch_add(1, Relaxed);
    let blocks = BLOCKS.fetch_add(1, Relaxed).wrapping_add(1);
    PEAK_BLOCKS.fetch_max(blocks, Relaxed);
    account(size, 0);
}

fn account(new: usize, old: usize) {
    let size = new as u64;
    REQUESTED.fetch_add(size, Relaxed);
    let delta = size.wrapping_sub(old as u64);
    let current = LIVE.fetch_add(delta, Relaxed).wrapping_add(delta);
    PEAK.fetch_max(current, Relaxed);
}

// SAFETY: every operation forwards the exact pointer, layout and requested
// size to System. The counters never touch memory owned by the caller.
unsafe impl GlobalAlloc for Counter {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        let ptr = unsafe { System.alloc(layout) };
        if !ptr.is_null() {
            allocate(layout.size());
        }
        ptr
    }

    unsafe fn alloc_zeroed(&self, layout: Layout) -> *mut u8 {
        let ptr = unsafe { System.alloc_zeroed(layout) };
        if !ptr.is_null() {
            allocate(layout.size());
        }
        ptr
    }

    unsafe fn realloc(&self, ptr: *mut u8, old: Layout, size: usize) -> *mut u8 {
        let next = unsafe { System.realloc(ptr, old, size) };
        if !next.is_null() {
            RESIZES.fetch_add(1, Relaxed);
            // Replace the old size even for an in-place resize. It is still one block.
            RELEASED.fetch_add(old.size() as u64, Relaxed);
            account(size, old.size());
        }
        next
    }

    unsafe fn dealloc(&self, ptr: *mut u8, layout: Layout) {
        FREES.fetch_add(1, Relaxed);
        BLOCKS.fetch_sub(1, Relaxed);
        RELEASED.fetch_add(layout.size() as u64, Relaxed);
        LIVE.fetch_sub(layout.size() as u64, Relaxed);
        unsafe { System.dealloc(ptr, layout) };
    }
}

fn main() {
    let initial = LIVE.load(Relaxed);
    let initial_blocks = BLOCKS.load(Relaxed);
    PEAK.store(initial, Relaxed);
    PEAK_BLOCKS.store(initial_blocks, Relaxed);
    FREES.store(0, Relaxed);
    RELEASED.store(0, Relaxed);
    CALLS.store(0, Relaxed);
    RESIZES.store(0, Relaxed);
    REQUESTED.store(0, Relaxed);
    program::measure_main();
    let calls = CALLS.load(Relaxed);
    let resizes = RESIZES.load(Relaxed);
    let frees = FREES.load(Relaxed);
    let released = RELEASED.load(Relaxed);
    let peak_blocks = PEAK_BLOCKS.load(Relaxed);
    let final_blocks = BLOCKS.load(Relaxed);
    let bytes = REQUESTED.load(Relaxed);
    let peak = PEAK.load(Relaxed);
    let final_bytes = LIVE.load(Relaxed);
    eprintln!(
        "{{\"allocations\":{calls},\"reallocations\":{resizes},\"requested_bytes\":{bytes},\
         \"initial_bytes\":{initial},\"peak_bytes\":{peak},\"final_bytes\":{final_bytes},\
         \"deallocations\":{frees},\"released_bytes\":{released},\
         \"initial_blocks\":{initial_blocks},\"peak_blocks\":{peak_blocks},\
         \"final_blocks\":{final_blocks}}}"
    );
}
