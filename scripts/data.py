from pathlib import Path
from urllib.request import urlretrieve
import subprocess, sys, tempfile, shutil
def run(script, path):
    subprocess.run([sys.executable, "scripts/"+script+".py", str(path)],check=True)
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)
    krx=root/"kind.xls"
    parquet=root/"finance.parquet"
    urlretrieve("https://kind.krx.co.kr/corpgeneral/corpList.do?method=download&searchType=13",krx)
    run("krx",krx)
    urlretrieve("https://huggingface.co/datasets/Snowfall0601/dartlab-data/resolve/c0a8757a527dbad6f6efa547b29827b1fc88029e/dart/scan/finance.parquet",parquet)
    urlretrieve("https://www.apache.org/licenses/LICENSE-2.0.txt","public/Apache-2.0.txt")
    Path("public/data-source.txt").write_text("KRX KIND · DartLab Snowfall0601/dartlab-data c0a8757a527dbad6f6efa547b29827b1fc88029e · Modified KRW annual extracts · Apache-2.0",encoding="utf-8")
    run("annual",parquet)
