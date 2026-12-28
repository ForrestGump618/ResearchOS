use std::{process::{Command,exit},env};
fn main(){
    let exe=env::current_exe().unwrap();
    exit(Command::new("python").arg(exe.with_file_name("link.py")).args(env::args_os().skip(1)).status().expect("linking failed").code().unwrap_or(1))
}
