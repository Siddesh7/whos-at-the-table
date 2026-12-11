import pandas as pd, pyarrow.parquet as pq, numpy as np, soundfile as sf, torch, torchaudio, os, gc
from huggingface_hub import HfFileSystem
fs = HfFileSystem()
sel = pd.read_csv("selected.csv")
for f, g in sel.groupby("file"):
    todo = {int(r): grp for r, grp, sid in zip(g.row, g.group, g.speakerid) if not os.path.exists(f"wav/{grp}_{sid}.wav")}
    if not todo: continue
    pf = pq.ParquetFile(fs.open(f, block_size=16*1024*1024))
    i = 0
    for b in pf.iter_batches(batch_size=4, columns=["audio", "speakerid"]):
        for rec in b.to_pylist():
            if i in todo:
                a = rec["audio"]
                x = torch.tensor(np.asarray(a["array"], dtype=np.float32)).unsqueeze(0)
                if a["sampling_rate"] != 16000:
                    x = torchaudio.functional.resample(x, a["sampling_rate"], 16000)
                sf.write(f"wav/{todo[i]}_{rec['speakerid']}.wav", x[0].numpy(), 16000)
            i += 1
        del b; gc.collect()
        if i > max(todo): break
    print(f.split("/")[-1], len(os.listdir("wav")), flush=True)
