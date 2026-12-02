//! Transport stdio uniquement : stdout appartient exclusivement au protocole MCP.
use rmcp::{ServiceExt, transport::async_rw::AsyncRwTransport};
use systempulse_mcp_server::MonitorServer;
mod bounded_transport;
fn main() {
    let runtime = match tokio::runtime::Builder::new_current_thread()
        .enable_time()
        .build()
    {
        Ok(runtime) => runtime,
        Err(_) => {
            eprintln!("SystemPulse MCP : runtime indisponible");
            std::process::exit(1);
        }
    };
    let result = runtime.block_on(run());
    // Tokio stdio can have a blocking OS read/write in progress. It must not
    // defeat our handshake/output deadlines during runtime destruction.
    runtime.shutdown_timeout(std::time::Duration::from_millis(200));
    if let Err(error) = result {
        eprintln!("SystemPulse MCP : {error}");
        std::process::exit(1);
    }
}
async fn run() -> Result<(), String> {
    let mut share_processes = false;
    for argument in std::env::args().skip(1) {
        match argument.as_str() {
            "--share-processes" => share_processes = true,
            "--help" => {
                eprintln!("systempulse-mcp [--share-processes] — MCP local stdio, lecture seule");
                return Ok(());
            }
            _ => return Err("Option inconnue ; consulter --help".into()),
        }
    }
    let (server, _guard) = MonitorServer::start(share_processes)?;
    let transport = bounded_transport::BoundedTransport::new(
        AsyncRwTransport::new(tokio::io::stdin(), tokio::io::stdout())
            .with_max_line_length(64 * 1024),
    );
    let running = tokio::time::timeout(std::time::Duration::from_secs(15), server.serve(transport))
        .await
        .map_err(|_| "Délai de connexion dépassé")?
        .map_err(|_| "Connexion MCP impossible")?;
    running
        .waiting()
        .await
        .map_err(|_| "Transport MCP interrompu")?;
    Ok(())
}
