export const HTML_ENTRY_CONFIGS = [
  {
    fileName: 'index.html',
    title: 'Olympia Show Control',
    description:
      'Hệ thống điều khiển và đồng bộ View thời gian thực giữa Controller và các màn hình Host, Monitor, Player1-5, Viewer.',
    screen: null,
    playerIndex: null,
    entrySrc: '/src/main.tsx',
  },
  {
    fileName: 'Controller.html',
    title: 'Controller',
    description: null,
    screen: 'Controller',
    playerIndex: null,
    entrySrc: '/src/controller-main.tsx',
  },
  {
    fileName: 'Host.html',
    title: 'Host',
    description: null,
    screen: 'Host',
    playerIndex: null,
    entrySrc: '/src/host-main.tsx',
  },
  {
    fileName: 'Monitor.html',
    title: 'Monitor',
    description: null,
    screen: 'Monitor',
    playerIndex: null,
    entrySrc: '/src/monitor-main.tsx',
  },
  {
    fileName: 'Viewer.html',
    title: 'Viewer',
    description: null,
    screen: 'Viewer',
    playerIndex: null,
    entrySrc: '/src/viewer-main.tsx',
  },
  {
    fileName: 'Player1.html',
    title: 'Player 1',
    description: null,
    screen: 'Player1',
    playerIndex: 0,
    entrySrc: '/src/player-main.tsx',
  },
  {
    fileName: 'Player2.html',
    title: 'Player 2',
    description: null,
    screen: 'Player2',
    playerIndex: 1,
    entrySrc: '/src/player-main.tsx',
  },
  {
    fileName: 'Player3.html',
    title: 'Player 3',
    description: null,
    screen: 'Player3',
    playerIndex: 2,
    entrySrc: '/src/player-main.tsx',
  },
  {
    fileName: 'Player4.html',
    title: 'Player 4',
    description: null,
    screen: 'Player4',
    playerIndex: 3,
    entrySrc: '/src/player-main.tsx',
  },
  {
    fileName: 'Player5.html',
    title: 'Player 5',
    description: null,
    screen: 'Player5',
    playerIndex: 4,
    entrySrc: '/src/player-main.tsx',
  },
];

export const HTML_ENTRY_MAP = new Map(
  HTML_ENTRY_CONFIGS.map((entry) => [entry.fileName, entry]),
);

export function renderDevHtmlTemplate(fileName) {
  const entry = HTML_ENTRY_MAP.get(fileName);
  if (!entry) {
    throw new Error(`Unknown HTML entry: ${fileName}`);
  }
  const metaBlock = entry.description
    ? `
    <meta
      name="description"
      content="${entry.description}"
    />
    <meta property="og:title" content="${entry.title}" />
    <meta
      property="og:description"
      content="${entry.description}"
    />
    <meta property="og:type" content="website" />
    <meta name="twitter:card" content="summary_large_image" />`
    : '';
  const bodyAttrs = [
    entry.screen ? `data-screen="${entry.screen}"` : '',
    entry.playerIndex !== null ? `data-player-index="${entry.playerIndex}"` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const bodyAttr = bodyAttrs ? ` ${bodyAttrs}` : '';

  return `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${entry.title}</title>${metaBlock}
  </head>
  <body${bodyAttr}>
    <div id="root"></div>
    <script type="module" src="${entry.entrySrc}"></script>
  </body>
</html>
`;
}
