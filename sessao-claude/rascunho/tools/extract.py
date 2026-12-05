import json, re, sys, os
src, out = sys.argv[1], sys.argv[2]
tag = "untrusted-document-3c9859661e2e"
text = None
for line in open(src, encoding="utf-8"):
    rec = json.loads(line)
    msg = rec.get("message") or {}
    for c in msg.get("content") or [] if isinstance(msg.get("content"), list) else []:
        if isinstance(c, dict) and c.get("type") == "tool_result" and isinstance(c.get("content"), list):
            t = "".join(x.get("text", "") for x in c["content"] if isinstance(x, dict))
            if "File 12 of 'files'" in t and tag in t: text = t
assert text, "not found"
i = text.index('{"notice"')
meta, _ = json.JSONDecoder().raw_decode(text[i:])
paths = [re.sub(r"</?%s>" % tag, "", f["path"]) for f in meta["files"]]
blocks = re.findall(r"File \d+ of 'files' in the summary:\n<%s>(.*?)</%s>\nThat file ended" % (tag, tag), text, re.S)
assert len(blocks) == len(paths), (len(blocks), len(paths))
for p, b, f in zip(paths, blocks, meta["files"]):
    dest = os.path.join(out, p)
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    open(dest, "w", encoding="utf-8").write(b)
    print(p, len(b.encode()), "esperado", f["size"])
