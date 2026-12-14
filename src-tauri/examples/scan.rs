fn main() {
    match harbor_lib::debug_scan() {
        Ok(n) => println!("scan ok: {n} projects"),
        Err(e) => println!("scan error: {e}"),
    }
}
