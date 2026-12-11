import pandas as pd, pyarrow.parquet as pq, numpy as np, soundfile as sf, os, gc, io
from huggingface_hub import HfFileSystem
fs = HfFileSystem()
df = pd.read_csv("wb_meta.csv")
want = {16: ("scotland", 30), 15: ("england", 15), 22: ("us", 15), 19: ("indian", 10)}
sel = []
for acc, (name, nspk) in want.items():
    d = df[(df.accent == acc) & (df.duration >= 2.5) & (df.duration <= 9)]
    for spk in sorted(d.speaker_id.unique())[:nspk]:
        s = d[d.speaker_id == spk].head(6).copy(); s["name"] = name; sel.append(s)
sel = pd.concat(sel); print(len(sel), "clips from", sel.groupby("name").speaker_id.nunique().to_dict(), sel.file.nunique(), "files")
os.makedirs("wb", exist_ok=True)
for f, g in sel.groupby("file"):
    todo = {int(r): (n, str(s), a) for r, n, s, a in zip(g.row, g.name, g.speaker_id, g.audio_id)}
    pf = pq.ParquetFile(fs.open(f, block_size=16*1024*1024)); i = 0
    for b in pf.iter_batches(batch_size=16, columns=["audio"]):
        for rec in b.to_pylist():
            if i in todo:
                n, s, a = todo[i]; au = rec["audio"]
                if au.get("bytes"):
                    x, sr = sf.read(io.BytesIO(au["bytes"]), dtype="float32")
                else:
                    x, sr = np.asarray(au["array"], dtype=np.float32), au["sampling_rate"]
                if x.ndim > 1: x = x.mean(1)
                assert sr == 16000, sr
                sf.write(f"wb/{n}__{s.replace('_','-')}__{i}.wav", x, sr)
            i += 1
        del b; gc.collect()
        if i > max(todo): break
    print(f.split("/")[-1], len(os.listdir("wb")), flush=True)
