import onnxruntime as ort, numpy as np, soundfile as sf, glob, sys, time
model = sys.argv[1]; outp = sys.argv[2]
s = ort.InferenceSession(model)
recs = []; t0=time.time()
for f in sorted(glob.glob("wav/*.wav")):
    grp, sid = f[4:-4].split("_", 1)
    x, sr = sf.read(f, dtype="float32")
    idx = np.where(np.abs(x) > 0.02*np.abs(x).max())[0]; x = x[idx[0]:idx[-1]]
    L = 5*sr; starts = list(range(0, max(1, len(x)-L), int(2.5*sr)))[:8]
    for st in starts:
        seg = x[st:st+L]
        seg = seg / (np.abs(seg).max() + 1e-6) * 0.5
        e, o = s.run(None, {"wav": seg[None]})
        recs.append(dict(group=grp, sid=sid, emb=e[0], out=o[0]))
np.save(outp, recs, allow_pickle=True); print(len(recs), "crops", round((time.time()-t0)/len(recs),3), "s/crop")
