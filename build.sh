#!/usr/bin/env bash
# Builds and signs build/sudoku.apk. publish.sh uses it to make versions for players. On Ubuntu or Debian:
#   apt install aapt apksigner zipalign dalvik-exchange libandroid-23-java default-jdk
# Signs with $KEYSTORE (default release.keystore, password in $KEYSTORE_PASS, alias "sudoku").
# Phones accept an update only when it is signed with the same key, so keep that file safe and private.
set -euo pipefail
cd "$(dirname "$0")"
PLATFORM=${PLATFORM:-/usr/lib/android-sdk/platforms/android-23/android.jar}
KEYSTORE=${KEYSTORE:-release.keystore}
APK=${APK:-build/sudoku.apk}
: "${KEYSTORE_PASS:?set KEYSTORE_PASS}"; export KEYSTORE_PASS
[ -f "$KEYSTORE" ] || { echo "No keystore at $KEYSTORE. To make one: keytool -genkeypair -keystore $KEYSTORE -alias sudoku -keyalg RSA -keysize 2048 -validity 10000" >&2; exit 1; }
SRC=app/src/main; OUT=build
rm -rf "$OUT"; mkdir -p "$OUT/gen" "$OUT/classes"
aapt package -f -m -J "$OUT/gen" -M "$SRC/AndroidManifest.xml" -S "$SRC/res" -I "$PLATFORM"
javac -nowarn -source 8 -target 8 -bootclasspath "$PLATFORM" -d "$OUT/classes" $(find "$SRC/java" "$OUT/gen" -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output="$OUT/classes.dex" "$OUT/classes"
aapt package -f -0 arsc -M "$SRC/AndroidManifest.xml" -S "$SRC/res" -A "$SRC/assets" -I "$PLATFORM" -F "$OUT/raw.apk"
(cd "$OUT" && aapt add raw.apk classes.dex >/dev/null)
zipalign -f 4 "$OUT/raw.apk" "$OUT/aligned.apk"
apksigner sign --ks "$KEYSTORE" --ks-key-alias sudoku --ks-pass env:KEYSTORE_PASS --out "$APK" "$OUT/aligned.apk"
rm -f "$APK.idsig"
echo "Built $APK"
