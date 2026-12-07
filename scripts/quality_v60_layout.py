"""Read-only layout adapter using the merged 5.0 PDF geometry module."""
import json,sys
from pathlib import Path
from quality_v50_layout import analyse
if __name__=='__main__':
    if len(sys.argv)!=2:raise SystemExit('expected PDF path')
    p=Path(sys.argv[1])
    if p.stat().st_size>14*1024*1024:raise SystemExit('PDF too large')
    print(json.dumps(analyse(p.read_bytes()),ensure_ascii=False))
