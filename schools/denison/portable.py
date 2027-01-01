"""Host-side helpers for the portable Blender exports."""
from hashlib import file_digest
from pathlib import Path
import os
import shutil
import subprocess
import tempfile
import time

MODELS=Path(__file__).resolve().parent/'blender'


def snapshot(names):
    result={}
    for name in names:
        path=(MODELS/name).resolve()
        if not path.is_relative_to(MODELS):
            raise ValueError(name)
        with path.open('rb') as f:
            result[name]=file_digest(f,'sha256').hexdigest()
    return result


def blender(scene, script, folder):
    import psutil
    exe=os.getenv('BLENDER') or shutil.which('blender')
    if not exe:
        raise SystemExit('Set BLENDER to the Blender 5.3 executable or add it to PATH.')
    if psutil.virtual_memory().available<6*1024**3:
        raise SystemExit('Free at least 6 GiB of RAM before exporting.')
    start=time.monotonic()
    peak=0
    cmd=[exe,'-b','--factory-startup','--disable-autoexec',MODELS/scene,
         '--python-exit-code','1','-P',Path(script).resolve(),'--',folder]
    with subprocess.Popen(cmd) as process:
        try:
            monitor=psutil.Process(process.pid)
            while process.poll() is None:
                peak=max(peak,monitor.memory_info().rss)
                time.sleep(.2)
        except psutil.NoSuchProcess:
            pass
        if process.wait():
            raise subprocess.CalledProcessError(process.returncode,cmd)
    print(scene,round(peak/1048576),'MiB sampled peak',round(time.monotonic()-start,1),'s',flush=True)


def install(folder, output):
    output.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output) as temp:
        files=sorted(folder.iterdir(),key=lambda f:f.name=='map.json')
        for f in files:
            shutil.copyfile(f,Path(temp)/f.name)
        for f in files:
            (Path(temp)/f.name).replace(output/f.name)
    print('Exported',len(files),'files to',output)
