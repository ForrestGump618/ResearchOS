import sys,os,subprocess, pathlib, shutil, shlex
P=pathlib.Path
base=P(__file__).absolute().parent
args=sys.argv[1:]
if args[0].startswith('@'):
    response=P(args[0][1:]).read_bytes()
    txt=response.decode('utf-16' if response.startswith(b'\xff\xfe') else 'utf-8')
    (base/'args.txt').write_text(txt,encoding='utf8')
    args=shlex.split(txt)
arch='aarch64' if 'aarch64-apple' in str(args) else 'x86_64'
for i,a in enumerate(args):
    if a.endswith('.o') and P(a).is_file():
        temp=base/(arch+str(i)+'.o')
        shutil.copyfile(a,temp)
        args[i]=str(temp)
(base/(arch+'.txt')).write_text('\n'.join(args),encoding='utf8')
from runlink import run
sys.exit(run(base,arch,args))
