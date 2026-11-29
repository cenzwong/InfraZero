# Local Unkernel investigation harness

Exploratory local-only harness for TASK-055; it is not a production integration. No third-party assets are committed. In a terminal with network access, from the repository root:

```sh
mkdir -p /private/tmp/infrazero-unkernel-spike
mise exec -- pnpm --dir /private/tmp/infrazero-unkernel-spike add --ignore-scripts --save-exact unkernel@0.2.0-261128-df6d726
curl -fsSL -o /private/tmp/infrazero-unkernel-spike/alpine.erofs https://github.com/pithings/unkernel/releases/download/v0.2.0-261128-df6d726/alpine.erofs
shasum -a 256 /private/tmp/infrazero-unkernel-spike/alpine.erofs
cp tests/spikes/unkernel/{index.html,worker.html,alpine.html,range-server.py} /private/tmp/infrazero-unkernel-spike/
python3 /private/tmp/infrazero-unkernel-spike/range-server.py
```

Expected Alpine SHA-256: `9d6c94d4bede21d514c1648d82a148b9033445de5e9cf2016ac1ba272b8ce961`. Open `http://127.0.0.1:18770/`, `/worker.html`, and `/alpine.html` in a browser, sequentially. The server intentionally binds loopback and implements Range only for this image. Stop it after testing. It does not simulate GitHub Pages; timing and browser cache affect results. For the negative Range test, separately serve the same directory with `python3 -m http.server 8769 --bind 127.0.0.1 --directory /private/tmp/infrazero-unkernel-spike` and open `/alpine.html` there. Check the task card for exact limitations and results.
