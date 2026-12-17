#!/usr/bin/env python3
"""Encrypt questions.json into quiz.enc.json so the public site does not show the answers.
Run:  python3 build.py   (after editing questions.json), then commit and push quiz.enc.json.
The key stays on this computer in host-key.txt; the host link is written to HOST LINK.txt."""
import base64, json, os, secrets
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
here = os.path.dirname(os.path.abspath(__file__))
kp = os.path.join(here, "host-key.txt")
if os.path.exists(kp):
    key = base64.urlsafe_b64decode(open(kp).read().strip() + "=")
else:
    key = secrets.token_bytes(32)
    open(kp, "w").write(base64.urlsafe_b64encode(key).decode().rstrip("="))
data = json.dumps(json.load(open(os.path.join(here, "questions.json"), encoding="utf-8")), ensure_ascii=False).encode()
iv = secrets.token_bytes(12)
ct = AESGCM(key).encrypt(iv, data, None)
json.dump({"iv": base64.b64encode(iv).decode(), "ct": base64.b64encode(ct).decode()}, open(os.path.join(here, "quiz.enc.json"), "w"))
k = base64.urlsafe_b64encode(key).decode().rstrip("=")
site = "https://mjb302.github.io/xmas-quiz-2026/"
open(os.path.join(here, "HOST LINK.txt"), "w").write(
    "Host screen (keep this link private; it unlocks the questions):\n" + site + "host.html#k=" + k +
    "\n\nTeams join at:\n" + site + "\n\nLocal test:\nhttp://localhost:8765/host.html#k=" + k + "\n")
print("built", len(data), "bytes of questions")
