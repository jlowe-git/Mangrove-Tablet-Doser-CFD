#!/usr/bin/env bash
# Prerequisites for a clean Ubuntu 24.04 runner. Local machines can use an existing installation.
set -eo pipefail
if [[ ! -e /opt/openfoam14/etc/bashrc ]]; then
  curl --retry 3 -fsSL https://dl.openfoam.org/gpg.key | sudo tee /usr/share/keyrings/openfoam.asc >/dev/null
  echo "deb [signed-by=/usr/share/keyrings/openfoam.asc] http://dl.openfoam.org/ubuntu noble main" | sudo tee /etc/apt/sources.list.d/openfoam.list >/dev/null
  sudo apt-get -o Acquire::Retries=3 update -qq
  sudo apt-get install --no-install-recommends -y openfoam14
fi
. /opt/openfoam14/etc/bashrc
foamRun -help
