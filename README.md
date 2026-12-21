# Emberdeep

A pixel-art fantasy tabletop RPG in the browser for one Dungeon Master and up to five players.
It uses d20 rules based on the SRD 5.1, with 12 classes, 9 races, spells, conditions, a map builder, a bestiary, an item forge, quests and music.

## Play

Open the site. No install or account is needed.

- **Dungeon Master:** choose **New campaign**. The top bar shows a room code. Use **Copy invite link** and send it to your players. Keep this tab open while you play, because your browser runs the game.
- **Players:** open the invite link, or type the room code and choose **Join table**. Then create a hero.
- **One screen:** play every role on one device. This works offline.

## How it works

- It is a static site: HTML, CSS and JavaScript with no build step.
- Multiplayer is peer to peer over WebRTC using [PeerJS](https://peerjs.com). The public PeerJS server only introduces the browsers to each other; the game traffic goes straight between them.
- The DM's browser holds the only copy of the campaign, in localStorage. **Save file** downloads a backup and **Load campaign file** restores it.
- A player is recognised by a random id and key that their browser keeps. If a player clears their browser data, the DM will need to give their hero to a new seat.

## Files

| File | Purpose |
| --- | --- |
| `index.html`, `style.css` | Page and styles |
| `data.js` | Classes, races, weapons, items, spells, monsters, props, art |
| `sprites.js` | Layered hero sprites |
| `engine.js` | Rules engine (the DM's browser runs it) |
| `app.js`, `features.js` | Interface, DM tools, chat, inventory, quests |
| `music.js` | Chiptune music and sound |
| `net.js`, `web.js` | Peer-to-peer networking, room codes, campaign files |
| `vendor/peerjs.min.js` | PeerJS 1.5.5 (MIT) |
