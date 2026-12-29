"""Package the Rust/Tauri Universal 2 build. Requires verified rcodesign executable."""
from pathlib import Path
import argparse, time, shutil, subprocess, plistlib, zipfile, json, struct, hashlib, os, sys
from hashlib import sha256
base=Path(__file__).resolve().parent
app=base.parent/'app'
qa=base.parent/'qa'
sign=next((base/'rcodesign').rglob('rcodesign.exe'))
project=app/'src-tauri'
conf=json.loads((project/'tauri.conf.json').read_text(encoding='utf-8'))
architectures=('x86_64','aarch64')
def verify_sig(binary,offset,length,info,resources):
    sig=binary[offset:offset+length]
    magic,size,count=struct.unpack_from('>3I',sig)
    assert magic==0xfade0cc0 and size<=length
    for i in range(count):
        slot,at=struct.unpack_from('>II',sig,12+8*i)
        if slot!=0: continue
        magic,size,version,flags,hash_offset,identifier,special,pages,limit,hlen,htype,_,exp=struct.unpack_from('>9I4B',sig,at)
        cd=sig[at:at+size]
        assert magic==0xfade0c02 and flags&2 and hlen==32 and htype==2 and limit==offset
        label=cd[identifier:].split(b'\0')[0].decode()
        assert label==conf['identifier'], label
        for idx,data in [(1,info),(3,resources)]:
            assert special>=idx and cd[hash_offset-idx*hlen:hash_offset-(idx-1)*hlen]==sha256(data).digest(), idx
        step=2**exp
        assert (limit+step-1)//step==pages
        for p in range(pages):
            digest=sha256(binary[p*step:min((p+1)*step,limit)]).digest()
            assert cd[hash_offset+p*hlen:hash_offset+(p+1)*hlen]==digest,p
        return dict(signature='ad hoc',identifier=label,pages=pages,pageBytes=step,hash='SHA-256',sealed='Info.plist, CodeResources, executable')
    raise AssertionError('missing code directory')
def verify_fat(binary,info,resources):
    magic,count=struct.unpack_from('>II',binary)
    assert magic==0xcafebabe and count==2
    result={}
    for idx in range(count):
        cpu,subtype,at,size,align=struct.unpack_from('>5I',binary,8+20*idx)
        assert at%(2**align)==0
        arch={0x0100000c:'aarch64',0x01000007:'x86_64'}[cpu]
        assert arch not in result
        buf=binary[at:at+size]
        hdr=struct.unpack_from('<8I',buf)
        assert hdr[0]==0xfeedfacf and hdr[1]==cpu and hdr[3]==2
        off=32
        frameworks=[]
        record=dict(bytes=size,sha256=sha256(buf).hexdigest())
        for _ in range(hdr[4]):
            cmd,sz=struct.unpack_from('<II',buf,off)
            assert sz>=8
            if cmd==0xc:
                start=struct.unpack_from('<I',buf,off+8)[0]
                lib=buf[off+start:off+sz].split(b'\0')[0].decode()
                assert lib.startswith(('/usr/lib/','/System/Library/Frameworks/')),lib
                frameworks.append(lib)
            if cmd==0x1d:
                offset,length=struct.unpack_from('<II',buf,off+8)
                record.update(verify_sig(buf,offset,length,info,resources))
            if cmd==0x32:
                platform,minver,sdk=struct.unpack_from('<III',buf,off+8)
                assert platform==1 and minver==0x000c0000
                record['minimumSystemVersion']='12.0'
            off+=sz
        assert 'signature' in record and 'minimumSystemVersion' in record
        for framework in ['AppKit','WebKit','Foundation','CoreGraphics','CoreFoundation','Security','libobjc.A.dylib','libSystem.B.dylib']:
            assert any(x.endswith('/'+framework) for x in frameworks),framework
        record['systemLinks']=frameworks
        result[arch]=record
    return result

def build(release):
    name=conf['productName']
    version=conf['version']
    archive_name=f'Research-OS-{version}-macOS-Universal.zip'
    path=base/f"assembly-{time.time_ns()}"/(name+'.app')
    contents=path/'Contents'
    resources=contents/'Resources'
    exe=contents/'MacOS'/'research-os'
    resources.mkdir(parents=True)
    exe.parent.mkdir()
    shutil.copyfile(project/'icons/icon.icns',resources/'icon.icns')
    props=dict(CFBundleDevelopmentRegion='zh_CN',CFBundleDisplayName=name,CFBundleExecutable=exe.name,CFBundleIconFile='icon.icns',CFBundleIdentifier=conf['identifier'],CFBundleInfoDictionaryVersion='6.0',CFBundleName=name,CFBundlePackageType='APPL',CFBundleShortVersionString=version,CFBundleVersion=version,LSApplicationCategoryType='public.app-category.productivity',LSMinimumSystemVersion=conf['bundle']['macOS']['minimumSystemVersion'],NSHighResolutionCapable=True,NSPrincipalClass='NSApplication',NSDocumentsFolderUsageDescription='在你选择的位置保存科研工作区、记录和导出文件。',NSDownloadsFolderUsageDescription='仅在选择文件或导出时访问下载目录。',NSDesktopFolderUsageDescription='在指定的桌面位置导入、保存或恢复工作区。')
    (contents/'Info.plist').write_bytes(plistlib.dumps(props))
    executables=[project/f'target/{a}-apple-darwin/release/research-os' for a in architectures]
    embedded=[]
    if release:
        dist=[x for x in (app/'dist').rglob('*') if x.is_file()]
        assert any(x.suffix=='.js' and x.stat().st_size>50000 for x in dist)
        assert min(x.stat().st_mtime for x in executables)>=max(x.stat().st_mtime for x in dist)
        embedded=[x.name for x in dist if x.suffix in {'.js','.css','.mjs'}]
        assert embedded
        for executable in executables:
            content=executable.read_bytes()
            for asset in embedded:
                assert asset.encode() in content, (executable,asset)
    subprocess.run([sign,'macho-universal-create','--output',exe,*executables],check=True)
    subprocess.run([sign,'sign',path],check=True)
    info=(contents/'Info.plist').read_bytes()
    seals=(contents/'_CodeSignature/CodeResources').read_bytes()
    manifest=plistlib.loads(seals)
    for entry,checks in manifest['files2'].items():
        assert '\\' not in entry,entry
        if 'hash2' in checks:
            assert checks['hash2']==sha256((contents/entry).read_bytes()).digest()
    assert 'Resources/icon.icns' in manifest['files2']
    binary=exe.read_bytes()
    report=dict(product=name,version=version,verification='Static checks on Windows only. Mac launch, Gatekeeper and Apple notarization unverified.',embeddedAssetNames=embedded,architectures=verify_fat(binary,info,seals))
    forbidden=[Path.home().name.encode(),b'UI-Reference.mp4',b'kuma-hd.png',b'maltese-hd.png',b'Preview.html',b'tests/Acceptance.md']
    report['pathCheck']=not any(x in binary for x in forbidden)
    if release: assert report['pathCheck']
    zipfile_path=base/('candidate.zip' if not release else archive_name)
    with zipfile.ZipFile(zipfile_path,'w') as z:
        for f in sorted(path.rglob('*')):
            if not f.is_file(): continue
            entry=zipfile.ZipInfo.from_file(f,f.relative_to(path.parent).as_posix())
            entry.create_system=3
            entry.external_attr=(0o100755 if f==exe else 0o100644)<<16
            entry.compress_type=zipfile.ZIP_DEFLATED
            z.writestr(entry,f.read_bytes())
        for license_name in ('Rust-COPYRIGHT-library.html','THIRD-PARTY-NOTICES.txt'):
            license_file=base.parent/'licenses'/license_name
            if license_file.is_file():
                entry=zipfile.ZipInfo.from_file(license_file,'Licenses/'+license_name)
                entry.create_system=3
                entry.external_attr=0o100644<<16
                entry.compress_type=zipfile.ZIP_DEFLATED
                z.writestr(entry,license_file.read_bytes())
    with zipfile.ZipFile(zipfile_path) as z:
        assert z.testzip() is None
        assert z.getinfo(name+'.app/Contents/MacOS/'+exe.name).external_attr>>16==0o100755
        assert z.read(name+'.app/Contents/MacOS/'+exe.name)==binary
        report['archiveFiles']=z.namelist()
    report.update(dict(size=zipfile_path.stat().st_size,sha256=sha256(zipfile_path.read_bytes()).hexdigest()))
    if release:
        delivery=Path(os.environ.get('RESEARCH_OS_OUTPUTS',base.parent/'outputs'))
        delivery.mkdir(exist_ok=True,parents=True)
        shutil.copyfile(zipfile_path,delivery/archive_name)
    (qa/('macos-verified.json' if release else 'macos-candidate.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps(report,indent=2))
if __name__=='__main__': build('--release' in sys.argv)

