import torch, numpy as np, soundfile as sf
from speechbrain.inference.classifiers import EncoderClassifier
from speechbrain.processing.features import spectral_magnitude
clf = EncoderClassifier.from_hparams(source="Jzuluaga/accent-id-commonaccent_ecapa", savedir="models/ecapa", run_opts={"device":"cpu"})
clf.eval()
fb = clf.mods.compute_features
n_fft, hop, win = 400, 160, 400
window = torch.hamming_window(win)
k = torch.arange(n_fft//2+1).float()[:, None]; n = torch.arange(n_fft).float()[None, :]
ang = 2*torch.pi*k*n/n_fft
basis = torch.cat([torch.cos(ang)*window, -torch.sin(ang)*window], 0).unsqueeze(1)  # (2F,1,N)

class Net(torch.nn.Module):
    def __init__(s):
        super().__init__(); s.register_buffer("basis", basis)
        s.fbanks = fb.compute_fbanks; s.emb = clf.mods.embedding_model; s.cls = clf.mods.classifier
    def forward(s, wav):  # (1, N) float32 16k
        x = torch.nn.functional.pad(wav.unsqueeze(1), (n_fft//2, n_fft//2))
        y = torch.nn.functional.conv1d(x, s.basis, stride=hop)  # (1, 2F, T)
        F = n_fft//2+1
        st = torch.stack([y[:, :F], y[:, F:]], -1).transpose(1, 2)  # (1,T,F,2)
        mag = spectral_magnitude(st)
        feats = s.fbanks(mag)
        feats = feats - feats.mean(dim=1, keepdim=True)
        e = s.emb(feats)
        out = s.cls(e)
        return e.reshape(1, -1), out.reshape(1, -1)

net = Net().eval()
x, sr = sf.read("models/samples/data/indian_1.wav", dtype="float32")
w = torch.tensor(x).unsqueeze(0)
with torch.no_grad():
    e1, o1 = net(w)
    feats = fb(w); feats = clf.mods.mean_var_norm(feats, torch.ones(1))
    e2 = clf.mods.embedding_model(feats); o2 = clf.mods.classifier(e2)
print("emb diff", float((e1 - e2.reshape(1,-1)).abs().max()), "out diff", float((o1 - o2.reshape(1,-1)).abs().max()))
torch.onnx.export(net, (w,), "accent.onnx", input_names=["wav"], output_names=["emb", "out"],
                  dynamic_axes={"wav": {1: "n"}}, opset_version=17, dynamo=False)
import onnxruntime as ort
s = ort.InferenceSession("accent.onnx")
x2, _ = sf.read("models/samples/data/us_1.wav", dtype="float32")
eo, oo = s.run(None, {"wav": x2[None, :]})
with torch.no_grad(): e3, o3 = net(torch.tensor(x2)[None])
print("onnx vs torch", float(np.abs(eo - e3.numpy()).max()), float(np.abs(oo - o3.numpy()).max()))
import os; print("size MB", os.path.getsize("accent.onnx")/1e6)
