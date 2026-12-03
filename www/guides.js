// Content for the model lookup, the water troubleshooter and the fresh-fill guide.

// Inflatable capacities are the makers' published numbers (checked Dec 2026):
// Bestway/Lay-Z-Spa Miami 669 L (177 gal), Lay-Z-Spa Palm Springs 916 L (242 gal),
// Intex PureSpa 4-person 77" round and 79" octagon 210 gal.
// Coleman SaluSpa is Bestway's US brand and shares the same tub sizes.
export const MODELS = [
  { group: 'Inflatable hot tubs', items: [
    { name: 'Bestway / Coleman SaluSpa, 71" round', sub: 'Lay-Z-Spa Miami and other 71" × 26" tubs, 2 to 4 people', gal: 177 },
    { name: 'Bestway / Coleman SaluSpa, 77" round', sub: 'Lay-Z-Spa Palm Springs and other 77" × 28" tubs, 4 to 6 people', gal: 242 },
    { name: 'Intex PureSpa 4-person, 77" round', sub: '77" × 28", bubble or jet models', gal: 210 },
    { name: 'Intex PureSpa 4-person, 79" octagon', sub: '79" × 28" Jet & Bubble Deluxe', gal: 210 },
  ] },
  { group: 'Hard-shell hot tubs (typical)', note: 'Typical for the size. Your manual or the label inside the cabinet door has the exact number.', items: [
    { name: '2 to 3 seats', sub: 'Usually 150 to 250 gallons', gal: 200 },
    { name: '4 to 5 seats', sub: 'Usually 300 to 400 gallons', gal: 350 },
    { name: '6 to 7 seats', sub: 'Usually 400 to 500 gallons', gal: 450 },
    { name: '8 or more seats', sub: 'Usually 500 to 650 gallons', gal: 550 },
  ] },
];

// Troubleshooter. `check` lists readings to test; `fix` are ordered steps.
// `cta` offers in-app actions: 'test' opens a new test, 'fill' opens the fresh-fill guide.
export const TROUBLES = [
  {
    id: 'cloudy', title: 'Cloudy or milky', icon: 'cloud',
    what: 'Cloudiness is usually tiny particles the sanitizer and filter can\'t keep up with: body oils, lotion and dead organics, or calcium starting to come out of the water when pH is high.',
    check: ['Chlorine or bromine', 'pH', 'Alkalinity', 'Calcium'],
    fix: [
      'Test the water. If sanitizer is low, shock it. TubWise gives you the exact amount.',
      'Take the filter out, hose it off between the pleats, and put it back. A clogged filter is the most common cause.',
      'If pH and alkalinity are high, bring them down. High pH plus calcium makes the water hazy.',
      'Run the jets with the cover open for 30 minutes after shocking.',
      'Still cloudy after a day with balanced water and a clean filter? The water is probably worn out. Drain and refill.',
    ],
    cta: ['test', 'fill'],
  },
  {
    id: 'foam', title: 'Foamy', icon: 'foam',
    what: 'Foam comes from things that act like soap in the water: shampoo, lotion, laundry detergent left in swimsuits, and oils. Very soft water and old water foam more easily.',
    check: ['Calcium', 'Chlorine or bromine'],
    fix: [
      'Shock the water to break down what\'s causing it.',
      'Rinse swimsuits in plain water instead of washing them with detergent, and shower before soaking.',
      'If calcium is under 150 ppm, raise it. Soft water foams.',
      'A defoamer knocks foam down for a soak, but it hides the cause and doesn\'t fix it.',
      'Foam that keeps coming back usually means it\'s time to change the water.',
    ],
    cta: ['test', 'fill'],
  },
  {
    id: 'smell', title: 'Strong chlorine smell or stinging eyes', icon: 'nose',
    what: 'A strong "chlorine" smell usually means too little free chlorine, not too much. The smell is chloramines: chlorine that has already reacted with sweat and other waste.',
    check: ['Free chlorine', 'Combined chlorine', 'pH'],
    fix: [
      'Test free and combined chlorine. Combined chlorine above 0.5 ppm means it\'s time to shock.',
      'Shock with the cover open and the jets on so the gases can escape.',
      'Check pH. Water above 7.8 or below 7.2 stings eyes on its own.',
    ],
    cta: ['test'],
  },
  {
    id: 'musty', title: 'Musty, swampy or earthy smell', icon: 'nose',
    what: 'A musty smell usually means biofilm, a slimy layer that grows inside the pipes and jets where sanitizer can\'t reach well. Low sanitizer lets it grow.',
    check: ['Chlorine or bromine'],
    fix: [
      'Shock the water and run the jets for 30 minutes.',
      'If the smell comes back, use a line-flush product the day before you drain, then drain, clean and refill.',
      'Keep sanitizer in range every day from now on. Biofilm returns when it drops to zero.',
    ],
    cta: ['test', 'fill'],
  },
  {
    id: 'itchy', title: 'Itchy skin or a rash after soaking', icon: 'alert',
    what: 'An itchy, bumpy rash a day or two after soaking can be hot tub folliculitis, an infection from bacteria that grow when sanitizer runs low. Skin irritation can also come from pH that\'s far off.',
    check: ['Chlorine or bromine', 'pH'],
    fix: [
      'If you have a rash, see a doctor or pharmacist about it.',
      'Don\'t soak until the water is fixed. Shock it right away.',
      'Use a line-flush product, drain, clean the filter well (or replace it), and refill.',
      'Keep sanitizer in range at all times. Test before each soak for a couple of weeks.',
    ],
    cta: ['fill', 'test'],
    medical: true,
  },
  {
    id: 'green', title: 'Green tint', icon: 'drop',
    what: 'Green water with low sanitizer is usually algae. Water that turns green right after shocking, and stays clear, is usually dissolved copper or other metals.',
    check: ['Chlorine or bromine', 'pH'],
    fix: [
      'If sanitizer is low: shock, scrub the walls, clean the filter, and keep sanitizer high until the water is clear.',
      'If it turned green just after shocking: it\'s likely metals. Use a metal sequestrant per its label, and fill through a hose pre-filter next time.',
      'In a hot tub, algae usually means the water has gone too long without sanitizer. A drain and refill is often quickest.',
    ],
    cta: ['test', 'fill'],
  },
  {
    id: 'scale', title: 'White flakes, crust or rough surfaces', icon: 'flake',
    what: 'White crust or flakes are calcium scale. It forms when calcium, pH and alkalinity are all on the high side, and heat makes it worse.',
    check: ['Calcium', 'pH', 'Alkalinity'],
    fix: [
      'Bring pH and alkalinity down into range. TubWise works out the acid.',
      'Keep pH at the low end of the range while calcium is high.',
      'If calcium is very high, partly drain and refill with fresh water.',
      'A scale or stain treatment helps protect the heater while you get there.',
    ],
    cta: ['test'],
  },
  {
    id: 'phrise', title: 'pH keeps going up', icon: 'chart',
    what: 'In hot tubs, jets and bubbles push carbon dioxide out of the water, which pushes pH up. High alkalinity makes it climb faster.',
    check: ['pH', 'Alkalinity'],
    fix: [
      'Lower alkalinity toward the bottom of its range (about 50 to 60 ppm in a hot tub).',
      'Lower pH with acid, in two parts, with the jets running.',
      'Expect some rise after heavy jet use. That\'s normal.',
    ],
    cta: ['test'],
  },
  {
    id: 'vanish', title: 'Chlorine or bromine disappears fast', icon: 'drop',
    what: 'Sanitizer gets used up by people, heat and sunlight. Heavy use, a hot tub left uncovered, or old water full of dissolved waste all burn through it quickly.',
    check: ['Chlorine or bromine', 'Stabilizer (CYA)'],
    fix: [
      'Keep the cover on between soaks.',
      'Shock after heavy use, like a party.',
      'Pools: check stabilizer (CYA). Without it, sunlight destroys chlorine within hours.',
      'If you\'re adding much more than usual, the water is probably due for a change.',
    ],
    cta: ['test', 'fill'],
  },
];

// Fresh-fill / water change guide for hot tubs.
export const FILL_STEPS = [
  { id: 'flush', title: 'Flush the lines the day before', body: 'Add a hot tub line-flush (pipe cleaner) product per its label and run the jets for the time it says. It loosens biofilm inside the plumbing so it drains out with the old water. Skip this if you\'re only doing a quick top-up.' },
  { id: 'power', title: 'Turn off the power', body: 'Switch off the breaker (or unplug an inflatable) before draining, so the heater can\'t run dry.' },
  { id: 'drain', title: 'Drain', body: 'Open the drain valve or use a submersible pump. Hot tub water with sanitizer in it usually goes to a sewer cleanout or a lawn, not a storm drain. Check your local rules.' },
  { id: 'filter', title: 'Clean or replace the filter', body: 'Soak the filter in filter cleaner, then rinse it with a hose between the pleats. If it\'s over a year old or the pleats are frayed, replace it.' },
  { id: 'shell', title: 'Wipe the shell', body: 'Wipe the inside with a non-foaming spa surface cleaner or plain water and a soft cloth. Avoid household cleaners: they cause foam.' },
  { id: 'refill', title: 'Refill', body: 'Fill through the filter housing with a garden hose so air doesn\'t get trapped in the pipes. A hose pre-filter helps if your water has iron or copper. Fill to the line marked on the tub.' },
  { id: 'start', title: 'Power on and heat', body: 'Turn the power back on, run the pump, and let it start heating. Check for leaks around the equipment.' },
  { id: 'balance', title: 'Balance the new water', body: 'Test the fresh water and get your doses. Fix alkalinity first, then pH, then calcium if your water is soft. Bromine tubs need a bromide starter added per its label before anything else.' , action: 'test' },
  { id: 'sanitize', title: 'Add sanitizer', body: 'Bring chlorine or bromine up to range. TubWise tells you how much once you\'ve entered a test.' , action: 'test' },
  { id: 'retest', title: 'Retest in 24 hours', body: 'New water moves a lot in the first day. Test again tomorrow and adjust.' },
];
