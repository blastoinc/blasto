//! Run the exact generated runtime. No thread or clock assumptions.
#![allow(dead_code)]

include!("../src/lists.rs.template");
include!("../src/futures.rs.template");

#[test]
fn the_second_child_can_finish_first_without_reordering_the_result() {
    let events = std::cell::RefCell::new(Vec::new());
    let left = async {
        events.borrow_mut().push("left start");
        blasto_yield_once().await;
        blasto_yield_once().await;
        events.borrow_mut().push("left end");
        7u32
    };
    let right = async {
        events.borrow_mut().push("right start");
        blasto_yield_once().await;
        events.borrow_mut().push("right end");
        4u32
    };
    let answer = blasto_wait(blasto_join(left, right));
    assert_eq!(&answer[..], &[7, 4]);
    assert_eq!(
        events.into_inner(),
        ["left start", "right start", "right end", "left end"]
    );
}

#[test]
fn a_failure_drops_the_unfinished_sibling() {
    let owner = std::rc::Rc::new(());
    let held = owner.clone();
    let result = std::panic::catch_unwind(|| {
        let left = async move {
            blasto_yield_once().await;
            drop(held);
            1u32
        };
        let right = async { 1u32.checked_div(0).expect("child failure") };
        blasto_wait(blasto_join(left, right))
    });
    assert!(result.is_err());
    assert_eq!(std::rc::Rc::strong_count(&owner), 1);
}

#[test]
#[should_panic(expected = "list text limit exceeded")]
fn two_individually_valid_results_still_have_a_combined_limit() {
    let part = || async { "x".repeat(524289) };
    blasto_wait(blasto_join(part(), part()));
}
