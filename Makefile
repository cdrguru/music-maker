.PHONY: start test verify verify-local gift
start: ; ./MusicMaker.command
test: ; node --test tests/unit/*.test.mjs
# Everything: unit tests, then the real app in a browser. Needs LM Studio and speech. Pictures land in tests/browser/out/.
verify: test ; node tests/browser/run.mjs
# The same without the local model and speech.
verify-local: test ; node tests/browser/run.mjs --local
# Calliope as one HTML file that opens with a double-click: gift/Calliope.html. A name for the sign can wait in .env, or be given to gift/build.mjs.
gift: ; node gift/build.mjs --local .env
