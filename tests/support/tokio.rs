//! A stand-in for the few parts of `tokio` that a Blasto program calls. It
//! polls instead of waiting for the system, which is enough for a test.
use std::future::Future;
use std::pin::{pin, Pin};
use std::task::{Context, Poll, Waker};
use std::time::Duration;

fn turn<F: Future>(future: Pin<&mut F>) -> Option<F::Output> {
    match future.poll(&mut Context::from_waker(Waker::noop())) {
        Poll::Ready(value) => Some(value),
        Poll::Pending => {
            std::thread::sleep(Duration::from_millis(1));
            None
        }
    }
}

pub mod runtime {
    use super::*;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::Arc;

    pub struct Builder;
    pub struct Runtime;

    impl Builder {
        pub fn new_multi_thread() -> Self {
            Self
        }
        pub fn worker_threads(&mut self, _: usize) -> &mut Self {
            self
        }
        pub fn enable_all(&mut self) -> &mut Self {
            self
        }
        pub fn build(&mut self) -> std::io::Result<Runtime> {
            Ok(Runtime)
        }
    }

    impl Runtime {
        pub fn block_on<F: Future>(&self, future: F) -> F::Output {
            let mut future = pin!(future);
            loop {
                if let Some(value) = turn(future.as_mut()) {
                    return value;
                }
            }
        }
        pub fn spawn<F>(&self, future: F) -> crate::task::JoinHandle
        where
            F: Future<Output = ()> + Send + 'static,
        {
            let stopped = Arc::new(AtomicBool::new(false));
            let handle = crate::task::JoinHandle(stopped.clone());
            std::thread::spawn(move || {
                let mut future = pin!(future);
                while !stopped.load(Ordering::Relaxed) && turn(future.as_mut()).is_none() {}
            });
            handle
        }
    }
}

pub mod task {
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::Arc;

    pub struct JoinHandle(pub(crate) Arc<AtomicBool>);
    pub struct AbortHandle(Arc<AtomicBool>);

    impl JoinHandle {
        pub fn abort_handle(&self) -> AbortHandle {
            AbortHandle(self.0.clone())
        }
    }

    impl AbortHandle {
        pub fn abort(&self) {
            self.0.store(true, Ordering::Relaxed);
        }
    }
}

pub mod time {
    use super::*;
    use std::time::Instant;

    #[derive(Debug)]
    pub struct Elapsed;

    pub async fn timeout<F: Future>(limit: Duration, future: F) -> Result<F::Output, Elapsed> {
        let end = Instant::now() + limit;
        let mut future = pin!(future);
        std::future::poll_fn(move |context| match future.as_mut().poll(context) {
            Poll::Ready(value) => Poll::Ready(Ok(value)),
            Poll::Pending if Instant::now() >= end => Poll::Ready(Err(Elapsed)),
            Poll::Pending => Poll::Pending,
        })
        .await
    }
}

pub mod sync {
    use super::*;
    use std::sync::atomic::{AtomicBool, Ordering};

    #[derive(Default)]
    pub struct Notify(AtomicBool);

    impl Notify {
        pub fn notify_one(&self) {
            self.0.store(true, Ordering::Relaxed);
        }
        pub async fn notified(&self) {
            std::future::poll_fn(|_| match self.0.swap(false, Ordering::Relaxed) {
                true => Poll::Ready(()),
                false => Poll::Pending,
            })
            .await
        }
    }
}
