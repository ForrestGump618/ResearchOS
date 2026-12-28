"""Generate text stubs for the exact symbols in rustc's dependency closure.
Use only linked public frameworks, fail closed on unknown exports."""
from collections import defaultdict
import re
def identify(symbol):
    if symbol.startswith(('_CG','_kCG')): return 'CoreGraphics'
    if symbol.startswith(('_CF','_kCF','___CF')): return 'CoreFoundation'
    if symbol.startswith(('_objc_', '_class_', '_object_', '_ivar_', '_sel_', '_OBJC_EHTYPE_', '___objc_', '_protocol_')): return 'objc'
    if symbol.startswith(('_NSImageName','_NSAboutPanelOption','_NSAppKit','_NSFilenamesPboardType')): return 'AppKit'
    if symbol in ('_NSInsetRect','_NSUserActivityTypeBrowsingWeb'): return 'Foundation'
    if symbol.startswith(('_SSL','_Sec','_kSec')): return 'Security'
    if symbol in ('_TransformProcessType',): return 'ApplicationServices'
    if symbol.startswith(('_UCKeyTranslate','_LMGetKbdType','_TIS','_kTIS')): return 'Carbon'
    if symbol.startswith(('_iconv', '_libiconv')): return 'iconv'
    if symbol.startswith(('_CV','_kCV')): return 'CoreVideo'
    raise ValueError('unexpected unresolved symbol '+symbol)
def create(base,arch,frameworks,err):
    directory=base/('stubs-'+arch)
    directory.mkdir(exist_ok=True)
    symbols=defaultdict(set)
    for framework in frameworks: symbols[framework]=set()
    for s in re.findall(r'undefined symbol: ([^\r\n]+)',err):
        f=identify(s)
        if f not in symbols and f not in ('objc','iconv'):
            raise ValueError('undeclared framework '+f)
        symbols[f].add(s)
    if 'objc' not in symbols: raise ValueError('No ObjC symbols found in build.')
    extra=[]
    for f,syms in symbols.items():
        tbd=directory/(f+'.tbd')
        install={'objc':'/usr/lib/libobjc.A.dylib','iconv':'/usr/lib/libiconv.2.dylib'}.get(f,f'/System/Library/Frameworks/{f}.framework/Versions/A/{f}')
        targets='[ arm64-macos, x86_64-macos ]'
        tbd.write_text(f"--- !tapi-tbd\ntbd-version: 4\ntargets: {targets}\ninstall-name: '{install}'\ncurrent-version: 1.0.0\ncompatibility-version: 1.0.0\n"+(f"exports:\n  - targets: {targets}\n    symbols: [ "+', '.join(sorted(syms))+" ]\n" if syms else "")+"...\n",encoding='utf-8')
        extra.extend(['-needed_library',str(tbd)])
    return extra
