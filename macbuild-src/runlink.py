import os, subprocess,sys,pathlib
def run(base,arch,args):
    ll=next((pathlib.Path.home()/'.rustup/toolchains').glob('*/lib/rustlib/x86_64-pc-windows-msvc/bin/gcc-ld/ld64.lld.exe'))
    options=['-platform_version','macos','12.0.0','14.0.0','-L'+str(base/'ziglang/lib/libc/darwin'),'-adhoc_codesign','-dead_strip','-x','-S','--error-limit=0']
    frameworks=[]
    iterator=iter(args)
    for raw in iterator:
        if raw=='-framework':
            frameworks.append(next(iterator))
        elif raw in ('-lobjc','-liconv','-lc','-lm','-Wl,-dead_strip','-nodefaultlibs') or raw.startswith('-mmacosx-version-min='): continue
        else: options.append(raw)
    rsp=base/(arch+'.rsp')
    rsp.write_text('\n'.join('"'+x.replace('\\','/')+'"' for x in options),encoding='utf8')
    p=subprocess.run([str(ll),'@'+str(rsp)],capture_output=True)
    (base/(arch+'-imports.log')).write_bytes(p.stderr)
    if p.returncode and b'undefined symbol: ' in p.stderr:
        from stubs import create
        options.extend(create(base,arch,frameworks,p.stderr.decode('utf-8','replace')))
        rsp.write_text('\n'.join('"'+x.replace('\\','/')+'"' for x in options),encoding='utf8')
        p=subprocess.run([str(ll),'@'+str(rsp)],capture_output=True)
    (base/(arch+'.log')).write_bytes(p.stderr)
    sys.stderr.buffer.write(p.stderr[:1200])
    return p.returncode
if __name__=='__main__':
    arch=sys.argv[1]
    base=pathlib.Path(__file__).absolute().parent
    sys.exit(run(base,arch,(base/(arch+'.txt')).read_text(encoding='utf8').splitlines()))

