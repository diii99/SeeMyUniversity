const revised = {
  579041881: "Mr. Craig's workspace",
  386125257: 'Knapp Hall',
  386125787: 'Olin Hall',
  386125790: 'Talbot Hall of Biological Science',
  386126186: 'Seeley G. Mudd Learning Center',
  386127022: 'Michael D. Eisner Center for the Performing Arts',
  579036976: 'Cinema House',
  579036978: '203 North Mulberry · Delta Gamma',
  579036979: 'Arts House',
  579036984: 'Sunset House',
  579036985: 'Pratt Hall',
  579036986: 'Brown Hall',
  579036987: 'Good Hall',
  579036988: 'Myers Hall',
  579036989: 'Hayes & Wright Halls',
  579036990: 'Upper & Lower Elm',
  579039788: 'Taylor House',
  579039789: 'Preston House',
  579039790: 'Moshier-Huchison House',
  579039791: 'Schaff House',
  579039792: 'Morrow House',
  579039793: 'Beta Theta Pi',
  579039794: 'Chamberlin House',
  parking: 'Eastern heating plant',
  king: 'King Center for Data & Innovation',
  grandstand: 'Kienzle-Hylbert Stadium',
  kienzle: 'Kienzle-Hylbert West Pavilion',
  'tri-delta': '136 North Mulberry · Delta Delta Delta',
  'south-house': '129 West College',
  'mulberry-south': '110 North Mulberry',
}
const aliases = {
  386124604:
    'Mitchell Center Fieldhouse Trumbull Aquatics Center Livingston Gymnasium athletics pool',
  386126363: 'Curtis West Curtis East Curtis Dining Hall',
  579036989: 'Brownstones Hayes Hall Wright Hall',
  579036990: 'Brownstones Elm Hall Upper Elm Lower Elm',
  grandstand: 'Barclay Thomsen Field soccer',
  386125256: 'Student Union Slayter Hall Slyater Slayter Auditorium Bookstore Student Mailroom',
  386125257: 'Blair Knapp Hall Knapp Performance Lab',
  386125787: 'Olin Science Hall F W Olin',
  386125790: 'Samson Talbot Hall',
  579033798: 'Huffman residence hall',
  579039793: 'Beta House',
  386126185: 'Doane Library Denison Libraries',
  579036976: '201 North Mulberry',
  386127022: 'Eisner Center performing arts Martin Hall',
  king: 'King Center',
  386124249: 'chapel walk bell tower',
  386125258: 'Morgan Center',
}
const first = [
  '386124249',
  '386126185',
  '386124604',
  'grandstand',
  '386127022',
  '579033800',
  '1057247133',
  '386125256',
  'wellness',
  '1221593973',
  '386127021',
  '386126505',
  '579039794',
  'moon',
  '579036983',
  '386125787',
  '386126008',
  '386126363',
  '579033804',
  '579039791',
  '579037614',
  '579041878',
]
const short = {
  386125790: 'Talbot Hall',
  king: 'King Center',
  386124604: 'Mitchell Center',
  386126185: 'Doane Library',
  386127022: 'Eisner Center',
  386125256: 'Slayter Hall',
  wellness: 'Hoaglin Wellness Center',
  grandstand: 'Kienzle-Hylbert Stadium',
}
// Project metres, east and south. The east drive uses the last paved
// approach inside the model, not the off-model junction with the public road.
const gates = [
  ['main', 'Main Entrance', 130, 219.3, -35.14, 'Presidents’ Drive', 'Main Street main gate'],
  [
    'burg',
    'Burg Street Entrance',
    -295.2,
    175.1,
    -21.56,
    'College Street curve',
    'Burg Street archway pedestrian gate',
  ],
  ['west', 'West Gate', -454, -21, 0.4, 'Burg Street', 'West Loop'],
  ['east', 'East Gate', 282, -346, -34.8, 'Washington Drive', 'North Pearl'],
  [
    'college',
    'Bryant Hall Entrance',
    -159.46,
    211.95,
    -29.22,
    'Pedestrian entrance · Steps',
    'College Street Gates Bryant Arts Center stairs Davis Plaza',
  ],
]
const arrivals = {
  college: [-159.4, 219.65],
  main: [130, 226.8],
  burg: [-297.05, 182.5],
  east: [285, -346.6],
  west: [-456, -14],
}
// Child anchors in the same frame, from the Mitchell, Curtis and Brownstone fits.
// Preserve the directory's footprint identities when grouping at map scale.
const wings = [
  ['579033798', 'Huffman Dining Hall', 204.53, -69.47, -0.48, 3.95],
  ['386124604', 'Livingston Gymnasium', 70, 140.58, -29.27, -15.68],
  ['386124604', 'Mitchell Fieldhouse', 199.75, 140.05, -29.72, -14.43],
  ['386124604', 'Trumbull Aquatics Center', 209.1, 223.89, -32.24, -17.85],
  ['386126363', 'Curtis West Hall', -418.51, 85.38, 12.87, 26.72],
  ['386126363', 'Curtis East Hall', -381.29, 91.02, 12.36, 22.97],
  ['386126363', 'Curtis Dining Hall', -449.94, 77.88, 9.3, 22],
  ['579036989', 'Hayes Hall', -432.4, 222.76, 1.095, 13.59],
  ['579036989', 'Wright Hall', -426.62, 240.22, -1.955, 10.54],
  ['579036990', 'Upper Elm Hall', -399.62, 209.51, 1.095, 13.59],
  ['579036990', 'Lower Elm Hall', -391.14, 225.89, -1.955, 10.54],
]
// Coordinates are east, north, elevation. The eye offset uses Three.js axes.
// The Common and its lower entrance have separate selections and viewing sides.
const grounds = [
  [
    'common',
    'Reese-Shackelford Common',
    'The Common',
    -208.35,
    20,
    1.12,
    'A Quad academic quad oval green',
    'hall',
    [-16, 68, -87],
  ],
  [
    'garage',
    'Parking Garage',
    'Parking Garage',
    -206,
    39,
    -5.5,
    'visitor parking P1 campus safety quad',
    'hall',
    [-6, 21, -73],
  ],
  [
    'descent',
    'Common Steps',
    'Common Steps',
    -187,
    39,
    -2.6,
    'steps stairs downhill garage',
    'stairs',
    [12, 13, -36],
  ],
  [
    'piper',
    'Deeds Field – Piper Stadium',
    'Piper Stadium',
    -78.4,
    151.3,
    -26.29,
    'football lacrosse running track Mitchell',
    'sport',
    [16, 157, 146],
  ],
  [
    'basketball',
    'Outdoor Basketball Court',
    'Basketball',
    15.13,
    245.18,
    -29.16,
    'hoops recreation',
    'sport',
    [15, 41, 33],
  ],
  [
    'south-tennis',
    'South Tennis Courts',
    'South Tennis',
    71.65,
    252.85,
    -29.52,
    'outdoor tennis Mitchell',
    'sport',
    [14, 79, 64],
  ],
  [
    'north-tennis',
    'North Tennis Courts',
    'North Tennis',
    118,
    336,
    -31.4,
    'outdoor tennis',
    'sport',
    [-17, 89, 82],
  ],
  [
    'platform',
    'Platform Tennis',
    'Platform Tennis',
    53.8,
    357.9,
    -29,
    'paddle court',
    'sport',
    [9, 23, 22],
  ],
  [
    'baseball',
    'Baseball Field (Big Red Field)',
    'Big Red Field',
    377,
    562,
    -37.94,
    'baseball diamond 1000 North Street',
    'sport',
    [-91, 145, 129],
  ],
  [
    'softball',
    'Varsity Softball Field',
    'Varsity Softball',
    259,
    576,
    -37.55,
    'softball diamond 1050 North Street',
    'sport',
    [-50, 92, 85],
  ],
  [
    'services',
    'Facilities Services',
    'Facilities Services',
    66,
    747,
    -31.77,
    'physical plant stores receiving 1205 North Street',
    'hall',
    [-115, 77, 40],
  ],
  [
    'practice',
    'Practice Fields',
    'Practice Fields',
    227,
    475,
    -37.5,
    'soccer training',
    'sport',
    [-75, 113, 91],
  ],
]
export function places(rows) {
  const points = rows.map(([id, old, tile, x, y, low, top]) => {
    const name = revised[id] || old
    const status =
      id === 'south-house'
        ? 'Private context'
        : id === 'parking'
          ? 'Probable identification'
          : ['tri-delta', 'mulberry-south', '579036978'].includes(id)
            ? 'Provisional property'
            : 'Campus exterior'
    const priority = first.indexOf(id)
    return {
      id,
      arrival: id === '386125256' ? [-214.5, 43] : id === 'wellness' ? [112.4, 55.1] : undefined,
      lookAt:
        id === '386125256' ? [-213.4, 32.15] : id === 'wellness' ? [121.58, 55.16] : undefined,
      name,
      short: short[id] || name,
      x: +x,
      z: -y,
      h: id === '386124249' ? 43.8 : +top,
      floor: +low,
      status,
      terms: name + ' ' + (aliases[id] || ''),
      priority: priority === -1 ? 100 : priority,
      icon:
        id === '386124249'
          ? 'tower'
          : id === '386126185'
            ? 'book'
            : ['386124604', 'grandstand'].includes(id)
              ? 'sport'
              : 'hall',
    }
  })
  for (const [id, name, short, x, north, floor, alias, icon, view] of grounds) {
    points.push({
      id,
      name,
      short,
      x,
      z: -north,
      floor,
      h: floor + (id === 'services' ? 7 : 2),
      terms: name + ' ' + alias,
      icon,
      view,
      arrival: id === 'common' ? [-208, -11] : id === 'descent' ? [-175.42, -37.85] : undefined,
      lookAt: id === 'descent' ? [-197.9, -40.1] : undefined,
      priority: id === 'piper' ? 2.5 : id === 'common' ? 4.5 : id === 'descent' ? 102 : 15,
      status:
        id === 'common'
          ? 'Academic Quad'
          : id === 'garage'
            ? 'Beneath the Common'
            : id === 'descent'
              ? 'Estimated stair profile'
              : id === 'services'
                ? 'North Street · Exterior study'
                : 'Athletic facilities',
    })
  }
  for (const [parent, name, x, north, floor, h] of wings) {
    const group = points.find((p) => p.id === parent)
    group.split = !['386124604', '579033798'].includes(parent)
    points.push({
      parent,
      id: name,
      name,
      short: name,
      x,
      z: -north,
      floor,
      h,
      status: group.name,
      terms:
        name +
        ' ' +
        group.name +
        (parent === '579033798' ? ' dining side porch Bandersnatch Coffee House' : ''),
      ...(parent === '579033798'
        ? { view: [-18, 12, -19], arrival: [199.5, 65.3], lookAt: [205.8, 70.5] }
        : {}),
      priority: group.priority + 0.5,
      icon: group.icon,
    })
  }
  const entrances = gates.map(([id, name, x, z, floor, status, alias]) => ({
    id,
    name,
    short: name,
    view: { main: [1.4, 6.8, 27], burg: [-4.9, 5.4, 17], college: [2.3, 5.4, 18] }[id],
    x,
    z,
    floor,
    h: floor + (['main', 'burg', 'college'].includes(id) ? 4.65 : 3),
    status,
    terms: name + ' ' + status + ' ' + alias + ' campus gate entrance',
    gate: true,
    arrival: arrivals[id],
    icon: id === 'college' ? 'stairs' : 'gate',
  }))
  return [
    ...entrances,
    ...points.sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name)),
  ]
}
export const icons = {
  chevron: 'M5 15l7-7 7 7',
  gate: 'M2 21h20M4 21V8h3v13m10 0V8h3v13M7 11a5 5 0 0110 0M4 5h3m10 0h3',
  stairs: 'M2 20h5v-5h5v-5h5V5h5M3 10l6-6M3 4h6v6',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  list: 'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
  explore: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16m6 2V5',
  walk: 'M15.8 4a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 1 1 3.6 0ZM6 12l2-4 4-1 4 5 3 1m-7-5-2 6 4 3 1 5m-5-8-2 5-4 2',
  tour: 'M3 4h16l2 2H2l1-2ZM5 6v9m11-9 2 7M3 18H2v-5h5l2 2h5l1-3h5l2 3v3h-2M7 18h9M7 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm13 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  avatar: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0Zm-12 13a8 7 0 0 1 16 0',
  layers: 'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  home: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  full: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',
  close: 'M6 6l12 12M6 18 18 6',
  info: 'M12 11v6m0-10v.4M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  tower: 'M2 21h20M5 18v-6h14v6m-10 0v-6m6 6v-6M3 12l9-5 9 5M10 8V4l2-3 2 3v4',
  hall: 'M2 21h20M3 9h18L12 3ZM6 12v6m6-6v6m6-6v6',
  sport: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 3c-6 4-6 14 0 18m0 0c6-4 6-14 0-18M3 12h18',
  book: 'M2 4q6-1 10 2 4-3 10-2v15q-6-1-10 2-4-3-10-2ZM12 6v15',
  pause: 'M9 6v12m6-12v12',
  play: 'M7 4v16l12-8Z',
  restart: 'M3 10a9 9 0 1 1 1.5 7M3 4v6h6',
}
