/* ============================================================
   THE ONE FILE TO EDIT: gifts, messages and the title.
   ------------------------------------------------------------
   Each day has:
     title    shown on the gift card
     message  the note on the screen after the gift
     gift     one of four kinds:

       { type: "photo", src: "assets/gifts/day01.jpg", caption: "..." }
           a photo that develops like a Polaroid.
           Put your photo in site/assets/gifts/ and point src at it.

       { type: "card", label: "Open your gift", url: "https://...", code: "ABCD-1234", note: "..." }
           a gift card that flips over to show a link button.
           code and note are optional.

       { type: "note", text: "..." }
           a simple letter.

       { type: "download", note: "...", files: [
           { label: "...", src: "assets/gifts/day01/file.zip", detail: "...", swatches: { Black: "#2b2b2b" } },
         ] }
           a gift card that flips over to show a list of files to download.
           Put the files in site/assets/gifts/dayNN/. detail and swatches are optional;
           the file size is filled in automatically.

   Everything below is a placeholder.
   ============================================================ */

window.ADVENT_CONFIG = {
  year: 2026,                       // the December this calendar is for
  title: "Advent for Molly",        // shown on the first screen
  subtitle: "",                     // leave empty for "Tap anywhere to begin" (or "Click" on a computer)
  signature: "With love",           // signs every message

  days: {
    1:  { title: "Your new planner",
          gift: { type: "download", note: "Undated, so it starts whenever you do. Pick Monday or Sunday weeks, in any colour you like.",
            files: [
              { label: "Monday start · Set 1", src: "assets/gifts/day01/Undated-Planner-Mon-Start-Set1.zip",
                swatches: { Black: "#2b2b2b", Blush: "#d6c0bf", Espresso: "#735540", Ivory: "#f5f3ef" } },
              { label: "Monday start · Set 2", src: "assets/gifts/day01/Undated-Planner-Mon-Start-Set2.zip",
                swatches: { Periwinkle: "#d5d3e6", Sky: "#b6c8db", "Spring Pink": "#e6c6c8", Wine: "#52282b" } },
              { label: "Sunday start · Set 1", src: "assets/gifts/day01/Undated-Planner-Sun-Start-Set1.zip",
                swatches: { Black: "#2b2b2b", Blush: "#d6c0bf", Espresso: "#735540", Ivory: "#f5f3ef" } },
              { label: "Sunday start · Set 2", src: "assets/gifts/day01/Undated-Planner-Sun-Start-Set2.zip",
                swatches: { Periwinkle: "#d5d3e6", Sky: "#b6c8db", "Spring Pink": "#e6c6c8", Wine: "#52282b" } },
              { label: "Bonus extras", src: "assets/gifts/day01/Undated-Planner-Bonus-Files.zip",
                detail: "Stickers, covers & how-to" },
            ] },
          message: "December is here. One little door a day, all the way to Christmas." },
    2:  { title: "A little something",
          gift: { type: "card", label: "Open your gift", url: "https://example.com", code: "PLACE-HOLD-0002", note: "Placeholder gift card" },
          message: "Day two. Somewhere in this house, a dachshund is very proud of you." },
    3:  { title: "Champagne & caviar",
          gift: { type: "note", text: "Placeholder note for day 3. Write anything here: a memory, a promise, a plan." },
          message: "Day three. Tonight calls for something sparkling." },
    4:  { title: "A new Aritzia coat",
          gift: { type: "card", note: "It's wrapped and waiting for you. Come and find me." },
          message: "Day four. The puppy in the attic says hello." },
    5:  { title: "Golden hour",
          gift: { type: "card", label: "Open your gift", url: "https://example.com", note: "Placeholder gift card" },
          message: "Day five. Warm socks, warm drinks, warm hearts." },
    6:  { title: "Books by the fire",
          gift: { type: "note", text: "Placeholder note for day 6." },
          message: "Day six. Pick a book, find a blanket, stay a while." },
    7:  { title: "The grand ballroom",
          gift: { type: "photo", src: "assets/img/window/07.webp", caption: "Placeholder photo for day 7" },
          message: "Day seven. May I have this dance?" },
    8:  { title: "Something baking",
          gift: { type: "card", label: "Open your gift", url: "https://example.com", note: "Placeholder gift card" },
          message: "Day eight. The whole house smells like pie." },
    9:  { title: "Teddy bears' attic",
          gift: { type: "note", text: "Placeholder note for day 9." },
          message: "Day nine. Every bear deserves a hug today." },
    10: { title: "The dog shop",
          gift: { type: "photo", src: "assets/img/window/10.webp", caption: "Placeholder photo for day 10" },
          message: "Day ten. Treats for everyone, especially the good ones." },
    11: { title: "Café de Noël",
          gift: { type: "card", label: "Open your gift", url: "https://example.com", note: "Placeholder gift card" },
          message: "Day eleven. A table for two by the window." },
    12: { title: "The winter conservatory",
          gift: { type: "note", text: "Placeholder note for day 12." },
          message: "Day twelve. Halfway there, and the frost is beautiful." },
    13: { title: "Mode Paris",
          gift: { type: "photo", src: "assets/img/window/13.webp", caption: "Placeholder photo for day 13" },
          message: "Day thirteen. Something chic, something lovely." },
    14: { title: "Surf & snow",
          gift: { type: "card", label: "Open your gift", url: "https://example.com", note: "Placeholder gift card" },
          message: "Day fourteen. Dreaming of summer, wrapped up in winter." },
    15: { title: "A lavender feast",
          gift: { type: "note", text: "Placeholder note for day 15." },
          message: "Day fifteen. Candles lit, plates full." },
    16: { title: "Music & vinyl",
          gift: { type: "photo", src: "assets/img/window/16.webp", caption: "Placeholder photo for day 16" },
          message: "Day sixteen. Put on a record and turn it up." },
    17: { title: "The starry observatory",
          gift: { type: "card", label: "Open your gift", url: "https://example.com", note: "Placeholder gift card" },
          message: "Day seventeen. Make a wish on the brightest one." },
    18: { title: "The art salon",
          gift: { type: "note", text: "Placeholder note for day 18." },
          message: "Day eighteen. A little masterpiece, just for you." },
    19: { title: "The grand piano",
          gift: { type: "photo", src: "assets/img/window/19.webp", caption: "Placeholder photo for day 19" },
          message: "Day nineteen. Play it again." },
    20: { title: "The star loft",
          gift: { type: "card", label: "Open your gift", url: "https://example.com", note: "Placeholder gift card" },
          message: "Day twenty. The Swedish star is lit for you." },
    21: { title: "By the hearth",
          gift: { type: "note", text: "Placeholder note for day 21." },
          message: "Day twenty-one. The longest night, and the coziest." },
    22: { title: "The macaron atelier",
          gift: { type: "photo", src: "assets/img/window/22.webp", caption: "Placeholder photo for day 22" },
          message: "Day twenty-two. Pistachio, raspberry, or both?" },
    23: { title: "The ski chalet",
          gift: { type: "card", label: "Open your gift", url: "https://example.com", note: "Placeholder gift card" },
          message: "Day twenty-three. Fresh snow on the Alps." },
    24: { title: "The wrapping workshop",
          gift: { type: "note", text: "Placeholder note for day 24." },
          message: "Christmas Eve. Everything is wrapped, and the lights are on." },
    25: { title: "Merry Christmas",
          gift: { type: "photo", src: "assets/img/window/25.webp", caption: "Placeholder photo for Christmas Day" },
          message: "Merry Christmas. Thank you for opening every door with me." },
  },
};
