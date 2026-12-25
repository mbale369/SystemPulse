use std::process::{Command, Stdio};
/// Chemin fourni par Cargo à l'exécution : reste juste si le dépôt est déplacé.
fn cli() -> Command {
    Command::new(std::env::var_os("CARGO_BIN_EXE_systempulse").expect("lancer via cargo test"))
}
#[test]
fn help_exits_without_collecting() {
    let output = cli().arg("--help").output().expect("CLI");
    assert!(output.status.success());
    assert!(String::from_utf8_lossy(&output.stdout).contains("lecture seule"));
    assert!(output.stderr.is_empty());
}
#[test]
fn malicious_or_unbounded_arguments_are_rejected() {
    for args in [
        vec!["--count", "0"],
        vec!["--count", "65535"],
        vec!["--profile", "../../etc/passwd"],
        vec!["--execute", "rm"],
    ] {
        let output = cli().args(args).output().expect("CLI");
        assert!(!output.status.success());
        assert!(output.stdout.is_empty());
    }
}
#[test]
fn closed_output_reader_stops_cleanly() {
    let mut child = cli()
        .args(["--count", "2", "--profile", "detailed"])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .expect("CLI");
    // Le premier relevé n'est écrit qu'après 2 s : la sortie est déjà fermée.
    drop(child.stdout.take());
    let output = child.wait_with_output().expect("exit");
    assert!(output.status.success());
    assert!(output.stderr.is_empty());
}
