// One icon set for the whole interface. 24 px grid, 1.7 px round strokes, a soft duotone fill
// (class "d") behind the outline. Original drawings; no third-party icon files.
const gear = (() => {
  const n = 8, pts = []
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, w = Math.PI / n
    for (const [da, r] of [[-w * .55, 6.6], [-w * .32, 8.8], [w * .32, 8.8], [w * .55, 6.6]]) {
      pts.push((12 + Math.cos(a + da) * r).toFixed(2) + ' ' + (12 + Math.sin(a + da) * r).toFixed(2))
    }
  }
  return 'M' + pts.join('L') + 'Z'
})()

const P = {
  // Round 3: buildings, radio, skills, camp
  radio: '<rect class="d" x="4" y="9" width="16" height="11" rx="1.500"/><rect x="4" y="9" width="16" height="11" rx="1.500"/><path d="M8 9 16.500 4"/><circle cx="9.500" cy="14.500" r="2.300"/><path d="M14.500 13h3M14.500 16h3"/>',
  signal: '<path d="M12 13.500v6"/><circle class="d" cx="12" cy="12" r="1.800"/><circle cx="12" cy="12" r="1.800"/><path d="M8.300 8.300a5.200 5.200 0 0 0 0 7.400M15.700 8.300a5.200 5.200 0 0 1 0 7.400M5.500 5.500a9.200 9.200 0 0 0 0 13M18.500 5.500a9.200 9.200 0 0 1 0 13"/>',
  cratewall: '<path class="d" d="M3.500 11h8.500v8.500H3.500zM12 11h8.500v8.500H12zM7.500 3.500H16V11H7.500z"/><path d="M3.500 11h8.500v8.500H3.500zM12 11h8.500v8.500H12zM7.500 3.500H16V11H7.500zM3.500 11l8.500 8.500M12 11l8.500 8.500M7.500 3.500 16 11"/>',
  scrapwall: '<path class="d" d="M3.500 4h8v16h-8zM12.500 4h8v16h-8z"/><path d="M3.500 4h8v16h-8zM12.500 4h8v16h-8z"/><path d="M5.500 7h4M5.500 9h4M14.500 7h4M14.500 9h4M9.500 13.500v2M14.500 13.500v2"/>',
  cot: '<path class="d" d="M3 12.500h18v3H3z"/><path d="M3 12.500h18v3H3zM4.500 15.500 3 19.500M19.500 15.500l1.500 4M9 15.500l-1 4M15 15.500l1 4"/><path class="d" d="M4.500 10h4.500v2.500H4.500z"/><path d="M4.500 10h4.500v2.500H4.500z"/>',
  den: '<path class="d" d="M3 11h6v8.500H3zM15 11h6v8.500h-6z"/><path d="M3 11h6v8.500H3zM15 11h6v8.500h-6zM3 15h6M15 15h6M2 8.500 12 7l10 1.500v2.500H2z"/>',
  lounge: '<path class="d" d="M5 11h14v4H5z"/><path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M3 11h2v6H3zM19 11h2v6h-2zM5 15h14v2H5zM5 17v2.500M19 17v2.500"/>',
  dorm: '<path d="M3 3.500v17M11 3.500v17M13 3.500v17M21 3.500v17"/><path class="d" d="M3 8h8v2H3zM3 15h8v2H3zM13 8h8v2h-8zM13 15h8v2h-8z"/><path d="M3 8h8v2H3zM3 15h8v2H3zM13 8h8v2h-8zM13 15h8v2h-8z"/>',
  bunks: '<path d="M4 3.500v17M20 3.500v17"/><path class="d" d="M4 8h16v2.500H4zM4 15.500h16V18H4z"/><path d="M4 8h16v2.500H4zM4 15.500h16V18H4zM6 6.500h3.500V8H6zM6 14h3.500v1.500H6z"/>',
  bench: '<path class="d" d="M3 9.500h18v3H3z"/><path d="M3 9.500h18v3H3zM5 12.500v7.500M19 12.500v7.500M5 16h14"/><path d="M14.500 9.500 18 4.500M16.300 4.200l2.500 1.700"/><path d="M6.500 7h4v2.500h-4z"/>',
  pantry: '<rect class="d" x="5" y="3.500" width="14" height="17" rx="1"/><rect x="5" y="3.500" width="14" height="17" rx="1"/><path d="M5 9.500h14M5 15h14"/><path d="M7.500 7.500h3V9.500h-3zM12.500 6.500h3V9.500h-3zM8 12.500h4V15H8zM7.500 18h3v2.500h-3zM13 18h3v2.500h-3z"/>',
  kitchen: '<path class="d" d="M5 11h14v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z"/><path d="M5 11h14v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z"/><path d="M3 11h18M10 8.500h4"/><path d="M8.500 3.500c-.8 1 .8 1.700 0 2.800M12 3c-.8 1 .8 1.700 0 2.800M15.500 3.500c-.8 1 .8 1.700 0 2.800"/>',
  lamp: '<path d="M12 13v7.500M8 20.500h8"/><path class="d" d="M8.500 6.500h7l-1 6.500h-5z"/><path d="M8.500 6.500h7l-1 6.500h-5zM10 3.500h4l1.500 3M10 3.500 8.500 6.500"/><path d="M4.500 9.500l-1.500-.5M19.500 9.500l1.500-.5M5.500 13.500 4 14.500M18.500 13.500l1.500 1"/>',
  search: '<circle class="d" cx="10.500" cy="10.500" r="6"/><circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5.500 5.500"/>',
  help: '<circle class="d" cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="8.500"/><path d="M9.600 9.600a2.500 2.500 0 1 1 3.400 2.300c-.7.300-1 .8-1 1.500v.6"/><path d="M12 16.800v.2"/>',
  pin: '<path class="d" d="M12 21s-6-5.600-6-10.500a6 6 0 0 1 12 0C18 15.400 12 21 12 21z"/><path d="M12 21s-6-5.600-6-10.500a6 6 0 0 1 12 0C18 15.400 12 21 12 21z"/><circle cx="12" cy="10.500" r="2.200"/>',
  plus: '<path d="M12 5.500v13M5.500 12h13"/>',
  eye: '<path class="d" d="M2.500 12S6 5.800 12 5.800 21.500 12 21.500 12 18 18.200 12 18.200 2.500 12 2.500 12z"/><path d="M2.500 12S6 5.800 12 5.800 21.500 12 21.500 12 18 18.200 12 18.200 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',
  globe: '<circle class="d" cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c2.500 2.500 3.500 5.300 3.500 8.500s-1 6-3.500 8.500c-2.500-2.500-3.500-5.300-3.500-8.500S9.500 6 12 3.500z"/>',
  rotate: '<path d="M19.500 12a7.500 7.500 0 1 1-2.200-5.300"/><path d="M19.500 4.500v4.500H15"/>',
  trash: '<path d="M4.500 6.500h15M9.500 6.500V4h5v2.500"/><path class="d" d="M6.500 6.500h11l-1 13.500h-9z"/><path d="M6.500 6.500h11l-1 13.500h-9zM10 10v6.500M14 10v6.500"/>',
  // Resources
  rations: '<path class="d" d="M6 9.5h12V18c0 1.3-2.7 2.3-6 2.3S6 19.300 6 18z"/><path d="M6 9.500V18c0 1.3 2.7 2.3 6 2.3s6-1 6-2.3V9.500"/><ellipse cx="12" cy="9.500" rx="6" ry="2.300"/><path d="M8.200 5.300c2.700-1.900 6.500-2 8.800-.3l.8 3"/><path d="M9 14.200h6"/>',
  wood: '<path class="d" d="M8 5.500h10.500a2.500 3.200 0 0 1 0 6.400H8zM5.500 12.500H16a2.500 3.200 0 0 1 0 6.400H5.500z"/><path d="M8 5.500h10.500c1.400 0 2.500 1.400 2.500 3.200s-1.100 3.200-2.500 3.200H8"/><ellipse cx="8" cy="8.700" rx="2.500" ry="3.200"/><path d="M5.500 12.500H16c1.400 0 2.500 1.400 2.500 3.200s-1.100 3.200-2.500 3.200H5.500"/><ellipse cx="5.500" cy="15.700" rx="2.500" ry="3.200"/><path d="M12.500 8h4M10.500 15h3.500M12 17h3"/>',
  metal: '<path class="d" d="M4 5.500h16v3.200h-5.800v6.600H20v3.200H4v-3.200h5.800V8.700H4z"/><path d="M4 5.500h16v3.200h-5.800v6.600H20v3.200H4v-3.200h5.800V8.700H4z"/><path d="M6.500 7.100h.01M17.500 7.100h.01M6.500 16.900h.01M17.500 16.900h.01"/>',
  plastic: '<path class="d" d="M5 9.500 8.500 6H15v2.500h2.500A1.500 1.500 0 0 1 19 10v9a1.500 1.500 0 0 1-1.500 1.500h-11A1.500 1.500 0 0 1 5 19z"/><path d="M5 9.500 8.500 6H15v2.500h2.500A1.500 1.500 0 0 1 19 10v9a1.500 1.500 0 0 1-1.500 1.500h-11A1.500 1.500 0 0 1 5 19z"/><path d="M10 3.500h4V6h-4zM8.500 12l7 5M15.500 12l-7 5"/>',
  parts: `<path class="d" d="${gear}"/><path d="${gear}"/><circle cx="12" cy="12" r="2.600"/>`,
  // Camp state
  morale: '<path class="d" d="M12 20.300S4.500 15.800 4.500 10.300A4.200 4.200 0 0 1 12 7.700a4.200 4.200 0 0 1 7.500 2.600c0 5.500-7.500 10-7.500 10z"/><path d="M12 20.300S4.500 15.800 4.500 10.300A4.200 4.200 0 0 1 12 7.700a4.200 4.200 0 0 1 7.500 2.600c0 5.500-7.500 10-7.500 10z"/><path d="M7.500 12.500h2.300l1.200-2.200 1.800 4 1.200-1.800h2.500"/>',
  people: '<circle class="d" cx="9" cy="8" r="3"/><circle cx="9" cy="8" r="3"/><path class="d" d="M3.500 19.500c0-3.300 2.400-5.500 5.500-5.500s5.500 2.200 5.500 5.500z"/><path d="M3.500 19.500c0-3.300 2.400-5.500 5.500-5.500s5.500 2.200 5.500 5.500z"/><path d="M15.500 5.400a3 3 0 0 1 0 5.400M17 14.400c2.200.7 3.500 2.600 3.500 5.100"/>',
  clock: '<circle class="d" cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>',
  day: '<circle class="d" cx="12" cy="12" r="3.800"/><circle cx="12" cy="12" r="3.800"/><path d="M12 3.500v2M12 18.500v2M3.500 12h2M18.500 12h2M6 6l1.400 1.400M16.600 16.600 18 18M6 18l1.400-1.400M16.600 7.400 18 6"/>',
  // Time controls
  pause: '<rect class="d" x="6.500" y="5.500" width="4" height="13" rx="1"/><rect x="6.500" y="5.500" width="4" height="13" rx="1"/><rect class="d" x="13.500" y="5.500" width="4" height="13" rx="1"/><rect x="13.500" y="5.500" width="4" height="13" rx="1"/>',
  speed1: '<path class="d" d="M8.500 5.500v13l10-6.500z"/><path d="M8.500 5.500v13l10-6.500z"/>',
  speed2: '<path class="d" d="M4.500 6.500v11l7.500-5.500zM12.500 6.500v11L20 12z"/><path d="M4.500 6.500v11l7.500-5.500zM12.500 6.500v11L20 12z"/>',
  speed4: '<path class="d" d="M2.500 7v10l6-5zM9 7v10l6-5zM15.500 7v10l6-5z"/><path d="M2.500 7v10l6-5zM9 7v10l6-5zM15.500 7v10l6-5z"/>',
  // Camera and system
  menu: '<path d="M4.500 7h15M4.500 12h15M4.500 17h15"/>',
  settings: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h10M18 17h2"/><circle class="d" cx="15" cy="7" r="2"/><circle cx="15" cy="7" r="2"/><circle class="d" cx="9" cy="12" r="2"/><circle cx="9" cy="12" r="2"/><circle class="d" cx="16" cy="17" r="2"/><circle cx="16" cy="17" r="2"/>',
  map: '<path class="d" d="M3.500 6.500 9 4.500l6 2 5.500-2v13L15 19.500l-6-2-5.500 2z"/><path d="M3.500 6.500 9 4.500l6 2 5.500-2v13L15 19.500l-6-2-5.500 2zM9 4.500v13M15 6.500v13"/>',
  camp: '<path class="d" d="M3.500 19.500 12 6l8.500 13.500z"/><path d="M3.500 19.500 12 6l8.500 13.500zM12 6V3.500h3.500L14.300 4.800l1.200 1.200H12M12 19.500l-2.500-5 2.500-3 2.500 3z"/>',
  locate: '<circle cx="12" cy="12" r="6"/><circle class="d" cx="12" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>',
  zoomIn: '<circle class="d" cx="10.500" cy="10.500" r="6"/><circle cx="10.500" cy="10.500" r="6"/><path d="m15 15 5 5M8 10.500h5M10.500 8v5"/>',
  zoomOut: '<circle class="d" cx="10.500" cy="10.500" r="6"/><circle cx="10.500" cy="10.500" r="6"/><path d="m15 15 5 5M8 10.500h5"/>',
  sound: '<path class="d" d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z"/><path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
  mute: '<path class="d" d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z"/><path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4zM15.500 9.500l5 5M20.500 9.500l-5 5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7"/>',
  warn: '<path class="d" d="M12 4 21 19.500H3z"/><path d="M12 4 21 19.500H3zM12 10v4.500M12 17.200h.01"/>',
  info: '<circle class="d" cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="8"/><path d="M12 11v5M12 8h.01"/>',
  // Orders
  scavenge: '<path class="d" d="M6.500 9.500A2.500 2.500 0 0 1 9 7h6a2.500 2.500 0 0 1 2.500 2.500V18A2.500 2.500 0 0 1 15 20.500H9A2.500 2.500 0 0 1 6.500 18z"/><path d="M6.500 9.500A2.500 2.500 0 0 1 9 7h6a2.500 2.500 0 0 1 2.500 2.500V18A2.500 2.500 0 0 1 15 20.500H9A2.500 2.500 0 0 1 6.500 18zM9.500 7V5.500a2.500 2.500 0 0 1 5 0V7M9.500 13.500h5v3.500h-5zM6.500 12 4.500 13v4l2 1M17.500 12l2 1v4l-2 1"/>',
  food: '<path class="d" d="M5 12h14a7 7 0 0 1-14 0z"/><path d="M5 12h14a7 7 0 0 1-14 0zM3.500 12h17M9.500 19h5M9 8.500c-1-1 1-2 0-3.500M12.500 8.500c-1-1 1-2 0-3.500M16 8.500c-1-1 1-2 0-3.500"/>',
  rescue: '<circle class="d" cx="10" cy="7" r="3"/><circle cx="10" cy="7" r="3"/><path class="d" d="M4 20c0-3.600 2.600-6 6-6 1.300 0 2.500.4 3.500 1v5z"/><path d="M4 20c0-3.600 2.600-6 6-6 1.300 0 2.500.4 3.500 1M17.500 13.500v6M14.500 16.500h6"/>',
  rest: null,
  defend: '<path class="d" d="M12 3.500 19 6v5.500c0 4.300-2.900 7.400-7 9-4.100-1.600-7-4.700-7-9V6z"/><path d="M12 3.500 19 6v5.500c0 4.300-2.900 7.400-7 9-4.100-1.600-7-4.700-7-9V6zM12 8v8M8.500 12h7"/>',
  move: '<path class="d" d="M8.500 4.500c1.400 0 2.300 1.300 2.300 3.300S10 11.500 8.500 11.500 6.300 9.800 6.300 7.800 7.100 4.500 8.500 4.500zM15.500 10c1.400 0 2.300 1.300 2.300 3.300s-.8 3.700-2.300 3.700-2.200-1.700-2.200-3.700.8-3.300 2.200-3.300z"/><path d="M8.500 4.500c1.400 0 2.300 1.300 2.300 3.300S10 11.500 8.500 11.500 6.300 9.800 6.300 7.800 7.100 4.500 8.500 4.500zM7 13.500h3v1.500a1.500 1.500 0 0 1-3 0zM15.500 10c1.400 0 2.300 1.300 2.300 3.300s-.8 3.700-2.300 3.700-2.200-1.700-2.200-3.700.8-3.300 2.200-3.300zM14 19h3v.5a1.500 1.500 0 0 1-3 0z"/>',
  dismantle: '<path class="d" d="M4.500 11.500 10 9l5.500 2.500v6L10 20.500l-5.500-3z"/><path d="M4.500 11.500 10 9l5.500 2.500v6L10 20.500l-5.500-3zM4.500 11.500 10 14l5.500-2.500M10 14v6.500M14 3.500l1 3M18.500 5l-2 2.500M20.500 9.500l-3 .5"/>',
  build: '<path class="d" d="M13 3.500h5.500l2 3-2 3H13z"/><path d="M13 3.500h5.500l2 3-2 3H13zM13 5.500H9.500a3 3 0 0 0-3 3M13 7.500h-1.500L4 18l2.500 2.500L13.500 9.500"/>',
  // Craftables
  wall: '<path class="d" d="M3.500 8.500h17v3.500h-17zM3.500 14h17v3.500h-17z"/><path d="M3.500 8.500h17v3.500h-17zM3.500 14h17v3.500h-17zM6.500 5v15.500M17.500 5v15.500M9 8.500l2 3.500M13.500 14l2 3.500"/>',
  house: '<path class="d" d="M3 12.500 12 5l9 7.500v7H3z"/><path d="M2 13 12 5l10 8M4.500 11v8.500h15V11M10 19.500v-5.500h4v5.500"/>',
  jammer: '<path class="d" d="M8 20.500 12 9l4 11.500z"/><path d="M8 20.500 12 9l4 11.500M9.700 15.500h4.600M12 9V6.500"/><circle cx="12" cy="5.300" r="1.200"/><path d="M8 8.500a5.500 5.500 0 0 1 0-6.500M16 8.500a5.500 5.500 0 0 0 0-6.500M5.200 10.500a9.500 9.500 0 0 1 0-10M18.800 10.500a9.500 9.500 0 0 0 0-10" transform="translate(0 1.500)"/>',
  // Status
  hunger: '<path d="M7 3.500v6.500a2 2 0 0 0 2 2v8.500M5 3.500V8a2 2 0 0 0 2 2M9 3.500V8a2 2 0 0 1-2 2"/><path class="d" d="M16 3.500c-2 1.500-3 4-3 6.500 0 1.500 1 2.500 3 2.500z"/><path d="M16 20.500v-17c-2 1.500-3 4-3 6.500 0 1.500 1 2.500 3 2.500"/>',
  tired: '<path class="d" d="M19 14.500A7.500 7.500 0 0 1 9.500 5a7.500 7.500 0 1 0 9.500 9.500z"/><path d="M19 14.500A7.500 7.500 0 0 1 9.500 5a7.500 7.500 0 1 0 9.500 9.500zM14.500 4.500h4l-4 4.500h4"/>',
  // Activities
  idle: '<circle cx="6" cy="12" r="1.300"/><circle cx="12" cy="12" r="1.300"/><circle cx="18" cy="12" r="1.300"/>',
  carry: '<path class="d" d="M5 9 12 6l7 3v8l-7 3.500L5 17z"/><path d="M5 9 12 6l7 3v8l-7 3.500L5 17zM5 9l7 3 7-3M12 12v8.500M8.500 7.500l7 3"/>',
  flag: '<path class="d" d="M7 4.500h10.500l-2.500 3.500 2.500 3.500H7z"/><path d="M7 21V4.500h10.500l-2.500 3.500 2.500 3.500H7M4.500 21h5"/>',
  campfire: '<path class="d" d="M12 15.500c-3.300 0-4.500-2.700-3.500-5.300.4 1 1 1.600 1.800 1.800-.3-2.800 1-5 3.200-6.500-.3 2.400 3 4 3 7 0 1.800-1.800 3-4.500 3z"/><path d="M12 15.500c-3.300 0-4.500-2.700-3.500-5.300.4 1 1 1.600 1.800 1.800-.3-2.800 1-5 3.200-6.500-.3 2.400 3 4 3 7 0 1.800-1.800 3-4.500 3zM4.500 20.500 19.500 17M4.500 17l15 3.500"/>',
  // Traits
  traitMorale: '<circle cx="12" cy="5.500" r="2"/><path d="M12 7.500v13M8 11h8M5 14c0 3.500 3 6.500 7 6.500s7-3 7-6.500M5 14l-1.500 2M5 14l2 1.500M19 14l1.500 2M19 14l-2 1.500"/>',
  traitSpeed: '<path class="d" d="M10 5.500 16.500 12 10 18.500z"/><path d="M10 5.500 16.500 12 10 18.500zM15.500 5.500 22 12l-6.500 6.500M2.500 9H7M2.500 12h4M2.500 15H7"/>',
  traitWork: '<path class="d" d="M14.500 4a4.500 4.500 0 0 0-4 6.300L4 16.800 7.200 20l6.500-6.500A4.500 4.500 0 0 0 20 9.500L17 12.500l-2.500-.5L14 9.500l3-3a4.500 4.500 0 0 0-2.500-2.500z"/><path d="M14.500 4a4.500 4.500 0 0 0-4 6.300L4 16.800 7.200 20l6.500-6.500A4.500 4.500 0 0 0 20 9.500L17 12.500l-2.500-.5L14 9.500l3-3a4.500 4.500 0 0 0-2.500-2.500z"/>',
  traitStamina: '<rect class="d" x="3.500" y="7.500" width="15" height="9" rx="1.500"/><rect x="3.500" y="7.500" width="15" height="9" rx="1.500"/><path d="M20.500 10.500v3M11.500 9.500l-2 2.800h3l-2 2.700"/>',
  traitSight: '<path class="d" d="M2.500 12S6 6 12 6s9.500 6 9.500 6-3.500 6-9.500 6-9.500-6-9.500-6z"/><path d="M2.500 12S6 6 12 6s9.500 6 9.500 6-3.500 6-9.500 6-9.500-6-9.500-6z"/><circle cx="12" cy="12" r="2.800"/>',
  // World
  creature: '<path class="d" d="M12 3.500c4 0 6.500 2.800 6.500 6.300 0 2.200-1 3.700-2 4.700v3l-2 3-2.500-1.500L9.500 20.500l-2-3v-3c-1-1-2-2.500-2-4.700C5.500 6.300 8 3.500 12 3.500z"/><path d="M12 3.500c4 0 6.500 2.800 6.500 6.300 0 2.200-1 3.700-2 4.700v3l-2 3-2.500-1.500L9.500 20.500l-2-3v-3c-1-1-2-2.500-2-4.700C5.500 6.300 8 3.500 12 3.500zM8.500 10l2.500 1.500M15.500 10 13 11.500M10 15.500h4"/>',
  survivor: '<circle class="d" cx="11" cy="6" r="2.500"/><circle cx="11" cy="6" r="2.500"/><path class="d" d="M7 20.500v-6.500a3.500 3.500 0 0 1 3.500-3.500h1a3.500 3.500 0 0 1 3.500 3.500v6.500z"/><path d="M7 20.500v-6.500a3.500 3.500 0 0 1 3.500-3.500h1a3.500 3.500 0 0 1 2.700 1.300L18 7.500M18 7.500V4M20 5.500l-2 2M15 15v5.500"/>',
  site: '<path class="d" d="M12 21s-6.500-6-6.500-11a6.500 6.500 0 0 1 13 0c0 5-6.500 11-6.500 11z"/><path d="M12 21s-6.500-6-6.500-11a6.500 6.500 0 0 1 13 0c0 5-6.500 11-6.500 11zM10.500 13.500v-7h4.500l-1.300 1.800L15 10h-4.500"/>',
  crate: '<path class="d" d="M4 7.500h16v12H4z"/><path d="M4 7.500h16v12H4zM4 11.500h16M9 7.500v12M15 7.500v12M7 7.500 9 4.500h6l2 3"/>',
  // Menu
  newGame: '<path class="d" d="M5.500 3.500h13v17h-13z"/><path d="M5.500 3.500h13v17h-13zM9.500 20.500v-9a2.500 2.500 0 0 1 5 0v9M12 6.500h.01"/>',
  resume: '<path d="M4.500 12a7.500 7.500 0 1 0 2.400-5.500M4.500 4.500v3h3"/><path class="d" d="M10.500 9v6l5-3z"/><path d="M10.500 9v6l5-3z"/>',
  exit: '<path d="M14 4.500H5.500v15H14M10.500 12h10M17.500 9l3 3-3 3"/>',
  mouse: '<rect class="d" x="7" y="3.500" width="10" height="17" rx="5"/><rect x="7" y="3.500" width="10" height="17" rx="5"/><path d="M12 7v3"/>',
  hourglass: '<path class="d" d="M7 4.500h10c0 4-3 5-5 7.500-2-2.500-5-3.500-5-7.500zM7 19.500h10c0-2-1.500-3.500-5-5-3.500 1.500-5 3-5 5z"/><path d="M6 4.500h12M6 19.500h12M7 4.500c0 4 5 5 5 7.500s-5 3.500-5 7.500M17 4.500c0 4-5 5-5 7.500s5 3.500 5 7.500"/>',
}

P.rest = P.campfire
export const ICON_NAMES = Object.keys(P)

// SVG markup for an icon. Colour follows the CSS `color` of the parent.
export function icon(name, size = 20, cls = '') {
  const body = P[name] ?? P.info
  return `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body.replaceAll('class="d"', 'fill="currentColor" fill-opacity=".22" stroke="none"')}</svg>`
}

// Which icon stands for what, so every screen uses the same picture for the same thing.
export const RESOURCE_ICON = { rations: 'rations', wood: 'wood', metal: 'metal', plastic: 'plastic', parts: 'parts' }
export const RESOURCE_LABEL = { rations: 'Rations', wood: 'Wood', metal: 'Metal', plastic: 'Plastic', parts: 'Parts' }
export const RESOURCE_COLOR = { rations: '#e2a15a', wood: '#c9925a', metal: '#a9b6c2', plastic: '#7fc4c9', parts: '#d6c46a' }
export function traitIcon(u) {
  if (u.speedMult > 1) return 'traitSpeed'
  if (u.workMult > 1) return 'traitWork'
  if (u.fatigueMult < 1) return 'traitStamina'
  if (u.sightBonus > 0) return 'traitSight'
  return 'traitMorale'
}
