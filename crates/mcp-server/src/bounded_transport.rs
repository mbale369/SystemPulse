//! Bound admission across all methods and terminate a stalled output session.
use rmcp::{
    service::{RoleServer, RxJsonRpcMessage, TxJsonRpcMessage},
    transport::Transport,
};
use std::{
    io,
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
    time::Duration,
};
use tokio::{sync::Notify, time::Instant};

#[derive(Default)]
struct Failed {
    value: AtomicBool,
    changed: Notify,
}
/// At most 60 decoded messages/s, including discovery and notifications. A writer
/// stalled for 5 s closes admission instead of accumulating responses forever.
pub struct BoundedTransport<T> {
    inner: T,
    next_read: Instant,
    failed: Arc<Failed>,
}
impl<T> BoundedTransport<T> {
    pub fn new(inner: T) -> Self {
        Self {
            inner,
            next_read: Instant::now(),
            failed: Arc::default(),
        }
    }
}
impl<T: Transport<RoleServer>> Transport<RoleServer> for BoundedTransport<T> {
    type Error = io::Error;
    fn send(
        &mut self,
        item: TxJsonRpcMessage<RoleServer>,
    ) -> impl Future<Output = io::Result<()>> + Send + 'static {
        let sending = self.inner.send(item);
        let failed = self.failed.clone();
        async move {
            let result = match tokio::time::timeout(Duration::from_secs(5), sending).await {
                Ok(result) => result.map_err(io::Error::other),
                Err(_) => Err(io::Error::new(
                    io::ErrorKind::TimedOut,
                    "MCP output reader stalled",
                )),
            };
            if result.is_err() {
                failed.value.store(true, Ordering::Relaxed);
                failed.changed.notify_one();
            }
            result
        }
    }
    async fn receive(&mut self) -> Option<RxJsonRpcMessage<RoleServer>> {
        if self.failed.value.load(Ordering::Relaxed) {
            return None;
        }
        tokio::select! {
            _ = self.failed.changed.notified() => None,
            message = async {
                tokio::time::sleep_until(self.next_read).await;
                self.inner.receive().await
            } => {
                self.next_read = Instant::now() + Duration::from_micros(16_667);
                message
            }
        }
    }
    async fn close(&mut self) -> io::Result<()> {
        tokio::time::timeout(Duration::from_secs(1), self.inner.close())
            .await
            .map_err(|_| io::Error::new(io::ErrorKind::TimedOut, "MCP output close stalled"))?
            .map_err(io::Error::other)
    }
}
