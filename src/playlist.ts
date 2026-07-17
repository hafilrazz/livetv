export interface Channel {
  id: string;
  name: string;
  logo: string;
  group: string;
  url: string;
}

export interface Playlist {
  id: string;
  label: string;
  /** One or more M3U URLs; multiple sources are merged & deduped. */
  sources: string[];
}

const IPTV = "https://iptv-org.github.io/iptv";

/** Parse an M3U/M3U8 playlist into a channel list. */
export function parseM3U(text: string): Channel[] {
  const lines = text.split(/\r?\n/);
  const channels: Channel[] = [];
  let pending: Omit<Channel, "url" | "id"> | null = null;
  let seq = 0;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    if (line.startsWith("#EXTINF")) {
      const name = line.slice(line.lastIndexOf(",") + 1).trim();
      const attr = (key: string) => {
        const m = line.match(new RegExp(`${key}="([^"]*)"`));
        return m ? m[1] : "";
      };
      pending = {
        name: attr("tvg-name") || name || "Unknown",
        logo: attr("tvg-logo"),
        group: attr("group-title") || "Other",
      };
    } else if (!line.startsWith("#") && pending) {
      if (/^https?:\/\//i.test(line)) {
        channels.push({ ...pending, url: line, id: `ch-${seq++}` });
      }
      pending = null;
    }
  }
  return channels;
}

/** Curated free public streams (merged into every playlist when they have a URL). */
export const EXTRA_CHANNELS: Omit<Channel, "id">[] = [
  {
    name: "NASA TV Public",
    logo: "https://upload.wikimedia.org/wikipedia/commons/e/e5/NASA_logo.svg",
    group: "Science",
    url: "https://ntv1.akamaized.net/hls/live/2014075/NASA-NTV1-HLS/master.m3u8",
  },
  {
    name: "NASA TV Media",
    logo: "https://upload.wikimedia.org/wikipedia/commons/e/e5/NASA_logo.svg",
    group: "Science",
    url: "https://ntv2.akamaized.net/hls/live/2013923/NASA-NTV2-HLS/master.m3u8",
  },
  {
    name: "DW English",
    logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/7/75/Deutsche_Welle_symbol_2012.svg/200px-Deutsche_Welle_symbol_2012.svg.png",
    group: "News",
    url: "https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/index.m3u8",
  },
  {
    name: "France 24 English",
    logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8a/France24.png/200px-France24.png",
    group: "News",
    url: "https://static.france24.com/live/F24_EN_HI_HLS/live_web.m3u8",
  },
  {
    name: "France 24 French",
    logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8a/France24.png/200px-France24.png",
    group: "News",
    url: "https://static.france24.com/live/F24_FR_HI_HLS/live_web.m3u8",
  },
  {
    name: "Red Bull TV",
    logo: "https://img.redbull.com/images/c_fill,g_auto,w_200,h_200/q_auto,f_auto/redbullcom/2020/1/14/kzwpffc4h9yxlxqz0qjh/red-bull-tv",
    group: "Sports",
    url: "https://rbmn-live.akamaized.net/hls/live/590964/BoRB-AT/master.m3u8",
  },
];

/** Public free playlists from https://github.com/iptv-org/iptv */
export const PLAYLISTS: Playlist[] = [
  {
    id: "featured",
    label: "Featured free (multi)",
    sources: [
      `${IPTV}/countries/in.m3u`,
      `${IPTV}/countries/us.m3u`,
      `${IPTV}/countries/uk.m3u`,
      `${IPTV}/categories/news.m3u`,
      `${IPTV}/categories/documentary.m3u`,
      `${IPTV}/categories/music.m3u`,
      `${IPTV}/categories/kids.m3u`,
    ],
  },
  {
    id: "world",
    label: "World (all free)",
    sources: [`${IPTV}/index.m3u`],
  },
  { id: "in", label: "India", sources: [`${IPTV}/countries/in.m3u`] },
  { id: "us", label: "USA", sources: [`${IPTV}/countries/us.m3u`] },
  { id: "uk", label: "UK", sources: [`${IPTV}/countries/uk.m3u`] },
  { id: "ca", label: "Canada", sources: [`${IPTV}/countries/ca.m3u`] },
  { id: "au", label: "Australia", sources: [`${IPTV}/countries/au.m3u`] },
  { id: "de", label: "Germany", sources: [`${IPTV}/countries/de.m3u`] },
  { id: "fr", label: "France", sources: [`${IPTV}/countries/fr.m3u`] },
  { id: "es", label: "Spain", sources: [`${IPTV}/countries/es.m3u`] },
  { id: "it", label: "Italy", sources: [`${IPTV}/countries/it.m3u`] },
  { id: "jp", label: "Japan", sources: [`${IPTV}/countries/jp.m3u`] },
  { id: "kr", label: "South Korea", sources: [`${IPTV}/countries/kr.m3u`] },
  { id: "br", label: "Brazil", sources: [`${IPTV}/countries/br.m3u`] },
  { id: "mx", label: "Mexico", sources: [`${IPTV}/countries/mx.m3u`] },
  { id: "pk", label: "Pakistan", sources: [`${IPTV}/countries/pk.m3u`] },
  { id: "bd", label: "Bangladesh", sources: [`${IPTV}/countries/bd.m3u`] },
  { id: "ae", label: "UAE", sources: [`${IPTV}/countries/ae.m3u`] },
  { id: "sa", label: "Saudi Arabia", sources: [`${IPTV}/countries/sa.m3u`] },
  { id: "tr", label: "Turkey", sources: [`${IPTV}/countries/tr.m3u`] },
  { id: "sg", label: "Singapore", sources: [`${IPTV}/countries/sg.m3u`] },
  { id: "za", label: "South Africa", sources: [`${IPTV}/countries/za.m3u`] },
  { id: "cat-news", label: "News (world)", sources: [`${IPTV}/categories/news.m3u`] },
  { id: "cat-sports", label: "Sports (world)", sources: [`${IPTV}/categories/sports.m3u`] },
  { id: "cat-movies", label: "Movies (world)", sources: [`${IPTV}/categories/movies.m3u`] },
  { id: "cat-music", label: "Music (world)", sources: [`${IPTV}/categories/music.m3u`] },
  { id: "cat-kids", label: "Kids (world)", sources: [`${IPTV}/categories/kids.m3u`] },
  { id: "cat-doc", label: "Documentary", sources: [`${IPTV}/categories/documentary.m3u`] },
  { id: "cat-edu", label: "Education", sources: [`${IPTV}/categories/education.m3u`] },
  { id: "cat-ent", label: "Entertainment", sources: [`${IPTV}/categories/entertainment.m3u`] },
  { id: "cat-lifestyle", label: "Lifestyle", sources: [`${IPTV}/categories/lifestyle.m3u`] },
  { id: "cat-religious", label: "Religious", sources: [`${IPTV}/categories/religious.m3u`] },
  { id: "cat-culture", label: "Culture", sources: [`${IPTV}/categories/culture.m3u`] },
  { id: "cat-comedy", label: "Comedy", sources: [`${IPTV}/categories/comedy.m3u`] },
  { id: "cat-weather", label: "Weather", sources: [`${IPTV}/categories/weather.m3u`] },
  { id: "cat-shop", label: "Shopping", sources: [`${IPTV}/categories/shop.m3u`] },
  { id: "lang-eng", label: "English (language)", sources: [`${IPTV}/languages/eng.m3u`] },
  { id: "lang-hin", label: "Hindi (language)", sources: [`${IPTV}/languages/hin.m3u`] },
  { id: "lang-tam", label: "Tamil (language)", sources: [`${IPTV}/languages/tam.m3u`] },
  { id: "lang-tel", label: "Telugu (language)", sources: [`${IPTV}/languages/tel.m3u`] },
  { id: "lang-ara", label: "Arabic (language)", sources: [`${IPTV}/languages/ara.m3u`] },
  { id: "lang-spa", label: "Spanish (language)", sources: [`${IPTV}/languages/spa.m3u`] },
];

function dedupeChannels(channels: Channel[]): Channel[] {
  const seen = new Set<string>();
  const out: Channel[] = [];
  for (const ch of channels) {
    const key = `${ch.name.toLowerCase()}|${ch.url}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(ch);
  }
  return out;
}

async function fetchM3U(url: string): Promise<Channel[]> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load playlist (${res.status})`);
  return parseM3U(await res.text());
}

function withExtras(channels: Channel[]): Channel[] {
  const existing = new Set(channels.map((c) => c.name.toLowerCase()));
  const extras = EXTRA_CHANNELS.filter((c) => c.url && !existing.has(c.name.toLowerCase())).map(
    (c, i) => ({ ...c, id: `extra-${i}` })
  );
  return [...extras, ...channels].map((c, i) => ({ ...c, id: `ch-${i}` }));
}

export async function loadPlaylist(source: string | string[]): Promise<Channel[]> {
  if (typeof source === "string") {
    const preset = PLAYLISTS.find((p) => p.id === source);
    if (preset) return loadSources(preset.sources);
    const channels = await fetchM3U(source);
    return withExtras(channels);
  }
  return loadSources(source);
}

async function loadSources(urls: string[]): Promise<Channel[]> {
  const results = await Promise.allSettled(urls.map((u) => fetchM3U(u)));
  const merged: Channel[] = [];
  let failures = 0;

  for (const r of results) {
    if (r.status === "fulfilled") merged.push(...r.value);
    else failures++;
  }

  if (merged.length === 0) {
    throw new Error(
      failures === urls.length
        ? "Couldn't load any playlist sources"
        : "Playlist sources returned no channels"
    );
  }

  return withExtras(dedupeChannels(merged));
}

export function getPlaylistById(id: string): Playlist | undefined {
  return PLAYLISTS.find((p) => p.id === id);
}
