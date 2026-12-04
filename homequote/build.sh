#!/bin/sh
set -eu

export NPM_CONFIG_REGISTRY='https://registry.npmjs.org/'
npm ci --registry='https://registry.npmjs.org/'
npm run build

mkdir -p dist
cp -R server dist/server
cp -R shared dist/shared
cp -R client/dist dist/public
cp run.sh package.json dist/
chmod 755 dist/run.sh
