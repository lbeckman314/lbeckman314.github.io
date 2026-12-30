/* What people say to each other. Every conversation is a pure function of the clock, so two
 * visitors looking at the same table overhear the same thing. All of it is invented.
 */
(function () {
  const S = SIM, rnd = S.rnd, h32 = S.h32, D = (s) => s.split('\n').map((l) => l.trim().split('|'));
  const T = {
    street: D(`Morning!|Is it still morning?|It is somewhere.
      Did you feed the cat?|I thought YOU fed the cat.|We don’t have a cat.
      Smells like cinnamon.|That’s the bakery.|That’s my jacket, actually.
      Race you to the corner!|In these boots?|Especially in those boots.
      You’ve got snow on your hat.|It’s decorative.
      Dinner at ours?|What are you making?|A phone call to the pizza place.
      Look, the mountain’s out!|Quick, act natural.
      I lost a mitten.|Left or right?|Yes.
      Did you hear about Bigfoot?|He came to trivia night.|He was good.
      Shall we get a sled?|We have four sleds.|So… five?
      That dog just nodded at me.|He does that. It’s politics.
      How was the pass?|Sideways.|The drive or the snow?|Both.
      I only came out for milk.|When?|Tuesday.`),
    queue: D(`Single! Any singles?|Emotionally or for the chair?
      Tips up, everyone.|My tips have never been down.
      One more run?|You said that four runs ago.
      I can’t feel my face.|It looks great though.
      Who’s got the snacks?|Define ‘got’.|You ate them.
      Is this the line?|It’s a lifestyle.
      Fresh tracks!|Those are mine.|Fresh to ME.
      Pizza or french fries?|I’m hungry too.`),
    snow: D(`You ready?|No.|Three, two, one…
      Did you see that jump?|I saw the landing.|We don’t discuss the landing.
      I think I’m getting better!|You’re facing uphill.
      Hot chocolate after this?|Hot chocolate INSTEAD of this.
      My goggles are fogging.|Mine too. It’s romantic.
      Snowball truce?|Truce.|…What’s behind your back?`),
    fire: D(`Marshmallow?|How burnt?|Fully.|Perfect.
      Tell the yeti story.|Again?|It gets better.|It gets longer.
      Scoot over.|There’s a whole bench.|This is the warm bit.
      Who brought a guitar?|Every fire comes with one.
      That’s Orion.|That’s the ski lift.
      My socks are steaming.|That’s how you know they’re done.
      Best day ever?|Top three.|What beat it?|Tuesday soup.
      Is that log yours?|We share it.`),
    stall: D(`Two cocoas, please.|Whipped cream?|Do I look like a quitter?
      Is this scarf handmade?|By my nan.|She’s fast.|She’s furious.
      How much for the gnome?|He’s not for sale.|He looked at me.|He does that.
      Try the huckleberry one.|I’ve tried nine.|And?|Ten.
      Fresh waffles!|You had me at waffles.|I only said waffles.`),
    eat: D(`Try this.|What is it?|Just try it.|…Is it soup?
      You going to finish that?|I have barely started.
      Pass the bread?|Which bread?|All the bread.
      This is the best chili on the mountain.|You made it.|I stand by it.
      To friends!|To fondue!|To friends WITH fondue!
      So I told him, that’s not a marmot.|What was it?|His hat.
      I’m not crying, it’s the onions.|There are no onions.
      How was your day?|I fell off the bunny hill.|Off it?
      Pie?|I couldn’t.|It’s huckleberry.|I could.`),
    pool: D(`Eight ball, corner pocket.|That’s the seven.|It’s dressed as an eight.
      Your shot.|I’m building tension.|You’re building a queue.
      Nice break!|I sneezed.
      Best of three?|Best of eleven. I’m behind.
      You’ve never played before?|Only on the bus.
      Stripes or solids?|Whichever’s winning.`),
    bar: D(`The usual?|I’ve never been here.|The usual it is.
      What’s on tap?|Pine, darker pine, and regret.|A small pine.
      Another cider?|It’s for my friend.|You’re here alone.|He’s shy.
      Quiet tonight.|Say that again and see.
      You ski today?|I supervised.
      Is that seat taken?|By my coat.|Lucky coat.`),
    dance: D(`This is my song!|It’s the smoke alarm.|STILL my song.
      Where’d you learn that move?|Ice. In the car park.
      Woooo!|WOOOO!
      Spin me!|I’ll spin us both.|Mind the lamp.
      My knees will hate this.|Tomorrow’s problem!
      One more song?|They said that six songs ago.
      You’re on my foot.|It’s choreography.`),
    band: D(`This one’s about a chairlift.|They’re all about a chairlift.
      One, two, one two three…|Which song?|All of them.
      Any requests?|Quieter!|Any other requests?`),
    hearth: D(`Listen to that wind.|Listen to that kettle.
      What are you knitting?|It started as a sock.|And now?|A canoe cosy.
      Five more minutes.|You said that at lunch.
      I could live in this chair.|You do live in this chair.
      Good book?|The butler did it.|I was on page nine!
      Put another log on?|The cat’s on the log basket.|Then we freeze.`),
    sofa: D(`What are we watching?|The snow.|Is it good?|Bit slow.
      Did you hear a thump?|Snow off the roof.|Or Greg.
      Can I tell you a secret?|Always.|I ate the last cookie.|I KNEW it.
      Shall we go out?|We’re out of the wind. That counts.
      Move over.|I’m comfy.|You’re diagonal.
      I missed you today.|I was at the shop.|I know. Ages.`),
    game: D(`I have a full house.|This is snakes and ladders.
      You can’t build a hotel there.|It’s an A-frame.
      Is ‘yeti-ish’ a word?|It is on this mountain.
      Your turn.|I’m thinking.|It’s bingo.
      She’s bluffing.|I’m always bluffing.|That’s what I said.
      Who’s missing a piece?|The dog looks guilty.`),
    kitchen: D(`Is it meant to smoke?|It’s rustic.
      Taste this.|Needs salt.|It’s jam.
      How many for dinner?|Everyone.|How many is everyone?|Keep peeling.
      Where’s the big spoon?|You’re holding it.|The BIG big spoon.
      The bread’s rising!|So is my confidence.`),
    shop: D(`Do these come in green?|They ARE green.|Greener.
      Just browsing.|For an hour?|Thoroughly.
      Do you sell snow?|It’s free outside.|I want the good stuff.
      Will this fit?|It’s a kayak.|Will it fit though?
      That’s twelve dollars.|For a sticker?|It’s a GOOD sticker.
      Do I need wax?|Everyone needs wax.`),
    desk: D(`Any post for me?|One postcard. I’ve read it.|How’s Aunt Fern?|Better.
      Checking in?|Is there a hot tub?|There’s a warm kettle.
      Name?|Mine or the dog’s?|Whoever’s paying.
      Can I help?|I’m a bit lost.|Everyone is. Map’s there.`),
    gear: D(`Which way does this go on?|The other way.|The OTHER other way.
      My boots are frozen.|Mine too. Solidarity.
      Is this your glove?|It’s nobody’s glove. It lives here.
      How’s the edge?|You could shave a yeti.`),
    care: D(`Does it hurt?|Only my pride.|We have plasters for that.
      What happened?|A tree.|Did you see it?|It saw me.`),
    show: D(`They skied in THAT?|With one pole.|And a cravat.
      Please don’t touch.|I’m only breathing on it.
      How old is this?|Older than the car park.
      Is it real?|The mammoth or the ticket price?`),
    engine: D(`Shiny enough?|I can see my future.|How is it?|Shiny.
      Who left a cat in the hose locker?|She’s staff.`),
    kids: D(`The floor is lava!|I’m on a cushion!|Cushion’s lava too!
      I’m a yeti!|You’re a small yeti.|I’m a BABY yeti!
      We built a fort.|What’s the password?|We forgot.`),
    sleep: D(`Zzz…|Zzz.
      Zzz… five more runs…|Zzz.
      …no, YOU’RE a marmot…|Zzz.`)
  };
  const LINE = 3.6;
  /** what this little group is saying now: [member index, text], or null while they think */
  function line(kind, seed, size, sec, past) {
    const b = T[kind] || T.street, q = sec / LINE + (seed % 997) * 0.37; let e = Math.floor(q / 4), i = Math.floor(q) - e * 4; let c = b[h32(seed, e, 501) % b.length], two = null; if (past && h32(seed, e, 502) % 5 < 3) { const p = past(e); if (p) [two, c] = p; } if (i >= c.length) return null; return [two ? two[i % 2] : i % Math.max(1, size), c[i]];
  }
  window.CHATTER = { line, T };
})();
