# KotoDict iOS updates

Keep app changes on the ios branch. Leave the hosted website unchanged unless explicitly requested.

For each app update, increment the marketing version and build number in ios/build.py, update ios/RELEASE.md, rebuild KotoDict.ipa using ios/README.md, and run the repository and sync tests. Commit the updated IPA alongside the source and push to ios. The Publish iOS build workflow creates a new GitHub release using the version embedded in the IPA. Check the workflow result and verify the published asset before reporting completion. Never reuse an existing release version.
