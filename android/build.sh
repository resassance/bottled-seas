#!/usr/bin/env bash
set -euo pipefail

project="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project"
sdk="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-$HOME/Android/Sdk}}"
tools="$sdk/build-tools/36.0.0"
platform="$sdk/platforms/android-36/android.jar"
for tool in aapt2 d8 zipalign apksigner; do
  test -x "$tools/$tool" || { echo "Android SDK Build Tools 36.0.0: $tools/$tool" >&2; exit 1; }
done
test -r "$platform" || { echo "Android SDK Platform 36: $platform" >&2; exit 1; }

build="$project/android/build"
mkdir -p "$build"
work="$(mktemp -d "$build/packaging.XXXXXX")"
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work"/{classes,dex,res/drawable-nodpi}
cp public/icons/bottle-512.png "$work/res/drawable-nodpi/bottle.png"
version="$(node -p 'require("./package.json").version')"
apk="$build/Bottled-Seas-$version-debug.apk"

npm run build -- --mode android --outDir "$build/web" --emptyOutDir
"$tools/aapt2" compile --dir "$work/res" -o "$work/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest android/AndroidManifest.xml --debug-mode \
  --version-code 1 --version-name "$version" -A "$build/web" -o "$work/unsigned.apk" "$work/resources.zip"
javac --release 8 -classpath "$platform" -d "$work/classes" android/src/io/github/resassance/bottledseas/MainActivity.java
jar --create --file "$work/classes.jar" -C "$work/classes" .
"$tools/d8" --min-api 26 --lib "$platform" --output "$work/dex" "$work/classes.jar"
(cd "$work/dex" && zip -q "$work/unsigned.apk" classes.dex)
"$tools/zipalign" -f 4 "$work/unsigned.apk" "$work/aligned.apk"

signing="$build/signing"
if [[ ! -d "$signing" ]]; then
  (
    umask 077
    mkdir "$work/signing"
    node -p 'require("node:crypto").randomBytes(24).toString("hex")' > "$work/signing/password"
    keytool -genkeypair -keystore "$work/signing/debug.keystore" -storepass:file "$work/signing/password" \
      -keypass:file "$work/signing/password" -alias androiddebugkey -dname 'CN=Android Debug,O=Android,C=US' \
      -keyalg RSA -keysize 2048 -validity 3650 -noprompt
    mv -T -- "$work/signing" "$signing"
  )
fi
"$tools/apksigner" sign --ks "$signing/debug.keystore" --ks-key-alias androiddebugkey --ks-pass "file:$signing/password" \
  --min-sdk-version 26 --v4-signing-enabled false --out "$work/signed.apk" "$work/aligned.apk"
"$tools/apksigner" verify "$work/signed.apk"
"$tools/zipalign" -c 4 "$work/signed.apk"
mv -- "$work/signed.apk" "$apk"
printf '%s\n' "$apk"
