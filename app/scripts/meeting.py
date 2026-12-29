"""Prepare Tencent Meeting's public, pinned desktop tools. No npm lifecycle scripts."""
from pathlib import Path
import hashlib, io, sys, tarfile, urllib.request
root = Path(__file__).resolve().parents[1]
blob = Path(sys.argv[1]).read_bytes() if len(sys.argv)>1 else urllib.request.urlopen(
    "https://registry.npmjs.org/@tencentcloud/tmeet/-/tmeet-1.1.5.tgz",timeout=90).read()
if hashlib.sha256(blob).hexdigest()!="a3ef5707424d51965877980706ea6d6780cb154eab418fb072ab94d39587a66f":
    raise ValueError("Unexpected Tencent Meeting archive")
dest = root/"src-tauri"/"target"/"meeting"
dest.mkdir(parents=True, exist_ok=True)
with tarfile.open(fileobj=io.BytesIO(blob)) as bundle:
    for name in ["Windows-x86_64.exe","macOS-Intel","macOS-AppleSilicon"]:
        binary=bundle.extractfile("package/dist/tmeet-"+name).read()
        (dest/name).write_bytes(binary)
        print(name,len(binary))
    (dest/"LICENSE").write_bytes(bundle.extractfile("package/LICENSE").read())
