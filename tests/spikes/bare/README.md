# Bare identity compatibility probe

This isolated probe pins `bare-runtime@1.36.0`, `bare-crypto@1.15.4`, `bare-encoding@1.0.3`, and a transitive `bare-type@1.3.0` override. It is research, not a runtime adapter. Run from the repository root after building the current library:

```sh
mkdir -p /private/tmp/infrazero-bare-spike
cp tests/spikes/bare/{package.json,pnpm-workspace.yaml,pnpm-lock.yaml,identity.mjs,crypto-check.mjs} /private/tmp/infrazero-bare-spike/
cp -R dist /private/tmp/infrazero-bare-spike/dist
mise exec -- pnpm --dir /private/tmp/infrazero-bare-spike install --frozen-lockfile
mise exec -- node /private/tmp/infrazero-bare-spike/identity.mjs
/private/tmp/infrazero-bare-spike/node_modules/.bin/bare /private/tmp/infrazero-bare-spike/identity.mjs
```

`identity.mjs` logs exceptions rather than setting a failing exit status; inspect its output. Both programs must use the same built artifact. The bare override was necessary because the default resolution selected `bare-type@1.6.0`, which requires Bare >=1.37.0. This probe does not implement or establish a peer-to-peer RPC transport. See TASK-027 for observed results and limitations.
