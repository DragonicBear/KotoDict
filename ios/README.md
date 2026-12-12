# KotoDict for LiveContainer

Build from the repository root on Debian with Python, Pillow, ziglang 0.13.0, fonts-noto-cjk and lld-19.

```sh
LD64=ld64.lld-19 python ios/build.py
```

The unsigned arm64 IPA targets iOS 15+. Import it into LiveContainer. It starts with bundled data, reads saved copies from the guest Library, and checks the GitHub main branch on startup, reconnect, foreground after a minute, and every 15 minutes while active. Each changed file is validated and saved atomically. Tap the update button to reload or open the app again. Removing the guest data also removes saved updates.

Run node --test tests/*.cjs from the repository root. For a browser smoke test, extract the IPA, change into Payload/KotoDict.app and run the absolute path to ios/test_sync.py with Python, Playwright and Chromium installed. It simulates the native storage bridge and GitHub responses. Verify native behavior separately on an iOS device.
