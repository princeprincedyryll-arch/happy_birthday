# Birthday Surprise

Open `index.html` in a browser (double-click works, no server needed).

## Where things go
- `images/background.jpg`  – the moon-and-clouds background
- `images/clouds.png`      – the clouds cut out of that background (they drift over it). If you change the background, regenerate or delete this and the two `.sky-clouds` images in index.html
- The cake is drawn in code (inline SVG in `index.html`) so its clouds can move
- `images/letter-reference.webp` – your letter reference (not loaded; the paper, ribbon and wax seal are drawn in code)

## Edit the birthday message
Open `js/message.js` and change the text inside the backticks of `birthdayMessage`.
Blank line = new paragraph. Single line break = line break. Long messages scroll.

## Tweaks
- `js/animation.js` top: `CONFIG` (auto-open the envelope, replay button) and `TIMING` (speed of each step)
- `css/style.css` top: colours, letter size, fonts
- Title text: `index.html`, the `<h1 class="title">`

## Music
Drop an mp3 into `audio/` named `song.mp3` (or change `CONFIG.music` in `js/animation.js`). It fades in when the envelope is tapped; a small mute button appears. Volume, fade time and looping are in the same CONFIG block.
