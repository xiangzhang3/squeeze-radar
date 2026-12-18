"""Write Apple's PNG-based icon container without an Xcode asset catalog."""
from pathlib import Path
from struct import pack
import sys

def block(kind, data):
    return kind.encode("ascii") + pack(">I", len(data)+8) + data

chunks = []
for size, code, retina in ((16,"icp4","ic11"),(32,"icp5","ic12"),(128,"ic07","ic13"),
                           (256,"ic08","ic14"),(512,"ic09","ic10")):
    for scale, name in (("",code),("@2x",retina)):
        data = Path(f"build/Radar.iconset/icon_{size}x{size}{scale}.png").read_bytes()
        chunks.append(block(name,data))
Path(sys.argv[1]).write_bytes(block("icns",b"".join(chunks)))
