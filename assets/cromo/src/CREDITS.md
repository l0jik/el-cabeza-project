# Cromo's recordings

The sources of Cromo's recorded piece sounds (the steel pieces on the
tungsten monolith; user: "Piece sounds need to be redone. I don't know if we
need to like search in an outside sound database, but the sounds we
currently have just sound too artificial. ... They sound too, I don't know,
8-bit"). All five came straight from freesound.org, each its uploader's HQ
MP3 preview, fetched from the recording's own page, its licence checked
there. Nothing is synthesized: `tools/cromo_sounds.mjs` only cuts, fades,
high-passes the rumble under each and sets its level. The game credits them
on the About card (themes/cromo.js `soundCredits`).

| File | Sound | By | Licence | Via | Used for |
| --- | --- | --- | --- | --- | --- |
| dumbbell-drops-j1987-829195.mp3 | [dumbell](https://freesound.org/people/j1987/sounds/829195/) (an iron dumbbell dropped) | j1987 | CC0 1.0 | freesound.org preview (HQ MP3) | the five clunks (hits 0-4): the body of every landing, a capture |
| small-metal-hammer-taps-kyles-450874.mp3 | [tap hammer small piece of metal gentle hits.wav](https://freesound.org/people/kyles/sounds/450874/) | kyles | CC0 1.0 | freesound.org preview (HQ MP3) | the five ticks (hits 5-9): a piece picked up and put back, the steel meeting steel in a landing, the fragments after a capture |
| heavy-metal-impacts-nox-sound-569555.mp3 | [Foley_Impact_Metal_Long_Mono.wav](https://freesound.org/people/Nox_Sound/sounds/569555/) (heavy metal struck, a contact microphone) | Nox_Sound | CC0 1.0 | freesound.org preview (HQ MP3) | the heavy steel (hits 10-12): under a big piece's landing; the big one (hit 13): a capture |
| metal-scrape-deerlord-534851.mp3 | [MetalScrape_6.wav](https://freesound.org/people/deerlord/sounds/534851/) (a long, even metal scrape) | deerlord | CC0 1.0 | freesound.org preview (HQ MP3) | the glide (slides 0-4 s, from 15 s in, made a seamless loop): a light piece sliding |
| metal-rail-scrape-pol-385939.mp3 | [S023_Metal_Rail_Scrape_Mono.wav](https://freesound.org/people/P%C3%B3l/sounds/385939/) | Pól | CC0 1.0 | freesound.org preview (HQ MP3) | the grind (slides 4-7.6 s, made a seamless loop): a heavy piece sliding |

Fifteen more were fetched and measured and not kept: gym plates and
"metal objects hit floor" (they ring like bells, near a second), a single
"metal-impact" (two seconds of ring), metal weights and a gym machine (thin
clinks), a chain and nails (rattles), a metal bowl slid on a counter, a few
slides too short or too quiet to loop, and two debris crashes (not metal).
