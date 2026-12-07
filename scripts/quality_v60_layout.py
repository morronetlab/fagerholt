"""Read-only geometry adapter: machine data uses an explicit file, not stdout."""
import json,sys
from pathlib import Path
from quality_v50_layout import analyse
if __name__=='__main__':
    if len(sys.argv)!=3:raise SystemExit('expected PDF and output JSON paths')
    p=Path(sys.argv[1])
    if p.stat().st_size>14*1024*1024:raise SystemExit('PDF too large')
    result=analyse(p.read_bytes())
    Path(sys.argv[2]).write_text(json.dumps(result,ensure_ascii=False),encoding='utf-8')
