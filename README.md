# LXModSplit

**0.2.1**  In the offline page, press **Alt + /** to find a button or field. Enter moves focus without activating it. Esc returns to your work. Keyboard focus is easier to see and the page respects reduced motion.


Plan manual mod tests in groups without moving game files or launching games.

[**Download LXModSplit.html**](https://github.com/xytlx/LXModSplit/releases/latest/download/LXModSplit.html) · [All downloads](https://github.com/xytlx/LXModSplit/releases/latest) · [Chinese guide](README.zh-CN.md)

![The LXModSplit workspace using demonstration data](docs/preview.png)

## Getting started

Save **LXModSplit.html** and open it in a recent desktop version of Edge or Chrome. The source ZIP is for developers. The interface starts in English. Switch to Simplified Chinese in the app. If local preference storage is unavailable, the switch works for the current session.

1. **Try demo** starts with eight fictional mods. Choose **Simulate round** to walk through the experiment without opening a game. Expand the history to inspect an earlier round.
2. For your own test, back up the instance, settings and saves. Work in a copy. Paste up to 512 enabled mod names or choose files to read their names. Pin required dependencies and group items that must switch together.
3. Set switches manually in your test copy. Repeat the same steps, then select an outcome and record it. A different launch failure or inconclusive observation should never count as reproducing your original problem.
4. Use **Export record** before closing. Import a version 1 JSON file to continue. The file contains names, groups, symptoms and submitted notes in plain text. Keep it private.

The tool does not run the game, change mods or discover dependencies. Results are candidates based on your observations. Changes in test conditions, interacting causes and intermittent problems can mislead. Retest on a copy. **Restore guide** explains how to return to your original setup.

## Verification and support

The latest release provides the downloadable files and SHA256SUMS.txt. Keep the old version and export important data before upgrading. Check the new copy before retiring the previous one. For bug reports, include a small synthetic example and the app version. Never post private files or credentials.

[Build and test](docs/verification.md) · [Release notes](CHANGELOG.md) · [Rights and credits](RIGHTS.md) · [MIT license](LICENSE)
