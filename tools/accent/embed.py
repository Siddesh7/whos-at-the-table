import glob, numpy as np, torch, soundfile as sf
from speechbrain.inference.classifiers import EncoderClassifier
torch.set_num_threads(4)
clf = EncoderClassifier.from_hparams(source="Jzuluaga/accent-id-commonaccent_ecapa", savedir="models/ecapa", run_opts={"device":"cpu"})
recs = []
for f in sorted(glob.glob("wav/*.wav")):
    grp, sid = f[4:-4].split("_")
    x, sr = sf.read(f, dtype="float32")
    # trim leading/trailing silence roughly
    e = np.abs(x) > 0.02 * np.abs(x).max()
    idx = np.where(e)[0]; x = x[idx[0]:idx[-1]] if len(idx) else x
    L = 5 * sr
    starts = [0, len(x)//3, 2*len(x)//3 - L//2] if len(x) > 2*L else [0]
    for s in starts:
        seg = torch.tensor(x[max(0,s):max(0,s)+L]).unsqueeze(0)
        with torch.no_grad():
            emb = clf.encode_batch(seg)
            out = clf.mods.classifier(emb)
        recs.append(dict(group=grp, sid=sid, emb=emb[0,0].numpy(), out=out[0,0].numpy() if out.dim()==3 else out[0].numpy()))
np.save("feats.npy", recs, allow_pickle=True)
print(len(recs), recs[0]["out"].shape, recs[0]["emb"].shape)
