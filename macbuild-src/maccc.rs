use std::{env,process::{Command,exit}};
fn main(){
 let mut args=env::args().skip(1);
 let arch=args.next().unwrap();
 let mut cmd=Command::new("zig");
 cmd.args(["cc","-target",&format!("{arch}-macos.12.0"),"-O2"]);
 for a in args {if !(a.starts_with("--target=")||a.starts_with("-mmacosx-version-min=")||a.starts_with("-O")){cmd.arg(a);}}
 exit(cmd.status().unwrap().code().unwrap_or(1))
}
