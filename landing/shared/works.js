// The works, as plain facts. Every page shows them in its own way. Links go to the pieces as they stand online today.
const site = 'https://underwater008.github.io';

export const works = [
  { id: 'uncredited', title: 'Uncredited', year: '2026', kind: 'Real-time ocean', line: 'A sea you can sail in your browser, and a text about who really makes things.', href: `${site}/uncredited/` },
  { id: 'junk', title: 'JUNK Consortium', year: '2026', kind: 'Website', line: 'A home for a network of universities that build imaginary worlds.', href: 'https://planetjunk.world' },
  { id: 'masterworks', title: 'Masterworks of Horror', year: '2026', kind: 'Foil cards', line: 'Cards and packs for a horror card game, from the foil to the factory.', href: `${site}/moh-presentations/` },
  { id: 'fu', title: 'Fu', year: '2026', kind: 'Objects in resin', line: 'Eighteen blessings cast in resin. Each has a chip inside that keeps a wish.', href: `${site}/fu/` },
  { id: 'stellarune', title: 'Stellarune', year: '2022–2024', kind: 'Game', line: 'An action strategy game in Unreal Engine 5. Xiao directed a team of fifteen and led the programming.', href: `${site}/stellarune.html` },
  { id: 'erose', title: 'Eternal Love', year: '2023', kind: 'Paper in resin', line: 'A rose folded from a handwritten program that draws a rose.', href: `${site}/erose/erose.html` },
  { id: 'udream', title: 'Unattainable Dream', year: '2021–2023', kind: 'Paper in resin', line: 'A paper boat covered in equations, and the film it first sailed in.', href: `${site}/udream/udream.html` },
];

export const person = { name: 'Zhixuan Xiao', short: 'Xiao', trade: 'Game director, programmer and artist', email: 'xiao@example.com' };

/** One work by its id. */
export const work = (id) => works.find((it) => it.id === id);
