#!/usr/bin/env bash
# Is this image ours? It must carry the signature of our own workflow, run by GitHub on "main".
# There is no key to keep: the signature names the workflow, and a public log holds it.
#   verify ghcr.io/aurora-viewer/aurora-hub@sha256:...
set -euo pipefail

image=${1:?usage: verify <image>@<digest>}
if [[ ! $image =~ @sha256:[0-9a-f]{64}$ ]]; then
	echo "Not an exact image: $image" >&2
	exit 1
fi

cosign verify \
	--certificate-oidc-issuer https://token.actions.githubusercontent.com \
	--certificate-identity https://github.com/Aurora-Viewer/Aurora-Hub/.github/workflows/publish.yml@refs/heads/main \
	--output text \
	"$image" >/dev/null
echo "Built and signed by our workflow: $image"
