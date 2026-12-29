fn main() {
    println!("cargo:rustc-link-arg-bins=-Wl,-x"); // No local names in the app: smaller, and still loadable.
    println!("cargo:rustc-link-arg-bins=-Wl,-S"); // Nor the folders it was built in.
    tauri_build::build()
}
